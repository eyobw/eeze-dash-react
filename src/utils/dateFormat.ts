const FORMATTER = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** Format an epoch-ms timestamp as a short UTC date, e.g. "Jun 14, 2026". */
export function formatDate(ms: number): string {
  return FORMATTER.format(ms);
}
