import test from 'node:test';
import assert from 'node:assert/strict';
import { candle, early, follow, joined, line, merge, summary } from '../site/coin.js';

const A = 'A'.repeat(43), NOW = Date.UTC(2026, 11, 27, 12), MIN = 6e4, HOUR = 36e5;
const pair = (x) => ({ dexId: 'pumpfun', pairAddress: 'curve', baseToken: { address: A, symbol: 'ANARK' }, priceUsd: '0.00001', marketCap: 10000, volume: { m5: 50, h24: 900 }, txns: { h24: { buys: 3, sells: 1 } }, priceChange: { h24: 12 }, pairCreatedAt: NOW - 5 * MIN, ...x });
const token = (x) => ({ id: A, symbol: 'ANARK', usdPrice: 0.00002, mcap: 20000, fdv: 20000, stats24h: { priceChange: 30, buyVolume: 70, sellVolume: 30, numBuys: 4, numSells: 2 }, firstPool: { id: A, createdAt: new Date(NOW - 5 * MIN).toISOString() }, ...x });

test('early source: unknown, not traded yet and one single trade are three different things', () => {
  assert.equal(early([], A), undefined); assert.equal(early(null, A), undefined); assert.equal(early([token({ id: 'B'.repeat(43) })], A), undefined);
  assert.equal(early([{ id: A, symbol: 'ANARK' }], A), null);
  assert.equal(early([token({ usdPrice: undefined })], A), undefined, 'trades but no price: we do not know');
  const one = early([token({ stats24h: { buyVolume: 3.06, numBuys: 1 } })], A);
  assert.deepEqual([one.price, one.cap, one.change, one.volume, one.buys, one.sells, one.liquidity, one.pool], [0.00002, 20000, null, 3.06, 1, 0, null, null]);
});

test('missing market cap, liquidity or change stays missing', () => {
  const s = summary([pair({ marketCap: undefined, fdv: undefined, priceChange: undefined, liquidity: undefined })], A);
  assert.deepEqual([s.price, s.cap, s.change, s.liquidity], [0.00001, null, null, null]);
  assert.equal(early([token({ mcap: undefined, fdv: undefined })], A).cap, null);
  assert.equal(summary([pair({ marketCap: undefined, fdv: 9000 })], A).cap, 9000);
});

test('a finished bonding curve no longer sets the price', () => {
  const curve = pair({ volume: { h24: 25000 } }), moved = pair({ dexId: 'pumpswap', pairAddress: 'new', marketCap: 70000, volume: { m5: 23, h24: 6900 }, liquidity: { usd: 8000 } });
  assert.equal(summary([curve, moved], A).pool, 'new');
  assert.equal(summary([pair({ volume: { m5: 900, h24: 25000 } }), moved], A).pool, 'curve');
  assert.equal(summary([pair({ volume: { m5: 900, h24: 25000 } }), moved], A, 'new').cap, 70000);
});

test('Jupiter speaks in the first hour, DexScreener after it', () => {
  const dex = summary([pair()], A), jup = early([token()], A);
  const young = merge(dex, jup, NOW);
  assert.deepEqual([young.cap, young.pool], [20000, 'curve']);
  assert.equal(merge(dex, jup, NOW + HOUR), dex);
  assert.equal(merge({ ...dex, cap: null }, jup, NOW + HOUR).cap, 20000);
  assert.equal(merge(dex, undefined, NOW), dex); assert.equal(merge(null, null, NOW), null);
  assert.equal(merge(dex, { ...jup, pool: 'new' }, NOW).pool, 'new');
});

test('the change is counted from the opening price, whoever gives the price', () => {
  const dex = summary([pair({ priceChange: { h24: 100 } })], A), jup = early([token()], A);
  assert.equal(Math.round(merge(dex, jup, NOW).change), 300); // opened at 0.000005, now 0.00002
  assert.equal(merge(null, jup, NOW).change, null); assert.equal(merge(null, jup, NOW).cap, 20000);
  assert.equal(merge(null, jup, NOW + 25 * HOUR).change, 30);
  assert.equal(merge({ ...dex, change: null }, jup, NOW).change, null);
});

test('the line: fine candles for a young coin, old points kept after the move, nothing from nothing', () => {
  assert.deepEqual([candle(3 * MIN), candle(3 * HOUR), candle(30 * HOUR), candle(-Infinity)], [1, 5, 15, 15]);
  assert.deepEqual(joined([[1, 5], [2, 6], [3, 9]], [[3, 7], [4, 8]]), [[1, 5], [2, 6], [3, 7], [4, 8]]);
  assert.deepEqual(joined([[1, 5]], []), [[1, 5]]);
  assert.deepEqual(line({}, { cap: 1, price: 1 }), []); assert.deepEqual(line({ data: { attributes: { ohlcv_list: [[1, 0, 0, 0, 1, 1]] } } }, { cap: null, price: 1 }), []);
});

// follow() with a pretend clock, page and network.
async function rehearse(t, answers, steps) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: NOW });
  const said = [], asked = [], old = { fetch: globalThis.fetch, document: globalThis.document };
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.fetch = async (u) => {
    const who = u.includes('jup.ag') ? 'jup' : u.includes('gecko') ? 'gecko' : u.includes('token-pairs') ? 'pairs' : 'dex'; asked.push(who);
    const a = answers[who]?.(); if (a === undefined) throw new Error('offline');
    return typeof a === 'number' ? { ok: false, status: a } : { ok: true, json: async () => a };
  };
  const settle = async () => { for (let i = 0; i < 30; i++) await null; };
  try {
    follow(A, { onData: (c) => said.push(c && c.cap), onLine: (p) => said.push(`line${p.length}`), onLost: () => said.push('lost') });
    await settle();
    for (const step of steps) { step.do?.(); for (let i = 0; i < step.ticks; i++) { t.mock.timers.tick(5000); await settle(); t.mock.timers.tick(5000); await settle(); } }
  } finally { Object.assign(globalThis, old); }
  return { said, asked };
}

test('first minutes: Jupiter shows the coin while DexScreener has nothing', async (t) => {
  const { said } = await rehearse(t, { dex: () => [], jup: () => [token()] }, []);
  assert.deepEqual([...new Set(said)], [20000]);
});

test('"no trades yet" is said only when it is known', async (t) => {
  let turn = 0;
  const { said } = await rehearse(t, { dex: () => [], jup: () => [500, [{ id: A }], []][turn++ % 3] }, [{ ticks: 9 }]);
  assert.deepEqual(said, ['lost'], 'failed, unknown or said too briefly');
});

test('a coin without a trade is called that, then gets its first price', async (t) => {
  let traded = false;
  const { said } = await rehearse(t, { dex: () => [], jup: () => [traded ? token() : { id: A }] }, [{ ticks: 2 }, { do: () => { traded = true; }, ticks: 1 }]);
  assert.ok(said.includes(null)); assert.equal(said.at(-1), 20000);
});

test('one empty answer does not wipe the number, a long silence does', async (t) => {
  let up = true;
  const { said } = await rehearse(t, { dex: () => (up ? [] : undefined), jup: () => (up ? [token()] : []) }, [{ do: () => { up = false; }, ticks: 3 }, { ticks: 20 }]);
  assert.ok(!said.includes(null)); assert.equal(said.filter((x) => x === 'lost').length, 1); assert.equal(said.at(-1), 'lost');
});

test('an old coin is read from DexScreener, Jupiter is asked once', async (t) => {
  const since = NOW - 40 * HOUR, old = { firstPool: { createdAt: new Date(since).toISOString() } };
  const { said, asked } = await rehearse(t, { dex: () => [pair({ pairCreatedAt: since })], jup: () => [token(old)], gecko: () => ({}) }, [{ ticks: 12 }]);
  assert.equal(asked.filter((x) => x === 'jup').length, 1); assert.equal(said.at(-1), 10000);
});

test('refused by Jupiter: it waits, and DexScreener speaks meanwhile', async (t) => {
  const { said, asked } = await rehearse(t, { dex: () => [pair()], jup: () => 429, gecko: () => ({}) }, [{ ticks: 6 }]);
  assert.ok(asked.filter((x) => x === 'jup').length <= 3); assert.equal(said.filter((x) => typeof x === 'number').at(-1), 10000);
});

test('DexScreener goes down: Jupiter takes over without a gap', async (t) => {
  const since = NOW - 40 * HOUR; let up = true;
  const { said } = await rehearse(t, { dex: () => (up ? [pair({ pairCreatedAt: since })] : undefined), jup: () => [token({ firstPool: { createdAt: new Date(since).toISOString() } })], gecko: () => ({}) }, [{ ticks: 3 }, { do: () => { up = false; }, ticks: 30 }]);
  assert.ok(!said.includes('lost')); assert.equal(said.filter((x) => typeof x === 'number').at(-1), 20000);
});

test('after the move the line starts on the curve', async (t) => {
  const c = (n, from) => ({ data: { attributes: { ohlcv_list: Array.from({ length: n }, (_, i) => [NOW / 1000 - (from - i) * 60, 0, 0, 0, 0.00002, 1]) } } });
  const moved = pair({ dexId: 'pumpswap', pairAddress: 'new' }), seen = [c(3, 4), c(1, 1)];
  const { said, asked } = await rehearse(t, { dex: () => [moved], pairs: () => [moved, pair()], jup: () => [token({ graduatedPool: 'new' })], gecko: () => seen.shift() ?? c(1, 1) }, [{ ticks: 1 }]);
  assert.ok(said.includes('line4'), String(said)); assert.equal(asked.filter((x) => x === 'pairs').length, 1);
});

test('without a number Jupiter is asked every 5 seconds, with one every 10', async (t) => {
  let known = false;
  const run = await rehearse(t, { dex: () => [], jup: () => (known ? [token()] : []) }, [{ ticks: 6 }, { do: () => { known = true; }, ticks: 6 }]);
  const n = run.asked.filter((x) => x === 'jup').length;
  assert.ok(n >= 18 && n <= 20, String(n));
});
