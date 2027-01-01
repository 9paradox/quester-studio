import { mock } from "bun:test";
import type {
	EnvironmentV1,
	FlowV1,
	FormV1,
	WorkspaceV1,
} from "@quester-studio/schema";
import { FORM_VERSION } from "@quester-studio/schema";

const closeRequestListeners = new Set<() => void>();

export function requestMockWindowClose() {
	for (const listener of closeRequestListeners) listener();
}

function onMockCloseRequested(listener: () => void) {
	closeRequestListeners.add(listener);
	return () => closeRequestListeners.delete(listener);
}

export const SMOKE_WORKSPACE = "/smoke/workspace";

export const smokeManifest: WorkspaceV1 = {
	version: "v1",
	name: "Smoke Workspace",
	description: "Renderer smoke fixture",
	flowsDir: "flows",
	environmentsDir: "environments",
	collectionsDir: "collections",
	formsDir: "forms",
	settings: {
		http: {
			defaultHeaders: {},
			timeoutMs: 30_000,
		},
	},
};

export const smokeFlow: FlowV1 = {
	version: "v1",
	id: "smoke-flow",
	name: "Smoke Flow",
	nodes: [
		{
			id: "start",
			type: "start",
			position: { x: 0, y: 0 },
			data: {},
		},
		{
			id: "out",
			type: "output",
			position: { x: 220, y: 0 },
			data: { value: "{{nodes.start}}" },
		},
	],
	edges: [{ id: "e1", source: "start", target: "out" }],
};

export const smokeForm: FormV1 = {
	version: FORM_VERSION,
	id: "smoke-form",
	name: "Smoke Form",
	fields: [],
};

export const smokeEnvironment: EnvironmentV1 = {
	version: "v1",
	name: "local",
	variables: { API_BASE: "https://example.com" },
};

export const mockRpc = {
	rendererReady: async () => ({ ok: true as const }),
	confirmWindowClose: async () => ({ ok: true as const }),
	cancelWindowClose: async () => ({ ok: true as const }),
	getDefaultWorkspace: async () => SMOKE_WORKSPACE,
	pickWorkspaceFolder: async () => null,
	pickCollectionFile: async () => null,
	scaffoldWorkspace: async (path: string, name?: string) => ({
		root: path,
		name: name ?? "scaffolded",
		flowId: "hello",
	}),
	openWorkspaceSummary: async () => ({
		name: smokeManifest.name,
		root: SMOKE_WORKSPACE,
		envNames: ["local"],
		flowCount: 1,
		manifest: smokeManifest,
	}),
	loadWorkspaceManifest: async () => smokeManifest,
	saveWorkspaceManifest: async (_workspace: string, manifest: WorkspaceV1) =>
		manifest,
	listFlows: async () => [{ id: smokeFlow.id, name: smokeFlow.name }],
	listForms: async () => [{ id: smokeForm.id, name: smokeForm.name }],
	listEnvs: async () => ["local"],
	listSecretFiles: async () => [],
	listCollectionRequests: async () => [],
	listCollections: async () => [],
	loadFlow: async () => smokeFlow,
	loadForm: async () => smokeForm,
	loadEnvironment: async () => smokeEnvironment,
	listSecretNames: async () => [],
	readPathShapes: async () => null,
	writePathShapes: async () => ({ ok: true }),
	setAppTlsVerify: async () => ({ ok: true, verifyTls: true }),
	getAppTlsVerify: async () => ({ verifyTls: true }),
	setNativeChromeTheme: async () => ({
		ok: true as const,
		dark: true,
		theme: "system" as const,
	}),
	getMcpConfigSnippet: async (workspace: string) =>
		JSON.stringify({
			mcpServers: {
				quester: {
					command: "quester",
					args: ["mcp", "serve", "--workspace", workspace],
				},
			},
		}),
	watchWorkspaceFlows: async () => ({ ok: true as const }),
	stopWatchWorkspaceFlows: async () => ({ ok: true as const }),
	watchMcpActivity: async () => ({ ok: true as const, seeded: 0 }),
	stopWatchMcpActivity: async () => ({ ok: true as const }),
	startMcpServer: async () => ({
		running: true,
		workspace: SMOKE_WORKSPACE,
		pid: 1,
		error: null,
	}),
	stopMcpServer: async () => ({
		running: false,
		workspace: null,
		pid: null,
		error: null,
	}),
	getMcpServerStatus: async () => ({
		running: false,
		workspace: null,
		pid: null,
		error: null,
	}),
	executeFlowRpc: async () => ({
		output: {},
		nodeOutputs: {},
		nodeInputs: {},
		steps: [],
		vars: {},
		logs: [],
	}),
	submitFormRun: async () => ({ ok: true }),
	cancelFlowRun: async () => ({ ok: false }),
	saveFlow: async (flow: FlowV1) => flow,
	saveForm: async (form: FormV1) => form,
	createFlow: async () => smokeFlow,
	createForm: async () => smokeForm,
	deleteFlow: async () => ({ ok: true }),
	deleteForm: async () => ({ ok: true }),
	renameFlow: async () => smokeFlow,
	renameForm: async () => smokeForm,
	saveEnvironment: async (env: EnvironmentV1) => env,
	createEnvironment: async () => smokeEnvironment,
	loadSecretsFile: async () => ({ version: "v1" as const, secrets: {} }),
	saveSecretsFile: async (
		_w: string,
		_e: string,
		secrets: { version: "v1"; secrets: Record<string, string> },
	) => secrets,
	createSecretsFile: async () => ({
		version: "v1" as const,
		secrets: {},
	}),
	loadRequest: async () => ({
		version: "v1" as const,
		id: "req",
		name: "Request",
		method: "GET" as const,
		url: "https://example.com",
	}),
	saveRequest: async (_w: string, _p: string, request: unknown) => request,
	createRequest: async () => ({
		version: "v1" as const,
		id: "req",
		name: "Request",
		method: "GET" as const,
		url: "https://example.com",
	}),
	deleteRequest: async () => ({ ok: true }),
	createCollection: async () => ({ ok: true }),
	importCollection: async () => ({ imported: [], skipped: [] }),
	executeRequestRpc: async () => ({
		output: {},
		nodeOutputs: {},
		nodeInputs: {},
		steps: [],
		vars: {},
		logs: [],
		httpOutput: null,
	}),
	listRunTree: async () => [],
	readRunJson: async () => ({}),
	deleteRunPath: async () => ({ ok: true }),
	openPathInOs: async () => ({ ok: true }),
	onNodeRunStatus: () => () => {},
	onFormAwait: () => () => {},
};

/** Call before importing AppShell / quester-store in smoke tests. */
export function mockDesktopRpc() {
	mock.module("@/lib/quester-client.js", () => ({
		getQuesterClient: () => mockRpc,
		setQuesterClient: () => {},
		resetQuesterClientForTests: () => {},
	}));
	mock.module("@/lib/electrobun.js", () => ({
		desktopRpc: mockRpc,
		onNodeRunStatus: () => () => {},
		onFormAwait: () => () => {},
		onFlowFileChanged: () => () => {},
		onMcpActivity: () => () => {},
		onMcpServerStatus: () => () => {},
		onCloseRequested: onMockCloseRequested,
	}));
}
