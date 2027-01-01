import { afterEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	buildMcpConfigSnippet,
	stopWatchWorkspaceFlows,
	watchWorkspaceFlows,
} from "./flow-watch.js";

const roots: string[] = [];

async function makeWorkspace(): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), "quester-flow-watch-"));
	roots.push(root);
	return root;
}

afterEach(async () => {
	stopWatchWorkspaceFlows();
	await Promise.all(
		roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
	);
});

describe("desktop flow watcher", () => {
	test("builds a workspace-free HTTP MCP host config", () => {
		expect(JSON.parse(buildMcpConfigSnippet())).toEqual({
			mcpServers: {
				quester: {
					url: "http://127.0.0.1:3847/mcp",
				},
			},
		});
	});

	test("rejects a flows directory that resolves outside the workspace", async () => {
		const root = await makeWorkspace();
		const outside = await makeWorkspace();
		await writeFile(
			join(root, "quester.json"),
			JSON.stringify({ name: "test", version: "v1", flowsDir: "flows" }),
		);
		await mkdir(join(outside, "flows"), { recursive: true });
		await symlink(join(outside, "flows"), join(root, "flows"), "junction");
		await expect(watchWorkspaceFlows(root, () => undefined)).rejects.toThrow(
			"Flows directory resolves outside workspace",
		);
	});
});
