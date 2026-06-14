import type { Widget, LayoutItem, DateFilter } from '@/types';
import { CHART_TYPES } from '@/types';

const KEYS = {
  data: 'eeze_data',
  columns: 'eeze_columns',
  dashboard: 'eeze_dashboard',
} as const;

interface StoredDashboard {
  title: string;
  description: string;
  widgets: Widget[];
  layouts: LayoutItem[];
  dateFilter?: DateFilter | null;
}

export function saveData(data: Record<string, unknown>[]): void {
  sessionStorage.setItem(KEYS.data, JSON.stringify(data));
}

export function loadData(): Record<string, unknown>[] | null {
  const raw = sessionStorage.getItem(KEYS.data);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveColumns(columns: string[]): void {
  sessionStorage.setItem(KEYS.columns, JSON.stringify(columns));
}

export function loadColumns(): string[] | null {
  const raw = sessionStorage.getItem(KEYS.columns);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveDashboard(
  title: string,
  description: string,
  widgets: Widget[],
  layouts: LayoutItem[],
  dateFilter?: DateFilter | null
): void {
  const payload: StoredDashboard = {
    title,
    description,
    widgets,
    layouts,
    dateFilter: dateFilter ?? null,
  };
  sessionStorage.setItem(KEYS.dashboard, JSON.stringify(payload));
}

const KNOWN_TYPES = new Set<string>([...CHART_TYPES, 'note']);

function isValidWidget(value: unknown): value is Widget {
  if (typeof value !== 'object' || value === null) return false;
  const w = value as Record<string, unknown>;
  if (typeof w.id !== 'string') return false;
  if (w.name !== undefined && typeof w.name !== 'string') return false;
  const config = w.config as Record<string, unknown> | undefined;
  if (!config || typeof config.type !== 'string' || !KNOWN_TYPES.has(config.type)) {
    return false;
  }
  return true;
}

export function normalizeWidgets(raw: unknown[]): Widget[] {
  return raw
    .filter((w): w is Widget => {
      if (isValidWidget(w)) return true;
      console.warn('Dropping incompatible stored widget', w);
      return false;
    })
    .map((w) =>
      w.config.type === 'note' && typeof (w.config as { text?: unknown }).text !== 'string'
        ? { ...w, config: { type: 'note' as const, text: '' } }
        : w
    );
}

export function loadDashboard(): StoredDashboard | null {
  const raw = sessionStorage.getItem(KEYS.dashboard);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      title?: unknown;
      description?: unknown;
      widgets?: unknown[];
      layouts?: LayoutItem[];
      dateFilter?: unknown;
    };
    const widgets = normalizeWidgets(parsed.widgets ?? []);
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      widgets,
      layouts: parsed.layouts ?? [],
      dateFilter:
        parsed.dateFilter && typeof parsed.dateFilter === 'object'
          ? (parsed.dateFilter as DateFilter)
          : null,
    };
  } catch {
    return null;
  }
}

export function clearAll(): void {
  sessionStorage.removeItem(KEYS.data);
  sessionStorage.removeItem(KEYS.columns);
  sessionStorage.removeItem(KEYS.dashboard);
  // Also clear legacy keys from original app
  sessionStorage.removeItem('data');
  sessionStorage.removeItem('columns');
  sessionStorage.removeItem('dashboard');
}
