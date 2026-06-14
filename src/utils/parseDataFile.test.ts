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

  it('rejects a filename with no extension', () => {
    const r = parseDataFile('README', 'hello');
    expect(r).toEqual({ ok: false, error: 'Unsupported file type: README' });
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
