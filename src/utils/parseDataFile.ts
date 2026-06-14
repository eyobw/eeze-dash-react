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
