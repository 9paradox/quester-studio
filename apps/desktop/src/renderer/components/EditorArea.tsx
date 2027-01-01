import type { FlowV1 } from "@quester-studio/schema";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button.js";
import { formatKeyBinding, setCommandPaletteOpen } from "@/lib/commands.js";
import type { EditorTab } from "@/lib/editorTabs.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import {
	selectActiveFlowRun,
	selectActiveRequestSend,
	selectActiveTab,
	selectCanRun,
} from "@/stores/selectors.js";
import { AppPreferencesEditor } from "./AppPreferencesEditor.js";
import { CanvasControls } from "./CanvasControls.js";
import { EditorEmptyState } from "./EditorEmptyState.js";
import { FlowCanvas } from "./FlowCanvas.js";
import { FormEditor } from "./FormEditor.js";
import { KeyValueEditor } from "./KeyValueEditor.js";
import { RequestEditor } from "./RequestEditor.js";
import { ResponseViewerPage } from "./ResponseViewerPage.js";
import { RunLogViewerPage } from "./RunLogViewerPage.js";
import { CodeChip } from "./Typography.js";
import { WorkspaceSettingsEditor } from "./WorkspaceSettingsEditor.js";
import { WorkspaceWelcome } from "./WorkspaceWelcome.js";

export function EditorArea() {
	const activeTab = useQuesterStore(selectActiveTab);
	const workspacePath = useQuesterStore((s) => s.workspacePath);
	const flows = useQuesterStore((s) => s.flows);
	const forms = useQuesterStore((s) => s.forms);
	const requests = useQuesterStore((s) => s.requests);
	const envs = useQuesterStore((s) => s.envs);
	const selectedEnv = useQuesterStore((s) => s.selectedEnv);
	const isRunning = useQuesterStore((s) => selectActiveFlowRun(s).isRunning);
	const canRun = useQuesterStore(selectCanRun);
	const setSelectedEnv = useQuesterStore((s) => s.setSelectedEnv);
	const runFlow = useQuesterStore((s) => s.runFlow);
	const stopFlow = useQuesterStore((s) => s.stopFlow);
	const saveActiveTab = useQuesterStore((s) => s.saveActiveTab);
	const handleEnvRowsChange = useQuesterStore((s) => s.handleEnvRowsChange);
	const handleSecretRowsChange = useQuesterStore(
		(s) => s.handleSecretRowsChange,
	);
	const handleGraphChange = useQuesterStore((s) => s.handleGraphChange);
	const handleSelectNodes = useQuesterStore((s) => s.handleSelectNodes);
	const handleAddNode = useQuesterStore((s) => s.handleAddNode);
	const handleDropRequest = useQuesterStore((s) => s.handleDropRequest);
	const handleDropFlow = useQuesterStore((s) => s.handleDropFlow);
	const handleDropForm = useQuesterStore((s) => s.handleDropForm);
	const handleRequestChange = useQuesterStore((s) => s.handleRequestChange);
	const handleFormChange = useQuesterStore((s) => s.handleFormChange);
	const sendRequest = useQuesterStore((s) => s.sendRequest);
	const {
		result: requestResult,
		error: requestError,
		isSending: isSendingRequest,
	} = useQuesterStore(useShallow(selectActiveRequestSend));
	const deleteNodes = useQuesterStore((s) => s.deleteNodes);
	const deleteEdges = useQuesterStore((s) => s.deleteEdges);
	const duplicateNode = useQuesterStore((s) => s.duplicateNode);
	const alignSelectedNodes = useQuesterStore((s) => s.alignSelectedNodes);
	const distributeSelectedNodes = useQuesterStore(
		(s) => s.distributeSelectedNodes,
	);
	const updateWorkspaceSettingsManifest = useQuesterStore(
		(s) => s.updateWorkspaceSettingsManifest,
	);
	const setZoom = useQuesterStore((s) => s.setZoom);
	const createFlow = useQuesterStore((s) => s.createFlow);
	const handleActivityView = useQuesterStore((s) => s.handleActivityView);

	const onSave = () => void saveActiveTab();
	const canSaveTab = Boolean(activeTab?.dirty);
	const canSaveFlow = Boolean(activeTab?.kind === "flow" && activeTab.dirty);

	if (!workspacePath) {
		if (activeTab?.kind === "appSettings") {
			return <AppPreferencesEditor />;
		}
		return <WorkspaceWelcome />;
	}

	if (!activeTab) {
		const workspaceEmpty =
			flows.length === 0 && forms.length === 0 && requests.length === 0;
		return (
			<EditorEmptyState
				title={workspaceEmpty ? "This workspace is empty" : "No file open"}
				description={
					workspaceEmpty
						? "Create a flow to start building in this workspace."
						: "Open a flow from the sidebar, create a new one, or search commands."
				}
			>
				<Button type="button" onClick={() => void createFlow()}>
					New flow
				</Button>
				{!workspaceEmpty ? (
					<Button
						type="button"
						variant="outline"
						onClick={() => handleActivityView("flows")}
					>
						Show flows
					</Button>
				) : null}
				<Button
					type="button"
					variant="ghost"
					onClick={() => setCommandPaletteOpen(true)}
				>
					Commands
					<span className="font-mono text-2xs text-muted-foreground">
						{formatKeyBinding("mod+shift+p")}
					</span>
				</Button>
			</EditorEmptyState>
		);
	}

	if (activeTab.kind === "env") {
		const envName = activeTab.envName;
		return (
			<div className="relative h-full min-h-0 min-w-0 flex-1 bg-background">
				<KeyValueEditor
					title={`${envName}.json`}
					description={
						<>
							<p>
								Use in flows as <CodeChip>{"{{env.KEY}}"}</CodeChip>
								{" — "}
								e.g. <CodeChip>{"{{env.API_BASE}}"}</CodeChip>.
							</p>
							<p>
								Linked to env <CodeChip>{envName}</CodeChip>. Pair with{" "}
								<CodeChip>{envName}.secrets.json</CodeChip> (
								<CodeChip>{"{{secrets.KEY}}"}</CodeChip>
								). Select this env when running.
							</p>
						</>
					}
					rows={activeTab.rows}
					onChange={handleEnvRowsChange}
					onSave={onSave}
					canSave={canSaveTab}
				/>
			</div>
		);
	}

	if (activeTab.kind === "secrets") {
		const envName = activeTab.envName;
		return (
			<div className="relative h-full min-h-0 min-w-0 flex-1 bg-background">
				<KeyValueEditor
					title={`${envName}.secrets.json`}
					description={
						<>
							<p>
								Use in flows as <CodeChip>{"{{secrets.KEY}}"}</CodeChip>
								{" — "}
								e.g. <CodeChip>{"{{secrets.password}}"}</CodeChip>. Loaded at
								runtime; never committed to git.
							</p>
							<p>
								Linked to env <CodeChip>{envName}</CodeChip>. Pair with{" "}
								<CodeChip>{envName}.json</CodeChip> (
								<CodeChip>{"{{env.KEY}}"}</CodeChip>
								). Select this env when running.
							</p>
						</>
					}
					rows={activeTab.rows}
					onChange={handleSecretRowsChange}
					valuePlaceholder="Secret value"
					maskValues
					onSave={onSave}
					canSave={canSaveTab}
				/>
			</div>
		);
	}

	if (activeTab.kind === "appSettings") {
		return <AppPreferencesEditor />;
	}

	if (activeTab.kind === "workspaceSettings") {
		return (
			<div className="relative h-full min-h-0 min-w-0 flex-1">
				<WorkspaceSettingsEditor
					tab={activeTab}
					onChange={updateWorkspaceSettingsManifest}
					onSave={onSave}
					canSave={canSaveTab}
					workspacePath={workspacePath}
				/>
			</div>
		);
	}

	if (activeTab.kind === "form") {
		return (
			<div className="relative h-full min-h-0 min-w-0 flex-1">
				<FormEditor
					tab={activeTab}
					onChange={handleFormChange}
					onSave={onSave}
					canSave={canSaveTab}
				/>
			</div>
		);
	}

	if (activeTab.kind === "request") {
		return (
			<div className="relative h-full min-h-0 min-w-0 flex-1">
				<RequestEditor
					request={activeTab.request}
					requestPath={activeTab.requestPath}
					envs={envs}
					selectedEnv={selectedEnv}
					onEnvChange={setSelectedEnv}
					onChange={handleRequestChange}
					onSend={() => void sendRequest()}
					isSending={isSendingRequest}
					result={requestResult}
					error={requestError}
				/>
			</div>
		);
	}

	if (activeTab.kind === "response") {
		return (
			<div className="relative h-full min-h-0 min-w-0 flex-1">
				<ResponseViewerPage snapshot={activeTab.snapshot} />
			</div>
		);
	}

	if (activeTab.kind === "runLog") {
		return (
			<div className="relative h-full min-h-0 min-w-0 flex-1">
				<RunLogViewerPage tab={activeTab} />
			</div>
		);
	}

	if (activeTab.kind !== "flow") {
		return (
			<EditorEmptyState
				title="This tab cannot be opened"
				description="Close it and pick a flow, form, request, or settings file from the sidebar."
			>
				<Button
					type="button"
					variant="outline"
					onClick={() => handleActivityView("flows")}
				>
					Show flows
				</Button>
			</EditorEmptyState>
		);
	}

	const flow = activeTab.flow;
	return (
		<div className="relative min-h-0 min-w-0 flex-1">
			<FlowCanvas
				flow={flow}
				syncRevision={activeTab.externalRevision}
				workspacePath={workspacePath}
				onGraphChange={handleGraphChange}
				onSelectNodes={handleSelectNodes}
				onZoomChange={setZoom}
				onDeleteNodes={deleteNodes}
				onDeleteEdges={deleteEdges}
				onDuplicateNode={duplicateNode}
				onAlignNodes={alignSelectedNodes}
				onDistributeNodes={distributeSelectedNodes}
				onAddNode={handleAddNode}
				onDropRequest={(path, position) =>
					void handleDropRequest(path, position)
				}
				onDropFlow={handleDropFlow}
				onDropForm={handleDropForm}
				onSave={onSave}
				canSave={canSaveFlow}
			/>
			<CanvasControls
				envs={envs}
				selectedEnv={selectedEnv}
				onEnvChange={setSelectedEnv}
				isRunning={isRunning}
				canRun={canRun}
				onRun={() => void runFlow()}
				onStop={stopFlow}
				canSave={canSaveFlow}
				onSave={onSave}
			/>
		</div>
	);
}

export function flowFromTab(tab: EditorTab): FlowV1 | null {
	return tab.kind === "flow" ? tab.flow : null;
}
