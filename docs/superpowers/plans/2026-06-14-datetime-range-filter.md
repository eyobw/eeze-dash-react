# Global Date-Range Filtering (sub-project D) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One global control (date column + From/To) filters the whole dataset before it reaches every chart and the Data Table; it persists to the session and exports/imports with the dashboard.

**Architecture:** A pure `applyDateRangeFilter` applied once in `useWidgetData` (composing with C's bucketing) and for the table; `dateFilter` lives in `DashboardState` (reset on new data, persisted, exported). The control is a dedicated `DateRangeControl` rendered above both tabs (it's global) — shown only when the dataset has a date column.

**Tech Stack:** React 19, TypeScript (strict; `noUncheckedIndexedAccess` & type-checked lint rules NOT enabled), Vitest. Spec: `docs/superpowers/specs/2026-06-14-datetime-range-filter-design.md`.

**Refinement vs spec:** the spec located the control in `DashboardToolbar`; since the filter is global (affects the Table tab too), it is a separate `DateRangeControl` rendered above the tab content so it's visible on both tabs. Behavior is otherwise as specified.

---

## File Structure

- **Modify:** `src/types/index.ts` (`DateFilter`; `dateFilter` on state/payload; `SET_DATE_FILTER`); `src/utils/dataAnalysis.ts` (+ test) — `applyDateRangeFilter`; `src/context/DashboardContext.tsx` (state/reducer/`setDateFilter`); `src/hooks/useDashboardPersistence.ts`; `src/utils/sessionStorageHelper.ts` (+ test); `src/utils/dashboardFile.ts` (+ test); `src/hooks/useWidgetData.ts`; `src/components/dashboard/DashboardPage.tsx`.
- **Create:** `src/components/dashboard/DateRangeControl.tsx`.

**Verification commands:** `npx tsc -b --noEmit` · `npm run lint` · `npm run test -- --run` (single file: append the path).

**Task order:** 1 (util) → 2 (state/persistence) → 3 (export/import) → 4 (UI + wiring + integration). Each ends green.

---

## Task 1: `DateFilter` type + `applyDateRangeFilter`

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/utils/dataAnalysis.ts`, `src/utils/dataAnalysis.test.ts`

- [ ] **Step 1: Add the `DateFilter` type**

In `src/types/index.ts`, add near the other interfaces:

```ts
export interface DateFilter {
  column: string;
  start: string; // 'YYYY-MM-DD' or '' (unbounded)
  end: string;   // 'YYYY-MM-DD' or '' (unbounded)
}
```

- [ ] **Step 2: Write the failing tests**

In `src/utils/dataAnalysis.test.ts`, add `applyDateRangeFilter` to the import from `./dataAnalysis`, and append:

```ts
describe('applyDateRangeFilter', () => {
  const rows = [
    { d: '2026-01-01', v: 1 },
    { d: '2026-03-15', v: 2 },
    { d: '2026-06-30', v: 3 },
    { d: 'nope', v: 4 },
  ];

  it('is a no-op for null, no column, or no bounds', () => {
    expect(applyDateRangeFilter(rows, null)).toBe(rows);
    expect(applyDateRangeFilter(rows, { column: 'd', start: '', end: '' })).toBe(rows);
    expect(applyDateRangeFilter(rows, { column: '', start: '2026-01-01', end: '2026-12-31' })).toBe(rows);
  });

  it('keeps rows within an inclusive window and drops unparseable rows', () => {
    const r = applyDateRangeFilter(rows, { column: 'd', start: '2026-02-01', end: '2026-06-30' });
    expect(r.map((x) => x.v)).toEqual([2, 3]); // Jan 1 out; Mar 15 + Jun 30 (end-day inclusive); 'nope' dropped
  });

  it('supports one-sided bounds', () => {
    expect(applyDateRangeFilter(rows, { column: 'd', start: '2026-04-01', end: '' }).map((x) => x.v)).toEqual([3]);
    expect(applyDateRangeFilter(rows, { column: 'd', start: '', end: '2026-02-01' }).map((x) => x.v)).toEqual([1]);
  });

  it('includes a datetime row late on the end day', () => {
    const dt = [{ d: '2026-06-30T23:30:00Z', v: 9 }];
    expect(applyDateRangeFilter(dt, { column: 'd', start: '', end: '2026-06-30' }).map((x) => x.v)).toEqual([9]);
  });

  it('returns empty when start is after end', () => {
    expect(applyDateRangeFilter(rows, { column: 'd', start: '2026-12-01', end: '2026-01-01' })).toEqual([]);
  });
});
```

- [ ] **Step 3: Run to verify they fail**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: FAIL — `applyDateRangeFilter is not a function`.

- [ ] **Step 4: Implement `applyDateRangeFilter`**

In `src/utils/dataAnalysis.ts`, add `DateFilter` to the `import type { ... } from '@/types'` (it already imports types; `parseDateColumn` is already imported). Add near `applyFilter`:

```ts
const DAY_MS = 86_400_000;

/**
 * Filter rows to a date window on one column. No-op when the filter is null,
 * has no column, or has no bounds. The end day is inclusive (`< end + 1 day`);
 * rows whose date doesn't parse are dropped while a filter is active.
 */
export function applyDateRangeFilter(
  data: Record<string, unknown>[],
  filter: DateFilter | null
): Record<string, unknown>[] {
  if (!filter || filter.column === '' || (filter.start === '' && filter.end === '')) {
    return data;
  }
  const startTs = filter.start ? parseDateColumn([filter.start])[0] : null;
  const endTs = filter.end ? parseDateColumn([filter.end])[0] : null;
  const lo = startTs !== null ? startTs : -Infinity;
  const hi = endTs !== null ? endTs + DAY_MS : Infinity;
  const timestamps = parseDateColumn(data.map((row) => row[filter.column]));
  return data.filter((_, i) => {
    const t = timestamps[i];
    return t !== null && t >= lo && t < hi;
  });
}
```

- [ ] **Step 5: Run, typecheck, lint, commit**

```bash
npm run test -- --run src/utils/dataAnalysis.test.ts
npx tsc -b --noEmit
npm run lint
```
Expected: PASS / clean.

```bash
git add src/types/index.ts src/utils/dataAnalysis.ts src/utils/dataAnalysis.test.ts
git commit -m "Add applyDateRangeFilter and DateFilter type"
```

---

## Task 2: State, reducer, context, persistence

**Files:**
- Modify: `src/types/index.ts`, `src/context/DashboardContext.tsx`, `src/hooks/useDashboardPersistence.ts`, `src/utils/sessionStorageHelper.ts` (+ `sessionStorageHelper.test.ts`)

- [ ] **Step 1: Write the failing persistence test**

In `src/utils/sessionStorageHelper.test.ts`, add a test (mirror the existing `saveDashboard`/`loadDashboard` style):

```ts
it('round-trips a dateFilter (and defaults to null when absent)', () => {
  saveDashboard('t', 'd', [], [], { column: 'created', start: '2026-01-01', end: '2026-06-30' });
  expect(loadDashboard()?.dateFilter).toEqual({ column: 'created', start: '2026-01-01', end: '2026-06-30' });

  saveDashboard('t', 'd', [], []);
  expect(loadDashboard()?.dateFilter ?? null).toBeNull();
});
```

(If the test file doesn't already import `saveDashboard`/`loadDashboard`, add them to its import.)

- [ ] **Step 2: Run to verify it fails**

Run: `npm run test -- --run src/utils/sessionStorageHelper.test.ts`
Expected: FAIL — `saveDashboard` doesn't accept a 5th arg / `dateFilter` not returned.

- [ ] **Step 3: Types — state, payload, action**

In `src/types/index.ts`:
- `DashboardState` gains `dateFilter: DateFilter | null;`
- `DashboardRestorePayload` gains `dateFilter?: DateFilter | null;` (optional — producers may omit; the reducer defaults to null)
- `DashboardAction` gains `| { type: 'SET_DATE_FILTER'; payload: DateFilter | null }`

- [ ] **Step 4: `sessionStorageHelper.ts`**

- `StoredDashboard` gains `dateFilter?: DateFilter | null;` (import `DateFilter`).
- `saveDashboard` gains an optional 5th param and stores it:

```ts
export function saveDashboard(
  title: string,
  description: string,
  widgets: Widget[],
  layouts: LayoutItem[],
  dateFilter?: DateFilter | null
): void {
  const payload: StoredDashboard = { title, description, widgets, layouts, dateFilter: dateFilter ?? null };
  sessionStorage.setItem(KEYS.dashboard, JSON.stringify(payload));
}
```

- `loadDashboard` reads it back (default null), e.g. add `dateFilter?: unknown` to the parsed shape and return:

```ts
      dateFilter:
        parsed.dateFilter && typeof parsed.dateFilter === 'object'
          ? (parsed.dateFilter as DateFilter)
          : null,
```

(Add `dateFilter` to the returned object alongside `widgets`/`layouts`/`title`/`description`.)

- [ ] **Step 5: `useDashboardPersistence.ts`**

- `restoreSession`'s return type + value gain `dateFilter: DateFilter | null` (`dashboard?.dateFilter ?? null`).
- `useAutoSave` gains a `dateFilter` param (before `hasData`) and passes it to `saveDashboard`, adding it to the effect deps:

```ts
export function useAutoSave(
  title: string,
  description: string,
  widgets: Widget[],
  layouts: LayoutItem[],
  dateFilter: DateFilter | null,
  hasData: boolean
): void {
  useEffect(() => {
    if (hasData) {
      saveDashboard(title, description, widgets, layouts, dateFilter);
    }
  }, [title, description, widgets, layouts, dateFilter, hasData]);
}
```

(Import `DateFilter`.)

- [ ] **Step 6: `DashboardContext.tsx`**

- `initialState` gains `dateFilter: null`.
- Reducer: `LOAD_DATA` returns `{ ...state, data: action.payload, analysis, dateFilter: null }`; `RESTORE_DASHBOARD` adds `dateFilter: action.payload.dateFilter ?? null` to its returned object; add `case 'SET_DATE_FILTER': return { ...state, dateFilter: action.payload };` (`CLEAR_ALL` already returns `initialState`).
- `DashboardContextValue` gains `setDateFilter: (filter: DateFilter | null) => void;`
- Add `const setDateFilter = useCallback((filter: DateFilter | null) => dispatch({ type: 'SET_DATE_FILTER', payload: filter }), []);` and include `setDateFilter` in the provider value.
- The mount `restoreSession()` destructure gains `dateFilter`, and the `RESTORE_DASHBOARD` payload on mount includes `dateFilter`.
- The `useAutoSave(...)` call adds `state.dateFilter` before `state.data !== null`.
- Import `DateFilter`.

- [ ] **Step 7: Run the persistence test + full suite, typecheck, lint, commit**

```bash
npm run test -- --run src/utils/sessionStorageHelper.test.ts
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```
Expected: PASS / clean (existing tests unaffected — `saveDashboard`'s new param is optional; nothing reads `dateFilter` for rendering yet).

```bash
git add src/types/index.ts src/context/DashboardContext.tsx src/hooks/useDashboardPersistence.ts src/utils/sessionStorageHelper.ts src/utils/sessionStorageHelper.test.ts
git commit -m "Add dateFilter to dashboard state and persistence"
```

---

## Task 3: Export / import round-trip

**Files:**
- Modify: `src/utils/dashboardFile.ts`, `src/utils/dashboardFile.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/utils/dashboardFile.test.ts`, append (mirror the existing serialize/parse test style):

```ts
it('round-trips a dateFilter through serialize/parse', () => {
  const state = {
    data: [{ d: '2026-01-01' }],
    widgets: [],
    layouts: [],
    analysis: null,
    title: 'T',
    description: '',
    dateFilter: { column: 'd', start: '2026-01-01', end: '2026-06-30' },
  };
  const parsed = parseDashboardFile(serializeDashboard(state as never));
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(parsed.payload.dateFilter).toEqual({ column: 'd', start: '2026-01-01', end: '2026-06-30' });
  }
});

it('defaults dateFilter to null for a file without one, and for a malformed one', () => {
  const noFilter = parseDashboardFile(
    JSON.stringify({ version: 1, title: '', description: '', widgets: [], layouts: [], data: [] })
  );
  expect(noFilter.ok && noFilter.payload.dateFilter).toBeNull();

  const bad = parseDashboardFile(
    JSON.stringify({ version: 1, title: '', description: '', widgets: [], layouts: [], data: [], dateFilter: 42 })
  );
  expect(bad.ok && bad.payload.dateFilter).toBeNull();
});
```

(Ensure `serializeDashboard` and `parseDashboardFile` are imported.)

- [ ] **Step 2: Run to verify they fail**

Run: `npm run test -- --run src/utils/dashboardFile.test.ts`
Expected: FAIL — `dateFilter` not serialized / not on the parsed payload.

- [ ] **Step 3: Implement serialize + parse**

In `src/utils/dashboardFile.ts`:
- Import `DateFilter`; add `dateFilter?: DateFilter | null;` to the `DashboardFile` interface.
- In `serializeDashboard`, add `dateFilter: state.dateFilter,` to the `file` object.
- Add a guard and include it in the parse payload:

```ts
function isDateFilter(v: unknown): v is DateFilter {
  if (typeof v !== 'object' || v === null) return false;
  const f = v as Record<string, unknown>;
  return typeof f.column === 'string' && typeof f.start === 'string' && typeof f.end === 'string';
}
```

In the `return { ok: true, payload: { ... } }`, add:

```ts
      dateFilter: isDateFilter(p.dateFilter) ? p.dateFilter : null,
```

- [ ] **Step 4: Run, typecheck, lint, commit**

```bash
npm run test -- --run src/utils/dashboardFile.test.ts
npx tsc -b --noEmit
npm run lint
```
Expected: PASS / clean.

```bash
git add src/utils/dashboardFile.ts src/utils/dashboardFile.test.ts
git commit -m "Serialize and restore dateFilter in dashboard files"
```

---

## Task 4: `DateRangeControl` + wiring + integration

**Files:**
- Create: `src/components/dashboard/DateRangeControl.tsx`
- Modify: `src/hooks/useWidgetData.ts`, `src/components/dashboard/DashboardPage.tsx`
- Modify: `src/test/integration.test.tsx`

- [ ] **Step 1: Create `DateRangeControl`**

Create `src/components/dashboard/DateRangeControl.tsx`:

```tsx
import type { DateFilter } from '@/types';

interface Props {
  dateColumns: string[];
  dateFilter: DateFilter | null;
  onChange: (filter: DateFilter | null) => void;
}

export default function DateRangeControl({ dateColumns, dateFilter, onChange }: Props) {
  if (dateColumns.length === 0) return null;

  const column = dateFilter?.column || dateColumns[0];
  const start = dateFilter?.start ?? '';
  const end = dateFilter?.end ?? '';
  const emit = (next: DateFilter) =>
    onChange(next.start === '' && next.end === '' ? null : next);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">Date range</span>
      <select
        aria-label="Date column"
        value={column}
        onChange={(e) => emit({ column: e.target.value, start, end })}
        className="rounded border px-1 py-0.5 text-sm"
      >
        {dateColumns.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>
      <label className="text-sm">
        From{' '}
        <input
          type="date"
          value={start}
          onChange={(e) => emit({ column, start: e.target.value, end })}
          className="rounded border px-1 py-0.5 text-sm"
        />
      </label>
      <label className="text-sm">
        To{' '}
        <input
          type="date"
          value={end}
          onChange={(e) => emit({ column, start, end: e.target.value })}
          className="rounded border px-1 py-0.5 text-sm"
        />
      </label>
      {dateFilter && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="rounded bg-gray-200 px-2 py-0.5 text-sm hover:bg-gray-300"
        >
          Clear dates
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Apply the filter in `useWidgetData`**

Replace `src/hooks/useWidgetData.ts`'s body:

```ts
import { useMemo } from 'react';
import type { ChartConfig, ChartData } from '@/types';
import { useDashboard } from '@/context/DashboardContext';
import { deriveChartData } from '@/charts/chartRegistry';
import { applyDateRangeFilter } from '@/utils/dataAnalysis';

/** Derive a widget's chart data from the date-filtered dataset. */
export function useWidgetData(config: ChartConfig): ChartData {
  const { state } = useDashboard();
  return useMemo(
    () => deriveChartData(applyDateRangeFilter(state.data ?? [], state.dateFilter), config),
    [state.data, state.dateFilter, config]
  );
}
```

- [ ] **Step 3: Wire `DashboardPage`**

In `src/components/dashboard/DashboardPage.tsx`:
- Add `useMemo` to the `react` import; import `DateRangeControl from './DateRangeControl';` and `applyDateRangeFilter` from `@/utils/dataAnalysis`.
- Destructure `setDateFilter` from `useDashboard()`.
- Compute filtered table data:

```ts
  const tableData = useMemo(
    () => applyDateRangeFilter(state.data ?? [], state.dateFilter),
    [state.data, state.dateFilter]
  );
```

- Inside `<PageLayout sidebarOpen={sidebarOpen}>`, BEFORE the `activeTab === 'dashboard'` block, render the control:

```tsx
        <DateRangeControl
          dateColumns={state.analysis.dateColumns}
          dateFilter={state.dateFilter}
          onChange={setDateFilter}
        />
```

- Change the table render to use the filtered data:

```tsx
          <DataTable columns={state.analysis.columns} data={tableData} />
```

- [ ] **Step 4: Write the integration test**

In `src/test/integration.test.tsx`, append:

```tsx
describe('Integration: Global date-range filter', () => {
  it('filters the table to the chosen window and Clear restores it', async () => {
    const { container } = renderDashboard();
    const dated = [
      { when: '2026-01-01', name: 'Alpha' },
      { when: '2026-03-15', name: 'Beta' },
      { when: '2026-06-30', name: 'Gamma' },
    ];
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File([JSON.stringify(dated)], 'd.json', { type: 'application/json' })] },
    });

    await waitFor(() => expect(screen.getByText('Tables')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Tables'));
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());

    // Narrow to Feb–Apr: only Beta remains.
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-02-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-04-01' } });
    await waitFor(() => {
      expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
      expect(screen.getByText('Beta')).toBeInTheDocument();
      expect(screen.queryByText('Gamma')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Clear dates'));
    await waitFor(() => expect(screen.getByText('Alpha')).toBeInTheDocument());
  });
});
```

- [ ] **Step 5: Run, typecheck, lint, build, commit**

```bash
npm run test -- --run src/test/integration.test.tsx
npx tsc -b --noEmit
npm run lint
npm run test -- --run
npm run build
```
Expected: the new test passes (the `DateRangeControl` is visible on the Table tab; `getByLabelText('From'/'To')` resolve via the wrapping labels); full suite green; build clean (pre-existing chunk-size warning only).

```bash
git add src/components/dashboard/DateRangeControl.tsx src/hooks/useWidgetData.ts src/components/dashboard/DashboardPage.tsx src/test/integration.test.tsx
git commit -m "Add global date-range control filtering charts and table"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** `DateFilter` + `applyDateRangeFilter` with end-day-inclusive bounds, one-sided bounds, drop-unparseable, no-op cases, start>end empty (Task 1) · `dateFilter` in state, `SET_DATE_FILTER`, `LOAD_DATA` reset, `RESTORE_DASHBOARD` carry, `CLEAR_ALL` reset, `setDateFilter` (Task 2) · session persistence round-trip incl. default-null (Task 2) · export/import round-trip with optional field + malformed guard (Task 3) · single apply point in `useWidgetData` (composes with bucketing) + filtered `DataTable` (Task 4) · toolbar control shown only with a date column, with Clear (Task 4, as `DateRangeControl` above both tabs) · integration test narrowing the table and restoring (Task 4).

**Placeholder scan:** none — complete code and commands throughout.

**Type consistency:** `DateFilter` defined in `types` (Task 1) and imported by `dataAnalysis.ts` (Task 1), `sessionStorageHelper.ts`/`useDashboardPersistence.ts`/`DashboardContext.tsx` (Task 2), `dashboardFile.ts` (Task 3), `DateRangeControl.tsx` (Task 4). `dateFilter` is required on `DashboardState` but optional on `DashboardRestorePayload` (reducer `?? null`), so `parseDashboardFile`/`restoreSession` producers compile before Task 3 wires the real value. `saveDashboard`'s new 5th param is optional, so pre-existing `sessionStorageHelper` test calls still compile. `applyDateRangeFilter(state.data ?? [], state.dateFilter)` matches the signature in both `useWidgetData` and `DashboardPage`. `dateColumns[0]` is `string` (`noUncheckedIndexedAccess` off) and guarded by the `length === 0` early return.

**Known residuals (per spec):** native date inputs only (no slider); single date filter; no relative ranges/timezone; the control sits above the tabs (refinement) rather than inside `DashboardToolbar`.
