// Reads each coin's bonding curve straight from Solana, once it is old enough.
// Usage: node collector/check.mjs [ageMinutes=60]
import { curveOf } from './curve.mjs';
import { append, day, readAll } from './store.mjs';

const RPC = process.env.SOLANA_RPC ?? 'https://api.mainnet-beta.solana.com';

// Account layout after the 8-byte discriminator:
// virtualToken u64, virtualSol u64, realToken u64, realSol u64, supply u64, complete bool
export function decodeCurve(base64) {
  const b = Buffer.from(base64, 'base64');
  if (b.length < 49) return null;
  return { sol: Number(b.readBigUInt64LE(32)) / 1e9, complete: b[48] === 1 };
}

export function due(launches, checks, age, now) {
  const done = new Set(checks.filter((c) => c.age === age).map((c) => c.mint));
  return launches.filter((l) => now - l.t >= age * 60_000 && !done.has(l.mint));
}

async function accounts(keys) {
  for (let i = 0; i < 5; i++) {
    const res = await fetch(RPC, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [keys, { encoding: 'base64', commitment: 'confirmed' }] }),
    }).catch(() => null);
    const json = res?.ok ? await res.json() : null;
    if (json?.result) return json.result.value;
    await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
  }
  throw new Error('Solana RPC did not answer');
}

if (import.meta.main) {
  const age = Number(process.argv[2] ?? 60);
  const list = due(readAll('launches-'), readAll('checks-'), age, Date.now());
  let ok = 0, unread = 0;
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    const got = await accounts(part.map((l) => curveOf(l.mint)));
    const now = Date.now();
    part.forEach((l, k) => {
      const c = got[k] && decodeCurve(got[k].data[0]);
      if (!c) { unread++; return; }
      append(`checks-${day(now)}.jsonl`, { t: now, age, mint: l.mint, sol: c.sol, complete: c.complete });
      ok++;
    });
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log(JSON.stringify({ age, due: list.length, checked: ok, unread }));
}
