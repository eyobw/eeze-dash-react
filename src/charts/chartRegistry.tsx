import type { ComponentType } from 'react';
import type {
  ChartType,
  WidgetConfig,
  ChartConfig,
  ChartData,
  DatasetAnalysis,
  LineSeries,
  MultiBarSeries,
  FrequencyDatum,
  ScatterDatum,
  BubbleDatum,
  RadarDatum,
  BoxPlotDatum,
  BucketUnit,
  Measure,
} from '@/types';
import {
  findRow,
  wrapData,
  nestMultiBarGraphData,
  lineChartDataGenerator,
  lineSeriesByDate,
  bucketedDateSeries,
  radarChartDataGenerator,
  scatterPlotDataGenerator,
  applyFilter,
  boxPlotData,
  histogramData,
  bubbleData,
} from '@/utils/dataAnalysis';
import { isDateColumn } from '@/utils/dateParsing';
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
import DonutChart from '@/components/charts/DonutChart';
import TreemapChart from '@/components/charts/TreemapChart';
import HistogramChart from '@/components/charts/HistogramChart';
import BubbleChart from '@/components/charts/BubbleChart';

export type Row = Record<string, unknown>;
type ConfigOf<T extends ChartType> = Extract<WidgetConfig, { type: T }>;

export type FieldKind = 'single' | 'multi' | 'optional-single' | 'filter' | 'range' | 'select';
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
  excludes?: string;
  options?: { value: string; label: string }[];
  visibleWhen?: (config: Record<string, unknown>, analysis: DatasetAnalysis) => boolean;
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

const multiBarFields: FieldDescriptor[] = [
  { key: 'xField', label: 'First item (X)', kind: 'single', source: 'barPieColumns' },
  { key: 'yField', label: 'Compare with (Y)', kind: 'single', source: 'barPieColumns', excludes: 'xField' },
  { key: 'numericField', label: 'Sum total (optional)', kind: 'optional-single', source: 'numericColumns' },
];

function multiBarDefaults(
  a: DatasetAnalysis
): { xField: string; yField: string; numericField: string | null } {
  return {
    xField: a.barPieColumns[0] ?? '',
    yField: a.barPieColumns[1] ?? '',
    numericField: null,
  };
}

function multiBarTransform(
  rows: Row[],
  config: { xField: string; yField: string; numericField: string | null }
): MultiBarSeries[] {
  return nestMultiBarGraphData(rows, config.xField, config.yField, config.numericField);
}

function multiBarValidate(config: { xField: string; yField: string }): boolean {
  return config.xField !== '' && config.yField !== '' && config.xField !== config.yField;
}

export const chartRegistry: { [T in ChartType]: ChartDef<T> } = {
  lineChart: {
    type: 'lineChart',
    label: 'Line Chart',
    transform: lineLikeTransform,
    Component: ({ data }) => <LineChartWidget data={data as LineSeries[]} />,
    fields: lineLikeFields,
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
    makeName: () => 'Line Chart',
  },
  areaChart: {
    type: 'areaChart',
    label: 'Area Chart',
    transform: lineLikeTransform,
    Component: ({ data }) => <AreaChartWidget data={data as LineSeries[]} />,
    fields: lineLikeFields,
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
    transform: multiBarTransform,
    Component: ({ data }) => <MultiBarChart data={data as MultiBarSeries[]} />,
    fields: multiBarFields,
    defaults: multiBarDefaults,
    validate: multiBarValidate,
    makeName: (c) => `${c.xField} vs ${c.yField}`,
  },
  stackedBarChart: {
    type: 'stackedBarChart',
    label: 'Stacked Bar',
    transform: multiBarTransform,
    Component: ({ data }) => <StackedBarChart data={data as MultiBarSeries[]} />,
    fields: multiBarFields,
    defaults: multiBarDefaults,
    validate: multiBarValidate,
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
      { key: 'numericColumns', label: 'Numeric columns (3+)', kind: 'multi', source: 'numericColumns' },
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
      { key: 'numericColumns', label: 'Numeric columns', kind: 'multi', source: 'numericColumns' },
    ],
    defaults: () => ({ numericColumns: [] }),
    validate: (c) => c.numericColumns.length >= 1,
    makeName: () => 'Box Plot',
  },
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
};

/**
 * Derive chart data from the raw rows and a widget config.
 * The cast bridges the correlated discriminated union (config.type already
 * selects the matching transform).
 */
export function deriveChartData(rows: Row[], config: ChartConfig): ChartData {
  const def = chartRegistry[config.type];
  return (def.transform as (rows: Row[], c: ChartConfig) => ChartData)(rows, config);
}

/** Build a widget's display name from its config. */
export function makeWidgetName(config: ChartConfig): string {
  const def = chartRegistry[config.type];
  return (def.makeName as (c: ChartConfig) => string)(config);
}

/** Validate a config (enables the modal's Draw button). */
export function isConfigValid(config: ChartConfig): boolean {
  const def = chartRegistry[config.type];
  return (def.validate as (c: ChartConfig) => boolean)(config);
}
