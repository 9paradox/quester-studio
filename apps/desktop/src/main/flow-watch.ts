import { type FSWatcher, watch } from "node:fs";
import { realpath } from "node:fs/promises";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import { loadWorkspace } from "@quester-studio/engine";

export type FlowFileChangedEvent = {
	workspace: string;
	flowId: string;
	filename: string;
};

const watchers = new Map<string, FSWatcher>();

export function buildMcpConfigSnippet(
	url = "http://127.0.0.1:3847/mcp",
): string {
	const config = {
		mcpServers: {
			quester: {
				url,
			},
		},
	};
	return JSON.stringify(config, null, 2);
}

export async function watchWorkspaceFlows(
	workspace: string,
	onChange: (event: FlowFileChangedEvent) => void,
): Promise<{ ok: true }> {
	const root = resolve(workspace);
	stopWatchWorkspaceFlows(root);
	const ws = await loadWorkspace(root);
	const flowsDir = resolve(root, ws.manifest.flowsDir);
	const [realRoot, realFlowsDir] = await Promise.all([
		realpath(root),
		realpath(flowsDir),
	]);
	const rel = relative(realRoot, realFlowsDir);
	if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
		throw new Error("Flows directory resolves outside workspace");
	}
	const watcher = watch(flowsDir, { persistent: false }, (_type, filename) => {
		if (!filename) return;
		const name = basename(filename.toString());
		if (!name.endsWith(".flow.json")) return;
		const flowId = name.slice(0, -".flow.json".length);
		if (!flowId) return;
		onChange({ workspace: root, flowId, filename: name });
	});
	watchers.set(root, watcher);
	return { ok: true };
}

export function stopWatchWorkspaceFlows(workspace?: string): { ok: true } {
	if (workspace) {
		const root = resolve(workspace);
		watchers.get(root)?.close();
		watchers.delete(root);
		return { ok: true };
	}
	for (const watcher of watchers.values()) watcher.close();
	watchers.clear();
	return { ok: true };
}
