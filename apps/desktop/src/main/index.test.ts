import { describe, expect, test } from "bun:test";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	createFlow,
	deleteFlow,
	executeFlowRpc,
	listCollectionRequests,
	listEnvs,
	listFlows,
	listSecretFiles,
	listSecretNames,
	loadEnvironment,
	loadFlow,
	loadRequest,
	loadSampleFlowJson,
	openWorkspace,
	openWorkspaceSummary,
	readPathShapes,
	renameFlow,
	saveEnvironment,
	saveFlow,
	writePathShapes,
} from "./handlers.js";

const sampleWorkspace = join(
	import.meta.dir,
	"../../../../examples/sample-workspace",
);

async function withSampleWorkspaceCopy<T>(
	run: (workspace: string) => Promise<T>,
): Promise<T> {
	const tempRoot = await mkdtemp(
		join(tmpdir(), "quester-desktop-workspace-test-"),
	);
	const workspace = join(tempRoot, "sample-workspace");
	try {
		await cp(sampleWorkspace, workspace, {
			recursive: true,
			filter: (source) => source !== join(sampleWorkspace, "runs"),
		});
		return await run(workspace);
	} finally {
		await rm(tempRoot, { recursive: true, force: true });
	}
}

describe("desktop main handlers", () => {
	test("openWorkspace loads sample workspace", async () => {
		const ws = await openWorkspace(sampleWorkspace);
		expect(ws.manifest.name).toBe("sample-workspace");
		expect(ws.flows["login-and-profile"]).toBeDefined();
	});

	test("openWorkspaceSummary returns summary shape", async () => {
		const summary = await openWorkspaceSummary(sampleWorkspace);
		expect(summary.name).toBe("sample-workspace");
		expect(summary.root).toBe(sampleWorkspace);
		expect(summary.envNames).toEqual(["local"]);
		expect(summary.flowCount).toBeGreaterThan(0);
	});

	test("listFlows returns flow metadata", async () => {
		const flows = await listFlows(sampleWorkspace);
		expect(flows).toContainEqual({
			id: "login-and-profile",
			name: "Login and profile",
		});
	});

	test("listCollectionRequests returns sample requests", async () => {
		const requests = await listCollectionRequests(sampleWorkspace);
		expect(requests.some((r) => r.path === "Auth/login")).toBe(true);
		expect(requests.some((r) => r.path === "Products/add-product")).toBe(true);
		expect(requests.some((r) => r.path === "System/ping")).toBe(true);
		const login = await loadRequest(sampleWorkspace, "Auth/login");
		expect(login.method).toBe("POST");
		expect(login.url).toContain("{{env.API_BASE}}");
		expect(login.url).toContain("/auth/login");
	});

	test("listEnvs returns environment names", async () => {
		const envs = await listEnvs(sampleWorkspace);
		expect(envs).toEqual(["local"]);
	});

	test("loadFlow returns flow document", async () => {
		const flow = await loadFlow("login-and-profile", sampleWorkspace);
		expect(flow.id).toBe("login-and-profile");
		expect(flow.nodes.length).toBeGreaterThan(0);
	});

	test("loadSampleFlowJson returns a valid flow document", async () => {
		const flow = await loadSampleFlowJson();
		expect(flow.id).toBe("login-and-profile");
		expect(flow.nodes.length).toBeGreaterThan(0);
	});

	test("executeFlowRpc runs sample flow with secrets loaded", async () => {
		const result = await executeFlowRpc("login-and-profile", {
			workspace: sampleWorkspace,
			env: "local",
			input: { username: "emilys", password: "emilyspass" },
		});
		expect(Array.isArray(result.logs)).toBe(true);
		expect(result.logs.length).toBeGreaterThan(0);
		// Live HTTP may fail on TLS in some environments; still expect structured result.
		if (result.error) {
			expect(result.failedNodeId).toBeDefined();
			expect(result.steps.length).toBeGreaterThan(0);
			expect(result.logs.some((l) => l.level === "error")).toBe(true);
			return;
		}
		expect(result.output).toBeDefined();
		expect(result.steps.length).toBeGreaterThan(0);
	});

	test("executeFlowRpc logs include per-node input and output objects", async () => {
		const flowId = "desktop-log-io-test";
		await createFlow(sampleWorkspace, flowId, "Log IO Test");
		try {
			const flow = await loadFlow(flowId, sampleWorkspace);
			await saveFlow(
				{
					...flow,
					nodes: [
						{
							id: "start",
							type: "start",
							data: { label: "Start" },
							position: { x: -160, y: 0 },
						},
						{
							id: "in",
							type: "input",
							data: { label: "Input" },
							position: { x: 0, y: 0 },
						},
						{
							id: "set",
							type: "set",
							data: { variables: { greeted: "yes" } },
							position: { x: 160, y: 0 },
						},
						{
							id: "out",
							type: "output",
							data: { label: "Output" },
							position: { x: 320, y: 0 },
						},
					],
					edges: [
						{ id: "e0", source: "start", target: "in" },
						{ id: "e1", source: "in", target: "set" },
						{ id: "e2", source: "set", target: "out" },
					],
				},
				sampleWorkspace,
			);

			const result = await executeFlowRpc(flowId, {
				workspace: sampleWorkspace,
				env: "local",
				input: { name: "demo" },
			});

			expect(result.steps.map((s) => s.nodeId)).toEqual([
				"start",
				"in",
				"set",
				"out",
			]);
			expect(result.nodeInputs.in).toEqual({ name: "demo" });
			expect(result.nodeInputs.set).toEqual({ name: "demo" });

			const afterLogs = result.logs.filter((l) => l.phase === "after");
			expect(afterLogs.length).toBe(4);
			expect(afterLogs[1]?.data).toEqual({
				input: { name: "demo" },
				output: { name: "demo" },
			});
			expect(afterLogs[2]?.data).toMatchObject({
				input: { name: "demo" },
				output: { name: "demo" },
			});
		} finally {
			await deleteFlow(flowId, sampleWorkspace);
		}
	});

	test("executeFlowRpc returns partial node I/O when a node fails", async () => {
		const flowId = "desktop-fail-partial-test";
		await createFlow(sampleWorkspace, flowId, "Fail Partial Test");
		try {
			const flow = await loadFlow(flowId, sampleWorkspace);
			await saveFlow(
				{
					...flow,
					nodes: [
						{
							id: "start",
							type: "start",
							data: { label: "Start" },
							position: { x: -160, y: 0 },
						},
						{
							id: "in",
							type: "input",
							data: { label: "Input" },
							position: { x: 0, y: 0 },
						},
						{
							id: "http",
							type: "http",
							data: {
								method: "GET",
								url: "file:///tmp/x",
								headers: {},
							},
							position: { x: 160, y: 0 },
						},
					],
					edges: [
						{ id: "e0", source: "start", target: "in" },
						{ id: "e1", source: "in", target: "http" },
					],
				},
				sampleWorkspace,
			);

			const result = await executeFlowRpc(flowId, {
				workspace: sampleWorkspace,
				env: "local",
				input: { name: "demo" },
			});

			expect(result.error).toBeDefined();
			expect(result.failedNodeId).toBe("http");
			expect(result.nodeInputs.http).toEqual({ name: "demo" });
			expect(result.steps.some((s) => s.nodeId === "http" && s.error)).toBe(
				true,
			);
		} finally {
			await deleteFlow(flowId, sampleWorkspace);
		}
	});

	test("executeFlowRpc onNodeStatus emits ordered lifecycle callbacks", async () => {
		const flowId = "desktop-status-callback-test";
		await createFlow(sampleWorkspace, flowId, "Status Callback Test");
		try {
			const flow = await loadFlow(flowId, sampleWorkspace);
			await saveFlow(
				{
					...flow,
					nodes: [
						{
							id: "start",
							type: "start",
							data: { label: "Start" },
							position: { x: -160, y: 0 },
						},
						{
							id: "in",
							type: "input",
							data: { label: "Input" },
							position: { x: 0, y: 0 },
						},
						{
							id: "set",
							type: "set",
							data: { variables: { greeted: "yes" } },
							position: { x: 160, y: 0 },
						},
						{
							id: "out",
							type: "output",
							data: { label: "Output" },
							position: { x: 320, y: 0 },
						},
					],
					edges: [
						{ id: "e0", source: "start", target: "in" },
						{ id: "e1", source: "in", target: "set" },
						{ id: "e2", source: "set", target: "out" },
					],
				},
				sampleWorkspace,
			);

			const events: Array<{ nodeId: string; status: string }> = [];
			const result = await executeFlowRpc(flowId, {
				workspace: sampleWorkspace,
				env: "local",
				runId: "run-status-1",
				input: { name: "demo" },
				onNodeStatus: (event) => {
					events.push({ nodeId: event.nodeId, status: event.status });
				},
			});

			expect(result.error).toBeUndefined();
			expect(events).toEqual([
				{ nodeId: "start", status: "running" },
				{ nodeId: "start", status: "success" },
				{ nodeId: "in", status: "running" },
				{ nodeId: "in", status: "success" },
				{ nodeId: "set", status: "running" },
				{ nodeId: "set", status: "success" },
				{ nodeId: "out", status: "running" },
				{ nodeId: "out", status: "success" },
			]);
		} finally {
			await deleteFlow(flowId, sampleWorkspace);
		}
	});

	test("executeFlowRpc onNodeStatus emits error for failed node", async () => {
		const flowId = "desktop-status-error-test";
		await createFlow(sampleWorkspace, flowId, "Status Error Test");
		try {
			const flow = await loadFlow(flowId, sampleWorkspace);
			await saveFlow(
				{
					...flow,
					nodes: [
						{
							id: "start",
							type: "start",
							data: { label: "Start" },
							position: { x: -160, y: 0 },
						},
						{
							id: "in",
							type: "input",
							data: { label: "Input" },
							position: { x: 0, y: 0 },
						},
						{
							id: "http",
							type: "http",
							data: {
								method: "GET",
								url: "file:///tmp/x",
								headers: {},
							},
							position: { x: 160, y: 0 },
						},
					],
					edges: [
						{ id: "e0", source: "start", target: "in" },
						{ id: "e1", source: "in", target: "http" },
					],
				},
				sampleWorkspace,
			);

			const events: Array<{ nodeId: string; status: string }> = [];
			const result = await executeFlowRpc(flowId, {
				workspace: sampleWorkspace,
				env: "local",
				runId: "run-status-err",
				input: {},
				onNodeStatus: (event) => {
					events.push({ nodeId: event.nodeId, status: event.status });
				},
			});

			expect(result.error).toBeDefined();
			expect(events).toEqual([
				{ nodeId: "start", status: "running" },
				{ nodeId: "start", status: "success" },
				{ nodeId: "in", status: "running" },
				{ nodeId: "in", status: "success" },
				{ nodeId: "http", status: "running" },
				{ nodeId: "http", status: "error" },
			]);
		} finally {
			await deleteFlow(flowId, sampleWorkspace);
		}
	});

	test("saveFlow writes flow json to workspace", async () => {
		await withSampleWorkspaceCopy(async (workspace) => {
			const flow = await loadFlow("login-and-profile", workspace);
			const updated = {
				...flow,
				description: "desktop save test",
			};
			const saved = await saveFlow(updated, workspace);
			expect(saved.description).toBe("desktop save test");
			const reloaded = await loadFlow("login-and-profile", workspace);
			expect(reloaded.description).toBe("desktop save test");
		});
	});

	test("listSecretNames returns secret keys for env", async () => {
		const names = await listSecretNames(sampleWorkspace, "local");
		expect(Array.isArray(names)).toBe(true);
	});

	test("createFlow deleteFlow renameFlow manage workspace files", async () => {
		const created = await createFlow(
			sampleWorkspace,
			"desktop-test-flow",
			"Desktop test",
		);
		expect(created.id).toBe("desktop-test-flow");
		expect(created.name).toBe("Desktop test");

		const renamed = await renameFlow(
			sampleWorkspace,
			"desktop-test-flow",
			"desktop-test-renamed",
			"Renamed test",
		);
		expect(renamed.id).toBe("desktop-test-renamed");
		expect(renamed.name).toBe("Renamed test");

		await deleteFlow("desktop-test-renamed", sampleWorkspace);
		const flows = await listFlows(sampleWorkspace);
		expect(flows.some((f) => f.id === "desktop-test-renamed")).toBe(false);
	});

	test("loadEnvironment saveEnvironment round-trip", async () => {
		await withSampleWorkspaceCopy(async (workspace) => {
			const env = await loadEnvironment(workspace, "local");
			expect(env.name).toBe("local");
			expect(env.variables.API_BASE).toBeDefined();

			const updated = {
				...env,
				variables: { ...env.variables, TEST_VAR: "desktop-test" },
			};
			const saved = await saveEnvironment(workspace, updated);
			expect(saved.variables.TEST_VAR).toBe("desktop-test");
		});
	});

	test("listSecretFiles returns secret file metadata", async () => {
		const files = await listSecretFiles(sampleWorkspace);
		expect(Array.isArray(files)).toBe(true);
	});

	test("readPathShapes writePathShapes round-trip under .quester", async () => {
		const payload = {
			version: 1,
			updatedAt: 1,
			sources: {
				"nodes.login": { paths: ["status", "body.id"], lastSeen: 1 },
			},
		};
		await writePathShapes(sampleWorkspace, payload);
		const loaded = await readPathShapes(sampleWorkspace);
		expect(loaded).toEqual(payload);
		await rm(join(sampleWorkspace, ".quester"), {
			recursive: true,
			force: true,
		});
		expect(await readPathShapes(sampleWorkspace)).toBeNull();
	});
});
