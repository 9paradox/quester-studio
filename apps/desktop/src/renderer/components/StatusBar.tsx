import {
	IconLoader2,
	IconPlayerStop,
	IconPlugConnected,
	IconSearch,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button.js";
import { formatKeyBinding, setCommandPaletteOpen } from "@/lib/commands.js";
import { focusRing } from "@/lib/focusRing.js";
import { cn } from "@/lib/utils.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import {
	selectActiveFlowRun,
	selectActiveFlowTab,
	selectAnyDirty,
	selectRunningFlowCount,
	selectSendingRequestCount,
	selectStatusLabel,
} from "@/stores/selectors.js";

function formatActivityLabel(
	runningFlows: number,
	sendingRequests: number,
): string | null {
	const parts: string[] = [];
	if (runningFlows > 0) {
		parts.push(runningFlows === 1 ? "1 flow" : `${runningFlows} flows`);
	}
	if (sendingRequests > 0) {
		parts.push(
			sendingRequests === 1 ? "1 request" : `${sendingRequests} requests`,
		);
	}
	if (parts.length === 0) return null;
	if (runningFlows > 0 && sendingRequests === 0) {
		return runningFlows === 1 ? "Running…" : `Running ${runningFlows} flows…`;
	}
	if (sendingRequests > 0 && runningFlows === 0) {
		return sendingRequests === 1
			? "Sending…"
			: `Sending ${sendingRequests} requests…`;
	}
	return `Running ${parts.join(" · ")}…`;
}

export function StatusBar() {
	const workspaceName = useQuesterStore((s) => s.workspaceName);
	const flowName = useQuesterStore(selectStatusLabel);
	const env = useQuesterStore((s) => s.selectedEnv);
	const activeFlowTab = useQuesterStore(selectActiveFlowTab);
	const openTabCount = useQuesterStore((s) => s.openTabs.length);
	const activeFlowRunning = useQuesterStore(
		(s) => selectActiveFlowRun(s).isRunning,
	);
	const runningFlows = useQuesterStore(selectRunningFlowCount);
	const sendingRequests = useQuesterStore(selectSendingRequestCount);
	const stopFlow = useQuesterStore((s) => s.stopFlow);
	const pathIndexStatus = useQuesterStore((s) => s.pathIndexStatus);
	const zoom = useQuesterStore((s) => s.zoom);
	const dirty = useQuesterStore(selectAnyDirty);
	const mcpRunning = useQuesterStore((s) => s.mcpServerStatus.running);
	const latestMcpActivity = useQuesterStore((s) => s.mcpActivityLog.at(-1));
	const openWorkspaceSettings = useQuesterStore((s) => s.openWorkspaceSettings);

	const nodeCount = activeFlowTab?.flow.nodes.length ?? 0;
	const edgeCount = activeFlowTab?.flow.edges.length ?? 0;
	const activityLabel = formatActivityLabel(runningFlows, sendingRequests);
	const mcpActivityAge = latestMcpActivity
		? Date.now() - Date.parse(latestMcpActivity.ts)
		: null;
	const showMcpActivityGlow =
		mcpRunning &&
		latestMcpActivity?.replayed !== true &&
		mcpActivityAge !== null &&
		mcpActivityAge >= 0 &&
		mcpActivityAge < 1_500;

	return (
		<footer className="flex h-6 shrink-0 items-center justify-between border-t bg-muted/30 px-2 text-2xs text-muted-foreground">
			<output
				className="flex min-w-0 items-center gap-2 truncate"
				aria-live="polite"
			>
				<span className="truncate" title={workspaceName}>
					{workspaceName || "—"}
				</span>
				<span className="text-border" aria-hidden>
					|
				</span>
				<span className="truncate" title={flowName}>
					{flowName}
				</span>
				<span className="text-border" aria-hidden>
					|
				</span>
				<span>{env}</span>
				<span className="text-border" aria-hidden>
					|
				</span>
				<button
					type="button"
					className={cn(
						"relative isolate inline-flex h-5 items-center gap-1 truncate rounded-md border px-1.5 font-medium transition-colors hover:underline",
						focusRing,
						mcpRunning
							? "border-primary/35 bg-primary/5 text-foreground hover:bg-primary/10"
							: "border-transparent hover:border-border hover:text-foreground",
					)}
					title={
						mcpRunning
							? "MCP server running — open Workspace settings → AI / MCP"
							: "MCP server off — open Workspace settings → AI / MCP"
					}
					onClick={() => void openWorkspaceSettings("mcp")}
				>
					{showMcpActivityGlow && latestMcpActivity ? (
						<span
							key={`${latestMcpActivity.ts}-${latestMcpActivity.tool}-${latestMcpActivity.phase ?? ""}`}
							className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]"
							aria-hidden
						>
							<span className="mcp-activity-glow absolute inset-0" />
						</span>
					) : null}
					<span className="relative z-10 inline-flex items-center gap-1 truncate">
						<span
							className={
								mcpRunning
									? "inline-block size-1.5 shrink-0 rounded-full bg-primary"
									: "inline-block size-1.5 shrink-0 rounded-full bg-muted-foreground/50"
							}
							aria-hidden
						/>
						<IconPlugConnected className="size-3 shrink-0" aria-hidden />
						MCP {mcpRunning ? "on" : "off"}
					</span>
				</button>
				{activityLabel ? (
					<>
						<span className="text-border" aria-hidden>
							|
						</span>
						<span className="text-primary">{activityLabel}</span>
						{activeFlowRunning ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="h-5 px-1.5 text-2xs text-destructive hover:text-destructive"
								onClick={stopFlow}
							>
								<IconPlayerStop className="size-3" data-icon="inline-start" />
								Stop
							</Button>
						) : null}
					</>
				) : null}
				{pathIndexStatus === "updating" ? (
					<>
						<span className="text-border" aria-hidden>
							|
						</span>
						<span className="inline-flex items-center gap-1 text-primary">
							<IconLoader2
								className="size-3 animate-spin motion-reduce:animate-none"
								aria-hidden
							/>
							Indexing paths…
						</span>
					</>
				) : null}
			</output>
			<div className="flex shrink-0 items-center gap-2">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="h-5 gap-1.5 px-1.5 text-2xs"
					aria-label="Command palette"
					onClick={() => setCommandPaletteOpen(true)}
				>
					<IconSearch className="size-3" data-icon="inline-start" aria-hidden />
					{formatKeyBinding("mod+shift+p")}
				</Button>
				<span className="text-border" aria-hidden>
					|
				</span>
				<span>
					{nodeCount} nodes · {edgeCount} edges
				</span>
				<span className="text-border" aria-hidden>
					|
				</span>
				<span>
					{openTabCount} tab{openTabCount === 1 ? "" : "s"}
				</span>
				<span className="text-border" aria-hidden>
					|
				</span>
				<span>{Math.round(zoom * 100)}%</span>
				{dirty ? (
					<>
						<span className="text-border" aria-hidden>
							|
						</span>
						<span className="inline-flex items-center gap-1 text-warning">
							<span
								className="size-1.5 shrink-0 rounded-full bg-warning"
								aria-hidden
							/>
							unsaved
						</span>
					</>
				) : null}
			</div>
		</footer>
	);
}
