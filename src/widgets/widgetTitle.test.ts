import { describe, it, expect } from 'vitest';
import { widgetTitle, defaultName } from './widgetTitle';
import type { Widget } from '@/types';

describe('widgetTitle', () => {
  it('falls back to the auto name for a chart with no override', () => {
    const widget: Widget = { id: '1', config: { type: 'pieChart', column: 'gender' } };
    expect(widgetTitle(widget)).toBe('Pie Chart for gender');
  });

  it('uses the custom name when present', () => {
    const widget: Widget = { id: '1', name: 'My Pie', config: { type: 'pieChart', column: 'gender' } };
    expect(widgetTitle(widget)).toBe('My Pie');
  });

  it('falls back to the auto name when the override is empty', () => {
    const widget: Widget = { id: '1', name: '', config: { type: 'pieChart', column: 'gender' } };
    expect(widgetTitle(widget)).toBe('Pie Chart for gender');
  });
});

describe('defaultName', () => {
  it('names a scatter plot from its columns', () => {
    expect(defaultName({ type: 'scatterPlot', xColumn: 'age', yColumn: 'score' })).toBe('age vs score');
  });

  it('names a note "Note"', () => {
    expect(defaultName({ type: 'note', text: 'hi' })).toBe('Note');
  });
});
