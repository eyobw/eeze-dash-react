import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import AreaChartWidget from './AreaChartWidget';

describe('AreaChartWidget', () => {
  it('renders a time series (numeric x) without crashing', () => {
    const data = [
      { key: 'v', values: [{ x: Date.UTC(2026, 0, 1), y: 1 }, { x: Date.UTC(2026, 1, 1), y: 2 }] },
    ];
    const { container } = render(<AreaChartWidget data={data} />);
    expect(container).toBeTruthy();
  });

  it('renders a categorical series (string x) without crashing', () => {
    const data = [{ key: 'v', values: [{ x: 'a', y: 1 }, { x: 'b', y: 2 }] }];
    const { container } = render(<AreaChartWidget data={data} />);
    expect(container).toBeTruthy();
  });
});
