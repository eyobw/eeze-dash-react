import type { DatasetAnalysis, DateFilter, FrequencyDatum, MultiBarSeries, LineSeries, BoxPlotQuartiles, BoxPlotDatum, ScatterDatum, BubbleDatum, RadarDatum, BucketUnit, Measure } from '@/types';
import { isDateColumn, parseDateColumn } from '@/utils/dateParsing';

/**
 * Analyze columns of a dataset to determine which columns are suitable
 * for each chart type.
 */
export function analyzeColumns(data: Record<string, unknown>[]): DatasetAnalysis {
  if (data.length === 0) {
    return {
      columns: [],
      numericColumns: [],
      barPieColumns: [],
      lineChartXColumns: [],
      lineFilterColumns: [],
      dateColumns: [],
      totalRows: 0,
    };
  }

  const sample = data[0];
  const columns = Object.keys(sample);

  // Find numeric columns (exclude 'id')
  const numericColumns = columns.filter(
    (col) => typeof sample[col] === 'number' && col !== 'id'
  );

  const barPieColumns: string[] = [];
  const lineChartXColumns: string[] = [];
  const lineFilterColumns: [string, unknown][] = [];

  for (const col of columns) {
    const values = data.map((row) => row[col]);
    const uniqueValues = [...new Set(values)];

    // For frequency bar and pie chart: 2-30 unique values
    if (uniqueValues.length > 1 && uniqueValues.length <= 30) {
      barPieColumns.push(col);
    }

    // For line chart X axis: 4-12 unique values OR all unique
    if (
      (uniqueValues.length <= 12 && uniqueValues.length >= 4) ||
      uniqueValues.length === values.length
    ) {
      lineChartXColumns.push(col);
    }

    // For line chart filter: <=3 unique values
    if (uniqueValues.length > 1 && uniqueValues.length <= 3) {
      for (const uv of uniqueValues) {
        lineFilterColumns.push([col, uv]);
      }
    }
  }

  const dateColumns = columns.filter((col) => isDateColumn(data.map((row) => row[col])));

  return {
    columns,
    numericColumns,
    barPieColumns,
    lineChartXColumns,
    lineFilterColumns,
    dateColumns,
    totalRows: data.length,
  };
}

/**
 * Count frequency of each unique value in a column.
 * Replaces d3.nest().
 */
export function findRow(
  data: Record<string, unknown>[],
  column: string
): FrequencyDatum[] {
  const counts = new Map<string, number>();
  for (const row of data) {
    const key = String(row[column]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([key, value]) => ({ key, value }));
}

/**
 * Wrap frequency data for bar chart (NVD3 expected [{values: [...]}]).
 * We keep the same shape for Recharts compatibility in transformers.
 */
export function wrapData(data: FrequencyDatum[]): FrequencyDatum[][] {
  return [data];
}

/**
 * Build multi-bar chart data. Replaces underscore.js-based nesting.
 */
export function nestMultiBarGraphData(
  data: Record<string, unknown>[],
  xField: string,
  yField: string,
  numericField?: string | null
): MultiBarSeries[] {
  const xValues = [...new Set(data.map((row) => String(row[xField])))];
  const yValues = [...new Set(data.map((row) => String(row[yField])))];

  return xValues.map((xVal) => ({
    key: xVal,
    values: yValues.map((yVal) => {
      const matching = data.filter(
        (row) => String(row[xField]) === xVal && String(row[yField]) === yVal
      );

      let y: number;
      if (numericField) {
        y = matching.reduce(
          (sum, row) => sum + (Number(row[numericField]) || 0),
          0
        );
      } else {
        y = matching.length;
      }

      return { x: yVal, y };
    }),
  }));
}

/**
 * Generate line chart data from filtered data.
 */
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

/**
 * Calculate quartiles for a sorted numeric array.
 * Preserves the original algorithm from the AngularJS app.
 */
export function getQuartiles(
  sortedList: number[],
  name: string
): BoxPlotDatum {
  const list = sortedList;
  const quartiles: Partial<BoxPlotQuartiles> = {};

  if (list.length % 4 === 0) {
    quartiles.Q1 = (list[list.length / 4] + list[list.length / 4 + 1]) / 2;
    quartiles.Q2 = (list[list.length / 2] + list[list.length / 2 + 1]) / 2;
    quartiles.Q3 =
      (list[(list.length * 3) / 4] + list[(list.length * 3) / 4 + 1]) / 2;
  } else {
    if (list.length % 2 === 0) {
      quartiles.Q2 = (list[list.length / 2] + list[list.length / 2 + 1]) / 2;
    } else {
      quartiles.Q2 = list[Math.floor(list.length / 2) + 1];
    }
    quartiles.Q1 = list[Math.floor(list.length / 4) + 1];
    quartiles.Q3 = list[Math.floor((list.length * 3) / 4) + 1];
  }

  const IQR = quartiles.Q3! - quartiles.Q1!;
  quartiles.whisker_low = quartiles.Q1! - (3 * IQR) / 2;
  quartiles.whisker_high = quartiles.Q3! + (3 * IQR) / 2;

  quartiles.outliers = list.filter(
    (v) => v < quartiles.whisker_low! || v > quartiles.whisker_high!
  );

  return { label: name, values: quartiles as BoxPlotQuartiles };
}

/**
 * Generate scatter plot data from two numeric columns.
 */
export function scatterPlotDataGenerator(
  data: Record<string, unknown>[],
  xColumn: string,
  yColumn: string
): ScatterDatum[] {
  return data
    .map((row) => ({
      x: Number(row[xColumn]),
      y: Number(row[yColumn]),
    }))
    .filter((d) => !isNaN(d.x) && !isNaN(d.y));
}

/**
 * Generate radar chart data from numeric columns, optionally grouped.
 */
export function radarChartDataGenerator(
  data: Record<string, unknown>[],
  numericColumns: string[],
  groupColumn?: string | null
): RadarDatum[] {
  if (!groupColumn) {
    // No grouping: each numeric column becomes a subject, average as value
    return numericColumns.map((col) => {
      const values = data.map((row) => Number(row[col])).filter((v) => !isNaN(v));
      const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
      return { subject: col, value: Math.round(avg * 100) / 100 };
    });
  }

  // Grouped: subjects are numeric columns, each group becomes a series
  const groups = [...new Set(data.map((row) => String(row[groupColumn])))];

  return numericColumns.map((col) => {
    const datum: RadarDatum = { subject: col };
    for (const group of groups) {
      const groupRows = data.filter((row) => String(row[groupColumn]) === group);
      const values = groupRows.map((row) => Number(row[col])).filter((v) => !isNaN(v));
      datum[group] = values.length > 0
        ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100
        : 0;
    }
    return datum;
  });
}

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
  if (
    !filter ||
    filter.column === '' ||
    (filter.start === '' && filter.end === '') ||
    (data.length > 0 && !(filter.column in data[0]))
  ) {
    return data; // no filter, no bounds, or the column isn't in this dataset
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

/**
 * Bin a numeric column into `bins` equal-width buckets, returning the count per
 * bucket (including empty buckets) as frequency data. The maximum value falls in
 * the last bucket; all-equal values collapse to a single bucket. A `bins` value
 * that is not a finite integer >= 1 (e.g. from a hand-edited imported dashboard)
 * falls back to 10.
 */
export function histogramData(
  data: Record<string, unknown>[],
  column: string,
  bins: number
): FrequencyDatum[] {
  const binCount = Number.isFinite(bins) && bins >= 1 ? Math.floor(bins) : 10;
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

  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);
  for (const v of values) {
    const idx = v === max ? binCount - 1 : Math.floor((v - min) / width);
    counts[idx] += 1;
  }

  return counts.map((count, i) => ({
    key: `${fmt(min + i * width)} to ${fmt(min + (i + 1) * width)}`,
    value: count,
  }));
}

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
