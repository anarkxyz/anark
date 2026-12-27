// Records every new pump.fun coin as it is created. Read-only: no wallet, no keys, no trades.
import { append, day } from './store.mjs';

const URL = 'wss://pumpportal.fun/api/data';
const SILENCE_MS = 60_000;
let ws, last = 0, wait = 1000;

export function toRow(d, now) {
  if (d?.txType !== 'create' || d.pool !== 'pump' || !d.mint) return null;
  return {
    t: now, mint: d.mint, creator: d.traderPublicKey,
    name: d.name ?? null, symbol: d.symbol ?? null, devSol: d.solAmount ?? 0,
  };
}

function connect() {
  ws = new WebSocket(URL);
  last = Date.now();
  ws.onopen = () => { wait = 1000; ws.send(JSON.stringify({ method: 'subscribeNewToken' })); };
  ws.onmessage = (e) => {
    const now = Date.now();
    last = now;
    let d;
    try { d = JSON.parse(e.data); } catch { return; }
    const row = toRow(d, now);
    if (row) append(`launches-${day(now)}.jsonl`, row);
  };
  ws.onclose = () => { setTimeout(connect, wait); wait = Math.min(wait * 2, 60_000); };
  ws.onerror = () => ws.close();
}

if (import.meta.main) {
  connect();
  // Every 10 s write down whether we were really listening, so gaps are visible in the report.
  setInterval(() => {
    const now = Date.now();
    const alive = ws.readyState === WebSocket.OPEN && now - last < SILENCE_MS;
    append(`listening-${day(now)}.jsonl`, { t: now, alive });
    if (!alive && ws.readyState === WebSocket.OPEN) ws.close();
  }, 10_000);
}
