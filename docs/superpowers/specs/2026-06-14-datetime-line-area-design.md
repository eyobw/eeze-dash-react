# Chronological Line & Area (sub-project B) — Design

**Date:** 2026-06-14
**Branch:** `feat/datetime-line-area`
**Status:** Approved (pending spec review)

## Context

Sub-project **B** of the datetime feature (A → B → C → D). **A** (merged) added `parseDateColumn` and `analysis.dateColumns`. **B** makes Line and Area charts time-aware: when the chosen X column is a date, parse it, sort chronologically, and render a **time-scaled** axis with date-formatted ticks/tooltips. A non-date X keeps today's categorical behavior exactly. C (bucketing) and D (range filtering) come later.

## Problem

`lineChartDataGenerator` builds `{ x: row[xColumn], y }` in **row order** with no parsing or sorting, and `toRechartsLine` stringifies `x` for a **categorical** `<XAxis dataKey="x">`. So a date X plots in file order on an evenly-spaced category axis — wrong order, no sense of real time gaps.

## Core invariant

**`x` is a `number` ⟺ it is a date timestamp.** This lets the chart components decide "time axis vs categorical" purely from the data, with no false positives on numeric non-date X columns:

- **Date X path** → `x` = epoch-ms timestamp (number).
- **Categorical path** → `x` = `String(rawValue)` (always a string, even for a numeric X column).

## Decisions

- **Auto-detect, no UI change.** The transform calls a shared `isDateColumn(values)` on the (filtered) X values; if true, X is a date. No new field or toggle.
- **DRY the detection.** Extract the ≥90% rule from `analyzeColumns` into `isDateColumn(values: unknown[]): boolean` in `dateParsing.ts`; `analyzeColumns` and the line transform both call it.
- **Order of operations (date path):** filter → parse X → **drop** rows whose X didn't parse (can't place on a time axis) → **sort** ascending by timestamp → **slice** to `maxRows` (earliest N).
- **Time-scaled axis** via Recharts `type="number" scale="time"`.
- **UTC formatting** so a date-only value (parsed as UTC midnight) never shifts a day.
- **`maxRows` default unchanged** (half the rows) — flagged but out of scope for B; the slider is user-adjustable.

## Design

### `isDateColumn` — `src/utils/dateParsing.ts`

```ts
export function isDateColumn(values: unknown[]): boolean;
```

Implements the existing rule: `nonEmpty > 0 && parsed / nonEmpty >= 0.9`, where empties are `null`/`undefined`/`''`/whitespace and `parsed` counts non-null `parseDateColumn` results. `analyzeColumns` is refactored to use it (behavior identical; its tests stay green).

### Date-aware generator — `src/utils/dataAnalysis.ts`

```ts
export function lineSeriesByDate(
  rows: Record<string, unknown>[],
  xColumn: string,
  yColumns: string[],
  maxRows: number
): LineSeries[];
```

Parses `xColumn` via `parseDateColumn`, pairs each timestamp with its row, drops null timestamps, sorts ascending, slices to `maxRows`, then emits one `LineSeries` per Y column with `x` = the timestamp (number) and `y` = `Number(row[col]) || 0`.

### Transform — `lineLikeTransform` (`src/charts/chartRegistry.tsx`)

```ts
const filtered = applyFilter(rows, config.filter);
if (isDateColumn(filtered.map((r) => r[config.xColumn]))) {
  return lineSeriesByDate(filtered, config.xColumn, config.yColumns, config.maxRows);
}
const sliced = filtered.length > config.maxRows ? filtered.slice(0, config.maxRows) : filtered;
return lineChartDataGenerator(sliced, config.xColumn, config.yColumns);
```

### Categorical stringify — `lineChartDataGenerator` (`src/utils/dataAnalysis.ts`)

Change `x: row[xColumn]` → `x: String(row[xColumn])`. (Currently `toRechartsLine` stringifies later, so behavior is unchanged; this just moves the guarantee upstream so a numeric non-date X never produces a numeric `x`.)

### Pass-through — `toRechartsLine` (`src/utils/chartDataTransformers.ts`)

Stop calling `String(...)` on the row `x`; use `series[0].values[i].x` as-is. Row type becomes `{ x: string | number; [key: string]: string | number }`. (`toRechartsArea` delegates to it, so Area gets the same.) Existing tests use string `x`, so they stay green.

### Components — `LineChartWidget` / `AreaChartWidget`

Detect `const isTime = chartData.length > 0 && typeof chartData[0].x === 'number';` and render the X axis (and tooltip) accordingly:

- **Time:** `<XAxis dataKey="x" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={formatDate} fontSize={12} />` and `<Tooltip labelFormatter={(v) => formatDate(v as number)} />`.
- **Categorical (unchanged):** `<XAxis dataKey="x" fontSize={12} />` and a plain `<Tooltip />`.

Everything else (series `<Line>`/`<Area>`, colors, legend) is unchanged.

### Formatting — `src/utils/dateFormat.ts`

```ts
export function formatDate(ms: number): string;
```

A module-level `Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })` → e.g. `"Jun 14, 2026"`. `timeZone: 'UTC'` keeps date-only (UTC-midnight) values on their intended calendar day in any host timezone.

## Error handling & edge cases

- X not a date → categorical path, identical to today.
- A date column with a few unparseable values (still ≥90%) → those rows dropped from the series.
- All Y values non-numeric for a row → `Number(...) || 0` yields `0` (existing behavior).
- A date X with `maxRows` smaller than the row count → earliest `maxRows` points (sorted first).
- Empty result (e.g. all X unparseable after filter) → empty series → chart renders empty.

## Testing (behavior-first)

- **`isDateColumn`** (`dateParsing.test.ts`): true for a clean date column, false for numeric/text/all-empty; the 90% boundary. (And `analyzeColumns` tests still pass after the refactor.)
- **`lineSeriesByDate`** (`dataAnalysis.test.ts`): sorts ascending by date regardless of input row order; `x` values are numeric timestamps; drops unparseable-X rows; slices to the earliest `maxRows`; one series per Y column.
- **`lineChartDataGenerator`** (`dataAnalysis.test.ts`): existing test still passes (`x: 'Alice'`); add a case proving a numeric X column comes out **stringified** (`x: '2020'`, not `2020`).
- **`toRechartsLine`/`toRechartsArea`** (`chartDataTransformers.test.ts`): existing string-x tests pass; add a numeric-x case proving `x` is preserved as a number.
- **Registry golden** (`chartRegistry.test.ts`): a `lineChart` with a date X column → series with ascending numeric-timestamp `x`; the existing non-date golden is unchanged.
- **`formatDate`** (`dateFormat.test.ts`): formats a UTC-midnight timestamp to its intended day (asserts the year, guarding the timezone off-by-one); distinct days format distinctly.

## Out of scope

- Bucketing/aggregation by day/month/year (sub-project C) and date-range filtering (D).
- Changing the `maxRows` default or adding a date-aware default.
- Time-of-day tick formatting (date-only labels for now), multi-granularity tick strategies, and timezone selection.
- Reclassifying date columns out of `barPieColumns`/`lineChartXColumns`.
