import { describe, it, expect } from 'vitest';
import { serializeDashboard, parseDashboardFile, dashboardSlug } from './dashboardFile';
import type { DashboardState } from '@/types';

const state: DashboardState = {
  data: [{ city: 'Helsinki' }],
  widgets: [{ id: 'w1', config: { type: 'pieChart', column: 'city' } }],
  layouts: [{ i: 'w1', x: 0, y: 0, w: 2, h: 2 }],
  analysis: null,
  title: 'Sales',
  description: 'notes',
  dateFilter: null,
};

describe('serializeDashboard', () => {
  it('produces a versioned envelope with all dashboard fields', () => {
    const parsed = JSON.parse(serializeDashboard(state));
    expect(parsed).toEqual({
      version: 1,
      title: 'Sales',
      description: 'notes',
      widgets: state.widgets,
      layouts: state.layouts,
      data: state.data,
      dateFilter: null,
    });
  });

  it('serializes null data as an empty array', () => {
    const parsed = JSON.parse(serializeDashboard({ ...state, data: null }));
    expect(parsed.data).toEqual([]);
  });
});

describe('parseDashboardFile', () => {
  it('round-trips a serialized dashboard', () => {
    const result = parseDashboardFile(serializeDashboard(state));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.title).toBe('Sales');
      expect(result.payload.data).toEqual(state.data);
      expect(result.payload.widgets).toEqual(state.widgets);
    }
  });

  it('rejects JSON that is not an object', () => {
    expect(parseDashboardFile('42')).toEqual({ ok: false, error: 'Not a dashboard file.' });
  });

  it('rejects invalid JSON', () => {
    const result = parseDashboardFile('{not json');
    expect(result).toEqual({ ok: false, error: 'Not valid JSON.' });
  });

  it('rejects an unsupported version', () => {
    const result = parseDashboardFile(JSON.stringify({ version: 2, data: [], widgets: [], layouts: [] }));
    expect(result.ok).toBe(false);
  });

  it('rejects a file missing data/widgets/layouts arrays', () => {
    const result = parseDashboardFile(JSON.stringify({ version: 1, data: [], widgets: [] }));
    expect(result.ok).toBe(false);
  });

  it('filters invalid widgets and coerces note text', () => {
    const result = parseDashboardFile(
      JSON.stringify({
        version: 1,
        title: '',
        description: '',
        data: [],
        layouts: [],
        widgets: [{ id: 'n', config: { type: 'note' } }, { id: 'b', config: { type: 'bogus' } }],
      })
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.widgets).toEqual([{ id: 'n', config: { type: 'note', text: '' } }]);
    }
  });
});

describe('dashboardSlug', () => {
  it('slugifies a title', () => {
    expect(dashboardSlug('Sales 2026!')).toBe('sales-2026');
  });
  it('falls back to "dashboard" for an empty/blank title', () => {
    expect(dashboardSlug('   ')).toBe('dashboard');
  });
});

it('round-trips a dateFilter through serialize/parse', () => {
  const state = {
    data: [{ d: '2026-01-01' }],
    widgets: [],
    layouts: [],
    analysis: null,
    title: 'T',
    description: '',
    dateFilter: { column: 'd', start: '2026-01-01', end: '2026-06-30' },
  };
  const parsed = parseDashboardFile(serializeDashboard(state as never));
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(parsed.payload.dateFilter).toEqual({ column: 'd', start: '2026-01-01', end: '2026-06-30' });
  }
});

it('defaults dateFilter to null for a file without one, and for a malformed one', () => {
  const noFilter = parseDashboardFile(
    JSON.stringify({ version: 1, title: '', description: '', widgets: [], layouts: [], data: [] })
  );
  expect(noFilter.ok && noFilter.payload.dateFilter).toBeNull();

  const bad = parseDashboardFile(
    JSON.stringify({ version: 1, title: '', description: '', widgets: [], layouts: [], data: [], dateFilter: 42 })
  );
  expect(bad.ok && bad.payload.dateFilter).toBeNull();
});
