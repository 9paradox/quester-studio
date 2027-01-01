import { existsSync, type FSWatcher, watch } from "node:fs";
import { lstat, mkdir, open, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { loadWorkspace } from "@quester-studio/engine";

export type McpActivityEvent = {
	ts: string;
	tool: string;
	ok: boolean;
	summary: string;
	flowId?: string;
	nodeId?: string;
	durationMs?: number;
	phase?: "running" | "complete" | "error";
	error?: string;
	changedFields?: string[];
	touchedNodeIds?: string[];
	replayed?: boolean;
};

type ActivityWatch = {
	workspace: string;
	watcher: FSWatcher | null;
	directoryWatcher: FSWatcher | null;
	interval: ReturnType<typeof setInterval>;
	offset: number;
	draining: boolean;
	pendingDrain: boolean;
};

const watchers = new Map<string, ActivityWatch>();
const ACTIVITY_FILE = ".quester/mcp-activity.jsonl";

function activityPath(workspace: string): string {
	return join(resolve(workspace), ACTIVITY_FILE);
}

function parseStringList(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const items = value
		.filter((item): item is string => typeof item === "string")
		.slice(0, 100)
		.map((item) => item.slice(0, 128));
	return items.length > 0 ? items : undefined;
}

function parseLines(text: string): McpActivityEvent[] {
	const events: McpActivityEvent[] = [];
	for (const line of text.split("\n")) {
		if (!line.trim()) continue;
		try {
			const value = JSON.parse(line) as Partial<McpActivityEvent>;
			if (typeof value.tool !== "string" || typeof value.summary !== "string") {
				continue;
			}
			const changedFields = parseStringList(value.changedFields);
			const touchedNodeIds = parseStringList(value.touchedNodeIds);
			events.push({
				ts: typeof value.ts === "string" ? value.ts : new Date().toISOString(),
				tool: value.tool,
				ok: value.ok !== false,
				summary: value.summary,
				...(typeof value.flowId === "string" ? { flowId: value.flowId } : {}),
				...(typeof value.nodeId === "string" ? { nodeId: value.nodeId } : {}),
				...(typeof value.durationMs === "number"
					? { durationMs: value.durationMs }
					: {}),
				...(value.phase === "running" ||
				value.phase === "complete" ||
				value.phase === "error"
					? { phase: value.phase }
					: {}),
				...(typeof value.error === "string"
					? { error: value.error.slice(0, 500) }
					: {}),
				...(changedFields ? { changedFields } : {}),
				...(touchedNodeIds ? { touchedNodeIds } : {}),
			});
		} catch {
			// Ignore a malformed record and continue with later lines.
		}
	}
	return events;
}

async function drain(
	entry: ActivityWatch,
	onEvent: (event: McpActivityEvent) => void,
): Promise<void> {
	if (entry.draining) {
		entry.pendingDrain = true;
		return;
	}
	entry.draining = true;
	try {
		do {
			entry.pendingDrain = false;
			const path = activityPath(entry.workspace);
			if (!existsSync(path)) continue;
			const info = await lstat(path);
			if (!info.isFile() || info.isSymbolicLink()) continue;
			const size = (await stat(path)).size;
			if (size < entry.offset) entry.offset = 0;
			if (size === entry.offset) continue;

			const file = await open(path, "r");
			try {
				const buffer = Buffer.alloc(size - entry.offset);
				await file.read(buffer, 0, buffer.length, entry.offset);
				const chunk = buffer.toString("utf8");
				const lastNewline = chunk.lastIndexOf("\n");
				if (lastNewline < 0) continue;
				const complete = chunk.slice(0, lastNewline + 1);
				entry.offset += Buffer.byteLength(complete, "utf8");
				for (const event of parseLines(complete)) onEvent(event);
			} finally {
				await file.close();
			}
		} while (entry.pendingDrain);
	} finally {
		entry.draining = false;
	}
}

export async function watchMcpActivity(
	workspace: string,
	onEvent: (event: McpActivityEvent) => void,
): Promise<{ ok: true; seeded: number }> {
	await loadWorkspace(resolve(workspace));
	const root = await realpath(resolve(workspace));
	stopWatchMcpActivity(root);
	const metadata = join(root, ".quester");
	try {
		const metadataInfo = await lstat(metadata);
		if (!metadataInfo.isDirectory() || metadataInfo.isSymbolicLink()) {
			throw new Error("Workspace metadata directory must be a real directory");
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		await mkdir(metadata);
	}
	const realMetadata = await realpath(metadata);
	const metadataRel = relative(root, realMetadata);
	if (
		metadataRel === ".." ||
		metadataRel.startsWith(`..${sep}`) ||
		isAbsolute(metadataRel)
	) {
		throw new Error("Workspace metadata directory resolves outside workspace");
	}
	const path = activityPath(root);
	let offset = 0;
	if (existsSync(path)) {
		const fileInfo = await lstat(path);
		if (!fileInfo.isFile() || fileInfo.isSymbolicLink()) {
			throw new Error("MCP activity log must be a regular file");
		}
		offset = (await stat(path)).size;
	}
	const entry: ActivityWatch = {
		workspace: root,
		watcher: null,
		directoryWatcher: null,
		interval: setInterval(() => {
			void drain(entry, onEvent).catch((error: unknown) => {
				console.error("Failed to read MCP activity", error);
			});
		}, 250),
		offset,
		draining: false,
		pendingDrain: false,
	};
	const ensureFileWatcher = () => {
		if (entry.watcher || !existsSync(path)) return;
		try {
			entry.watcher = watch(path, () => {
				void drain(entry, onEvent).catch((error: unknown) => {
					console.error("Failed to read MCP activity", error);
				});
			});
		} catch (error) {
			console.warn("Could not watch MCP activity file", error);
		}
	};
	try {
		entry.directoryWatcher = watch(
			join(root, ".quester"),
			(_event, filename) => {
				if (!filename || filename.toString() === "mcp-activity.jsonl") {
					ensureFileWatcher();
					void drain(entry, onEvent);
				}
			},
		);
	} catch (error) {
		console.warn("Could not watch workspace metadata directory", error);
	}
	ensureFileWatcher();
	watchers.set(root, entry);
	return { ok: true, seeded: 0 };
}

export function stopWatchMcpActivity(workspace?: string): { ok: true } {
	const close = (entry: ActivityWatch) => {
		entry.watcher?.close();
		entry.directoryWatcher?.close();
		clearInterval(entry.interval);
	};
	if (workspace) {
		const root = resolve(workspace);
		const entry = watchers.get(root);
		if (entry) close(entry);
		watchers.delete(root);
		return { ok: true };
	}
	for (const entry of watchers.values()) close(entry);
	watchers.clear();
	return { ok: true };
}
