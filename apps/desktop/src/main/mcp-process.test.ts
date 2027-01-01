import { afterEach, describe, expect, test } from "bun:test";
import { connect } from "node:net";
import { resolve } from "node:path";
import {
	getMcpServerStatus,
	resolveMcpHttpPort,
	setActiveMcpWorkspace,
	startMcpServer,
	stopMcpServer,
} from "./mcp-process.js";

const repoRoot = resolve(import.meta.dir, "../../../..");
const sampleWorkspace = resolve(repoRoot, "examples/sample-workspace");
const productWorkspace = resolve(repoRoot, "examples/product-workspace");

afterEach(async () => {
	await stopMcpServer();
	setActiveMcpWorkspace(null);
	delete process.env.QUESTER_MCP_PORT;
});

describe("mcp-process http server", () => {
	test("starts loopback HTTP server and retargets active workspace without restart", async () => {
		process.env.QUESTER_MCP_PORT = String(
			41000 + Math.floor(Math.random() * 5000),
		);
		const expectedPort = resolveMcpHttpPort();

		const started = await startMcpServer(sampleWorkspace);
		expect(started.running).toBe(true);
		expect(started.error).toBeNull();
		expect(started.workspace).toBe(sampleWorkspace);
		expect(started.url).toBe(`http://127.0.0.1:${expectedPort}/mcp`);

		const switched = setActiveMcpWorkspace(productWorkspace);
		expect(switched.running).toBe(true);
		expect(switched.workspace).toBe(productWorkspace);
		expect(switched.url).toBe(started.url);

		const stopped = await stopMcpServer();
		expect(stopped.running).toBe(false);
		expect(getMcpServerStatus().url).toBeNull();
	});

	test("responds to initialize over Streamable HTTP with active workspace", async () => {
		process.env.QUESTER_MCP_PORT = String(
			46000 + Math.floor(Math.random() * 5000),
		);
		const started = await startMcpServer(productWorkspace);
		expect(started.url).toBeTruthy();
		if (!started.url) throw new Error("Expected MCP server URL");
		const endpoint = new URL(started.url);
		const body = JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method: "initialize",
			params: {
				protocolVersion: "2024-11-05",
				capabilities: {},
				clientInfo: { name: "test", version: "1.0" },
			},
		});
		const response = await new Promise<string>((resolveResponse, reject) => {
			const socket = connect(Number(endpoint.port), endpoint.hostname);
			let rawResponse = "";
			socket.setEncoding("utf8");
			socket.on("connect", () => {
				socket.end(
					[
						"POST /mcp HTTP/1.1",
						`Host: ${endpoint.host}`,
						"Content-Type: application/json",
						"Accept: application/json, text/event-stream",
						"Connection: close",
						`Content-Length: ${Buffer.byteLength(body)}`,
						"",
						body,
					].join("\r\n"),
				);
			});
			socket.on("data", (chunk: string) => {
				rawResponse += chunk;
			});
			socket.on("end", () => resolveResponse(rawResponse));
			socket.on("error", reject);
		});
		expect(response).toContain("HTTP/1.1 200");
		expect(response).toContain('"name":"quester"');
	});
});
