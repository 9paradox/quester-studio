import { IconPlugConnected, IconRobot } from "@tabler/icons-react";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/lib/utils.js";
import { useQuesterStore } from "@/stores/quester-store.js";

/** Banner when MCP/agent is controlling or following the workspace. */
export function AiFollowingBanner() {
	const aiFollowing = useQuesterStore((state) => state.aiFollowing);
	const message = useQuesterStore((state) => state.aiFollowMessage);
	const pending = useQuesterStore((state) => state.pendingExternalFlow);
	const mcpRunning = useQuesterStore((state) => state.mcpServerStatus.running);
	const accept = useQuesterStore((state) => state.acceptExternalFlowChange);
	const discard = useQuesterStore((state) => state.discardExternalFlowChange);
	const setAiFollowing = useQuesterStore((state) => state.setAiFollowing);
	const stopMcpServer = useQuesterStore((state) => state.stopMcpServer);
	const openWorkspaceSettings = useQuesterStore(
		(state) => state.openWorkspaceSettings,
	);

	const active = aiFollowing || mcpRunning;
	if (!active) return null;

	const controlling = aiFollowing || Boolean(pending);

	return (
		<output
			className={cn(
				"mx-2 my-1 flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs shadow-sm",
				controlling
					? "border-warning/45 bg-warning/10 text-foreground"
					: "border-primary/35 bg-primary/5 text-foreground",
			)}
		>
			{controlling ? (
				<IconRobot className="size-4 shrink-0 text-warning" />
			) : (
				<IconPlugConnected className="size-4 shrink-0 text-primary" />
			)}
			<span className="min-w-0 flex-1 truncate font-medium">
				{controlling
					? (message ??
						"MCP / agent is updating this workspace — canvas follows disk")
					: "MCP server running — agents may edit flows via tools"}
			</span>
			{pending ? (
				<>
					<Button size="sm" onClick={accept}>
						Accept
					</Button>
					<Button size="sm" variant="outline" onClick={discard}>
						Keep draft
					</Button>
				</>
			) : (
				<>
					{mcpRunning ? (
						<Button
							size="sm"
							variant="outline"
							onClick={() => void stopMcpServer()}
						>
							Stop MCP
						</Button>
					) : null}
					{aiFollowing ? (
						<Button
							size="sm"
							variant="ghost"
							onClick={() => setAiFollowing(false)}
						>
							Dismiss
						</Button>
					) : (
						<Button
							size="sm"
							variant="ghost"
							onClick={() => void openWorkspaceSettings("mcp")}
						>
							Settings
						</Button>
					)}
				</>
			)}
		</output>
	);
}
