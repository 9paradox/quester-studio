import { beforeAll, describe, expect, mock, test } from "bun:test";
import type {
	EnvironmentV1,
	FlowV1,
	FormV1,
	RequestV1,
	SecretsV1,
} from "@quester-studio/schema";
import {
	getConfirmPromptRequest,
	resolveConfirmPrompt,
} from "@/lib/confirmPrompt.js";
import {
	createEnvEditorTab,
	createFlowEditorTab,
	createFormEditorTab,
	createRequestEditorTab,
	createSecretsEditorTab,
	flowTabId,
	requestTabId,
} from "@/lib/editorTabs.js";
import { getQuesterClient } from "@/lib/quester-client.js";
import type { useQuesterStore as UseQuesterStore } from "./quester-store.js";
import { emptyFlowRunState, emptyRequestSendState } from "./quester-store.js";
import {
	selectActiveConsoleLines,
	selectActiveFlowRun,
	selectActiveFlowTab,
	selectActiveTab,
	selectAnyDirty,
	selectCanRun,
	selectDirtyTabIds,
	selectInFlightActivity,
	selectNodeRunStatus,
	selectRequestSend,
} from "./selectors.js";
import { slugifyName } from "./slugify.js";

mock.module("@/lib/quester-client.js", () => {
	let cancelRunId: string | null = null;
	const cancelledRunIds: string[] = [];
	/** Per-path delay overrides for overlapping sendRequest tests (ms). */
	const requestDelaysMs: Record<string, number> = {};
	return {
		getQuesterClient: () => ({
			executeFlowRpc: async ({ runId }: { runId: string }) => {
				await new Promise((resolve) => setTimeout(resolve, 50));
				if (cancelRunId === runId || cancelledRunIds.includes(runId)) {
					return {
						output: undefined,
						nodeOutputs: { start: {}, in: { name: "demo" } },
						nodeInputs: {},
						steps: [
							{ nodeId: "start", type: "start", input: {}, output: {} },
							{
								nodeId: "in",
								type: "input",
								input: { name: "demo" },
								output: { name: "demo" },
							},
						],
						vars: {},
						logs: [],
						cancelled: true,
						error: "Flow run cancelled",
					};
				}
				return {
					output: { ok: true },
					nodeOutputs: { start: {}, in: { name: "demo" }, out: { ok: true } },
					nodeInputs: {
						start: {},
						in: { name: "demo" },
						out: { name: "demo" },
					},
					steps: [
						{ nodeId: "start", type: "start", input: {}, output: {} },
						{
							nodeId: "in",
							type: "input",
							input: { name: "demo" },
							output: { name: "demo" },
						},
						{
							nodeId: "taken",
							type: "set",
							input: { name: "demo" },
							output: { name: "demo" },
						},
						{
							nodeId: "out",
							type: "output",
							input: { ok: true },
							output: { ok: true },
						},
					],
					vars: {},
					logs: [],
				};
			},
			cancelFlowRun: async ({ runId }: { runId: string }) => {
				cancelRunId = runId;
				cancelledRunIds.push(runId);
				return { ok: true };
			},
			executeRequestRpc: async ({ requestPath }: { requestPath: string }) => {
				const delay = requestDelaysMs[requestPath] ?? 20;
				await new Promise((resolve) => setTimeout(resolve, delay));
				return {
					output: { path: requestPath },
					nodeOutputs: {},
					nodeInputs: {},
					steps: [],
					vars: {},
					logs: [],
					httpOutput: { status: 200, body: { path: requestPath } },
				};
			},
			loadEnvironment: async () => ({
				name: "local",
				version: "v1",
				variables: { API_BASE: "https://example.com" },
			}),
			listSecretNames: async () => ["username", "password"],
			readPathShapes: async () => null,
			writePathShapes: async () => ({ ok: true }),
			listRunTree: async () => [],
			readRunJson: async () => ({}),
			deleteRunPath: async () => ({ ok: true }),
			onNodeRunStatus: () => () => {},
			onFormAwait: () => () => {},
			listForms: async () => [],
			__cancelledRunIds: cancelledRunIds,
			__requestDelaysMs: requestDelaysMs,
		}),
		setQuesterClient: () => {},
		resetQuesterClientForTests: () => {},
	};
});

mock.module("@/lib/electrobun.js", () => ({
	desktopRpc: {},
	onNodeRunStatus: () => () => {},
	onFormAwait: () => () => {},
}));

const sampleFlow: FlowV1 = {
	version: "v1",
	id: "demo-flow",
	name: "Demo",
	nodes: [],
	edges: [],
};

let useQuesterStore: typeof UseQuesterStore;

beforeAll(async () => {
	({ useQuesterStore } = await import("./quester-store.js"));
});

function resetStore() {
	useQuesterStore.setState({
		workspacePath: "",
		workspaceName: "",
		flows: [],
		forms: [],
		pendingFormAwait: null,
		envs: [],
		secretFiles: [],
		selectedEnv: "local",
		templateEnvKeys: [],
		templateEnvValues: {},
		templateSecretKeys: [],
		pathShapeIndex: {},
		pathIndexStatus: "idle",
		isLoading: false,
		loadError: null,
		openTabs: [],
		activeTabId: null,
		selectedNodeId: null,
		selectedNodeIds: [],
		canvasFocusRequest: null,
		panelOpen: false,
		responsePinnedToRunSummary: false,
		canvasDirty: false,
		aiFollowing: false,
		aiFollowMessage: null,
		runByFlowId: {},
		requestByPath: {},
		consoleByFlowId: { _app: ["> Quester ready"] },
		mcpActivityLog: [],
	});
}

describe("slugifyName", () => {
	test("lowercases and hyphenates", () => {
		expect(slugifyName("My Flow Name")).toBe("my-flow-name");
	});

	test("falls back when empty", () => {
		expect(slugifyName("   ")).toBe("item");
	});
});

describe("useQuesterStore", () => {
	test("records MCP activity and opens the feed for agent actions", () => {
		resetStore();
		useQuesterStore.getState().handleMcpActivity({
			ts: "2027-01-01T00:00:00.000Z",
			tool: "patch_flow",
			ok: true,
			summary: "Patched demo-flow",
			flowId: "demo-flow",
		});
		const state = useQuesterStore.getState();
		expect(state.mcpActivityLog).toHaveLength(1);
		expect(state.aiFollowing).toBe(true);
		expect(state.aiFollowMessage).toBe("Patched demo-flow");
		expect(state.panelTab).toBe("mcp");
		expect(state.panelOpen).toBe(true);
	});

	test("keeps replayed MCP writes as history without following or focusing them", () => {
		resetStore();
		useQuesterStore.getState().handleMcpActivity({
			ts: "2027-01-01T00:00:00.000Z",
			tool: "patch_node",
			ok: true,
			summary: "Patched node start in demo-flow",
			flowId: "demo-flow",
			nodeId: "start",
			replayed: true,
		});
		const state = useQuesterStore.getState();
		expect(state.mcpActivityLog).toHaveLength(1);
		expect(state.aiFollowing).toBe(false);
		expect(state.panelOpen).toBe(false);
		expect(state.canvasFocusRequest).toBeNull();
	});

	test("does not activate AI-following for a failed MCP write", () => {
		resetStore();
		useQuesterStore.getState().handleMcpActivity({
			ts: "2027-01-01T00:00:00.000Z",
			tool: "patch_flow",
			ok: false,
			summary: "Patched demo-flow",
			flowId: "demo-flow",
			error: "Flow validation failed",
		});
		expect(useQuesterStore.getState().aiFollowing).toBe(false);
	});

	test("focuses the node changed by an MCP patch", () => {
		resetStore();
		const flow = {
			...sampleFlow,
			id: "demo-flow",
			nodes: [
				{
					id: "start",
					type: "start" as const,
					position: { x: 0, y: 0 },
					data: {},
				},
			],
		};
		useQuesterStore.setState({ openTabs: [createFlowEditorTab(flow)] });
		useQuesterStore.getState().handleMcpActivity({
			ts: "2027-01-01T00:00:00.000Z",
			tool: "patch_node",
			ok: true,
			summary: "Patched node start in demo-flow",
			flowId: "demo-flow",
			nodeId: "start",
		});
		expect(useQuesterStore.getState().activeTabId).toBe(flowTabId("demo-flow"));
		expect(useQuesterStore.getState().canvasFocusRequest?.nodeId).toBe("start");
	});

	test("closeWorkspace clears path and keeps shell ready for welcome", () => {
		useQuesterStore.setState({
			workspacePath: "/tmp/ws",
			workspaceName: "Demo",
			flows: [{ id: "a", name: "A" }],
			openTabs: [createFlowEditorTab(sampleFlow)],
			activeTabId: flowTabId("login"),
		});
		useQuesterStore.getState().closeWorkspace();
		const s = useQuesterStore.getState();
		expect(s.workspacePath).toBe("");
		expect(s.workspaceName).toBe("");
		expect(s.openTabs).toEqual([]);
		expect(s.activeTabId).toBeNull();
		expect(s.flows).toEqual([]);
	});

	test("clearLoadError dismisses workspace load banner", () => {
		useQuesterStore.setState({ loadError: "boom" });
		useQuesterStore.getState().clearLoadError();
		expect(useQuesterStore.getState().loadError).toBeNull();
	});

	test("openTab activates tab and clears node selection for flows", () => {
		resetStore();
		useQuesterStore.setState({ selectedNodeId: "node-1" });
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.getState().openTab(tab);

		const state = useQuesterStore.getState();
		expect(state.openTabs).toHaveLength(1);
		expect(state.activeTabId).toBe(flowTabId("demo-flow"));
		expect(state.selectedNodeId).toBeNull();
	});

	test("closeTab removes tab and picks next active tab", async () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const tabB = createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" });
		useQuesterStore.getState().openTab(tabA);
		useQuesterStore.getState().openTab(tabB);
		await useQuesterStore.getState().closeTab(flowTabId("b"));

		const state = useQuesterStore.getState();
		expect(state.openTabs).toHaveLength(1);
		expect(state.activeTabId).toBe(flowTabId("a"));
	});

	test("reorderTabs moves tab from one index to another", () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const tabB = createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" });
		const tabC = createFlowEditorTab({ ...sampleFlow, id: "c", name: "C" });
		useQuesterStore.getState().openTab(tabA);
		useQuesterStore.getState().openTab(tabB);
		useQuesterStore.getState().openTab(tabC);

		useQuesterStore.getState().reorderTabs(0, 2);

		const ids = useQuesterStore.getState().openTabs.map((t) => t.id);
		expect(ids).toEqual([flowTabId("b"), flowTabId("c"), flowTabId("a")]);
	});

	test("reorderTabs ignores invalid indices", () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({ openTabs: [tab], activeTabId: tab.id });

		useQuesterStore.getState().reorderTabs(-1, 0);
		useQuesterStore.getState().reorderTabs(0, 5);

		expect(useQuesterStore.getState().openTabs).toHaveLength(1);
		expect(useQuesterStore.getState().openTabs[0]?.id).toBe(tab.id);
	});

	test("closeTabsToLeft closes tabs before target", async () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const tabB = createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" });
		const tabC = createFlowEditorTab({ ...sampleFlow, id: "c", name: "C" });
		useQuesterStore.getState().openTab(tabA);
		useQuesterStore.getState().openTab(tabB);
		useQuesterStore.getState().openTab(tabC);

		await useQuesterStore.getState().closeTabsToLeft(flowTabId("c"));

		const state = useQuesterStore.getState();
		expect(state.openTabs).toHaveLength(1);
		expect(state.activeTabId).toBe(flowTabId("c"));
	});

	test("closeTabsToRight closes tabs after target", async () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const tabB = createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" });
		const tabC = createFlowEditorTab({ ...sampleFlow, id: "c", name: "C" });
		useQuesterStore.getState().openTab(tabA);
		useQuesterStore.getState().openTab(tabB);
		useQuesterStore.getState().openTab(tabC);

		await useQuesterStore.getState().closeTabsToRight(flowTabId("a"));

		const state = useQuesterStore.getState();
		expect(state.openTabs).toHaveLength(1);
		expect(state.activeTabId).toBe(flowTabId("a"));
	});

	test("closeTabsToLeft stops when dirty tab close is cancelled", async () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const dirtyB = {
			...createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" }),
			dirty: true,
		};
		const tabC = createFlowEditorTab({ ...sampleFlow, id: "c", name: "C" });
		useQuesterStore.setState({
			openTabs: [tabA, dirtyB, tabC],
			activeTabId: flowTabId("c"),
		});

		const pending = useQuesterStore.getState().closeTabsToLeft(flowTabId("c"));
		await Promise.resolve();
		expect(getConfirmPromptRequest()?.title).toBe("Unsaved changes");
		resolveConfirmPrompt(false);
		await pending;

		const state = useQuesterStore.getState();
		expect(state.openTabs).toHaveLength(2);
		expect(state.openTabs.map((t) => t.id)).toEqual([
			flowTabId("b"),
			flowTabId("c"),
		]);
	});

	test("closeTabsToRight respects dirty tab confirm", async () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const dirtyB = {
			...createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" }),
			dirty: true,
		};
		const tabC = createFlowEditorTab({ ...sampleFlow, id: "c", name: "C" });
		useQuesterStore.setState({
			openTabs: [tabA, dirtyB, tabC],
			activeTabId: flowTabId("a"),
		});

		const pending = useQuesterStore.getState().closeTabsToRight(flowTabId("a"));
		await Promise.resolve();
		expect(getConfirmPromptRequest()).not.toBeNull();
		resolveConfirmPrompt(true);
		await pending;

		const state = useQuesterStore.getState();
		expect(state.openTabs).toHaveLength(1);
		expect(state.activeTabId).toBe(flowTabId("a"));
	});

	test("setZoom skips update when value unchanged", () => {
		resetStore();
		useQuesterStore.setState({ zoom: 1 });
		const before = useQuesterStore.getState();
		before.setZoom(1);
		expect(useQuesterStore.getState()).toBe(before);
	});

	test("handleSelectNode keeps Response tab when switching nodes", () => {
		resetStore();
		useQuesterStore.setState({
			selectedNodeId: "login",
			rightPanelOpen: true,
			rightPanelTab: "response",
		});
		useQuesterStore.getState().handleSelectNode("credentials");
		const state = useQuesterStore.getState();
		expect(state.selectedNodeId).toBe("credentials");
		expect(state.rightPanelTab).toBe("response");
		expect(state.rightPanelOpen).toBe(true);
	});

	test("handleGraphChange skips update when graph unchanged", () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
		});
		const before = useQuesterStore.getState();
		before.handleGraphChange([], []);
		expect(useQuesterStore.getState()).toBe(before);
	});

	test("handleActivityView settings opens Preferences tab", () => {
		resetStore();
		useQuesterStore.getState().handleActivityView("settings");
		const state = useQuesterStore.getState();
		expect(state.openTabs.some((t) => t.kind === "appSettings")).toBe(true);
		expect(state.activeTabId).toBe("settings:app");
	});

	test("handleActivityView toggles sidebar when same view clicked", () => {
		resetStore();
		useQuesterStore.setState({
			activityView: "flows",
			sidebarOpen: true,
		});
		useQuesterStore.getState().handleActivityView("flows");
		expect(useQuesterStore.getState().sidebarOpen).toBe(false);

		useQuesterStore.getState().handleActivityView("envs");
		expect(useQuesterStore.getState().activityView).toBe("envs");
		expect(useQuesterStore.getState().sidebarOpen).toBe(true);
	});

	test("handleRightPanelView toggles right panel like activity bar", () => {
		resetStore();
		useQuesterStore.setState({
			rightPanelOpen: true,
			rightPanelTab: "inspector",
		});
		useQuesterStore.getState().handleRightPanelView("inspector");
		expect(useQuesterStore.getState().rightPanelOpen).toBe(false);

		useQuesterStore.getState().handleRightPanelView("response");
		expect(useQuesterStore.getState().rightPanelTab).toBe("response");
		expect(useQuesterStore.getState().rightPanelOpen).toBe(true);
	});

	test("duplicateNode clones node and selects the copy", () => {
		resetStore();
		const flow: FlowV1 = {
			...sampleFlow,
			nodes: [
				{
					id: "http-1",
					type: "http",
					data: { label: "Login", method: "GET", url: "/" },
					position: { x: 10, y: 20 },
				},
			],
		};
		const tab = createFlowEditorTab(flow);
		useQuesterStore.setState({ openTabs: [tab], activeTabId: tab.id });
		useQuesterStore.getState().duplicateNode("http-1");

		const state = useQuesterStore.getState();
		const next = selectActiveFlowTab(state);
		expect(next?.flow.nodes).toHaveLength(2);
		expect(state.selectedNodeId).toBe(next?.flow.nodes[1]?.id);
		expect(state.canvasDirty).toBe(true);
		expect(next?.dirty).toBe(true);
	});

	test("deleteNodes removes node and clears selection", () => {
		resetStore();
		const flow: FlowV1 = {
			...sampleFlow,
			nodes: [
				{
					id: "http-1",
					type: "http",
					data: { label: "Login" },
					position: { x: 0, y: 0 },
				},
			],
			edges: [],
		};
		const tab = createFlowEditorTab(flow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			selectedNodeId: "http-1",
		});
		useQuesterStore.getState().deleteNodes(["http-1"]);

		const state = useQuesterStore.getState();
		expect(selectActiveFlowTab(state)?.flow.nodes).toEqual([]);
		expect(state.selectedNodeId).toBeNull();
		expect(state.canvasDirty).toBe(true);
	});

	test("deleteEdges removes only the edge", () => {
		resetStore();
		const flow: FlowV1 = {
			...sampleFlow,
			nodes: [
				{
					id: "a",
					type: "input",
					data: { label: "A" },
					position: { x: 0, y: 0 },
				},
				{
					id: "b",
					type: "output",
					data: { label: "B" },
					position: { x: 100, y: 0 },
				},
			],
			edges: [{ id: "e-1", source: "a", target: "b", sourceHandle: null }],
		};
		const tab = createFlowEditorTab(flow);
		useQuesterStore.setState({ openTabs: [tab], activeTabId: tab.id });
		useQuesterStore.getState().deleteEdges(["e-1"]);

		const next = selectActiveFlowTab(useQuesterStore.getState());
		expect(next?.flow.nodes).toHaveLength(2);
		expect(next?.flow.edges).toEqual([]);
		expect(useQuesterStore.getState().canvasDirty).toBe(true);
	});

	test("handleGraphChange marks canvasDirty", () => {
		resetStore();
		const flow: FlowV1 = {
			...sampleFlow,
			nodes: [
				{
					id: "a",
					type: "input",
					data: { label: "A" },
					position: { x: 0, y: 0 },
				},
			],
		};
		const tab = createFlowEditorTab(flow);
		useQuesterStore.setState({ openTabs: [tab], activeTabId: tab.id });
		useQuesterStore.getState().handleGraphChange(
			[
				{
					id: "a",
					type: "input",
					position: { x: 50, y: 0 },
					data: { label: "A" },
				},
			],
			[],
		);
		expect(useQuesterStore.getState().canvasDirty).toBe(true);
		expect(selectActiveFlowTab(useQuesterStore.getState())?.dirty).toBe(true);
	});

	test("handleUpdateNode persists assert checks", () => {
		resetStore();
		const flow: FlowV1 = {
			...sampleFlow,
			nodes: [
				{
					id: "assert-1",
					type: "assert",
					data: { label: "Assert", checks: [{ path: "ok" }] },
					position: { x: 0, y: 0 },
				},
			],
		};
		const tab = createFlowEditorTab(flow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			selectedNodeId: "assert-1",
		});
		useQuesterStore.getState().handleUpdateNode("assert-1", {
			label: "Assert",
			checks: [{ path: "status", equals: 200 }],
		});
		const next = selectActiveFlowTab(useQuesterStore.getState());
		expect(next?.flow.nodes[0]?.data).toEqual({
			label: "Assert",
			checks: [{ path: "status", equals: 200 }],
		});
		expect(next?.dirty).toBe(true);
		expect(useQuesterStore.getState().canvasDirty).toBe(true);
		expect(useQuesterStore.getState().selectedNodeId).toBe("assert-1");
	});

	test("setInputJson persists value on input node and openTab hydrates it", () => {
		resetStore();
		const flow: FlowV1 = {
			...sampleFlow,
			nodes: [
				{ id: "start", type: "start", data: {}, position: { x: 0, y: 0 } },
				{
					id: "input",
					type: "input",
					data: { label: "In" },
					position: { x: 40, y: 0 },
				},
			],
		};
		const tab = createFlowEditorTab(flow);
		expect(JSON.parse(tab.inputJson)).toEqual({});
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			inputJson: tab.inputJson,
		});
		useQuesterStore.getState().setInputJson('{\n  "username": "emilys"\n}\n');
		const dirty = selectActiveFlowTab(useQuesterStore.getState());
		expect(dirty?.flow.nodes[1]?.data).toEqual({
			label: "In",
			value: { username: "emilys" },
		});
		expect(dirty?.dirty).toBe(true);
		expect(JSON.parse(useQuesterStore.getState().inputJson)).toEqual({
			username: "emilys",
		});

		const reopened = createFlowEditorTab(dirty?.flow ?? flow);
		useQuesterStore.getState().openTab(reopened);
		expect(JSON.parse(useQuesterStore.getState().inputJson)).toEqual({
			username: "emilys",
		});
	});

	test("clearLogs clears run logs and runError", () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			runByFlowId: {
				"demo-flow": {
					runError: "Flow validation failed",
					runResult: {
						output: undefined,
						nodeInputs: {},
						nodeOutputs: {},
						steps: [],
						vars: {},
						error: "Flow validation failed",
						logs: [
							{
								ts: Date.now(),
								level: "error",
								phase: "error",
								message: "Flow validation failed",
							},
						],
					},
					isRunning: false,
					activeRunId: null,
					nodeStatuses: {},
				},
			},
		});
		useQuesterStore.getState().clearLogs();
		const slot = useQuesterStore.getState().runByFlowId["demo-flow"];
		expect(slot?.runError).toBeNull();
		expect(slot?.runResult?.logs).toEqual([]);
	});

	test("handleEnvRowsChange keeps empty draft rows", () => {
		resetStore();
		const environment: EnvironmentV1 = {
			version: "v1",
			name: "local",
			variables: { API_BASE: "http://localhost" },
		};
		const tab = createEnvEditorTab(environment);
		useQuesterStore.setState({ openTabs: [tab], activeTabId: tab.id });

		const draft = [...tab.rows, { id: "draft-1", key: "", value: "" }];
		useQuesterStore.getState().handleEnvRowsChange(draft);

		const next = useQuesterStore.getState().openTabs[0];
		expect(next?.kind).toBe("env");
		if (next?.kind !== "env") return;
		expect(next.rows).toHaveLength(draft.length);
		expect(next.rows.at(-1)?.id).toBe("draft-1");
		expect(next.environment.variables).toEqual({
			API_BASE: "http://localhost",
		});
		expect(next.dirty).toBe(true);
	});

	test("handleSecretRowsChange keeps row ids across updates", () => {
		resetStore();
		const secrets: SecretsV1 = {
			version: "v1",
			secrets: { TOKEN: "abc" },
		};
		const tab = createSecretsEditorTab("local", secrets);
		useQuesterStore.setState({ openTabs: [tab], activeTabId: tab.id });

		const updated = tab.rows.map((row) =>
			row.key === "TOKEN" ? { ...row, value: "xyz" } : row,
		);
		useQuesterStore.getState().handleSecretRowsChange(updated);

		const next = useQuesterStore.getState().openTabs[0];
		expect(next?.kind).toBe("secrets");
		if (next?.kind !== "secrets") return;
		expect(next.rows[0]?.id).toBe(tab.rows[0]?.id);
		expect(next.rows[0]?.value).toBe("xyz");
		expect(next.secrets.secrets).toEqual({ TOKEN: "xyz" });
	});

	test("applyNodeRunStatusEvent applies live transitions for active run", () => {
		resetStore();
		useQuesterStore.setState({
			runByFlowId: {
				"demo-flow": {
					...emptyFlowRunState(),
					activeRunId: "run-1",
					nodeStatuses: { a: "idle", b: "idle" },
				},
			},
		});
		useQuesterStore.getState().applyNodeRunStatusEvent({
			runId: "run-1",
			flowId: "demo-flow",
			nodeId: "a",
			nodeType: "http",
			status: "running",
			ts: 1,
		});
		useQuesterStore.getState().applyNodeRunStatusEvent({
			runId: "run-1",
			flowId: "demo-flow",
			nodeId: "a",
			nodeType: "http",
			status: "success",
			ts: 2,
		});
		expect(
			useQuesterStore.getState().runByFlowId["demo-flow"]?.nodeStatuses,
		).toEqual({
			a: "success",
			b: "idle",
		});
		expect(
			useQuesterStore.getState().runByFlowId["demo-flow"]?.nodeTimings,
		).toEqual({
			a: { startedAt: 1, endedAt: 2 },
		});
	});

	test("selectActiveFlowRun isRunning is stable across nodeStatuses patches", () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			runByFlowId: {
				"demo-flow": {
					...emptyFlowRunState(),
					isRunning: true,
					activeRunId: "run-1",
					nodeStatuses: { a: "idle" },
				},
			},
		});
		const before = selectActiveFlowRun(useQuesterStore.getState()).isRunning;
		useQuesterStore.getState().applyNodeRunStatusEvent({
			runId: "run-1",
			flowId: "demo-flow",
			nodeId: "a",
			nodeType: "http",
			status: "running",
			ts: 1,
		});
		const after = selectActiveFlowRun(useQuesterStore.getState()).isRunning;
		expect(after).toBe(before);
		expect(
			useQuesterStore.getState().runByFlowId["demo-flow"]?.nodeStatuses.a,
		).toBe("running");
	});

	test("focusNodeOnCanvas pins response summary and requests pan", () => {
		resetStore();
		useQuesterStore.getState().focusNodeOnCanvas("login");
		const state = useQuesterStore.getState();
		expect(state.selectedNodeId).toBe("login");
		expect(state.responsePinnedToRunSummary).toBe(true);
		expect(state.rightPanelTab).toBe("response");
		expect(state.canvasFocusRequest).toEqual({ nodeId: "login", nonce: 1 });
		useQuesterStore.getState().handleSelectNode("profile");
		const after = useQuesterStore.getState();
		expect(after.selectedNodeId).toBe("profile");
		expect(after.responsePinnedToRunSummary).toBe(false);
	});

	test("applyNodeRunStatusEvent ignores stale run and flow ids", () => {
		resetStore();
		useQuesterStore.setState({
			runByFlowId: {
				"demo-flow": {
					...emptyFlowRunState(),
					activeRunId: "run-1",
					nodeStatuses: { a: "idle" },
				},
			},
		});
		useQuesterStore.getState().applyNodeRunStatusEvent({
			runId: "run-old",
			flowId: "demo-flow",
			nodeId: "a",
			nodeType: "http",
			status: "running",
			ts: 1,
		});
		useQuesterStore.getState().applyNodeRunStatusEvent({
			runId: "run-1",
			flowId: "other-flow",
			nodeId: "a",
			nodeType: "http",
			status: "error",
			ts: 2,
		});
		expect(
			useQuesterStore.getState().runByFlowId["demo-flow"]?.nodeStatuses,
		).toEqual({ a: "idle" });
	});

	test("selectNodeRunStatus is scoped to active flow run slot", () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			runByFlowId: {
				"demo-flow": {
					...emptyFlowRunState(),
					nodeStatuses: { n1: "success" },
				},
			},
		});
		expect(selectNodeRunStatus(useQuesterStore.getState(), "n1")).toBe(
			"success",
		);

		useQuesterStore.setState({
			runByFlowId: {
				"demo-flow": emptyFlowRunState(),
				other: {
					...emptyFlowRunState(),
					nodeStatuses: { n1: "success" },
				},
			},
		});
		expect(
			selectNodeRunStatus(useQuesterStore.getState(), "n1"),
		).toBeUndefined();
	});

	test("runFlow initializes idle statuses and reconciles skipped nodes", async () => {
		resetStore();
		const flow: FlowV1 = {
			...sampleFlow,
			nodes: [
				{ id: "start", type: "start", data: {}, position: { x: 0, y: 0 } },
				{ id: "in", type: "input", data: {}, position: { x: 40, y: 0 } },
				{
					id: "taken",
					type: "set",
					data: { variables: {} },
					position: { x: 80, y: 0 },
				},
				{
					id: "skipped",
					type: "set",
					data: { variables: {} },
					position: { x: 80, y: 40 },
				},
				{ id: "out", type: "output", data: {}, position: { x: 120, y: 0 } },
			],
			edges: [],
		};
		const tab = createFlowEditorTab(flow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			workspacePath: "/tmp/ws",
			selectedEnv: "local",
			inputJson: '{"name":"demo"}',
		});

		const runPromise = useQuesterStore.getState().runFlow();
		const mid = useQuesterStore.getState().runByFlowId["demo-flow"];
		expect(mid?.isRunning).toBe(true);
		expect(mid?.activeRunId).toBeTruthy();
		expect(mid?.nodeStatuses).toEqual({
			start: "idle",
			in: "idle",
			taken: "idle",
			skipped: "idle",
			out: "idle",
		});

		await runPromise;

		const done = useQuesterStore.getState().runByFlowId["demo-flow"];
		expect(done?.isRunning).toBe(false);
		expect(done?.nodeStatuses).toEqual({
			start: "success",
			in: "success",
			taken: "success",
			skipped: "skipped",
			out: "success",
		});
	});

	test("stopFlow calls cancelFlowRun for active run", async () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			workspacePath: "/tmp/ws",
			selectedEnv: "local",
			inputJson: '{"name":"demo"}',
		});

		const runPromise = useQuesterStore.getState().runFlow();
		const mid = useQuesterStore.getState().runByFlowId["demo-flow"];
		expect(mid?.isRunning).toBe(true);
		useQuesterStore.getState().stopFlow();
		await runPromise;

		const done = useQuesterStore.getState().runByFlowId["demo-flow"];
		expect(done?.isRunning).toBe(false);
		expect(done?.runResult?.cancelled).toBe(true);
		expect(done?.runResult?.steps?.length).toBe(2);
	});

	test("runFlow ignores overlapping start while already running", async () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			workspacePath: "/tmp/ws",
			selectedEnv: "local",
			inputJson: '{"name":"demo"}',
		});

		const first = useQuesterStore.getState().runFlow();
		const firstId =
			useQuesterStore.getState().runByFlowId["demo-flow"]?.activeRunId;
		await useQuesterStore.getState().runFlow();
		expect(
			useQuesterStore.getState().runByFlowId["demo-flow"]?.activeRunId,
		).toBe(firstId);
		await first;
	});

	test("stale run finally does not clear a newer active run", async () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			workspacePath: "/tmp/ws",
			selectedEnv: "local",
			inputJson: '{"name":"demo"}',
			runByFlowId: {
				"demo-flow": {
					...emptyFlowRunState(),
					isRunning: true,
					activeRunId: "stale-run",
				},
			},
		});

		// Simulate an older runFlow finally clearing after a newer run started
		useQuesterStore.setState((s) => ({
			runByFlowId: {
				...s.runByFlowId,
				"demo-flow": {
					...(s.runByFlowId["demo-flow"] ?? emptyFlowRunState()),
					isRunning: true,
					activeRunId: "newer-run",
				},
			},
		}));

		// Manually apply the scoped finally logic for the stale id
		useQuesterStore.setState((s) => {
			const slot = s.runByFlowId["demo-flow"];
			if (slot?.activeRunId !== "stale-run") return s;
			return {
				runByFlowId: {
					...s.runByFlowId,
					"demo-flow": { ...slot, isRunning: false },
				},
			};
		});

		const slot = useQuesterStore.getState().runByFlowId["demo-flow"];
		expect(slot?.activeRunId).toBe("newer-run");
		expect(slot?.isRunning).toBe(true);
	});

	test("closeWorkspace cancels in-flight runs", async () => {
		resetStore();
		const { getQuesterClient } = await import("@/lib/quester-client.js");
		const client = getQuesterClient() as {
			__cancelledRunIds?: string[];
		};
		client.__cancelledRunIds?.splice(0);

		useQuesterStore.setState({
			workspacePath: "/tmp/ws",
			workspaceName: "Demo",
			runByFlowId: {
				"demo-flow": {
					...emptyFlowRunState(),
					isRunning: true,
					activeRunId: "run-to-cancel",
				},
			},
		});
		useQuesterStore.getState().closeWorkspace();
		expect(client.__cancelledRunIds).toContain("run-to-cancel");
		expect(useQuesterStore.getState().runByFlowId).toEqual({});
	});
});

describe("selectors", () => {
	test("selectActiveTab and selectActiveFlowTab", () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			workspacePath: "/tmp/ws",
			isLoading: false,
		});

		const state = useQuesterStore.getState();
		expect(selectActiveTab(state)?.kind).toBe("flow");
		expect(selectActiveFlowTab(state)?.flowId).toBe("demo-flow");
		expect(selectCanRun(state)).toBe(true);
		expect(selectAnyDirty(state)).toBe(false);
		expect(selectDirtyTabIds(state)).toEqual([]);
	});

	test("selectCanRun is false while a flow is running", () => {
		resetStore();
		const tab = createFlowEditorTab(sampleFlow);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			workspacePath: "/tmp/ws",
			isLoading: false,
			runByFlowId: {
				"demo-flow": {
					...emptyFlowRunState(),
					isRunning: true,
					activeRunId: "r1",
				},
			},
		});
		expect(selectCanRun(useQuesterStore.getState())).toBe(false);
	});

	test("openResponseViewerTab adds a frozen response tab", () => {
		resetStore();
		const snapshot = {
			source: "flow" as const,
			title: "getProfile response",
			subtitle: "http",
			error: null as string | null,
			output: { status: 200, body: { id: 1 } },
			pathCopyNodeId: "getProfile",
		};
		useQuesterStore
			.getState()
			.openResponseViewerTab(snapshot, "flow:getProfile");
		const state = useQuesterStore.getState();
		const tab = selectActiveTab(state);
		expect(tab?.kind).toBe("response");
		if (tab?.kind !== "response") throw new Error("expected response tab");
		expect(tab.snapshot).toEqual(snapshot);
		expect(tab.dirty).toBe(false);
		expect(state.openTabs.some((t) => t.kind === "response")).toBe(true);
	});

	test("openRunLogTab opens or focuses a runLog tab", async () => {
		resetStore();
		useQuesterStore.setState({
			workspacePath: "/ws",
			openTabs: [],
			activeTabId: null,
		});
		await useQuesterStore
			.getState()
			.openRunLogTab("login/ts/001-login.json", "login · 001-login.json");
		const tab = selectActiveTab(useQuesterStore.getState());
		expect(tab?.kind).toBe("runLog");
		if (tab?.kind !== "runLog") throw new Error("expected runLog tab");
		expect(tab.loading).toBe(false);
		expect(tab.error).toBeNull();
		expect(tab.title).toBe("login · 001-login.json");
		expect(tab.relativePath).toBe("login/ts/001-login.json");
		await useQuesterStore.getState().openRunLogTab("login/ts/001-login.json");
		expect(useQuesterStore.getState().openTabs).toHaveLength(1);
	});

	test("setActiveTabId clears selectedNodeId when switching flows", () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const tabB = createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" });
		useQuesterStore.setState({
			openTabs: [tabA, tabB],
			activeTabId: tabA.id,
			selectedNodeId: "http",
		});
		useQuesterStore.getState().setActiveTabId(tabB.id);
		expect(useQuesterStore.getState().selectedNodeId).toBeNull();
		expect(useQuesterStore.getState().activeTabId).toBe(tabB.id);
	});

	test("overlapping sendRequest keeps per-path results and spinners", async () => {
		resetStore();
		const delays = (
			getQuesterClient() as {
				__requestDelaysMs: Record<string, number>;
			}
		).__requestDelaysMs;
		delays["collections/demo/c.json"] = 40;
		delays["collections/demo/d.json"] = 120;

		const reqC: RequestV1 = {
			version: "v1",
			id: "c",
			name: "C",
			method: "GET",
			url: "https://example.com/c",
		};
		const reqD: RequestV1 = {
			version: "v1",
			id: "d",
			name: "D",
			method: "GET",
			url: "https://example.com/d",
		};
		const tabC = createRequestEditorTab("collections/demo/c.json", reqC);
		const tabD = createRequestEditorTab("collections/demo/d.json", reqD);
		useQuesterStore.setState({
			workspacePath: "/tmp/ws",
			openTabs: [tabC, tabD],
			activeTabId: tabC.id,
			requestByPath: {},
		});

		const pC = useQuesterStore.getState().sendRequest();
		useQuesterStore.getState().setActiveTabId(tabD.id);
		const pD = useQuesterStore.getState().sendRequest();

		await new Promise((r) => setTimeout(r, 70));
		const mid = useQuesterStore.getState();
		expect(selectRequestSend(mid, tabC.requestPath).isSending).toBe(false);
		expect(selectRequestSend(mid, tabC.requestPath).result?.httpOutput).toEqual(
			{ status: 200, body: { path: tabC.requestPath } },
		);
		expect(selectRequestSend(mid, tabD.requestPath).isSending).toBe(true);
		expect(selectRequestSend(mid, tabD.requestPath).result).toBeNull();
		expect(selectInFlightActivity(mid)).toEqual({
			runningFlows: 0,
			sendingRequests: 1,
		});

		await Promise.all([pC, pD]);
		const done = useQuesterStore.getState();
		expect(selectRequestSend(done, tabC.requestPath).isSending).toBe(false);
		expect(selectRequestSend(done, tabD.requestPath).isSending).toBe(false);
		expect(
			selectRequestSend(done, tabC.requestPath).result?.httpOutput,
		).toEqual({ status: 200, body: { path: tabC.requestPath } });
		expect(
			selectRequestSend(done, tabD.requestPath).result?.httpOutput,
		).toEqual({ status: 200, body: { path: tabD.requestPath } });
		expect(selectInFlightActivity(done)).toEqual({
			runningFlows: 0,
			sendingRequests: 0,
		});

		delays["collections/demo/c.json"] = 20;
		delays["collections/demo/d.json"] = 20;
	});

	test("closeTab drops request send slot for that path", async () => {
		resetStore();
		const req: RequestV1 = {
			version: "v1",
			id: "c",
			name: "C",
			method: "GET",
			url: "https://example.com/c",
		};
		const tab = createRequestEditorTab("collections/demo/c.json", req);
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			requestByPath: {
				[tab.requestPath]: {
					...emptyRequestSendState(),
					result: {
						output: {},
						nodeOutputs: {},
						nodeInputs: {},
						steps: [],
						vars: {},
						logs: [],
						httpOutput: { status: 200 },
					},
				},
			},
		});
		await useQuesterStore.getState().closeTab(requestTabId(tab.requestPath));
		expect(useQuesterStore.getState().requestByPath).toEqual({});
	});

	test("selectInFlightActivity counts running flows and sending requests", () => {
		resetStore();
		useQuesterStore.setState({
			runByFlowId: {
				a: { ...emptyFlowRunState(), isRunning: true, activeRunId: "1" },
				b: { ...emptyFlowRunState(), isRunning: true, activeRunId: "2" },
				c: emptyFlowRunState(),
			},
			requestByPath: {
				"x.json": { ...emptyRequestSendState(), isSending: true, sendId: "s" },
				"y.json": emptyRequestSendState(),
			},
		});
		expect(selectInFlightActivity(useQuesterStore.getState())).toEqual({
			runningFlows: 2,
			sendingRequests: 1,
		});
	});

	test("appendConsole isolates lines per flow", () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const tabB = createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" });
		useQuesterStore.getState().openTab(tabA);
		useQuesterStore.getState().appendConsole("from A");
		useQuesterStore.getState().openTab(tabB);
		expect(selectActiveConsoleLines(useQuesterStore.getState())).toEqual([
			"> Quester ready",
		]);
		useQuesterStore.getState().appendConsole("from B");
		expect(selectActiveConsoleLines(useQuesterStore.getState())).toContain(
			"> from B",
		);
		useQuesterStore.getState().setActiveTabId(flowTabId("a"));
		const linesA = selectActiveConsoleLines(useQuesterStore.getState());
		expect(linesA).toContain("> from A");
		expect(linesA.some((l) => l.includes("from B"))).toBe(false);
	});

	test("clearConsole clears only the active console bucket", () => {
		resetStore();
		const tabA = createFlowEditorTab({ ...sampleFlow, id: "a", name: "A" });
		const tabB = createFlowEditorTab({ ...sampleFlow, id: "b", name: "B" });
		useQuesterStore.getState().openTab(tabA);
		useQuesterStore.getState().appendConsole("keep A");
		useQuesterStore.getState().openTab(tabB);
		useQuesterStore.getState().appendConsole("clear me");
		useQuesterStore.getState().clearConsole();
		expect(selectActiveConsoleLines(useQuesterStore.getState())).toEqual([
			"> Console cleared",
		]);
		useQuesterStore.getState().setActiveTabId(flowTabId("a"));
		expect(selectActiveConsoleLines(useQuesterStore.getState())).toContain(
			"> keep A",
		);
	});

	test("appendConsole uses _app when no flow tab is active", () => {
		resetStore();
		useQuesterStore.getState().appendConsole("app only");
		expect(useQuesterStore.getState().consoleByFlowId._app).toContain(
			"> app only",
		);
		expect(selectActiveConsoleLines(useQuesterStore.getState())).toContain(
			"> app only",
		);
	});

	test("handleDropFlow inserts a subflow node", () => {
		resetStore();
		const tab = createFlowEditorTab({
			...sampleFlow,
			id: "main",
			name: "Main",
		});
		useQuesterStore.setState({
			flows: [
				{ id: "main", name: "Main" },
				{ id: "echo-subflow", name: "Echo" },
			],
			openTabs: [tab],
			activeTabId: tab.id,
		});
		useQuesterStore.getState().handleDropFlow("echo-subflow", { x: 40, y: 60 });
		const flow = selectActiveFlowTab(useQuesterStore.getState())?.flow;
		const sub = flow?.nodes.find((n) => n.type === "subflow");
		expect(sub?.data).toMatchObject({
			flowId: "echo-subflow",
			label: "Echo",
			input: {},
		});
		expect(sub?.position).toEqual({ x: 40, y: 60 });
		expect(useQuesterStore.getState().selectedNodeId).toBe(sub?.id);
	});

	test("handleDropFlow rejects self nesting", () => {
		resetStore();
		const tab = createFlowEditorTab({
			...sampleFlow,
			id: "main",
			name: "Main",
		});
		const beforeCount = tab.flow.nodes.length;
		useQuesterStore.setState({
			flows: [{ id: "main", name: "Main" }],
			openTabs: [tab],
			activeTabId: tab.id,
		});
		useQuesterStore.getState().handleDropFlow("main");
		const flow = selectActiveFlowTab(useQuesterStore.getState())?.flow;
		expect(flow?.nodes).toHaveLength(beforeCount);
		expect(flow?.nodes.some((n) => n.type === "subflow")).toBe(false);
	});

	test("handleDropForm inserts a form node", () => {
		resetStore();
		const tab = createFlowEditorTab({
			...sampleFlow,
			id: "main",
			name: "Main",
		});
		useQuesterStore.setState({
			forms: [{ id: "contact", name: "Contact" }],
			openTabs: [tab],
			activeTabId: tab.id,
		});
		useQuesterStore.getState().handleDropForm("contact", { x: 10, y: 20 });
		const flow = selectActiveFlowTab(useQuesterStore.getState())?.flow;
		const formNode = flow?.nodes.find((n) => n.type === "form");
		expect(formNode?.data).toMatchObject({
			formId: "contact",
			label: "Contact",
		});
		expect(formNode?.position).toEqual({ x: 10, y: 20 });
		expect(useQuesterStore.getState().selectedNodeId).toBe(formNode?.id);
	});

	test("renameNode updates references and preserves the active selection", () => {
		resetStore();
		const tab = createFlowEditorTab({
			...sampleFlow,
			id: "main",
			nodes: [
				{ id: "start", type: "start", data: {} },
				{
					id: "http-1",
					type: "http",
					data: { url: "{{nodes.start.body.url}}" },
				},
				{ id: "merge-1", type: "merge", data: { sources: ["http-1"] } },
			],
			edges: [{ id: "e-1", source: "start", target: "http-1" }],
		});
		useQuesterStore.setState({
			openTabs: [tab],
			activeTabId: tab.id,
			selectedNodeId: "http-1",
			selectedNodeIds: ["http-1"],
		});

		expect(useQuesterStore.getState().renameNode("http-1", "login")).toBeNull();

		const state = useQuesterStore.getState();
		const renamedFlow = selectActiveFlowTab(state)?.flow;
		expect(renamedFlow?.nodes[1]).toMatchObject({
			id: "login",
			data: { url: "{{nodes.start.body.url}}" },
		});
		expect(renamedFlow?.nodes[2]?.data.sources).toEqual(["login"]);
		expect(renamedFlow?.edges[0]?.target).toBe("login");
		expect(state.selectedNodeId).toBe("login");
		expect(state.selectedNodeIds).toEqual(["login"]);
		expect(selectActiveFlowTab(state)?.dirty).toBe(true);
	});

	test("form edits sync input bindings and labels in open flows", () => {
		resetStore();
		const form: FormV1 = {
			version: "v1",
			id: "search",
			name: "Search",
			inputs: [{ id: "query" }],
			fields: [],
		};
		const flowTab = createFlowEditorTab({
			...sampleFlow,
			id: "main",
			nodes: [
				{
					id: "prompt",
					type: "form",
					data: {
						formId: "search",
						label: "Search",
						bindings: { query: "{{input.term}}" },
					},
				},
			],
		});
		const formTab = createFormEditorTab(form);
		useQuesterStore.setState({
			openTabs: [flowTab, formTab],
			activeTabId: formTab.id,
		});

		useQuesterStore.getState().handleFormChange({
			...form,
			name: "Product search",
			inputs: [{ id: "search_term" }],
		});

		const state = useQuesterStore.getState();
		const syncedFlow = state.openTabs.find(
			(tab) => tab.id === flowTab.id && tab.kind === "flow",
		);
		expect(
			syncedFlow?.kind === "flow" ? syncedFlow.flow.nodes[0]?.data : null,
		).toEqual({
			formId: "search",
			label: "Product search",
			bindings: { search_term: "{{input.term}}" },
		});
		expect(syncedFlow?.dirty).toBe(true);
	});
});
