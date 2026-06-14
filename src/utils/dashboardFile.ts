import type { DashboardState, DashboardRestorePayload, Widget, LayoutItem, DateFilter } from '@/types';
import { normalizeWidgets } from '@/utils/sessionStorageHelper';

interface DashboardFile {
  version: 1;
  title: string;
  description: string;
  widgets: Widget[];
  layouts: LayoutItem[];
  data: Record<string, unknown>[];
  dateFilter?: DateFilter | null;
}

function isDateFilter(v: unknown): v is DateFilter {
  if (typeof v !== 'object' || v === null) return false;
  const f = v as Record<string, unknown>;
  return typeof f.column === 'string' && typeof f.start === 'string' && typeof f.end === 'string';
}

/** Serialize the dashboard to a versioned JSON string. */
export function serializeDashboard(state: DashboardState): string {
  const file: DashboardFile = {
    version: 1,
    title: state.title,
    description: state.description,
    widgets: state.widgets,
    layouts: state.layouts,
    data: state.data ?? [],
    dateFilter: state.dateFilter,
  };
  return JSON.stringify(file, null, 2);
}

/** Parse and validate an imported dashboard file. Never throws. */
export function parseDashboardFile(
  text: string
): { ok: true; payload: DashboardRestorePayload } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Not valid JSON.' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Not a dashboard file.' };
  }
  const p = parsed as Record<string, unknown>;
  if (p.version !== 1) {
    return { ok: false, error: 'Unsupported dashboard file version.' };
  }
  if (!Array.isArray(p.data) || !Array.isArray(p.widgets) || !Array.isArray(p.layouts)) {
    return { ok: false, error: 'Dashboard file is missing data, widgets, or layouts.' };
  }
  return {
    ok: true,
    payload: {
      data: p.data as Record<string, unknown>[],
      widgets: normalizeWidgets(p.widgets),
      layouts: p.layouts as LayoutItem[],
      title: typeof p.title === 'string' ? p.title : '',
      description: typeof p.description === 'string' ? p.description : '',
      dateFilter: isDateFilter(p.dateFilter) ? p.dateFilter : null,
    },
  };
}

/** A filename-safe base name derived from the dashboard title. */
export function dashboardSlug(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'dashboard';
}
