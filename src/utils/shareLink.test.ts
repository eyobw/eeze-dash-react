import { describe, it, expect, vi } from 'vitest';
import { encodeDashboard, decodeDashboard, MAX_SHARE_PAYLOAD } from './shareLink';
import type { DashboardState } from '@/types';

const state: DashboardState = {
  data: [{ a: 1, when: '2026-01-01' }, { a: 2, when: '2026-02-01' }],
  widgets: [{ id: 'w1', config: { type: 'note', text: 'hi' } }],
  layouts: [{ i: 'w1', x: 0, y: 0, w: 4, h: 4 }],
  analysis: null,
  title: 'Shared Dash',
  description: 'desc',
  dateFilter: { column: 'when', start: '2026-01-01', end: '2026-12-31' },
};

describe('shareLink', () => {
  it('round-trips a dashboard through encode/decode', async () => {
    const payload = await encodeDashboard(state);
    const restored = await decodeDashboard(payload);
    expect(restored).not.toBeNull();
    expect(restored).toMatchObject({
      data: state.data,
      widgets: state.widgets,
      layouts: state.layouts,
      title: 'Shared Dash',
      description: 'desc',
      dateFilter: { column: 'when', start: '2026-01-01', end: '2026-12-31' },
    });
  });

  it('returns null for a tampered or unknown payload', async () => {
    expect(await decodeDashboard('garbage!!!')).toBeNull();
    expect(await decodeDashboard('9abc')).toBeNull(); // unknown scheme
    expect(await decodeDashboard('')).toBeNull();
  });

  it('keeps a small dashboard well under the size cap', async () => {
    const payload = await encodeDashboard(state);
    expect(payload.length).toBeLessThan(MAX_SHARE_PAYLOAD);
  });

  it('falls back to the raw scheme when CompressionStream is unavailable', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    try {
      const payload = await encodeDashboard(state);
      expect(payload[0]).toBe('0'); // raw scheme, not gzip
      expect((await decodeDashboard(payload))?.title).toBe('Shared Dash');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
