// Live numbers for our own coin. Price and volume from DexScreener, the 24-hour line from GeckoTerminal.
export const isAddress = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s ?? '');
const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== '' ? Number(x) : null);

// A coin can trade in several pools. The busiest one speaks for it; volume and trades are added up.
export function summary(pairs, address) {
  const mine = (Array.isArray(pairs) ? pairs : []).filter((p) => p?.baseToken?.address === address && num(p.priceUsd) > 0);
  if (!mine.length) return null;
  const main = mine.reduce((a, b) => ((num(b.volume?.h24) ?? 0) > (num(a.volume?.h24) ?? 0) ? b : a));
  const sum = (f) => mine.reduce((n, p) => n + (num(f(p)) ?? 0), 0);
  return {
    symbol: String(main.baseToken.symbol ?? '').slice(0, 14), price: num(main.priceUsd), cap: num(main.marketCap) ?? num(main.fdv),
    change: num(main.priceChange?.h24), volume: sum((p) => p.volume?.h24), buys: sum((p) => p.txns?.h24?.buys), sells: sum((p) => p.txns?.h24?.sells),
    liquidity: mine.some((p) => num(p.liquidity?.usd) !== null) ? sum((p) => p.liquidity?.usd) : null, pool: main.pairAddress,
  };
}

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

// Calls onData(summary | null) whenever there is an answer, and onLost() once the last answer is too old to show.
export function follow(address, { onData, onLine, onLost }) {
  let last = 0, coin = null, lineAt = 0;
  // The last line is kept for the visit, so a reload does not wait for it.
  const kept = `line:${address}`;
  try { const k = JSON.parse(sessionStorage.getItem(kept)); if (k && Date.now() - k.at < 36e5) onLine(k.pts); } catch { /* nothing kept */ }
  const get = (u) => fetch(u, { signal: AbortSignal.timeout(9000) }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  async function drawLine() {
    if (!coin || Date.now() < lineAt) return;
    lineAt = Date.now() + 45000;
    try {
      const pts = line(await get(`https://api.geckoterminal.com/api/v2/networks/solana/pools/${coin.pool}/ohlcv/minute?aggregate=15&limit=96&currency=usd`), coin);
      lineAt = Date.now() + 5 * 60000; onLine(pts);
      try { sessionStorage.setItem(kept, JSON.stringify({ at: Date.now(), pts })); } catch { /* private mode */ }
    } catch { /* asked again in a minute */ }
  }
  async function ask() {
    if (document.hidden) return;
    try { coin = summary(await get(`https://api.dexscreener.com/tokens/v1/solana/${address}`), address); last = Date.now(); onData(coin); drawLine(); }
    catch { if (last && Date.now() - last > 180000) onLost(); }
  }
  ask(); setInterval(ask, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });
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
