# More Chart Types Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Donut, Treemap, Histogram, and Bubble chart types via the existing chart registry.

**Architecture:** Each chart is one self-contained registry addition — a `WidgetConfig` variant, a `CHART_TYPES` member, a transform, a chart component, and a `chartRegistry` entry — landing together (the registry `{ [T in ChartType]: ChartDef<T> }` won't compile if a `CHART_TYPES` member lacks its entry). Donut/Treemap reuse the existing `findRow` + `FrequencyDatum[]`; Histogram adds a binning transform (also `FrequencyDatum[]`); Bubble adds a `bubbleData` transform and a new `BubbleDatum[]` data shape. The renderer, modal, sidebar, and persistence are all generic and need no changes.

**Tech Stack:** React 19, TypeScript (strict; `noUncheckedIndexedAccess` is NOT enabled), Recharts 3, Vitest. Spec: `docs/superpowers/specs/2026-06-14-more-charts-design.md`.

---

## File Structure

**New files:** `src/components/charts/{DonutChart,TreemapChart,HistogramChart,BubbleChart}.tsx`.

**Modified files:** `src/types/index.ts` (4 `WidgetConfig` variants, 4 `CHART_TYPES` members, `BubbleDatum` + `ChartData` member), `src/utils/dataAnalysis.ts` (`histogramData`, `bubbleData`), `src/charts/chartRegistry.tsx` (4 entries + imports), `src/utils/dataAnalysis.test.ts` + `src/charts/chartRegistry.test.ts` + `src/test/integration.test.tsx` (tests).

**Task order:** 1 Donut → 2 Treemap → 3 Histogram → 4 Bubble. Each task adds one chart end-to-end and ends green.

**Verification commands:** `npx tsc -b --noEmit` · `npm run lint` · `npm run test -- --run` (single file: append the path).

**Registry-entry reference (existing pattern, from `chartRegistry.tsx`):** entries are object literals with `type`, `label`, `transform`, `Component: ({ data }) => <X data={data as Shape} />`, `fields: FieldDescriptor[]`, `defaults`, `validate`, `makeName`. The `chartRegistry` object is `{ [T in ChartType]: ChartDef<T> }` — add each new entry inside it.

---

## Task 1: Donut

**Files:**
- Modify: `src/types/index.ts`
- Create: `src/components/charts/DonutChart.tsx`
- Modify: `src/charts/chartRegistry.tsx`
- Test: `src/charts/chartRegistry.test.ts`

- [ ] **Step 1: Add the type + CHART_TYPES member**

In `src/types/index.ts`:
- Add `'donut',` as a new element of the `CHART_TYPES` array (before the closing `] as const;`).
- Add this variant to the `WidgetConfig` union, immediately after the `boxPlotChart` variant (i.e. before the `note` variant):

```ts
  | { type: 'donut'; column: string }
```

- [ ] **Step 2: Create `DonutChart`**

Create `src/components/charts/DonutChart.tsx`:

```tsx
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { FrequencyDatum } from '@/types';
import { toRechartsPie } from '@/utils/chartDataTransformers';

const COLORS = [
  '#8884d8', '#82ca9d', '#ffc658', '#ff7300',
  '#0088FE', '#00C49F', '#FFBB28', '#FF8042',
  '#a4de6c', '#d0ed57',
];

interface Props {
  data: FrequencyDatum[];
}

export default function DonutChart({ data }: Props) {
  const chartData = toRechartsPie(data);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={chartData}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius="45%"
          outerRadius="70%"
          label={false}
        >
          {chartData.map((_, idx) => (
            <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}
```

- [ ] **Step 3: Add the registry entry**

In `src/charts/chartRegistry.tsx`:
- Add the import (with the other chart-component imports): `import DonutChart from '@/components/charts/DonutChart';`
- Add this entry inside the `chartRegistry` object (e.g. after the `boxPlotChart` entry):

```tsx
  donut: {
    type: 'donut',
    label: 'Donut',
    transform: (rows, c) => findRow(rows, c.column),
    Component: ({ data }) => <DonutChart data={data as FrequencyDatum[]} />,
    fields: [{ key: 'column', label: 'Column', kind: 'single', source: 'barPieColumns' }],
    defaults: (a) => ({ column: a.barPieColumns[0] ?? '' }),
    validate: (c) => c.column !== '',
    makeName: (c) => `Donut Chart for ${c.column}`,
  },
```

- [ ] **Step 4: Add a golden test**

In `src/charts/chartRegistry.test.ts`, inside the `describe('deriveChartData ...')` block, add:

```ts
  it('donut produces frequency data', () => {
    const data = deriveChartData(sampleData, { type: 'donut', column: 'gender' });
    expect(data).toEqual([
      { key: 'F', value: 2 },
      { key: 'M', value: 2 },
    ]);
  });
```

- [ ] **Step 5: Verify all gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS (the registry integrity test now also covers `donut` automatically).

```bash
git add -A
git commit -m "Add donut chart type"
```

---

## Task 2: Treemap

**Files:**
- Modify: `src/types/index.ts`
- Create: `src/components/charts/TreemapChart.tsx`
- Modify: `src/charts/chartRegistry.tsx`
- Test: `src/charts/chartRegistry.test.ts`

- [ ] **Step 1: Add the type + CHART_TYPES member**

In `src/types/index.ts`:
- Add `'treemap',` to the `CHART_TYPES` array (before `] as const;`).
- Add to the `WidgetConfig` union (before the `note` variant):

```ts
  | { type: 'treemap'; column: string }
```

- [ ] **Step 2: Create `TreemapChart`**

Create `src/components/charts/TreemapChart.tsx`:

```tsx
import { Treemap, Tooltip, ResponsiveContainer } from 'recharts';
import type { FrequencyDatum } from '@/types';
import { toRechartsBar } from '@/utils/chartDataTransformers';

interface Props {
  data: FrequencyDatum[];
}

export default function TreemapChart({ data }: Props) {
  const chartData = toRechartsBar(data); // [{ name, value }]

  return (
    <ResponsiveContainer width="100%" height="100%">
      <Treemap
        data={chartData}
        dataKey="value"
        nameKey="name"
        aspectRatio={4 / 3}
        stroke="#fff"
        fill="#8884d8"
      >
        <Tooltip />
      </Treemap>
    </ResponsiveContainer>
  );
}
```

- [ ] **Step 3: Add the registry entry**

In `src/charts/chartRegistry.tsx`:
- Add import: `import TreemapChart from '@/components/charts/TreemapChart';`
- Add entry inside `chartRegistry` (after the `donut` entry):

```tsx
  treemap: {
    type: 'treemap',
    label: 'Treemap',
    transform: (rows, c) => findRow(rows, c.column),
    Component: ({ data }) => <TreemapChart data={data as FrequencyDatum[]} />,
    fields: [{ key: 'column', label: 'Column', kind: 'single', source: 'barPieColumns' }],
    defaults: (a) => ({ column: a.barPieColumns[0] ?? '' }),
    validate: (c) => c.column !== '',
    makeName: (c) => `Treemap of ${c.column}`,
  },
```

- [ ] **Step 4: Add a golden test**

In `src/charts/chartRegistry.test.ts`, inside the `describe('deriveChartData ...')` block, add:

```ts
  it('treemap produces frequency data', () => {
    const data = deriveChartData(sampleData, { type: 'treemap', column: 'city' });
    expect(data).toEqual([
      { key: 'Helsinki', value: 2 },
      { key: 'Espoo', value: 2 },
    ]);
  });
```

- [ ] **Step 5: Verify all gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS.

```bash
git add -A
git commit -m "Add treemap chart type"
```

---

## Task 3: Histogram

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/utils/dataAnalysis.ts`
- Test: `src/utils/dataAnalysis.test.ts`
- Create: `src/components/charts/HistogramChart.tsx`
- Modify: `src/charts/chartRegistry.tsx`
- Test: `src/charts/chartRegistry.test.ts`
- Test: `src/test/integration.test.tsx`

- [ ] **Step 1: Write the failing transform test**

In `src/utils/dataAnalysis.test.ts`, add `histogramData` to the import from `./dataAnalysis`, and append:

```ts
describe('histogramData', () => {
  it('bins values into equal-width buckets, including empty ones', () => {
    const rows = [0, 1, 2, 9, 10].map((v) => ({ x: v }));
    const result = histogramData(rows, 'x', 5);
    expect(result).toHaveLength(5);
    expect(result.map((d) => d.value)).toEqual([2, 1, 0, 0, 2]);
    expect(result[0].key).toBe('0 to 2');
    expect(result[4].key).toBe('8 to 10');
  });

  it('returns a single bucket when all values are equal', () => {
    const rows = [{ x: 5 }, { x: 5 }, { x: 5 }];
    expect(histogramData(rows, 'x', 5)).toEqual([{ key: '5', value: 3 }]);
  });

  it('drops non-numeric values and returns [] when none remain', () => {
    expect(histogramData([{ x: 'a' }, { x: 'b' }], 'x', 5)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: FAIL — `histogramData is not a function`.

- [ ] **Step 3: Implement `histogramData`**

Append to `src/utils/dataAnalysis.ts` (the `FrequencyDatum` type is already imported at the top of the file):

```ts
/**
 * Bin a numeric column into `bins` equal-width buckets, returning the count per
 * bucket (including empty buckets) as frequency data. The maximum value falls in
 * the last bucket; all-equal values collapse to a single bucket.
 */
export function histogramData(
  data: Record<string, unknown>[],
  column: string,
  bins: number
): FrequencyDatum[] {
  const values = data.map((row) => Number(row[column])).filter((v) => !isNaN(v));
  if (values.length === 0) return [];

  let min = values[0];
  let max = values[0];
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }

  const fmt = (n: number) => String(Number(n.toFixed(2)));
  if (min === max) {
    return [{ key: fmt(min), value: values.length }];
  }

  const width = (max - min) / bins;
  const counts = new Array<number>(bins).fill(0);
  for (const v of values) {
    const idx = v === max ? bins - 1 : Math.floor((v - min) / width);
    counts[idx] += 1;
  }

  return counts.map((count, i) => ({
    key: `${fmt(min + i * width)} to ${fmt(min + (i + 1) * width)}`,
    value: count,
  }));
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: PASS.

- [ ] **Step 5: Add the type + CHART_TYPES member**

In `src/types/index.ts`:
- Add `'histogram',` to the `CHART_TYPES` array (before `] as const;`).
- Add to the `WidgetConfig` union (before the `note` variant):

```ts
  | { type: 'histogram'; column: string; bins: number }
```

- [ ] **Step 6: Create `HistogramChart`**

Create `src/components/charts/HistogramChart.tsx`:

```tsx
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import type { FrequencyDatum } from '@/types';
import { toRechartsBar } from '@/utils/chartDataTransformers';

interface Props {
  data: FrequencyDatum[];
}

export default function HistogramChart({ data }: Props) {
  const chartData = toRechartsBar(data);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={chartData} margin={{ top: 10, right: 20, bottom: 40, left: 55 }} barCategoryGap={1}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" angle={-30} textAnchor="end" fontSize={11} />
        <YAxis allowDecimals={false} />
        <Tooltip />
        <Bar dataKey="value" fill="#8884d8" />
      </BarChart>
    </ResponsiveContainer>
  );
}
```

- [ ] **Step 7: Add the registry entry**

In `src/charts/chartRegistry.tsx`:
- Add `histogramData` to the import from `@/utils/dataAnalysis`.
- Add import: `import HistogramChart from '@/components/charts/HistogramChart';`
- Add entry inside `chartRegistry` (after the `treemap` entry):

```tsx
  histogram: {
    type: 'histogram',
    label: 'Histogram',
    transform: (rows, c) => histogramData(rows, c.column, c.bins),
    Component: ({ data }) => <HistogramChart data={data as FrequencyDatum[]} />,
    fields: [{ key: 'column', label: 'Numeric column', kind: 'single', source: 'numericColumns' }],
    defaults: (a) => ({ column: a.numericColumns[0] ?? '', bins: 10 }),
    validate: (c) => c.column !== '',
    makeName: (c) => `Histogram of ${c.column}`,
  },
```

- [ ] **Step 8: Add a registry golden test + an integration test**

In `src/charts/chartRegistry.test.ts`, inside `describe('deriveChartData ...')`, add:

```ts
  it('histogram bins a numeric column', () => {
    const data = deriveChartData(sampleData, { type: 'histogram', column: 'age', bins: 2 });
    // ages 30, 25, 35, 28 -> min 25, max 35, width 5: [25,30) and [30,35]
    expect(data).toEqual([
      { key: '25 to 30', value: 2 },
      { key: '30 to 35', value: 2 },
    ]);
  });
```

In `src/test/integration.test.tsx`, append:

```tsx
describe('Integration: Histogram chart', () => {
  it('creates a histogram widget from a numeric column', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Histogram')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Histogram'));

    await waitFor(() => expect(screen.getByText('Histogram settings')).toBeInTheDocument());
    fireEvent.click(screen.getByText('age').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => expect(screen.getByText('Histogram of age')).toBeInTheDocument());
  });
});
```

- [ ] **Step 9: Verify all gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS.

```bash
git add -A
git commit -m "Add histogram chart type"
```

---

## Task 4: Bubble

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/utils/dataAnalysis.ts`
- Test: `src/utils/dataAnalysis.test.ts`
- Create: `src/components/charts/BubbleChart.tsx`
- Modify: `src/charts/chartRegistry.tsx`
- Test: `src/charts/chartRegistry.test.ts`

- [ ] **Step 1: Add the `BubbleDatum` type, config variant, and CHART_TYPES member**

In `src/types/index.ts`:
- Add the `BubbleDatum` interface (next to `ScatterDatum`):

```ts
export interface BubbleDatum {
  x: number;
  y: number;
  z: number;
}
```

- Add `BubbleDatum[]` to the `ChartData` union (add `  | BubbleDatum[]` to the union).
- Add `'bubble',` to the `CHART_TYPES` array (before `] as const;`).
- Add to the `WidgetConfig` union (before the `note` variant):

```ts
  | { type: 'bubble'; xColumn: string; yColumn: string; sizeColumn: string }
```

- [ ] **Step 2: Write the failing transform test**

In `src/utils/dataAnalysis.test.ts`, add `bubbleData` to the import, and append:

```ts
describe('bubbleData', () => {
  it('maps three numeric columns to x/y/z and drops rows with a non-numeric value', () => {
    const rows = [
      { a: 1, b: 2, c: 3 },
      { a: 4, b: 5, c: 'x' },
      { a: 6, b: 7, c: 8 },
    ];
    expect(bubbleData(rows, 'a', 'b', 'c')).toEqual([
      { x: 1, y: 2, z: 3 },
      { x: 6, y: 7, z: 8 },
    ]);
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: FAIL — `bubbleData is not a function`.

- [ ] **Step 4: Implement `bubbleData`**

In `src/utils/dataAnalysis.ts`, add `BubbleDatum` to the `import type { ... } from '@/types'` at the top, then append:

```ts
/**
 * Build bubble-chart data from three numeric columns (x, y, and point size).
 * Rows where any of the three is non-numeric are dropped.
 */
export function bubbleData(
  data: Record<string, unknown>[],
  xColumn: string,
  yColumn: string,
  sizeColumn: string
): BubbleDatum[] {
  return data
    .map((row) => ({
      x: Number(row[xColumn]),
      y: Number(row[yColumn]),
      z: Number(row[sizeColumn]),
    }))
    .filter((d) => !isNaN(d.x) && !isNaN(d.y) && !isNaN(d.z));
}
```

- [ ] **Step 5: Run it to verify it passes**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: PASS.

- [ ] **Step 6: Create `BubbleChart`**

Create `src/components/charts/BubbleChart.tsx`:

```tsx
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import type { BubbleDatum } from '@/types';

interface Props {
  data: BubbleDatum[];
}

export default function BubbleChart({ data }: Props) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ top: 20, right: 20, bottom: 40, left: 55 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis type="number" dataKey="x" name="X" fontSize={12} />
        <YAxis type="number" dataKey="y" name="Y" />
        <ZAxis type="number" dataKey="z" range={[60, 400]} name="Size" />
        <Tooltip cursor={{ strokeDasharray: '3 3' }} />
        <Scatter data={data} fill="#8884d8" />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
```

- [ ] **Step 7: Add the registry entry**

In `src/charts/chartRegistry.tsx`:
- Add `bubbleData` to the import from `@/utils/dataAnalysis`.
- Add `BubbleDatum` to the `import type { ... } from '@/types'`.
- Add import: `import BubbleChart from '@/components/charts/BubbleChart';`
- Add entry inside `chartRegistry` (after the `histogram` entry):

```tsx
  bubble: {
    type: 'bubble',
    label: 'Bubble',
    transform: (rows, c) => bubbleData(rows, c.xColumn, c.yColumn, c.sizeColumn),
    Component: ({ data }) => <BubbleChart data={data as BubbleDatum[]} />,
    fields: [
      { key: 'xColumn', label: 'X Axis (numeric)', kind: 'single', source: 'numericColumns' },
      { key: 'yColumn', label: 'Y Axis (numeric)', kind: 'single', source: 'numericColumns' },
      { key: 'sizeColumn', label: 'Size (numeric)', kind: 'single', source: 'numericColumns' },
    ],
    defaults: (a) => ({
      xColumn: a.numericColumns[0] ?? '',
      yColumn: a.numericColumns[1] ?? '',
      sizeColumn: a.numericColumns[2] ?? '',
    }),
    validate: (c) => c.xColumn !== '' && c.yColumn !== '' && c.sizeColumn !== '',
    makeName: (c) => `Bubble: ${c.xColumn} vs ${c.yColumn}`,
  },
```

- [ ] **Step 8: Add a golden test**

In `src/charts/chartRegistry.test.ts`, inside `describe('deriveChartData ...')`, add:

```ts
  it('bubble maps three numeric columns to x/y/z', () => {
    const data = deriveChartData(sampleData, {
      type: 'bubble',
      xColumn: 'age',
      yColumn: 'score',
      sizeColumn: 'age',
    });
    expect(data).toEqual([
      { x: 30, y: 90, z: 30 },
      { x: 25, y: 85, z: 25 },
      { x: 35, y: 92, z: 35 },
      { x: 28, y: 78, z: 28 },
    ]);
  });
```

- [ ] **Step 9: Verify all gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS.

```bash
git add -A
git commit -m "Add bubble chart type"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** Donut (Task 1: reuses `findRow`/`FrequencyDatum`, hollow Pie) · Treemap (Task 2: `findRow`, Recharts `Treemap` with `dataKey="value"`/`nameKey="name"`) · Histogram (Task 3: new `histogramData` binning incl. empty buckets + all-equal + empty edge cases, fixed `bins:10` default, no UI control, BarChart) · Bubble (Task 4: new `bubbleData`, new `BubbleDatum[]` `ChartData` member, `ScatterChart`+`ZAxis`) · each is one registry entry that the generic sidebar/modal/persistence pick up · transform golden tests + registry deriveChartData goldens + one histogram integration test · edge cases (empty data, all-equal histogram, NaN-row drop) covered.

**Placeholder scan:** none — every step shows complete code and exact commands. The CHART_TYPES/WidgetConfig insertions are described as precise additions against stable anchors (`] as const;`, the `note` variant).

**Type consistency:** new `CHART_TYPES` members (`donut`/`treemap`/`histogram`/`bubble`) each get a matching `WidgetConfig` variant and a `chartRegistry` entry in the same task (so the mapped type stays complete and tsc never breaks at a task boundary); `histogramData`/`bubbleData` signatures match their registry call sites; `BubbleDatum` is added to `ChartData` and consumed by the registry cast + `BubbleChart`; the `chartRegistry.test.ts` `sampleData` (Alice/Bob/Carol/Dave with `age`/`city`/`gender`/`score`) backs every golden assertion.

**Known residual:** histogram `bins` is fixed at 10 via `defaults` with no `ConfigModal` control (deferred by design). Recharts chart components aren't render-tested in jsdom (consistent with the existing 10 chart components); wiring is covered by the registry integrity test, deriveChartData goldens, and the histogram integration test.
</content>
