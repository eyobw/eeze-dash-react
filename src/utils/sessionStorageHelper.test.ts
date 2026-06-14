import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveData,
  loadData,
  saveDashboard,
  loadDashboard,
  clearAll,
} from './sessionStorageHelper';

beforeEach(() => {
  sessionStorage.clear();
});

describe('sessionStorageHelper', () => {
  it('saves and loads data', () => {
    const data = [{ name: 'Alice', age: 30 }];
    saveData(data);
    const loaded = loadData();
    expect(loaded).toEqual(data);
  });

  it('returns null when no data stored', () => {
    expect(loadData()).toBeNull();
  });

  it('saves and loads dashboard', () => {
    const widgets = [
      { id: '1', name: 'Test', config: { type: 'pieChart' as const, column: 'gender' } },
    ];
    const layouts = [{ i: '1', x: 0, y: 0, w: 2, h: 2 }];
    saveDashboard('My Dashboard', 'Some notes', widgets, layouts);
    const loaded = loadDashboard();
    expect(loaded?.title).toBe('My Dashboard');
    expect(loaded?.description).toBe('Some notes');
    expect(loaded?.widgets).toEqual(widgets);
    expect(loaded?.layouts).toEqual(layouts);
  });

  it('drops widgets that lack a valid config', () => {
    const stored = {
      widgets: [
        { id: '1', name: 'Bad', type: 'pieChart', data: [] },
        { id: '2', name: 'Good', config: { type: 'pieChart', column: 'gender' } },
      ],
    };
    sessionStorage.setItem('eeze_dashboard', JSON.stringify(stored));
    const loaded = loadDashboard();
    expect(loaded?.widgets).toHaveLength(1);
    expect(loaded?.widgets[0].id).toBe('2');
  });

  it('coerces a note widget with missing text to an empty string on load', () => {
    const stored = {
      title: '',
      description: '',
      widgets: [{ id: 'n1', config: { type: 'note' } }],
      layouts: [],
    };
    sessionStorage.setItem('eeze_dashboard', JSON.stringify(stored));
    const loaded = loadDashboard();
    expect(loaded?.widgets).toHaveLength(1);
    expect(loaded?.widgets[0].config).toEqual({ type: 'note', text: '' });
  });

  it('clears all storage', () => {
    saveData([{ a: 1 }]);
    saveDashboard('', '', [], []);
    clearAll();
    expect(loadData()).toBeNull();
    expect(loadDashboard()).toBeNull();
  });
});
