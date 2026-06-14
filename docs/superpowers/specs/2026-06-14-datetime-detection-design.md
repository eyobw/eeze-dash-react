# Datetime Detection & Parsing (sub-project A) — Design

**Date:** 2026-06-14
**Branch:** `feat/datetime-detection`
**Status:** Approved (pending spec review)

## Context

This is **sub-project A** of a larger datetime feature, decomposed (and approved) as:

- **A — Date detection & parsing (foundation).** ← *this spec*
- **B — Chronological Line & Area** (date X-axis, time-ordered, date-formatted labels).
- **C — Bucketing & aggregation on Line/Area** (new ConfigModal "select" field kind; Bucket day/month/year + Measure count/sum/avg when X is a date).
- **D — Date-range filtering.**

A is the foundation B/C/D build on. It is **strictly additive**: it adds date *detection* and a parsing module but makes **no visible UI or behavior change** — existing charts and column classifications are untouched. Reclassifying date columns out of other sources happens in B, not here.

## Problem

`analyzeColumns` types columns only as **numeric** (`typeof === 'number'`) vs categorical-by-unique-count. Dates arrive as strings and are treated as plain categories, so nothing downstream can sort chronologically, format dates, or bucket by time. A needs to (1) recognize which columns are dates and (2) turn date strings into comparable timestamps — with **broad/locale** format coverage and an explicit rule for day/month ambiguity.

## Decisions

- **Hand-rolled, dependency-free parser.** The accepted format set is bounded, and the per-column day/month order inference is custom logic regardless; a library would only replace the easy "known-format string → Date" step while risking over-acceptance (silent misparses). No new dependency.
- **Only string values are date candidates.** Numbers, booleans, and null/undefined are never coerced — numeric columns stay numeric. (Epoch-integer timestamps are therefore out of scope for A.)
- **One shared function** `parseDateColumn` is the single source of truth, used by both detection here and by B/C/D later — no stored per-column format metadata to go stale.
- **Broad/locale formats:** ISO 8601, slash dates (with per-column inferred order, plus unambiguous year-first), and named-month. See families below.
- **Detection threshold:** a column is a date column when **≥90%** of its non-empty values parse.
- **Ambiguity:** resolved per column by scanning values; unresolved slash columns fall back to the **browser locale** and record the assumption.

## Module — `src/utils/dateParsing.ts`

```ts
/** Parse every value in a column to an epoch-ms timestamp (or null).
 *  Only string values are candidates; numbers/booleans/empty -> null.
 *  The slash day/month order is inferred once from the whole column. */
export function parseDateColumn(values: unknown[]): (number | null)[];
```

`parseDateColumn` runs in two passes:

1. **Infer the slash order for the column** (only relevant if slash values are present): scan all string values matching `d/d/yyyy`. If any has its **first** component > 12 → order is `DD/MM`. If any has its **second** component > 12 → order is `MM/DD`. If both appear (contradiction), slash values will fail to parse (the column is not a consistent date column). If none disambiguate, fall back to the **browser locale** via `navigator.language` (a region of `US`/`CA` → `MM/DD`, otherwise `DD/MM`).
2. **Parse each value** against the format families (below), returning epoch ms or `null`. Empty values (`null`, `undefined`, `''`, whitespace-only) and non-strings → `null`.

### Format families (each validates ranges and round-trips to reject impossible dates like `2026-02-30`)

- **ISO 8601** — regex-gated, then parsed:
  - `YYYY-MM-DD`
  - `YYYY-MM-DDThh:mm[:ss[.sss]][Z|±hh:mm]`
  - `YYYY-MM` (year-month → first of month)
- **Slash** —
  - `YYYY/MM/DD` (4-digit first component → unambiguous year-first)
  - `D/D/YYYY` with order from the column inference (4-digit year required; 2-digit years are not accepted, to avoid extra ambiguity)
- **Named-month** (case-insensitive; full names and 3-letter abbreviations):
  - `Month D, YYYY` / `Month D YYYY` (e.g. `June 14, 2026`, `Jun 14 2026`)
  - `D Month YYYY` (e.g. `14 June 2026`)

A value is parsed by trying each family; the slash family uses the column-inferred order. ISO and named-month are unambiguous per value, so a column may even mix ISO + named-month and still parse.

### Validation

- **Component-built families** (slash, named-month, `YYYY-MM`, `YYYY-MM-DD`): build via `Date.UTC(y, m-1, d)`, then **round-trip** — re-extract UTC year/month/day and confirm they equal the inputs. This rejects impossible dates the `Date` constructor would otherwise roll over (`2026-02-30` → not Mar 2). These have no timezone, so UTC construction keeps ordering/bucketing consistent regardless of the host timezone.
- **ISO date-time with a time/zone** (`...Thh:mm...`, optional `Z`/offset): the strict regex already fixes the shape, so parse the matched string with `new Date(str)` (which is offset-aware) and accept it iff the result is not `NaN`. JS already returns Invalid Date for impossible ISO instants, so no separate round-trip is needed (and a UTC-component round-trip would be wrong once an offset is involved).

## Detection — `analyzeColumns` (`src/utils/dataAnalysis.ts`)

For each column, run `parseDateColumn` over its values. Let `nonEmpty` = count of values that are not `null`/`undefined`/`''`/whitespace, and `parsed` = count of non-null results. The column is a **date column** when `nonEmpty > 0` and `parsed / nonEmpty >= 0.9`.

Add the result to the analysis:

```ts
export interface DatasetAnalysis {
  // ...existing fields unchanged...
  dateColumns: string[];
}
```

Empty dataset → `dateColumns: []` (alongside the other empty arrays). **Existing fields (`numericColumns`, `barPieColumns`, `lineChartXColumns`, `lineFilterColumns`) are unchanged** — date columns are *also* listed in `dateColumns`, additively. No consumer reads `dateColumns` yet (that begins in B), so there is no behavior change in A.

## Error handling & edge cases

- Mixed/garbage column (below 90%) → not a date column; `parseDateColumn` still returns `null` for the unparseable values.
- Contradictory slash order in one column → slash values fail → column won't reach 90% → not a date column.
- Impossible dates (`2026-02-30`, `13/13/2026`) → `null`.
- Numeric columns (years like `2020`, epoch ints) → never detected (non-string).
- A single token like `"June"` (no day/year) → `null`.
- Whitespace and surrounding spaces are trimmed before matching.

## Testing (behavior-first) — `src/utils/dateParsing.test.ts` + additions to `dataAnalysis.test.ts`

**`parseDateColumn`:**
- ISO date, ISO date-time with `Z`, `YYYY-MM` → correct timestamps.
- `YYYY/MM/DD` (year-first) → parsed.
- Slash `DD/MM/YYYY` inferred via a value with first component > 12 (e.g. `14/06/2026`); `MM/DD/YYYY` inferred via second component > 12.
- All-ambiguous slash column (every component ≤ 12) → uses locale fallback (test both a `US`-ish and a non-US `navigator.language`, mocked).
- Contradictory slash column (one value forces DD/MM, another forces MM/DD) → those values → `null`.
- Named-month in both orders, full and abbreviated, case-insensitive.
- Impossible dates → `null`; empty/whitespace/non-string → `null`; chronological ordering of returned timestamps is correct.

**`analyzeColumns`:**
- A clean ISO date column appears in `dateColumns`; a numeric column and a free-text column do not.
- A column with one bad row out of many still qualifies (≥90%); a column that's mostly non-dates does not.
- Existing analysis fields are unchanged by the addition (the other golden assertions still hold).

## Out of scope (later sub-projects / explicitly excluded)

- Any UI or chart behavior change (B/C/D).
- Epoch-integer timestamps and non-Gregorian calendars.
- 2-digit years.
- Reclassifying date columns out of `barPieColumns`/`lineChartXColumns` (decided in B).
- Time-of-day-only values (e.g. `10:30`).
