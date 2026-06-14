# Export — Design

**Date:** 2026-06-14
**Branch:** `feat/export`
**Status:** Approved (pending spec review)

## Problem

The dashboard cannot be saved, shared, or reopened — everything lives in
`sessionStorage` and is lost when the tab closes. This sub-project adds two export
capabilities behind one toolbar: a **JSON round-trip** (export a self-contained
dashboard file and import it back) and an **image/PDF snapshot** (a visual export for
sharing).

It builds on the current state model: `DashboardState` holds `data`, `widgets`,
`layouts`, `title`, `description`; the `RESTORE_DASHBOARD` action already restores a full
dashboard; `isValidWidget` already validates persisted widgets.

## Decisions

- **Two phases, one spec.** Phase 1 = JSON export/import (no new dependency). Phase 2 =
  image/PDF (`html-to-image` + `jspdf`). Each ships independently green.
- **Image approach A:** `html-to-image` for PNG, `jspdf` (embedding that PNG) for PDF.
  Whole-dashboard snapshot; per-widget export is out of scope.
- **Import replaces** the current dashboard (consistent with uploading new data) — no
  confirm dialog.

## JSON File Format

A versioned envelope; the payload minus `version` is exactly the `RESTORE_DASHBOARD`
shape, so import reuses the existing reducer path.

```ts
interface DashboardFile {
  version: 1;
  title: string;
  description: string;
  widgets: Widget[];
  layouts: LayoutItem[];
  data: Record<string, unknown>[];
}
```

`version` lets a future format reject incompatible files cleanly.

## Pure File Module — `src/utils/dashboardFile.ts`

- `serializeDashboard(state: DashboardState): string` — builds the `DashboardFile`
  envelope (`version: 1` + the five state fields) and `JSON.stringify`s it.
- `parseDashboardFile(text: string): { ok: true; payload: RestorePayload } | { ok: false; error: string }`
  — parses JSON; verifies `version === 1`; verifies `data`/`widgets`/`layouts` are arrays
  and `title`/`description` are strings (coerced to `''` when absent); runs widgets through
  `normalizeWidgets`. Never throws — returns a typed result. `RestorePayload` is
  `{ data; widgets; layouts; title; description }`.

**DRY refactor:** extract `normalizeWidgets(raw: unknown[]): Widget[]` (filter via
`isValidWidget`, coerce note `text` to `''`) out of `sessionStorageHelper.loadDashboard`,
export it, and reuse it in both `loadDashboard` and `parseDashboardFile`.

## Download Helper — `src/utils/download.ts`

`downloadText(filename, text, mime)` and `downloadDataUrl(filename, dataUrl)` — build a
Blob / use the data URL, create an `<a download>`, click it, and revoke the object URL.
No dependency.

## Context — `importDashboard`

Add `importDashboard(payload: RestorePayload)` to the context value, mirroring
`loadData` + restore:

```ts
const importDashboard = useCallback((payload: RestorePayload) => {
  persistData(payload.data);
  dispatch({ type: 'RESTORE_DASHBOARD', payload });
}, [persistData]);
```

`useAutoSave` then persists title/description/widgets/layouts. JSON export reads `state`
directly, so it needs no new context method.

## Image/PDF Module — `src/utils/exportImage.ts` (Phase 2)

- `exportPng(node: HTMLElement, filename: string): Promise<void>` — `toPng(node)` →
  `downloadDataUrl`.
- `exportPdf(node: HTMLElement, filename: string): Promise<void>` — `toPng(node)` →
  `new jsPDF` sized to the node (orientation chosen by aspect ratio) → `addImage` → `save`.
- Dependencies: `html-to-image` + `jspdf`, pinned to exact current-stable versions
  (looked up at install time), `npm audit` run before install. The module is a thin
  wrapper so the parts that can't run under jsdom stay isolated; tests mock both libraries.

## UI — `src/components/dashboard/DashboardToolbar.tsx`

A toolbar on the dashboard tab replacing the lone "Clear Dashboard" button:
**Export JSON · Import JSON · Export PNG · Export PDF · Clear Dashboard**. Import is a
button driving a hidden `<input type="file" accept="application/json">`; an inline error
line shows parse/validation failures. Props from `DashboardPage`: `onExportJson`,
`onImportFile(file)`, `onExportPng`, `onExportPdf`, `onClear`, `importError`.

**Capture target:** `DashboardPage` wraps the title + description + `DashboardGrid` in a
`<div ref={exportRef}>`; the toolbar sits outside it, so the buttons are never in the
snapshot. PNG/PDF capture `exportRef.current`, so the image includes the dashboard title,
description, and all chart/note widgets.

## Data Flow

- **Export JSON:** `serializeDashboard(state)` → `downloadText(`${slug(title) || 'dashboard'}.json`, json, 'application/json')`.
- **Import JSON:** pick file → `FileReader` → `parseDashboardFile(text)` → ok:
  `importDashboard(payload)`; err: set `importError`.
- **PNG/PDF:** `exportPng`/`exportPdf(exportRef.current, filename)`.

## Error Handling & Edge Cases

- Import: invalid JSON, wrong `version`, or non-array `data`/`widgets`/`layouts` → inline
  error, state untouched. Unknown widget types and notes-missing-text are handled by
  `normalizeWidgets`.
- Import replaces the current dashboard (no confirm — matches upload-overwrites behavior).
- Empty dashboard exports and imports fine.
- Image export rejection (web fonts / canvas) → caught and surfaced as an inline error.
  Known caveat: image fidelity for web fonts and SVG depends on the browser — documented,
  not blocking.

## Files

- **New:** `src/utils/dashboardFile.ts`, `src/utils/download.ts`,
  `src/utils/exportImage.ts` (Phase 2), `src/components/dashboard/DashboardToolbar.tsx`.
- **Changed:** `src/utils/sessionStorageHelper.ts` (extract + export `normalizeWidgets`;
  `loadDashboard` uses it), `src/context/DashboardContext.tsx` (+`importDashboard`),
  `src/components/dashboard/DashboardPage.tsx` (toolbar + `exportRef` wrapper + wiring),
  `package.json` (Phase 2 deps).

## Testing (behavior-first)

- **`dashboardFile`:** `serializeDashboard` envelope shape (version + all fields);
  `parseDashboardFile` — valid → payload; bad JSON → error; missing/invalid `data` → error;
  wrong `version` → error; invalid widgets filtered; note missing `text` → `''`.
- **`normalizeWidgets`:** drops unknown types, coerces note text; `loadDashboard` still works.
- **Context:** `importDashboard` round-trip — parse a serialized dashboard, import, assert
  `state` (title / widgets / data) restored.
- **Image (mocked):** `vi.mock('html-to-image')` + `vi.mock('jspdf')`; assert `exportPng`/
  `exportPdf` call the library with the node and trigger a download.
- **Integration:** Export JSON button triggers a download (spy on `URL.createObjectURL` /
  anchor click); Import a `File` → dashboard restored (title + a widget render); PNG/PDF
  buttons present and invoke the (mocked) exporters.

## Out of Scope

- Per-widget image export.
- Cloud sharing / shareable links.
- CSV/Excel data export (that is sub-project B territory — input formats).
</content>
