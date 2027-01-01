// biome-ignore-all lint/suspicious/noArrayIndexKey: Execution log entries have no IDs and may have identical timestamps and messages.
import {
	IconChevronDown,
	IconChevronUp,
	IconCopy,
	IconGripHorizontal,
	IconTrash,
} from "@tabler/icons-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { JsonViewer, stringifyJson } from "@/components/JsonViewer.js";
import { Badge } from "@/components/ui/badge.js";
import { Button } from "@/components/ui/button.js";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible.js";
import { Input } from "@/components/ui/input.js";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select.js";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@/components/ui/tabs.js";
import { focusRing } from "@/lib/focusRing.js";
import { clearRunHistory, listRunHistory } from "@/lib/runHistory.js";
import { cn } from "@/lib/utils.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import {
	selectActiveConsoleLines,
	selectActiveFlowRun,
	selectActiveFlowTab,
} from "@/stores/selectors.js";
import type { ExecutionLogEntry, McpActivityEvent } from "../../shared/rpc.js";

const MIN_HEIGHT = 80;
const MAX_HEIGHT = 480;
const MCP_WRITE_TOOLS = new Set(["save_flow", "patch_flow", "patch_node"]);

function getMcpAction(tool: string): {
	label: "Read" | "Write" | "Execute";
	variant: "outline" | "secondary" | "default";
} {
	if (tool === "run_flow") return { label: "Execute", variant: "default" };
	if (MCP_WRITE_TOOLS.has(tool))
		return { label: "Write", variant: "secondary" };
	return { label: "Read", variant: "outline" };
}

function formatLogLine(entry: ExecutionLogEntry): string {
	const time = new Date(entry.ts).toLocaleTimeString();
	const base = `[${entry.level}] ${time} ${entry.message}`;
	if (entry.data === undefined) return base;
	return `${base}\n${stringifyJson(entry.data)}`;
}

function LogEntryRow({ entry }: { entry: ExecutionLogEntry }) {
	const [open, setOpen] = useState(entry.phase === "error");
	const hasData = entry.data !== undefined;

	return (
		<div
			className={cn(
				"rounded-md border border-transparent px-2 py-1.5",
				entry.level === "error" && "border-destructive/20 bg-destructive/5",
				hasData && "hover:bg-muted/30",
			)}
		>
			{hasData ? (
				<Collapsible open={open} onOpenChange={setOpen}>
					<CollapsibleTrigger className="flex w-full items-start gap-2 text-left">
						<IconChevronDown
							className={cn(
								"mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform",
								open && "rotate-180",
							)}
						/>
						<div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
							<span className="font-mono text-3xs text-muted-foreground tabular-nums">
								{new Date(entry.ts).toLocaleTimeString()}
							</span>
							<Badge
								variant={entry.level === "error" ? "destructive" : "secondary"}
							>
								{entry.level}
							</Badge>
							{entry.nodeType ? (
								<Badge variant="outline">{entry.nodeType}</Badge>
							) : null}
							<span
								className={cn(
									"min-w-0 flex-1 truncate font-mono text-xs",
									entry.level === "error"
										? "text-destructive"
										: "text-foreground",
								)}
							>
								{entry.message}
							</span>
						</div>
					</CollapsibleTrigger>
					<CollapsibleContent>
						<div className="mt-2 ml-5">
							<JsonViewer value={entry.data} defaultExpandedDepth={2} />
						</div>
					</CollapsibleContent>
				</Collapsible>
			) : (
				<div className="flex flex-wrap items-center gap-2 pl-5">
					<span className="font-mono text-3xs text-muted-foreground tabular-nums">
						{new Date(entry.ts).toLocaleTimeString()}
					</span>
					<Badge
						variant={entry.level === "error" ? "destructive" : "secondary"}
					>
						{entry.level}
					</Badge>
					<span
						className={cn(
							"min-w-0 flex-1 truncate font-mono text-xs",
							entry.level === "error" ? "text-destructive" : "text-foreground",
						)}
					>
						{entry.message}
					</span>
				</div>
			)}
		</div>
	);
}

function McpActivityRow({ event }: { event: McpActivityEvent }) {
	const [open, setOpen] = useState(false);
	const action = getMcpAction(event.tool);
	const result =
		event.phase === "running"
			? "Running"
			: event.phase === "complete"
				? "Completed"
				: event.ok
					? "Succeeded"
					: "Failed";

	return (
		<li className="min-w-0">
			<Collapsible open={open} onOpenChange={setOpen}>
				<CollapsibleTrigger
					className={cn(
						"flex w-full min-w-0 items-start gap-2 rounded-md border border-transparent px-2 py-1.5 text-left text-xs hover:bg-muted/30",
						focusRing,
						!event.ok && "border-destructive/20 bg-destructive/5",
					)}
				>
					<IconChevronDown
						className={cn(
							"mt-0.5 size-3 shrink-0 text-muted-foreground transition-transform",
							open && "rotate-180",
						)}
						aria-hidden
					/>
					<span className="shrink-0 font-mono text-3xs text-muted-foreground">
						{new Date(event.ts).toLocaleTimeString()}
					</span>
					<Badge
						variant={action.variant}
						className="h-4 shrink-0 rounded-sm px-1 text-3xs leading-none"
					>
						{action.label}
					</Badge>
					<Badge
						variant={event.ok ? "secondary" : "destructive"}
						className="h-4 max-w-32 shrink-0 rounded-sm px-1 text-3xs leading-none"
					>
						<span className="truncate">
							{event.ok ? event.tool : `${event.tool} failed`}
						</span>
					</Badge>
					<span
						className={cn(
							"min-w-0 flex-1 truncate",
							event.ok ? "text-foreground" : "text-destructive",
						)}
					>
						{event.ok ? event.summary : `Failed: ${event.summary}`}
					</span>
				</CollapsibleTrigger>
				<CollapsibleContent>
					<dl className="ml-6 mt-1 grid grid-cols-[5rem_minmax(0,1fr)] gap-x-2 gap-y-1 rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-2xs">
						<dt className="text-muted-foreground">Result</dt>
						<dd className={event.ok ? "text-foreground" : "text-destructive"}>
							{result}
						</dd>
						<dt className="text-muted-foreground">Action</dt>
						<dd className="min-w-0 break-words text-foreground">
							{event.summary}
						</dd>
						{event.flowId ? (
							<>
								<dt className="text-muted-foreground">Flow</dt>
								<dd className="min-w-0 break-all font-mono text-foreground">
									{event.flowId}
								</dd>
							</>
						) : null}
						{event.nodeId ? (
							<>
								<dt className="text-muted-foreground">Node</dt>
								<dd className="min-w-0 break-all font-mono text-foreground">
									{event.nodeId}
								</dd>
							</>
						) : null}
						{event.changedFields?.length ? (
							<>
								<dt className="text-muted-foreground">
									{event.ok ? "Updated" : "Fields attempted"}
								</dt>
								<dd className="min-w-0 break-words font-mono text-foreground">
									{event.changedFields.join(", ")}
								</dd>
							</>
						) : null}
						{event.touchedNodeIds?.length ? (
							<>
								<dt className="text-muted-foreground">
									{event.ok ? "Touched nodes" : "Target nodes"}
								</dt>
								<dd className="min-w-0 break-all font-mono text-foreground">
									{event.touchedNodeIds.join(", ")}
								</dd>
							</>
						) : null}
						{event.durationMs !== undefined ? (
							<>
								<dt className="text-muted-foreground">Duration</dt>
								<dd className="text-foreground">
									{event.durationMs < 1_000
										? `${event.durationMs} ms`
										: `${(event.durationMs / 1_000).toFixed(1)} s`}
								</dd>
							</>
						) : null}
						{!event.ok ? (
							<>
								<dt className="text-muted-foreground">Why it failed</dt>
								<dd
									className="min-w-0 break-words text-destructive"
									role="alert"
								>
									{event.error ??
										"The MCP server did not provide an error reason."}
								</dd>
							</>
						) : null}
					</dl>
				</CollapsibleContent>
			</Collapsible>
		</li>
	);
}

export function Panel() {
	const open = useQuesterStore((s) => s.panelOpen);
	const height = useQuesterStore((s) => s.panelHeight);
	const activeTab = useQuesterStore((s) => s.panelTab);
	const consoleLines = useQuesterStore(selectActiveConsoleLines);
	const runResult = useQuesterStore((s) => selectActiveFlowRun(s).runResult);
	const runError = useQuesterStore((s) => selectActiveFlowRun(s).runError);
	const mcpActivityLog = useQuesterStore((s) => s.mcpActivityLog);

	const setPanelTab = useQuesterStore((s) => s.setPanelTab);
	const togglePanel = useQuesterStore((s) => s.togglePanel);
	const setPanelHeight = useQuesterStore((s) => s.setPanelHeight);
	const clearConsole = useQuesterStore((s) => s.clearConsole);
	const clearLogs = useQuesterStore((s) => s.clearLogs);
	const clearMcpActivity = useQuesterStore((s) => s.clearMcpActivity);
	const replayRunFromHistory = useQuesterStore((s) => s.replayRunFromHistory);
	const activeFlowTab = useQuesterStore(selectActiveFlowTab);
	const [, setHistoryRevision] = useState(0);
	const historyEntries = activeFlowTab
		? listRunHistory(activeFlowTab.flowId)
		: [];

	const clearHistory = useCallback(() => {
		if (!activeFlowTab) return;
		clearRunHistory(activeFlowTab.flowId);
		setHistoryRevision((n) => n + 1);
	}, [activeFlowTab]);

	const logs = runResult?.logs ?? [];
	const dragging = useRef(false);
	const startY = useRef(0);
	const startHeight = useRef(height);
	const [consoleFilter, setConsoleFilter] = useState("");
	const [logsFilter, setLogsFilter] = useState("");
	const [mcpFilter, setMcpFilter] = useState("");
	const [logLevel, setLogLevel] = useState<"all" | "info" | "error">("all");

	const filteredConsoleLines = useMemo(() => {
		const q = consoleFilter.trim().toLowerCase();
		if (!q) return consoleLines;
		return consoleLines.filter((line) => line.toLowerCase().includes(q));
	}, [consoleLines, consoleFilter]);

	const filteredLogs = useMemo(() => {
		let entries = logs;
		if (logLevel !== "all") {
			entries = entries.filter((l) => l.level === logLevel);
		}
		const q = logsFilter.trim().toLowerCase();
		if (!q) return entries;
		return entries.filter((l) => {
			const hay = `${l.message} ${stringifyJson(l.data ?? "")}`.toLowerCase();
			return hay.includes(q);
		});
	}, [logs, logsFilter, logLevel]);

	const logsText = useMemo(() => {
		if (filteredLogs.length === 0 && !runError) {
			return "No logs yet. Run a flow to see execution steps.";
		}
		const lines = filteredLogs.map(formatLogLine);
		if (runError && logLevel !== "info") {
			lines.push(`[error] ${runError}`);
		}
		return lines.join("\n\n");
	}, [filteredLogs, runError, logLevel]);

	const filteredMcpActivity = useMemo(() => {
		const query = mcpFilter.trim().toLowerCase();
		if (!query) return mcpActivityLog;
		return mcpActivityLog.filter((event) =>
			`${event.tool} ${event.summary} ${event.flowId ?? ""} ${event.nodeId ?? ""}`
				.toLowerCase()
				.includes(query),
		);
	}, [mcpActivityLog, mcpFilter]);

	const onPointerMove = useCallback(
		(e: PointerEvent) => {
			if (!dragging.current) return;
			const delta = startY.current - e.clientY;
			const next = Math.min(
				MAX_HEIGHT,
				Math.max(MIN_HEIGHT, startHeight.current + delta),
			);
			setPanelHeight(next);
		},
		[setPanelHeight],
	);

	const onPointerUp = useCallback(() => {
		dragging.current = false;
		window.removeEventListener("pointermove", onPointerMove);
		window.removeEventListener("pointerup", onPointerUp);
	}, [onPointerMove]);

	const onResizeStart = (e: React.PointerEvent) => {
		dragging.current = true;
		startY.current = e.clientY;
		startHeight.current = height;
		window.addEventListener("pointermove", onPointerMove);
		window.addEventListener("pointerup", onPointerUp);
	};

	const copyConsole = async () => {
		await navigator.clipboard.writeText(filteredConsoleLines.join("\n"));
	};

	const copyLogs = async () => {
		await navigator.clipboard.writeText(logsText);
	};

	const copyMcpActivity = async () => {
		await navigator.clipboard.writeText(
			filteredMcpActivity
				.map(
					(event) =>
						`${event.ts} ${event.ok ? "ok" : "failed"} ${event.summary}`,
				)
				.join("\n"),
		);
	};

	if (!open) {
		return (
			<button
				type="button"
				className={cn(
					focusRing,
					"flex h-7 shrink-0 items-center border-t bg-background px-3 text-xs text-muted-foreground hover:bg-muted/50",
				)}
				onClick={togglePanel}
			>
				&gt;_ Panel
			</button>
		);
	}

	return (
		<div
			className="flex shrink-0 flex-col border-t bg-background"
			style={{ height }}
		>
			<button
				type="button"
				tabIndex={0}
				aria-label="Resize panel"
				className="flex h-2 w-full shrink-0 cursor-row-resize items-center justify-center border-b bg-muted/40 hover:bg-muted/70"
				onPointerDown={onResizeStart}
			>
				<IconGripHorizontal className="size-3 text-muted-foreground" />
			</button>
			<Tabs
				value={activeTab}
				onValueChange={(v) =>
					setPanelTab(v as "console" | "logs" | "history" | "mcp")
				}
				className="flex min-h-0 flex-1 flex-col"
			>
				<div className="flex shrink-0 items-center gap-2 border-b px-2">
					<TabsList variant="line" className="h-8 shrink-0 bg-transparent">
						<TabsTrigger value="console" className="text-xs">
							Console
						</TabsTrigger>
						<TabsTrigger value="logs" className="text-xs">
							Logs
						</TabsTrigger>
						<TabsTrigger value="history" className="text-xs">
							History
						</TabsTrigger>
						<TabsTrigger value="mcp" className="text-xs">
							MCP activity
							{mcpActivityLog.length > 0 ? (
								<span className="ml-1 tabular-nums text-muted-foreground">
									{mcpActivityLog.length}
								</span>
							) : null}
						</TabsTrigger>
					</TabsList>
					<div className="flex min-w-0 flex-1 items-center gap-1">
						{activeTab === "console" ? (
							<>
								<Input
									value={consoleFilter}
									onChange={(e) => setConsoleFilter(e.target.value)}
									placeholder="Filter…"
									aria-label="Filter console"
									className="h-6 max-w-[160px] text-xs"
								/>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									onClick={() => void copyConsole()}
									aria-label="Copy console"
								>
									<IconCopy />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									onClick={clearConsole}
									aria-label="Clear console"
								>
									<IconTrash />
								</Button>
							</>
						) : activeTab === "logs" ? (
							<>
								<Input
									value={logsFilter}
									onChange={(e) => setLogsFilter(e.target.value)}
									placeholder="Filter…"
									aria-label="Filter logs"
									className="h-6 max-w-[120px] text-xs"
								/>
								<Select
									value={logLevel}
									onValueChange={(v) =>
										v && setLogLevel(v as "all" | "info" | "error")
									}
								>
									<SelectTrigger
										size="sm"
										className="min-w-20"
										aria-label="Log level"
									>
										<SelectValue />
									</SelectTrigger>
									<SelectContent align="end">
										<SelectGroup>
											<SelectItem value="all">All</SelectItem>
											<SelectItem value="info">Info</SelectItem>
											<SelectItem value="error">Error</SelectItem>
										</SelectGroup>
									</SelectContent>
								</Select>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									onClick={() => void copyLogs()}
									aria-label="Copy logs"
								>
									<IconCopy />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									onClick={clearLogs}
									aria-label="Clear logs"
								>
									<IconTrash />
								</Button>
							</>
						) : activeTab === "mcp" ? (
							<>
								<Input
									value={mcpFilter}
									onChange={(e) => setMcpFilter(e.target.value)}
									placeholder="Filter…"
									aria-label="Filter MCP activity"
									className="h-6 max-w-[160px] text-xs"
								/>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									onClick={() => void copyMcpActivity()}
									aria-label="Copy MCP activity"
								>
									<IconCopy />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									onClick={clearMcpActivity}
									aria-label="Clear MCP activity"
								>
									<IconTrash />
								</Button>
							</>
						) : activeTab === "history" ? (
							<Button
								type="button"
								variant="ghost"
								size="icon-xs"
								onClick={clearHistory}
								disabled={!activeFlowTab || historyEntries.length === 0}
								aria-label="Clear history"
								title="Clear history for this flow"
							>
								<IconTrash />
							</Button>
						) : null}
					</div>
					<button
						type="button"
						className={cn(
							focusRing,
							"rounded p-1 text-muted-foreground hover:bg-muted",
						)}
						onClick={togglePanel}
						aria-label="Collapse panel"
					>
						<IconChevronUp className="size-4" />
					</button>
				</div>
				<div className="flex min-h-0 flex-1 flex-col overflow-hidden">
					<TabsContent
						value="console"
						className="m-0 min-h-0 flex-1 overflow-auto p-3"
					>
						<pre className="font-mono text-xs leading-relaxed text-muted-foreground">
							{filteredConsoleLines.length === 0
								? "No matching console output."
								: filteredConsoleLines.join("\n")}
						</pre>
					</TabsContent>
					<TabsContent
						value="logs"
						className="m-0 min-h-0 flex-1 overflow-auto p-2"
					>
						{!activeFlowTab ? (
							<p className="px-1 py-2 text-xs text-muted-foreground">
								Switch to a flow tab to see execution logs. Collection request
								results stay in the request editor.
							</p>
						) : filteredLogs.length === 0 && !runError ? (
							<p className="px-1 py-2 text-xs text-muted-foreground">
								No logs yet. Run a flow to see execution steps and response
								objects.
							</p>
						) : (
							<div className="flex flex-col gap-1">
								{filteredLogs.map((entry, i) => (
									<LogEntryRow
										key={`${entry.ts}-${entry.message}-${i}`}
										entry={entry}
									/>
								))}
								{runError && logLevel !== "info" ? (
									<div className="rounded-md border border-destructive/20 bg-destructive/5 px-2 py-1.5">
										<div className="flex flex-wrap items-start gap-2 pl-5">
											<Badge variant="destructive">error</Badge>
											<span className="min-w-0 flex-1 break-words font-mono text-xs whitespace-pre-wrap text-destructive">
												{runError}
											</span>
										</div>
									</div>
								) : null}
							</div>
						)}
					</TabsContent>
					<TabsContent
						value="history"
						className="m-0 min-h-0 flex-1 overflow-auto p-2"
					>
						{!activeFlowTab ? (
							<p className="px-1 py-2 text-xs text-muted-foreground">
								Switch to a flow tab to browse run history.
							</p>
						) : historyEntries.length === 0 ? (
							<p className="px-1 py-2 text-xs text-muted-foreground">
								No completed runs yet for {activeFlowTab.flowId}.
							</p>
						) : (
							<ul className="flex flex-col gap-1">
								{historyEntries.map((entry) => (
									<li key={entry.runId}>
										<Button
											type="button"
											variant="ghost"
											size="sm"
											className="h-auto w-full justify-start px-2 py-1.5 font-mono text-xs font-normal"
											onClick={() => replayRunFromHistory(entry.runId)}
										>
											<span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
												<span className="flex w-full items-center gap-2">
													<Badge variant={entry.ok ? "outline" : "destructive"}>
														{entry.ok ? "ok" : "fail"}
													</Badge>
													<span className="truncate text-muted-foreground tabular-nums">
														{new Date(entry.ts).toLocaleString()}
													</span>
												</span>
												<span className="truncate text-foreground">
													{entry.runId.slice(0, 8)}
													{entry.error ? ` · ${entry.error}` : ""}
												</span>
											</span>
										</Button>
									</li>
								))}
							</ul>
						)}
					</TabsContent>
					<TabsContent
						value="mcp"
						className="m-0 min-h-0 flex-1 overflow-auto p-2"
					>
						{filteredMcpActivity.length === 0 ? (
							<p className="px-1 py-2 text-xs text-muted-foreground">
								{mcpActivityLog.length === 0
									? "No MCP activity yet. Connect an agent from Workspace settings → AI / MCP."
									: "No matching MCP activity."}
							</p>
						) : (
							<ul className="flex flex-col gap-1">
								{[...filteredMcpActivity].reverse().map((event, index) => (
									<McpActivityRow
										key={`${event.ts}-${event.tool}-${index}`}
										event={event}
									/>
								))}
							</ul>
						)}
					</TabsContent>
				</div>
			</Tabs>
		</div>
	);
}
