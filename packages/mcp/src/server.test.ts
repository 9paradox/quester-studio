import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { createQuesterMcpServer } from "./server.js";

test("creates the MCP server and registers workspace tools", async () => {
	const { server, context } = await createQuesterMcpServer({
		workspaceRoot: resolve(
			import.meta.dir,
			"../../../examples/sample-workspace",
		),
	});

	expect(context.workspaceRoot).toContain("sample-workspace");
	expect(typeof server.registerTool).toBe("function");
});
