import { afterEach, describe, expect, test } from "bun:test";
import {
	appendFile,
	mkdir,
	mkdtemp,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	stopWatchMcpActivity,
	watchMcpActivity,
} from "./mcp-activity-watch.js";

const workspaces: string[] = [];

async function makeWorkspace(): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), "quester-mcp-watch-"));
	workspaces.push(root);
	return root;
}

afterEach(async () => {
	stopWatchMcpActivity();
	await Promise.all(
		workspaces
			.splice(0)
			.map((workspace) => rm(workspace, { recursive: true, force: true })),
	);
});

describe("MCP activity watcher", () => {
	test("ignores existing entries and reads appended complete lines once", async () => {
		const root = await makeWorkspace();
		const metadata = join(root, ".quester");
		await writeFile(
			join(root, "quester.json"),
			JSON.stringify({ name: "test", version: "v1" }),
		);
		await mkdir(metadata, { recursive: true });
		const path = join(metadata, "mcp-activity.jsonl");
		await writeFile(
			path,
			`${JSON.stringify({
				ts: "seed",
				tool: "patch_node",
				ok: true,
				summary: "Patched node final-assert",
				touchedNodeIds: ["final-assert"],
			})}\n`,
		);
		const events: Array<{
			ts: string;
			tool: string;
			summary: string;
			touchedNodeIds?: string[];
			replayed?: boolean;
		}> = [];
		await watchMcpActivity(root, (event) => events.push(event));
		expect(events).toHaveLength(0);
		await appendFile(
			path,
			JSON.stringify({
				ts: "live",
				tool: "patch_flow",
				ok: true,
				summary: "Patched flow",
			}),
		);
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(events).toHaveLength(0);
		await appendFile(path, "\n");
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(events.map((event) => event.ts)).toEqual(["live"]);
		expect(events[0]?.replayed).toBeUndefined();
	});

	test("rejects a workspace metadata directory that escapes through a junction", async () => {
		const root = await makeWorkspace();
		const outside = await makeWorkspace();
		await writeFile(
			join(root, "quester.json"),
			JSON.stringify({ name: "test", version: "v1" }),
		);
		await symlink(outside, join(root, ".quester"), "junction");
		await expect(watchMcpActivity(root, () => undefined)).rejects.toThrow(
			"Workspace metadata directory must be a real directory",
		);
	});
});
