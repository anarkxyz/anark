import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DATA = process.env.ANARK_DATA ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
export const day = (ms) => new Date(ms).toISOString().slice(0, 10);

export function append(file, row) {
  mkdirSync(DATA, { recursive: true });
  appendFileSync(join(DATA, file), JSON.stringify(row) + '\n');
}

// A crash can leave a half-written last line. Skip lines that do not parse.
export function parseLines(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    try { rows.push(JSON.parse(line)); } catch { /* half-written line */ }
  }
  return rows;
}

export function readAll(prefix) {
  if (!existsSync(DATA)) return [];
  return readdirSync(DATA)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.jsonl'))
    .sort()
    .flatMap((f) => parseLines(readFileSync(join(DATA, f), 'utf8')));
}
