import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeCurve, due } from '../collector/check.mjs';
import { curveOf } from '../collector/curve.mjs';
import { toRow } from '../collector/listen.mjs';
import { build } from '../collector/report.mjs';
import { clean, pools } from '../site/feed.js';
import { LANGS, pick, strings } from '../site/i18n.js';
import { parseLines } from '../collector/store.mjs';

const curve = (sol, complete) => {
  const b = Buffer.alloc(81);
  b.writeBigUInt64LE(BigInt(Math.round(sol * 1e9)), 32);
  b[48] = complete ? 1 : 0;
  return b.toString('base64');
};
const L = (mint, name, creator, t = 0) => ({ t, mint, name, symbol: name, creator });

test('reads SOL and the graduated flag from a curve account', () => {
  assert.deepEqual(decodeCurve(curve(15.222, false)), { sol: 15.222, complete: false });
  assert.equal(decodeCurve(curve(0, true)).complete, true);
  assert.equal(decodeCurve(Buffer.alloc(10).toString('base64')), null);
});

test('keeps only pump.fun creations', () => {
  const d = { txType: 'create', pool: 'pump', mint: 'm', traderPublicKey: 'w', solAmount: 1 };
  assert.equal(toRow(d, 5).creator, 'w');
  assert.equal(toRow({ ...d, pool: 'bonk' }, 5), null);
  assert.equal(toRow({ message: 'subscribed' }, 5), null);
});

test('checks a coin once, and only when it is old enough', () => {
  const now = 100 * 60_000;
  const list = due([L('old', 'a', 'x', 0), L('done', 'b', 'x', 0), L('new', 'c', 'x', 90 * 60_000)], [{ mint: 'done', age: 60 }], 60, now);
  assert.deepEqual(list.map((l) => l.mint), ['old']);
});

test('counts empty and graduated coins once', () => {
  const r = build(
    [L('1', 'Dog', 'a', 1), L('2', 'Dog', 'b', 2), L('3', 'Cat', 'a', 3), L('3', 'Cat', 'a', 3)],
    [{ t: 0, mint: '1', age: 60, sol: 0.2 }, { t: 0, mint: '1', age: 60, sol: 0.2 }, { t: 0, mint: '2', age: 60, sol: 9 }, { t: 0, mint: '3', age: 60, sol: 0, complete: true }, { t: 0, mint: '3', age: 3, sol: 0 }]);
  assert.deepEqual([r.checked, r.empty, r.graduated], [3, 1, 1]);
});

test('drops names that should not be shown', () => {
  assert.equal(clean('Hitler Coin'), null);
  assert.equal(clean('buy at t.me/x'), null);
  assert.equal(clean(' Baby  Dog '), 'Baby Dog');
});

test('reads new pools, skips plain money and repeats, marks only fresh ones', () => {
  const p = (id, name, at) => ({ id, attributes: { name, pool_created_at: at } });
  const seen = new Set(), json = { data: [p('a', 'FETUP / WBNB', '2026-12-27T10:00:05Z'), p('b', 'WETH / USDC 0.05%', '2026-12-27T10:00:05Z'), p('c', 'old / ETH', '2026-12-27T09:00:00Z')] };
  const since = Date.parse('2026-12-27T10:00:00Z');
  assert.deepEqual(pools(json, 'Base', since, seen), [{ name: 'FETUP', from: 'Base', fresh: true }, { name: 'old', from: 'Base', fresh: false }]);
  assert.deepEqual(pools(json, 'Base', since, seen), []);
  assert.deepEqual(pools(null, 'Base', since, seen), []);
});

test('follows the browser language', () => {
  assert.equal(pick(null, ['de-DE', 'en']), 'de');
  assert.equal(pick(null, ['sv', 'pt-BR']), 'pt');
  assert.equal(pick('ja', ['de']), 'ja');
  assert.equal(pick(null, ['sv']), 'en');
});

test('every language has every string', () => {
  for (const [code] of LANGS) {
    const s = strings(code);
    assert.ok(Object.values(s).every(Boolean), code);
    for (const k of ['{date}', '{n}', '{p}']) assert.ok(s.own.includes(k), code + k);
  }
});

test('survives an empty record and a half-written line', () => {
  assert.equal(build([], []).checked, 0);
  assert.deepEqual(parseLines('{"a":1}\n{"a":'), [{ a: 1 }]);
});

test('derives the curve address from the mint', () => {
  assert.equal(curveOf('FS6rRgsZRM7oUqN9ti6FLaDeTKUgcUvGVSTne3u6XGuZ'), '7drWAiYGXzFXTc4fjmVXnaVRNa4G4qxEmCEDS9pNjyX5');
});
