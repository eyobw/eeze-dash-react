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
    expect(parseNDJSON(text)).toEqual([{ a: 1 }, { a: 2 }]);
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
