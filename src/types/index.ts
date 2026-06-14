export type BucketUnit = 'none' | 'day' | 'month' | 'year';
export type Measure = 'count' | 'sum' | 'avg';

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
  'donut',
  'treemap',
  'histogram',
  'bubble',
] as const;

export type ChartType = (typeof CHART_TYPES)[number];

export interface FrequencyDatum {
  key: string;
  value: number;
}

export interface MultiBarSeries {
  key: string;
  values: { x: string; y: number }[];
}

export interface LineSeries {
  key: string;
  values: { x: unknown; y: number }[];
}

export interface BoxPlotQuartiles {
  Q1: number;
  Q2: number;
  Q3: number;
  whisker_low: number;
  whisker_high: number;
  outliers: number[];
}

export interface BoxPlotDatum {
  label: string;
  values: BoxPlotQuartiles;
}

export interface ScatterDatum {
  x: number;
  y: number;
}

export interface BubbleDatum {
  x: number;
  y: number;
  z: number;
}

export interface RadarDatum {
  subject: string;
  [series: string]: string | number;
}

export type WidgetConfig =
  | { type: 'lineChart'; xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number; bucket?: BucketUnit; measure?: Measure }
  | { type: 'areaChart'; xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number; bucket?: BucketUnit; measure?: Measure }
  | { type: 'pieChart'; column: string }
  | { type: 'discreteBarChart'; column: string }
  | { type: 'horizontalBarChart'; column: string }
  | { type: 'multiBarChart'; xField: string; yField: string; numericField: string | null }
  | { type: 'stackedBarChart'; xField: string; yField: string; numericField: string | null }
  | { type: 'scatterPlot'; xColumn: string; yColumn: string }
  | { type: 'radarChart'; numericColumns: string[]; groupColumn: string | null }
  | { type: 'boxPlotChart'; numericColumns: string[] }
  | { type: 'donut'; column: string }
  | { type: 'treemap'; column: string }
  | { type: 'histogram'; column: string; bins: number }
  | { type: 'bubble'; xColumn: string; yColumn: string; sizeColumn: string }
  | { type: 'note'; text: string };

/** Chart configs only (every WidgetConfig except notes). */
export type ChartConfig = Exclude<WidgetConfig, { type: 'note' }>;

export type ChartData =
  | FrequencyDatum[]         // pie
  | FrequencyDatum[][]       // bar (wrapped in array)
  | MultiBarSeries[]         // multi-bar, stacked-bar
  | LineSeries[]             // line, area
  | BoxPlotDatum[]           // box plot
  | ScatterDatum[]           // scatter plot
  | BubbleDatum[]            // bubble
  | RadarDatum[];            // radar

export interface Widget {
  id: string;
  config: WidgetConfig;
  name?: string;
}

export interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DateFilter {
  column: string;
  start: string; // 'YYYY-MM-DD' or '' (unbounded)
  end: string;   // 'YYYY-MM-DD' or '' (unbounded)
}

export interface DatasetAnalysis {
  columns: string[];
  numericColumns: string[];
  barPieColumns: string[];
  lineChartXColumns: string[];
  lineFilterColumns: [string, unknown][];
  dateColumns: string[];
  totalRows: number;
}

export interface DashboardState {
  data: Record<string, unknown>[] | null;
  widgets: Widget[];
  layouts: LayoutItem[];
  analysis: DatasetAnalysis | null;
  title: string;
  description: string;
  dateFilter: DateFilter | null;
}

export interface DashboardRestorePayload {
  data: Record<string, unknown>[];
  widgets: Widget[];
  layouts: LayoutItem[];
  title: string;
  description: string;
  dateFilter?: DateFilter | null;
}

export type DashboardAction =
  | { type: 'LOAD_DATA'; payload: Record<string, unknown>[] }
  | { type: 'ADD_WIDGET'; payload: { id: string; config: WidgetConfig } }
  | { type: 'UPDATE_WIDGET'; payload: { id: string; config: WidgetConfig } }
  | { type: 'RENAME_WIDGET'; payload: { id: string; name: string } }
  | { type: 'REMOVE_WIDGET'; payload: string }
  | { type: 'UPDATE_LAYOUTS'; payload: LayoutItem[] }
  | { type: 'SET_DASHBOARD_TITLE'; payload: string }
  | { type: 'SET_DASHBOARD_DESCRIPTION'; payload: string }
  | { type: 'RESTORE_DASHBOARD'; payload: DashboardRestorePayload }
  | { type: 'SET_DATE_FILTER'; payload: DateFilter | null }
  | { type: 'CLEAR_ALL' };
