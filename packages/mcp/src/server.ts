import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
	createMcpHandler,
	hostHeaderValidationResponse,
	localhostAllowedHostnames,
	localhostAllowedOrigins,
	McpServer,
	originValidationResponse,
} from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { loadWorkspace } from "@quester-studio/engine";
import { z } from "zod";
import {
	appendMcpActivity,
	changedFlowNodeIds,
	getMcpToolError,
	sanitizeMcpActivityError,
	summarizeToolArgs,
} from "./activity-log.js";
import {
	describeNodeTypeTool,
	getNodeTool,
	listEnvKeysTool,
	listNodeTypesTool,
	patchNodeTool,
	suggestJmespathTool,
} from "./collab-tools.js";
import type { McpWorkspaceContext } from "./handlers.js";
import {
	createMcpWorkspaceContext,
	inspectLastRunTool,
	listFlowsTool,
	patchFlowTool,
	readFlowTool,
	runFlowTool,
	saveFlowTool,
	validateFlowTool,
} from "./handlers.js";

export type CreateQuesterMcpServerOptions = {
	workspaceRoot: string;
	/** Injected context for tests; defaults to a new context. */
	context?: McpWorkspaceContext;
	version?: string;
};

type ToolResult = {
	content: Array<{ type: "text"; text: string }>;
	isError?: boolean;
};

function flowFromToolResult(result: ToolResult): unknown {
	const text = result.content.find((item) => item.type === "text")?.text;
	if (!text) return undefined;
	try {
		const value = JSON.parse(text) as unknown;
		return isRecord(value) ? value.flow : undefined;
	} catch {
		return undefined;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Minimal surface we need from the MCP SDK McpServer. */
export type QuesterMcpServerHandle = {
	registerTool: (
		name: string,
		config: {
			description: string;
			inputSchema: Record<string, unknown>;
		},
		handler: (args: Record<string, unknown>) => Promise<ToolResult>,
	) => void;
	connect: (transport: unknown) => Promise<void>;
};

type ZodLike = {
	string: () => {
		describe: (d: string) => unknown;
		optional: () => { describe: (d: string) => unknown };
	};
	unknown: () => {
		optional: () => { describe: (d: string) => unknown };
		describe: (d: string) => unknown;
	};
	boolean: () => {
		optional: () => { describe: (d: string) => unknown };
	};
};

async function loadSdk(): Promise<{
	McpServer: new (opts: {
		name: string;
		version: string;
	}) => QuesterMcpServerHandle;
	StdioServerTransport: new () => unknown;
	z: ZodLike;
}> {
	return {
		McpServer: McpServer as unknown as new (opts: {
			name: string;
			version: string;
		}) => QuesterMcpServerHandle,
		StdioServerTransport: StdioServerTransport as unknown as new () => unknown,
		z: z as unknown as ZodLike,
	};
}

export async function createQuesterMcpServer(
	options: CreateQuesterMcpServerOptions,
): Promise<{ server: QuesterMcpServerHandle; context: McpWorkspaceContext }> {
	const { McpServer, z } = await loadSdk();
	const context =
		options.context ?? createMcpWorkspaceContext(options.workspaceRoot);
	const server = new McpServer({
		name: "quester",
		version: options.version ?? "0.6.2",
	});

	const register = (
		name: string,
		config: {
			description: string;
			inputSchema: Record<string, unknown>;
		},
		handler: (args: Record<string, unknown>) => Promise<ToolResult>,
	) => {
		server.registerTool(name, config, async (args) => {
			const started = Date.now();
			const meta = summarizeToolArgs(name, args);
			const writesWholeFlow = name === "save_flow" || name === "patch_flow";
			let previousFlow: unknown;
			let hasPreviousFlowSnapshot = false;
			let touchedNodeIds = meta.touchedNodeIds;
			try {
				if (writesWholeFlow && meta.flowId) {
					try {
						const workspace = await loadWorkspace(context.workspaceRoot);
						previousFlow = workspace.flows[meta.flowId];
						hasPreviousFlowSnapshot = true;
					} catch (error) {
						console.warn(
							"Could not snapshot flow before MCP write; node attribution will be omitted",
							error,
						);
					}
				}
				const result = await handler(args);
				const error = getMcpToolError(result);
				if (writesWholeFlow) {
					touchedNodeIds =
						error === undefined && hasPreviousFlowSnapshot
							? changedFlowNodeIds(previousFlow, flowFromToolResult(result))
							: undefined;
				}
				await appendMcpActivity(context.workspaceRoot, {
					tool: name,
					ok: error === undefined,
					summary: meta.summary,
					flowId: meta.flowId,
					nodeId: meta.nodeId,
					changedFields: meta.changedFields,
					touchedNodeIds,
					durationMs: Date.now() - started,
					error,
				});
				return result;
			} catch (err) {
				await appendMcpActivity(context.workspaceRoot, {
					tool: name,
					ok: false,
					summary: meta.summary,
					flowId: meta.flowId,
					nodeId: meta.nodeId,
					changedFields: meta.changedFields,
					touchedNodeIds: writesWholeFlow ? undefined : touchedNodeIds,
					durationMs: Date.now() - started,
					error: sanitizeMcpActivityError(
						err instanceof Error ? err.message : String(err),
					),
				});
				throw err;
			}
		});
	};

	register(
		"list_flows",
		{
			description:
				"List flows in the configured Quester workspace (id and name). Does not expose secrets.",
			inputSchema: {},
		},
		async () => listFlowsTool(context),
	);

	register(
		"read_flow",
		{
			description:
				"Read a flow JSON document by id (graph/config only — not run bodies or secret values).",
			inputSchema: {
				flowId: z.string().describe("Flow id (filename without .flow.json)"),
			},
		},
		async (args) => readFlowTool(context, { flowId: String(args.flowId) }),
	);

	register(
		"validate_flow",
		{
			description:
				"Validate a flow by id (from workspace) or by providing flow JSON.",
			inputSchema: {
				flowId: z.string().optional().describe("Flow id to load and validate"),
				flow: z.unknown().optional().describe("Raw flow JSON to validate"),
			},
		},
		async (args) =>
			validateFlowTool(context, {
				flowId: args.flowId !== undefined ? String(args.flowId) : undefined,
				flow: args.flow,
			}),
	);

	register(
		"run_flow",
		{
			description:
				"Execute a workspace flow (may use secrets + network). Response returns step summary + TypeScript/JSON Schema shapes of outputs — not raw JSON bodies. Secrets are never returned.",
			inputSchema: {
				flowId: z.string().describe("Flow id to run"),
				env: z
					.string()
					.optional()
					.describe("Environment name (default: local)"),
				input: z
					.unknown()
					.optional()
					.describe("Flow input object (default: {})"),
			},
		},
		async (args) => {
			let activityQueue = Promise.resolve();
			const result = await runFlowTool(
				context,
				{
					flowId: String(args.flowId),
					env: args.env !== undefined ? String(args.env) : undefined,
					input: args.input,
				},
				(event) => {
					activityQueue = activityQueue.then(() =>
						appendMcpActivity(context.workspaceRoot, {
							tool: "run_flow",
							ok: event.phase !== "error",
							summary: event.summary,
							flowId: String(args.flowId),
							nodeId: event.nodeId,
							phase: event.phase,
							error: event.error,
						}),
					);
				},
			);
			await activityQueue;
			return result;
		},
	);

	register(
		"inspect_last_run",
		{
			description:
				"Inspect last run as TypeScript/JSON Schema shapes and JMESPath paths (default). Pass includeValues=true only when needed — values are redacted (secrets + sensitive keys). Never returns secret store contents.",
			inputSchema: {
				flowId: z.string().optional().describe("Flow id (default: latest any)"),
				nodeId: z
					.string()
					.optional()
					.describe("If set, return that node's I/O shapes only"),
				includeValues: z
					.boolean()
					.optional()
					.describe("Opt-in redacted samples (default false)"),
			},
		},
		async (args) =>
			inspectLastRunTool(context, {
				flowId: args.flowId !== undefined ? String(args.flowId) : undefined,
				nodeId: args.nodeId !== undefined ? String(args.nodeId) : undefined,
				includeValues: args.includeValues === true,
			}),
	);

	register(
		"save_flow",
		{
			description:
				"Validate and write a full flow JSON to the workspace flows directory.",
			inputSchema: {
				flow: z.unknown().describe("Complete flow document (must pass schema)"),
			},
		},
		async (args) => saveFlowTool(context, { flow: args.flow }),
	);

	register(
		"patch_flow",
		{
			description:
				"Apply an RFC 7396 JSON Merge Patch to an existing flow, validate, and save. Null values delete keys.",
			inputSchema: {
				flowId: z.string().describe("Flow id to patch"),
				patch: z.unknown().describe("JSON Merge Patch object"),
			},
		},
		async (args) =>
			patchFlowTool(context, {
				flowId: String(args.flowId),
				patch: args.patch,
			}),
	);

	register(
		"list_node_types",
		{
			description:
				"List builtin node types with short summaries (for authoring).",
			inputSchema: {},
		},
		async () => listNodeTypesTool(),
	);

	register(
		"describe_node_type",
		{
			description:
				"JSON Schema for a builtin node type's data fields (helps agents edit nodes safely).",
			inputSchema: {
				type: z.string().describe("Node type, e.g. extract, http, assert"),
			},
		},
		async (args) => describeNodeTypeTool({ type: String(args.type) }),
	);

	register(
		"get_node",
		{
			description:
				"Get one node config + adjacent edges (no run bodies / secrets).",
			inputSchema: {
				flowId: z.string(),
				nodeId: z.string(),
			},
		},
		async (args) =>
			getNodeTool(context, {
				flowId: String(args.flowId),
				nodeId: String(args.nodeId),
			}),
	);

	register(
		"patch_node",
		{
			description:
				"Merge-patch a single node's data (validate), then save the flow. Ideal for setting extract.expression after JMESPath help.",
			inputSchema: {
				flowId: z.string(),
				nodeId: z.string(),
				dataPatch: z
					.unknown()
					.describe("JSON Merge Patch applied to node.data"),
			},
		},
		async (args) =>
			patchNodeTool(context, {
				flowId: String(args.flowId),
				nodeId: String(args.nodeId),
				dataPatch: args.dataPatch,
			}),
	);

	register(
		"suggest_jmespath",
		{
			description:
				"Collaborate on JMESPath for a node: returns upstream wire TypeScript/schema shapes, example paths, and how to patch_node. Does not send raw JSON values by default.",
			inputSchema: {
				flowId: z.string(),
				nodeId: z.string().describe("Usually an extract/assert/inspect node"),
				goal: z
					.string()
					.optional()
					.describe("What the user wants, e.g. 'product id from login body'"),
				includeValues: z
					.boolean()
					.optional()
					.describe("Opt-in redacted upstream samples"),
			},
		},
		async (args) =>
			suggestJmespathTool(context, {
				flowId: String(args.flowId),
				nodeId: String(args.nodeId),
				goal: args.goal !== undefined ? String(args.goal) : undefined,
				includeValues: args.includeValues === true,
			}),
	);

	register(
		"list_env_keys",
		{
			description:
				"List environment names and variable KEYS only (never values). Reminds agent that secrets stay in {{secrets.*}}.",
			inputSchema: {},
		},
		async () => listEnvKeysTool(context),
	);

	return { server, context };
}

export const DEFAULT_MCP_HTTP_PORT = 3847;
export const DEFAULT_MCP_HTTP_PATH = "/mcp";
const DEFAULT_MCP_HTTP_HOST = "127.0.0.1";

export type StartHttpServerOptions = {
	/** Returns the currently active workspace root, or null if none is open. */
	getWorkspaceRoot: () => string | null;
	port?: number;
	host?: string;
	path?: string;
	version?: string;
};

export type HttpMcpServerHandle = {
	host: string;
	port: number;
	path: string;
	url: string;
	close: () => Promise<void>;
};

async function loadHttpSdk(): Promise<{
	createMcpHandler: (
		factory: () => Promise<QuesterMcpServerHandle> | QuesterMcpServerHandle,
	) => {
		fetch: (request: Request) => Promise<Response>;
		close: () => Promise<void>;
	};
	hostHeaderValidationResponse: (
		request: Request,
		allowedHostnames: string[],
	) => Response | undefined;
	originValidationResponse: (
		request: Request,
		allowedOrigins: string[],
	) => Response | undefined;
	localhostAllowedHostnames: () => string[];
	localhostAllowedOrigins: () => string[];
}> {
	return {
		createMcpHandler: createMcpHandler as unknown as (
			factory: () => Promise<QuesterMcpServerHandle> | QuesterMcpServerHandle,
		) => {
			fetch: (request: Request) => Promise<Response>;
			close: () => Promise<void>;
		},
		hostHeaderValidationResponse: hostHeaderValidationResponse as unknown as (
			request: Request,
			allowedHostnames: string[],
		) => Response | undefined,
		originValidationResponse: originValidationResponse as unknown as (
			request: Request,
			allowedOrigins: string[],
		) => Response | undefined,
		localhostAllowedHostnames,
		localhostAllowedOrigins,
	};
}

async function createNoWorkspaceMcpServer(
	version?: string,
): Promise<QuesterMcpServerHandle> {
	const { McpServer } = await loadSdk();
	const server = new McpServer({
		name: "quester",
		version: version ?? "0.6.2",
	});
	const noWorkspaceResult = async (): Promise<ToolResult> => ({
		content: [
			{
				type: "text",
				text: "No workspace is currently open in Quester Studio. Open a workspace in the app and retry.",
			},
		],
		isError: true,
	});
	const toolNames = [
		"list_flows",
		"read_flow",
		"validate_flow",
		"run_flow",
		"inspect_last_run",
		"save_flow",
		"patch_flow",
		"list_node_types",
		"describe_node_type",
		"get_node",
		"patch_node",
		"suggest_jmespath",
		"list_env_keys",
	];
	for (const name of toolNames) {
		server.registerTool(
			name,
			{
				description: `Quester Studio tool (${name}). Open a workspace in Quester Studio to use it.`,
				inputSchema: {},
			},
			noWorkspaceResult,
		);
	}
	return server;
}

export async function startStdioServer(options: {
	workspaceRoot: string;
	version?: string;
}): Promise<void> {
	const { StdioServerTransport } = await loadSdk();
	const { server } = await createQuesterMcpServer(options);
	const transport = new StdioServerTransport();
	await server.connect(transport);
	console.error(
		`Quester MCP server listening on stdio (workspace: ${options.workspaceRoot})`,
	);
}

/**
 * Start a loopback-only Streamable HTTP MCP server whose active workspace is
 * resolved dynamically per request via `getWorkspaceRoot()`.
 */
export async function startHttpServer(
	options: StartHttpServerOptions,
): Promise<HttpMcpServerHandle> {
	const {
		createMcpHandler,
		hostHeaderValidationResponse,
		originValidationResponse,
		localhostAllowedHostnames,
		localhostAllowedOrigins,
	} = await loadHttpSdk();

	const host = options.host ?? DEFAULT_MCP_HTTP_HOST;
	const requestedPort = options.port ?? DEFAULT_MCP_HTTP_PORT;
	const path = options.path ?? DEFAULT_MCP_HTTP_PATH;
	const allowedHostnames = localhostAllowedHostnames();
	const allowedOrigins = localhostAllowedOrigins();

	const handler = createMcpHandler(async () => {
		const workspaceRoot = options.getWorkspaceRoot();
		if (!workspaceRoot) {
			return createNoWorkspaceMcpServer(options.version);
		}
		const { server } = await createQuesterMcpServer({
			workspaceRoot,
			version: options.version,
		});
		return server;
	});

	const httpServer = createServer(async (req, res) => {
		try {
			const reqUrl = new URL(
				req.url ?? "/",
				`http://${req.headers.host ?? `${host}:${requestedPort}`}`,
			);
			if (reqUrl.pathname !== path) {
				res.writeHead(404, { "content-type": "application/json" });
				res.end(JSON.stringify({ error: "Not found" }));
				return;
			}

			const headers = new Headers();
			for (const [key, value] of Object.entries(req.headers)) {
				if (value === undefined) continue;
				if (Array.isArray(value)) {
					for (const v of value) headers.append(key, v);
				} else {
					headers.set(key, value);
				}
			}

			const method = req.method ?? "GET";
			let body: Buffer | undefined;
			if (method !== "GET" && method !== "HEAD" && method !== "DELETE") {
				const chunks: Buffer[] = [];
				for await (const chunk of req) {
					chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
				}
				body = Buffer.concat(chunks);
			}

			const webReq = new Request(reqUrl.toString(), {
				method,
				headers,
				body: body && body.length > 0 ? new Uint8Array(body) : undefined,
			});
			// Keep the raw Host header for the MCP SDK's local-host validation.
			const hostValidationRequest = {
				url: webReq.url,
				headers: {
					get: (name: string) =>
						name.toLowerCase() === "host"
							? (req.headers.host ?? null)
							: headers.get(name),
				},
			} as Request;
			const hostRejection = hostHeaderValidationResponse(
				hostValidationRequest,
				allowedHostnames,
			);
			const originRejection =
				hostRejection ??
				originValidationResponse(hostValidationRequest, allowedOrigins);
			const webRes = originRejection ?? (await handler.fetch(webReq));

			res.statusCode = webRes.status;
			webRes.headers.forEach((value, key) => {
				res.setHeader(key, value);
			});
			const buf = Buffer.from(await webRes.arrayBuffer());
			res.end(buf);
		} catch (err) {
			if (!res.headersSent) {
				res.writeHead(500, { "content-type": "application/json" });
			}
			res.end(
				JSON.stringify({
					error: err instanceof Error ? err.message : String(err),
				}),
			);
		}
	});

	await new Promise<void>((resolveListen, rejectListen) => {
		httpServer.once("error", rejectListen);
		httpServer.listen(requestedPort, host, () => {
			httpServer.off("error", rejectListen);
			resolveListen();
		});
	});

	const addr = httpServer.address() as AddressInfo;
	const url = `http://${host}:${addr.port}${path}`;

	return {
		host,
		port: addr.port,
		path,
		url,
		close: async () => {
			await handler.close();
			await new Promise<void>((resolveClose, rejectClose) => {
				httpServer.close((err) => {
					if (err) rejectClose(err);
					else resolveClose();
				});
			});
		},
	};
}
