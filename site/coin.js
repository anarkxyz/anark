// Live numbers for our own coin. Jupiter knows a coin seconds after it is created and speaks for its first hour;
// DexScreener needs a minute or more, runs up to a minute behind, and takes over after that. The line is from GeckoTerminal.
export const isAddress = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s ?? '');
const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== '' ? Number(x) : null);

// A coin can trade in several pools. The busiest one speaks for it; volume and trades are added up.
// `home` is the pool the coin moved to when it left the bonding curve, if we were told.
export function summary(pairs, address, home) {
  const mine = (Array.isArray(pairs) ? pairs : []).filter((p) => p?.baseToken?.address === address && num(p.priceUsd) > 0);
  if (!mine.length) return null;
  const busiest = (list, span) => list.reduce((a, b) => ((num(b.volume?.[span]) ?? 0) > (num(a.volume?.[span]) ?? 0) ? b : a));
  let main = mine.find((p) => home && p.pairAddress === home) ?? busiest(mine, 'h24');
  // A finished bonding curve keeps its last price and a full day of volume. Once trading is livelier elsewhere, it no longer speaks.
  if (main.dexId === 'pumpfun') main = busiest([main, ...mine], 'm5');
  const sum = (f) => mine.reduce((n, p) => n + (num(f(p)) ?? 0), 0);
  return {
    symbol: String(main.baseToken.symbol ?? '').slice(0, 14), price: num(main.priceUsd), cap: num(main.marketCap) ?? num(main.fdv),
    change: num(main.priceChange?.h24), volume: sum((p) => p.volume?.h24), buys: sum((p) => p.txns?.h24?.buys), sells: sum((p) => p.txns?.h24?.sells),
    liquidity: mine.some((p) => num(p.liquidity?.usd) !== null) ? sum((p) => p.liquidity?.usd) : null, pool: main.pairAddress,
    born: Math.min(...mine.map((p) => num(p.pairCreatedAt) ?? Infinity)),
  };
}

// The same answer from Jupiter: undefined when it cannot say, null when it has the coin but nobody traded it.
// Its liquidity is counted differently from DexScreener's, so it is left out instead of jumping later.
export function early(list, address) {
  const c = (Array.isArray(list) ? list : []).find((x) => x?.id === address);
  if (!c) return undefined;
  const price = num(c.usdPrice), day = c.stats24h ?? {};
  if (!(price > 0)) return num(day.numBuys) > 0 ? undefined : null;
  return {
    symbol: String(c.symbol ?? '').slice(0, 14), price, cap: num(c.mcap) ?? num(c.fdv), change: num(day.priceChange),
    volume: (num(day.buyVolume) ?? 0) + (num(day.sellVolume) ?? 0), buys: num(day.numBuys) ?? 0, sells: num(day.numSells) ?? 0,
    liquidity: null, pool: c.graduatedPool || null, born: Date.parse(c.firstPool?.createdAt) || Infinity,
  };
}

const HOUR = 36e5;
const born = (...all) => Math.min(...all.map((c) => c?.born ?? Infinity));
// Who speaks: Jupiter while the coin is young or DexScreener has no market cap for it, DexScreener otherwise.
// On its first day a coin's change is counted from its opening price. DexScreener knows that price; Jupiter starts
// after the creator's own buy, which can turn +650% into +90%, so without DexScreener the change stays empty that day.
export function merge(dex, jup, now = Date.now()) {
  if (!jup) return dex || null;
  if (dex && dex.cap !== null && now - born(dex, jup) > HOUR) return dex;
  const open = dex && dex.change > -100 && dex.change !== null ? dex.price / (1 + dex.change / 100) : null;
  const change = open ? (jup.price / open - 1) * 100 : now - born(dex, jup) > 24 * HOUR ? jup.change : null;
  return { ...jup, change, liquidity: dex?.liquidity ?? null, pool: jup.pool ?? dex?.pool ?? null };
}

// A coin that has just left the bonding curve keeps the line it drew there.
export const joined = (past, pts) => [...past.filter(([t]) => !pts.length || t < pts[0][0]), ...pts];

// Candle size in minutes, so that a coin a few minutes old already has a line.
export const candle = (age) => (!Number.isFinite(age) ? 15 : age < 100 * 6e4 ? 1 : age < 8 * HOUR ? 5 : 15);

// Price candles, oldest first, turned into market cap. Only the last 24 hours count.
export function line(json, coin, now = Date.now()) {
  const list = json?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list) || !coin?.cap || !coin.price) return [];
  const k = coin.cap / coin.price;
  return list.map(([t, , , , close]) => [t * 1000, close * k]).filter(([t, v]) => now - t <= 864e5 && v > 0).sort((a, b) => a[0] - b[0]);
}

export function money(v, lang, short) {
  if (v === null || v === undefined) return '';
  const o = { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' };
  if (v < 1) return v.toLocaleString(lang, { ...o, maximumSignificantDigits: 4 });
  // Short figures look the same everywhere: $69.6K is how every chart writes it.
  return short && v >= 1000 ? v.toLocaleString('en', { ...o, notation: 'compact', maximumFractionDigits: 1 }) : v.toLocaleString(lang, { ...o, maximumFractionDigits: 0 });
}
export const percent = (v, lang) => (v === null ? '' : (v / 100).toLocaleString(lang, { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 }));

// Calls onData(summary) with every answer, onData(null) only when Jupiter has said for 12 seconds that nobody has traded yet
// (it can know a coin and miss its first trades, and that answer is cached for 10; DexScreener's silence means nothing for a minute),
// and onLost() when there is nothing we can vouch for: the last answer is too old, or both were asked and neither could say.
export function follow(address, { onData, onLine, onLost }) {
  const dex = { every: 19000 }, jup = { every: 9000 }; // each: c = last answer, at = when it came, next = when to ask again
  let coin = null, lost = false, lineAt = 0, linePool = null, past = null;
  // The last line is kept for the visit, so a reload does not wait for it.
  const kept = `line:${address}`;
  try { const k = JSON.parse(sessionStorage.getItem(kept)); if (k && Date.now() - k.at < HOUR) onLine(k.pts); } catch { /* nothing kept */ }
  const get = (u) => fetch(u, { signal: AbortSignal.timeout(9000) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const fresh = (s, ms = 180000) => (s.at && Date.now() - s.at < ms ? s.c : undefined);
  async function drawLine() {
    // Jupiter knows whether the coin has moved, so the line waits for its first word.
    if (!coin?.pool || !jup.heard || (Date.now() < lineAt && coin.pool === linePool)) return;
    const k = coin, age = Date.now() - k.born, size = candle(age);
    const candles = async (pool) => line(await get(`https://api.geckoterminal.com/api/v2/networks/solana/pools/${pool}/ohlcv/minute?aggregate=${size}&limit=${size === 15 ? 96 : 100}&currency=usd`), k);
    lineAt = Date.now() + 45000; linePool = k.pool;
    try {
      if (!past && k.pool === jup.c?.pool && age < 24 * HOUR) {
        const pairs = await get(`https://api.dexscreener.com/token-pairs/v1/solana/${address}`);
        const curve = pairs.find((p) => p?.dexId === 'pumpfun' && p.baseToken?.address === address && p.pairAddress !== k.pool);
        past = curve ? await candles(curve.pairAddress) : [];
      }
      const pts = joined(past ?? [], await candles(k.pool));
      lineAt = Date.now() + (age < HOUR ? 60000 : 5 * 60000); onLine(pts);
      try { sessionStorage.setItem(kept, JSON.stringify({ at: Date.now(), pts })); } catch { /* private mode */ }
    } catch { /* asked again in a minute */ }
  }
  function tell() {
    // In a fast first hour a minute-old number loses to a newer one.
    const d = fresh(dex), j = fresh(jup, d ? 45000 : undefined), now = merge(d, j);
    if (now) { coin = { ...now, born: born(now, jup.c) }; lost = false; onData(coin); drawLine(); return; }
    const had = coin; coin = null;
    if (j === null && Date.now() - jup.quiet > 12000) { lost = false; onData(null); }
    else if (!lost && (had || (dex.heard && jup.heard))) { lost = true; onLost(); }
  }
  async function ask(s, url, read) {
    if (Date.now() < (s.next ?? 0)) return;
    s.next = Date.now() + (s === jup && !coin ? 4500 : s.every);
    try {
      const c = read(await get(url));
      s.quiet = c === null ? (s.quiet || Date.now()) : 0;
      // One empty answer does not wipe a number that is still good.
      if (c || !fresh(s)) { s.c = c; s.at = Date.now(); }
    } catch (e) { if (e.message === '429') s.next = Date.now() + 30000; }
    s.heard = true;
    tell();
  }
  // Asked again before DexScreener's last answer gets too old, so an outage there does not blank the page.
  const needsJupiter = () => { const d = fresh(dex, 60000); return !d || d.cap === null || Date.now() - born(d, jup.c) < HOUR; };
  function tick() {
    if (document.hidden) return;
    const first = !jup.next;
    ask(dex, `https://api.dexscreener.com/tokens/v1/solana/${address}`, (x) => summary(x, address, jup.c?.pool));
    if (first || needsJupiter()) ask(jup, `https://api.jup.ag/tokens/v2/search?query=${address}`, (x) => early(x, address));
  }
  tick(); setInterval(tick, 5000);
  document.addEventListener('visibilitychange', tick);
}

// One line, its high and low written on it, and a readout under the pointer.
export function chart(box, say) {
  const NS = 'http://www.w3.org/2000/svg', el = (n, a, text) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (text) e.textContent = text; return e; };
  let pts = [], at = null;
  function draw() {
    const w = box.clientWidth, h = box.clientHeight;
    box.replaceChildren();
    if (pts.length < 3 || !w) return;
    const vs = pts.map((p) => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), top = 34, foot = 34, span = hi - lo || hi;
    const x = (t) => 8 + ((t - pts[0][0]) / (pts.at(-1)[0] - pts[0][0])) * (w - 20), y = (v) => top + (1 - (v - lo) / span) * (h - top - foot);
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': say.label(lo, hi, vs.at(-1)) });
    const tag = (p, dy) => { const px = x(p[0]), anchor = px < 70 ? 'start' : px > w - 70 ? 'end' : 'middle'; svg.append(el('text', { x: px, y: y(p[1]) + dy, 'text-anchor': anchor }, say.value(p[1]))); };
    svg.append(el('path', { class: 'l', d: pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('') }));
    const now = pts.at(-1), focus = at === null ? now : pts.reduce((a, b) => (Math.abs(x(b[0]) - at) < Math.abs(x(a[0]) - at) ? b : a));
    if (at === null) { tag(pts[vs.indexOf(hi)], -14); tag(pts[vs.indexOf(lo)], 27); }
    else {
      const px = x(focus[0]), anchor = px < 100 ? 'start' : px > w - 100 ? 'end' : 'middle';
      svg.append(el('path', { class: 'c', d: `M${px} ${top - 8}V${h - 8}` }), el('text', { x: px, y: 16, 'text-anchor': anchor }, `${say.value(focus[1])}  ${say.time(focus[0])}`));
    }
    svg.append(el('circle', { cx: x(focus[0]), cy: y(focus[1]), r: 6 }));
    box.append(svg);
  }
  const move = (e) => { at = e.clientX - box.getBoundingClientRect().left; draw(); }, leave = () => { at = null; draw(); };
  box.addEventListener('pointermove', move); box.addEventListener('pointerdown', move); box.addEventListener('pointerleave', leave); box.addEventListener('pointercancel', leave);
  new ResizeObserver(draw).observe(box);
  return { set: (p) => { pts = p; box.hidden = p.length < 3; draw(); }, draw };
}
