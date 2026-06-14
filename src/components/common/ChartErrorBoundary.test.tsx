import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ChartErrorBoundary from './ChartErrorBoundary';

function Boom(): never {
  throw new Error('boom');
}

describe('ChartErrorBoundary', () => {
  it('renders children when they do not throw', () => {
    render(
      <ChartErrorBoundary>
        <div>ok content</div>
      </ChartErrorBoundary>
    );
    expect(screen.getByText('ok content')).toBeInTheDocument();
  });

  it('shows a fallback instead of crashing when a child throws', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ChartErrorBoundary>
        <Boom />
      </ChartErrorBoundary>
    );
    expect(screen.getByText(/couldn’t be rendered/)).toBeInTheDocument();
    spy.mockRestore();
  });
});
