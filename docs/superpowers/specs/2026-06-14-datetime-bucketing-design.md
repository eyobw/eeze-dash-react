# Bucketing & Aggregation on Line/Area (sub-project C) — Design

**Date:** 2026-06-14
**Branch:** `feat/datetime-bucketing`
**Status:** Approved (pending spec review)

## Context

Sub-project **C** of the datetime feature (A → B → C → D). **A** added date detection/parsing; **B** made Line/Area time-aware (date X → sorted, numeric-timestamp `x`, time-scaled axis). **C** adds **time bucketing + aggregation**: when X is a date, group rows by Day/Month/Year and plot a measure (Count, or Sum/Average of a numeric Y) per bucket. Surfaced as options on the existing Line/Area config. **D** (date-range filtering) is later.

## Problem

Raw timestamped rows can't become a trend without grouping. B plots every row; C lets the user collapse rows into time buckets and aggregate. This requires (1) a fixed-option config control the field system lacks, (2) controls that appear only when relevant, and (3) a bucketing transform that still feeds B's numeric-`x` time axis.

## Field-system additions (`src/charts/chartRegistry.tsx` + `ConfigModal`)

`FieldDescriptor` gains two optional members and `FieldKind` gains `'select'`:

```ts
export type FieldKind = 'single' | 'multi' | 'optional-single' | 'filter' | 'range' | 'select';

export interface FieldDescriptor {
  // ...existing: key, label, kind, source?, excludes?...
  options?: { value: string; label: string }[];                         // for 'select'
  visibleWhen?: (config: Record<string, unknown>, analysis: DatasetAnalysis) => boolean;
}
```

- **`select`** renders fixed radio options from `field.options` (same radio styling as `single`), checking `config[field.key] === option.value`.
- **`visibleWhen`** — `ConfigModal` skips a field whose `visibleWhen(config, analysis)` returns false. (Evaluated in the field map; `config` is cast to `Record<string, unknown>`, as `ConfigField` already does.)

These are general capabilities, reusable by future charts.

## Types (`src/types/index.ts`)

```ts
export type BucketUnit = 'none' | 'day' | 'month' | 'year';
export type Measure = 'count' | 'sum' | 'avg';
```

The `lineChart` and `areaChart` `WidgetConfig` variants each gain `bucket: BucketUnit; measure: Measure`. Defaults: `bucket: 'none'`, `measure: 'count'` — identical to B. **Backward compatibility:** a pre-C saved dashboard lacks these; the transform reads `config.bucket ?? 'none'` / `config.measure ?? 'count'` (lint-clean — no type-checked lint rules are enabled), so old line/area widgets behave exactly as B.

## `lineLikeFields` (three changes)

```ts
const isDateX = (c, a) => a.dateColumns.includes(String(c.xColumn));

{ key: 'bucket',  label: 'Bucket by', kind: 'select', options: BUCKET_OPTIONS,
  visibleWhen: (c, a) => isDateX(c, a) },
{ key: 'measure', label: 'Measure',   kind: 'select', options: MEASURE_OPTIONS,
  visibleWhen: (c, a) => isDateX(c, a) && c.bucket !== 'none' },
{ key: 'yColumns', label: 'Y-Axis', kind: 'multi', source: 'numericColumns',
  visibleWhen: (c, a) => !(isDateX(c, a) && c.bucket !== 'none' && c.measure === 'count') },
```

`BUCKET_OPTIONS` = None/Day/Month/Year; `MEASURE_OPTIONS` = Count/Sum/Average. So: Bucket shows only for a date X; Measure shows once a bucket is picked; the Y-Axis hides only when counting (Count needs no Y).

## Transform (`lineLikeTransform` + new `bucketedDateSeries`)

```ts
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
// non-date X -> unchanged categorical path
```

`bucketedDateSeries(data, xColumn, yColumns, unit: 'day'|'month'|'year', measure, maxRows): LineSeries[]` (in `dataAnalysis.ts`):

1. `parseDateColumn` the X values; drop rows whose X is null.
2. Group rows by **bucket-start** timestamp (UTC truncation): day → `Date.UTC(y, m, d)`, month → `Date.UTC(y, m, 1)`, year → `Date.UTC(y, 0, 1)`.
3. Sort bucket keys ascending; slice to the earliest `maxRows` buckets.
4. Emit series with `x` = bucket-start timestamp (numeric → B's time axis):
   - **count** → one series `{ key: 'count', values: per-bucket row count }` (Y columns ignored).
   - **sum** → one series per Y column, summing `Number(row[col]) || 0` per bucket.
   - **avg** → one series per Y column, sum/count per bucket.

## Validation (`lineChart`/`areaChart`)

```ts
validate: (c) => c.xColumn !== '' && (c.yColumns.length >= 1 || (c.bucket !== 'none' && c.measure === 'count'))
```

Count-while-bucketing needs no Y; every other mode still requires ≥1 Y. (`validate` sees only `config`, not `analysis`; the rare case "bucket set, then X switched to non-date, Count, no Y" passes validation and renders an empty categorical chart — non-crashing, documented below.)

## Error handling & edge cases

- Non-date X → bucket/measure ignored, categorical path identical to today.
- Bucket = none → B behavior (raw sorted points).
- Unparseable X rows dropped before bucketing.
- Sum/Avg of a non-numeric Y cell → `Number(...) || 0`.
- Avg over an (impossible-here) empty bucket isn't reached — every bucket key comes from a row.
- Pre-C saved dashboards (missing `bucket`/`measure`) → defaulted to none/count → behave as B.
- Switching X from date to non-date while bucket≠none + count + no Y → validates but renders empty (non-crashing).

## Testing (behavior-first)

- **`bucketedDateSeries`** (`dataAnalysis.test.ts`): month bucketing with **count** (correct per-bucket counts, `x` = first-of-month UTC, ascending, single `'count'` series); **sum** and **avg** per Y column; day and year truncation; drops unparseable X; slices to earliest `maxRows` buckets.
- **Registry goldens** (`chartRegistry.test.ts`): a `lineChart` with a date X + `bucket:'month'` + `measure:'count'` → ascending `'count'` series with month-start timestamps; a `sum` case over a Y column. The existing non-date and `bucket:'none'` goldens stay green.
- **Validation** (`chartRegistry.test.ts` via `isConfigValid`): count + bucket≠none + empty `yColumns` → valid; sum + empty `yColumns` → invalid; bucket none + empty `yColumns` → invalid (unchanged).
- **ConfigModal `select` + `visibleWhen`** (integration test, `integration.test.tsx`): upload a small dataset with a date column, open the Line Chart config — assert **Bucket by** appears (X defaults to the date column), selecting a bucket reveals **Measure**, then Draw creates the widget. (Uses its own date-column upload, not the shared fixture.)

## Out of scope

- Date-range filtering (sub-project D).
- Bucket-aware tick labels (a month bucket shows its first day, e.g. `"Jun 1, 2026"`); Week/Quarter/Hour buckets; median/min/max measures.
- A descriptive auto-name reflecting the bucket/measure (`makeName` stays `'Line Chart'`/`'Area Chart'`).
- Reclassifying date columns out of other field sources.
