import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
	describeNodeTypeTool,
	getNodeTool,
	listEnvKeysTool,
	listNodeTypesTool,
	patchNodeTool,
} from "./collab-tools.js";
import { createMcpWorkspaceContext } from "./handlers.js";

const sampleRoot = resolve(
	import.meta.dir,
	"../../../examples/sample-workspace",
);

function parseToolJson(result: {
	content: Array<{ type: string; text?: string }>;
	isError?: boolean;
}) {
	expect(result.isError).toBeFalsy();
	return JSON.parse(result.content[0]?.text ?? "null") as Record<
		string,
		unknown
	>;
}

describe("MCP authoring tools", () => {
	test("lists node types and returns their JSON schemas", async () => {
		const listed = parseToolJson(await listNodeTypesTool()) as {
			types: Array<{ type: string }>;
		};
		expect(listed.types.some((node) => node.type === "http")).toBe(true);

		const described = parseToolJson(
			await describeNodeTypeTool({ type: "http" }),
		);
		expect(described.type).toBe("http");
		expect(described.dataJsonSchema).toBeDefined();
	});

	test("lists environment keys without values", async () => {
		const ctx = createMcpWorkspaceContext(sampleRoot);
		const result = await listEnvKeysTool(ctx);
		const text = result.content[0]?.text ?? "";
		expect(text).toContain("API_BASE");
		expect(text).not.toContain("https://dummyjson.com");
	});

	test("reads and patches one node through a validated workspace write", async () => {
		const dir = await mkdtemp(join(tmpdir(), "quester-mcp-node-"));
		try {
			await mkdir(join(dir, "flows"), { recursive: true });
			await mkdir(join(dir, "environments"), { recursive: true });
			await writeFile(
				join(dir, "quester.json"),
				JSON.stringify({
					name: "mcp-node-test",
					version: "v1",
					flowsDir: "flows",
					environmentsDir: "environments",
				}),
			);
			const flowText = await readFile(
				join(sampleRoot, "flows", "echo-subflow.flow.json"),
				"utf8",
			);
			await writeFile(join(dir, "flows", "echo-subflow.flow.json"), flowText);
			const ctx = createMcpWorkspaceContext(dir);

			const before = parseToolJson(
				await getNodeTool(ctx, { flowId: "echo-subflow", nodeId: "input" }),
			);
			expect(before.flowId).toBe("echo-subflow");

			const patched = parseToolJson(
				await patchNodeTool(ctx, {
					flowId: "echo-subflow",
					nodeId: "input",
					dataPatch: { label: "Agent edited input" },
				}),
			);
			expect(patched.ok).toBe(true);

			const saved = JSON.parse(
				await readFile(join(dir, "flows", "echo-subflow.flow.json"), "utf8"),
			) as { nodes: Array<{ id: string; data: { label?: string } }> };
			expect(saved.nodes.find((node) => node.id === "input")?.data.label).toBe(
				"Agent edited input",
			);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
