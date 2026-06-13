# Titles & Annotations — Design

**Date:** 2026-06-13
**Branch:** `feat/titles-annotations`
**Status:** Approved (pending spec review)

## Problem

The dashboard has no human-authored metadata. Chart titles are auto-generated and
not editable, the dashboard itself has a hardcoded `"Dashboard"` heading, and there
is nowhere to record context or commentary. This sub-project adds four related
capabilities: editable chart titles, an editable dashboard title, a dashboard-level
description, and note widgets placed in the grid.

It builds on the config-based widget model already in place: widgets store a
`WidgetConfig` and render through a chart registry; the dashboard state lives in a
`useReducer` context and persists to `sessionStorage`.

## Decisions

- **Note widgets are a parallel kind**, not chart-registry entries. `WidgetConfig` gains
  a `{ type: 'note'; text: string }` variant. `WidgetCard` branches: charts render via
  the registry and get the config-edit modal; notes render an inline-editable text body
  and have no config modal. The chart registry stays chart-only.
- **`Widget.name` becomes an optional override.** Display title is
  `widget.name ?? defaultName(widget.config)`. Auto-name follows the config until the
  user renames; a rename sticks.
- **Inline editing everywhere** (titles, dashboard title, note body, description) — one
  consistent click-to-edit pattern. Commit on Enter/blur, cancel on Esc.
- **Notes are plain text** with preserved line breaks. No markdown dependency.
- **One spec, two implementation phases:** titles first, then annotations. Each phase
  is independently green.

## Data Model

```ts
interface Widget {
  id: string;
  config: WidgetConfig;
  name?: string; // optional override; absent ⇒ use defaultName(config)
}

type WidgetConfig =
  | /* the 10 chart variants, unchanged */
  | { type: 'note'; text: string };
```

`CHART_TYPES` stays the 10 chart types (it drives the chart registry and the chart
sidebar menu). `note` is excluded from `CHART_TYPES` and handled as a separate kind.

`DashboardState` gains two fields:

```ts
interface DashboardState {
  data: Record<string, unknown>[] | null;
  widgets: Widget[];
  layouts: LayoutItem[];
  analysis: DatasetAnalysis | null;
  title: string;        // default ''
  description: string;  // default ''
}
```

## Display Title Helper

A small helper resolves a widget's shown title:

```ts
// src/widgets/widgetTitle.ts
function defaultName(config: WidgetConfig): string; // 'Note' for notes, else makeWidgetName(config)
function widgetTitle(widget: Widget): string;       // widget.name ?? defaultName(widget.config)
```

`makeWidgetName` stays chart-only in the registry; the note case is handled in
`defaultName` so the registry is not coupled to the note kind beyond the shared
`WidgetConfig` union.

## Note Widget

`NoteWidget` renders `config.text` as plain text (`white-space: pre-wrap`). Click the
body to edit in a `<textarea>`; commit on blur/Enter via `updateWidget(id, { type:'note', text })`,
cancel on Esc. An empty note shows a muted placeholder ("Empty note — click to edit").
Created from a sidebar **"Add note"** button → `addWidget({ type: 'note', text: '' })`
(no config modal); it takes the next grid slot like any widget.

## Inline Editing

A reusable `InlineEdit` component (`src/components/common/InlineEdit.tsx`) renders text
that becomes an input on click and commits on Enter/blur (Esc cancels). Used for:

- **Widget title** — the `WidgetCard` header → `renameWidget(id, name)`.
- **Dashboard title** — the dashboard `<h3>` → `setDashboardTitle`.
- **Dashboard description** — a line under the title (multiline) → `setDashboardDescription`.

Note body editing lives in `NoteWidget` (multiline). Inputs rendered inside the
`.drag-handle` call `stopPropagation` so editing does not start a grid drag.

Renaming to an empty string clears the override (reverts to the auto/default name)
rather than showing a blank title.

## Context / Reducer Changes

- **Actions:** add `SET_DASHBOARD_TITLE { title }`, `SET_DASHBOARD_DESCRIPTION { description }`,
  `RENAME_WIDGET { id, name }`. Change `UPDATE_WIDGET` payload to `{ id, config }`
  (it no longer carries or recomputes `name`). `RESTORE_DASHBOARD` payload gains
  `title` + `description`; `CLEAR_ALL` resets them to `''`.
- **Context value:** add `setDashboardTitle(title)`, `setDashboardDescription(description)`,
  `renameWidget(id, name)`. `addWidget(config)` no longer sets `name`. `updateWidget(id, config)`
  dispatches `UPDATE_WIDGET { id, config }` (config replaced; name override preserved).
- **`RENAME_WIDGET`:** an empty/whitespace name deletes the `name` override on the widget.

## Persistence

`StoredDashboard` becomes `{ title, description, widgets, layouts }`. `saveDashboard`
accepts title + description; `useAutoSave` includes them in its dependency list and the
saved payload (so editing the title/description persists). `loadDashboard` returns them
(defaulting to `''`), and the provider's restore effect seeds them.

`isValidWidget` accepts `config.type === 'note'` — known types become
`[...CHART_TYPES, 'note']`. A note whose `text` is missing or non-string loads as `''`.
Widgets with an unknown `config.type` are still dropped. Raw-dataset persistence is
unchanged.

## Files

- **New:**
  - `src/components/dashboard/NoteWidget.tsx` — inline-editable note body.
  - `src/widgets/widgetTitle.ts` — `defaultName` / `widgetTitle` helpers.
  - `src/components/common/InlineEdit.tsx` — reusable click-to-edit text/textarea.
- **Changed:**
  - `src/types/index.ts` — `Widget.name?`, `note` variant, new actions, `title`/`description` on state.
  - `src/context/DashboardContext.tsx` — reducer cases + `setDashboardTitle`/`setDashboardDescription`/`renameWidget`; `addWidget`/`updateWidget` adjustments.
  - `src/components/dashboard/WidgetCard.tsx` — chart-vs-note branch; inline title rename; note text wiring; hide config-edit pencil for notes.
  - `src/components/dashboard/DashboardGrid.tsx` — thread the rename / note-update / edit handlers.
  - `src/components/dashboard/DashboardPage.tsx` — editable dashboard title + description; "Add note" wiring.
  - `src/components/layout/Sidebar.tsx` — "Add note" button (separate from the chart list) via a new `onAddNote` prop.
  - `src/utils/sessionStorageHelper.ts` — store/validate title + description + note widgets.
  - `src/hooks/useDashboardPersistence.ts` — `useAutoSave` persists title + description.

## Error Handling & Edge Cases

- Empty note → muted placeholder; empty rename → clears override (default name shown).
- Persisted note with missing/invalid `text` → `''`; unknown widget types still dropped.
- Editing controls inside the drag handle stop propagation so drags don't fire.

## Testing (behavior-first)

- **Reducer:** `SET_DASHBOARD_TITLE` / `SET_DASHBOARD_DESCRIPTION`; `RENAME_WIDGET` sets and
  (on empty) clears the override; `UPDATE_WIDGET` preserves a custom name; `RESTORE_DASHBOARD`
  and `CLEAR_ALL` cover title + description.
- **`widgetTitle`:** override wins; falls back to `makeWidgetName` for charts and `'Note'`
  for notes; empty override falls back to the default.
- **Persistence:** title / description / note round-trip; note missing `text` loads as `''`.
- **Integration:**
  - Add a note → type text → it renders and survives a remount.
  - Rename a chart → the custom title survives a config edit.
  - Edit a chart's column with no custom name → the title still auto-updates (the existing
    Task-6 edit test stays green).
  - Set the dashboard title + description → both persist across a remount.

## Out of Scope (later sub-projects)

- Export (sub-project D) will capture the title, description, and notes.
- Markdown rendering for notes/description.
- More input formats (B) and more chart types (C).
</content>
