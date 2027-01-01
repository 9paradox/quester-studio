import { appendFile, lstat, mkdir, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";

/** One line in `.quester/mcp-activity.jsonl` (no secrets / raw bodies). */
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
};

export function mcpActivityLogPath(workspaceRoot: string): string {
	return join(resolve(workspaceRoot), ".quester", "mcp-activity.jsonl");
}

/** Append a single JSONL event for desktop / tools to tail. Best-effort. */
export async function appendMcpActivity(
	workspaceRoot: string,
	event: Omit<McpActivityEvent, "ts"> & { ts?: string },
): Promise<void> {
	const path = mcpActivityLogPath(workspaceRoot);
	const line = `${JSON.stringify({
		ts: event.ts ?? new Date().toISOString(),
		tool: event.tool,
		ok: event.ok,
		summary: event.summary.slice(0, 300),
		...(event.flowId ? { flowId: event.flowId.slice(0, 128) } : {}),
		...(event.nodeId ? { nodeId: event.nodeId.slice(0, 128) } : {}),
		...(event.durationMs != null ? { durationMs: event.durationMs } : {}),
		...(event.phase ? { phase: event.phase } : {}),
		...(event.error ? { error: sanitizeMcpActivityError(event.error) } : {}),
		...(event.changedFields?.length
			? { changedFields: sanitizeActivityLabels(event.changedFields) }
			: {}),
		...(event.touchedNodeIds?.length
			? { touchedNodeIds: sanitizeActivityLabels(event.touchedNodeIds) }
			: {}),
	})}\n`;
	try {
		const workspace = resolve(workspaceRoot);
		const metadataDir = dirname(path);
		try {
			await mkdir(metadataDir);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
		const metadataInfo = await lstat(metadataDir);
		if (!metadataInfo.isDirectory() || metadataInfo.isSymbolicLink()) return;
		const metadataRel = relative(
			await realpath(workspace),
			await realpath(metadataDir),
		);
		if (
			metadataRel === ".." ||
			metadataRel.startsWith(`..${sep}`) ||
			isAbsolute(metadataRel)
		) {
			return;
		}
		try {
			const fileInfo = await lstat(path);
			if (!fileInfo.isFile() || fileInfo.isSymbolicLink()) return;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		}
		await appendFile(path, line, "utf8");
	} catch {
		/* activity log must never break tool handlers */
	}
}

function sanitizeActivityLabels(values: string[]): string[] {
	return values
		.filter((value) => typeof value === "string")
		.slice(0, 100)
		.map((value) => value.slice(0, 128));
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeMcpActivityError(error: string): string {
	return error
		.replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
		.replace(
			/\b(authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret)\b\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
			"$1=[redacted]",
		)
		.replace(
			/([?&](?:access_token|api_key|token|secret|password)=)[^&#\s]*/gi,
			"$1[redacted]",
		)
		.replace(/[\r\n\t]+/g, " ")
		.slice(0, 500);
}

export function getMcpToolError(result: {
	content: Array<{ type: string; text?: string }>;
	isError?: boolean;
}): string | undefined {
	const text = result.content
		.filter((item) => item.type === "text")
		.map((item) => item.text ?? "")
		.join("\n")
		.trim();
	let payload: { ok?: unknown; error?: unknown } | undefined;
	try {
		payload = JSON.parse(text) as { ok?: unknown; error?: unknown };
	} catch {
		payload = undefined;
	}

	if (result.isError || payload?.ok === false) {
		const reason =
			typeof payload?.error === "string"
				? payload.error
				: result.isError && text && !payload
					? text
					: "The MCP action failed without a detailed error message.";
		return sanitizeMcpActivityError(reason);
	}
	return undefined;
}

function objectKeys(value: unknown): string[] | undefined {
	if (!isRecord(value)) return undefined;
	const keys = Object.keys(value)
		.slice(0, 32)
		.map((key) => key.slice(0, 128));
	return keys.length > 0 ? keys : undefined;
}

function nodesById(flow: unknown): Map<string, unknown> | undefined {
	if (!isRecord(flow) || !Array.isArray(flow.nodes)) return undefined;
	const nodes = new Map<string, unknown>();
	for (const node of flow.nodes) {
		if (isRecord(node) && typeof node.id === "string") {
			nodes.set(node.id, node);
		}
	}
	return nodes;
}

export function changedFlowNodeIds(
	previousFlow: unknown,
	nextFlow: unknown,
): string[] | undefined {
	const previousNodes = nodesById(previousFlow);
	const nextNodes = nodesById(nextFlow);
	if (!nextNodes) return undefined;
	const changed = [...nextNodes].flatMap(([id, node]) =>
		previousNodes?.has(id) && isDeepStrictEqual(previousNodes.get(id), node)
			? []
			: [id.slice(0, 128)],
	);
	return changed.length > 0 ? changed.slice(0, 100) : undefined;
}

export function summarizeToolArgs(
	tool: string,
	args: Record<string, unknown>,
): {
	summary: string;
	flowId?: string;
	nodeId?: string;
	changedFields?: string[];
	touchedNodeIds?: string[];
} {
	const flow = isRecord(args.flow) ? args.flow : undefined;
	const flowId =
		typeof args.flowId === "string"
			? args.flowId
			: typeof flow?.id === "string"
				? flow.id
				: undefined;
	const nodeId = typeof args.nodeId === "string" ? args.nodeId : undefined;
	const type = typeof args.type === "string" ? args.type : undefined;

	switch (tool) {
		case "list_flows":
			return { summary: "Listed flows" };
		case "read_flow":
			return { summary: `Read flow ${flowId ?? "?"}`, flowId };
		case "validate_flow":
			return {
				summary: flowId ? `Validated ${flowId}` : "Validated flow JSON",
				flowId,
			};
		case "run_flow":
			return {
				summary: `Ran ${flowId ?? "?"}${args.env ? ` (env ${String(args.env)})` : ""}`,
				flowId,
			};
		case "inspect_last_run":
			return {
				summary: nodeId
					? `Inspected last run · ${flowId ?? "latest"} / ${nodeId}`
					: `Inspected last run · ${flowId ?? "latest"}`,
				flowId,
				nodeId,
			};
		case "save_flow":
			return {
				summary: `Saved flow ${flowId ?? "?"}`,
				flowId,
			};
		case "patch_flow": {
			const patch = isRecord(args.patch) ? args.patch : undefined;
			return {
				summary: `Patched flow ${flowId ?? "?"}`,
				flowId,
				changedFields: objectKeys(patch),
			};
		}
		case "list_node_types":
			return { summary: "Listed node types" };
		case "describe_node_type":
			return { summary: `Described node type ${type ?? "?"}` };
		case "get_node":
			return {
				summary: `Got node ${nodeId ?? "?"} in ${flowId ?? "?"}`,
				flowId,
				nodeId,
			};
		case "patch_node":
			return {
				summary: `Patched node ${nodeId ?? "?"} in ${flowId ?? "?"}`,
				flowId,
				nodeId,
				changedFields: objectKeys(args.dataPatch),
				touchedNodeIds: nodeId ? [nodeId] : undefined,
			};
		case "suggest_jmespath":
			return {
				summary: `Suggested JMESPath for ${nodeId ?? "?"} (${flowId ?? "?"})`,
				flowId,
				nodeId,
			};
		case "list_env_keys":
			return { summary: "Listed env keys" };
		default:
			return {
				summary: flowId ? `${tool} · ${flowId}` : tool,
				flowId,
				nodeId,
			};
	}
}

/** Tools that mutate workspace flow files — desktop should reload. */
export const MCP_MUTATING_TOOLS = new Set([
	"save_flow",
	"patch_flow",
	"patch_node",
]);
