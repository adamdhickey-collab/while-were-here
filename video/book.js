/* The whole book, one part at a time: book.html?ch=2
 *
 * Same idea as the pilot (film.js): seek(t) draws the frame at t, pages are the
 * printed ones, and every move hangs on a spoken word. What is new is that the
 * camera reads by itself. It follows the words down the column, and direction.js
 * only says where to look away from them, and at what. */
import { CHAPTERS, narrated } from './narrate.js';
import { DIRECTION } from './direction.js';
import { DRAWINGS } from './drawings.js';

const PG = (300 / 25.4) * 96, W = 1920, H = 1080, TURN = 1.7;
const ch = new URLSearchParams(location.search).get('ch');
const stage = document.querySelector('#stage');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
const ramp = (t, a, b) => ease((t - a) / (b - a));
const mix = (a, b, p) => a + (b - a) * p;
const norm = (s) => s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

const [book, time, survey] = await Promise.all([
  fetch('/book.html').then((r) => r.text()).then((h) => new DOMParser().parseFromString(h, 'text/html')),
  fetch(`/film/ch${ch}/timeline.json`).then((r) => r.json()),
  Promise.all(['maple', 'lake'].map((n) => fetch(`/film/${n}.json`).then((r) => r.json()))).then(([maple, lake]) => ({ maple, lake })),
]);
const sections = [...book.querySelectorAll('section[data-folio]')];
const { from, to } = CHAPTERS[ch];

/* ---- When things are said ------------------------------------------------ */
const words = time.lines.flatMap((l) => l.text.split(/\s+/).map((raw, i) => ({ line: l.id, page: l.page, raw, n: norm(raw), t: l.words[i], end: l.words[i + 1] ?? l.end })));
/* at('phrase') is when it starts, at('phrase', 1) when it ends. "p37-2" is a line. ±seconds may follow: 'phrase +1.5' */
const lost = [];
function find(phrase) {
  const id = time.lines.find((l) => l.id === phrase);
  if (id) return { t: id.start, end: id.end, first: words.findIndex((w) => w.line === phrase), n: id.words.length };
  const pin = phrase.match(/^(.*) (p\d+(?:-\d+)?)$/); if (pin) phrase = pin[1];
  const want = phrase.split(/\s+/).map(norm).filter(Boolean); const live = words.map((w, i) => [w, i]).filter(([w]) => w.n && (!pin || w.line === pin[2] || `p${w.page}` === pin[2]));
  const hits = []; for (let i = 0; i + want.length <= live.length; i += 1) if (want.every((x, k) => live[i + k][0].n === x)) hits.push(i);
  if (hits.length !== 1) { lost.push(`"${phrase}" ×${hits.length}`); return { t: 0, end: 0, first: 0, n: 1 }; }
  const a = live[hits[0]], b = live[hits[0] + want.length - 1];
  return { t: a[0].t, end: b[0].end, first: a[1], n: b[1] - a[1] + 1 };
}
const at = (cue, edge = 0) => {
  if (typeof cue === 'number') return cue;
  const m = cue.match(/^(>?)(.*?)(?:\s+([+-]\d+(?:\.\d+)?))?$/s); const f = find(m[2]);
  return (edge || m[1] ? f.end : f.t) + Number(m[3] || 0);
};

/* ---- Spreads ------------------------------------------------------------- */
const spreads = [];
for (let v = from; v <= to; v += 2) {
  const el = document.createElement('div'); el.className = 'set'; Object.assign(el.style, { width: `${2 * PG}px`, height: `${PG}px` });
  const pages = [v, v + 1].map((n, i) => { const p = document.importNode(sections[n - 1], true); p.style.left = `${i * PG}px`; p.dataset.n = n; el.append(p); return p; });
  stage.append(el); spreads.push({ v, el, pages });
}
/* A part after the first opens on the last spread of the one before, so its first cut is a page turn. */
if (ch !== '1' || from > 1) {
  const v = from - 2; const el = document.createElement('div'); el.className = 'set'; Object.assign(el.style, { width: `${2 * PG}px`, height: `${PG}px` });
  const pages = [v, v + 1].map((n, i) => { const p = document.importNode(sections[n - 1], true); p.style.left = `${i * PG}px`; el.append(p); return p; });
  stage.append(el); spreads.unshift({ v, el, pages, before: true });
}
const pageOf = (n) => spreads.flatMap((s) => s.pages).find((p) => p.dataset.n === String(n));

/* ---- Words on the page --------------------------------------------------- */
function wrap(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    const f = document.createDocumentFragment();
    for (const m of n.data.matchAll(/(\S+)|(\s+)/g)) { if (m[2]) { f.append(' '); continue; } const w = document.createElement('span'); w.className = 'word'; w.textContent = m[1]; f.append(w); }
    n.replaceWith(f);
  }
  return [...root.querySelectorAll('.word')];
}
for (const s of spreads) for (const p of s.pages) {
  if (!p.dataset.n) continue;
  for (const h of narrated(p, Number(p.dataset.n))) {
    const line = time.lines.find((l) => l.id === h.id);
    if (!line || line.text !== h.text) throw new Error(`${h.id} no longer says what the page says. Run narration.mjs and voice it again.`);
    const els = wrap(h.el); const mine = words.filter((w) => w.line === h.id);
    if (els.length === mine.length) mine.forEach((w, i) => { w.el = els[i]; if (h.kind === 'text') els[i].classList.add('w'); });
    else mine.forEach((w) => { w.el = els[0] || h.el; });         // a title set tight has no spaces to split on
  }
}
await document.fonts.ready;

/* ---- Plates: a picture or a drawing takes the whole frame ----------------- */
const D = DIRECTION[ch];
const pictures = Object.fromEntries([...book.querySelectorAll('img')].map((i) => [i.getAttribute('src').replace(/^.*\/|\.\w+$/g, ''), i.getAttribute('src')]));
const plates = (D.plates || []).map((p) => {
  const a = at(p.from) - (p.lead ?? 0.35), b = at(p.to, 1) + (p.hold ?? 0.35); const el = document.createElement('div'); el.className = `shot${p.dark ? ' shot--dark' : ''}`;
  if (p.img && !pictures[p.img]) throw new Error(`The book does not print ${p.img}`);
  if (p.img) { el.innerHTML = `<img alt="" src="${pictures[p.img]}">${p.over ? `<canvas width="${W}" height="${H}"></canvas>` : ''}`; } else { el.innerHTML = `<canvas width="${W}" height="${H}"></canvas>`; }
  stage.append(el);
  if (!p.img && !DRAWINGS[p.draw]) throw new Error(`No drawing called ${p.draw}`);
  return { ...p, a, b, el, node: el.firstChild, fade: p.fade ?? 0.8 };
}).sort((x, y) => x.a - y.a);
await Promise.all([...document.images].map((i) => i.decode().catch(() => { throw new Error(`Missing image ${i.src}`); })));
const css = (name, el = stage) => getComputedStyle(el).getPropertyValue(name).trim();
const inks = Object.fromEntries(['ink', 'ink-soft', 'ink-faint', 'paper', 'paper-pale', 'rust', 'lake', 'moss', 'amber', 'charcoal', 'void', 'biolume', 'acid', 'lavender'].map((k) => [k, css(`--${k}`)]));

const night = { ...inks, ink: inks.paper, 'ink-soft': inks.paper, 'ink-faint': inks.paper };

/* ---- Marks: the pen goes under a few phrases, not every one --------------- */
const marks = (D.marks || []).map((m) => { const f = find(m); return words.slice(f.first, f.first + f.n).map((w) => { w.el.classList.add('mark'); return w; }); }).flat();

/* ---- Page turns ----------------------------------------------------------- */
spreads.forEach((s, i) => {
  if (!i) { s.on = -1; return; }
  const first = time.lines.find((l) => l.page === s.v || l.page === s.v + 1);
  s.on = D.turns?.[s.v] != null ? at(D.turns[s.v]) : first ? first.start - 3.0 : null;
});
if (spreads.some((s) => s.on == null)) throw new Error(`Say when to turn to ${spreads.filter((s) => s.on == null).map((s) => s.v)} in direction.js`);
spreads.forEach((s, i) => { s.off = spreads[i + 1] ? spreads[i + 1].on + TURN : Infinity; });

/* ---- Camera --------------------------------------------------------------- */
const WIDE = [PG, PG / 2, 0.957];
const close = new Set(marks); { let k = 0; for (const w of words) { if (close.has(w)) k = w.end + 0.7; else if (w.t < k) close.add(w); } }
const boxIn = (el, set) => { const r = el.getBoundingClientRect(), s = set.getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2, r.width, r.height]; };
for (const s of spreads) {
  const wants = []; const say = (a, c) => wants.push({ a, c });
  say(-10, WIDE);
  for (const w of words.filter((x) => x.el && s.el.contains(x.el))) {
    const [x, y] = boxIn(w.el, s.el); const title = w.el.closest('h2,h3,.closing__line,.closing__coda,.pull-quote,.divider__statement,.deck');
    const host = w.el.closest('p,h2,h3,blockquote'); const hb = boxIn(host, s.el);
    /* Two columns stay whole in the frame. For a marked phrase the camera leans in to its column. */
    const cols = getComputedStyle(host.parentElement).columnCount; const pageLeft = x > PG ? PG : 0; let cx = hb[0];
    if (cols === '2') { const pb = boxIn(host.parentElement, s.el); cx = pb[0] + (x < pb[0] ? -1 : 1) * (close.has(w) ? pb[2] / 4 : 30); }
    const wide = host.matches('h2') ? 1.7 : cols === '2' ? (close.has(w) ? 3.2 : D.zoom ?? 2.08) : clamp(0.62 * W / Math.max(300, hb[2]), 1.5, 2.5);
    say(w.t - 0.25, [mix(cx, x, title ? 0 : 0.05), y + (title ? 30 : 14), wide, pageLeft]);
  }
  /* rest on the whole spread before leaving it */
  if (s.off < Infinity) say(s.off - TURN - 0.9, WIDE);
  for (const l of (D.looks || [])) {
    const p = pageOf(l.page); if (!p || !s.el.contains(p)) continue;
    const el = l.on ? p.querySelector(l.on) : p; if (!el) throw new Error(`Page ${l.page} has no ${l.on}`);
    const b = boxIn(el, s.el); const c = [b[0] + (l.dx || 0) * b[2], b[1] + (l.dy || 0) * b[3], l.z]; const a = at(l.from), z = l.to ? at(l.to, 1) : a + (l.for ?? 3);
    for (let i = wants.length - 1; i >= 0; i -= 1) if (wants[i].a >= a && wants[i].a < z) wants.splice(i, 1);
    const after = wants.filter((x) => x.a < a).sort((x, y) => x.a - y.a).at(-1)?.c;
    say(a, c); if (l.push) say((a + z) / 2, [c[0], c[1], l.z * l.push]);
    if (!wants.some((x) => x.a >= z && x.a < z + 0.6)) say(z, words.filter((w) => w.el && s.el.contains(w.el) && w.t <= z).length ? wants.filter((x) => x.a >= z).sort((x, y) => x.a - y.a)[0]?.c ?? after : WIDE);
  }
  wants.sort((x, y) => x.a - y.a);
  /* The wanted position jumps from word to word. Averaging it over a few seconds
     turns the jumps into one continuous, unhurried move. */
  const RATE = 12, SIG = D.calm ?? 1.25; const t0 = Math.max(0, s.on - 1), t1 = Math.min(time.total, s.off + 1); const n = Math.ceil((t1 - t0) * RATE) + 2;
  const raw = []; let k = 0; const pad = Math.ceil(SIG * 3.2 * RATE);
  for (let i = -pad; i < n + pad; i += 1) { const t = t0 + i / RATE; while (k + 1 < wants.length && wants[k + 1].a <= t) k += 1; const c = wants[k].c; raw.push([c[0], c[1], Math.log(c[2])]); }
  const ker = Array.from({ length: 2 * pad + 1 }, (_, i) => Math.exp(-(((i - pad) / RATE / SIG) ** 2) / 2)); const sum = ker.reduce((a, b) => a + b, 0);
  s.path = Array.from({ length: n }, (_, i) => [0, 1, 2].map((d) => { let v = 0; for (let j = 0; j <= 2 * pad; j += 1) v += ker[j] * raw[Math.min(raw.length - 1, i + j)][d]; return v / sum; })); s.t0 = t0; s.rate = RATE;
}
function camera(s, t) {
  const u = clamp((t - s.t0) * s.rate, 0, s.path.length - 1.001), i = Math.floor(u), p = u - i; const a = s.path[i], b = s.path[i + 1] || a;
  const z = Math.max(0.957, Math.exp(mix(a[2], b[2], p)) * (1 + 0.006 * Math.sin(t / 4.1)));
  const x = clamp(mix(a[0], b[0], p), W / 2 / z, 2 * PG - W / 2 / z), y = clamp(mix(a[1], b[1], p), H / 2 / z, PG - H / 2 / z);
  s.el.style.transform = `translate(${W / 2 - x * z}px, ${H / 2 - y * z}px) scale(${z})`;
}

function leaf(a, b, p) {
  const [av, ar] = a.pages, [bv, br] = b.pages, persp = 'perspective(5200px)';
  for (const x of [av, ar, bv, br]) { x.style.transform = ''; x.style.filter = ''; x.style.visibility = ''; }
  if (p <= 0 || p >= 1) return;
  const q = ease(p);
  if (q < 0.5) { a.el.style.zIndex = 3; b.el.style.zIndex = 2; bv.style.visibility = 'hidden'; ar.style.transformOrigin = '0 50%'; ar.style.transform = `${persp} rotateY(${-180 * q}deg)`; ar.style.filter = `brightness(${1 - 0.32 * q})`; br.style.filter = `brightness(${0.82 + 0.36 * q})`; }
  else { a.el.style.zIndex = 2; b.el.style.zIndex = 3; ar.style.visibility = 'hidden'; bv.style.transformOrigin = '100% 50%'; bv.style.transform = `${persp} rotateY(${180 * (1 - q)}deg)`; bv.style.filter = `brightness(${0.84 + 0.32 * (q - 0.5)})`; }
}

const tools = { W, H, PG, clamp, ease, ramp, mix, at, inks, survey, stage, pageOf, spreads, words, total: time.total };
const live = (D.live || []).map((make) => make(tools));

function seek(t) {
  spreads.forEach((s, i) => {
    const up = t >= s.on && t < s.off; s.el.style.display = up ? '' : 'none'; s.el.style.zIndex = 1;
    if (up) camera(s, t);
    if (i && up) leaf(spreads[i - 1], s, (t - s.on) / TURN);
  });
  for (const w of words) if (w.el?.classList.contains('w') && w.shown !== clamp((t - w.t + 0.08) / 0.22)) { w.shown = clamp((t - w.t + 0.08) / 0.22); w.el.style.setProperty('--said', w.shown); }
  for (const w of marks) w.el.style.setProperty('--sweep', ramp(t, w.t, w.t + 0.45));
  plates.forEach((p, i) => {
    const o = ramp(t, p.a - p.fade / 2, p.a + p.fade / 2) * (1 - ramp(t, p.b - p.fade / 2, p.b + p.fade / 2));
    p.el.style.display = o > 0 ? '' : 'none'; if (!o) return;
    p.el.style.opacity = o; p.el.style.zIndex = 20 + i; const q = clamp((t - p.a) / (p.b - p.a));
    if (p.img) {
      /* cover the frame, then drift between two framings: [x, y, zoom], x and y from 0 to 1 */
      const n = p.node, r = Math[p.whole ? 'min' : 'max'](W / n.naturalWidth, H / n.naturalHeight); const [f, g] = p.move || [[0.5, 0.5, 1.02], [0.5, 0.5, 1.12]]; const e = 0.5 - 0.5 * Math.cos(Math.PI * q);
      const z = r * Math.exp(mix(Math.log(f[2]), Math.log(g[2]), e)), w = n.naturalWidth * z, h = n.naturalHeight * z;
      n.style.width = `${n.naturalWidth}px`; n.style.height = `${n.naturalHeight}px`;
      n.style.transform = p.whole ? `translate(${(W - w) / 2}px, ${(H - h) / 2}px) scale(${z})` : `translate(${clamp(W / 2 - mix(f[0], g[0], e) * w, W - w, 0)}px, ${clamp(H / 2 - mix(f[1], g[1], e) * h, H - h, 0)}px) scale(${z})`;
      if (p.look) n.style.filter = p.look(q, t);
    }
    if (p.draw) p.node.style.transform = `scale(${1 + 0.07 * q})`;                  // a slow push, so no drawing ever sits still
    if (p.draw || p.over) { const c = p.el.querySelector('canvas').getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.setLineDash([]); c.globalAlpha = 1; c.clearRect(0, 0, W, H); DRAWINGS[p.draw || p.over](c, q, t - p.a, { ...tools, inks: p.dark ? night : inks, p, t, cue: (x, e) => at(x, e) - p.a }); }
  });
  for (const f of live) f(t);
  stage.style.opacity = ch === '4' ? 1 - ramp(t, time.total - 3, time.total - 0.3) : 1;
}
const T = (x, e) => at(x, e);
window.film = { seek, total: time.total, cues: { total: time.total, chapter: Number(ch), mood: D.mood, turns: spreads.filter((s) => s.on > 0).map((s) => s.on), sounds: (D.sounds || []).map(([kind, a, b, gain = 1]) => ({ kind, a: T(a), b: b == null ? T(a) : T(b, 1), gain })), plates: plates.map((p) => [p.a, p.b]) } };
if (lost.length) { window.film = null; throw new Error(`Cues that are not said exactly once in part ${ch}: ${[...new Set(lost)].join(', ')}`); }
