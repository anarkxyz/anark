import { config } from './config.js';
import { LANGS, pick, strings } from './i18n.js';
import { clean, listen } from './feed.js';
import { start } from './scene.js';
import { chart, follow, isAddress, money, percent } from './coin.js';
import { coinWords } from './coin-text.js';
import { letter } from './letter.js';
import { notes } from './notes.js';
import { sentence, wallWords } from './wall-text.js';

const $ = (id) => document.getElementById(id);
const store = { get: () => { try { return localStorage.getItem('lang'); } catch { return null; } }, set: (v) => { try { if (v) localStorage.setItem('lang', v); else localStorage.removeItem('lang'); } catch { /* private mode */ } } };
const json = (f) => fetch(`data/${f}.json`, { cache: 'no-cache', signal: AbortSignal.timeout(5000) }).then((r) => r.json()).catch(() => null);
let record = null, wall = null;
start($('poster'), $('dive')).catch((e) => { console.warn(e); document.body.classList.add('flat'); });
const wanted = navigator.languages ?? [navigator.language];
let chosen = new URLSearchParams(location.search).get('lang') ?? store.get(); // null means: follow the browser
let lang = pick(chosen, wanted);
let t = strings(lang), online = null, count = 0;

// Language
function ago(ms) {
  const min = Math.min(0, Math.round((ms - Date.now()) / 60000)), f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  return min > -60 ? f.format(min, 'minute') : min > -1440 ? f.format(Math.round(min / 60), 'hour') : f.format(Math.round(min / 1440), 'day');
}
// The newest line writes itself, word by word, the first time it is seen.
function write(el, text) {
  if (el.ariaLabel === text) return;
  el.ariaLabel = text; el.role = 'text';
  const parts = /^(zh|ja)$/.test(lang) ? [...text] : text.split(/(?<=\s)/);
  el.replaceChildren(...parts.map((p) => Object.assign(document.createElement('i'), { textContent: p, ariaHidden: 'true' })));
  [...$('fact').children, ...$('grumble').children].forEach((w, i) => w.style.setProperty('--d', `${i * (parts.length > 24 ? 45 : 90)}ms`));
}
function paintNotes() {
  const w = notes(lang);
  $('notesTitle').textContent = w.title;
  w.list.forEach((text, i) => {
    const a = flyers[i], q = new URLSearchParams({ text, url: 'https://anark.xyz' });
    a.href = `https://x.com/intent/post?${q}`; a.firstChild.textContent = text; a.lastChild.textContent = w.post;
  });
}
function paintWall() {
  const lines = (Array.isArray(wall) ? wall : []).map((l) => ({ ...l, ...sentence(l, lang) })).filter((l) => l.fact);
  $('wall').hidden = !lines.length;
  if (!lines.length) return;
  const w = wallWords(lang);
  $('wallTitle').textContent = w.title; $('wallNote').textContent = w.note;
  $('wallTime').dateTime = new Date(lines[0].t).toISOString(); $('wallTime').textContent = ago(lines[0].t);
  write($('fact'), lines[0].fact); write($('grumble'), lines[0].grumble);
  $('older').replaceChildren(...lines.slice(1, 7).map((l) => {
    const li = document.createElement('li'), time = document.createElement('time'), p = document.createElement('p'), em = document.createElement('em');
    time.dateTime = new Date(l.t).toISOString(); time.textContent = ago(l.t); em.textContent = l.grumble;
    p.append(`${l.fact} `, em); li.append(time, p);
    return li;
  }));
}

function paint() {
  t = strings(lang);
  paintWall(); paintNotes(); paintCoin();
  const [dear, ...lines] = letter(lang);
  $('dear').textContent = dear;
  $('letterText').replaceChildren(...lines.map((s) => Object.assign(document.createElement('p'), { textContent: s })));
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelector('meta[name=description]').content = t.desc;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
  $('langNow').textContent = lang.toUpperCase(); $('langBtn').ariaLabel = `${t.lang}: ${new Intl.DisplayNames([lang], { type: 'language' }).of(lang)}`;
  // Language names are written in the language you are reading, in its own alphabetical order.
  const say = new Intl.DisplayNames([lang], { type: 'language' });
  for (const b of items.slice(1)) { const n = say.of(b.dataset.code); b.textContent = n[0].toLocaleUpperCase(lang) + n.slice(1); }
  items.splice(1, items.length, ...items.slice(1).sort((a, b) => a.textContent.localeCompare(b.textContent, lang)));
  $('langMenu').append(...items);
  items[0].textContent = t.auto;
  items.forEach((b) => { b.ariaChecked = String(b.dataset.code === (chosen ? lang : '')); });
  $('n').textContent = count.toLocaleString(lang);
  if (online === false && !count) $('live').textContent = t.old;
  if (record?.checked >= 500) {
    const date = new Date(record.day + 'T12:00:00Z').toLocaleDateString(lang, { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const p = (record.empty / record.checked).toLocaleString(lang, { style: 'percent', maximumFractionDigits: 0 });
    $('own').hidden = false;
    $('own').textContent = t.own.replace('{date}', date).replace('{n}', record.checked.toLocaleString(lang)).replace('{p}', p);
  }
}
const flyers = Array.from({ length: 10 }, () => {
  const li = document.createElement('li'), a = document.createElement('a');
  a.target = '_blank'; a.rel = 'noopener'; a.append(document.createElement('span'), document.createElement('small'));
  li.append(a); $('flyers').append(li);
  return a;
});
const items = [['', ''], ...LANGS].map(([code, name]) => {
  const b = document.createElement('button');
  b.type = 'button'; b.role = 'menuitemradio'; b.dataset.code = code; b.title = name;
  b.onclick = () => { chosen = code || null; store.set(chosen); lang = pick(chosen, wanted); paint(); menu(false); $('langBtn').focus(); };
  $('langMenu').append(b);
  return b;
});
function menu(open) {
  $('langMenu').hidden = !open; $('langBtn').ariaExpanded = String(open);
  if (open) (items.find((b) => b.ariaChecked === 'true') ?? items[0]).focus({ preventScroll: true });
}
$('langBtn').onclick = () => menu($('langMenu').hidden);
addEventListener('pointerdown', (e) => { if (!$('lang').contains(e.target)) menu(false); });
$('lang').addEventListener('focusout', (e) => { if (e.relatedTarget && !$('lang').contains(e.relatedTarget)) menu(false); });
$('lang').onkeydown = (e) => {
  if ($('langMenu').hidden) return;
  const i = items.indexOf(document.activeElement), step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (e.key === 'Escape') { menu(false); $('langBtn').focus(); }
  if (step) { e.preventDefault(); items[(i + step + items.length) % items.length].focus(); }
};

// Links that exist
for (const k of ['x', 'github']) if (config[k]) { $(k).href = config[k]; $(k).hidden = false; }

// Our own coin. ?test=ADDRESS shows any other coin in its place, on a local machine only.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const test = local && !config.token && new URLSearchParams(location.search).get('test');
let address = [config.token, test].find(isAddress) ?? null;
let coin;
const cap = (v, short) => money(v, lang, short);
const plot = chart($('chart'), {
  value: (v) => cap(v, true), time: (ms) => new Date(ms).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' }),
  label: (lo, hi, now) => `${coinWords(lang).cap}, ${coinWords(lang).day}: ${cap(lo)} - ${cap(hi)}, ${cap(now)}`,
});
function paintCoin() {
  const w = coinWords(lang);
  document.querySelectorAll('[data-c]').forEach((el) => { el.textContent = w[el.dataset.c]; });
  $('coinTitle').textContent = w.title; $('coinLead').textContent = w.risk;
  $('coin').hidden = $('coinLive').hidden = !address;
  if (!address) return;
  $('coinNow').hidden = $('stats').hidden = $('barNow').hidden = !coin; $('coinWait').hidden = coin === undefined || Boolean(coin);
  $('coinWait').textContent = coin === null ? w.wait : w.unknown;
  if (!coin) return;
  $('cap').parentElement.hidden = coin.cap === null; $('change').parentElement.hidden = coin.change === null;
  $('cap').textContent = cap(coin.cap); $('change').textContent = percent(coin.change, lang);
  $('barCap').textContent = cap(coin.cap, true); $('barChange').textContent = percent(coin.change, lang);
  $('stats').replaceChildren(...[[w.price, cap(coin.price)], [w.vol, cap(coin.volume)], [w.trades, `${coin.buys.toLocaleString(lang)} / ${coin.sells.toLocaleString(lang)}`], [w.liq, cap(coin.liquidity)]].filter(([, v]) => v).map(([k, v]) => {
    const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v; d.append(dt, dd); return d;
  }));
  plot.draw();
}
function showCoin() {
  $('bar').hidden = false; document.body.classList.add('live');
  $('ca').textContent = address; $('barCa').textContent = `${address.slice(0, 4)}…${address.slice(-4)}`;
  document.querySelectorAll('[data-buy]').forEach((a) => { a.href = `https://pump.fun/coin/${address}`; });
  $('dex').href = `https://dexscreener.com/solana/${address}`;
  document.querySelectorAll('.copy').forEach((b) => {
    const word = b.querySelector('span') ?? b;
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(address); } catch { $('ca').scrollIntoView({ block: 'center' }); getSelection().selectAllChildren($('ca')); return; }
      word.textContent = t.copied; setTimeout(() => { word.textContent = word === b ? coinWords(lang).copyA : t.copy; }, 1400);
    };
  });
  follow(address, {
    onData: (c) => { coin = c; if (test && c) $('sym').textContent = c.symbol; paintCoin(); },
    onLine: (pts) => plot.set(pts),
    onLost: () => { coin = false; plot.set([]); paintCoin(); },
  });
}
if (address) showCoin();
else {
  // A page opened before the launch picks the address up by itself.
  const look = async () => {
    if (address || document.hidden) return;
    const found = (await fetch('config.js', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '')).match(/token: '(\w+)'/)?.[1];
    if (!address && isAddress(found)) { address = found; showCoin(); paintCoin(); }
  };
  look(); setInterval(look, 60000);
}

// 1 of 100 creators, 58.6 of 100 coins
function grid(id, full) {
  // One drawing per grid: a hundred separate ones are slow to paint.
  const dots = Array.from({ length: 100 }, (_, i) => {
    const f = Math.max(0, Math.min(1, full - i)), x = (i % 10) * 107 + 50, y = Math.floor(i / 10) * 107 + 50;
    return `<circle class="off" cx="${x}" cy="${y}" r="44"/>${f ? `<g${f < 1 ? ` clip-path="url(#${id}c)"` : ''}><circle class="on" cx="${x}" cy="${y}" r="46"/></g>${f < 1 ? `<clipPath id="${id}c"><rect x="${x - 50}" y="${y - 50}" width="${6 + 88 * f}" height="100"/></clipPath>` : ''}` : ''}`;
  });
  $(id).innerHTML = `<svg viewBox="0 0 1063 1063" aria-hidden="true">${dots.join('')}</svg>`;
}
grid('g1', 1); grid('g2', 58.6);
const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lit'); seen.unobserve(e.target); } }), { threshold: .45 });
const stuck = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lit'); stuck.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
flyers.forEach((a) => stuck.observe(a.parentElement));
stuck.observe(document.querySelector('.fresh'));
for (const id of ['g1', 'g2']) { [...$(id).querySelectorAll('.on')].forEach((c, i) => c.style.setProperty('--d', `${i * 22}ms`)); seen.observe($(id)); }
addEventListener('resize', () => place());

// Names sink into the dark as new ones arrive
const rows = [];
function place() {
  let y = 0;
  rows.forEach((li, i) => {
    const s = (innerWidth < 820 ? 0.94 : 0.9) ** i * Math.min(1, $('names').clientWidth / li.firstChild.offsetWidth);
    li.style.setProperty('--y', y); li.style.setProperty('--s', s); li.style.setProperty('--o', Math.max(0, 1 - i * 0.075));
    y += 1.1 * s;
  });
}
function add(name, from) {
  const li = document.createElement('li');
  const inner = document.createElement('span'); inner.textContent = name; li.dataset.name = name; li.append(inner);
  if (from) { const tag = document.createElement('small'); tag.textContent = from; inner.append(tag); } li.style.setProperty('--y', -.5); li.style.setProperty('--s', 1); li.style.setProperty('--o', 0);
  $('names').prepend(li); rows.unshift(li);
  while (rows.length > 14) rows.pop().remove();
  li.getBoundingClientRect(); place();
}
paint();
json('names').then((names) => (names ?? []).filter(([n]) => clean(n)).slice(0, 13).reverse().forEach(([n, from]) => add(n, from)));
Promise.all([json('record'), json('wall')]).then(([r, w]) => { record = r; wall = w; paint(); });
listen({
  onCount: (k) => { count += k; $('n').textContent = count.toLocaleString(lang); },
  onName: (name, from) => { if (name && !rows.some((li) => li.dataset.name === name)) add(name, from); },
  onState: (ok) => { if (online !== ok) { online = ok; $('live').textContent = ok || count ? t.live : t.old; } },
});

// The wall rewrites itself about once an hour; an open page picks the new line up.
setInterval(async () => { if (!document.hidden) { wall = (await json('wall')) ?? wall; paintWall(); } }, 5 * 60000);
