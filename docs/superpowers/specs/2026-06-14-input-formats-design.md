# Input Formats (TSV + NDJSON) — Design

**Date:** 2026-06-14
**Branch:** `feat/input-formats`
**Status:** Approved (pending spec review)

## Problem

Data upload only accepts CSV and JSON, and a parse failure is swallowed with a
`console.error` (no user feedback). This sub-project adds **TSV** and **NDJSON** input
formats and surfaces upload errors inline. Excel is explicitly deferred (SheetJS's npm
package is the vulnerable 0.18.5; the patched build is CDN-only — a dependency decision to
make separately).

## Decisions

- **No new dependency.** TSV reuses the existing CSV parser with a delimiter parameter;
  NDJSON is a small line parser.
- **A dispatcher returns a typed result, never throws** — same pattern as
  `parseDashboardFile`.
- **Surface upload errors inline** (fixes the pre-existing silent-failure gap for CSV/JSON
  too).
- **Excel deferred.**

## Generalize the delimited parser (CSV → CSV/TSV)

`src/utils/csvParser.ts`'s `parseRows` hardcodes the comma. Thread a `delimiter` parameter:

- Internal `parseRows(text, delimiter)`; keep the existing `parseCSV(text)` export (delegates
  with `','`) so its tests and current callers are unchanged and behavior-preserving.
- Add `parseTSV(text)` (delegates with `'\t'`). Quoted fields, escaped quotes, BOM strip, and
  numeric `autoType` are reused unchanged.

## NDJSON parser — `src/utils/ndjsonParser.ts`

```ts
export function parseNDJSON(text: string): Record<string, unknown>[];
```

Split on newlines, trim, skip blank lines, `JSON.parse` each line. A malformed line **throws**
`Invalid JSON on line N` (data integrity over silent loss). Values are already typed (no
`autoType`).

## Format dispatcher — `src/utils/parseDataFile.ts` (testable core)

```ts
export function parseDataFile(
  filename: string,
  text: string
): { ok: true; rows: Record<string, unknown>[] } | { ok: false; error: string };
```

Selects a parser by extension, wraps parsing in try/catch, never throws:

- `.csv` → `parseCSV`; `.tsv` → `parseTSV`; `.ndjson`/`.jsonl` → `parseNDJSON`; `.json` → `JSON.parse`.
- `.json` result must be an array → otherwise `"JSON file must be an array of rows."`
- Unknown extension → `"Unsupported file type: .xyz"`.
- Any parse error (e.g. the NDJSON line number) → that message.

## `useFileUpload` — dispatch + surface errors

Rework the hook to call `parseDataFile(file.name, text)` and expose an `error`:

```ts
export function useFileUpload(onLoad: (data: Record<string, unknown>[]) => void) {
  const [error, setError] = useState<string | null>(null);
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseDataFile(file.name, String(reader.result));
      if (result.ok) {
        setError(null);
        onLoad(result.rows);
      } else {
        setError(result.error);
      }
    };
    reader.onerror = () => setError('Failed to read file.');
    reader.readAsText(file);
  };
  return { handleFileChange, error };
}
```

All four formats are text, so `readAsText` stays (Excel — which would need `ArrayBuffer` —
is deferred).

## `FileUploadPrompt` — copy, accept, error

- Copy: "Upload your data in **JSON, CSV, TSV, or NDJSON** format and create your own dashboard".
- `accept=".json,.csv,.tsv,.ndjson,.jsonl"`.
- Render the hook's `error` inline below the Choose File button (red text).

## Files

- **New:** `src/utils/ndjsonParser.ts`, `src/utils/parseDataFile.ts` (+ their tests).
- **Changed:** `src/utils/csvParser.ts` (generalize + `parseTSV`; + tests),
  `src/hooks/useFileUpload.ts` (dispatch + `error`),
  `src/components/dashboard/FileUploadPrompt.tsx` (copy + accept + error),
  `src/test/integration.test.tsx` (prompt-copy assertion; TSV upload + unsupported-file tests).

## Error Handling & Edge Cases

- Unsupported extension, malformed JSON/NDJSON, non-array JSON, or a read error → clear inline
  message; no data loaded.
- Empty file → `parseCSV`/`parseTSV` return `[]` (existing behavior); loads an empty dataset.
- NDJSON tolerates trailing/blank lines; CRLF handled by the existing row parser.

## Testing (behavior-first)

- **csvParser:** existing `parseCSV` tests stay green; add `parseTSV` tests (tab-delimited rows,
  a quoted field containing a tab, numeric `autoType`).
- **ndjsonParser:** valid multi-line parse; blank-line skipping; malformed line throws with the
  line number.
- **parseDataFile:** each extension dispatches to the right parser; `.json` non-array → error;
  unknown extension → error; malformed content → error.
- **Integration:** upload a `.tsv` File → the dashboard/sidebar appears; upload a `.txt` File →
  inline "Unsupported file type" error, still on the prompt; update the existing
  `/Upload your data in JSON or CSV format/` assertion to the new copy.

## Out of Scope

- Excel (.xlsx) — deferred pending the SheetJS CDN-dependency decision.
- Per-column type inference improvements (the dataAnalysis first-row heuristic) — separate work.
</content>
