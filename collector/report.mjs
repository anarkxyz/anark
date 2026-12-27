// Turns the raw record into site/data/record.json: the one-hour check quoted on the site.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { day, readAll } from './store.mjs';

export const EMPTY_SOL = 1; // under 1 SOL left in the curve counts as empty

export function build(launches, checks, age = 60) {
  const known = new Set(launches.map((l) => l.mint));
  const judged = [...new Map(checks.filter((c) => c.age === age && known.has(c.mint)).map((c) => [c.mint, c])).values()];
  return {
    day: judged.length ? day(judged[0].t) : null,
    checked: judged.length,
    empty: judged.filter((c) => !c.complete && c.sol < EMPTY_SOL).length,
    graduated: judged.filter((c) => c.complete).length,
  };
}

if (import.meta.main) {
  const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'data', 'record.json');
  const r = build(readAll('launches-'), readAll('checks-'), Number(process.argv[2] ?? 60));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(r));
  console.log(r);
}
