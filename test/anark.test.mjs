import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeCurve, due, readCurve } from '../collector/check.mjs';
import { curveOf, PUMP } from '../collector/curve.mjs';
import { choose, facts, FITS } from '../collector/wall.mjs';
import { isAddress, line, money, percent, summary } from '../site/coin.js';
import { COIN_LANGS, coinWords } from '../site/coin-text.js';
import { letter, LETTER_LANGS } from '../site/letter.js';
import { NOTE_LANGS, notes } from '../site/notes.js';
import { sentence, wallWords, WALL_LANGS } from '../site/wall-text.js';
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
  const c = decodeCurve(curve(15.222, false));
  assert.deepEqual([c.sol, c.complete], [15.222, false]);
  const other = Buffer.alloc(151); other[90] = 7;
  assert.equal(decodeCurve(other.toString('base64')), null);
  assert.ok(decodeCurve(Buffer.alloc(151).toString('base64')));
  assert.equal(readCurve({ owner: 'someone', data: [curve(1)] }), null); assert.equal(readCurve(null), null);
  assert.equal(readCurve({ owner: PUMP, data: [curve(1)] }).sol, 1);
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

test('the wall says only what the numbers support', () => {
  const coin = (name, creator) => ({ name, creator });
  const few = facts({ coins: [coin('a', 'x')], minutes: 4 });
  assert.deepEqual(few, []);
  assert.equal(choose(few, [], 1), null);
  const list = facts({ coins: Array.from({ length: 24 }, (_, i) => coin(i < 5 ? 'Dog' : `c${i}`, i < 4 ? 'w' : `w${i}`)), minutes: 4, opened: [{ x: 'Base', n: 3, m: 5 }], again: { n: 50, t: 60 } });
  assert.deepEqual(list.map((f) => f.k), ['empty', 'copy', 'wallet', 'rate']);
  assert.deepEqual(list[1].v, { x: 'Dog', n: 5, m: 4 });
});

test('ten notes in every language, no em dashes', () => {
  assert.deepEqual([...NOTE_LANGS].sort(), LANGS.map(([c]) => c).sort());
  for (const l of NOTE_LANGS) { const n = notes(l); assert.equal(n.list.length, 10); assert.ok(n.title && n.post && n.list.every(Boolean) && !/[\u2013\u2014]/.test(JSON.stringify(n)), l); }
});

test('the letter is whole in every language, with no em dashes anywhere', () => {
  assert.deepEqual([...LETTER_LANGS].sort(), LANGS.map(([c]) => c).sort());
  for (const l of LETTER_LANGS) {
    assert.equal(letter(l).length, 5);
    assert.ok(!/[\u2013\u2014]/.test(JSON.stringify([letter(l), strings(l), wallWords(l), coinWords(l)])), l);
  }
});

test('our coin: only our address counts, pools are added up', () => {
  const a = 'A'.repeat(43), pair = (address, vol, extra) => ({ baseToken: { address, symbol: 'ANARK' }, priceUsd: '0.00005', marketCap: 50000, volume: { h24: vol }, txns: { h24: { buys: 2, sells: 1 } }, priceChange: { h24: 5 }, pairAddress: `p${vol}`, ...extra });
  assert.ok(isAddress(a) && !isAddress('') && !isAddress('0x' + 'a'.repeat(40)) && !isAddress(undefined));
  assert.equal(summary([], a), null); assert.equal(summary(null, a), null); assert.equal(summary([pair('B'.repeat(43), 9)], a), null);
  const s = summary([pair(a, 10), pair(a, 30, { liquidity: { usd: 7 } }), pair('B'.repeat(43), 99)], a);
  assert.deepEqual([s.pool, s.volume, s.buys, s.sells, s.liquidity], ['p30', 40, 4, 2, 7]);
  assert.equal(summary([pair(a, 10)], a).liquidity, null);
  const now = 1e12, json = { data: { attributes: { ohlcv_list: [[1e9 - 60, 0, 0, 0, 0.00004, 1], [1e9 - 900, 0, 0, 0, 0.00002, 1], [1e9 - 90000, 0, 0, 0, 1, 1]] } } };
  assert.deepEqual(line(json, s, now).map(([, v]) => Math.round(v)), [20000, 40000]);
  assert.equal(money(69619, 'en'), '$69,619'); assert.equal(money(69619, 'en', true), '$69.6K'); assert.equal(money(0.00006962, 'en'), '$0.00006962');
  assert.equal(percent(-3.94, 'en'), '-3.9%');
});

test('coin words exist in every language', () => {
  assert.deepEqual([...COIN_LANGS].sort(), LANGS.map(([c]) => c).sort());
  for (const l of COIN_LANGS) assert.ok(Object.values(coinWords(l)).every(Boolean), l);
});

test('no slurs, links or borrowed names', () => {
  for (const n of ['ANARK', 'Official Anark', 'АNARK', 'A N A R K', 'A.N.A.R.K', 'ＡＮＡＲＫ', 'AN4RK', 'fuck this', 'n i g g e r', 'n.i.g.g.a', 'visit x.com', 'free-sol.xyz', 'discord.gg/abc', '@scammer', 'KKK', '\u2800', '\u3164', `a${'\u0301'.repeat(24)}`, '']) assert.equal(clean(n), null, n);
  for (const n of ['Baby Dog', 'ぴょん', 'Кот', 'Élan', 'Pepe 2.0', 'हिन्दी']) assert.equal(clean(n), n);
  assert.equal(clean('  Moon   Dog '), 'Moon Dog');
});

test('the wall does not repeat itself', () => {
  const list = [{ k: 'empty', v: {} }, { k: 'rate', v: {} }];
  assert.equal(choose(list, [{ k: 'empty', g: 4 }], 1).k, 'rate');
  assert.equal(choose(list, [{ k: 'rate', g: 0 }, { k: 'pools', g: 1 }], 1).k, 'empty');
  assert.notEqual(choose([list[0]], [{ k: 'rate', g: 4 }], 1).g, 4);
});

test('every wall line exists in every language', () => {
  assert.deepEqual([...WALL_LANGS].sort(), LANGS.map(([c]) => c).sort());
  for (const lang of WALL_LANGS) {
    assert.equal(wallWords(lang).grumbles.length, 9);
    for (const [k, gs] of Object.entries(FITS)) for (const g of gs) {
      const s = sentence({ k, g, v: { n: 7, t: 90, m: 4, x: 'Base' } }, lang);
      assert.ok(s.fact && s.grumble && !/[{}]/.test(s.fact), lang + k + g);
    }
  }
});

test('survives an empty record and a half-written line', () => {
  assert.equal(build([], []).checked, 0);
  assert.deepEqual(parseLines('{"a":1}\n{"a":'), [{ a: 1 }]);
});

test('derives the curve address from the mint', () => {
  assert.equal(curveOf('FS6rRgsZRM7oUqN9ti6FLaDeTKUgcUvGVSTne3u6XGuZ'), '7drWAiYGXzFXTc4fjmVXnaVRNa4G4qxEmCEDS9pNjyX5');
});
