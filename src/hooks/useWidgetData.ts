import { useMemo } from 'react';
import type { ChartConfig, ChartData } from '@/types';
import { useDashboard } from '@/context/DashboardContext';
import { deriveChartData } from '@/charts/chartRegistry';
import { applyDateRangeFilter } from '@/utils/dataAnalysis';

/** Derive a widget's chart data from the date-filtered dataset. */
export function useWidgetData(config: ChartConfig): ChartData {
  const { state } = useDashboard();
  return useMemo(
    () => deriveChartData(applyDateRangeFilter(state.data ?? [], state.dateFilter), config),
    [state.data, state.dateFilter, config]
  );
}
