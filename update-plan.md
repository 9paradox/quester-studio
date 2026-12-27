# Quester Studio Dependency Update Plan

Generated from `bun outdated -r` and `bun audit` on **2026-12-26** (Bun `1.3.14`, Windows PowerShell 5.1).

- **Runtime baseline:** Bun `1.3.14`
- **Runtime target:** Bun `1.5.0` (latest stable release)
- **Baseline audit:** `157 vulnerabilities (5 critical, 59 high, 78 moderate, 15 low)`
- **Rule of thumb:** Run each phase on its own commit so you can bisect or revert cleanly if anything breaks. Use `;` instead of `&&` in Windows PowerShell 5.1.

---

## Phase 0 — Safety Checkpoint & Baseline

Create a dedicated branch and verify your starting state before changing any dependency:

```powershell
git checkout -b chore/deps-upgrade
git status
bun audit > audit-before.txt
bun run typecheck
bun run test
```

> Remove `audit-before.txt` before merging (or keep it untracked).

---

## Phase 0A — Bun Runtime Upgrade (`1.3.14` → `1.5.0`)

Bun 1.5 is the latest stable runtime release. Electrobun `2.0.8` is the npm bootstrap for Hutch and does not declare a minimum Bun engine; it is therefore compatible only if the resolved Hutch devkit and the app's build, dev, test, and packaging paths pass with Bun 1.5.

### Known Bun 1.5 breaking changes

- `Bun.serve()` now defaults to production mode; use `--hot` or `--watch` for development mode.
- `bun build` now defaults to production mode; pass `--development` when a development bundle is intended.
- Async assertions in `bun test` now return promises, so `.resolves`, `.rejects`, and async `toThrow()` checks must be awaited.
- `vi.mock()` and `jest.mock()` are hoisted; mock module behavior changed.
- CSS targets newer browsers unless `--css-target` is supplied.
- Unsettled top-level `await` may now exit with code 13.
- `bun check` follows TypeScript 7.1 behavior and stricter diagnostics.
- JSX options from Bun configuration/flags now take precedence over `tsconfig.json`.

These changes are new runtime behavior, not Electrobun-specific compatibility declarations. The main project risk is test or build behavior, especially async test assertions and async server/build defaults.

### Upgrade commands

```powershell
bun upgrade
bun --version
bun --revision
```

Update the runtime pin everywhere:

- Set `"packageManager": "bun@1.5.0"` in root `package.json`.
- Set `bun-version: "1.5.0"` in `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, and `.github/workflows/release.yml`.
- Update any other local documentation or scripts that explicitly pin Bun `1.3.14`.

### Electrobun compatibility gate

Prepare the current Electrobun 2.0.8 devkit and run the shortest desktop verification set:

```powershell
bun install --frozen-lockfile
bunx electrobun prepare
bun run --filter @quester-studio/desktop typecheck
bun run --filter @quester-studio/desktop test
bun run --filter @quester-studio/desktop build
bun run --filter @quester-studio/desktop build:web
bun run --filter @quester-studio/desktop dev
```

Do not proceed unless the desktop test, typecheck, production build, web build, and Electrobun dev startup all complete under Bun 1.5. If Bun 1.5 and Electrobun 2.0.8 prove incompatible, stop on this commit and keep the runtime at `1.3.14` until Electrobun's paired Hutch/Electrobun devkit is upgraded or a compatibility fix is available.

For Windows packaging verification:

```powershell
bun run --filter @quester-studio/desktop build:app
```

For a macOS release host:

```powershell
bun run --filter @quester-studio/desktop build:app:mac
```

Then run the repository-wide checks:

```powershell
bun run check
bun run build
bun run test
bun audit
```

### Commit

```powershell
git add -A
git commit -m "chore(deps): upgrade bun runtime to 1.5.0"
```

Rollback on this phase:

> Prefer rollback by restoring the phase commit and the `packageManager`/CI pin to `1.3.14`, then reinstalling the Bun `1.3.14` binary with the versioned installer/direct download for this machine. Re-run `bun --version` and `bun install --frozen-lockfile`.

---

## Phase 1 — Non-Breaking Updates (`bun update`)

Clears the largest chunk of security advisories and gives you newer React, Tailwind, CodeMirror, Base UI, Zustand, and Turbo releases with no major breaking changes.

### What this updates

| Package                                                      | Current → Target      | Workspace         | Impact                                                                                                                                            |
| ------------------------------------------------------------ | --------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shadcn`                                                     | `4.13.0` → `4.24.1`   | `apps/desktop`    | Clears **22** transitive audit entries (`@modelcontextprotocol/sdk`, `brace-expansion`, `minimatch`, `qs`, `@hono/node-server`, `fast-uri`, etc.) |
| `happy-dom` / `@happy-dom/global-registrator`                | `20.11.1` → `20.14.6` | `apps/desktop`    | Fixes 2 high (RCE/SSRF) + 1 moderate advisory and updates `ws`                                                                                    |
| `react` / `react-dom`                                        | `19.2.7` → `19.3.1`   | `apps/desktop`    | Bug fixes, perf, new React 19.3 features                                                                                                          |
| `@types/react` / `@types/react-dom`                          | `19.2.x` → `19.3.x`   | `apps/desktop`    | Matches React 19.3                                                                                                                                |
| `@base-ui/react`                                             | `1.6.0` → `1.10.0`    | `apps/desktop`    | Component fixes & improvements                                                                                                                    |
| `zustand`                                                    | `5.0.14` → `5.1.1`    | `apps/desktop`    | Minor fixes & perf                                                                                                                                |
| `@codemirror/*`, `@lezer/highlight`, `@uiw/react-codemirror` | patch/minor           | `apps/desktop`    | Editor fixes                                                                                                                                      |
| `@tabler/icons-react`                                        | `3.44.0` → `3.62.0`   | `apps/desktop`    | New icons & fixes                                                                                                                                 |
| `tailwindcss` / `@tailwindcss/vite`                          | `4.3.3` → `4.3.5`     | `desktop`, `web`  | Fixes & perf                                                                                                                                      |
| `lightningcss`                                               | `1.32.0` → `1.33.0`   | `apps/desktop`    | CSS engine improvements                                                                                                                           |
| `sonner`, `tailwind-merge`, `tw-animate-css`                 | patch/minor           | `apps/desktop`    | Minor fixes                                                                                                                                       |
| `@fontsource-variable/geist`                                 | `5.3.0` → `5.3.1`     | `desktop`, `web`  | Patch fix                                                                                                                                         |
| `turbo`                                                      | `2.10.4` → `2.11.17`  | root              | Task runner perf                                                                                                                                  |
| `@changesets/cli`                                            | `2.31.0` → `2.31.1`   | root              | Patch fix                                                                                                                                         |
| `@types/bun`                                                 | `1.3.14` → `1.5.0`    | `apps/api`        | Newer Bun types                                                                                                                                   |
| `@types/node`                                                | `22.20.1` → `22.20.8` | all packages/apps | Node 22 patch types                                                                                                                               |
| `@testing-library/dom`, `jest-dom`, `react`, `user-event`    | patch/minor           | `apps/desktop`    | Test utility fixes                                                                                                                                |
| `concurrently`                                               | `9.2.4` → `9.2.5`     | `apps/desktop`    | Patch fix                                                                                                                                         |

### Commands

```powershell
bun update
bun run check
bun run build
bun run test
bun audit
```

### Commit

```powershell
git add -A
git commit -m "chore(deps): apply non-breaking bun update"
```

---

## Phase 2 — Security-Critical Major Updates (`vite` & `astro`)

Closes the two main **critical** CVEs in direct dependencies:

- **Vite (`<=6.4.3`)**: RCE on network-exposed dev server (`GHSA-p4f5-76q4-ffq7`) + 1 high + 4 moderate/low advisories.
- **Astro (`<6.1.10`)**: RCE via AVIF image optimization (`GHSA-26w7-cxv4-gfx2`) + 2 high + 10 moderate/low advisories.

### 2A. Upgrade `vite` (`6.4.3` → `8.4.6`) and `@vitejs/plugin-react` (`4.7.0` → `6.4.0`)

1. In root `package.json`, remove or update the `"overrides"` pin:

   ```json
   "overrides": {
     "vite": "8.4.6"
   }
   ```

   > Why this override existed: `apps/desktop/vite.config.ts` notes that Bun can install multiple hashed copies of `vite` between `astro` and `apps/desktop` peers. Keeping a single pinned version in `overrides` avoids duplicate `vite` types once both `astro` and `desktop` support Vite 8 (or remove `overrides` entirely if `bun audit` and `typecheck` are clean after upgrading Astro too).

2. Upgrade `vite` and `@vitejs/plugin-react` in `apps/desktop`:

   ```powershell
   bun add --cwd apps/desktop -d vite@latest @vitejs/plugin-react@latest
   ```

3. Verify `apps/desktop/vite.config.ts` and `apps/desktop/vite.config.web.ts`:
   - Check for any removed/renamed Vite 7/8 config options or Rollup/Rolldown changes (`build.rollupOptions.input` in `vite.config.web.ts`).
   - Run:

     ```powershell
     bun run --filter @quester-studio/desktop typecheck
     bun run --filter @quester-studio/desktop build
     bun run --filter @quester-studio/desktop build:web
     bun run --filter @quester-studio/desktop test
     ```

### 2B. Upgrade `astro` (`5.18.2` → `7.5.3`)

```powershell
bun add --cwd apps/web astro@latest
```

Review `apps/web/astro.config.mjs` and `apps/web/src/content.config.ts` for any Astro 6/7 breaking changes (e.g., Content Collections, Shiki `theme: "css-variables"`, `redirects`, `@tailwindcss/vite` peer compatibility).

Verify:

```powershell
bun run --filter @quester-studio/web build
```

> If `astro` 7 has an incompatibility with `vite` 8 via `overrides`, temporarily pin `vite` to the version Astro 7 and `@vitejs/plugin-react` both accept, or check `bun pm ls vite`.

### Commit

```powershell
git add -A
git commit -m "chore(deps): upgrade vite to 8, plugin-react to 6, and astro to 7"
```

---

## Phase 3 — Schema Major Update (`zod` `3.25.76` → `4.6.7`)

Closes **1 high** advisory: memory exhaustion validating oversized constrained collections (`GHSA-mrhx-c7xc-m3w5`). Also delivers faster schema parsing and smaller bundles.

### Commands

```powershell
bun add --cwd packages/schema zod@latest
```

### Required code updates

1. Inspect `packages/schema/src/emit-schemas.ts` (currently imports `zodToJsonSchema` from `zod-to-json-schema`).
   - Replace `zod-to-json-schema` with Zod 4's built-in `z.toJSONSchema(...)` (or confirm `zod-to-json-schema` compatibility if keeping it temporarily).
   - If you remove it:

     ```powershell
     bun remove --cwd packages/schema zod-to-json-schema
     ```

2. Update any deprecated Zod 3 APIs reported by `tsc` across `packages/schema` and downstream packages (`nodes`, `engine`, `cli`, `api-contract`, `workspace-service`, `apps/api`, `apps/desktop`).
3. Re-emit JSON schemas and check `git diff schemas/` to confirm emitted schema output is valid and intentional.

### Verify

```powershell
bun run --filter @quester-studio/schema build
bun run --filter @quester-studio/schema test
bun run build:pkgs
bun run typecheck
bun run test
```

### Commit

```powershell
git add -A
git commit -m "chore(deps): upgrade zod to v4 and migrate schema emission"
```

---

## Phase 4 — Tooling & Performance Major Updates

### 4A. `@biomejs/biome` (`1.9.4` → `2.6.12`)

```powershell
bun add -d @biomejs/biome@latest
bunx biome migrate --write
```

Review `biome.json` after migration:

- Schema URL should update from `1.9.4` to `2.6.12`.
- `organizeImports`, `files.ignore`, and `overrides` keys changed structure in Biome 2.

Verify:

```powershell
bun run lint
```

### 4B. `typescript` (`5.9.3` → `7.1.2`)

Update `typescript` at the root and every workspace package/app that declares it:

```powershell
bun add -d typescript@latest
bun add --cwd apps/api -d typescript@latest
bun add --cwd apps/desktop -d typescript@latest
bun add --cwd packages/api-contract -d typescript@latest
bun add --cwd packages/cli -d typescript@latest
bun add --cwd packages/engine -d typescript@latest
bun add --cwd packages/nodes -d typescript@latest
bun add --cwd packages/schema -d typescript@latest
bun add --cwd packages/workspace-service -d typescript@latest
```

Verify:

```powershell
bun run typecheck
bun run build:pkgs
bun run build:apps
```

Fix any new strictness errors or deprecated `tsconfig` options in `packages/tsconfig/base.json` and `apps/desktop/tsconfig.json`.

### 4C. `lefthook` (`1.13.6` → `2.3.3`)

```powershell
bun add -d lefthook@latest
bunx lefthook install
```

Check `lefthook.yml` and test a commit hook (`bunx lefthook run pre-commit` if configured).

### 4D. `@changesets/cli` (`2.31.x` → `3.2.0`)

Helps clear transitive dev advisories (`js-yaml`, `semver`, `cross-spawn`).

```powershell
bun add -d @changesets/cli@latest
bunx changeset status
```

### 4E. `@types/node` (`22.20.x` → `26.6.12`) — Optional

> Only upgrade `@types/node` to `26` if you want latest Node type definitions. If you intentionally target **Node 22 LTS**, stay on `22.x` from Phase 1.

```powershell
bun add --cwd apps/api -d @types/node@latest
bun add --cwd apps/desktop -d @types/node@latest
bun add --cwd packages/api-contract -d @types/node@latest
bun add --cwd packages/cli -d @types/node@latest
bun add --cwd packages/engine -d @types/node@latest
bun add --cwd packages/nodes -d @types/node@latest
bun add --cwd packages/schema -d @types/node@latest
bun add --cwd packages/workspace-service -d @types/node@latest
```

### Commit

```powershell
git add -A
git commit -m "chore(deps): upgrade biome 2, typescript 7, lefthook 2, changesets 3"
```

---

## Phase 5 — App & Library Major Updates (One at a Time)

Apply and test each of these individually so breaking changes stay isolated.

### 5A. `electrobun` (`1.18.1` → `2.0.8`)

```powershell
bun add --cwd apps/desktop electrobun@latest
```

Important checks:

- Review `apps/desktop/electrobun.config.ts` against Electrobun v2 config schema (`useAsar`, `build.bun`, `build.copy`, `release`).
- Check `apps/desktop/scripts/patch-electrobun-win.mjs`:
  - It patches `escapedEntrypointPath` on Windows (`dist/main.js`, `dist-win-x64/main.js`).
  - If Electrobun v2 fixed this or changed the launcher code, remove or update the patch script so it doesn't warn/fail.
- Test desktop dev & packaging:

  ```powershell
  bun run --filter @quester-studio/desktop typecheck
  bun run --filter @quester-studio/desktop build
  bun run --filter @quester-studio/desktop dev
  ```

  (On Windows release check: `bun run --filter @quester-studio/desktop build:app`.)

### 5B. `eta` (`3.5.0` → `4.6.1`)

```powershell
bun add --cwd packages/nodes eta@latest
bun run --filter @quester-studio/nodes typecheck
bun run --filter @quester-studio/nodes build
bun run --filter @quester-studio/nodes test
```

### 5C. `commander` (`13.1.0` → `15.1.0`)

```powershell
bun add --cwd packages/cli commander@latest
bun run --filter @quester-studio/cli typecheck
bun run --filter @quester-studio/cli build
bun run --filter @quester-studio/cli test
```

### 5D. `happy-dom` & `@happy-dom/global-registrator` (`20.14.6` → `21.0.4`)

```powershell
bun add --cwd apps/desktop -d happy-dom@latest @happy-dom/global-registrator@latest
bun run --filter @quester-studio/desktop test
```

### 5E. `@testing-library/jest-dom` (`7.0.x` → `8.0.0`)

```powershell
bun add --cwd apps/desktop -d @testing-library/jest-dom@latest
bun run --filter @quester-studio/desktop test
```

### 5F. `concurrently` (`9.2.x` → `10.1.0`)

```powershell
bun add --cwd apps/desktop -d concurrently@latest
```

### 5G. `@fontsource-variable/geist` (`5.3.x` → `6.0.0`)

```powershell
bun add --cwd apps/desktop @fontsource-variable/geist@latest
bun add --cwd apps/web @fontsource-variable/geist@latest
bun run --filter @quester-studio/desktop build
bun run --filter @quester-studio/web build
```

Verify font CSS imports and rendered typography in both `desktop` and `web`.

### 5H. `@types/three` (`0.165.0` → `0.188.0`) — Optional

Only upgrade if you actually use Three.js types compatible with `0.188.x`:

```powershell
bun add --cwd apps/desktop -d @types/three@latest
```

### Commit each successful sub-step

```powershell
git add -A
git commit -m "chore(deps): upgrade <package-name> to v<major>"
```

### Security follow-up — targeted `shadcn` transitive fixes (2026-12-26)

The installed paths were:

- `proxy-addr@2.0.7` ← `express@5.2.1` ← `@modelcontextprotocol/sdk@1.29.0` ← `shadcn@4.13.0` ← `apps/desktop`.
- `cross-spawn@7.0.6` ← `@modelcontextprotocol/sdk@1.29.0` and `execa@9.6.1` ← `shadcn@4.13.0`; also `execa@5.1.1` ← `@dotenvx/dotenvx@1.75.1` within that tree.

Added root Bun overrides for `proxy-addr@2.0.8` and `cross-spawn@7.1.1`, both compatible with their consumers' declared ranges. `cross-spawn@7.1.0` cleared the named critical advisory but still triggered a separate high advisory, so the final pin is `7.1.1`. No direct dependency versions or React Flow packages were upgraded.

Verification:

```powershell
bun install --frozen-lockfile
bun audit
bun run --filter @quester-studio/desktop test
bun run --filter @quester-studio/desktop typecheck
bun run --filter @quester-studio/desktop build
```

- Frozen install: **PASS**.
- Fresh audit: **107 findings (0 critical, 37 high, 60 moderate, 10 low)**, down from 111 findings with 2 critical. The two named critical advisories are absent. `bun audit` exits 1 because other advisories remain.
- Desktop tests: **PASS**, 310/310 across 45 files.
- Desktop typecheck: **PASS**.
- Desktop production build: **PASS** (existing Vite configuration, chunk-size, and dynamic-import warnings remain).

---

## Phase 6 — COMPLETED — React Flow v11 → v13 Migration

> **Status:** Completed on 2026-12-27. Migrated to the then-current stable `@xyflow/react` `13.1.0`; no flow schema or persisted document format change was needed.

Removed `reactflow` `^11.11.4` and `@reactflow/node-resizer` `2.2.14`, and added `@xyflow/react` `^13.1.0`. Node resizers now come from the consolidated package.

Migration details:

- Updated imports to `@xyflow/react`, using its `style.css` with an explicit Tailwind CSS layer order.
- Changed controlled node/edge change handlers to use v13 `NodeChangeset` / `EdgeChangeset` and `changes.applyTo(...)`.
- Updated node component props to v13's `NodeProps<Node<Data>>` form and renamed `edgesUpdatable` to `edgesReconnectable`.
- Preserved measured dimensions in `Node.measured` when merging live nodes; unsized nodes do not persist measured dimensions into flow JSON.
- Removed the old direct `useStoreApi().updateNodeDimensions(...)` workaround because v13's public store API no longer exposes that internal mutator. Node sizing now uses React Flow's native measurement; interactive resizing was verified in the mock web UI.
- Set an explicit root `.light` class alongside `.dark` so React Flow v13's `light-dark()` canvas colors follow the selected app theme instead of the operating system color scheme.
- Dropped preservation of the internal `positionAbsolute` field; v13 computes absolute positions from node positions and parent relationships.
- Removed `proOptions.hideAttribution`; the canvas now displays React Flow attribution unless a Pro license is configured.

Verification:

```powershell
bun run --filter @quester-studio/desktop lint
bun run --filter @quester-studio/desktop typecheck
bun run --filter @quester-studio/desktop test
bun run --filter @quester-studio/desktop build
bun run --filter @quester-studio/desktop build:web
bun run --filter @quester-studio/desktop dev:web:mock -- --host 127.0.0.1 --port 4178 --strictPort
```

- Desktop lint and typecheck: **PASS**.
- Desktop tests: **PASS**, 310/310 across 45 files.
- Theme regression tests: **PASS**, 4/4; explicit light, dark, and system preferences apply the matching root class.
- Desktop and web builds: **PASS**. Vite reports chunk-size and dynamic-import warnings plus a module-directive warning from the new `react-compiler-runtime` dependency.
- Mock web UI: **PASS** - HTTP 200; opened the mock flow, added and selected a JSON node, and resized it interactively. Confirmed the canvas color scheme follows light and dark preferences, and the Forms screen retained dark theme tokens. The UI showed the expected unsaved state and React Flow attribution.
- Native Electrobun packaging (`build:app`) was not run.

---

## Final Verification Checklist

Verification run on **2026-12-27**:

```powershell
bun audit
bun run format
bun run check
bun run --filter @quester-studio/schema build
bun run --filter @quester-studio/nodes build
bun run --filter @quester-studio/engine build
bun run --filter @quester-studio/cli build
bun run --filter @quester-studio/api-contract build
bun run --filter @quester-studio/workspace-service build
bun run --filter @quester-studio/web build
bun run --filter @quester-studio/desktop build
bun run --filter @quester-studio/desktop build:web
bun run --filter @quester-studio/desktop test:smoke
```

Confirm:

- [x] `bun audit` shows **0 critical** findings: **PASS** - 107 remaining advisories (37 high, 60 moderate, 10 low); the two targeted critical advisories remain resolved. Audit exits 1 because other advisories remain.
- [x] All applicable package and app `lint`, `typecheck`, `build`, and `test` scripts pass: **PASS** - `bun run check` passed; all six library builds and web/desktop production builds passed. The web app has no separate typecheck/test scripts.
- [x] `apps/web` builds and renders routes/docs/fonts: **PASS** - 44 static pages built.
- [x] `apps/desktop` production builds and smoke tests pass: **PASS** - standard and web builds passed; 6/6 smoke tests passed. Vite emits existing config-loader, chunk-size, and dynamic-import warnings.
- [ ] Desktop interactive development/package checks: **PARTIAL** - React Flow v13 mock-web interaction was verified in Phase 6. Native Electrobun `dev` and `build:app` were not run because ignored packaging outputs already exist. No `patch-electrobun-win.mjs` is present in `apps/desktop/scripts/`.
- [x] `schemas/` emitted JSON schemas are up to date after the Zod 4 upgrade: **PASS** - schema build re-emitted all schemas with no tracked schema changes.
- [x] Temporary `audit-before.txt` is absent: **PASS** - no baseline file exists in the worktree.

---

## Quick Rollback

If a phase breaks unexpectedly and you want to reset to the previous commit:

```powershell
git checkout -- .
git clean -fd
bun install --frozen-lockfile
```
