import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { rememberWorkspacePath } from "@/lib/workspacePreference.js";
import {
	mockDesktopRpc,
	mockRpc,
	requestMockWindowClose,
	SMOKE_WORKSPACE,
} from "../../test/mockElectrobun.js";

function FlowCanvasStub() {
	return <div data-testid="flow-canvas-stub">Flow canvas</div>;
}

mockDesktopRpc();

mock.module(
	new URL("./FlowCanvas.tsx", import.meta.url).href.replace(/\\/g, "/"),
	() => ({
		FlowCanvas: FlowCanvasStub,
	}),
);

const { AppShell } = await import("./AppShell.js");
const { STABLE_EMPTY_FLOW_RUN, useQuesterStore } = await import(
	"@/stores/quester-store.js"
);

function clearWorkspacePrefs() {
	try {
		globalThis.localStorage?.clear();
	} catch {
		/* ignore */
	}
}

function resetShellState() {
	useQuesterStore.getState().closeWorkspace();
	useQuesterStore.setState({
		openTabs: [],
		activeTabId: null,
		selectedNodeId: null,
		selectedNodeIds: [],
		loadError: null,
		isLoading: false,
		mcpActivityLog: [],
		mcpServerStatus: {
			running: false,
			workspace: null,
			pid: null,
			error: null,
		},
		aiFollowing: false,
		aiFollowMessage: null,
		panelOpen: false,
		runByFlowId: {},
		workspacePath: "",
		workspaceName: "",
		recentWorkspacePaths: [],
	});
	clearWorkspacePrefs();
}

async function mountReadyShell() {
	rememberWorkspacePath(SMOKE_WORKSPACE);
	const view = render(<AppShell />);
	await waitFor(() => {
		expect(useQuesterStore.getState().isLoading).toBe(false);
		expect(useQuesterStore.getState().workspaceName).toBe("Smoke Workspace");
	});
	return view;
}

describe("renderer smoke", () => {
	beforeEach(() => {
		cleanup();
		resetShellState();
	});

	afterEach(() => {
		cleanup();
		resetShellState();
	});

	test("shows welcome when no last workspace is stored", async () => {
		render(<AppShell />);
		await waitFor(() => {
			expect(useQuesterStore.getState().isLoading).toBe(false);
			expect(useQuesterStore.getState().workspacePath).toBe("");
		});
		expect(
			await screen.findByRole("heading", { name: "Quester Studio" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: /open workspace/i }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: /create workspace/i }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: /open sample/i }),
		).toBeInTheDocument();
		expect(
			screen.getAllByRole("button", { name: /command palette/i }).length,
		).toBeGreaterThan(0);
		expect(
			screen.getAllByRole("button", { name: /preferences/i }).length,
		).toBeGreaterThan(0);
		expect(screen.queryByLabelText("Flows")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Preferences")).toBeInTheDocument();
	});

	test("shows immediate loading feedback when opening the sample workspace", async () => {
		const user = userEvent.setup();
		render(<AppShell />);
		let resolveWorkspace: ((path: string) => void) | undefined;
		const originalGetDefaultWorkspace = mockRpc.getDefaultWorkspace;
		mockRpc.getDefaultWorkspace = () =>
			new Promise<string>((resolve) => {
				resolveWorkspace = resolve;
			});

		try {
			await user.click(
				await screen.findByRole("button", { name: /open sample/i }),
			);
			expect(await screen.findByText("Loading…")).toBeInTheDocument();
			resolveWorkspace?.(SMOKE_WORKSPACE);
			await waitFor(() => {
				expect(useQuesterStore.getState().workspaceName).toBe(
					"Smoke Workspace",
				);
				expect(useQuesterStore.getState().isLoading).toBe(false);
			});
		} finally {
			mockRpc.getDefaultWorkspace = originalGetDefaultWorkspace;
		}
	});

	test("mounts AppShell and opens flow UI without crashing", async () => {
		await mountReadyShell();

		expect(screen.getByLabelText("Flows")).toBeInTheDocument();
		expect(screen.getAllByText("Smoke Flow").length).toBeGreaterThan(0);
		expect(screen.getByTestId("flow-canvas-stub")).toBeInTheDocument();
		expect(screen.getByText("Environment")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: /^run$/i })).toBeInTheDocument();
		expect(screen.getByText(/2 nodes · 1 edges/)).toBeInTheDocument();
	});

	test("workspace dropdown does not duplicate Preferences", async () => {
		const user = userEvent.setup();
		await mountReadyShell();

		await user.click(screen.getByRole("button", { name: "Workspace actions" }));

		expect(
			screen.queryByRole("menuitem", { name: "Preferences" }),
		).not.toBeInTheDocument();
	});

	test("opens Preferences from the activity bar", async () => {
		const user = userEvent.setup();
		await mountReadyShell();

		await user.click(screen.getByLabelText("Preferences"));

		await waitFor(() => {
			expect(
				screen.getByRole("heading", { name: "Preferences" }),
			).toBeInTheDocument();
		});
		expect(
			screen.getByRole("button", { name: "Appearance" }),
		).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Network" })).toBeInTheDocument();
		expect(screen.getByText("Theme")).toBeInTheDocument();
	});

	test("opens Preferences with no workspace selected", async () => {
		const user = userEvent.setup();
		render(<AppShell />);
		await waitFor(() => {
			expect(useQuesterStore.getState().isLoading).toBe(false);
			expect(useQuesterStore.getState().workspacePath).toBe("");
		});
		expect(
			await screen.findByRole("heading", { name: "Quester Studio" }),
		).toBeInTheDocument();

		await user.click(screen.getByLabelText("Preferences"));

		await waitFor(() => {
			expect(
				screen.getByRole("heading", { name: "Preferences" }),
			).toBeInTheDocument();
		});
		expect(screen.getByText("Theme")).toBeInTheDocument();
	});

	test("opens Workspace settings HTTP fields", async () => {
		const user = userEvent.setup();
		await mountReadyShell();

		await useQuesterStore.getState().openWorkspaceSettings();

		await waitFor(() => {
			expect(
				screen.getByRole("heading", { name: "Workspace settings" }),
			).toBeInTheDocument();
		});

		await user.click(screen.getByRole("button", { name: "HTTP" }));

		await waitFor(() => {
			expect(screen.getByText("Request timeout (ms)")).toBeInTheDocument();
		});
	});

	test("shows the workspace-scoped MCP config", async () => {
		await mountReadyShell();
		await useQuesterStore.getState().openWorkspaceSettings();

		await userEvent
			.setup()
			.click(screen.getByRole("button", { name: "AI / MCP" }));

		expect(
			await screen.findByRole("region", { name: "MCP server config" }),
		).toHaveTextContent(
			JSON.stringify({
				mcpServers: {
					quester: {
						command: "quester",
						args: ["mcp", "serve", "--workspace", "/smoke/workspace"],
					},
				},
			}),
		);
		expect(screen.getByText("Local MCP server")).toBeInTheDocument();
		expect(screen.queryByText("External MCP servers")).not.toBeInTheDocument();
	});

	test("shows MCP tool activity in the panel", async () => {
		const user = userEvent.setup();
		await mountReadyShell();
		await act(async () => {
			for (const event of [
				{
					ts: "2027-01-01T00:00:00.000Z",
					tool: "list_flows",
					ok: true,
					summary: "Listed flows",
				},
				{
					ts: "2027-01-01T00:00:01.000Z",
					tool: "patch_flow",
					ok: true,
					summary: "Patched demo-flow",
					flowId: "demo-flow",
					changedFields: ["checks"],
					touchedNodeIds: ["assert-final"],
				},
				{
					ts: "2027-01-01T00:00:02.000Z",
					tool: "run_flow",
					ok: false,
					summary: "Ran demo-flow",
					flowId: "demo-flow",
					error: "Node assert-final failed: expected status 201",
				},
			]) {
				useQuesterStore.getState().handleMcpActivity(event);
			}
		});
		await screen.findByRole("button", { name: /Ran demo-flow/ });
		expect(screen.getByText("Read")).toBeInTheDocument();
		expect(screen.getByText("Write")).toBeInTheDocument();
		expect(screen.getByText("Execute")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: /Ran demo-flow/ }));
		expect(await screen.findByText("Why it failed")).toBeInTheDocument();
		expect(
			screen.getByText("Node assert-final failed: expected status 201"),
		).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: /Patched demo-flow/ }));
		expect(await screen.findByText("assert-final")).toBeInTheDocument();
		expect(screen.getByText("checks")).toBeInTheDocument();
	});

	test("keeps replayed MCP history from appearing as live activity", async () => {
		await mountReadyShell();
		await act(async () => {
			useQuesterStore.getState().handleMcpActivity({
				ts: new Date().toISOString(),
				tool: "patch_flow",
				ok: true,
				summary: "Patched old-flow",
				flowId: "old-flow",
				replayed: true,
			});
		});

		expect(useQuesterStore.getState().aiFollowing).toBe(false);
		expect(screen.queryByText("Patched old-flow")).not.toBeInTheDocument();
		await act(async () => {
			useQuesterStore.getState().applyMcpServerStatus({
				running: true,
				workspace: SMOKE_WORKSPACE,
				pid: 1234,
				error: null,
			});
		});
		expect(
			screen
				.getByRole("button", { name: /MCP on/i })
				.querySelector(".mcp-activity-glow"),
		).not.toBeInTheDocument();
	});

	test("shows MCP status and activity glow with Stop MCP banner when running", async () => {
		const user = userEvent.setup();
		await mountReadyShell();

		const mcpButton = screen.getByRole("button", { name: /MCP off/i });
		expect(mcpButton).toBeInTheDocument();

		await user.click(mcpButton);
		await waitFor(() => {
			expect(
				screen.getByRole("heading", { name: "Workspace settings" }),
			).toBeInTheDocument();
			expect(screen.getByText("Local MCP server")).toBeInTheDocument();
		});

		await act(async () => {
			useQuesterStore.getState().applyMcpServerStatus({
				running: true,
				workspace: SMOKE_WORKSPACE,
				pid: 1234,
				error: null,
			});
		});

		const runningButton = screen.getByRole("button", { name: /MCP on/i });
		expect(runningButton).toBeInTheDocument();
		expect(
			runningButton.querySelector(".mcp-activity-glow"),
		).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Stop MCP" }),
		).toBeInTheDocument();

		await act(async () => {
			useQuesterStore.getState().handleMcpActivity({
				ts: new Date().toISOString(),
				tool: "list_flows",
				ok: true,
				summary: "Listed flows",
			});
		});
		expect(
			runningButton.querySelector(".mcp-activity-glow"),
		).toBeInTheDocument();
	});

	test("shows empty editor prompt when no tab is active", async () => {
		await mountReadyShell();

		useQuesterStore.setState({
			openTabs: [],
			activeTabId: null,
			selectedNodeId: null,
		});

		await waitFor(() => {
			expect(screen.getByText("No file open")).toBeInTheDocument();
		});
	});

	test("shows a distinct empty-workspace state", async () => {
		await mountReadyShell();

		useQuesterStore.setState({
			flows: [],
			forms: [],
			requests: [],
			openTabs: [],
			activeTabId: null,
		});

		await waitFor(() => {
			expect(screen.getByText("This workspace is empty")).toBeInTheDocument();
		});
	});

	test("prompts before closing when the active flow has unsaved edits", async () => {
		const user = userEvent.setup();
		await mountReadyShell();
		const flowTab = useQuesterStore
			.getState()
			.openTabs.find((tab) => tab.kind === "flow");
		if (flowTab?.kind !== "flow") {
			throw new Error("Smoke flow tab was not opened");
		}
		useQuesterStore.setState({
			openTabs: [{ ...flowTab, dirty: true }],
		});

		requestMockWindowClose();

		expect(
			await screen.findByRole("heading", {
				name: "Before you close Quester Studio",
			}),
		).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Discard and close" }));
		await waitFor(() => {
			expect(
				screen.queryByRole("heading", {
					name: "Before you close Quester Studio",
				}),
			).not.toBeInTheDocument();
		});
	});

	test("waits for active flows before presenting unsaved-change actions", async () => {
		const user = userEvent.setup();
		await mountReadyShell();
		const flowTab = useQuesterStore
			.getState()
			.openTabs.find((tab) => tab.kind === "flow");
		if (flowTab?.kind !== "flow") {
			throw new Error("Smoke flow tab was not opened");
		}
		useQuesterStore.setState({
			openTabs: [{ ...flowTab, dirty: true }],
			runByFlowId: {
				[flowTab.flowId]: { ...STABLE_EMPTY_FLOW_RUN, isRunning: true },
			},
		});

		requestMockWindowClose();
		await screen.findByRole("heading", {
			name: "Before you close Quester Studio",
		});
		await user.click(screen.getByRole("button", { name: "Wait for work" }));
		expect(
			screen.getByText(/Waiting for active work to finish/),
		).toBeInTheDocument();

		useQuesterStore.setState({
			runByFlowId: {
				[flowTab.flowId]: { ...STABLE_EMPTY_FLOW_RUN, isRunning: false },
			},
		});

		expect(
			await screen.findByRole("button", { name: "Discard and close" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Save and close" }),
		).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Keep app open" }));
		await waitFor(() => {
			expect(
				screen.queryByRole("heading", {
					name: "Before you close Quester Studio",
				}),
			).not.toBeInTheDocument();
		});
	});
});
