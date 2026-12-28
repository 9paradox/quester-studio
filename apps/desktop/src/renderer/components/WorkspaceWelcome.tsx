import {
	IconFolderOpen,
	IconFolderPlus,
	IconPackage,
	IconX,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button.js";
import { focusRing } from "@/lib/focusRing.js";
import { cn } from "@/lib/utils.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import logoUrl from "../../../assets/quester-logo-128.png";

export function WorkspaceWelcome() {
	const isLoading = useQuesterStore((s) => s.isLoading);
	const loadError = useQuesterStore((s) => s.loadError);
	const loadErrorPath = useQuesterStore((s) => s.loadErrorPath);
	const recentWorkspacePaths = useQuesterStore((s) => s.recentWorkspacePaths);
	const openWorkspacePicker = useQuesterStore((s) => s.openWorkspacePicker);
	const createWorkspaceViaPicker = useQuesterStore(
		(s) => s.createWorkspaceViaPicker,
	);
	const openSampleWorkspace = useQuesterStore((s) => s.openSampleWorkspace);
	const openRecentWorkspace = useQuesterStore((s) => s.openRecentWorkspace);
	const forgetRecentWorkspace = useQuesterStore((s) => s.forgetRecentWorkspace);

	if (isLoading) {
		return (
			<div className="flex min-h-0 min-w-0 flex-1 items-center justify-center text-sm text-muted-foreground">
				Loading…
			</div>
		);
	}

	return (
		<div className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-auto bg-background px-6 py-10">
			<div className="flex w-full max-w-2xl flex-col items-center gap-7">
				<div className="max-w-md text-center">
					<img
						src={logoUrl}
						alt=""
						width={72}
						height={72}
						className="mx-auto size-[72px] rounded-2xl"
						draggable={false}
						decoding="async"
					/>
					<h1 className="mt-4 text-xl font-semibold tracking-tight">
						Quester Studio
					</h1>
					<p className="mt-2 text-sm text-muted-foreground">
						Open a workspace folder, create a new one, or try the sample to get
						started.
					</p>
				</div>
				<div className="flex flex-wrap items-center justify-center gap-2">
					<Button type="button" onClick={() => void openWorkspacePicker()}>
						<IconFolderOpen />
						Open workspace
					</Button>
					<Button
						type="button"
						variant="outline"
						onClick={() => void createWorkspaceViaPicker()}
					>
						<IconFolderPlus />
						Create workspace
					</Button>
					<Button
						type="button"
						variant="ghost"
						onClick={() => void openSampleWorkspace()}
					>
						<IconPackage />
						Open sample
					</Button>
				</div>
				{recentWorkspacePaths.length > 0 ? (
					<div className="w-full max-w-xl border-t border-border pt-5">
						<p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
							Recent workspaces
						</p>
						<ul className="space-y-1.5">
							{recentWorkspacePaths.map((path) => (
								<li
									key={path}
									className={cn(
										"flex flex-wrap items-center gap-1 rounded-md border border-border/70 bg-card px-1",
										loadErrorPath?.toLowerCase() === path.toLowerCase() &&
											"border-destructive/30",
									)}
								>
									<button
										type="button"
										className={cn(
											focusRing,
											"min-w-0 flex-1 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted",
										)}
										title={path}
										onClick={() => void openRecentWorkspace(path)}
									>
										<span className="block truncate">{path}</span>
										{loadErrorPath?.toLowerCase() === path.toLowerCase() ? (
											<span className="mt-0.5 block text-xs text-destructive">
												Could not open this workspace
											</span>
										) : null}
									</button>
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										aria-label={`Remove ${path} from recent workspaces`}
										title="Remove from recent"
										onClick={() => forgetRecentWorkspace(path)}
									>
										<IconX />
									</Button>
									{loadErrorPath?.toLowerCase() === path.toLowerCase() &&
									loadError ? (
										<details className="basis-full px-3 pb-2 text-xs text-muted-foreground">
											<summary className="w-fit cursor-pointer">
												Error details
											</summary>
											<pre className="mt-1 whitespace-pre-wrap break-all font-mono">
												{loadError}
											</pre>
										</details>
									) : null}
								</li>
							))}
						</ul>
					</div>
				) : null}
			</div>
		</div>
	);
}
