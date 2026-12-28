# Repository instructions

## Git workflow

- When the user says “git it” (or equivalent), carry out the full ship workflow: branch from up-to-date `main`, commit, push, open a PR, wait for CI as needed, squash merge, clean the merged branch, then sync `main`.
- Use `.agents/skills/dev-workflow/SKILL.md` and `.agents/skills/git-tidy/SKILL.md` for the detailed workflow.
- Branches: `main` is protected and squash-merge only. Use `feat/<topic>`, `fix/<topic>`, `chore/<topic>`, or `hotfix/<version>`. Never force-push `main`.
- Use Conventional Commits. Do not commit unless the user explicitly asks. Never commit secrets, `.env`, or hand-edited `schemas/`.
- User-facing changes need a `.changeset/*.md` file. New features should align with `ROADMAP.md` and reference an issue when available.
- Before pushing, opening or updating a PR, or merging, run `bun run check` and smoke-test the changed surface locally. Run `bun run build` first when needed. Do not proceed if checks or the smoke test fail.
- When the user says “git it”, use PowerShell commands compatible with this environment; do not use `&&`.

## Maintainer defaults

- Prefer GitHub Actions, Issues, Projects, Pages, and Releases; Biome, Bun, Lefthook, Changesets, and Turborepo local cache; Dependabot and `bun audit`; public npm packages; unsigned desktop builds; and GitHub Pages.
- Do not add code-signing pipelines, third-party coverage SaaS, paid monitoring, private npm packages, paid CI runners, remote Turbo cache, or repository API keys / paid MCP integrations.
- Public docs and PR text should state technical policy without budget, cost, or pricing rationale.
- Default CI to one `ubuntu-latest` job. Release workflows use manual `workflow_dispatch`.

## Quester Studio monorepo

- Use Bun 1.5.0. This is a local-first visual API flow platform.
- Package boundaries: `@quester-studio/schema` owns Zod validation; `@quester-studio/nodes` owns node `execute()` plugins; `@quester-studio/engine` owns workspace loading and flow execution; `@quester-studio/cli` owns `quester validate` and `quester run`. Do not put execution logic in schema or UI in engine.
- Use ESM with `.js` import suffixes in TypeScript. Use Biome for lint/format. Tests use `bun:test` in `src/**/*.test.ts`; add tests with each feature. Keep diffs small and follow existing patterns.
- Flow files are `*.flow.json`, version `v1`, in git-friendly workspaces with `quester.json`. Templates support `{{env.*}}`, `{{input.*}}`, `{{nodes.id}}`, and `{{vars.*}}`.
- Rebuild `@quester-studio/schema` after schema changes; this regenerates `schemas/`.
- Follow `CONTRIBUTING.md`, `ROADMAP.md`, and `SECURITY.md`. Use the relevant project skills in `.agents/skills/` for detailed workflows.

