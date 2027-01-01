import { resolve } from "node:path";
import {
	DEFAULT_MCP_HTTP_PATH,
	DEFAULT_MCP_HTTP_PORT,
	type HttpMcpServerHandle,
	startHttpServer,
} from "@quester-studio/mcp";

export type McpServerStatus = {
	running: boolean;
	workspace: string | null;
	pid: number | null;
	url: string | null;
	error: string | null;
};

type StatusListener = (status: McpServerStatus) => void;

let serverHandle: HttpMcpServerHandle | null = null;
let activeWorkspace: string | null = null;
let lastError: string | null = null;
const listeners = new Set<StatusListener>();

export function resolveMcpHttpPort(): number {
	const raw = process.env.QUESTER_MCP_PORT;
	if (!raw) return DEFAULT_MCP_HTTP_PORT;
	const parsed = Number.parseInt(raw, 10);
	return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535
		? parsed
		: DEFAULT_MCP_HTTP_PORT;
}

export function getDefaultMcpHttpUrl(): string {
	return `http://127.0.0.1:${resolveMcpHttpPort()}${DEFAULT_MCP_HTTP_PATH}`;
}

function emit(status: McpServerStatus) {
	for (const listener of listeners) {
		listener(status);
	}
}

export function onMcpServerStatus(listener: StatusListener): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function getMcpServerStatus(): McpServerStatus {
	const running = serverHandle !== null;
	return {
		running,
		workspace: activeWorkspace,
		pid: running ? process.pid : null,
		url: serverHandle?.url ?? null,
		error: lastError,
	};
}

/**
 * Update the active workspace targeted by the app-owned MCP server without
 * restarting the HTTP listener.
 */
export function setActiveMcpWorkspace(
	workspace: string | null,
): McpServerStatus {
	activeWorkspace = workspace ? resolve(workspace) : null;
	const status = getMcpServerStatus();
	emit(status);
	return status;
}

export async function startMcpServer(
	workspace?: string,
): Promise<McpServerStatus> {
	if (workspace) {
		activeWorkspace = resolve(workspace);
	}
	if (serverHandle) {
		lastError = null;
		const status = getMcpServerStatus();
		emit(status);
		return status;
	}

	lastError = null;
	try {
		serverHandle = await startHttpServer({
			getWorkspaceRoot: () => activeWorkspace,
			port: resolveMcpHttpPort(),
		});
	} catch (err) {
		serverHandle = null;
		lastError = err instanceof Error ? err.message : String(err);
	}

	const status = getMcpServerStatus();
	emit(status);
	return status;
}

export async function stopMcpServer(): Promise<McpServerStatus> {
	const handle = serverHandle;
	serverHandle = null;
	if (handle) {
		try {
			await handle.close();
		} catch (err) {
			lastError = err instanceof Error ? err.message : String(err);
		}
	}
	const status = getMcpServerStatus();
	emit(status);
	return status;
}
