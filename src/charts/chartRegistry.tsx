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
