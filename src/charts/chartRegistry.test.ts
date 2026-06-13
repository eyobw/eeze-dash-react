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
