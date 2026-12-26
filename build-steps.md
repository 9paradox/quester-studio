# Quester Studio Build and Run Guide

This guide lists the commands for local development, debugging, testing, web builds, desktop builds, CLI builds, package builds, and release builds.

Run commands from the repository root unless a command says otherwise.

## Prerequisites

- Bun 1.3.14 or the version in `package.json`
- Git
- Windows, macOS, or Linux
- NSIS is optional for Windows desktop builds; it is required for an installer in CI or when `REQUIRE_NSIS=1`

Install dependencies:

```powershell
bun install
```

PowerShell users should use `;` rather than `&&` when chaining commands.

## Project Map

| Target            | Location                     | Main purpose                           | Built with        |
| ----------------- | ---------------------------- | -------------------------------------- | ----------------- |
| Schema            | `packages/schema`            | Zod schemas and emitted JSON schemas   | `tsc`             |
| Nodes             | `packages/nodes`             | Node implementations                   | `tsc`             |
| Engine            | `packages/engine`            | Flow execution engine                  | `tsc`             |
| API contract      | `packages/api-contract`      | API types and contract                 | `tsc`             |
| Workspace service | `packages/workspace-service` | Workspace file and execution service   | `tsc`             |
| CLI               | `packages/cli`               | `quester` command-line tool            | `tsc`             |
| API               | `apps/api`                   | HTTP API server                        | Bun               |
| Web               | `apps/web`                   | Astro documentation and marketing site | Astro             |
| Desktop           | `apps/desktop`               | Electrobun shell and React studio      | Vite + Electrobun |

## Fresh Setup

Install dependencies and build all workspace packages before using the API, CLI, desktop app, or web UI.

```powershell
bun install
bun run build:pkgs
```

Prepare Electrobun's local devkit before typechecking the desktop app or building its renderer:

```powershell
Set-Location apps/desktop
bunx electrobun prepare
Set-Location ../..
```

The package build order is:

1. `@quester-studio/schema`
2. `@quester-studio/nodes`
3. `@quester-studio/engine`
4. `@quester-studio/cli`
5. `@quester-studio/api-contract`
6. `@quester-studio/workspace-service`

## Common Commands

| Scenario                          | Command                 |
| --------------------------------- | ----------------------- |
| Build every package and app       | `bun run build`         |
| Build only packages               | `bun run build:pkgs`    |
| Build only apps                   | `bun run build:apps`    |
| Run typechecks                    | `bun run typecheck`     |
| Run lint checks                   | `bun run lint`          |
| Run lint, typecheck, and tests    | `bun run check`         |
| Run all tests                     | `bun run test`          |
| Run test coverage                 | `bun run test:coverage` |
| Format code                       | `bun run format`        |
| Start root Turbo development task | `bun run dev`           |

`bun run check` runs lint, typecheck, and tests and stops at the first failing stage. For a faster local loop, run only the affected package or app.

## Local Testing

### Quick validation

```powershell
bun run build:pkgs
bun run typecheck
bun run test
```

For the same CI-style sequence:

```powershell
bun run lint
bun run build:pkgs
bun run typecheck
bun run build:apps
bun run test
bun packages/cli/src/cli.ts validate examples/sample-workspace
```

### Test one package or app

```powershell
bun run --filter @quester-studio/schema test
bun run --filter @quester-studio/nodes test
bun run --filter @quester-studio/engine test
bun run --filter @quester-studio/cli test
bun run --filter @quester-studio/api-contract test
bun run --filter @quester-studio/workspace-service test
bun run --filter @quester-studio/api test
bun run --filter @quester-studio/desktop test
```

Run the desktop renderer smoke test:

```powershell
bun run --filter @quester-studio/desktop test:smoke
```

Run typecheck and build for one target:

```powershell
bun run --filter @quester-studio/<package-or-app> typecheck
bun run --filter @quester-studio/<package-or-app> build
```

## Debugging

VS Code tasks and launch configurations already cover the desktop and web development modes. See `DEBUGGING.md` for debugger attachment details.

### Desktop with UI hot reload

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop dev:hmr
```

- Opens the Electrobun desktop window.
- Vite serves the renderer at `http://127.0.0.1:5173`.
- React changes hot reload.
- The desktop RPC/backend remains available.

### Desktop with debugger attached

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop dev:hmr:debug
```

The inspect wait is enabled while VS Code or another debugger attaches.

Other desktop debug mode:

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop dev:debug
```

### Desktop web UI with mock data

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop dev:web:mock
```

- Opens `http://127.0.0.1:5173`.
- Uses in-memory fixture data.
- Does not require the API.
- Refreshing may discard unsaved in-memory changes.

### Desktop web UI with a real API

Terminal 1:

```powershell
bun run build:pkgs
bun run --filter @quester-studio/api dev
```

Terminal 2:

```powershell
bun run --filter @quester-studio/desktop dev:web
```

The API defaults to `http://127.0.0.1:8787`.

Override the API URL if needed:

```powershell
$env:VITE_QUESTER_API_URL="http://127.0.0.1:8787"
bun run --filter @quester-studio/desktop dev:web
```

### API only

```powershell
bun run build:pkgs
bun run --filter @quester-studio/api dev
```

Optional workspace override:

```powershell
$env:QUESTER_WORKSPACE_ROOT="H:\Projects\quester\quester-studio\examples\sample-workspace"
bun run --filter @quester-studio/api dev
```

### Browser and renderer debugging

Use browser DevTools for the React renderer and the VS Code launch configurations for the Electrobun/main-process side. Existing configurations include:

- Desktop renderer debugging
- Desktop attach/main debugging
- Desktop HMR debugging
- Desktop web debugging

See `DEBUGGING.md` and `.vscode/launch.json`.

## Web Scenarios

### Run the Astro documentation/web site

```powershell
bun run --filter @quester-studio/web dev
```

### Build only the Astro web site

```powershell
bun run --filter @quester-studio/web build
```

Output:

```text
apps/web/dist/
```

### Preview the built Astro web site

```powershell
bun run --filter @quester-studio/web build
bun run --filter @quester-studio/web preview
```

### Build only the desktop renderer as a browser app

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop build:web
```

Output:

```text
apps/desktop/dist/renderer-web/
```

Use `dev:web` or `dev:web:mock` for the browser development server.

## Desktop Scenarios

### Normal desktop development

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop dev
```

This performs a Vite build and starts the Electrobun desktop app.

### Desktop production renderer build

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop build
```

Output:

```text
apps/desktop/dist/renderer/
```

### Windows desktop package

Prerequisite: run from Windows.

```powershell
bun run build:pkgs
bun run --filter @quester-studio/desktop build:app
```

This:

1. Syncs the sample workspace.
2. Builds the renderer.
3. Builds the Electrobun stable app.
4. Creates the Windows portable package.
5. Creates an NSIS installer when NSIS is available or explicitly required.

Artifacts:

```text
apps/desktop/artifacts/
```

Typical Windows artifacts include:

- `Quester-*-win-x64-portable.zip`
- `Quester-*-win-x64-setup.exe`
- Electrobun update tarballs and setup archives

For a local Windows build that always requires NSIS:

```powershell
$env:REQUIRE_NSIS="1"
bun run --filter @quester-studio/desktop build:app
Remove-Item Env:REQUIRE_NSIS
```

Package an existing Windows build without rebuilding:

```powershell
bun run --filter @quester-studio/desktop package:windows
```

### macOS desktop package

```bash
bun run build:pkgs
bun run --filter @quester-studio/desktop build:app:mac
```

### Linux desktop package

On Linux, use the same Electrobun build command used by the release workflow:

```bash
bun run build:pkgs
bun run --filter @quester-studio/desktop build:app
```

Review `apps/desktop/artifacts/` for setup, AppImage, or Electrobun-generated outputs.

## Package Builds

### Build all publishable packages

```powershell
bun run build:pkgs
```

### Build individual packages

```powershell
bun run --filter @quester-studio/schema build
bun run --filter @quester-studio/nodes build
bun run --filter @quester-studio/engine build
bun run --filter @quester-studio/cli build
bun run --filter @quester-studio/api-contract build
bun run --filter @quester-studio/workspace-service build
```

Package outputs are written to each package's `dist/` directory.

The schema package also emits JSON schemas. After rebuilding, review:

```text
schemas/
```

You can run only the schema emission step:

```powershell
bun run --filter @quester-studio/schema emit-schemas
```

## CLI Scenarios

Build the CLI package:

```powershell
bun run build:pkgs
```

Run the source CLI directly:

```powershell
bun packages/cli/src/cli.ts --help
```

Run the built CLI entry point:

```powershell
bun packages/cli/dist/cli.js --help
```

Run as an installed package:

```powershell
bunx --bun quester --help
```

Common CLI workflows:

```powershell
bun packages/cli/src/cli.ts init ./my-workspace
bun packages/cli/src/cli.ts validate ./my-workspace
bun packages/cli/src/cli.ts list-flows ./my-workspace
bun packages/cli/src/cli.ts list-envs ./my-workspace
bun packages/cli/src/cli.ts import-collection ./collection.json --workspace ./my-workspace
bun packages/cli/src/cli.ts run ./my-workspace/flows/example.flow.json --workspace ./my-workspace --env local
bun packages/cli/src/cli.ts suite ./my-workspace/suites/example.suite.json --workspace ./my-workspace
```

Build and test only the CLI:

```powershell
bun run --filter @quester-studio/cli build
bun run --filter @quester-studio/cli typecheck
bun run --filter @quester-studio/cli test
```

## Full Release-like Build

This mirrors the main build path used for releases:

```powershell
bun install --frozen-lockfile
bun run build
bun run typecheck
bun run test
```

For packages only:

```powershell
bun run build:pkgs
```

For the web and desktop app bundles:

```powershell
bun run build:apps
```

For a complete Windows desktop release:

```powershell
$env:REQUIRE_NSIS="1"
bun run build:pkgs
bun run --filter @quester-studio/desktop build:app
Remove-Item Env:REQUIRE_NSIS
```

## CI Mirrors

### Pull request or branch CI

```powershell
bun install --frozen-lockfile
bun run lint
bun run build:pkgs
bun run typecheck
bun run build:apps
bun run test
bun packages/cli/src/cli.ts validate examples/sample-workspace
```

### Package publication

The release workflow builds the entire monorepo and then publishes package releases:

```powershell
bun install --frozen-lockfile
bun run build
bun run release:pkgs
```

Use GitHub Actions release inputs and repository secrets for the actual npm and GitHub release process.

## Stop Running Processes

| Process                            | How to stop                                      |
| ---------------------------------- | ------------------------------------------------ |
| Bun/Vite in an integrated terminal | Use the terminal trash/stop button               |
| Electrobun desktop app             | Close the application window                     |
| API or CLI process                 | Press `Ctrl+C` or stop the terminal              |
| Stuck development task             | Stop it from VS Code Tasks or close the terminal |

## Troubleshooting

### Package changes are not visible in apps

Rebuild all workspace packages:

```powershell
bun run build:pkgs
```

Then restart the app or development server.

### CLI or engine breakpoints are not hit

Build the packages before starting the CLI or desktop app:

```powershell
bun run build:pkgs
```

### Schema changes are missing

```powershell
bun run --filter @quester-studio/schema build
git diff --stat -- schemas
```

### Desktop build does not find NSIS

Install NSIS or set `MAKENSIS` to the executable:

```powershell
$env:MAKENSIS="C:\Program Files (x86)\NSIS\makensis.exe"
$env:REQUIRE_NSIS="1"
bun run --filter @quester-studio/desktop build:app
```

For a local portable-only Windows build, omit `REQUIRE_NSIS`.

### Web UI cannot reach the API

Start the API in a separate terminal, then confirm `VITE_QUESTER_API_URL` points to its address:

```powershell
$env:VITE_QUESTER_API_URL="http://127.0.0.1:8787"
bun run --filter @quester-studio/api dev
```

Then start `dev:web` in another terminal.
