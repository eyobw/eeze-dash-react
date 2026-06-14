# Bucketing & Aggregation on Line/Area (sub-project C) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a Line/Area X column is a date, let the user group rows by Day/Month/Year and plot a measure (Count, or Sum/Average of a numeric Y) per bucket.

**Architecture:** A pure `bucketedDateSeries` transform (numeric bucket-start `x`, reusing B's time axis); a new `'select'` field kind plus a `visibleWhen` capability so Bucket/Measure appear only when relevant; `bucket`/`measure` added (optional, defaulting to `none`/`count`) to the line/area config.

**Tech Stack:** React 19, TypeScript (strict; `noUncheckedIndexedAccess` and type-checked lint rules NOT enabled), Recharts 3, Vitest. Spec: `docs/superpowers/specs/2026-06-14-datetime-bucketing-design.md`.

---

## File Structure

- **Modify:** `src/types/index.ts` (`BucketUnit`/`Measure`; optional `bucket`/`measure` on line/area), `src/utils/dataAnalysis.ts` (+ test) — `bucketedDateSeries`; `src/charts/chartRegistry.tsx` (+ `chartRegistry.test.ts`) — `select` kind, `visibleWhen`, fields, transform branch, defaults, validate; `src/components/modals/ConfigModal.tsx` — render `select`, honor `visibleWhen`, backfill defaults on edit; `src/test/integration.test.tsx` — bucketing integration test.

**Verification commands:** `npx tsc -b --noEmit` · `npm run lint` · `npm run test -- --run` (single file: append the path).

**Task order:** 1 (pure transform) → 2 (field system + wiring) → 3 (integration). Each ends green.

---

## Task 1: `bucketedDateSeries` + `BucketUnit`/`Measure` types

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/utils/dataAnalysis.ts`, `src/utils/dataAnalysis.test.ts`

- [ ] **Step 1: Add the type aliases**

In `src/types/index.ts`, add near the other shared types (e.g. just above `CHART_TYPES` or beside the chart data types):

```ts
export type BucketUnit = 'none' | 'day' | 'month' | 'year';
export type Measure = 'count' | 'sum' | 'avg';
```

- [ ] **Step 2: Write the failing tests**

In `src/utils/dataAnalysis.test.ts`, add `bucketedDateSeries` to the import from `./dataAnalysis`, and append:

```ts
describe('bucketedDateSeries', () => {
  const rows = [
    { d: '2026-01-05', v: 10 },
    { d: '2026-01-20', v: 30 },
    { d: '2026-02-10', v: 20 },
    { d: 'nope', v: 999 },
    { d: '2027-03-01', v: 5 },
  ];

  it('counts rows per month bucket, sorted, with first-of-month UTC x', () => {
    expect(bucketedDateSeries(rows, 'd', [], 'month', 'count', 100)).toEqual([
      {
        key: 'count',
        values: [
          { x: Date.UTC(2026, 0, 1), y: 2 },
          { x: Date.UTC(2026, 1, 1), y: 1 },
          { x: Date.UTC(2027, 2, 1), y: 1 },
        ],
      },
    ]);
  });

  it('sums a y column per month bucket', () => {
    expect(bucketedDateSeries(rows, 'd', ['v'], 'month', 'sum', 100)[0]).toEqual({
      key: 'v',
      values: [
        { x: Date.UTC(2026, 0, 1), y: 40 },
        { x: Date.UTC(2026, 1, 1), y: 20 },
        { x: Date.UTC(2027, 2, 1), y: 5 },
      ],
    });
  });

  it('averages a y column per month bucket', () => {
    expect(bucketedDateSeries(rows, 'd', ['v'], 'month', 'avg', 100)[0].values[0]).toEqual({
      x: Date.UTC(2026, 0, 1),
      y: 20, // (10 + 30) / 2
    });
  });

  it('buckets by year and by day', () => {
    expect(bucketedDateSeries(rows, 'd', [], 'year', 'count', 100)[0].values).toEqual([
      { x: Date.UTC(2026, 0, 1), y: 3 },
      { x: Date.UTC(2027, 0, 1), y: 1 },
    ]);
    const byDay = bucketedDateSeries(
      [{ d: '2026-01-05' }, { d: '2026-01-05' }, { d: '2026-01-06' }],
      'd', [], 'day', 'count', 100
    );
    expect(byDay[0].values).toEqual([
      { x: Date.UTC(2026, 0, 5), y: 2 },
      { x: Date.UTC(2026, 0, 6), y: 1 },
    ]);
  });

  it('slices to the earliest maxRows buckets', () => {
    expect(bucketedDateSeries(rows, 'd', [], 'month', 'count', 2)[0].values).toEqual([
      { x: Date.UTC(2026, 0, 1), y: 2 },
      { x: Date.UTC(2026, 1, 1), y: 1 },
    ]);
  });
});
```

- [ ] **Step 3: Run to verify they fail**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: FAIL — `bucketedDateSeries is not a function`.

- [ ] **Step 4: Implement `bucketedDateSeries`**

In `src/utils/dataAnalysis.ts`, add `BucketUnit` and `Measure` to the `import type { ... } from '@/types'` at the top (it already imports `LineSeries`; `parseDateColumn` is already imported from `@/utils/dateParsing`). Add below `lineSeriesByDate`:

```ts
function bucketStart(ms: number, unit: Exclude<BucketUnit, 'none'>): number {
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  if (unit === 'year') return Date.UTC(year, 0, 1);
  if (unit === 'month') return Date.UTC(year, d.getUTCMonth(), 1);
  return Date.UTC(year, d.getUTCMonth(), d.getUTCDate());
}

/**
 * Group rows of a date X column into Day/Month/Year buckets and aggregate a
 * measure per bucket. Returns line series with a numeric (epoch-ms) bucket-start
 * x so the chart renders them on the time axis. `count` ignores `yColumns` and
 * returns a single series; `sum`/`avg` return one series per Y column.
 */
export function bucketedDateSeries(
  data: Record<string, unknown>[],
  xColumn: string,
  yColumns: string[],
  unit: Exclude<BucketUnit, 'none'>,
  measure: Measure,
  maxRows: number
): LineSeries[] {
  const timestamps = parseDateColumn(data.map((row) => row[xColumn]));
  const groups = new Map<number, Record<string, unknown>[]>();
  for (let i = 0; i < data.length; i++) {
    const t = timestamps[i];
    if (t === null) continue;
    const key = bucketStart(t, unit);
    const existing = groups.get(key);
    if (existing) existing.push(data[i]);
    else groups.set(key, [data[i]]);
  }

  const entries = [...groups.entries()].sort((a, b) => a[0] - b[0]).slice(0, maxRows);

  if (measure === 'count') {
    return [{ key: 'count', values: entries.map(([k, rows]) => ({ x: k, y: rows.length })) }];
  }
  return yColumns.map((col) => ({
    key: col,
    values: entries.map(([k, rows]) => {
      const sum = rows.reduce((acc, r) => acc + (Number(r[col]) || 0), 0);
      return { x: k, y: measure === 'avg' ? sum / rows.length : sum };
    }),
  }));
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
git commit -m "Add bucketedDateSeries time-aggregation transform"
```

---

## Task 2: Field system (`select` + `visibleWhen`) and line/area wiring

**Files:**
- Modify: `src/types/index.ts` (optional `bucket`/`measure` on line/area)
- Modify: `src/charts/chartRegistry.tsx` (+ `src/charts/chartRegistry.test.ts`)
- Modify: `src/components/modals/ConfigModal.tsx`

- [ ] **Step 1: Write the failing tests**

In `src/charts/chartRegistry.test.ts`, ensure `isConfigValid` is imported alongside `deriveChartData` (e.g. `import { deriveChartData, isConfigValid } from './chartRegistry';` — match the existing import style). Inside the existing `describe('deriveChartData ...')` block add:

```ts
  it('line chart buckets a date X by month and counts', () => {
    const dated = [
      { when: '2026-01-05', v: 10 },
      { when: '2026-01-20', v: 30 },
      { when: '2026-02-10', v: 20 },
    ];
    const data = deriveChartData(dated, {
      type: 'lineChart', xColumn: 'when', yColumns: [], filter: {}, maxRows: 100,
      bucket: 'month', measure: 'count',
    });
    expect(data).toEqual([
      { key: 'count', values: [
        { x: Date.UTC(2026, 0, 1), y: 2 },
        { x: Date.UTC(2026, 1, 1), y: 1 },
      ] },
    ]);
  });

  it('line chart buckets a date X by month and sums a y column', () => {
    const dated = [
      { when: '2026-01-05', v: 10 },
      { when: '2026-01-20', v: 30 },
      { when: '2026-02-10', v: 20 },
    ];
    const data = deriveChartData(dated, {
      type: 'lineChart', xColumn: 'when', yColumns: ['v'], filter: {}, maxRows: 100,
      bucket: 'month', measure: 'sum',
    });
    expect(data).toEqual([
      { key: 'v', values: [
        { x: Date.UTC(2026, 0, 1), y: 40 },
        { x: Date.UTC(2026, 1, 1), y: 20 },
      ] },
    ]);
  });
```

And add a new top-level describe (after the deriveChartData block):

```ts
describe('isConfigValid — line chart bucketing', () => {
  const base = { type: 'lineChart' as const, xColumn: 'd', yColumns: [] as string[], filter: {}, maxRows: 10 };
  it('allows count while bucketing without a y column', () => {
    expect(isConfigValid({ ...base, bucket: 'month', measure: 'count' })).toBe(true);
  });
  it('requires a y column for sum while bucketing', () => {
    expect(isConfigValid({ ...base, bucket: 'month', measure: 'sum' })).toBe(false);
  });
  it('requires a y column when not bucketing', () => {
    expect(isConfigValid({ ...base, bucket: 'none', measure: 'count' })).toBe(false);
  });
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm run test -- --run src/charts/chartRegistry.test.ts`
Expected: FAIL — config literals don't yet accept `bucket`/`measure` (tsc) and the count-without-Y validity differs.

- [ ] **Step 3: Add optional `bucket`/`measure` to the config variants**

In `src/types/index.ts`, change the `lineChart` and `areaChart` variants of `WidgetConfig` to add the two optional fields (import/usage of `BucketUnit`/`Measure` is in the same file from Task 1):

```ts
  | { type: 'lineChart'; xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number; bucket?: BucketUnit; measure?: Measure }
  | { type: 'areaChart'; xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number; bucket?: BucketUnit; measure?: Measure }
```

(Optional so pre-C saved dashboards still type-check and behave as B.)

- [ ] **Step 4: Extend the field system**

In `src/charts/chartRegistry.tsx`:

- Add `'select'` to `FieldKind`:

```ts
export type FieldKind = 'single' | 'multi' | 'optional-single' | 'filter' | 'range' | 'select';
```

- Add two optional members to `FieldDescriptor` (after `excludes?`):

```ts
  options?: { value: string; label: string }[];
  visibleWhen?: (config: Record<string, unknown>, analysis: DatasetAnalysis) => boolean;
```

- Add `bucketedDateSeries` to the existing `@/utils/dataAnalysis` import.
- Replace `lineLikeFields`, the line/area `defaults`, and `lineLikeTransform`. First, above `lineLikeFields`, add the option lists and helper:

```ts
const BUCKET_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'day', label: 'Day' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];
const MEASURE_OPTIONS = [
  { value: 'count', label: 'Count' },
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Average' },
];
const isDateX = (c: Record<string, unknown>, a: DatasetAnalysis) =>
  a.dateColumns.includes(String(c.xColumn));
```

```ts
const lineLikeFields: FieldDescriptor[] = [
  { key: 'filter', label: 'Filters', kind: 'filter', source: 'lineFilterColumns' },
  { key: 'xColumn', label: 'X-Axis', kind: 'single', source: 'lineChartXColumns' },
  { key: 'bucket', label: 'Bucket by', kind: 'select', options: BUCKET_OPTIONS, visibleWhen: isDateX },
  {
    key: 'measure', label: 'Measure', kind: 'select', options: MEASURE_OPTIONS,
    visibleWhen: (c, a) => isDateX(c, a) && c.bucket !== 'none',
  },
  {
    key: 'yColumns', label: 'Y-Axis', kind: 'multi', source: 'numericColumns',
    visibleWhen: (c, a) => !(isDateX(c, a) && c.bucket !== 'none' && c.measure === 'count'),
  },
  { key: 'maxRows', label: 'Rows', kind: 'range' },
];
```

- Replace `lineLikeTransform` with:

```ts
function lineLikeTransform(
  rows: Row[],
  config: {
    xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number;
    bucket?: BucketUnit; measure?: Measure;
  }
): LineSeries[] {
  const filtered = applyFilter(rows, config.filter);
  const bucket = config.bucket ?? 'none';
  if (isDateColumn(filtered.map((r) => r[config.xColumn]))) {
    if (bucket === 'none') {
      return lineSeriesByDate(filtered, config.xColumn, config.yColumns, config.maxRows);
    }
    return bucketedDateSeries(
      filtered, config.xColumn, config.yColumns, bucket, config.measure ?? 'count', config.maxRows
    );
  }
  const sliced =
    filtered.length > config.maxRows ? filtered.slice(0, config.maxRows) : filtered;
  return lineChartDataGenerator(sliced, config.xColumn, config.yColumns);
}
```

(`BucketUnit`/`Measure` need importing into `chartRegistry.tsx` — add them to the `import type { ... } from '@/types'` list.)

- In both the `lineChart` and `areaChart` registry entries, set defaults and validate:

```ts
    defaults: (a, rowCount) => ({
      xColumn: a.lineChartXColumns[0] ?? '',
      yColumns: [],
      filter: {},
      maxRows: Math.floor(rowCount / 2),
      bucket: 'none',
      measure: 'count',
    }),
    validate: (c) =>
      c.xColumn !== '' &&
      (c.yColumns.length >= 1 || (c.bucket !== 'none' && c.measure === 'count')),
```

- [ ] **Step 5: Render `select` + honor `visibleWhen` in `ConfigModal`**

In `src/components/modals/ConfigModal.tsx`:

- In `buildConfig`, backfill defaults under `initialConfig` so editing a pre-C widget gets `bucket`/`measure`:

```ts
function buildConfig(
  type: ChartType,
  initialConfig: ChartConfig | undefined,
  analysis: DatasetAnalysis,
  rowCount: number
): ChartConfig {
  const def = chartRegistry[type];
  const base = { type, ...def.defaults(analysis, rowCount) } as ChartConfig;
  return initialConfig ? ({ ...base, ...initialConfig } as ChartConfig) : base;
}
```

- In the field map, skip fields hidden by `visibleWhen`:

```tsx
      {def.fields.map((field) =>
        field.visibleWhen && !field.visibleWhen(config as Record<string, unknown>, analysis) ? null : (
          <ConfigField
            key={field.key}
            field={field}
            analysis={analysis}
            rowCount={rowCount}
            config={config}
            setField={setField}
          />
        )
      )}
```

- In `ConfigField`, add the `select` branch (place it before the `source`-based kinds, since `select` has no `source`):

```tsx
  if (field.kind === 'select') {
    return (
      <div className="mb-2">
        <p className="font-medium mb-1">{field.label}</p>
        {(field.options ?? []).map((opt) => (
          <label key={opt.value} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={field.key}
              checked={c[field.key] === opt.value}
              onChange={() => setField(field.key, opt.value)}
            />
            {opt.label}
          </label>
        ))}
      </div>
    );
  }
```

- [ ] **Step 6: Run, typecheck, lint, commit**

```bash
npm run test -- --run src/charts/chartRegistry.test.ts
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```
Expected: the new goldens/validity tests pass; the existing B goldens (non-date, `bucket` absent) still pass (optional fields, `?? 'none'` keeps them on the B path); full suite green.

```bash
git add src/types/index.ts src/charts/chartRegistry.tsx src/charts/chartRegistry.test.ts src/components/modals/ConfigModal.tsx
git commit -m "Add bucket/measure options to line and area charts"
```

---

## Task 3: Integration test

**Files:**
- Modify: `src/test/integration.test.tsx`

- [ ] **Step 1: Write the integration test**

In `src/test/integration.test.tsx`, append (it already imports `render`, `screen`, `fireEvent`, `waitFor`, and has `renderDashboard`):

```tsx
describe('Integration: Line chart date bucketing', () => {
  it('reveals Bucket/Measure for a date X and creates a bucketed widget', async () => {
    const { container } = renderDashboard();
    const dated = [
      { when: '2026-01-05', amount: 10 },
      { when: '2026-02-20', amount: 20 },
      { when: '2026-03-25', amount: 30 },
    ];
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File([JSON.stringify(dated)], 'd.json', { type: 'application/json' })] },
    });

    await waitFor(() => expect(screen.getByText('Line Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Line Chart'));

    // X defaults to the date column 'when' -> Bucket appears; Measure hidden until a bucket is chosen.
    await waitFor(() => expect(screen.getByText('Bucket by')).toBeInTheDocument());
    expect(screen.queryByText('Measure')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Month'));
    await waitFor(() => expect(screen.getByText('Measure')).toBeInTheDocument());

    // Count is the default measure -> no Y column required -> Draw closes the modal.
    fireEvent.click(screen.getByText('Draw'));
    await waitFor(() => expect(screen.queryByText('Bucket by')).not.toBeInTheDocument());
  });
});
```

- [ ] **Step 2: Run, then full suite + build**

```bash
npm run test -- --run src/test/integration.test.tsx
npx tsc -b --noEmit
npm run lint
npm run test -- --run
npm run build
```
Expected: the new test passes (`getByLabelText('Month')` finds the radio via its wrapping label; the modal closes after Draw), full suite green, build clean (pre-existing chunk-size warning only).

- [ ] **Step 3: Commit**

```bash
git add src/test/integration.test.tsx
git commit -m "Test date bucketing through the line chart config modal"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** `select` field kind + `visibleWhen` (Task 2, ConfigModal Step 5) · `BucketUnit`/`Measure` types and optional `bucket`/`measure` config fields defaulting to none/count (Tasks 1 & 2) · `bucketedDateSeries` with UTC bucket-start, count(one series)/sum/avg(per Y), sort, earliest-N slice, drop-unparseable (Task 1) · the Bucket→Measure→Y-Axis visibility cascade (Task 2 fields) · relaxed validation for count-while-bucketing (Task 2) · backward-compat via optional fields + `?? 'none'`/`?? 'count'` in the transform + defaults backfill in `buildConfig` (Task 2) · tests for the transform, registry goldens (count + sum), validity, and an end-to-end modal-cascade integration test (Task 3).

**Placeholder scan:** none — every step has complete code and exact commands.

**Type consistency:** `BucketUnit`/`Measure` defined in `types` (Task 1) and imported by `dataAnalysis.ts` (Task 1) and `chartRegistry.tsx` (Task 2); `bucketedDateSeries(data, xColumn, yColumns, unit: Exclude<BucketUnit,'none'>, measure, maxRows)` signature matches its call in `lineLikeTransform` (narrowed by `if (bucket === 'none') ... else`); `FieldDescriptor.visibleWhen`/`options` are read in `ConfigModal` exactly as declared; `BUCKET_OPTIONS`/`MEASURE_OPTIONS` values are the `BucketUnit`/`Measure` string literals; optional config fields mean existing B test literals (without `bucket`/`measure`) still compile. With no type-checked lint rules enabled, `config.bucket ?? 'none'` is lint-clean.

**Known residuals (per spec):** month/year bucket ticks show the bucket's first day; no Week/Quarter/Hour or median/min/max; `makeName` unchanged; switching X to non-date with a leftover count+bucket and no Y renders empty (non-crashing).
