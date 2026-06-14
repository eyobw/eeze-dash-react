# Input Formats (TSV + NDJSON) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Accept TSV and NDJSON uploads (in addition to CSV/JSON) and surface upload errors inline.

**Architecture:** Generalize the existing zero-dependency CSV parser to take a delimiter (CSV + TSV); add a small NDJSON line parser; route by file extension through a pure `parseDataFile` dispatcher that returns a typed `{ok}|{error}` result (never throws); `useFileUpload` calls it and exposes an `error` that `FileUploadPrompt` shows.

**Tech Stack:** React 19, TypeScript (strict), Vite, Vitest + Testing Library. No new dependency. Spec: `docs/superpowers/specs/2026-06-14-input-formats-design.md`.

---

## File Structure

**New files**
- `src/utils/ndjsonParser.ts` — `parseNDJSON(text)`.
- `src/utils/parseDataFile.ts` — extension → parser dispatcher returning a typed result.

**Modified files**
- `src/utils/csvParser.ts` — thread a `delimiter` through `parseRows`; keep `parseCSV`, add `parseTSV`.
- `src/hooks/useFileUpload.ts` — dispatch via `parseDataFile`; expose `error`.
- `src/components/dashboard/FileUploadPrompt.tsx` — copy, `accept`, inline error.
- `src/test/integration.test.tsx` — prompt-copy assertion; TSV upload + unsupported-file tests.

**Task order:** 1 (csvParser+TSV) → 2 (ndjsonParser) → 3 (parseDataFile) → 4 (wiring + integration). Each ends green.

**Verification commands** (repo root): `npx tsc -b --noEmit` · `npm run lint` · `npm run test -- --run` (single file: append the path).

---

## Task 1: Generalize the delimited parser; add `parseTSV`

**Files:**
- Modify: `src/utils/csvParser.ts`
- Test: `src/utils/csvParser.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `src/utils/csvParser.test.ts` (and add `parseTSV` to the import on line 2):

```ts
describe('parseTSV', () => {
  it('parses tab-delimited rows with a header', () => {
    const tsv = 'name\tage\tcity\nAlice\t30\tNYC\nBob\t25\tLA';
    expect(parseTSV(tsv)).toEqual([
      { name: 'Alice', age: 30, city: 'NYC' },
      { name: 'Bob', age: 25, city: 'LA' },
    ]);
  });

  it('auto-detects numeric values', () => {
    const tsv = 'col1\tcol2\nhello\t42';
    const result = parseTSV(tsv);
    expect(result[0].col1).toBe('hello');
    expect(result[0].col2).toBe(42);
  });

  it('handles a quoted field containing a tab', () => {
    const tsv = 'name\tnote\nAlice\t"a\tb"';
    const result = parseTSV(tsv);
    expect(result[0].note).toBe('a\tb');
  });

  it('does not split on commas', () => {
    const tsv = 'a\tb\n1,2\t3';
    const result = parseTSV(tsv);
    expect(result[0].a).toBe('1,2');
    expect(result[0].b).toBe(3);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- --run src/utils/csvParser.test.ts`
Expected: FAIL — `parseTSV is not a function` / not exported.

- [ ] **Step 3: Thread a delimiter through the parser and add `parseTSV`**

In `src/utils/csvParser.ts`:

Replace the `parseCSV` function (lines 6–30) with a shared `parseDelimited` plus the two named exports:

```ts
export function parseCSV(text: string): Record<string, unknown>[] {
  return parseDelimited(text, ',');
}

export function parseTSV(text: string): Record<string, unknown>[] {
  return parseDelimited(text, '\t');
}

function parseDelimited(text: string, delimiter: string): Record<string, unknown>[] {
  // Strip UTF-8 BOM
  const cleaned = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  const rows = parseRows(cleaned, delimiter);
  if (rows.length < 2) return [];

  const headers = rows[0];
  const result: Record<string, unknown>[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    // Skip empty rows
    if (row.length === 1 && row[0] === '') continue;

    const obj: Record<string, unknown> = {};
    for (let j = 0; j < headers.length; j++) {
      const raw = j < row.length ? row[j] : '';
      obj[headers[j]] = autoType(raw);
    }
    result.push(obj);
  }

  return result;
}
```

Change the `parseRows` signature and its two comma checks to use `delimiter`. Replace the `function parseRows(text: string): string[][] {` line with:

```ts
function parseRows(text: string, delimiter: string): string[][] {
```

Inside `parseRows`, in the unquoted-field loop, replace:

```ts
        while (i < len && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') {
```

with:

```ts
        while (i < len && text[i] !== delimiter && text[i] !== '\n' && text[i] !== '\r') {
```

And in the field-separator check, replace:

```ts
      if (text[i] === ',') {
```

with:

```ts
      if (text[i] === delimiter) {
```

Leave `autoType` unchanged.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- --run src/utils/csvParser.test.ts`
Expected: PASS — the new `parseTSV` tests plus all existing `parseCSV` tests (delimiter generalization is behavior-preserving for CSV).

- [ ] **Step 5: Verify gates and commit**

```bash
npx tsc -b --noEmit
npm run lint
git add src/utils/csvParser.ts src/utils/csvParser.test.ts
git commit -m "Generalize CSV parser to a delimiter and add parseTSV"
```

---

## Task 2: NDJSON parser

**Files:**
- Create: `src/utils/ndjsonParser.ts`
- Test: `src/utils/ndjsonParser.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/utils/ndjsonParser.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { parseNDJSON } from './ndjsonParser';

describe('parseNDJSON', () => {
  it('parses one JSON object per line', () => {
    const text = '{"name":"Alice","age":30}\n{"name":"Bob","age":25}';
    expect(parseNDJSON(text)).toEqual([
      { name: 'Alice', age: 30 },
      { name: 'Bob', age: 25 },
    ]);
  });

  it('skips blank lines (including a trailing newline)', () => {
    const text = '{"a":1}\n\n{"a":2}\n';
    expect(parseNDJSON(text)).toHaveLength(2);
  });

  it('handles CRLF line endings', () => {
    const text = '{"a":1}\r\n{"a":2}';
    expect(parseNDJSON(text)).toEqual([{ a: 1 }, { a: 2 }]);
  });

  it('throws with the 1-based line number on a malformed line', () => {
    const text = '{"a":1}\n{not json}\n{"a":3}';
    expect(() => parseNDJSON(text)).toThrow('Invalid JSON on line 2');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- --run src/utils/ndjsonParser.test.ts`
Expected: FAIL — module `./ndjsonParser` not found.

- [ ] **Step 3: Implement `ndjsonParser.ts`**

Create `src/utils/ndjsonParser.ts`:

```ts
/**
 * Parse newline-delimited JSON (one JSON object per line).
 * Blank lines are skipped; a malformed line throws with its 1-based line number.
 */
export function parseNDJSON(text: string): Record<string, unknown>[] {
  const cleaned = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const lines = cleaned.split('\n');
  const rows: Record<string, unknown>[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === '') continue;
    try {
      rows.push(JSON.parse(line) as Record<string, unknown>);
    } catch {
      throw new Error(`Invalid JSON on line ${i + 1}`);
    }
  }

  return rows;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- --run src/utils/ndjsonParser.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Verify gates and commit**

```bash
npx tsc -b --noEmit
npm run lint
git add src/utils/ndjsonParser.ts src/utils/ndjsonParser.test.ts
git commit -m "Add NDJSON parser"
```

---

## Task 3: Format dispatcher

**Files:**
- Create: `src/utils/parseDataFile.ts`
- Test: `src/utils/parseDataFile.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/utils/parseDataFile.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { parseDataFile } from './parseDataFile';

describe('parseDataFile', () => {
  it('parses .csv', () => {
    const r = parseDataFile('data.csv', 'a,b\n1,2');
    expect(r).toEqual({ ok: true, rows: [{ a: 1, b: 2 }] });
  });

  it('parses .tsv', () => {
    const r = parseDataFile('data.tsv', 'a\tb\n1\t2');
    expect(r).toEqual({ ok: true, rows: [{ a: 1, b: 2 }] });
  });

  it('parses .ndjson and .jsonl', () => {
    expect(parseDataFile('d.ndjson', '{"a":1}')).toEqual({ ok: true, rows: [{ a: 1 }] });
    expect(parseDataFile('d.jsonl', '{"a":1}')).toEqual({ ok: true, rows: [{ a: 1 }] });
  });

  it('parses a .json array', () => {
    const r = parseDataFile('d.json', '[{"a":1}]');
    expect(r).toEqual({ ok: true, rows: [{ a: 1 }] });
  });

  it('rejects a .json file that is not an array', () => {
    const r = parseDataFile('d.json', '{"a":1}');
    expect(r).toEqual({ ok: false, error: 'JSON file must be an array of rows.' });
  });

  it('rejects an unsupported extension', () => {
    const r = parseDataFile('notes.txt', 'hello');
    expect(r).toEqual({ ok: false, error: 'Unsupported file type: .txt' });
  });

  it('rejects malformed JSON with the parser message', () => {
    const r = parseDataFile('d.json', '{not json');
    expect(r.ok).toBe(false);
  });

  it('surfaces an NDJSON line-number error', () => {
    const r = parseDataFile('d.ndjson', '{"a":1}\n{bad}');
    expect(r).toEqual({ ok: false, error: 'Invalid JSON on line 2' });
  });

  it('matches the extension case-insensitively', () => {
    expect(parseDataFile('D.CSV', 'a\n1').ok).toBe(true);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- --run src/utils/parseDataFile.test.ts`
Expected: FAIL — module `./parseDataFile` not found.

- [ ] **Step 3: Implement `parseDataFile.ts`**

Create `src/utils/parseDataFile.ts`:

```ts
import { parseCSV, parseTSV } from '@/utils/csvParser';
import { parseNDJSON } from '@/utils/ndjsonParser';

type ParseResult =
  | { ok: true; rows: Record<string, unknown>[] }
  | { ok: false; error: string };

/** Parse uploaded file text into rows, selecting a parser by file extension. Never throws. */
export function parseDataFile(filename: string, text: string): ParseResult {
  const dot = filename.lastIndexOf('.');
  const ext = dot >= 0 ? filename.slice(dot).toLowerCase() : '';
  try {
    switch (ext) {
      case '.csv':
        return { ok: true, rows: parseCSV(text) };
      case '.tsv':
        return { ok: true, rows: parseTSV(text) };
      case '.ndjson':
      case '.jsonl':
        return { ok: true, rows: parseNDJSON(text) };
      case '.json': {
        const parsed: unknown = JSON.parse(text);
        if (!Array.isArray(parsed)) {
          return { ok: false, error: 'JSON file must be an array of rows.' };
        }
        return { ok: true, rows: parsed as Record<string, unknown>[] };
      }
      default:
        return { ok: false, error: `Unsupported file type: ${ext || filename}` };
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Failed to parse file.' };
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- --run src/utils/parseDataFile.test.ts`
Expected: PASS (9 assertions across the describe).

- [ ] **Step 5: Verify gates and commit**

```bash
npx tsc -b --noEmit
npm run lint
git add src/utils/parseDataFile.ts src/utils/parseDataFile.test.ts
git commit -m "Add parseDataFile extension dispatcher"
```

---

## Task 4: Wire dispatcher into upload + surface errors

**Files:**
- Modify: `src/hooks/useFileUpload.ts`
- Modify: `src/components/dashboard/FileUploadPrompt.tsx`
- Test: `src/test/integration.test.tsx`

- [ ] **Step 1: Rework `useFileUpload` to dispatch + expose `error`**

Replace the entire contents of `src/hooks/useFileUpload.ts` with:

```ts
import { useCallback, useState } from 'react';
import { parseDataFile } from '@/utils/parseDataFile';

/**
 * Hook that provides a file change handler for data uploads (CSV/TSV/NDJSON/JSON)
 * and an error message when a file can't be parsed.
 */
export function useFileUpload(onLoad: (data: Record<string, unknown>[]) => void) {
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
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
    },
    [onLoad]
  );

  return { handleFileChange, error };
}
```

- [ ] **Step 2: Update `FileUploadPrompt` (copy, accept, error)**

Replace the entire contents of `src/components/dashboard/FileUploadPrompt.tsx` with:

```tsx
import { useFileUpload } from '@/hooks/useFileUpload';
import { useDashboard } from '@/context/DashboardContext';

export default function FileUploadPrompt() {
  const { loadData } = useDashboard();
  const { handleFileChange, error } = useFileUpload(loadData);

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="bg-gray-100 rounded-lg p-12 text-center max-w-2xl mx-auto">
        <h1 className="text-4xl font-bold mb-4 font-montserrat">Customizable-Dash</h1>
        <p className="text-lg text-gray-600 mb-8">
          Upload your data in JSON, CSV, TSV, or NDJSON format and create your own dashboard
        </p>
        <label className="inline-block px-6 py-3 bg-green-600 text-white rounded-lg text-lg cursor-pointer hover:bg-green-700 transition-colors">
          Choose File
          <input
            type="file"
            accept=".json,.csv,.tsv,.ndjson,.jsonl"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Update the prompt-copy assertion and add upload tests**

In `src/test/integration.test.tsx`:

Update the assertion in the "shows upload prompt initially" test:

```tsx
    expect(screen.getByText(/Upload your data in JSON, CSV, TSV, or NDJSON format/)).toBeInTheDocument();
```

Append a new describe block:

```tsx
describe('Integration: Input formats', () => {
  it('loads a .tsv file into the dashboard', async () => {
    const { container } = renderDashboard();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const tsv = 'name\tage\tcity\nAlice\t30\tHelsinki\nBob\t25\tEspoo';
    const file = new File([tsv], 'data.tsv', { type: 'text/tab-separated-values' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Clear Dashboard')).toBeInTheDocument();
    });
  });

  it('shows an error and stays on the prompt for an unsupported file', async () => {
    const { container } = renderDashboard();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText('Unsupported file type: .txt')).toBeInTheDocument();
    });
    expect(screen.getByText('Customizable-Dash')).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Verify all gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS. The pre-existing CSV/JSON upload integration test (`uploadFile` uploads `test.json`) still passes — `.json` arrays route through the dispatcher unchanged.

```bash
git add -A
git commit -m "Dispatch uploads by format and surface parse errors"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** delimiter generalization + `parseTSV` (Task 1) · `parseNDJSON` with line-number error (Task 2) · `parseDataFile` dispatcher with typed result / non-array-JSON / unsupported-extension / `.jsonl` alias / case-insensitive ext (Task 3) · `useFileUpload` dispatch + `error` (Task 4) · `FileUploadPrompt` copy + `accept` + inline error (Task 4) · error handling for unsupported/malformed/read failures (Tasks 3-4) · all spec tests (Tasks 1-4) incl. the prompt-copy assertion update and TSV/unsupported integration tests.

**Placeholder scan:** none — every code step shows complete code and exact commands.

**Type consistency:** `parseCSV`/`parseTSV`/`parseDelimited`/`parseRows(text, delimiter)` (Task 1), `parseNDJSON` (Task 2), `parseDataFile` returning `{ok:true; rows} | {ok:false; error}` (Task 3) consumed by `useFileUpload` (Task 4) which returns `{ handleFileChange, error }` consumed by `FileUploadPrompt` (Task 4). All consistent.

**Known residual:** behavior-preserving generalization of `parseCSV` — all existing `parseCSV` tests must stay green (the delimiter defaults to `','` for that path). The empty-row skip and missing-field fill are delimiter-agnostic and unchanged.
</content>
