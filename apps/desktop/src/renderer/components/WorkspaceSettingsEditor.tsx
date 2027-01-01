import type { WorkspaceV1 } from "@quester-studio/schema";
import { useEffect, useState } from "react";
import {
	applyHttpSettingsPatch,
	HttpSettingsFields,
	type HttpSettingsPatch,
} from "@/components/HttpSettingsFields.js";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.js";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select.js";
import { Textarea } from "@/components/ui/textarea.js";
import type {
	WorkspaceSettingsCategory,
	WorkspaceSettingsEditorTab,
} from "@/lib/editorTabs.js";
import { desktopRpc } from "@/lib/electrobun.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import {
	SettingsField,
	SettingsPageLayout,
	SettingsSection,
} from "./SettingsPageLayout.js";

const CATEGORIES = [
	{ id: "details", label: "Details" },
	{ id: "mcp", label: "AI / MCP" },
	{ id: "http", label: "HTTP" },
	{ id: "runs", label: "Runs" },
] as const;

type WorkspaceSettingsEditorProps = {
	tab: WorkspaceSettingsEditorTab;
	onChange: (manifest: WorkspaceV1) => void;
	onSave: () => void;
	canSave: boolean;
	workspacePath: string;
};

export function WorkspaceSettingsEditor({
	tab,
	onChange,
	onSave,
	canSave,
	workspacePath,
}: WorkspaceSettingsEditorProps) {
	const { manifest } = tab;
	const [category, setCategory] = useState<WorkspaceSettingsCategory>(
		tab.category,
	);
	useEffect(() => {
		setCategory(tab.category);
	}, [tab.category]);
	const setWorkspaceSettingsCategory = useQuesterStore(
		(s) => s.setWorkspaceSettingsCategory,
	);
	const mcpStatus = useQuesterStore((s) => s.mcpServerStatus);
	const startMcpServer = useQuesterStore((s) => s.startMcpServer);
	const stopMcpServer = useQuesterStore((s) => s.stopMcpServer);
	const selectCategory = (id: string) => {
		const next = id as WorkspaceSettingsCategory;
		setCategory(next);
		setWorkspaceSettingsCategory(next);
	};
	const [mcpConfig, setMcpConfig] = useState("");
	const [mcpConfigError, setMcpConfigError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		void desktopRpc
			.getMcpConfigSnippet(workspacePath)
			.then((snippet) => {
				if (!cancelled) setMcpConfig(snippet);
			})
			.catch((error: unknown) => {
				if (!cancelled) {
					setMcpConfigError(
						error instanceof Error
							? error.message
							: "Could not load MCP config",
					);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [workspacePath]);

	const copyMcpConfig = async () => {
		if (!mcpConfig) return;
		try {
			await navigator.clipboard.writeText(mcpConfig);
			setMcpConfigError(null);
		} catch (error) {
			setMcpConfigError(
				error instanceof Error ? error.message : "Could not copy MCP config",
			);
		}
	};

	const patchManifest = (partial: Partial<WorkspaceV1>) => {
		onChange({ ...manifest, ...partial });
	};

	const patchHttp = (partial: HttpSettingsPatch) => {
		onChange({
			...manifest,
			settings: {
				...manifest.settings,
				http: applyHttpSettingsPatch(manifest.settings?.http, partial),
			},
		});
	};

	const runsEnabled = Boolean(manifest.runs?.enabled);
	const runsDir = manifest.runs?.dir ?? "runs";

	const patchRuns = (partial: { enabled?: boolean; dir?: string }) => {
		const nextEnabled = partial.enabled ?? runsEnabled;
		const nextDir = (partial.dir ?? runsDir).trim() || "runs";
		onChange({
			...manifest,
			runs: {
				enabled: nextEnabled,
				dir: nextDir,
			},
		});
	};

	return (
		<SettingsPageLayout
			title="Workspace settings"
			categories={[...CATEGORIES]}
			activeCategory={category}
			onCategoryChange={selectCategory}
			footer={
				<Button size="sm" disabled={!canSave} onClick={onSave}>
					Save
				</Button>
			}
		>
			{category === "details" ? (
				<SettingsSection title="Details">
					<SettingsField
						label="Name"
						htmlFor="ws-name"
						description="Display name stored in quester.json."
					>
						<Input
							id="ws-name"
							value={manifest.name}
							onChange={(e) => patchManifest({ name: e.target.value })}
							className="bg-background"
						/>
					</SettingsField>
					<SettingsField
						label="Description"
						htmlFor="ws-description"
						description="Optional notes for collaborators."
					>
						<Textarea
							id="ws-description"
							value={manifest.description ?? ""}
							onChange={(e) =>
								patchManifest({
									description: e.target.value || undefined,
								})
							}
							rows={4}
							className="bg-background"
						/>
					</SettingsField>
				</SettingsSection>
			) : null}

			{category === "http" ? (
				<SettingsSection title="HTTP defaults">
					<HttpSettingsFields
						idPrefix="ws"
						http={manifest.settings?.http}
						onPatch={patchHttp}
						allowInherit
						inheritHint="Unset TLS inherits App Preferences / env. Cookie jar defaults to on when unset."
					/>
				</SettingsSection>
			) : null}

			{category === "mcp" ? (
				<SettingsSection title="AI / MCP">
					<div className="flex max-w-2xl flex-col gap-4">
						<div className="rounded-lg border border-border bg-card p-3">
							<div className="flex flex-wrap items-center justify-between gap-3">
								<div className="min-w-0">
									<h3 className="text-xs font-medium text-foreground">
										Local MCP server
									</h3>
									<p className="mt-1 text-xs text-muted-foreground">
										Let AI agents work with the active workspace.
									</p>
								</div>
								<div className="flex shrink-0 items-center gap-3">
									<span
										role="status"
										aria-live="polite"
										className="flex items-center gap-1.5 text-xs text-muted-foreground"
									>
										<span
											aria-hidden="true"
											className={
												mcpStatus.running
													? "size-1.5 rounded-full bg-emerald-500"
													: "size-1.5 rounded-full bg-muted-foreground/50"
											}
										/>
										{mcpStatus.running ? "Running" : "Stopped"}
									</span>
									{mcpStatus.running ? (
										<Button
											size="sm"
											variant="outline"
											onClick={() => void stopMcpServer()}
										>
											Stop
										</Button>
									) : (
										<Button
											size="sm"
											onClick={() => void startMcpServer()}
											disabled={!workspacePath}
										>
											Start
										</Button>
									)}
								</div>
							</div>
							{mcpStatus.running && mcpStatus.url ? (
								<p className="mt-3 break-all font-mono text-2xs text-muted-foreground">
									{mcpStatus.url}
								</p>
							) : null}
							{mcpStatus.error ? (
								<Alert variant="destructive" className="mt-3">
									<AlertTitle>MCP server error</AlertTitle>
									<AlertDescription className="break-words">
										{mcpStatus.error}
									</AlertDescription>
								</Alert>
							) : null}
						</div>

						<div className="flex flex-col gap-2">
							<div>
								<h3 className="text-xs font-medium text-foreground">
									Connect an AI agent
								</h3>
								<p className="mt-1 text-xs text-muted-foreground">
									Copy this into your AI host’s MCP settings. Start the server
									before connecting.
								</p>
							</div>
							{mcpConfig ? (
								<section
									aria-label="MCP server config"
									className="max-h-36 overflow-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-xs leading-relaxed text-foreground"
								>
									<pre>
										<code>{mcpConfig}</code>
									</pre>
								</section>
							) : null}
							<div className="flex items-center gap-3">
								<Button
									size="sm"
									onClick={() => void copyMcpConfig()}
									disabled={!mcpConfig}
								>
									Copy configuration
								</Button>
								{mcpConfigError ? (
									<span role="status" className="text-xs text-destructive">
										{mcpConfigError}
									</span>
								) : null}
							</div>
						</div>
					</div>
				</SettingsSection>
			) : null}

			{category === "runs" ? (
				<SettingsSection title="On-disk run logs">
					<SettingsField
						label="Write run folders"
						htmlFor="ws-runs-enabled"
						description="When on, each flow run creates a timestamped folder under the directory below with per-step JSON (input, processed input, output). Keep this folder gitignored."
					>
						<Select
							value={runsEnabled ? "on" : "off"}
							onValueChange={(value) => {
								if (value === "on" || value === "off") {
									patchRuns({ enabled: value === "on" });
								}
							}}
						>
							<SelectTrigger
								id="ws-runs-enabled"
								className="w-full bg-background"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="on">On</SelectItem>
								<SelectItem value="off">Off</SelectItem>
							</SelectContent>
						</Select>
					</SettingsField>
					<SettingsField
						label="Runs directory"
						htmlFor="ws-runs-dir"
						description="Relative to the workspace root (default: runs)."
					>
						<Input
							id="ws-runs-dir"
							value={runsDir}
							onChange={(e) => patchRuns({ dir: e.target.value })}
							placeholder="runs"
							className="bg-background font-mono"
						/>
					</SettingsField>
				</SettingsSection>
			) : null}
		</SettingsPageLayout>
	);
}
