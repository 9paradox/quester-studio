# Plan 15 — MCP integration

**Priority:** 15 (later)  
**Status:** after polish track  
**ROADMAP:** §8 MCP integration  

## Goal

Expose Quester to agents via a local MCP **server** (Cursor / VS Code / Claude Desktop), with the same tools usable from CLI and desktop. Local-first trust boundaries.

## Out of scope

- Hosted multi-tenant MCP gateway (SaaS Later)
- Embedding an LLM inside Quester for NL→flow (host agent does that; pairs with plan 14 “generate/edit” later)
- Remote-controlling React Flow over MCP (select/drag nodes on a live canvas instance) in v1

## Dependencies

Stable validate/run APIs; `security-review` for tool surface; SECURITY notes if anything beyond stdio is exposed.

## Carry-forward from the parked WIP branch

The existing `feat/mcp-integration` branch contains a single parked WIP commit (`90c22a4`), based on `89551ea`. It is 25 commits behind current `main`, so carry the implementation forward in small slices from a branch based on current `main`; do not merge the old branch wholesale. A trial cherry-pick against current `main` exposed conflicts in desktop state/UI, CLI and engine execution wiring, node/schema exports, generated schemas, and `bun.lock`.

### Integration checklist

- [x] Reconcile package and workspace wiring first: MCP package exports, dependencies, Bun workspace config, and lockfile.
- [x] Port MCP tool handlers and path-safety tests; verify workspace scoping, validated writes, and symlink escape rejection.
- [x] Integrate CLI `mcp serve` with current CLI flags, workspace loading, secrets handling, run logging, and engine options.
- [x] Port desktop RPC, flow-file watching, and AI-following reload/accept/keep UI into current app state without replacing current form, run-history, settings, or close-guard behavior.
- [x] Port desktop MCP host config discovery, activity logging, and run/node following into current app state; verify workspace switching and shutdown.
- [x] Add desktop-managed MCP process controls for the app-owned loopback HTTP server. MCP stdio hosts continue to start and supervise their own CLI child process.
- [x] Rebuild schema outputs from source; all generated schemas match current source exports.
- [x] Update docs, SECURITY notes, changeset, and this plan for the local server and validated flow-editing tools.
- [x] Run `bun run check`, build packages/apps, and smoke-test CLI MCP initialization and tool listing. Desktop watcher/build and the full desktop suite pass.

The desktop merge hotspots from the trial were `AppShell`, `FlowCanvas`, `Panel`, `WorkspaceSettingsEditor`, `electrobun.ts`, `runHistory.ts`, `quester-store.ts`, and `shared/rpc.ts`. Current `main` has newer form-await, run-history quota, editor-tab, and RPC behavior that must be preserved while porting MCP additions.

## Approach

**Shared capabilities, two thin hosts**

- Shared tool/handler core (prefer small `@quester-studio/mcp` or equivalent) calling engine — not protocol in engine, not a desktop-only fork
- **CLI** `quester mcp serve` — primary stdio entry for agents
- **Desktop** — same tools; discovery/config + “AI following” UX; optional spawn/`serve` lifecycle

**Hybrid control model**

- Source of truth = workspace files (`*.flow.json`, etc.)
- Agent reads/writes/runs via MCP; desktop reloads and shows that the canvas is following agent activity
- Defer live in-memory canvas RPC until file-based edit + reload feels solid

**NL example** (“foreach product, assert category is phone”): host LLM in Cursor/Claude uses tools to inspect last node / flow, patch flow, validate, run — Quester supplies context + mutators, not the brain.

## Work

### Stage 1 — MCP server (read + run)

- [x] Shared tool handlers + stdio server wiring (reusable from CLI / desktop)
- [x] Tools: list flows, scoped workspace/flow read, validate, run flow
- [x] Tool: inspect last run / node outputs (enough for agent to “see” previous step shape)
- [x] CLI: `quester mcp serve` (workspace-scoped)
- [x] Sample + docs: connect Cursor / VS Code / Claude to a CLI workspace; run a sample flow
- [x] Trust notes: workspace path scoping; `run` can hit network / use secrets

### Stage 2 — Agent authoring (write)

- [x] Safe write / patch flow tools (validate before/after write; no path escape)
- [x] Docs: include a natural-language foreach + assert flow-authoring prompt for the connected host
- [x] CLI workspace remains first-class (no desktop required)

### Stage 3 — Desktop discovery + “AI following” UX

- [x] Copy / configure MCP snippet for current workspace (points at the desktop loopback HTTP endpoint)
- [x] Reload / sync canvas when flow files change under agent edits
- [x] Banner / mode: canvas controlled by AI / updating automatically; accept/discard when local edits conflict
- [x] Highlight the active node while `run_flow` streams node lifecycle events; focus `patch_node` targets in the canvas

### Deferred scope

- External MCP clients (calling third-party MCP tools from flow nodes) are not part of this feature.

### Later (not blocking Stage 1–3)

- [ ] Attach MCP session to an open desktop window (richer streaming vs disk-only)
- [ ] Live canvas control API over MCP (if hybrid file model proves insufficient)

## Done when

A local agent (Cursor / Claude / VS Code) can list, inspect, validate, and run a sample flow via MCP against a folder workspace; optional Stage 2 write + Stage 3 desktop “AI following” when those ship; docs describe the trust model.

## After complete — ask user to confirm

When this plan’s work is done and automated tests/lint pass, **ask the user** to manually verify (per shipped stage):

- [ ] **X** — Stage 1: agent via `quester mcp serve` can list, validate, and run a sample flow; inspect last run/node outputs.
- [ ] **Y** — Stage 2 (if shipped): agent can patch a flow safely (no path escape); validate/run still works from CLI workspace alone.
- [ ] **Z** — Stage 3 (if shipped): desktop MCP config / “AI following” reloads canvas on file edits.

Do not treat the plan as fully closed until the user confirms (or explicitly skips) these checks.

## Skills

`quester-studio`, `quester-desktop` (Stage 3), `security-review`
