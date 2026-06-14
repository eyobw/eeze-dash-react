import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DashboardToolbar from './DashboardToolbar';

function setup(overrides = {}) {
  const props = {
    onExportJson: vi.fn(),
    onImportFile: vi.fn(),
    onImportData: vi.fn(),
    onExportPng: vi.fn(),
    onExportPdf: vi.fn(),
    onClear: vi.fn(),
    onShare: vi.fn(),
    error: null,
    shareNotice: null,
    ...overrides,
  };
  render(<DashboardToolbar {...props} />);
  return props;
}

describe('DashboardToolbar', () => {
  it('calls onExportJson when Export Dashboard is clicked', () => {
    const props = setup();
    fireEvent.click(screen.getByText('Export Dashboard'));
    expect(props.onExportJson).toHaveBeenCalledTimes(1);
  });

  it('calls onImportFile with the chosen dashboard file', () => {
    const props = setup();
    const input = screen.getByLabelText('Import dashboard file');
    const file = new File(['{}'], 'dash.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(props.onImportFile).toHaveBeenCalledWith(file);
  });

  it('calls onImportData with the chosen data file', () => {
    const props = setup();
    const input = screen.getByLabelText('Import data file');
    const file = new File(['a,b\n1,2'], 'data.csv', { type: 'text/csv' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(props.onImportData).toHaveBeenCalledWith(file);
  });

  it('shows an error when provided', () => {
    setup({ error: 'Not valid JSON.' });
    expect(screen.getByText('Not valid JSON.')).toBeInTheDocument();
  });

  it('calls onExportPng and onExportPdf when those buttons are clicked', () => {
    const props = setup();
    fireEvent.click(screen.getByText('Export PNG'));
    fireEvent.click(screen.getByText('Export PDF'));
    expect(props.onExportPng).toHaveBeenCalledTimes(1);
    expect(props.onExportPdf).toHaveBeenCalledTimes(1);
  });

  it('calls onShare when Share link is clicked', () => {
    const props = setup();
    fireEvent.click(screen.getByText('Share link'));
    expect(props.onShare).toHaveBeenCalledTimes(1);
  });

  it('shows the share notice when provided', () => {
    setup({ shareNotice: 'Link copied.' });
    expect(screen.getByText('Link copied.')).toBeInTheDocument();
  });
});
