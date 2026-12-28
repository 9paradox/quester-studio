# Desktop renderer instructions

## UI review

- Prefer shadcn `@/components/ui/*` so focus rings come for free. Bespoke controls (tabs, rails, canvas chrome, raw `<button>`) must include `focusRing` from `@/lib/focusRing.js`.
- Hover-only chrome (`opacity-0 group-hover:opacity-100`) also needs `focus-visible:opacity-100` or `focus-within:opacity-100`.
- Toggle/rail buttons need `aria-pressed` or `aria-current` as appropriate. Put live status in `aria-live` regions. Dialogs need a title and description, visible or `sr-only`.
- Every visible field label uses `htmlFor` pointing at its control `id`. IDs are kebab-case, use a surface prefix, and identify rows rather than array indexes.
- Use `text-xs`, `text-2xs`, and `text-3xs`; do not add `text-[9px]`, `text-[10px]`, or `text-[11px]`.
- Use semantic color tokens (`background`, `foreground`, `muted-foreground`, `border`, `warning`, `destructive`); do not add `gray-*` or `blue-*` classes to app chrome.
- Reuse `EmptyState`, `FieldHint`, `CodeChip`, `SectionHeading`, and `SettingsPageLayout`. Use the small primary/warning dot pattern for unsaved state. Use shadcn `Button` / `Alert` for actions rather than raw styled elements.
- Subscribe to one primitive per `useQuesterStore` call. Do not subscribe to `selectActiveFlowRun` as an object. Use `useShallow` only for genuine collections. Do not add `React.memo` on canvas nodes; that belongs to performance plan 17.

## shadcn/ui

- Use shadcn components, layouts, and theme tokens. Do not build custom UI primitives unless required for domain-specific UI such as React Flow nodes or canvas.
- Import from `@/components/ui/*` (Button, Select, Textarea, Alert, Card, ScrollArea, etc.). Use semantic tokens such as `bg-background`, `text-foreground`, `bg-sidebar`, `text-muted-foreground`, and `border-border`.
- Add components with `npx shadcn@latest add <name> -y` in `apps/desktop`. Use `@tabler/icons-react` and `cn()` from `@/lib/utils`.
- Avoid raw `<button>`, `<select>`, or `<textarea>` with hand-rolled Tailwind when shadcn exists; hardcoded palette classes for app chrome; copying shadcn source from the web; and mixing icon libraries.
- Follow `.agents/skills/shadcn-ui/SKILL.md` for preset, paths, and CLI commands.

## Existing smoke-test strings

Keep these unless the change is specifically about that UI copy:

- `aria-label="Flows"` / `aria-label="Preferences"` on the activity bar
- Canvas `Environment` and Run button name `Run`
- `{n} nodes · {e} edges` (middle dot, un-pluralised `edges`)
- Welcome `<h1>` `Quester Studio`
- Preferences category names `Appearance` / `Network`; label `Theme`
