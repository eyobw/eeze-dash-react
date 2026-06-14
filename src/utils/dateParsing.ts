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
const ISO_DATETIME_DATE = /^(\d{4})-(\d{2})-(\d{2})T/;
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
    // Validate the calendar date first — new Date() rolls impossible days over
    // (2026-02-30T.. -> Mar 2) instead of rejecting them.
    const ymd = ISO_DATETIME_DATE.exec(s);
    if (!ymd || buildUTC(+ymd[1], +ymd[2] - 1, +ymd[3]) === null) return null;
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

/** True when a column is a date column: > 0 non-empty values and >= 90% parse. */
export function isDateColumn(values: unknown[]): boolean {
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
}

export function parseDateColumn(values: unknown[]): (number | null)[] {
  const strings = values
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim());
  const order = inferSlashOrder(strings);
  return values.map((v) => parseValue(v, order));
}
