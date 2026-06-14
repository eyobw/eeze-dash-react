# Global Date-Range Filtering (sub-project D) — Design

**Date:** 2026-06-14
**Branch:** `feat/datetime-range-filter`
**Status:** Approved (pending spec review)

## Context

Final sub-project (A → B → C → D) of the datetime feature. A added date detection/parsing; B/C made Line/Area time-aware and bucketed. **D** adds a **global** date-range filter: one toolbar control (a date column + From/To) narrows the whole dataset before it reaches every chart **and** the Data Table. It persists to the session and exports/imports with the dashboard.

## Problem

There's no way to focus a dashboard on a time window. Filtering must happen once, at the data boundary, so charts (including bucketed ones from C) and the table all reflect the same window — and survive reload/export.

## Data model

```ts
export interface DateFilter {
  column: string;   // a detected date column
  start: string;    // 'YYYY-MM-DD' from <input type="date">, '' = unbounded
  end: string;      // 'YYYY-MM-DD', '' = unbounded
}
```

`DashboardState` gains `dateFilter: DateFilter | null` (`null` = no filter).

## Filter util — `src/utils/dataAnalysis.ts`

```ts
export function applyDateRangeFilter(
  data: Record<string, unknown>[],
  filter: DateFilter | null
): Record<string, unknown>[];
```

- No-op (returns `data`) when `filter` is null, `filter.column` is empty, or both `start` and `end` are empty.
- Otherwise compute the bounds with **explicit null checks** (not `??`, since `null + N` coerces to a number and would defeat it):

```ts
const startTs = filter.start ? parseDateColumn([filter.start])[0] : null;
const endTs = filter.end ? parseDateColumn([filter.end])[0] : null;
const lo = startTs !== null ? startTs : -Infinity;
const hi = endTs !== null ? endTs + 86_400_000 : Infinity; // +1 day -> end day inclusive
```

  Then parse `filter.column` with `parseDateColumn` and keep a row when its timestamp `ts` is non-null and `ts >= lo && ts < hi`. The `+1 day` on `hi` makes **the whole end day inclusive** (so `To: 2026-06-30` keeps datetime rows on that day). Rows whose date doesn't parse are dropped while the filter is active; an unparseable bound is treated as unbounded.

Pure and order-preserving (it filters, never reorders).

## Apply once, everywhere

- **`useWidgetData`**: `deriveChartData(applyDateRangeFilter(state.data ?? [], state.dateFilter), config)`, with `state.dateFilter` added to the memo deps. This composes with C's bucketing (filter first, then aggregate).
- **`DashboardPage` → `DataTable`**: pass `applyDateRangeFilter(state.data, state.dateFilter)` (memoized) instead of `state.data`.

The `analysis` (column lists) stays computed from the **full** dataset, so the config modal's options are unaffected by the filter — only rendered rows change.

## Reducer / context (`DashboardContext.tsx`, `types/index.ts`)

- `DashboardAction` gains `| { type: 'SET_DATE_FILTER'; payload: DateFilter | null }`.
- Reducer: `SET_DATE_FILTER` sets `state.dateFilter`; `LOAD_DATA` resets it to `null` (a new dataset's columns may differ); `RESTORE_DASHBOARD` sets it from `action.payload.dateFilter ?? null`; `CLEAR_ALL` → `initialState` (null).
- `initialState.dateFilter = null`.
- Context exposes `setDateFilter(filter: DateFilter | null)`.
- `DashboardRestorePayload` gains `dateFilter: DateFilter | null` (producers default to `null`).

## Persistence (`sessionStorageHelper.ts`, `useDashboardPersistence.ts`)

- `StoredDashboard` gains `dateFilter?: DateFilter | null`.
- `saveDashboard(title, description, widgets, layouts, dateFilter)` stores it; `loadDashboard()` returns it (defaulting to `null` if absent/invalid).
- `useAutoSave(title, description, widgets, layouts, dateFilter, hasData)` adds `dateFilter` to its args and effect deps.
- `restoreSession()` returns `dateFilter`; the provider's `RESTORE_DASHBOARD` on mount includes it.

## Export / import (`dashboardFile.ts`)

- `DashboardFile` and the parse payload gain an **optional** `dateFilter` (file `version` stays `1` — the field is additive; old files parse with `dateFilter: null`).
- `serializeDashboard` writes `state.dateFilter`.
- `parseDashboardFile` accepts `p.dateFilter` only when it's an object with string `column`/`start`/`end` (a small `isDateFilter` guard); otherwise `null`.

## Toolbar UI (`DashboardToolbar.tsx`)

New props: `dateColumns: string[]`, `dateFilter: DateFilter | null`, `onDateFilterChange: (filter: DateFilter | null) => void`. Rendered **only when `dateColumns.length > 0`** (non-temporal dashboards are unchanged):

- a date-column `<select>` (current = `dateFilter?.column ?? dateColumns[0]`),
- **From** and **To** `<input type="date">` (current = `dateFilter?.start/end ?? ''`),
- a **Clear** button.

On any change it builds `{ column, start, end }` and calls `onDateFilterChange` — or `onDateFilterChange(null)` when both `start` and `end` are empty (keeps state tidy). `DashboardPage` wires `dateColumns={analysis.dateColumns}`, `dateFilter={state.dateFilter}`, `onDateFilterChange={setDateFilter}`.

## Error handling & edge cases

- No date columns → no control rendered; nothing changes.
- Only From or only To → one-sided (unbounded other side).
- `start` after `end` → empty result (no rows in range) → charts/table render empty (non-crashing).
- Unparseable bound → treated as unbounded.
- New data load → filter reset (avoids a stale column reference).
- Old session/export without `dateFilter` → `null`.
- Filter composes with each chart's own categorical `filter` and with bucketing (global filter applied first).

## Testing (behavior-first)

- **`applyDateRangeFilter`** (`dataAnalysis.test.ts`): inclusive range; one-sided bounds; end-day inclusivity (a datetime late on the end day is kept); drops unparseable rows; no-op when null / no column / both bounds empty; `start > end` → empty.
- **Reducer** (`DashboardContext` test or a reducer test): `SET_DATE_FILTER` sets it; `LOAD_DATA` resets it to `null`; `RESTORE_DASHBOARD` restores it.
- **`dashboardFile`** (`dashboardFile.test.ts`): `serialize → parse` round-trips a `dateFilter`; a file without `dateFilter` parses to `null`; a malformed `dateFilter` → `null`.
- **Integration** (`integration.test.tsx`): upload date data, switch to the Table tab, set a From/To that excludes some rows, and assert the visible row count drops to the window (and Clear restores it).

## Out of scope

- A visual time range slider (native date inputs only).
- Multiple simultaneous date filters / filtering on non-date columns (per-chart categorical `filter` already covers equality).
- Relative ranges ("last 30 days") and timezone selection.
