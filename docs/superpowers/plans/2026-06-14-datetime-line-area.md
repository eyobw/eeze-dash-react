# Chronological Line & Area (sub-project B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a Line/Area X column is a date, parse it, sort chronologically, and render a time-scaled axis with date-formatted ticks/tooltips — leaving non-date X exactly as today.

**Architecture:** Maintain the invariant **`x` numeric ⟺ date**. The transform auto-detects a date X via a shared `isDateColumn`, builds a sorted timestamp series (`lineSeriesByDate`), the categorical path stringifies `x`, `toRechartsLine` passes `x` through, and the components switch to a time axis purely on `typeof x === 'number'`.

**Tech Stack:** React 19, TypeScript (strict; `noUncheckedIndexedAccess` NOT enabled), Recharts 3, Vitest. Spec: `docs/superpowers/specs/2026-06-14-datetime-line-area-design.md`.

---

## File Structure

- **Create:** `src/utils/dateFormat.ts` (+ `dateFormat.test.ts`).
- **Modify:** `src/utils/dateParsing.ts` (+ test) — add `isDateColumn`; `src/utils/dataAnalysis.ts` (+ test) — use `isDateColumn`, add `lineSeriesByDate`, stringify `x` in `lineChartDataGenerator`; `src/utils/chartDataTransformers.ts` (+ test) — `toRechartsLine` passes `x` through; `src/charts/chartRegistry.tsx` (+ `chartRegistry.test.ts`) — date branch in `lineLikeTransform`; `src/components/charts/LineChartWidget.tsx` + `AreaChartWidget.tsx` (+ smoke tests) — time axis.

**Verification commands:** `npx tsc -b --noEmit` · `npm run lint` · `npm run test -- --run` (single file: append the path).

**Task order:** 1 (utils) → 2 (data path) → 3 (components). Each ends green.

---

## Task 1: `isDateColumn` + `formatDate`

**Files:**
- Modify: `src/utils/dateParsing.ts`, `src/utils/dateParsing.test.ts`
- Modify: `src/utils/dataAnalysis.ts` (refactor `analyzeColumns` to use `isDateColumn`)
- Create: `src/utils/dateFormat.ts`, `src/utils/dateFormat.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/utils/dateParsing.test.ts`, change the import line to:

```ts
import { parseDateColumn, isDateColumn } from './dateParsing';
```

and append:

```ts
describe('isDateColumn', () => {
  it('is true for a clean date column', () => {
    expect(isDateColumn(['2026-01-01', '2026-02-01', '2026-03-01'])).toBe(true);
  });

  it('is false for numeric, text, and all-empty columns', () => {
    expect(isDateColumn([1, 2, 3])).toBe(false);
    expect(isDateColumn(['a', 'b', 'c'])).toBe(false);
    expect(isDateColumn(['', '   ', null])).toBe(false);
  });

  it('respects the 90% threshold', () => {
    const mostly = Array.from({ length: 10 }, (_, i) => (i === 0 ? 'nope' : '2026-01-01'));
    expect(isDateColumn(mostly)).toBe(true);
    const few = Array.from({ length: 10 }, (_, i) => (i < 9 ? 'nope' : '2026-01-01'));
    expect(isDateColumn(few)).toBe(false);
  });
});
```

Create `src/utils/dateFormat.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { formatDate } from './dateFormat';

describe('formatDate', () => {
  it('formats a UTC-midnight timestamp on its intended calendar day', () => {
    // Guards the timezone off-by-one: Jan 1 2026 UTC must show 2026, not 2025.
    expect(formatDate(Date.UTC(2026, 0, 1))).toMatch(/2026/);
  });

  it('formats distinct days distinctly', () => {
    expect(formatDate(Date.UTC(2026, 5, 14))).not.toBe(formatDate(Date.UTC(2026, 5, 15)));
  });
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm run test -- --run src/utils/dateParsing.test.ts src/utils/dateFormat.test.ts`
Expected: FAIL — `isDateColumn is not a function`, and `dateFormat` module not found.

- [ ] **Step 3: Implement `isDateColumn` and `formatDate`**

In `src/utils/dateParsing.ts`, add this exported function (e.g. directly above `parseDateColumn`):

```ts
/** True when a column is a date column: > 0 non-empty values and >= 90% parse. */
export function isDateColumn(values: unknown[]): boolean {
  const parsed = parseDateColumn(values);
  let nonEmpty = 0;
  let ok = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) {
      continue;
    }
    nonEmpty += 1;
    if (parsed[i] !== null) ok += 1;
  }
  return nonEmpty > 0 && ok / nonEmpty >= 0.9;
}
```

Create `src/utils/dateFormat.ts`:

```ts
const FORMATTER = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** Format an epoch-ms timestamp as a short UTC date, e.g. "Jun 14, 2026". */
export function formatDate(ms: number): string {
  return FORMATTER.format(ms);
}
```

- [ ] **Step 4: Refactor `analyzeColumns` to use `isDateColumn`**

In `src/utils/dataAnalysis.ts`, change the import line `import { parseDateColumn } from '@/utils/dateParsing';` to:

```ts
import { isDateColumn } from '@/utils/dateParsing';
```

Replace the existing `dateColumns` block (the `columns.filter((col) => { ... 90% loop ... })`) with:

```ts
  const dateColumns = columns.filter((col) => isDateColumn(data.map((row) => row[col])));
```

(The empty-data early return's `dateColumns: []` and the `return { ... dateColumns ... }` stay as they are.)

- [ ] **Step 5: Run the tests**

```bash
npm run test -- --run src/utils/dateParsing.test.ts src/utils/dateFormat.test.ts src/utils/dataAnalysis.test.ts
```
Expected: PASS — new tests pass and every existing `analyzeColumns`/`dateParsing` test still passes (the refactor is behavior-preserving).

- [ ] **Step 6: Typecheck, lint, commit**

```bash
npx tsc -b --noEmit
npm run lint
```
Expected: clean (no unused `parseDateColumn` import remains in `dataAnalysis.ts`).

```bash
git add src/utils/dateParsing.ts src/utils/dateParsing.test.ts src/utils/dataAnalysis.ts src/utils/dateFormat.ts src/utils/dateFormat.test.ts
git commit -m "Add isDateColumn and formatDate helpers"
```

---

## Task 2: Date-aware data path

**Files:**
- Modify: `src/utils/dataAnalysis.ts` (+ `dataAnalysis.test.ts`)
- Modify: `src/utils/chartDataTransformers.ts` (+ `chartDataTransformers.test.ts`)
- Modify: `src/charts/chartRegistry.tsx` (+ `chartRegistry.test.ts`)

- [ ] **Step 1: Write the failing tests**

In `src/utils/dataAnalysis.test.ts`, add `lineSeriesByDate` to the import from `./dataAnalysis`, and append:

```ts
describe('lineSeriesByDate', () => {
  const rows = [
    { d: '2026-03-01', v: 3, w: 30 },
    { d: '2026-01-01', v: 1, w: 10 },
    { d: 'nope', v: 99, w: 990 },
    { d: '2026-02-01', v: 2, w: 20 },
  ];

  it('sorts ascending by date, drops unparseable rows, and uses numeric x', () => {
    const result = lineSeriesByDate(rows, 'd', ['v'], 100);
    expect(result[0].key).toBe('v');
    expect(result[0].values).toEqual([
      { x: Date.UTC(2026, 0, 1), y: 1 },
      { x: Date.UTC(2026, 1, 1), y: 2 },
      { x: Date.UTC(2026, 2, 1), y: 3 },
    ]);
  });

  it('slices to the earliest maxRows after sorting', () => {
    const result = lineSeriesByDate(rows, 'd', ['v'], 2);
    expect(result[0].values).toEqual([
      { x: Date.UTC(2026, 0, 1), y: 1 },
      { x: Date.UTC(2026, 1, 1), y: 2 },
    ]);
  });

  it('returns one series per y column', () => {
    expect(lineSeriesByDate(rows, 'd', ['v', 'w'], 100).length).toBe(2);
  });
});
```

Also, inside the existing `describe('lineChartDataGenerator', ...)` block, add:

```ts
  it('stringifies a numeric x column', () => {
    const result = lineChartDataGenerator([{ year: 2020, v: 5 }], 'year', ['v']);
    expect(result[0].values[0]).toEqual({ x: '2020', y: 5 });
  });
```

In `src/utils/chartDataTransformers.test.ts`, inside the existing `describe('toRechartsLine', ...)` block, add:

```ts
  it('preserves a numeric x (timestamp) without stringifying', () => {
    const series = [{ key: 'S1', values: [{ x: 1000, y: 1 }, { x: 2000, y: 2 }] }];
    expect(toRechartsLine(series)).toEqual([
      { x: 1000, S1: 1 },
      { x: 2000, S1: 2 },
    ]);
  });
```

In `src/charts/chartRegistry.test.ts`, inside the existing `describe('deriveChartData ...')` block, add:

```ts
  it('line chart sorts a date X column chronologically with numeric timestamps', () => {
    const dated = [
      { when: '2026-03-01', v: 3 },
      { when: '2026-01-01', v: 1 },
      { when: '2026-02-01', v: 2 },
    ];
    const data = deriveChartData(dated, {
      type: 'lineChart',
      xColumn: 'when',
      yColumns: ['v'],
      filter: {},
      maxRows: 10,
    });
    expect(data).toEqual([
      {
        key: 'v',
        values: [
          { x: Date.UTC(2026, 0, 1), y: 1 },
          { x: Date.UTC(2026, 1, 1), y: 2 },
          { x: Date.UTC(2026, 2, 1), y: 3 },
        ],
      },
    ]);
  });
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts src/utils/chartDataTransformers.test.ts src/charts/chartRegistry.test.ts`
Expected: FAIL — `lineSeriesByDate is not a function`; the numeric-x assertions fail (still stringified / still passes through as string).

- [ ] **Step 3: Add `lineSeriesByDate` and stringify in `lineChartDataGenerator`**

In `src/utils/dataAnalysis.ts`, update the import to bring back `parseDateColumn` alongside `isDateColumn`:

```ts
import { isDateColumn, parseDateColumn } from '@/utils/dateParsing';
```

Change `lineChartDataGenerator`'s row builder from `x: row[xColumn]` to `x: String(row[xColumn])`:

```ts
export function lineChartDataGenerator(
  data: Record<string, unknown>[],
  xColumn: string,
  yColumns: string[]
): LineSeries[] {
  return yColumns.map((col) => ({
    key: col,
    values: data.map((row) => ({
      x: String(row[xColumn]),
      y: Number(row[col]) || 0,
    })),
  }));
}
```

Add `lineSeriesByDate` directly below it:

```ts
/**
 * Build line series from a date X column: parse to timestamps, drop rows whose
 * X doesn't parse, sort ascending, slice to the earliest `maxRows`, and emit a
 * numeric (epoch-ms) x so the chart can render a time-scaled axis.
 */
export function lineSeriesByDate(
  data: Record<string, unknown>[],
  xColumn: string,
  yColumns: string[],
  maxRows: number
): LineSeries[] {
  const timestamps = parseDateColumn(data.map((row) => row[xColumn]));
  const points = data
    .map((row, i) => ({ t: timestamps[i], row }))
    .filter((p): p is { t: number; row: Record<string, unknown> } => p.t !== null)
    .sort((a, b) => a.t - b.t)
    .slice(0, maxRows);
  return yColumns.map((col) => ({
    key: col,
    values: points.map((p) => ({ x: p.t, y: Number(p.row[col]) || 0 })),
  }));
}
```

- [ ] **Step 4: Pass `x` through in `toRechartsLine`**

In `src/utils/chartDataTransformers.ts`, replace `toRechartsLine` with:

```ts
export function toRechartsLine(
  series: LineSeries[]
): { x: string | number; [key: string]: string | number }[] {
  if (series.length === 0) return [];

  const length = series[0].values.length;
  const result: { x: string | number; [key: string]: string | number }[] = [];

  for (let i = 0; i < length; i++) {
    const xValue = series[0].values[i].x;
    const row: { x: string | number; [key: string]: string | number } = {
      x: typeof xValue === 'number' ? xValue : String(xValue),
    };
    for (const s of series) {
      row[s.key] = s.values[i]?.y ?? 0;
    }
    result.push(row);
  }

  return result;
}
```

(`toRechartsArea` already delegates to `toRechartsLine`, so Area inherits this.)

- [ ] **Step 5: Branch the transform on a date X**

In `src/charts/chartRegistry.tsx`, add `isDateColumn` and `lineSeriesByDate` to the existing import from `@/utils/dataAnalysis` (where `lineChartDataGenerator`, `applyFilter`, etc. are imported). Note `isDateColumn` lives in `@/utils/dateParsing` — import it from there. Then change `lineLikeTransform`:

```ts
function lineLikeTransform(
  rows: Row[],
  config: { xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number }
): LineSeries[] {
  const filtered = applyFilter(rows, config.filter);
  if (isDateColumn(filtered.map((r) => r[config.xColumn]))) {
    return lineSeriesByDate(filtered, config.xColumn, config.yColumns, config.maxRows);
  }
  const sliced =
    filtered.length > config.maxRows ? filtered.slice(0, config.maxRows) : filtered;
  return lineChartDataGenerator(sliced, config.xColumn, config.yColumns);
}
```

Concretely: add `import { isDateColumn } from '@/utils/dateParsing';` and add `lineSeriesByDate` to the `from '@/utils/dataAnalysis'` import list.

- [ ] **Step 6: Run the tests**

```bash
npm run test -- --run src/utils/dataAnalysis.test.ts src/utils/chartDataTransformers.test.ts src/charts/chartRegistry.test.ts
```
Expected: PASS — new tests pass; the existing non-date lineChart golden, `lineChartDataGenerator` (`x: 'Alice'`), and `toRechartsLine`/`toRechartsArea` string-x tests still pass.

- [ ] **Step 7: Typecheck, lint, commit**

```bash
npx tsc -b --noEmit
npm run lint
```
Expected: clean.

```bash
git add src/utils/dataAnalysis.ts src/utils/dataAnalysis.test.ts src/utils/chartDataTransformers.ts src/utils/chartDataTransformers.test.ts src/charts/chartRegistry.tsx src/charts/chartRegistry.test.ts
git commit -m "Sort and timestamp date X columns in line/area transform"
```

---

## Task 3: Time-scaled axis in Line & Area components

**Files:**
- Modify: `src/components/charts/LineChartWidget.tsx`, `src/components/charts/AreaChartWidget.tsx`
- Create: `src/components/charts/LineChartWidget.test.tsx`, `src/components/charts/AreaChartWidget.test.tsx`

- [ ] **Step 1: Write smoke tests for the time-axis branch**

Create `src/components/charts/LineChartWidget.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import LineChartWidget from './LineChartWidget';

describe('LineChartWidget', () => {
  it('renders a time series (numeric x) without crashing', () => {
    const data = [
      { key: 'v', values: [{ x: Date.UTC(2026, 0, 1), y: 1 }, { x: Date.UTC(2026, 1, 1), y: 2 }] },
    ];
    const { container } = render(<LineChartWidget data={data} />);
    expect(container).toBeTruthy();
  });

  it('renders a categorical series (string x) without crashing', () => {
    const data = [{ key: 'v', values: [{ x: 'a', y: 1 }, { x: 'b', y: 2 }] }];
    const { container } = render(<LineChartWidget data={data} />);
    expect(container).toBeTruthy();
  });
});
```

Create `src/components/charts/AreaChartWidget.test.tsx` with the same two cases but importing and rendering `AreaChartWidget`.

- [ ] **Step 2: Run to verify they pass-or-fail meaningfully**

Run: `npm run test -- --run src/components/charts/LineChartWidget.test.tsx src/components/charts/AreaChartWidget.test.tsx`
Expected: PASS even before the change (the components render numeric x as a categorical axis today). These smoke tests guard against the time-axis branch throwing once added. (jsdom prints harmless ResponsiveContainer width/height warnings — not failures.)

- [ ] **Step 3: Add the time axis to `LineChartWidget`**

In `src/components/charts/LineChartWidget.tsx`, add the import `import { formatDate } from '@/utils/dateFormat';`, compute `isTime`, and render the X axis and tooltip conditionally:

```tsx
export default function LineChartWidget({ data }: Props) {
  const chartData = toRechartsLine(data);
  const seriesKeys = data.map((s) => s.key);
  const isTime = chartData.length > 0 && typeof chartData[0].x === 'number';

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={chartData} margin={{ top: 20, right: 20, bottom: 40, left: 55 }}>
        <CartesianGrid strokeDasharray="3 3" />
        {isTime ? (
          <XAxis
            dataKey="x"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v) => formatDate(v as number)}
            fontSize={12}
          />
        ) : (
          <XAxis dataKey="x" fontSize={12} />
        )}
        <YAxis />
        <Tooltip labelFormatter={isTime ? (v) => formatDate(Number(v)) : undefined} />
        <Legend />
        {seriesKeys.map((key, idx) => (
          <Line
            key={key}
            type="linear"
            dataKey={key}
            stroke={COLORS[idx % COLORS.length]}
            dot={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
```

If `tsc` rejects `domain={['dataMin', 'dataMax']}`, import the domain type from recharts and cast: `domain={['dataMin', 'dataMax'] as AxisDomain}` (`import type { AxisDomain } from 'recharts/types/util/types'`) — but try without the cast first; recharts 3 typically accepts the literal.

- [ ] **Step 4: Add the time axis to `AreaChartWidget`**

In `src/components/charts/AreaChartWidget.tsx`, make the identical change: add `import { formatDate } from '@/utils/dateFormat';`, compute `const isTime = chartData.length > 0 && typeof chartData[0].x === 'number';`, and replace the `<XAxis dataKey="x" fontSize={12} />` / `<Tooltip />` with the same conditional `<XAxis>` (time vs categorical) and `<Tooltip labelFormatter={isTime ? (v) => formatDate(Number(v)) : undefined} />` shown in Step 3. Leave the `<Area>` series rendering unchanged.

- [ ] **Step 5: Run the component tests + full suite**

```bash
npm run test -- --run src/components/charts/LineChartWidget.test.tsx src/components/charts/AreaChartWidget.test.tsx
npm run test -- --run
```
Expected: the smoke tests still pass (time-axis branch doesn't throw); full suite green.

- [ ] **Step 6: Typecheck, lint, build, commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run build
```
Expected: all clean (build confirms the recharts time-axis props bundle correctly).

```bash
git add src/components/charts/LineChartWidget.tsx src/components/charts/AreaChartWidget.tsx src/components/charts/LineChartWidget.test.tsx src/components/charts/AreaChartWidget.test.tsx
git commit -m "Render a time-scaled axis for date X in line/area charts"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** auto-detect via shared `isDateColumn` extracted from `analyzeColumns` (Task 1, refactor keeps its tests green) · `formatDate` UTC formatting (Task 1) · numeric-x⟺date invariant via `lineChartDataGenerator` stringify + `toRechartsLine` pass-through + `lineSeriesByDate` numeric x (Task 2) · order filter→parse→drop→sort→slice-earliest-N (`lineSeriesByDate` + transform branch, Task 2) · time-scaled axis + date tooltip, categorical path unchanged (Task 3) · tests for `isDateColumn`, `formatDate`, `lineSeriesByDate`, numeric-x stringify, `toRechartsLine` pass-through, registry date golden, and component smoke (both branches).

**Placeholder scan:** none — every step has complete code and exact commands; the one conditional (recharts `domain` cast) gives an explicit fallback.

**Type consistency:** `isDateColumn(values: unknown[]): boolean` (Task 1) is imported by both `dataAnalysis.ts` (Task 1) and `chartRegistry.tsx` (Task 2 Step 5); `lineSeriesByDate(rows, xColumn, yColumns, maxRows): LineSeries[]` (Task 2 Step 3) matches its call in the transform (Step 5) and its tests; `toRechartsLine`'s return type widens `x` to `string | number`, consumed by the components' `typeof chartData[0].x === 'number'` check; `formatDate(ms: number)` is called with `v as number` / `Number(v)`. The `dataAnalysis.ts` import flips to `isDateColumn` in Task 1 (no unused `parseDateColumn`) and back to `{ isDateColumn, parseDateColumn }` in Task 2 when `lineSeriesByDate` needs it — each task stays lint-clean.

**Known residuals (per spec):** `maxRows` default unchanged (still half the rows); date-only tick labels (no time-of-day); date columns still also appear in `barPieColumns`/`lineChartXColumns`.
