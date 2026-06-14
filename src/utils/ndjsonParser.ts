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
