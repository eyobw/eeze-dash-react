import { describe, it, expect, afterEach } from 'vitest';
import { parseDateColumn, isDateColumn } from './dateParsing';

describe('parseDateColumn — ISO 8601', () => {
  it('parses ISO date, date-time (Z), and year-month', () => {
    expect(parseDateColumn(['2026-06-14'])).toEqual([Date.UTC(2026, 5, 14)]);
    expect(parseDateColumn(['2026-06-14T10:30:00Z'])).toEqual([Date.UTC(2026, 5, 14, 10, 30, 0)]);
    expect(parseDateColumn(['2026-06'])).toEqual([Date.UTC(2026, 5, 1)]);
  });

  it('treats a zoneless ISO date-time as UTC (host-timezone independent)', () => {
    expect(parseDateColumn(['2026-06-14T10:30'])).toEqual([Date.UTC(2026, 5, 14, 10, 30)]);
  });

  it('rejects an ISO date-time whose calendar date is impossible', () => {
    // new Date() would roll these over to a wrong day; they must be null.
    expect(parseDateColumn(['2026-02-30T10:30Z'])).toEqual([null]);
    expect(parseDateColumn(['2026-04-31T00:00:00Z'])).toEqual([null]);
    expect(parseDateColumn(['2026-02-29T00:00Z'])).toEqual([null]); // 2026 is not a leap year
    // a valid date-time on the same shape still parses
    expect(parseDateColumn(['2026-02-28T00:00Z'])).toEqual([Date.UTC(2026, 1, 28)]);
  });
});

describe('parseDateColumn — mixed formats in one column', () => {
  it('parses ISO, slash, and named-month together', () => {
    expect(parseDateColumn(['2026-06-14', '2026/06/14', 'June 14, 2026'])).toEqual([
      Date.UTC(2026, 5, 14),
      Date.UTC(2026, 5, 14),
      Date.UTC(2026, 5, 14),
    ]);
  });
});

describe('parseDateColumn — slash', () => {
  it('parses unambiguous year-first YYYY/MM/DD', () => {
    expect(parseDateColumn(['2026/06/14'])).toEqual([Date.UTC(2026, 5, 14)]);
  });

  it('infers DD/MM when a value has a first component > 12', () => {
    expect(parseDateColumn(['14/06/2026', '03/06/2026'])).toEqual([
      Date.UTC(2026, 5, 14),
      Date.UTC(2026, 5, 3),
    ]);
  });

  it('infers MM/DD when a value has a second component > 12', () => {
    expect(parseDateColumn(['06/14/2026', '06/03/2026'])).toEqual([
      Date.UTC(2026, 5, 14),
      Date.UTC(2026, 5, 3),
    ]);
  });

  it('drops a value when the column has contradictory slash orders', () => {
    const result = parseDateColumn(['14/03/2026', '03/14/2026']);
    expect(result.some((v) => v === null)).toBe(true);
  });
});

describe('parseDateColumn — named month', () => {
  it('parses both orders, full and abbreviated, case-insensitively', () => {
    expect(parseDateColumn(['June 14, 2026'])).toEqual([Date.UTC(2026, 5, 14)]);
    expect(parseDateColumn(['14 June 2026'])).toEqual([Date.UTC(2026, 5, 14)]);
    expect(parseDateColumn(['jun 14 2026'])).toEqual([Date.UTC(2026, 5, 14)]);
  });
});

describe('parseDateColumn — rejects and ignores', () => {
  it('returns null for impossible dates', () => {
    expect(parseDateColumn(['2026-02-30'])).toEqual([null]);
    expect(parseDateColumn(['13/13/2026'])).toEqual([null]);
  });

  it('returns null for empty, whitespace, and non-string values', () => {
    expect(parseDateColumn(['', '   ', null, undefined, 5, true])).toEqual([
      null, null, null, null, null, null,
    ]);
  });

  it('returns null for a bare year or a lone month name', () => {
    expect(parseDateColumn(['2026', 'June'])).toEqual([null, null]);
  });

  it('returns ascending timestamps for chronological strings', () => {
    const [a, b, c] = parseDateColumn(['2026-01-01', '2026-06-14', '2026-12-31']);
    expect(a! < b! && b! < c!).toBe(true);
  });
});

describe('isDateColumn', () => {
  it('is true for a clean date column', () => {
    expect(isDateColumn(['2026-01-01', '2026-02-01', '2026-03-01'])).toBe(true);
  });

  it('is false for numeric, text, and all-empty columns', () => {
    expect(isDateColumn([1, 2, 3])).toBe(false);
    expect(isDateColumn(['a', 'b', 'c'])).toBe(false);
    expect(isDateColumn(['', '   ', null])).toBe(false);
  });

  it('respects the 90% threshold', () => {
    const mostly = Array.from({ length: 10 }, (_, i) => (i === 0 ? 'nope' : '2026-01-01'));
    expect(isDateColumn(mostly)).toBe(true);
    const few = Array.from({ length: 10 }, (_, i) => (i < 9 ? 'nope' : '2026-01-01'));
    expect(isDateColumn(few)).toBe(false);
  });
});

describe('parseDateColumn — locale fallback for all-ambiguous slash', () => {
  const original = Object.getOwnPropertyDescriptor(window.navigator, 'language');
  const setLanguage = (value: string) =>
    Object.defineProperty(window.navigator, 'language', { value, configurable: true });

  afterEach(() => {
    if (original) Object.defineProperty(window.navigator, 'language', original);
  });

  it('uses MM/DD for a US locale', () => {
    setLanguage('en-US');
    expect(parseDateColumn(['03/04/2026'])).toEqual([Date.UTC(2026, 2, 4)]); // March 4
  });

  it('uses DD/MM for a non-US locale', () => {
    setLanguage('fr-FR');
    expect(parseDateColumn(['03/04/2026'])).toEqual([Date.UTC(2026, 3, 3)]); // April 3
  });
});
