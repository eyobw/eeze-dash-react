import { describe, it, expect } from 'vitest';
import { chartRegistry, deriveChartData, makeWidgetName, isConfigValid } from './chartRegistry';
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

  it('donut produces frequency data', () => {
    const data = deriveChartData(sampleData, { type: 'donut', column: 'gender' });
    expect(data).toEqual([
      { key: 'F', value: 2 },
      { key: 'M', value: 2 },
    ]);
  });

  it('treemap produces frequency data', () => {
    const data = deriveChartData(sampleData, { type: 'treemap', column: 'gender' });
    expect(data).toEqual([
      { key: 'F', value: 2 },
      { key: 'M', value: 2 },
    ]);
  });

  it('histogram bins a numeric column', () => {
    const data = deriveChartData(sampleData, { type: 'histogram', column: 'age', bins: 2 });
    // ages 30, 25, 35, 28 -> min 25, max 35, width 5: [25,30) and [30,35]
    expect(data).toEqual([
      { key: '25 to 30', value: 2 },
      { key: '30 to 35', value: 2 },
    ]);
  });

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

  it('line chart keeps a numeric non-date X categorical (stringified, row order)', () => {
    const numericX = [
      { year: 2021, v: 6 },
      { year: 2020, v: 5 },
      { year: 2022, v: 7 },
    ];
    const data = deriveChartData(numericX, {
      type: 'lineChart',
      xColumn: 'year',
      yColumns: ['v'],
      filter: {},
      maxRows: 10,
    });
    // Not a date column -> categorical path: x stringified, NOT sorted.
    expect(data).toEqual([
      {
        key: 'v',
        values: [
          { x: '2021', y: 6 },
          { x: '2020', y: 5 },
          { x: '2022', y: 7 },
        ],
      },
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

  it('line chart ignores a leftover bucket when X is not a date (categorical path)', () => {
    const data = deriveChartData(
      [{ city: 'Helsinki', v: 5 }, { city: 'Espoo', v: 6 }],
      { type: 'lineChart', xColumn: 'city', yColumns: ['v'], filter: {}, maxRows: 10, bucket: 'month', measure: 'count' }
    );
    // Non-date X -> categorical path: stringified x, not bucketed, no throw.
    expect(data).toEqual([
      { key: 'v', values: [{ x: 'Helsinki', y: 5 }, { x: 'Espoo', y: 6 }] },
    ]);
  });
});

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

describe('makeWidgetName', () => {
  it('names a scatter plot from its columns', () => {
    expect(makeWidgetName({ type: 'scatterPlot', xColumn: 'age', yColumn: 'score' })).toBe('age vs score');
  });
  it('names a pie chart from its column', () => {
    expect(makeWidgetName({ type: 'pieChart', column: 'gender' })).toBe('Pie Chart for gender');
  });
});

describe('isConfigValid', () => {
  it('rejects a multi bar config whose x and y fields are the same', () => {
    expect(isConfigValid({ type: 'multiBarChart', xField: 'city', yField: 'city', numericField: null })).toBe(false);
  });
  it('accepts a multi bar config with distinct x and y fields', () => {
    expect(isConfigValid({ type: 'multiBarChart', xField: 'city', yField: 'gender', numericField: null })).toBe(true);
  });
  it('rejects a radar config with fewer than 3 numeric columns', () => {
    expect(isConfigValid({ type: 'radarChart', numericColumns: ['age', 'score'], groupColumn: null })).toBe(false);
  });
});
