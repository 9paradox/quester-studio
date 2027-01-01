import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { ReactFlowProvider } from "@xyflow/react";
import { createFlowEditorTab, flowTabId } from "@/lib/editorTabs.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import { smokeFlow } from "../../test/mockElectrobun.js";
import { BaseFlowNode } from "./BaseFlowNode.js";

afterEach(() => {
	cleanup();
	useQuesterStore.setState({
		openTabs: [],
		activeTabId: null,
		mcpActivityLog: [],
	});
});

function renderNode(ok: boolean, nodeId = "start", replayed = false) {
	const flow = { ...smokeFlow, id: "mcp-flow" };
	useQuesterStore.setState({
		openTabs: [createFlowEditorTab(flow)],
		activeTabId: flowTabId(flow.id),
		mcpActivityLog: [
			{
				ts: "2027-01-01T00:00:00.000Z",
				tool: "patch_node",
				ok,
				summary: "Patched node start in mcp-flow",
				flowId: flow.id,
				nodeId: "start",
				replayed,
				touchedNodeIds: ["start"],
			},
		],
	});
	return render(
		<ReactFlowProvider>
			<BaseFlowNode type="start" nodeId={nodeId} title="Start" />
		</ReactFlowProvider>,
	);
}

describe("BaseFlowNode MCP attribution", () => {
	test("marks a successfully updated node from live MCP activity", () => {
		const { container } = renderNode(true);

		expect(
			screen.getByRole("img", { name: "Updated by AI / MCP" }),
		).toBeInTheDocument();
		expect(
			container.querySelector('[data-mcp-touched="true"]'),
		).toBeInTheDocument();
	});

	test("does not mark a node from replayed MCP activity", () => {
		const { container } = renderNode(true, "start", true);

		expect(
			screen.queryByRole("img", { name: "Updated by AI / MCP" }),
		).not.toBeInTheDocument();
		expect(container.querySelector('[data-mcp-touched="true"]')).toBeNull();
	});

	test("does not mark a node when its MCP write failed", () => {
		const { container } = renderNode(false);

		expect(
			screen.queryByRole("img", { name: "Updated by AI / MCP" }),
		).not.toBeInTheDocument();
		expect(container.querySelector('[data-mcp-touched="true"]')).toBeNull();
	});

	test("marks only the node targeted by the MCP write", () => {
		renderNode(true, "another-node");

		expect(
			screen.queryByRole("img", { name: "Updated by AI / MCP" }),
		).not.toBeInTheDocument();
	});
});
