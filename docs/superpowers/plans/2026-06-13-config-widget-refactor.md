# Config-based Widget Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make widgets store a chart *config* (recipe) instead of baked `ChartData`, derive data at render time through a chart registry, collapse the 9 chart modals into one generic `ConfigModal`, and add an edit-widget feature.

**Architecture:** A discriminated-union `WidgetConfig` (keyed by chart `type`) replaces `Widget.data`. A `chartRegistry` maps each `ChartType` to its transform, chart component, modal field descriptors, defaults, validator, and name builder. `deriveChartData(rows, config)` runs the transform; `useWidgetData` memoizes it against the loaded dataset. Existing pure transforms in `dataAnalysis.ts` are reused via thin adapters — their signatures are unchanged; two small helpers (`applyFilter`, `boxPlotData`) are extracted from the old line/box-plot modals.

**Tech Stack:** React 19, TypeScript 5.9 (strict, `noUncheckedIndexedAccess`), Vite, Recharts, react-grid-layout, Vitest + Testing Library. Spec: `docs/superpowers/specs/2026-06-13-config-widget-refactor-design.md`.

---

## File Structure

**New files**
- `src/charts/chartRegistry.tsx` — registry types + the 10 entries + `deriveChartData`.
- `src/hooks/useWidgetData.ts` — memoized `deriveChartData` against context data.
- `src/components/modals/ConfigModal.tsx` — single generic config modal (add + edit).

**Modified files**
- `src/types/index.ts` — `CHART_TYPES` const, `ChartType` derived from it, `WidgetConfig` union, `Widget` shape, `DashboardAction` (`UPDATE_WIDGET`); remove `LegacyChartType`.
- `src/utils/dataAnalysis.ts` — add `applyFilter`, `boxPlotData`.
- `src/context/DashboardContext.tsx` — `addWidget(config)`, `updateWidget(id, config)`, `UPDATE_WIDGET` reducer case.
- `src/components/charts/ChartRenderer.tsx` — registry-driven, no switch.
- `src/components/layout/Sidebar.tsx` — one `onOpenChart(type)` prop, registry-driven menu.
- `src/components/dashboard/DashboardPage.tsx` — single modal state, one `ConfigModal`.
- `src/components/dashboard/WidgetCard.tsx` — edit button.
- `src/components/dashboard/DashboardGrid.tsx` — thread `onEditWidget`.
- `src/utils/sessionStorageHelper.ts` — validate widgets, drop legacy, remove migration.
- `src/test/integration.test.tsx` — rewrite chart-creation tests for the new flow.

**Deleted files** (Phase B)
- `src/components/modals/{LineChartModal,AreaChartModal,PieBarModal,MultiBarChartModal,StackedBarChartModal,HorizontalBarModal,BoxPlotModal,ScatterPlotModal,RadarChartModal}.tsx`

**Commit boundaries:** Phase A is additive — `tsc`/tests stay green after every task. Phase B is one atomic commit (the type flip breaks every consumer at once; it is green only when the whole flip lands). Phase C (edit) is a second green commit.

**Verification commands** (run from repo root):
- Types: `npx tsc -b --noEmit`
- Lint: `npm run lint`
- Tests: `npm run test -- --run` (Vitest single run)

---

## Phase A — Additive foundation (registry, helpers, hook)

### Task 1: Add `CHART_TYPES`, `WidgetConfig`, and field descriptor types

**Files:**
- Modify: `src/types/index.ts`

- [ ] **Step 1: Replace the `ChartType`/`LegacyChartType` block with a runtime const + union**

In `src/types/index.ts`, replace lines 1–14 (the `ChartType` and `LegacyChartType` definitions) with:

```ts
export const CHART_TYPES = [
  'lineChart',
  'areaChart',
  'pieChart',
  'discreteBarChart',
  'horizontalBarChart',
  'multiBarChart',
  'stackedBarChart',
  'scatterPlot',
  'radarChart',
  'boxPlotChart',
] as const;

export type ChartType = (typeof CHART_TYPES)[number];
```

(The 10 members are identical to the old union, so existing code keeps compiling. `LegacyChartType` is removed — its only consumer is rewritten in Phase B.)

- [ ] **Step 2: Add the `WidgetConfig` union** below the existing `RadarDatum` interface (after the current line ~53):

```ts
export type WidgetConfig =
  | { type: 'lineChart'; xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number }
  | { type: 'areaChart'; xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number }
  | { type: 'pieChart'; column: string }
  | { type: 'discreteBarChart'; column: string }
  | { type: 'horizontalBarChart'; column: string }
  | { type: 'multiBarChart'; xField: string; yField: string; numericField: string | null }
  | { type: 'stackedBarChart'; xField: string; yField: string; numericField: string | null }
  | { type: 'scatterPlot'; xColumn: string; yColumn: string }
  | { type: 'radarChart'; numericColumns: string[]; groupColumn: string | null }
  | { type: 'boxPlotChart'; numericColumns: string[] };
```

> Do NOT change the `Widget` interface yet — that happens in Phase B. Leaving `Widget` as `{ id; name; type; data }` keeps the tree green.

- [ ] **Step 3: Verify types compile**

Run: `npx tsc -b --noEmit`
Expected: PASS (no errors).

- [ ] **Step 4: Commit**

```bash
git add src/types/index.ts
git commit -m "Add CHART_TYPES const and WidgetConfig union"
```

---

### Task 2: Extract `applyFilter` and `boxPlotData` helpers

**Files:**
- Modify: `src/utils/dataAnalysis.ts`
- Test: `src/utils/dataAnalysis.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `src/utils/dataAnalysis.test.ts` (and add `applyFilter, boxPlotData` to the import on line 2–9):

```ts
describe('applyFilter', () => {
  it('returns all rows when the filter is empty', () => {
    expect(applyFilter(sampleData, {})).toHaveLength(sampleData.length);
  });

  it('keeps only rows matching a string value', () => {
    const result = applyFilter(sampleData, { city: 'Helsinki' });
    expect(result).toHaveLength(3);
    expect(result.every((r) => r.city === 'Helsinki')).toBe(true);
  });

  it('coerces numeric values when matching', () => {
    const result = applyFilter(sampleData, { age: 30 });
    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe('Alice');
  });

  it('ignores empty-string filter entries', () => {
    expect(applyFilter(sampleData, { city: '' })).toHaveLength(sampleData.length);
  });
});

describe('boxPlotData', () => {
  it('builds one quartile datum per numeric column', () => {
    const result = boxPlotData(sampleData, ['age', 'score']);
    expect(result.map((d) => d.label)).toEqual(['age', 'score']);
    expect(result[0]?.values.Q2).toBeDefined();
  });

  it('drops non-numeric values before computing quartiles', () => {
    const rows = [{ x: 1 }, { x: 'nope' }, { x: 3 }, { x: 2 }];
    const result = boxPlotData(rows, ['x']);
    expect(result[0]?.values.Q2).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: FAIL with "applyFilter is not a function" / "boxPlotData is not a function".

- [ ] **Step 3: Implement the helpers**

Append to `src/utils/dataAnalysis.ts`:

```ts
/**
 * Filter rows by an equality map. Values are compared as strings so numeric
 * and string columns both match. Empty/undefined filter entries are ignored.
 */
export function applyFilter(
  data: Record<string, unknown>[],
  filter: Record<string, unknown>
): Record<string, unknown>[] {
  const entries = Object.entries(filter).filter(
    ([, v]) => v !== undefined && v !== ''
  );
  if (entries.length === 0) return data;
  return data.filter((row) =>
    entries.every(([key, value]) => String(row[key]) === String(value))
  );
}

/**
 * Build box-plot quartile data for each selected numeric column.
 */
export function boxPlotData(
  data: Record<string, unknown>[],
  numericColumns: string[]
): BoxPlotDatum[] {
  return numericColumns.map((col) => {
    const values = data
      .map((row) => Number(row[col]))
      .filter((v) => !isNaN(v))
      .sort((a, b) => a - b);
    return getQuartiles(values, col);
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: PASS (all describe blocks green).

- [ ] **Step 5: Commit**

```bash
git add src/utils/dataAnalysis.ts src/utils/dataAnalysis.test.ts
git commit -m "Add applyFilter and boxPlotData transform helpers"
```

---

### Task 3: Build the chart registry and `deriveChartData`

**Files:**
- Create: `src/charts/chartRegistry.tsx`
- Test: `src/charts/chartRegistry.test.ts`

- [ ] **Step 1: Write the registry**

Create `src/charts/chartRegistry.tsx`:

```tsx
import type { ComponentType } from 'react';
import type {
  ChartType,
  WidgetConfig,
  ChartData,
  DatasetAnalysis,
  LineSeries,
  MultiBarSeries,
  FrequencyDatum,
  ScatterDatum,
  RadarDatum,
  BoxPlotDatum,
} from '@/types';
import {
  findRow,
  wrapData,
  nestMultiBarGraphData,
  lineChartDataGenerator,
  radarChartDataGenerator,
  scatterPlotDataGenerator,
  applyFilter,
  boxPlotData,
} from '@/utils/dataAnalysis';
import DiscreteBarChart from '@/components/charts/DiscreteBarChart';
import PieChartWidget from '@/components/charts/PieChartWidget';
import MultiBarChart from '@/components/charts/MultiBarChart';
import LineChartWidget from '@/components/charts/LineChartWidget';
import BoxPlotChart from '@/components/charts/BoxPlotChart';
import AreaChartWidget from '@/components/charts/AreaChartWidget';
import ScatterPlotWidget from '@/components/charts/ScatterPlotWidget';
import HorizontalBarChart from '@/components/charts/HorizontalBarChart';
import RadarChartWidget from '@/components/charts/RadarChartWidget';
import StackedBarChart from '@/components/charts/StackedBarChart';

export type Row = Record<string, unknown>;
type ConfigOf<T extends ChartType> = Extract<WidgetConfig, { type: T }>;

export type FieldKind = 'single' | 'multi' | 'optional-single' | 'filter' | 'range';
export type AnalysisListKey =
  | 'numericColumns'
  | 'barPieColumns'
  | 'lineChartXColumns'
  | 'lineFilterColumns';

export interface FieldDescriptor {
  key: string;
  label: string;
  kind: FieldKind;
  source?: AnalysisListKey;
  min?: number;
  excludes?: string;
}

export interface ChartDef<T extends ChartType> {
  type: T;
  label: string;
  transform: (rows: Row[], config: ConfigOf<T>) => ChartData;
  Component: ComponentType<{ data: ChartData }>;
  fields: FieldDescriptor[];
  defaults: (analysis: DatasetAnalysis, rowCount: number) => Omit<ConfigOf<T>, 'type'>;
  validate: (config: ConfigOf<T>) => boolean;
  makeName: (config: ConfigOf<T>) => string;
}

const lineLikeFields: FieldDescriptor[] = [
  { key: 'filter', label: 'Filters', kind: 'filter', source: 'lineFilterColumns' },
  { key: 'xColumn', label: 'X-Axis', kind: 'single', source: 'lineChartXColumns' },
  { key: 'yColumns', label: 'Y-Axis', kind: 'multi', source: 'numericColumns', min: 1 },
  { key: 'maxRows', label: 'Rows', kind: 'range' },
];

function lineLikeTransform(
  rows: Row[],
  config: { xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number }
): LineSeries[] {
  const filtered = applyFilter(rows, config.filter);
  const sliced =
    filtered.length > config.maxRows ? filtered.slice(0, config.maxRows) : filtered;
  return lineChartDataGenerator(sliced, config.xColumn, config.yColumns);
}

export const chartRegistry: { [T in ChartType]: ChartDef<T> } = {
  lineChart: {
    type: 'lineChart',
    label: 'Line Chart',
    transform: (rows, c) => lineLikeTransform(rows, c),
    Component: ({ data }) => <LineChartWidget data={data as LineSeries[]} />,
    fields: lineLikeFields,
    defaults: (a, rowCount) => ({
      xColumn: a.lineChartXColumns[0] ?? '',
      yColumns: [],
      filter: {},
      maxRows: Math.floor(rowCount / 2),
    }),
    validate: (c) => c.xColumn !== '' && c.yColumns.length >= 1,
    makeName: () => 'Line Chart',
  },
  areaChart: {
    type: 'areaChart',
    label: 'Area Chart',
    transform: (rows, c) => lineLikeTransform(rows, c),
    Component: ({ data }) => <AreaChartWidget data={data as LineSeries[]} />,
    fields: lineLikeFields,
    defaults: (a, rowCount) => ({
      xColumn: a.lineChartXColumns[0] ?? '',
      yColumns: [],
      filter: {},
      maxRows: Math.floor(rowCount / 2),
    }),
    validate: (c) => c.xColumn !== '' && c.yColumns.length >= 1,
    makeName: () => 'Area Chart',
  },
  pieChart: {
    type: 'pieChart',
    label: 'Pie Chart',
    transform: (rows, c) => findRow(rows, c.column),
    Component: ({ data }) => <PieChartWidget data={data as FrequencyDatum[]} />,
    fields: [{ key: 'column', label: 'Column', kind: 'single', source: 'barPieColumns' }],
    defaults: (a) => ({ column: a.barPieColumns[0] ?? '' }),
    validate: (c) => c.column !== '',
    makeName: (c) => `Pie Chart for ${c.column}`,
  },
  discreteBarChart: {
    type: 'discreteBarChart',
    label: 'Bar Chart',
    transform: (rows, c) => wrapData(findRow(rows, c.column)),
    Component: ({ data }) => <DiscreteBarChart data={data as FrequencyDatum[][]} />,
    fields: [{ key: 'column', label: 'Column', kind: 'single', source: 'barPieColumns' }],
    defaults: (a) => ({ column: a.barPieColumns[0] ?? '' }),
    validate: (c) => c.column !== '',
    makeName: (c) => `Bar Chart for ${c.column}`,
  },
  horizontalBarChart: {
    type: 'horizontalBarChart',
    label: 'Horizontal Bar',
    transform: (rows, c) => wrapData(findRow(rows, c.column)),
    Component: ({ data }) => <HorizontalBarChart data={data as FrequencyDatum[][]} />,
    fields: [{ key: 'column', label: 'Column', kind: 'single', source: 'barPieColumns' }],
    defaults: (a) => ({ column: a.barPieColumns[0] ?? '' }),
    validate: (c) => c.column !== '',
    makeName: (c) => `Horizontal Bar for ${c.column}`,
  },
  multiBarChart: {
    type: 'multiBarChart',
    label: 'Multi Bar',
    transform: (rows, c) => nestMultiBarGraphData(rows, c.xField, c.yField, c.numericField),
    Component: ({ data }) => <MultiBarChart data={data as MultiBarSeries[]} />,
    fields: [
      { key: 'xField', label: 'First item (X)', kind: 'single', source: 'barPieColumns' },
      { key: 'yField', label: 'Compare with (Y)', kind: 'single', source: 'barPieColumns', excludes: 'xField' },
      { key: 'numericField', label: 'Sum total (optional)', kind: 'optional-single', source: 'numericColumns' },
    ],
    defaults: (a) => ({
      xField: a.barPieColumns[0] ?? '',
      yField: a.barPieColumns[1] ?? '',
      numericField: null,
    }),
    validate: (c) => c.xField !== '' && c.yField !== '' && c.xField !== c.yField,
    makeName: (c) => `${c.xField} vs ${c.yField}`,
  },
  stackedBarChart: {
    type: 'stackedBarChart',
    label: 'Stacked Bar',
    transform: (rows, c) => nestMultiBarGraphData(rows, c.xField, c.yField, c.numericField),
    Component: ({ data }) => <StackedBarChart data={data as MultiBarSeries[]} />,
    fields: [
      { key: 'xField', label: 'First item (X)', kind: 'single', source: 'barPieColumns' },
      { key: 'yField', label: 'Compare with (Y)', kind: 'single', source: 'barPieColumns', excludes: 'xField' },
      { key: 'numericField', label: 'Sum total (optional)', kind: 'optional-single', source: 'numericColumns' },
    ],
    defaults: (a) => ({
      xField: a.barPieColumns[0] ?? '',
      yField: a.barPieColumns[1] ?? '',
      numericField: null,
    }),
    validate: (c) => c.xField !== '' && c.yField !== '' && c.xField !== c.yField,
    makeName: (c) => `Stacked: ${c.xField} vs ${c.yField}`,
  },
  scatterPlot: {
    type: 'scatterPlot',
    label: 'Scatter Plot',
    transform: (rows, c) => scatterPlotDataGenerator(rows, c.xColumn, c.yColumn),
    Component: ({ data }) => <ScatterPlotWidget data={data as ScatterDatum[]} />,
    fields: [
      { key: 'xColumn', label: 'X Axis (numeric)', kind: 'single', source: 'numericColumns' },
      { key: 'yColumn', label: 'Y Axis (numeric)', kind: 'single', source: 'numericColumns' },
    ],
    defaults: (a) => ({
      xColumn: a.numericColumns[0] ?? '',
      yColumn: a.numericColumns[1] ?? '',
    }),
    validate: (c) => c.xColumn !== '' && c.yColumn !== '',
    makeName: (c) => `${c.xColumn} vs ${c.yColumn}`,
  },
  radarChart: {
    type: 'radarChart',
    label: 'Radar Chart',
    transform: (rows, c) => radarChartDataGenerator(rows, c.numericColumns, c.groupColumn),
    Component: ({ data }) => <RadarChartWidget data={data as RadarDatum[]} />,
    fields: [
      { key: 'numericColumns', label: 'Numeric columns (3+)', kind: 'multi', source: 'numericColumns', min: 3 },
      { key: 'groupColumn', label: 'Group by (optional)', kind: 'optional-single', source: 'barPieColumns' },
    ],
    defaults: () => ({ numericColumns: [], groupColumn: null }),
    validate: (c) => c.numericColumns.length >= 3,
    makeName: () => 'Radar Chart',
  },
  boxPlotChart: {
    type: 'boxPlotChart',
    label: 'Box Plot',
    transform: (rows, c) => boxPlotData(rows, c.numericColumns),
    Component: ({ data }) => <BoxPlotChart data={data as BoxPlotDatum[]} />,
    fields: [
      { key: 'numericColumns', label: 'Numeric columns', kind: 'multi', source: 'numericColumns', min: 1 },
    ],
    defaults: () => ({ numericColumns: [] }),
    validate: (c) => c.numericColumns.length >= 1,
    makeName: () => 'Box Plot',
  },
};

/**
 * Derive chart data from the raw rows and a widget config.
 * The cast bridges the correlated discriminated union (config.type already
 * selects the matching transform).
 */
export function deriveChartData(rows: Row[], config: WidgetConfig): ChartData {
  const def = chartRegistry[config.type];
  return (def.transform as (rows: Row[], c: WidgetConfig) => ChartData)(rows, config);
}

/** Build a widget's display name from its config. */
export function makeWidgetName(config: WidgetConfig): string {
  const def = chartRegistry[config.type];
  return (def.makeName as (c: WidgetConfig) => string)(config);
}

/** Validate a config (enables the modal's Draw button). */
export function isConfigValid(config: WidgetConfig): boolean {
  const def = chartRegistry[config.type];
  return (def.validate as (c: WidgetConfig) => boolean)(config);
}
```

- [ ] **Step 2: Write the registry integrity + golden tests**

Create `src/charts/chartRegistry.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { chartRegistry, deriveChartData, makeWidgetName } from './chartRegistry';
import { CHART_TYPES } from '@/types';
import { analyzeColumns } from '@/utils/dataAnalysis';

const sampleData = [
  { name: 'Alice', age: 30, city: 'Helsinki', gender: 'F', score: 90 },
  { name: 'Bob', age: 25, city: 'Helsinki', gender: 'M', score: 85 },
  { name: 'Carol', age: 35, city: 'Espoo', gender: 'F', score: 92 },
  { name: 'Dave', age: 28, city: 'Espoo', gender: 'M', score: 78 },
];

describe('chartRegistry integrity', () => {
  it('has an entry for every chart type', () => {
    for (const type of CHART_TYPES) {
      expect(chartRegistry[type].type).toBe(type);
    }
  });

  it('every non-filter/range field key exists on the defaults output', () => {
    const analysis = analyzeColumns([]);
    for (const type of CHART_TYPES) {
      const def = chartRegistry[type];
      const defaultKeys = Object.keys(def.defaults(analysis, 0));
      for (const field of def.fields) {
        if (field.kind === 'filter') {
          expect(field.key).toBe('filter');
        } else {
          expect(defaultKeys).toContain(field.key);
        }
      }
    }
  });
});

describe('deriveChartData (golden — matches old baked output)', () => {
  it('pie chart equals findRow output', () => {
    const data = deriveChartData(sampleData, { type: 'pieChart', column: 'gender' });
    expect(data).toEqual([
      { key: 'F', value: 2 },
      { key: 'M', value: 2 },
    ]);
  });

  it('discrete bar wraps frequency data', () => {
    const data = deriveChartData(sampleData, { type: 'discreteBarChart', column: 'city' });
    expect(data).toEqual([[
      { key: 'Helsinki', value: 2 },
      { key: 'Espoo', value: 2 },
    ]]);
  });

  it('line chart applies filter then slices to maxRows', () => {
    const data = deriveChartData(sampleData, {
      type: 'lineChart',
      xColumn: 'name',
      yColumns: ['age'],
      filter: { city: 'Helsinki' },
      maxRows: 10,
    });
    expect(data).toEqual([
      { key: 'age', values: [{ x: 'Alice', y: 30 }, { x: 'Bob', y: 25 }] },
    ]);
  });

  it('multi bar equals nestMultiBarGraphData output', () => {
    const data = deriveChartData(sampleData, {
      type: 'multiBarChart',
      xField: 'city',
      yField: 'gender',
      numericField: null,
    });
    expect(data).toEqual([
      { key: 'Helsinki', values: [{ x: 'F', y: 1 }, { x: 'M', y: 1 }] },
      { key: 'Espoo', values: [{ x: 'F', y: 1 }, { x: 'M', y: 1 }] },
    ]);
  });
});

describe('makeWidgetName', () => {
  it('names a scatter plot from its columns', () => {
    expect(makeWidgetName({ type: 'scatterPlot', xColumn: 'age', yColumn: 'score' })).toBe('age vs score');
  });
  it('names a pie chart from its column', () => {
    expect(makeWidgetName({ type: 'pieChart', column: 'gender' })).toBe('Pie Chart for gender');
  });
});
```

- [ ] **Step 3: Run tests to verify they pass**

Run: `npm run test -- --run src/charts/chartRegistry.test.ts`
Expected: PASS.

- [ ] **Step 4: Verify types compile**

Run: `npx tsc -b --noEmit`
Expected: PASS. If a chart component prop type rejects the wrapper cast, confirm the `as <SeriesType>` matches that component's declared prop (e.g. `LineChartWidget` expects `LineSeries[]`).

- [ ] **Step 5: Commit**

```bash
git add src/charts/chartRegistry.tsx src/charts/chartRegistry.test.ts
git commit -m "Add chart registry and deriveChartData"
```

---

### Task 4: Add the `useWidgetData` hook

**Files:**
- Create: `src/hooks/useWidgetData.ts`
- Test: `src/hooks/useWidgetData.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/hooks/useWidgetData.test.tsx`:

```tsx
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { DashboardProvider, useDashboard } from '@/context/DashboardContext';
import { useWidgetData } from './useWidgetData';

const rows = [
  { city: 'Helsinki', gender: 'F' },
  { city: 'Helsinki', gender: 'M' },
  { city: 'Espoo', gender: 'F' },
];

function wrapper({ children }: { children: ReactNode }) {
  return <DashboardProvider>{children}</DashboardProvider>;
}

beforeEach(() => sessionStorage.clear());

describe('useWidgetData', () => {
  it('derives chart data from the loaded dataset', () => {
    const { result } = renderHook(
      () => {
        const { loadData } = useDashboard();
        const data = useWidgetData({ type: 'pieChart', column: 'city' });
        return { loadData, data };
      },
      { wrapper }
    );

    act(() => result.current.loadData(rows));

    expect(result.current.data).toEqual([
      { key: 'Helsinki', value: 2 },
      { key: 'Espoo', value: 1 },
    ]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- --run src/hooks/useWidgetData.test.tsx`
Expected: FAIL with "useWidgetData is not a function" / module not found.

- [ ] **Step 3: Implement the hook**

Create `src/hooks/useWidgetData.ts`:

```ts
import { useMemo } from 'react';
import type { WidgetConfig, ChartData } from '@/types';
import { useDashboard } from '@/context/DashboardContext';
import { deriveChartData } from '@/charts/chartRegistry';

/** Derive a widget's chart data from the currently loaded dataset. */
export function useWidgetData(config: WidgetConfig): ChartData {
  const { state } = useDashboard();
  return useMemo(
    () => deriveChartData(state.data ?? [], config),
    [state.data, config]
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- --run src/hooks/useWidgetData.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useWidgetData.ts src/hooks/useWidgetData.test.tsx
git commit -m "Add useWidgetData hook"
```

---

## Phase B — The flip (config-based widgets, generic modal, clean-break persistence)

> One atomic commit. Make every change below, then run all three verification commands and only commit when green. `tsc` will report errors in the middle of this phase — that is expected; chase them to zero before committing.

### Task 5: Flip the data model and ship the generic modal

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/context/DashboardContext.tsx`
- Modify: `src/components/charts/ChartRenderer.tsx`
- Create: `src/components/modals/ConfigModal.tsx`
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/components/dashboard/DashboardPage.tsx`
- Modify: `src/utils/sessionStorageHelper.ts`
- Delete: the 9 chart modal files
- Modify: `src/test/integration.test.tsx`

- [ ] **Step 1: Change the `Widget` interface and actions**

In `src/types/index.ts`, replace the `Widget` interface (current lines ~64–69) with:

```ts
export interface Widget {
  id: string;
  name: string;
  config: WidgetConfig;
}
```

Replace the `DashboardAction` `ADD_WIDGET` line and add `UPDATE_WIDGET`:

```ts
export type DashboardAction =
  | { type: 'LOAD_DATA'; payload: Record<string, unknown>[] }
  | { type: 'ADD_WIDGET'; payload: Widget }
  | { type: 'UPDATE_WIDGET'; payload: Widget }
  | { type: 'REMOVE_WIDGET'; payload: string }
  | { type: 'UPDATE_LAYOUTS'; payload: LayoutItem[] }
  | { type: 'RESTORE_DASHBOARD'; payload: { data: Record<string, unknown>[]; widgets: Widget[]; layouts: LayoutItem[] } }
  | { type: 'CLEAR_ALL' };
```

> The `UPDATE_WIDGET` reducer case and `updateWidget` are wired in Phase C, but the action variant is declared now so the union is stable.

- [ ] **Step 2: Update the context (`addWidget(config)`)**

In `src/context/DashboardContext.tsx`:

Add imports near the top:

```ts
import type { WidgetConfig } from '@/types';
import { makeWidgetName } from '@/charts/chartRegistry';
```

Change the `DashboardContextValue` interface `addWidget` signature:

```ts
  addWidget: (config: WidgetConfig) => void;
```

Replace the `addWidget` callback (current lines ~100–114) with:

```ts
  const addWidget = useCallback(
    (config: WidgetConfig) => {
      const id = crypto.randomUUID();
      const name = makeWidgetName(config);
      const layoutItem = createLayoutItem(id, state.layouts);
      dispatch({ type: 'ADD_WIDGET', payload: { id, name, config } });
      dispatch({ type: 'UPDATE_LAYOUTS', payload: [...state.layouts, layoutItem] });
    },
    [createLayoutItem, state.layouts]
  );
```

- [ ] **Step 3: Make `ChartRenderer` registry-driven**

Replace the entire contents of `src/components/charts/ChartRenderer.tsx` with:

```tsx
import type { Widget } from '@/types';
import { chartRegistry } from '@/charts/chartRegistry';
import { useWidgetData } from '@/hooks/useWidgetData';

interface Props {
  widget: Widget;
}

export default function ChartRenderer({ widget }: Props) {
  const def = chartRegistry[widget.config.type];
  const data = useWidgetData(widget.config);
  return <def.Component data={data} />;
}
```

- [ ] **Step 4: Create the generic `ConfigModal`**

Create `src/components/modals/ConfigModal.tsx`:

```tsx
import { useEffect, useState } from 'react';
import Modal from './Modal';
import { useDashboard } from '@/context/DashboardContext';
import { chartRegistry, isConfigValid, type FieldDescriptor } from '@/charts/chartRegistry';
import type { ChartType, WidgetConfig, DatasetAnalysis } from '@/types';

interface Props {
  open: boolean;
  type: ChartType | null;
  initialConfig?: WidgetConfig;
  onClose: () => void;
  onSubmit: (config: WidgetConfig) => void;
}

export default function ConfigModal({ open, type, initialConfig, onClose, onSubmit }: Props) {
  const { state } = useDashboard();
  const analysis = state.analysis;
  const rowCount = state.data?.length ?? 0;
  const [config, setConfig] = useState<WidgetConfig | null>(null);

  useEffect(() => {
    if (!open || !type || !analysis) {
      setConfig(null);
      return;
    }
    if (initialConfig) {
      setConfig(initialConfig);
    } else {
      const def = chartRegistry[type];
      setConfig({ type, ...def.defaults(analysis, rowCount) } as WidgetConfig);
    }
  }, [open, type, initialConfig, analysis, rowCount]);

  if (!open || !type || !analysis || !config) return null;

  const def = chartRegistry[type];
  const valid = isConfigValid(config);

  const setField = (key: string, value: unknown) =>
    setConfig((prev) => (prev ? ({ ...prev, [key]: value } as WidgetConfig) : prev));

  const handleSubmit = () => {
    if (valid) {
      onSubmit(config);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${def.label} settings`}
      footer={
        <>
          <button onClick={onClose} className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300">
            Close
          </button>
          <button
            onClick={handleSubmit}
            disabled={!valid}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            Draw
          </button>
        </>
      }
    >
      {def.fields.map((field) => (
        <ConfigField
          key={field.key}
          field={field}
          analysis={analysis}
          rowCount={rowCount}
          config={config}
          setField={setField}
        />
      ))}
    </Modal>
  );
}

interface FieldProps {
  field: FieldDescriptor;
  analysis: DatasetAnalysis;
  rowCount: number;
  config: WidgetConfig;
  setField: (key: string, value: unknown) => void;
}

function ConfigField({ field, analysis, rowCount, config, setField }: FieldProps) {
  const c = config as Record<string, unknown>;

  if (field.kind === 'filter') {
    if (analysis.lineFilterColumns.length === 0) return null;
    const current = (c.filter ?? {}) as Record<string, unknown>;
    return (
      <div className="mb-4">
        <p className="font-medium mb-1">{field.label}</p>
        {analysis.lineFilterColumns.map(([col, val], idx) => (
          <label key={idx} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={`filter_${col}`}
              checked={current[col] === val}
              onChange={() => setField('filter', { ...current, [col]: val })}
            />
            {col} = {String(val)}
          </label>
        ))}
      </div>
    );
  }

  if (field.kind === 'range') {
    return (
      <div className="mt-4">
        <p className="font-medium mb-1">{field.label}</p>
        <input
          type="range"
          min={0}
          max={rowCount}
          value={Number(c[field.key] ?? 0)}
          onChange={(e) => setField(field.key, Number(e.target.value))}
          className="w-full"
        />
        <label className="text-sm text-gray-600">{Number(c[field.key] ?? 0)}</label>
      </div>
    );
  }

  const source = field.source ? (analysis[field.source] as string[]) : [];
  const excludeValue = field.excludes ? c[field.excludes] : undefined;
  const options = source.filter((o) => o !== excludeValue);

  if (field.kind === 'single') {
    return (
      <div className="mb-2">
        <p className="font-medium mb-1">{field.label}</p>
        {options.map((opt) => (
          <label key={opt} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={field.key}
              checked={c[field.key] === opt}
              onChange={() => setField(field.key, opt)}
            />
            {opt}
          </label>
        ))}
      </div>
    );
  }

  if (field.kind === 'optional-single') {
    return (
      <div className="mb-2">
        <p className="font-medium mb-1">{field.label}</p>
        <label className="flex items-center gap-2 py-1">
          <input
            type="radio"
            name={field.key}
            checked={c[field.key] === null}
            onChange={() => setField(field.key, null)}
          />
          None
        </label>
        {options.map((opt) => (
          <label key={opt} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={field.key}
              checked={c[field.key] === opt}
              onChange={() => setField(field.key, opt)}
            />
            {opt}
          </label>
        ))}
      </div>
    );
  }

  // kind === 'multi'
  const selected = (c[field.key] as string[] | undefined) ?? [];
  const toggle = (opt: string) =>
    setField(
      field.key,
      selected.includes(opt) ? selected.filter((s) => s !== opt) : [...selected, opt]
    );
  return (
    <div className="mb-2">
      <p className="font-medium mb-1">{field.label}</p>
      {options.map((opt) => (
        <label key={opt} className="flex items-center gap-2 py-1">
          <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} />
          {opt}
        </label>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Make the `Sidebar` registry-driven**

Replace the `SidebarProps` interface and the chart-button `<li>` list in `src/components/layout/Sidebar.tsx`.

Change the interface (current lines 1–15) to:

```tsx
import { CHART_TYPES, type ChartType } from '@/types';
import { chartRegistry } from '@/charts/chartRegistry';

interface SidebarProps {
  open: boolean;
  onToggle: () => void;
  onOpenChart: (type: ChartType) => void;
  activeTab: 'dashboard' | 'table';
  onTabChange: (tab: 'dashboard' | 'table') => void;
}
```

Change the function signature destructuring (current lines 20–34) to:

```tsx
export default function Sidebar({
  open,
  onToggle,
  onOpenChart,
  activeTab,
  onTabChange,
}: SidebarProps) {
```

Replace the entire chart-creation buttons block (current lines 83–128, the comment plus all nine `<li>` items) with:

```tsx
        {/* Chart creation buttons */}
        {CHART_TYPES.map((type) => (
          <li className="h-10" key={type}>
            <button onClick={() => onOpenChart(type)} className={btnClass} style={{ width: 250 }}>
              {chartRegistry[type].label}
            </button>
          </li>
        ))}
```

- [ ] **Step 6: Rewrite `DashboardPage` to a single modal**

Replace the entire contents of `src/components/dashboard/DashboardPage.tsx` with:

```tsx
import { useState } from 'react';
import { useDashboard } from '@/context/DashboardContext';
import Sidebar from '@/components/layout/Sidebar';
import PageLayout from '@/components/layout/PageLayout';
import FileUploadPrompt from './FileUploadPrompt';
import DashboardGrid from './DashboardGrid';
import DataTable from '@/components/table/DataTable';
import ConfigModal from '@/components/modals/ConfigModal';
import DeleteDashboardModal from '@/components/modals/DeleteDashboardModal';
import type { ChartType } from '@/types';

export default function DashboardPage() {
  const { state, addWidget, removeWidget, updateLayouts, clearDashboard } = useDashboard();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'table'>('dashboard');
  const [configType, setConfigType] = useState<ChartType | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (!state.data || !state.analysis) {
    return <FileUploadPrompt />;
  }

  return (
    <>
      <Sidebar
        open={sidebarOpen}
        onToggle={() => setSidebarOpen((prev) => !prev)}
        onOpenChart={setConfigType}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <PageLayout sidebarOpen={sidebarOpen}>
        {activeTab === 'dashboard' && (
          <>
            <h3 className="text-xl font-semibold mb-2">Dashboard</h3>
            <button
              onClick={() => setDeleteOpen(true)}
              className="mb-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Clear Dashboard
            </button>

            <DashboardGrid
              widgets={state.widgets}
              layouts={state.layouts}
              onLayoutChange={updateLayouts}
              onRemoveWidget={removeWidget}
            />
          </>
        )}

        {activeTab === 'table' && (
          <DataTable columns={state.analysis.columns} data={state.data} />
        )}
      </PageLayout>

      <ConfigModal
        open={configType !== null}
        type={configType}
        onClose={() => setConfigType(null)}
        onSubmit={(config) => addWidget(config)}
      />

      <DeleteDashboardModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={clearDashboard}
      />
    </>
  );
}
```

- [ ] **Step 7: Clean-break persistence**

In `src/utils/sessionStorageHelper.ts`:

Replace the imports at the top (current lines 1) with:

```ts
import type { Widget, LayoutItem } from '@/types';
import { CHART_TYPES, type ChartType } from '@/types';
```

Replace the entire `loadDashboard` function (current lines 47–86) with:

```ts
const KNOWN_TYPES = new Set<string>(CHART_TYPES);

function isValidWidget(value: unknown): value is Widget {
  if (typeof value !== 'object' || value === null) return false;
  const w = value as Record<string, unknown>;
  if (typeof w.id !== 'string' || typeof w.name !== 'string') return false;
  const config = w.config as Record<string, unknown> | undefined;
  if (!config || typeof config.type !== 'string' || !KNOWN_TYPES.has(config.type)) {
    return false;
  }
  return true;
}

export function loadDashboard(): StoredDashboard | null {
  const raw = sessionStorage.getItem(KEYS.dashboard);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { widgets?: unknown[]; layouts?: LayoutItem[] };
    const widgets = (parsed.widgets ?? []).filter((w) => {
      const ok = isValidWidget(w);
      if (!ok) {
        console.warn('Dropping incompatible stored widget', w);
      }
      return ok;
    }) as Widget[];
    return { widgets, layouts: parsed.layouts ?? [] };
  } catch {
    return null;
  }
}
```

> `ChartType` import is used only to type `KNOWN_TYPES`; if the linter flags it as unused after the rewrite, drop the `type ChartType` portion of the import.

- [ ] **Step 8: Delete the nine chart modals**

```bash
trash src/components/modals/LineChartModal.tsx \
      src/components/modals/AreaChartModal.tsx \
      src/components/modals/PieBarModal.tsx \
      src/components/modals/MultiBarChartModal.tsx \
      src/components/modals/StackedBarChartModal.tsx \
      src/components/modals/HorizontalBarModal.tsx \
      src/components/modals/BoxPlotModal.tsx \
      src/components/modals/ScatterPlotModal.tsx \
      src/components/modals/RadarChartModal.tsx
```

- [ ] **Step 9: Rewrite the chart-creation integration tests**

In `src/test/integration.test.tsx`:

Update the sidebar-label test (current lines 64–74) to the new per-type labels:

```tsx
  it('sidebar has chart creation buttons after upload', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => {
      expect(screen.getByText('Line Chart')).toBeInTheDocument();
      expect(screen.getByText('Pie Chart')).toBeInTheDocument();
      expect(screen.getByText('Multi Bar')).toBeInTheDocument();
      expect(screen.getByText('Box Plot')).toBeInTheDocument();
    });
  });
```

Replace the entire `describe('Integration: Pie/Bar Modal', ...)` block (current lines 138–214) and the `describe('Integration: Box Plot Modal', ...)` block (current lines 216–262) with:

```tsx
describe('Integration: Pie Chart via ConfigModal', () => {
  it('opens the pie config modal and lists bar/pie columns', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));

    await waitFor(() => {
      expect(screen.getByText('Pie Chart settings')).toBeInTheDocument();
      expect(screen.getByText('gender')).toBeInTheDocument();
      expect(screen.getByText('city')).toBeInTheDocument();
    });
  });

  it('creates a pie chart widget for a selected column', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));

    await waitFor(() => expect(screen.getByText('gender')).toBeInTheDocument());
    const radio = screen.getByText('gender').closest('label')?.querySelector('input');
    if (radio) fireEvent.click(radio);

    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      expect(screen.getByText('Pie Chart for gender')).toBeInTheDocument();
    });
  });
});

describe('Integration: Box Plot via ConfigModal', () => {
  it('creates a box plot widget', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Box Plot')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Box Plot'));

    await waitFor(() => expect(screen.getByText('Box Plot settings')).toBeInTheDocument());
    const checkbox = screen.getByText('age').closest('label')?.querySelector('input');
    if (checkbox) fireEvent.click(checkbox);

    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      const boxPlotElements = screen.getAllByText('Box Plot');
      expect(boxPlotElements.length).toBeGreaterThanOrEqual(2);
    });
  });
});
```

> The other describe blocks (Upload Flow, Delete Dashboard, About Page, Routing) are unchanged. The "shows sidebar and dashboard after file upload" and table tests still pass.

- [ ] **Step 10: Verify the whole tree is green**

Run, in order:

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all three PASS. Common fixes:
- Unused `Widget`/`ChartData` imports left in modified files → remove them.
- `crypto.randomUUID` already used in the old context, so no new global needed.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "Flip widgets to config model with a generic chart modal"
```

---

## Phase C — Edit widget

### Task 6: Add edit-widget end to end

**Files:**
- Modify: `src/context/DashboardContext.tsx`
- Modify: `src/components/dashboard/WidgetCard.tsx`
- Modify: `src/components/dashboard/DashboardGrid.tsx`
- Modify: `src/components/dashboard/DashboardPage.tsx`
- Test: `src/test/integration.test.tsx`

- [ ] **Step 1: Write the failing edit integration test**

Append a new describe block to `src/test/integration.test.tsx`:

```tsx
describe('Integration: Edit widget', () => {
  it('re-renders a widget under a new name after editing its config', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    // Create a pie chart for gender
    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));
    await waitFor(() => expect(screen.getByText('gender')).toBeInTheDocument());
    fireEvent.click(screen.getByText('gender').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));
    await waitFor(() => expect(screen.getByText('Pie Chart for gender')).toBeInTheDocument());

    // Edit it to use city instead
    fireEvent.click(screen.getByTitle('Edit chart'));
    await waitFor(() => expect(screen.getByText('Pie Chart settings')).toBeInTheDocument());
    fireEvent.click(screen.getByText('city').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      expect(screen.getByText('Pie Chart for city')).toBeInTheDocument();
      expect(screen.queryByText('Pie Chart for gender')).not.toBeInTheDocument();
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test -- --run src/test/integration.test.tsx -t "Edit widget"`
Expected: FAIL — no element with title "Edit chart".

- [ ] **Step 3: Add `UPDATE_WIDGET` reducer case and `updateWidget`**

In `src/context/DashboardContext.tsx`:

Add the reducer case inside the `switch` (after the `ADD_WIDGET` case):

```ts
    case 'UPDATE_WIDGET':
      return {
        ...state,
        widgets: state.widgets.map((w) =>
          w.id === action.payload.id ? action.payload : w
        ),
      };
```

Add to the `DashboardContextValue` interface:

```ts
  updateWidget: (id: string, config: WidgetConfig) => void;
```

Add the callback (after `addWidget`):

```ts
  const updateWidget = useCallback((id: string, config: WidgetConfig) => {
    dispatch({
      type: 'UPDATE_WIDGET',
      payload: { id, name: makeWidgetName(config), config },
    });
  }, []);
```

Add `updateWidget` to the provider `value={{ ... }}` object.

- [ ] **Step 4: Add an edit button to `WidgetCard`**

In `src/components/dashboard/WidgetCard.tsx`, change the `Props` interface and the header buttons.

Replace the `Props` interface (lines 4–7) with:

```tsx
interface Props {
  widget: Widget;
  onRemove: (id: string) => void;
  onEdit: (id: string) => void;
}
```

Change the component signature to `export default function WidgetCard({ widget, onRemove, onEdit }: Props) {` and replace the remove `<button>` (lines 15–21) with:

```tsx
        <div className="flex items-center gap-2 ml-2">
          <button
            onClick={() => onEdit(widget.id)}
            className="text-gray-400 hover:text-blue-500 text-sm leading-none"
            title="Edit chart"
          >
            &#9998;
          </button>
          <button
            onClick={() => onRemove(widget.id)}
            className="text-gray-400 hover:text-red-500 text-lg leading-none"
            title="Remove chart"
          >
            &times;
          </button>
        </div>
```

- [ ] **Step 5: Thread `onEditWidget` through `DashboardGrid`**

In `src/components/dashboard/DashboardGrid.tsx`:

Add to `Props` (after `onRemoveWidget`):

```tsx
  onEditWidget: (id: string) => void;
```

Add `onEditWidget` to the destructured params, and pass it to `WidgetCard` (line 47):

```tsx
              <WidgetCard widget={widget} onRemove={onRemoveWidget} onEdit={onEditWidget} />
```

- [ ] **Step 6: Wire edit state in `DashboardPage`**

In `src/components/dashboard/DashboardPage.tsx`:

Pull `updateWidget` from the context destructure:

```tsx
  const { state, addWidget, updateWidget, removeWidget, updateLayouts, clearDashboard } = useDashboard();
```

Add edit state next to `configType`:

```tsx
  const [editingId, setEditingId] = useState<string | null>(null);
```

Add a derived editing widget and an open handler before the `return`:

```tsx
  const editingWidget = state.widgets.find((w) => w.id === editingId) ?? null;

  const openEdit = (id: string) => {
    const widget = state.widgets.find((w) => w.id === id);
    if (widget) {
      setEditingId(id);
      setConfigType(widget.config.type);
    }
  };

  const closeConfig = () => {
    setConfigType(null);
    setEditingId(null);
  };

  const submitConfig = (config: import('@/types').WidgetConfig) => {
    if (editingId) updateWidget(editingId, config);
    else addWidget(config);
  };
```

Pass `onEditWidget={openEdit}` to `<DashboardGrid>`, and update the `<ConfigModal>` props:

```tsx
      <ConfigModal
        open={configType !== null}
        type={configType}
        initialConfig={editingWidget ? editingWidget.config : undefined}
        onClose={closeConfig}
        onSubmit={submitConfig}
      />
```

> Replace the inline `import('@/types')` with a top-of-file `import type { ChartType, WidgetConfig } from '@/types';` and use `WidgetConfig` directly — the inline import is shown only to make the dependency explicit.

- [ ] **Step 7: Run the edit test to verify it passes**

Run: `npm run test -- --run src/test/integration.test.tsx -t "Edit widget"`
Expected: PASS.

- [ ] **Step 8: Verify the whole tree is green**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "Add edit-widget support to the config modal"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** Data model (Task 1, 5) · registry + field descriptors (Task 3) · render-time derivation (Task 4, 5/Step 3) · generic ConfigModal incl. all five field kinds (Task 5/Step 4) · reducer `UPDATE_WIDGET` + edit (Task 6) · clean-break persistence + dropped legacy migration (Task 5/Step 7) · the two intentional behavior changes — explicit pie/bar type choice and combined multibar selectors with `excludes` (registry fields, Task 3) · file add/change/delete list (File Structure) · error handling: empty options render nothing, missing-column guarded by existing transforms, malformed widget dropped (Task 5/Step 7) · behavior-first tests incl. golden equality (Task 2, 3, 4, 5/Step 9, 6).

**Placeholder scan:** No TBD/TODO; every code step shows complete code; the one inline `import('@/types')` is explicitly flagged to be replaced with a top-level import.

**Type consistency:** `WidgetConfig`, `Widget {id,name,config}`, `chartRegistry`, `deriveChartData`, `makeWidgetName`, `isConfigValid`, `useWidgetData`, `addWidget(config)`, `updateWidget(id,config)`, `onOpenChart`, `onEditWidget`, and `ConfigModal` props are used consistently across tasks.

**Known residual:** the `radarChart`/`boxPlotChart` `defaults` ignore the unused `analysis` param — acceptable; `min` on multi fields is advisory (validation is enforced by each `validate`, which the Draw button honors).
</content>
