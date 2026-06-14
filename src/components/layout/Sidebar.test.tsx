import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Sidebar from './Sidebar';

function setup(overrides = {}) {
  const props = {
    open: true,
    onToggle: vi.fn(),
    onOpenChart: vi.fn(),
    onAddNote: vi.fn(),
    activeTab: 'dashboard' as const,
    onTabChange: vi.fn(),
    ...overrides,
  };
  render(<Sidebar {...props} />);
  return props;
}

describe('Sidebar', () => {
  it('renders item labels as text when open', () => {
    setup({ open: true });
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Tables')).toBeInTheDocument();
    expect(screen.getByText('Histogram')).toBeInTheDocument();
    expect(screen.getByText('Add note')).toBeInTheDocument();
  });

  it('hides label text but keeps items reachable by accessible name when collapsed', () => {
    setup({ open: false });
    // No visible label text...
    expect(screen.queryByText('Histogram')).not.toBeInTheDocument();
    expect(screen.queryByText('Add note')).not.toBeInTheDocument();
    // ...but the icon-only buttons keep an accessible name (aria-label).
    expect(screen.getByRole('button', { name: 'Histogram' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add note' })).toBeInTheDocument();
  });

  it('toggle button reflects collapse state', () => {
    const props = setup({ open: true });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(props.onToggle).toHaveBeenCalledTimes(1);
  });

  it('shows an Expand control when collapsed', () => {
    setup({ open: false });
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Collapse sidebar' })).not.toBeInTheDocument();
  });

  it('opens a chart config when a chart item is clicked', () => {
    const props = setup({ open: true });
    fireEvent.click(screen.getByRole('button', { name: 'Histogram' }));
    expect(props.onOpenChart).toHaveBeenCalledWith('histogram');
  });

  it('switches tabs and adds a note', () => {
    const props = setup({ open: true });
    fireEvent.click(screen.getByRole('button', { name: 'Tables' }));
    expect(props.onTabChange).toHaveBeenCalledWith('table');
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(props.onAddNote).toHaveBeenCalledTimes(1);
  });
});
