import { useEffect, useCallback } from 'react';
import type { Widget, LayoutItem, DateFilter } from '@/types';
import {
  saveData,
  loadData,
  saveDashboard,
  loadDashboard,
  clearAll,
} from '@/utils/sessionStorageHelper';

interface PersistenceResult {
  restoreSession: () => {
    data: Record<string, unknown>[] | null;
    widgets: Widget[];
    layouts: LayoutItem[];
    title: string;
    description: string;
    dateFilter: DateFilter | null;
  };
  persistData: (data: Record<string, unknown>[]) => void;
  clearSession: () => void;
}

export function useDashboardPersistence(): PersistenceResult {
  const restoreSession = useCallback(() => {
    const data = loadData();
    const dashboard = loadDashboard();
    return {
      data,
      widgets: dashboard?.widgets ?? [],
      layouts: dashboard?.layouts ?? [],
      title: dashboard?.title ?? '',
      description: dashboard?.description ?? '',
      dateFilter: dashboard?.dateFilter ?? null,
    };
  }, []);

  const persistData = useCallback((data: Record<string, unknown>[]) => {
    saveData(data);
  }, []);

  const clearSession = useCallback(() => {
    clearAll();
  }, []);

  return { restoreSession, persistData, clearSession };
}

/**
 * Auto-save effect: call this inside the provider.
 */
export function useAutoSave(
  title: string,
  description: string,
  widgets: Widget[],
  layouts: LayoutItem[],
  dateFilter: DateFilter | null,
  hasData: boolean
): void {
  useEffect(() => {
    if (hasData) {
      saveDashboard(title, description, widgets, layouts, dateFilter);
    }
  }, [title, description, widgets, layouts, dateFilter, hasData]);
}
