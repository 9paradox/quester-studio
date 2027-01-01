import { describe, expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	appendMcpActivity,
	changedFlowNodeIds,
	getMcpToolError,
	MCP_MUTATING_TOOLS,
	mcpActivityLogPath,
	sanitizeMcpActivityError,
	summarizeToolArgs,
} from "./activity-log.js";

describe("activity-log", () => {
	test("summarizeToolArgs never embeds patch bodies", () => {
		const s = summarizeToolArgs("patch_flow", {
			flowId: "login",
			patch: { nodes: [{ id: "start", data: { Authorization: "secret" } }] },
		});
		expect(s.summary).toBe("Patched flow login");
		expect(s.flowId).toBe("login");
		expect(s.changedFields).toEqual(["nodes"]);
		expect(s.touchedNodeIds).toBeUndefined();
		expect(JSON.stringify(s)).not.toContain("secret");
	});

	test("summarizes node writes without recording patch values", () => {
		const summary = summarizeToolArgs("patch_node", {
			flowId: "login",
			nodeId: "assert-final",
			dataPatch: { checks: [{ expression: "secret-value" }] },
		});
		expect(summary.changedFields).toEqual(["checks"]);
		expect(summary.touchedNodeIds).toEqual(["assert-final"]);
		expect(JSON.stringify(summary)).not.toContain("secret-value");
	});

	test("flow write attribution includes only added or changed nodes", () => {
		const previous = {
			nodes: [
				{ id: "start", type: "start", data: { label: "Start" } },
				{ id: "request", type: "http", data: { url: "/old" } },
			],
		};
		const next = {
			nodes: [
				{ id: "start", type: "start", data: { label: "Start" } },
				{ id: "request", type: "http", data: { url: "/new" } },
				{ id: "assert", type: "assert", data: { label: "Check response" } },
			],
		};

		expect(changedFlowNodeIds(previous, next)).toEqual(["request", "assert"]);
		expect(changedFlowNodeIds(next, next)).toBeUndefined();
	});

	test("extracts and redacts MCP tool failure reasons", () => {
		const error = getMcpToolError({
			content: [
				{
					type: "text",
					text: JSON.stringify({
						ok: false,
						error: "Authorization: Bearer secret-value",
					}),
				},
			],
		});
		expect(error).toBeDefined();
		expect(error).not.toContain("secret-value");
		expect(
			getMcpToolError({
				content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
			}),
		).toBeUndefined();
		expect(sanitizeMcpActivityError("failure\nreason")).toBe("failure reason");
	});

	test("appendMcpActivity writes jsonl under .quester", async () => {
		const root = await mkdtemp(join(tmpdir(), "quester-mcp-act-"));
		try {
			await appendMcpActivity(root, {
				tool: "list_flows",
				ok: true,
				summary: "Listed flows",
				durationMs: 3,
				changedFields: ["nodes"],
				touchedNodeIds: ["assert-final"],
			});
			const text = await readFile(mcpActivityLogPath(root), "utf8");
			const row = JSON.parse(text.trim()) as {
				tool: string;
				ok: boolean;
				changedFields: string[];
				touchedNodeIds: string[];
			};
			expect(row.tool).toBe("list_flows");
			expect(row.ok).toBe(true);
			expect(row.changedFields).toEqual(["nodes"]);
			expect(row.touchedNodeIds).toEqual(["assert-final"]);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});

	test("does not follow a workspace metadata junction", async () => {
		const root = await mkdtemp(join(tmpdir(), "quester-mcp-act-"));
		const outside = await mkdtemp(join(tmpdir(), "quester-mcp-outside-"));
		try {
			await symlink(outside, join(root, ".quester"), "junction");
			await appendMcpActivity(root, {
				tool: "patch_flow",
				ok: true,
				summary: "Patched flow test",
			});
			expect(await readdir(outside)).toEqual([]);
		} finally {
			await rm(root, { recursive: true, force: true });
			await rm(outside, { recursive: true, force: true });
		}
	});

	test("mutating tools set includes patch/save", () => {
		expect(MCP_MUTATING_TOOLS.has("patch_node")).toBe(true);
		expect(MCP_MUTATING_TOOLS.has("list_flows")).toBe(false);
	});
});
