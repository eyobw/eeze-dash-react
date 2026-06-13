import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import InlineEdit from './InlineEdit';

describe('InlineEdit', () => {
  it('shows the value and commits a change on blur', () => {
    const onCommit = vi.fn();
    render(<InlineEdit value="Hello" onCommit={onCommit} ariaLabel="title" />);
    fireEvent.click(screen.getByText('Hello'));
    const input = screen.getByLabelText('title');
    fireEvent.change(input, { target: { value: 'World' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith('World');
  });

  it('does not commit when the value is unchanged', () => {
    const onCommit = vi.fn();
    render(<InlineEdit value="Hello" onCommit={onCommit} ariaLabel="title" />);
    fireEvent.click(screen.getByText('Hello'));
    fireEvent.blur(screen.getByLabelText('title'));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('cancels on Escape without committing', () => {
    const onCommit = vi.fn();
    render(<InlineEdit value="Hello" onCommit={onCommit} ariaLabel="title" />);
    fireEvent.click(screen.getByText('Hello'));
    const input = screen.getByLabelText('title');
    fireEvent.change(input, { target: { value: 'World' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('does not commit if a blur fires after Escape', () => {
    const onCommit = vi.fn();
    render(<InlineEdit value="Hello" onCommit={onCommit} ariaLabel="title" />);
    fireEvent.click(screen.getByText('Hello'));
    const input = screen.getByLabelText('title');
    fireEvent.change(input, { target: { value: 'World' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('shows a placeholder when the value is empty', () => {
    render(<InlineEdit value="" onCommit={() => {}} ariaLabel="title" placeholder="Untitled" />);
    expect(screen.getByText('Untitled')).toBeInTheDocument();
  });
});
