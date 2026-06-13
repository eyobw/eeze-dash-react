import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { DashboardProvider, useDashboard } from '@/context/DashboardContext';
import { useWidgetData } from './useWidgetData';

const rows = [
  { city: 'Helsinki', gender: 'F' },
  { city: 'Helsinki', gender: 'M' },
  { city: 'Espoo', gender: 'F' },
];

function wrapper({ children }: { children: ReactNode }) {
  return <DashboardProvider>{children}</DashboardProvider>;
}

beforeEach(() => sessionStorage.clear());

describe('useWidgetData', () => {
  it('derives chart data from the loaded dataset', () => {
    const { result } = renderHook(
      () => {
        const { loadData } = useDashboard();
        const data = useWidgetData({ type: 'pieChart', column: 'city' });
        return { loadData, data };
      },
      { wrapper }
    );

    act(() => result.current.loadData(rows));

    expect(result.current.data).toEqual([
      { key: 'Helsinki', value: 2 },
      { key: 'Espoo', value: 1 },
    ]);
  });
});
