# More Chart Types (Donut, Treemap, Histogram, Bubble) — Design

**Date:** 2026-06-14
**Branch:** `feat/more-charts`
**Status:** Approved (pending spec review)

## Problem

The dashboard has 10 chart types but no distribution-of-a-numeric-column view besides the
box plot, no proportion view for many categories, no three-variable scatter, and no donut.
This sub-project adds **Donut, Treemap, Histogram, and Bubble** through the existing chart
registry.

## Shared approach

Each chart is one self-contained registry addition — a `WidgetConfig` variant, a
`CHART_TYPES` entry, a `transform`, a chart component, and a `chartRegistry` entry — landing
**together** (the registry is typed `{ [T in ChartType]: ChartDef<T> }`, so adding a
`CHART_TYPES` member without its entry does not compile). Everything else is generic and
picks them up automatically: the sidebar maps `CHART_TYPES`, `isValidWidget` accepts
`[...CHART_TYPES, 'note']`, and the `ConfigModal` already renders the `single` field kind
these charts use. Implementation is therefore **four independent, end-to-end tasks (one per
chart)**.

No changes to `ChartRenderer`, `useWidgetData`, `ConfigModal`, `Sidebar`, or persistence.

## The four charts

### Donut — `{ type: 'donut'; column: string }`
- Transform: `findRow(rows, column)` → `FrequencyDatum[]` (reused; no new transform or data shape).
- Component `DonutChart`: a Recharts `<PieChart>` / `<Pie>` with an `innerRadius` (a hollowed pie).
- Field: `column` (`single`, source `barPieColumns`). defaults `{ column: barPieColumns[0] ?? '' }`.
  validate `column !== ''`. makeName `Donut Chart for ${column}`.

### Treemap — `{ type: 'treemap'; column: string }`
- Transform: `findRow(rows, column)` → `FrequencyDatum[]` (reused).
- Component `TreemapChart`: Recharts `<Treemap data={…} dataKey="value" nameKey="key" aspectRatio={4/3} stroke="#fff" …>` (Recharts 3 supports `nameKey`; `dataKey="value"` sizes by count, `nameKey="key"` labels by category).
- Field: `column` (`single`, `barPieColumns`). defaults `{ column: barPieColumns[0] ?? '' }`.
  validate `column !== ''`. makeName `Treemap of ${column}`.

### Histogram — `{ type: 'histogram'; column: string; bins: number }`
- New transform `histogramData(rows, column, bins)`: extract numeric values (drop NaN);
  compute min/max; split into `bins` equal-width buckets; count per bucket **including empty
  buckets**; return `FrequencyDatum[]` where `key` is the range label (e.g. `"20–30"`) and
  `value` is the count. Edge cases: empty input → `[]`; all values equal → a single bucket;
  the maximum value falls in the last bucket.
- Component `HistogramChart`: a Recharts `<BarChart>` over `FrequencyDatum[]` (range labels on
  X, counts on Y).
- Fields: `column` (`single`, `numericColumns`). **`bins` is fixed at 10** in `defaults`
  (`{ column: numericColumns[0] ?? '', bins: 10 }`) with no UI control for now — the
  `ConfigModal` `range` kind is hard-wired to `0..rowCount`, so a bin-count control is
  deferred to avoid touching the field system. validate `column !== ''`.
  makeName `Histogram of ${column}`.

### Bubble — `{ type: 'bubble'; xColumn: string; yColumn: string; sizeColumn: string }`
- New transform `bubbleData(rows, xColumn, yColumn, sizeColumn)` → `BubbleDatum[]` =
  `{ x: number; y: number; z: number }` (z = size); drop rows where any of the three is NaN.
- **New `ChartData` member** `BubbleDatum[]` plus the `BubbleDatum` interface — the only new
  data shape.
- Component `BubbleChart`: `<ScatterChart>` + `<XAxis type="number" dataKey="x">` +
  `<YAxis type="number" dataKey="y">` + `<ZAxis type="number" dataKey="z" range={[60, 400]}>`
  + `<Scatter data={…}>` (confirmed Recharts 3 bubble pattern).
- Fields: `xColumn`, `yColumn`, `sizeColumn` (three `single`, `numericColumns`). defaults
  `{ xColumn: numericColumns[0] ?? '', yColumn: numericColumns[1] ?? '', sizeColumn: numericColumns[2] ?? '' }`.
  validate `xColumn !== '' && yColumn !== '' && sizeColumn !== ''`. makeName
  `Bubble: ${xColumn} vs ${yColumn}`.

## Types & files

- **`src/types/index.ts`:** add the 4 variants to `WidgetConfig`; add `'donut'`, `'treemap'`,
  `'histogram'`, `'bubble'` to `CHART_TYPES`; add `BubbleDatum` interface and `BubbleDatum[]`
  to the `ChartData` union.
- **`src/utils/dataAnalysis.ts`:** add `histogramData` and `bubbleData` (donut/treemap reuse
  `findRow`).
- **New components:** `src/components/charts/{DonutChart,TreemapChart,HistogramChart,BubbleChart}.tsx`.
- **`src/charts/chartRegistry.tsx`:** 4 new entries (transform + `Component` wrapper +
  `fields` + `defaults` + `validate` + `makeName`), each with the existing boundary `as`
  cast on the Component wrapper.

## Error handling & edge cases

- Empty / no-valid-column data → transforms return `[]`; the chart renders empty (consistent
  with existing charts).
- Histogram with all-equal values → a single bucket; `bins` is always ≥ 1.
- Bubble drops rows missing any of the three numeric values.

## Testing (behavior-first)

- **Transforms** (`dataAnalysis.test.ts`): `histogramData` golden tests (correct
  buckets/labels/counts; empty buckets included; all-equal values; empty input) and
  `bubbleData` (x/y/z mapping; NaN-row drop).
- **Registry** (`chartRegistry.test.ts`): the existing integrity tests ("every `CHART_TYPE`
  has an entry"; "every non-filter field key ∈ defaults output") automatically cover the 4
  new types; add `deriveChartData` golden cases — donut/treemap (frequency) and
  histogram/bubble (their shapes).
- **Integration** (`integration.test.tsx`): one end-to-end test — create a Histogram from the
  sidebar → ConfigModal → Draw → the widget renders with its title. The other three are
  covered structurally by the registry tests (Recharts cannot truly render under jsdom, so
  per-component render tests are out — consistent with the existing chart components, none of
  which are render-tested in isolation).

## Out of Scope

- A user-editable histogram bin-count control (needs a new `ConfigModal` field kind).
- Further chart types (funnel, radial/gauge, combo, heatmap).
</content>
