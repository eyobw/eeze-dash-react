import { describe, it, expect } from 'vitest';
import {
  analyzeColumns,
  findRow,
  wrapData,
  nestMultiBarGraphData,
  lineChartDataGenerator,
  lineSeriesByDate,
  getQuartiles,
  applyFilter,
  boxPlotData,
  histogramData,
  bubbleData,
  bucketedDateSeries,
  applyDateRangeFilter,
} from './dataAnalysis';

const sampleData = [
  { id: 1, name: 'Alice', age: 30, city: 'Helsinki', score: 90, gender: 'F' },
  { id: 2, name: 'Bob', age: 25, city: 'Helsinki', score: 85, gender: 'M' },
  { id: 3, name: 'Carol', age: 35, city: 'Espoo', score: 92, gender: 'F' },
  { id: 4, name: 'Dave', age: 28, city: 'Espoo', score: 78, gender: 'M' },
  { id: 5, name: 'Eve', age: 32, city: 'Helsinki', score: 88, gender: 'F' },
];

describe('analyzeColumns', () => {
  it('returns empty analysis for empty data', () => {
    const result = analyzeColumns([]);
    expect(result.columns).toEqual([]);
    expect(result.totalRows).toBe(0);
  });

  it('identifies numeric columns excluding id', () => {
    const result = analyzeColumns(sampleData);
    expect(result.numericColumns).toContain('age');
    expect(result.numericColumns).toContain('score');
    expect(result.numericColumns).not.toContain('id');
  });

  it('identifies bar/pie columns (2-30 unique values)', () => {
    const result = analyzeColumns(sampleData);
    expect(result.barPieColumns).toContain('city');
    expect(result.barPieColumns).toContain('gender');
  });

  it('identifies line filter columns (<=3 unique values)', () => {
    const result = analyzeColumns(sampleData);
    // gender has 2 unique values, city has 2
    expect(result.lineFilterColumns.length).toBeGreaterThan(0);
  });

  it('returns correct totalRows', () => {
    const result = analyzeColumns(sampleData);
    expect(result.totalRows).toBe(5);
  });

  it('detects an ISO date column, excluding numeric and text columns', () => {
    const rows = [
      { id: 1, created: '2026-01-15', amount: 10, label: 'a' },
      { id: 2, created: '2026-02-20', amount: 20, label: 'b' },
      { id: 3, created: '2026-03-25', amount: 30, label: 'c' },
    ];
    const result = analyzeColumns(rows);
    expect(result.dateColumns).toContain('created');
    expect(result.dateColumns).not.toContain('amount');
    expect(result.dateColumns).not.toContain('label');
    expect(result.dateColumns).not.toContain('id');
  });

  it('qualifies a column at the 90% threshold but not below it', () => {
    const mostlyDates = Array.from({ length: 10 }, (_, i) => ({
      d: i === 0 ? 'nope' : `2026-01-${String(i + 1).padStart(2, '0')}`,
    }));
    expect(analyzeColumns(mostlyDates).dateColumns).toContain('d');

    const mostlyText = Array.from({ length: 10 }, (_, i) => ({
      d: i < 9 ? 'nope' : '2026-01-01',
    }));
    expect(analyzeColumns(mostlyText).dateColumns).not.toContain('d');
  });

  it('returns an empty dateColumns array for empty data', () => {
    expect(analyzeColumns([]).dateColumns).toEqual([]);
  });

  it('does not flag a column whose values are all empty', () => {
    const rows = [{ d: '' }, { d: '   ' }, { d: null }];
    expect(analyzeColumns(rows).dateColumns).not.toContain('d');
  });
});

describe('findRow', () => {
  it('counts frequency of values in a column', () => {
    const result = findRow(sampleData, 'city');
    expect(result).toEqual(
      expect.arrayContaining([
        { key: 'Helsinki', value: 3 },
        { key: 'Espoo', value: 2 },
      ])
    );
  });

  it('counts frequency for gender', () => {
    const result = findRow(sampleData, 'gender');
    expect(result).toEqual(
      expect.arrayContaining([
        { key: 'F', value: 3 },
        { key: 'M', value: 2 },
      ])
    );
  });
});

describe('wrapData', () => {
  it('wraps data in an array', () => {
    const data = [{ key: 'a', value: 1 }];
    const result = wrapData(data);
    expect(result).toEqual([data]);
    expect(result.length).toBe(1);
  });
});

describe('nestMultiBarGraphData', () => {
  it('creates multi-bar series without numeric aggregation', () => {
    const result = nestMultiBarGraphData(sampleData, 'city', 'gender');
    expect(result.length).toBe(2); // Helsinki, Espoo
    expect(result[0].key).toBe('Helsinki');
    expect(result[0].values.length).toBe(2); // F, M

    const helsinkiF = result[0].values.find((v) => v.x === 'F');
    expect(helsinkiF?.y).toBe(2); // Alice, Eve
  });

  it('creates multi-bar series with numeric aggregation', () => {
    const result = nestMultiBarGraphData(sampleData, 'city', 'gender', 'score');
    const helsinkiF = result[0].values.find((v) => v.x === 'F');
    expect(helsinkiF?.y).toBe(90 + 88); // Alice + Eve scores
  });
});

describe('lineChartDataGenerator', () => {
  it('generates line series for selected y columns', () => {
    const result = lineChartDataGenerator(sampleData, 'name', ['age', 'score']);
    expect(result.length).toBe(2);
    expect(result[0].key).toBe('age');
    expect(result[0].values.length).toBe(5);
    expect(result[0].values[0]).toEqual({ x: 'Alice', y: 30 });
  });

  it('stringifies a numeric x column', () => {
    const result = lineChartDataGenerator([{ year: 2020, v: 5 }], 'year', ['v']);
    expect(result[0].values[0]).toEqual({ x: '2020', y: 5 });
  });
});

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

describe('getQuartiles', () => {
  it('calculates quartiles for sorted data', () => {
    // Simple test with known values
    const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const result = getQuartiles(sorted, 'test');
    expect(result.label).toBe('test');
    expect(result.values.Q1).toBeDefined();
    expect(result.values.Q2).toBeDefined();
    expect(result.values.Q3).toBeDefined();
    expect(result.values.whisker_low).toBeDefined();
    expect(result.values.whisker_high).toBeDefined();
    expect(result.values.Q2).toBeGreaterThan(result.values.Q1);
    expect(result.values.Q3).toBeGreaterThan(result.values.Q2);
  });

  it('identifies outliers', () => {
    const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100];
    const result = getQuartiles(sorted, 'outlier-test');
    expect(result.values.outliers.length).toBeGreaterThan(0);
    expect(result.values.outliers).toContain(100);
  });
});

describe('applyFilter', () => {
  it('returns all rows when the filter is empty', () => {
    expect(applyFilter(sampleData, {})).toHaveLength(sampleData.length);
  });

  it('keeps only rows matching a string value', () => {
    const result = applyFilter(sampleData, { city: 'Helsinki' });
    expect(result).toHaveLength(3);
    expect(result.every((r) => r.city === 'Helsinki')).toBe(true);
  });

  it('matches all keys (AND logic) for multi-key filters', () => {
    const result = applyFilter(sampleData, { city: 'Helsinki', gender: 'F' });
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.name)).toEqual(['Alice', 'Eve']);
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
    const expected = getQuartiles([1, 2, 3].sort((a, b) => a - b), 'x');
    expect(result[0]).toEqual(expected);
  });
});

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

  it('falls back to 10 buckets for a non-integer or non-positive bin count', () => {
    const rows = [0, 1, 2, 9, 10].map((v) => ({ x: v }));
    for (const bad of [0, -1, NaN, Infinity]) {
      expect(histogramData(rows, 'x', bad)).toHaveLength(10);
    }
    // A fractional bin count is floored, not rejected.
    expect(histogramData(rows, 'x', 2.5)).toHaveLength(2);
  });
});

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

  it('returns one aggregated series per y column for multiple y columns', () => {
    const multi = [
      { d: '2026-01-05', v: 10, w: 100 },
      { d: '2026-01-20', v: 30, w: 300 },
      { d: '2026-02-10', v: 20, w: 200 },
    ];
    const result = bucketedDateSeries(multi, 'd', ['v', 'w'], 'month', 'avg', 100);
    expect(result.map((s) => s.key)).toEqual(['v', 'w']);
    expect(result[0].values).toEqual([
      { x: Date.UTC(2026, 0, 1), y: 20 }, // (10 + 30) / 2
      { x: Date.UTC(2026, 1, 1), y: 20 },
    ]);
    expect(result[1].values).toEqual([
      { x: Date.UTC(2026, 0, 1), y: 200 }, // (100 + 300) / 2
      { x: Date.UTC(2026, 1, 1), y: 200 },
    ]);
  });
});

describe('applyDateRangeFilter', () => {
  const rows = [
    { d: '2026-01-01', v: 1 },
    { d: '2026-03-15', v: 2 },
    { d: '2026-06-30', v: 3 },
    { d: 'nope', v: 4 },
  ];

  it('is a no-op for null, no column, or no bounds', () => {
    expect(applyDateRangeFilter(rows, null)).toBe(rows);
    expect(applyDateRangeFilter(rows, { column: 'd', start: '', end: '' })).toBe(rows);
    expect(applyDateRangeFilter(rows, { column: '', start: '2026-01-01', end: '2026-12-31' })).toBe(rows);
  });

  it('keeps rows within an inclusive window and drops unparseable rows', () => {
    const r = applyDateRangeFilter(rows, { column: 'd', start: '2026-02-01', end: '2026-06-30' });
    expect(r.map((x) => x.v)).toEqual([2, 3]); // Jan 1 out; Mar 15 + Jun 30 (end-day inclusive); 'nope' dropped
  });

  it('supports one-sided bounds', () => {
    expect(applyDateRangeFilter(rows, { column: 'd', start: '2026-04-01', end: '' }).map((x) => x.v)).toEqual([3]);
    expect(applyDateRangeFilter(rows, { column: 'd', start: '', end: '2026-02-01' }).map((x) => x.v)).toEqual([1]);
  });

  it('includes a datetime row late on the end day', () => {
    const dt = [{ d: '2026-06-30T23:30:00Z', v: 9 }];
    expect(applyDateRangeFilter(dt, { column: 'd', start: '', end: '2026-06-30' }).map((x) => x.v)).toEqual([9]);
  });

  it('returns empty when start is after end', () => {
    expect(applyDateRangeFilter(rows, { column: 'd', start: '2026-12-01', end: '2026-01-01' })).toEqual([]);
  });

  it('is a no-op when the column is absent from the data (no empty-everything)', () => {
    expect(applyDateRangeFilter(rows, { column: 'missing', start: '2026-01-01', end: '2026-12-31' })).toBe(rows);
  });
});
