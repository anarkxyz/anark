// Names of real coins, live: pump.fun from the public PumpPortal stream, other networks from GeckoTerminal's new pools.
// Names come from strangers. Links, slurs and anyone borrowing our own name are dropped, however they are spelled.
const LOOK = Object.fromEntries([...'аaеeоoрpсcуyхxкkмmтtнhвbіiѕsαaεeοoρpκkνvιiτt'].reduce((a, c, i, l) => (i % 2 ? a : [...a, [c, l[i + 1]]]), []).concat([['0', 'o'], ['1', 'i'], ['!', 'i'], ['3', 'e'], ['4', 'a'], ['5', 's'], ['7', 't'], ['$', 's']]));
const BLOCK = /fuck|\bshit|bitch|whore|slut|fagg|\bfag\b|molest|incest|lynch|terroris|murder|nigg|negro|\bcoon|kike|\bspic\b|chink|trann|\brape|rapist|hitler|nazi|\bheil|holocaust|\bjew|porn|\bpedo|child|\bcum\b|cunt|puss[yi]|\bdick|\bcock\b|\bsex|suicid|\bkill|\bisis\b|epstein|retard|\bkkk\b/;
const SQUASHED = /anark|nigg|fuck|fagg|hitler|holocaust|https?/;
const LINK = /[\p{L}\p{N}-]\.[a-z]{2,}|[@/\\]|1488/iu;
const HIDDEN = /[\u2800\u3164\u115f\u1160\uffa0]|\p{M}{3,}/u;
export const clean = (s) => {
  const t = String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 26 || HIDDEN.test(t)) return null;
  const wide = t.normalize('NFKC'), plain = wide.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase(), read = [...plain].map((c) => LOOK[c] ?? c).join('');
  return LINK.test(wide) || BLOCK.test(plain) || BLOCK.test(read) || SQUASHED.test(read.replace(/[^\p{L}\p{N}]/gu, '')) ? null : t;
};
export const NETS = [['base', 'Base'], ['bsc', 'BNB Chain'], ['robinhood', 'Robinhood Chain'], ['eth', 'Ethereum'], ['ink', 'Ink']];
const MONEY = /^w?(eth|btc|bnb|sol|usdc?|usdt0?|usd1|usdg|dai|weth|wbnb|cbbtc|steth|virtual)$/i;

// Turns one GeckoTerminal answer into coins. `since` decides which ones are new for this visitor.
export function pools(json, label, since, seen) {
  const out = [];
  for (const p of json?.data ?? []) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const name = String(p.attributes?.name ?? '').split(' / ')[0];
    if (MONEY.test(name)) continue;
    out.push({ name: clean(name), from: label, fresh: Date.parse(p.attributes?.pool_created_at) >= since });
  }
  return out;
}

export function listen({ onCount, onName, onState }) {
  const since = Date.now(), seen = new Set(), queue = [], up = { pump: false, nets: false };
  const state = (k, v) => { up[k] = v; onState(up.pump || up.nets); };

  let wait = 1500, k = 0;
  (function connect() {
    let ws;
    try { ws = new WebSocket('wss://pumpportal.fun/api/data'); } catch { state('pump', false); return; }
    ws.onopen = () => { wait = 1500; ws.send(JSON.stringify({ method: 'subscribeNewToken' })); state('pump', true); };
    ws.onmessage = (e) => { let d; try { d = JSON.parse(e.data); } catch { return; } if (d.txType === 'create' && d.pool === 'pump' && d.mint) { onCount(1); if (k++ % 2 === 0) onName(clean(d.name), 'pump.fun'); } };
    ws.onclose = () => { state('pump', false); setTimeout(connect, wait); wait = Math.min(wait * 2, 60000); };
  })();

  // One network at a time, slowly: the public API allows only a few calls a minute.
  let turn = 0, pause = 0;
  async function ask() {
    if (document.hidden || Date.now() < pause) return;
    const [id, label] = NETS[turn++ % NETS.length];
    try {
      const r = await fetch(`https://api.geckoterminal.com/api/v2/networks/${id}/new_pools?page=1`, { signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw new Error(r.status);
      const got = pools(await r.json(), label, since, seen);
      onCount(got.filter((c) => c.fresh).length);
      // Every coin is counted, but only a few names per answer are shown, so no network drowns out the others.
      queue.push(...got.filter((c) => c.name).slice(0, 3));
      state('nets', true);
    } catch { pause = Date.now() + 60000; state('nets', false); }
  }
  [3000, 9000].forEach((ms) => setTimeout(ask, ms));
  setInterval(ask, 25000);
  setInterval(() => { const c = queue.shift(); if (c) onName(c.name, c.from); }, 4500);
}
