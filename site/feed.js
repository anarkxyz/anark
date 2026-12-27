// Names of real coins, straight from the public PumpPortal stream, as they are created.
const BLOCK = /n[i1!]gg|f[a@]gg|k[i1]ke|sp[i1]c\b|ch[i1]nk|tr[a@]nn|r[a@]pe|r[a@]pist|hitler|nazi|h[e3]il|holocaust|jew|porn|p[e3]do|child|cum\b|c[u*]nt|p[u*]ssy|d[i1]ck|c[o0]ck|sex|suicid|kill|isis\b|epstein|retard|https?:|\.com|t\.me/i;
export const clean = (s) => {
  const t = String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return !t || t.length > 26 || BLOCK.test(t) ? null : t;
};
export function listen({ onCoin, onState }) {
  let wait = 1500, ws;
  (function connect() {
    try { ws = new WebSocket('wss://pumpportal.fun/api/data'); } catch { onState(false); return; }
    ws.onopen = () => { wait = 1500; ws.send(JSON.stringify({ method: 'subscribeNewToken' })); onState(true); };
    ws.onmessage = (e) => { let d; try { d = JSON.parse(e.data); } catch { return; } if (d.txType === 'create' && d.pool === 'pump' && d.mint) onCoin(clean(d.name)); };
    ws.onclose = () => { onState(false); setTimeout(connect, wait); wait = Math.min(wait * 2, 60000); };
  })();
}
