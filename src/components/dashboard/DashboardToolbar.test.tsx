import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DashboardToolbar from './DashboardToolbar';

function setup(overrides = {}) {
  const props = {
    onExportJson: vi.fn(),
    onImportFile: vi.fn(),
    onExportPng: vi.fn(),
    onExportPdf: vi.fn(),
    onClear: vi.fn(),
    importError: null,
    ...overrides,
  };
  render(<DashboardToolbar {...props} />);
  return props;
}

describe('DashboardToolbar', () => {
  it('calls onExportJson when Export JSON is clicked', () => {
    const props = setup();
    fireEvent.click(screen.getByText('Export JSON'));
    expect(props.onExportJson).toHaveBeenCalledTimes(1);
  });

  it('calls onImportFile with the chosen file', () => {
    const props = setup();
    const input = screen.getByLabelText('Import dashboard file');
    const file = new File(['{}'], 'dash.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(props.onImportFile).toHaveBeenCalledWith(file);
  });

  it('shows an import error when provided', () => {
    setup({ importError: 'Not valid JSON.' });
    expect(screen.getByText('Not valid JSON.')).toBeInTheDocument();
  });

  it('calls onExportPng and onExportPdf when those buttons are clicked', () => {
    const props = setup();
    fireEvent.click(screen.getByText('Export PNG'));
    fireEvent.click(screen.getByText('Export PDF'));
    expect(props.onExportPng).toHaveBeenCalledTimes(1);
    expect(props.onExportPdf).toHaveBeenCalledTimes(1);
  });
});
