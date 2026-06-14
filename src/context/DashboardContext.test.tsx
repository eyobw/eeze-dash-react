import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { DashboardProvider, useDashboard } from './DashboardContext';

function wrapper({ children }: { children: ReactNode }) {
  return <DashboardProvider>{children}</DashboardProvider>;
}

beforeEach(() => sessionStorage.clear());

describe('DashboardContext', () => {
  it('rename sets, then a blank rename clears, the name override', () => {
    const { result } = renderHook(() => useDashboard(), { wrapper });
    act(() => result.current.addWidget({ type: 'pieChart', column: 'gender' }));
    const id = result.current.state.widgets[0]!.id;

    act(() => result.current.renameWidget(id, 'My Pie'));
    expect(result.current.state.widgets[0]!.name).toBe('My Pie');

    act(() => result.current.renameWidget(id, '   '));
    expect(result.current.state.widgets[0]!.name).toBeUndefined();
  });

  it('updateWidget replaces config but preserves a custom name', () => {
    const { result } = renderHook(() => useDashboard(), { wrapper });
    act(() => result.current.addWidget({ type: 'pieChart', column: 'gender' }));
    const id = result.current.state.widgets[0]!.id;

    act(() => result.current.renameWidget(id, 'My Pie'));
    act(() => result.current.updateWidget(id, { type: 'pieChart', column: 'city' }));

    expect(result.current.state.widgets[0]!.name).toBe('My Pie');
    expect(result.current.state.widgets[0]!.config).toEqual({ type: 'pieChart', column: 'city' });
  });

  it('clearDashboard resets the title and description', () => {
    const { result } = renderHook(() => useDashboard(), { wrapper });
    act(() => result.current.setDashboardTitle('Sales 2026'));
    act(() => result.current.setDashboardDescription('Regional tracker'));
    expect(result.current.state.title).toBe('Sales 2026');

    act(() => result.current.clearDashboard());
    expect(result.current.state.title).toBe('');
    expect(result.current.state.description).toBe('');
  });
});
