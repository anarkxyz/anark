import { config } from './config.js';
import { LANGS, pick, strings } from './i18n.js';
import { clean, listen } from './feed.js';
import { start } from './scene.js';

const $ = (id) => document.getElementById(id);
const store = { get: () => { try { return localStorage.getItem('lang'); } catch { return null; } }, set: (v) => { try { if (v) localStorage.setItem('lang', v); else localStorage.removeItem('lang'); } catch { /* private mode */ } } };
const json = (f) => fetch(`data/${f}.json`, { cache: 'no-cache' }).then((r) => r.json()).catch(() => null);
const [record, names] = await Promise.all([json('record'), json('names')]);
const wanted = navigator.languages ?? [navigator.language];
let chosen = new URLSearchParams(location.search).get('lang') ?? store.get(); // null means: follow the browser
let lang = pick(chosen, wanted);
let t = strings(lang), online = null, count = 0;

// Language
function paint() {
  t = strings(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelector('meta[name=description]').content = t.desc;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
  $('langNow').textContent = lang.toUpperCase(); $('langBtn').ariaLabel = `${t.lang}: ${LANGS.find(([c]) => c === lang)[1]}`;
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
const items = [['', ''], ...LANGS].map(([code, name]) => {
  const b = document.createElement('button');
  b.type = 'button'; b.role = 'menuitemradio'; b.dataset.code = code; b.textContent = name; if (code) b.lang = code;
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
$('lang').onkeydown = (e) => {
  if ($('langMenu').hidden) return;
  const i = items.indexOf(document.activeElement), step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (e.key === 'Escape') { menu(false); $('langBtn').focus(); }
  if (step) { e.preventDefault(); items[(i + step + items.length) % items.length].focus(); }
};

// Links that exist
for (const k of ['x', 'github']) if (config[k]) { $(k).href = config[k]; $(k).hidden = false; }
if (config.token) {
  $('token').hidden = false; $('ca').textContent = config.token;
  if (config.tokenUrl) { $('buy').href = config.tokenUrl; $('buy').hidden = false; }
  $('copy').onclick = async () => { await navigator.clipboard.writeText(config.token); $('copy').textContent = t.copied; setTimeout(() => { $('copy').textContent = t.copy; }, 1400); };
}

// 1 of 100 creators, 58.6 of 100 coins
function grid(id, full) {
  $(id).innerHTML = Array.from({ length: 100 }, (_, i) => {
    const f = Math.max(0, Math.min(1, full - i));
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="off" cx="50" cy="50" r="44"/>${f ? `<clipPath id="${id}${i}"><rect width="${6 + 88 * f}" height="100"/></clipPath><circle class="on" cx="50" cy="50" r="46" clip-path="url(#${id}${i})"/>` : ''}</svg>`;
  }).join('');
}
grid('g1', 1); grid('g2', 58.6);
const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lit'); seen.unobserve(e.target); } }), { threshold: .45 });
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
(names ?? []).filter(([n]) => clean(n)).slice(0, 13).reverse().forEach(([n, from]) => add(n, from));
paint();
listen({
  onCount: (k) => { count += k; $('n').textContent = count.toLocaleString(lang); },
  onName: (name, from) => { if (name && !rows.some((li) => li.dataset.name === name)) add(name, from); },
  onState: (ok) => { if (online !== ok) { online = ok; $('live').textContent = ok || count ? t.live : t.old; } },
});

start($('poster'), $('dive')).catch((e) => { console.warn(e); document.body.classList.add('flat'); });
