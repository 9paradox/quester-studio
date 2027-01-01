---
title: Model Context Protocol (MCP)
description: Connect an AI agent to a Quester workspace through the local MCP server.
---

Quester provides two local MCP transports:

- The CLI server uses standard input and output. The MCP host starts one CLI process for a workspace; it does not open a network listener.
- The desktop server uses Streamable HTTP on loopback (`http://127.0.0.1:3847/mcp` by default). Start it from **Workspace settings → AI / MCP**. It always targets the active workspace.

## Connect with the CLI

With the Quester CLI installed, configure your MCP host to run:

```json
{
  "mcpServers": {
    "quester": {
      "command": "quester",
      "args": ["mcp", "serve", "--workspace", "/absolute/path/to/workspace"]
    }
  }
}
```

The workspace path must point to a folder containing `quester.json`. `QUESTER_WORKSPACE` can provide the default path when `--workspace` is omitted.

For a local checkout, build the CLI and packages first, then use the built CLI entry point:

```sh
bun run build:pkgs
bun packages/cli/dist/cli.js mcp serve --workspace /absolute/path/to/workspace
```

In Quester Studio, open **Workspace settings → AI / MCP** and copy the generated host configuration for the current workspace. Once the host connects, MCP tool calls appear in the desktop **MCP activity** panel. Flow edits made by the agent reload in the canvas; if the open flow has a local draft, the banner lets you accept the disk version or keep the draft.

The desktop-generated configuration uses the local HTTP endpoint instead of the CLI command. Start the desktop MCP server before connecting the host. The endpoint follows the active workspace, so the generated configuration does not contain a workspace path.

## Available tools

- `list_flows`, `read_flow`, and `get_node` inspect workspace flows and node configuration.
- `list_node_types`, `describe_node_type`, `list_env_keys`, and `suggest_jmespath` help an agent author flows. Environment values and secret values are not listed.
- `validate_flow` checks a workspace flow or supplied flow JSON.
- `run_flow` executes a workspace flow. It returns step summaries and output shapes by default.
- `inspect_last_run` returns output shapes and paths by default. `includeValues` opts into samples that are redacted for known secrets and sensitive fields.
- `save_flow`, `patch_flow`, and `patch_node` validate changes before writing a flow into the workspace.

## Ask an agent to author a flow

For example, ask your connected host:

> In this workspace, create a flow that loops over `input.products` and asserts that every product has category `smartphones`. Inspect the `foreach` and `assert` node schemas, save the flow, and validate it. Do not run it.

The host can use `list_node_types` and `describe_node_type` to inspect node configuration before composing the flow, then `save_flow` and `validate_flow` to write and verify it.

## Trust and privacy

The MCP process runs with the operating system permissions of the CLI user. Its tools can read and edit flow files inside the configured workspace. Review proposed flow edits before trusting an agent with a workspace.

The desktop HTTP endpoint binds to loopback and has no authentication; other local processes can connect while it is running. Stop it when it is not needed, and only connect trusted MCP hosts. Its tools can read and edit flow files inside the active workspace.

Running a flow can load that environment's secrets and make HTTP requests to URLs configured in the flow. Quester does not sandbox network egress. MCP run results omit response bodies by default; opt-in samples are redacted, and secret store values are never returned by MCP tools.

See the repository's `SECURITY.md` for the complete flow execution and secrets trust model.
