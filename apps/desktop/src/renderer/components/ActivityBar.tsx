import {
	IconBox,
	IconFiles,
	IconFolder,
	IconForms,
	IconHistory,
	IconKey,
	IconSettings,
	IconStack2,
} from "@tabler/icons-react";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip.js";
import { formatKeyBinding } from "@/lib/commands.js";
import type { ActivityView } from "@/lib/nodeCatalog.js";
import { railButtonClass } from "@/lib/railButton.js";
import { useQuesterStore } from "@/stores/quester-store.js";

const topItems: Array<{
	view: ActivityView;
	label: string;
	icon: typeof IconFiles;
}> = [
	{ view: "flows", label: "Flows", icon: IconFiles },
	{ view: "forms", label: "Forms", icon: IconForms },
	{ view: "collections", label: "Collections", icon: IconFolder },
	{ view: "envs", label: "Environments", icon: IconStack2 },
	{ view: "secrets", label: "Secrets", icon: IconKey },
	{ view: "runs", label: "Runs", icon: IconHistory },
	{ view: "nodes", label: "Nodes", icon: IconBox },
];

export function ActivityBar() {
	const activeView = useQuesterStore((s) => s.activityView);
	const sidebarOpen = useQuesterStore((s) => s.sidebarOpen);
	const workspacePath = useQuesterStore((s) => s.workspacePath);
	const handleActivityView = useQuesterStore((s) => s.handleActivityView);

	return (
		<nav className="flex w-12 shrink-0 flex-col items-center border-r bg-sidebar py-2">
			<div className="flex flex-1 flex-col items-center gap-1">
				{workspacePath
					? topItems.map(({ view, label, icon: Icon }) => {
							const active = sidebarOpen && activeView === view;
							return (
								<Tooltip key={view}>
									<TooltipTrigger
										className={railButtonClass(active)}
										onClick={() => handleActivityView(view)}
										aria-label={label}
										aria-pressed={active}
									>
										<Icon className="size-4" />
									</TooltipTrigger>
									<TooltipContent side="right">{label}</TooltipContent>
								</Tooltip>
							);
						})
					: null}
			</div>
			<Tooltip>
				<TooltipTrigger
					className={railButtonClass(sidebarOpen && activeView === "settings")}
					onClick={() => handleActivityView("settings")}
					aria-label="Preferences"
					aria-pressed={sidebarOpen && activeView === "settings"}
				>
					<IconSettings className="size-4" />
				</TooltipTrigger>
				<TooltipContent side="right">
					Preferences · {formatKeyBinding("mod+comma")}
				</TooltipContent>
			</Tooltip>
		</nav>
	);
}
