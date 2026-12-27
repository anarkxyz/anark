// Writes one line on the wall: looks at the market for a few minutes, picks one true number, adds a grumble.
// Usage: node collector/wall.mjs [listenSeconds=240]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clean, NETS } from '../site/feed.js';
import { accounts, readCurve } from './check.mjs';
import { curveOf } from './curve.mjs';
import { toRow } from './listen.mjs';
import { EMPTY_SOL } from './report.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WALL = join(root, 'site', 'data', 'wall.json'), WATCH = join(root, 'state', 'watch.json');
const KEEP = 30;
// Which grumbles go with which kind of number (indexes into site/wall-text.js).
export const FITS = { empty: [5, 6, 8], copy: [7, 2, 4, 6], wallet: [6, 4, 0, 1], pools: [0, 1, 3, 8], rate: [0, 1, 4, 3, 8, 2] };

const read = (f, or) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return or; } };
const top = (list) => { const m = new Map(); for (const x of list) if (x) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0] ?? [null, 0]; };

const PLAIN = /^[\p{L}\p{N} ]{2,20}$/u; // only a plain name may become a headline

// Everything true we could say right now, most telling first.
export function facts({ coins, minutes, opened = [], again }) {
  const out = [];
  if (again && again.t >= 30 && again.n >= 5) out.push({ k: 'empty', v: { n: again.n, t: again.t } });
  const [name, copies] = top(coins.map((c) => { const n = clean(c.name); return n && PLAIN.test(n) ? n : null; }));
  if (copies >= 4) out.push({ k: 'copy', v: { x: name, n: copies, m: minutes } });
  const [, made] = top(coins.map((c) => c.creator));
  if (made >= 4) out.push({ k: 'wallet', v: { n: made, m: minutes } });
  for (const o of opened) if (o.n >= 8 && o.m >= 3 && o.m <= 120) out.push({ k: 'pools', v: o });
  if (coins.length >= 20) out.push({ k: 'rate', v: { n: coins.length, m: minutes } });
  return out;
}

// The first kind that was not used in the last two lines; the grumble used longest ago.
export function choose(list, wall, now) {
  const recent = wall.slice(0, 2).map((w) => w.k);
  const f = list.find((x) => !recent.includes(x.k)) ?? list.find((x) => x.k !== recent[0]) ?? list[0];
  if (!f) return null;
  const last = (g) => { const i = wall.findIndex((w) => w.g === g); return i < 0 ? Infinity : i; };
  const g = [...FITS[f.k]].sort((a, b) => last(b) - last(a))[0];
  return { t: now, ...f, g };
}

// Listens for new coins. whole is false when the stream was not open for all of it, and then nothing is counted.
function hear(seconds) {
  return new Promise((done) => {
    const got = new Map(), start = Date.now();
    let whole = false, over = false;
    const ws = new WebSocket('wss://pumpportal.fun/api/data');
    ws.onopen = () => { whole = Date.now() - start < 5000; ws.send(JSON.stringify({ method: 'subscribeNewToken' })); };
    ws.onmessage = (e) => { let d; try { d = JSON.parse(e.data); } catch { return; } const r = toRow(d, Date.now()); if (r) got.set(r.mint, r); };
    ws.onclose = () => { if (!over) whole = false; };
    ws.onerror = () => {};
    setTimeout(() => { over = true; ws.close(); done({ coins: [...got.values()], whole }); }, seconds * 1000);
  });
}

// The stream now and then names a mint that is not a new coin. Solana decides what is real and who made it.
async function real(coins) {
  const out = [];
  try {
    for (let i = 0; i < coins.length; i += 100) {
      const part = coins.slice(i, i + 100), got = await accounts(part.map((c) => curveOf(c.mint)));
      part.forEach((c, k) => { const r = readCurve(got[k]); if (r) out.push({ ...c, creator: r.creator }); });
    }
    return out;
  } catch { return []; }
}

async function newest([id, label]) {
  try {
    const r = await fetch(`https://api.geckoterminal.com/api/v2/networks/${id}/new_pools?page=1`, { signal: AbortSignal.timeout(15000) });
    const j = await r.json(), times = j.data.map((p) => Date.parse(p.attributes.pool_created_at));
    return { x: label, n: j.data.length, m: Math.round((Date.now() - Math.min(...times)) / 60000) };
  } catch { return null; }
}

async function goBack(watch, now) {
  const due = watch.filter((w) => now - w.t >= 50 * 60000).slice(0, 100);
  if (due.length < 30) return null;
  try {
    const got = (await accounts(due.map((w) => curveOf(w.mint)))).map(readCurve).filter(Boolean);
    return { t: got.length, n: got.filter((c) => !c.complete && c.sol < EMPTY_SOL).length };
  } catch { return null; }
}

if (import.meta.main) {
  const seconds = Number(process.argv[2] ?? 240), now = Date.now();
  const wall = read(WALL, []), watch = read(WATCH, []);
  const two = [0, 1].map((i) => NETS[(Math.floor(now / 3600000) + i) % NETS.length]);
  const [heard, again, ...opened] = await Promise.all([hear(seconds), goBack(watch, now), ...two.map(newest)]);
  const known = await real(heard.coins), coins = heard.whole ? known : [];
  const line = choose(facts({ coins, minutes: Math.round(seconds / 60), opened: opened.filter(Boolean), again }), wall, Date.now());
  if (line) writeFileSync(WALL, JSON.stringify([line, ...wall].slice(0, KEEP)));
  mkdirSync(dirname(WATCH), { recursive: true });
  // Remember today's coins so the next visit can see what became of them.
  if ((again || watch.length < 30) && known.length) writeFileSync(WATCH, JSON.stringify(known.slice(-100).map(({ mint, t }) => ({ mint, t }))));
  console.log(line ?? 'nothing worth writing', { heard: heard.coins.length, real: known.length, whole: heard.whole, again, opened });
}
