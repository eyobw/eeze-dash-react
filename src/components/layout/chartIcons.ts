import {
  LineChart,
  AreaChart,
  PieChart,
  BarChart3,
  BarChartHorizontal,
  BarChartBig,
  ChartColumnStacked,
  ScatterChart,
  Radar,
  ChartCandlestick,
  Donut,
  LayoutGrid,
  BarChart4,
  CircleDot,
  type LucideIcon,
} from 'lucide-react';
import type { ChartType } from '@/types';

/**
 * Sidebar icon for each chart type. Typed `Record<ChartType, LucideIcon>` so a
 * new chart type added to `CHART_TYPES` won't compile until its icon is declared.
 */
export const chartIcons: Record<ChartType, LucideIcon> = {
  lineChart: LineChart,
  areaChart: AreaChart,
  pieChart: PieChart,
  discreteBarChart: BarChart3,
  horizontalBarChart: BarChartHorizontal,
  multiBarChart: BarChartBig,
  stackedBarChart: ChartColumnStacked,
  scatterPlot: ScatterChart,
  radarChart: Radar,
  boxPlotChart: ChartCandlestick,
  donut: Donut,
  treemap: LayoutGrid,
  histogram: BarChart4,
  bubble: CircleDot,
};
