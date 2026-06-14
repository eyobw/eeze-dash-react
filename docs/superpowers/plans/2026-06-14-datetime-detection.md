# Datetime Detection & Parsing (sub-project A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Detect date columns and parse date strings into comparable timestamps, dependency-free, with no visible behavior change.

**Architecture:** A new `src/utils/dateParsing.ts` exposes a single `parseDateColumn(values)` that infers a column's slash day/month order once and returns epoch-ms timestamps (or null) per value, covering ISO 8601, slash, and named-month formats. `analyzeColumns` uses it to add a `dateColumns: string[]` field to `DatasetAnalysis`. Strictly additive — no consumer reads `dateColumns` yet (that starts in sub-project B).

**Tech Stack:** TypeScript (strict; `noUncheckedIndexedAccess` NOT enabled), Vitest. Spec: `docs/superpowers/specs/2026-06-14-datetime-detection-design.md`.

---

## File Structure

- **Create:** `src/utils/dateParsing.ts` (the parser), `src/utils/dateParsing.test.ts` (its tests).
- **Modify:** `src/types/index.ts` (`DatasetAnalysis` gains `dateColumns`), `src/utils/dataAnalysis.ts` (`analyzeColumns` computes `dateColumns`), `src/utils/dataAnalysis.test.ts` (detection tests).

**Verification commands:** `npx tsc -b --noEmit` · `npm run lint` · `npm run test -- --run` (single file: append the path).

---

## Task 1: `dateParsing.ts` — `parseDateColumn`

**Files:**
- Create: `src/utils/dateParsing.test.ts`
- Create: `src/utils/dateParsing.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/utils/dateParsing.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { parseDateColumn } from './dateParsing';

describe('parseDateColumn — ISO 8601', () => {
  it('parses ISO date, date-time (Z), and year-month', () => {
    expect(parseDateColumn(['2026-06-14'])).toEqual([Date.UTC(2026, 5, 14)]);
    expect(parseDateColumn(['2026-06-14T10:30:00Z'])).toEqual([Date.UTC(2026, 5, 14, 10, 30, 0)]);
    expect(parseDateColumn(['2026-06'])).toEqual([Date.UTC(2026, 5, 1)]);
  });

  it('treats a zoneless ISO date-time as UTC (host-timezone independent)', () => {
    expect(parseDateColumn(['2026-06-14T10:30'])).toEqual([Date.UTC(2026, 5, 14, 10, 30)]);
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
    // one value forces DD/MM (14>12), another forces MM/DD (14>12) -> not both can parse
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- --run src/utils/dateParsing.test.ts`
Expected: FAIL — `parseDateColumn is not a function` / module not found.

- [ ] **Step 3: Implement `dateParsing.ts`**

Create `src/utils/dateParsing.ts`:

```ts
/**
 * Dependency-free date parsing. `parseDateColumn` infers a column's slash
 * day/month order once, then maps every value to an epoch-ms timestamp (or
 * null). Only string values are candidates; numbers/booleans/empty -> null.
 * Covers ISO 8601, slash (year-first or inferred order), and named-month.
 */

type SlashOrder = 'DMY' | 'MDY';

const MONTHS: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7,
  sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

const MONTH_NAMES = Object.keys(MONTHS).join('|');
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_YEAR_MONTH = /^(\d{4})-(\d{2})$/;
const SLASH = /^(\d{1,4})\/(\d{1,2})\/(\d{1,4})$/;
const MONTH_DAY_YEAR = new RegExp(`^(${MONTH_NAMES})\\s+(\\d{1,2}),?\\s+(\\d{4})$`, 'i');
const DAY_MONTH_YEAR = new RegExp(`^(\\d{1,2})\\s+(${MONTH_NAMES})\\s+(\\d{4})$`, 'i');

/** Build a UTC timestamp from components, rejecting impossible dates via round-trip. */
function buildUTC(year: number, month: number, day: number): number | null {
  const ms = Date.UTC(year, month, day);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month || d.getUTCDate() !== day) {
    return null;
  }
  return ms;
}

function localeOrder(): SlashOrder {
  const lang = typeof navigator !== 'undefined' ? navigator.language : '';
  const region = (lang.split('-')[1] ?? '').toUpperCase();
  return region === 'US' || region === 'CA' ? 'MDY' : 'DMY';
}

function parseISO(s: string): number | null {
  if (ISO_DATETIME.test(s)) {
    const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(s);
    const ms = new Date(hasZone ? s : `${s}Z`).getTime();
    return isNaN(ms) ? null : ms;
  }
  let m = ISO_DATE.exec(s);
  if (m) return buildUTC(+m[1], +m[2] - 1, +m[3]);
  m = ISO_YEAR_MONTH.exec(s);
  if (m) return buildUTC(+m[1], +m[2] - 1, 1);
  return null;
}

function parseSlash(s: string, order: SlashOrder): number | null {
  const m = SLASH.exec(s);
  if (!m) return null;
  const a = +m[1];
  const b = +m[2];
  const c = +m[3];
  if (m[1].length === 4) return buildUTC(a, b - 1, c); // year-first YYYY/MM/DD
  if (m[3].length !== 4) return null; // require 4-digit year last
  return order === 'DMY' ? buildUTC(c, b - 1, a) : buildUTC(c, a - 1, b);
}

function parseNamedMonth(s: string): number | null {
  let m = MONTH_DAY_YEAR.exec(s);
  if (m) return buildUTC(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  m = DAY_MONTH_YEAR.exec(s);
  if (m) return buildUTC(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  return null;
}

function inferSlashOrder(strings: string[]): SlashOrder {
  let sawDMY = false;
  let sawMDY = false;
  for (const s of strings) {
    const m = SLASH.exec(s);
    if (!m || m[1].length === 4) continue; // skip non-slash and year-first
    if (+m[1] > 12) sawDMY = true;
    if (+m[2] > 12) sawMDY = true;
  }
  if (sawDMY && !sawMDY) return 'DMY';
  if (sawMDY && !sawDMY) return 'MDY';
  return localeOrder(); // none disambiguate, or contradiction -> conflicting values fail validation
}

function parseValue(value: unknown, order: SlashOrder): number | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (s === '') return null;
  return parseISO(s) ?? parseSlash(s, order) ?? parseNamedMonth(s);
}

export function parseDateColumn(values: unknown[]): (number | null)[] {
  const strings = values
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim());
  const order = inferSlashOrder(strings);
  return values.map((v) => parseValue(v, order));
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- --run src/utils/dateParsing.test.ts`
Expected: PASS (all cases).

- [ ] **Step 5: Typecheck and lint**

```bash
npx tsc -b --noEmit
npm run lint
```
Expected: both clean.

- [ ] **Step 6: Commit**

```bash
git add src/utils/dateParsing.ts src/utils/dateParsing.test.ts
git commit -m "Add dependency-free date column parser"
```

---

## Task 2: `analyzeColumns` — `dateColumns`

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/utils/dataAnalysis.ts`
- Test: `src/utils/dataAnalysis.test.ts`

- [ ] **Step 1: Write the failing detection tests**

In `src/utils/dataAnalysis.test.ts`, inside the existing `describe('analyzeColumns', () => { ... })` block, add:

```ts
  it('detects an ISO date column, excluding numeric and text columns', () => {
    const rows = [
      { id: 1, created: '2026-01-15', amount: 10, label: 'a' },
      { id: 2, created: '2026-02-20', amount: 20, label: 'b' },
      { id: 3, created: '2026-03-25', amount: 30, label: 'c' },
    ];
    const result = analyzeColumns(rows);
    expect(result.dateColumns).toContain('created');
    expect(result.dateColumns).not.toContain('amount');
    expect(result.dateColumns).not.toContain('label');
    expect(result.dateColumns).not.toContain('id');
  });

  it('qualifies a column at the 90% threshold but not below it', () => {
    const mostlyDates = Array.from({ length: 10 }, (_, i) => ({
      d: i === 0 ? 'nope' : `2026-01-${String(i + 1).padStart(2, '0')}`,
    }));
    expect(analyzeColumns(mostlyDates).dateColumns).toContain('d');

    const mostlyText = Array.from({ length: 10 }, (_, i) => ({
      d: i < 9 ? 'nope' : '2026-01-01',
    }));
    expect(analyzeColumns(mostlyText).dateColumns).not.toContain('d');
  });

  it('returns an empty dateColumns array for empty data', () => {
    expect(analyzeColumns([]).dateColumns).toEqual([]);
  });
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm run test -- --run src/utils/dataAnalysis.test.ts`
Expected: FAIL — `dateColumns` is `undefined` (and a TypeScript error that `dateColumns` is not on `DatasetAnalysis`).

- [ ] **Step 3: Add `dateColumns` to the `DatasetAnalysis` type**

In `src/types/index.ts`, add the field to the interface:

```ts
export interface DatasetAnalysis {
  columns: string[];
  numericColumns: string[];
  barPieColumns: string[];
  lineChartXColumns: string[];
  lineFilterColumns: [string, unknown][];
  dateColumns: string[];
  totalRows: number;
}
```

- [ ] **Step 4: Compute `dateColumns` in `analyzeColumns`**

In `src/utils/dataAnalysis.ts`, add the import at the top (next to the existing imports):

```ts
import { parseDateColumn } from '@/utils/dateParsing';
```

Add `dateColumns: []` to the empty-data early-return object (alongside the other empty arrays). Then, in the main body, after `lineFilterColumns` is built and before the `return`, compute:

```ts
  const dateColumns = columns.filter((col) => {
    const values = data.map((row) => row[col]);
    const parsed = parseDateColumn(values);
    let nonEmpty = 0;
    let ok = 0;
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) {
        continue;
      }
      nonEmpty += 1;
      if (parsed[i] !== null) ok += 1;
    }
    return nonEmpty > 0 && ok / nonEmpty >= 0.9;
  });
```

Add `dateColumns,` to the main `return { ... }` object (alongside `lineFilterColumns`).

- [ ] **Step 5: Run the tests to verify they pass**

```bash
npm run test -- --run src/utils/dataAnalysis.test.ts
```
Expected: PASS — the new detection tests pass and every pre-existing `analyzeColumns` test still passes (the change is additive).

- [ ] **Step 6: Full suite, typecheck, lint**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```
Expected: all clean / all pass (no other suite is affected, since nothing reads `dateColumns` yet).

- [ ] **Step 7: Commit**

```bash
git add src/types/index.ts src/utils/dataAnalysis.ts src/utils/dataAnalysis.test.ts
git commit -m "Detect date columns in analyzeColumns"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** hand-rolled dependency-free parser (Task 1) · only string values are candidates, numbers/booleans/empty → null (`parseValue` guard + tests) · single shared `parseDateColumn` (Task 1, consumed by `analyzeColumns` in Task 2) · ISO date/date-time/year-month, slash year-first + inferred order, named-month both orders/abbrev/case-insensitive (`parseISO`/`parseSlash`/`parseNamedMonth` + tests) · per-column order inference with >12 disambiguation and locale fallback (`inferSlashOrder`/`localeOrder` + tests) · contradiction → conflicting values fail validation (test asserts a null) · round-trip rejection of impossible dates + zoneless-datetime-as-UTC (`buildUTC`, the `+'Z'` branch, + tests) · 90% detection threshold and additive `dateColumns` with no behavior change (Task 2, individual-property assertions preserved) · empty-data → `dateColumns: []`.

**Placeholder scan:** none — every step has complete code and exact commands.

**Type consistency:** `parseDateColumn(values: unknown[]): (number | null)[]` is defined in Task 1 and called identically in Task 2; `SlashOrder` is internal to `dateParsing.ts`; `dateColumns: string[]` is added to `DatasetAnalysis` (Task 2 Step 3) before `analyzeColumns` returns it (Step 4). With `noUncheckedIndexedAccess` off, `m[1]`/`parsed[i]`/`MONTHS[key]` are non-optional, so the code typechecks as written. The detection loop's empty-value rule matches `parseValue`'s (null/undefined/empty/whitespace), so `nonEmpty` and the parse results stay aligned.

**Known residuals (by design, per spec):** epoch integers, 2-digit years, and time-only values are not detected; date columns remain in `barPieColumns`/`lineChartXColumns` (reclassification is sub-project B); locale-fallback tests mutate `navigator.language` and restore it in `afterEach`.
