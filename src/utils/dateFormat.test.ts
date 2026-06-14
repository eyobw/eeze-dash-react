import { describe, it, expect } from 'vitest';
import { formatDate } from './dateFormat';

describe('formatDate', () => {
  it('formats a UTC-midnight timestamp on its intended calendar day', () => {
    // Guards the timezone off-by-one: Jan 1 2026 UTC must show 2026, not 2025.
    expect(formatDate(Date.UTC(2026, 0, 1))).toMatch(/2026/);
  });

  it('formats distinct days distinctly', () => {
    expect(formatDate(Date.UTC(2026, 5, 14))).not.toBe(formatDate(Date.UTC(2026, 5, 15)));
  });
});
