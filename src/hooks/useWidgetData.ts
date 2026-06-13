import { useMemo } from 'react';
import type { WidgetConfig, ChartData } from '@/types';
import { useDashboard } from '@/context/DashboardContext';
import { deriveChartData } from '@/charts/chartRegistry';

/** Derive a widget's chart data from the currently loaded dataset. */
export function useWidgetData(config: WidgetConfig): ChartData {
  const { state } = useDashboard();
  return useMemo(
    () => deriveChartData(state.data ?? [], config),
    [state.data, config]
  );
}
