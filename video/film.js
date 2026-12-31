/* The pilot, as a pure function of time: film.seek(seconds) draws that frame.
 * Pages are the book's own, lifted out of build/book.html, so type and layout
 * are the printed ones. Every cut is tied to a word, never to a number of
 * seconds, so a new voice re-times the picture by itself. */
const PG = (300 / 25.4) * 96;                 // one 300 mm page in CSS pixels
const W = 1920, H = 1080;
const $ = (s, r = document) => r.querySelector(s);
const stage = $('#stage');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
const ramp = (t, a, b) => ease((t - a) / (b - a));
const mix = (a, b, p) => a + (b - a) * p;

const [book, time, contours] = await Promise.all([
  fetch('/book.html').then((r) => r.text()).then((h) => new DOMParser().parseFromString(h, 'text/html')),
  fetch('/film/timeline.json').then((r) => r.json()),
  fetch('/film/maple.json').then((r) => r.json()),
]);
const sections = [...book.querySelectorAll('section[data-folio]')];
const find = (spread, side, has = '') => {
  const s = sections.find((x) => x.dataset.spread === spread && x.dataset.side === side && x.textContent.includes(has));
  if (!s) throw new Error(`The book has no ${side} page "${spread}" containing "${has}"`);
  return document.importNode(s, true);
};
const line = Object.fromEntries(time.lines.map((l) => [l.id, l]));
/* When a phrase inside a line begins. */
const said = (id, phrase) => {
  const l = line[id]; const i = l.text.indexOf(phrase);
  if (i < 0) throw new Error(`"${phrase}" is not in line ${id}`);
  return l.words[l.text.slice(0, i).split(/\s+/).filter(Boolean).length];
};
const S = (id) => line[id].start, E = (id) => line[id].end;

/* ---- Sets --------------------------------------------------------------- */
function set(id, w, h, ...pages) {
  const el = document.createElement('div'); el.className = 'set'; el.id = id;
  Object.assign(el.style, { width: `${w}px`, height: `${h}px` });
  pages.forEach((p, i) => { p.style.left = `${i * PG}px`; el.append(p); });
  stage.append(el);
  return { el, w, h, keys: [], pages };
}
const sets = {
  cover: set('cover', PG, PG, find('cover', 'recto')),
  note: set('note', PG * 2, PG, find('dedication', 'verso'), find('opening note', 'recto')),
  part: set('part', PG * 2, PG, find('section divider', 'verso'), find('section divider', 'recto', 'Look')),
  opener: set('opener', PG * 2, PG, find('essay opener', 'verso'), find('essay opener', 'recto', 'Tuesday')),
  reading: set('reading', PG * 2, PG, find('reading · two column', 'verso', 'Milestones'), find('reading · two column', 'recto', 'There is a maple')),
};
for (const [id, src] of [['room', 'photography/attention-01-familiar-room.jpg'], ['walk', 'personal/pilgrimage-01-worn-threshold.jpg']]) {
  sets[id] = set(id, 1920, 1920);
  sets[id].el.innerHTML = `<img class="plate-full" src="images/${src}" alt="">`;
}
sets.maple = set('maple', 1600, 1600);
sets.maple.el.innerHTML = `<img class="plate-full" id="washes" src="images/illustration/survey-02-corner-maple.png" alt="">
  <svg id="contours" viewBox="0 0 1600 1600" width="1600" height="1600" style="position:absolute;inset:0">${contours.map((c) => `<path pathLength="1" d="${c.d}"/>`).join('')}</svg>`;

/* The dog's page carries the moving light, the breath and the measured line. */
const dogPage = sets.opener.pages[0];
const dogImg = $('img', dogPage).getAttribute('src');
dogPage.insertAdjacentHTML('beforeend', `<div class="breath" style="background-image:url('/${dogImg}')"></div><div class="light"></div><div class="dusk"></div>
  <svg class="ruler" viewBox="0 0 1000 1000"><path pathLength="1" d="M356 755 L567 866"/>${[0, .25, .5, .75, 1].map((k) => { const x = 356 + 211 * k, y = 755 + 111 * k; return `<path class="tick" pathLength="1" d="M${x - 5} ${y + 9} L${x + 5} ${y - 9}"/>`; }).join('')}</svg>`);

/* ---- Words -------------------------------------------------------------- */
function wrap(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    const f = document.createDocumentFragment();
    for (const m of n.data.matchAll(/(\S+)(\s*)|(\s+)/g)) {
      if (m[3]) { f.append(m[3]); continue; }
      const w = document.createElement('span'); w.className = 'w'; w.dataset.t = m[1]; w.textContent = m[0].replace(/\s+/g, ' '); f.append(w);
    }
    n.replaceWith(f);
  }
  return [...root.querySelectorAll('.w')];
}
const spoken = [];
const norm = (s) => s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
function speak(root, ids, marks = []) {
  const words = wrap(root); let at = 0;
  for (const id of ids) {
    const want = line[id].text.split(/\s+/);
    const from = words.findIndex((_, i) => i >= at && want.every((x, k) => words[i + k] && norm(words[i + k].dataset.t) === norm(x)));
    if (from < 0) throw new Error(`Line "${id}" no longer matches the printed page. Update video/script.json.`);
    want.forEach((_, k) => spoken.push({ el: words[from + k], t: line[id].words[k] }));
    at = from + want.length;
  }
  words.forEach((w) => { if (!spoken.some((s) => s.el === w)) w.classList.remove('w'); });
  for (const [id, phrase] of marks) {
    const t = said(id, phrase); const n = phrase.split(/\s+/).length;
    const first = spoken.findIndex((s) => s.t === t && s.el.isConnected);
    for (let k = 0; k < n; k += 1) { spoken[first + k].el.classList.add('mark'); spoken[first + k].mark = true; }
  }
}
speak($('.prose', sets.note.pages[1]), ['note1', 'note2', 'note3', 'note4', 'note5'], [['note2', 'noticing things,']]);
speak($('.divider__statement', sets.part.pages[1]), ['statement']);
speak($('.prose', sets.reading.pages[1]), ['maple1', 'maple2', 'maple3', 'maple4', 'maple5'], [['maple1', 'eleven years.']]);

await document.fonts.ready;
await Promise.all([...document.images].map((i) => i.decode().catch(() => { throw new Error(`Missing image ${i.src}`); })));

/* ---- Camera: center of frame in set pixels, plus zoom -------------------- */
const box = (el) => { const r = el.getBoundingClientRect(); const s = el.closest('.set').getBoundingClientRect(); return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, w: r.width, h: r.height }; };
const on = (el, z, dx = 0, dy = 0) => { const b = box(el); return [b.x + dx, b.y + dy, z]; };
const spread = [PG, PG / 2, 0.957];
const key = (s, t, c) => sets[s].keys.push({ t, c });
const P = (i) => sets.note.pages[1].querySelectorAll('.prose p')[i];
const M = (i) => sets.reading.pages[1].querySelectorAll('.prose p')[i];
const dog = (x, y, z) => [PG * x, PG * y, z];

const cutNote = E('subtitle') + 0.9, turn1 = S('part') - 3.9, turn2 = S('essay') - 2.9, turn3 = S('maple1') - 3.1, TURN = 1.7;
const enormous = said('maple3', 'and it was enormous');

key('cover', 0, [PG * .62, PG * .655, 4.7]);
key('cover', S('title') - .2, [PG * .5, PG * .30, 1.72]);
key('cover', E('title') + .4, [PG * .5, PG * .31, 1.78]);
key('cover', S('subtitle') + 1.0, on($('.cover__sub', sets.cover.el), 2.7, 60, -40));
key('cover', cutNote + 1.5, on($('.cover__sub', sets.cover.el), 2.9, 60, -40));

key('note', cutNote, on($('.dedication__line', sets.note.el), 2.0));
key('note', S('note1') - 2.4, on($('.dedication__line', sets.note.el), 2.12));
key('note', S('note1') - .1, on(P(0), 2.7, 0, 60));
key('note', S('note2') - .3, on(P(0), 2.75, 0, 70));
key('note', S('note2') + 1.6, on(P(1), 2.75));
key('note', E('note2'), on(P(1), 2.85));
key('note', S('note3') + .9, on(P(2), 2.75));
key('note', S('note4') + 1.2, on(P(2), 2.85));
key('note', S('note5') - .4, on(P(3), 2.7, 0, -20));
key('note', E('note5') + .1, on(P(3), 2.6, 0, -20));
key('note', turn1 + .2, spread);

key('part', turn1 + TURN - .3, spread);
key('part', S('part') - .3, [PG * .34, PG * .25, 2.9]);
key('part', E('part') + .3, [PG * .62, PG * .25, 2.7]);
key('part', S('statement') + .3, on($('.divider__title', sets.part.el), 1.75, -190, 70));
key('part', E('statement') + .2, on($('.divider__title', sets.part.el), 1.8, -190, 80));
key('part', turn2 + .1, spread);

key('opener', turn2 + TURN - .3, spread);
key('opener', S('essay') + .2, on($('.essay-title', sets.opener.el), 1.8, 40, 30));
key('opener', E('essay') + .5, on($('.essay-title', sets.opener.el), 1.84, 40, 30));
key('opener', S('dog1') + 1.0, dog(.53, .64, 2.9));
key('opener', E('dog1'), dog(.52, .64, 2.75));
key('opener', said('dog2', 'and the dog crossed'), dog(.5, .55, 1.75));
key('opener', E('dog2'), dog(.5, .57, 1.72));
key('opener', said('dog3', 'About a meter'), dog(.45, .78, 2.5));
key('opener', S('dog4') + .3, dog(.46, .77, 2.42));
key('opener', said('dog4', 'are not the packaging'), spread);
key('opener', E('dog4') + .1, [PG * .98, PG / 2, .97]);
key('opener', S('dog5') + .9, dog(.45, .665, 3.9));
key('opener', E('dog5') + .9, dog(.45, .665, 4.05));
key('opener', turn3 + .2, spread);

key('reading', turn3 + TURN - .3, spread);
key('reading', S('maple1') + .2, on(M(1), 2.75, 90, -20));
key('reading', E('maple1') + .2, on(M(1), 2.9, 60, -10));
key('reading', S('maple2') + 1.1, on(M(2), 2.7, 0, 0));
key('reading', said('maple3', 'I stopped'), on(M(2), 2.95, 0, 20));
key('reading', enormous + 3, on(M(2), 3.3, 0, 30));

key('maple', enormous - .4, [800, 832, 7]);
key('maple', S('maple4') - .8, [800, 800, 1.24]);
key('maple', time.total, [800, 790, 1.2]);
key('room', said('note4', 'in a familiar') - .4, [1060, 1080, 1.04]);
key('room', said('note4', 'that I have') + 2, [1130, 1140, 1.2]);
key('walk', said('note4', 'or on a walk') - .4, [960, 1320, 1.02]);
key('walk', S('note5'), [960, 900, 1.42]);

function camera(s, t) {
  const k = s.keys; let i = k.findIndex((x) => x.t > t);
  let c;
  if (i === 0) c = k[0].c; else if (i < 0) c = k.at(-1).c;
  else { const a = k[i - 1], b = k[i]; const p = ease((t - a.t) / (b.t - a.t)); const z = Math.exp(mix(Math.log(a.c[2]), Math.log(b.c[2]), p)); c = [mix(a.c[0], b.c[0], p), mix(a.c[1], b.c[1], p), z]; }
  const [cx, cy, z] = c;                              // never show past the paper
  const x = clamp(cx, W / 2 / z, s.w - W / 2 / z), y = clamp(cy, H / 2 / z, s.h - H / 2 / z);
  s.el.style.transform = `translate(${W / 2 - x * z}px, ${H / 2 - y * z}px) scale(${z})`;
}

/* A leaf turning on the spine. The next spread lies under it. */
function leaf(a, b, p) {
  const [av, ar] = a.pages, [bv, br] = b.pages;
  const persp = 'perspective(5200px)';
  for (const x of [av, ar, bv, br]) { x.style.transform = ''; x.style.filter = ''; x.style.visibility = ''; x.style.zIndex = ''; }
  if (p <= 0 || p >= 1) return;
  const q = ease(p);
  b.el.style.zIndex = 1; a.el.style.zIndex = 2;
  if (q < .5) {
    bv.style.visibility = 'hidden';
    ar.style.transformOrigin = '0 50%'; ar.style.transform = `${persp} rotateY(${-180 * q}deg)`; ar.style.filter = `brightness(${1 - .16 * q * 2})`;
    br.style.filter = `brightness(${.82 + .18 * q * 2})`;
  } else {
    ar.style.visibility = 'hidden'; b.el.style.zIndex = 3;
    bv.style.transformOrigin = '100% 50%'; bv.style.transform = `${persp} rotateY(${180 * (1 - q)}deg)`; bv.style.filter = `brightness(${.84 + .16 * (q - .5) * 2})`;
  }
}
const lines = [...document.querySelectorAll('#contours path')];
const light = $('.light'), dusk = $('.dusk'), breath = $('.breath'), ruler = [...document.querySelectorAll('.ruler path')];
const washes = $('#washes');

function seek(t) {
  const op = Object.fromEntries(Object.keys(sets).map((k) => [k, 0]));
  op.cover = t < cutNote + 1.4 ? 1 : 0;
  op.note = t < turn1 + TURN ? ramp(t, cutNote, cutNote + 1.4) : 0;
  op.part = t >= turn1 && t < turn2 + TURN ? 1 : 0;
  op.opener = t >= turn2 && t < turn3 + TURN ? 1 : 0;
  op.reading = t >= turn3 && t < enormous + 3 ? 1 : 0;
  op.maple = t >= enormous - .4 ? 1 : 0;
  const room = said('note4', 'in a familiar') - .25, walk = said('note4', 'or on a walk') - .15, lost = said('note4', 'that I have');
  op.room = t < walk + .8 ? ramp(t, room, room + .7) : 0;
  op.walk = t < S('note5') + .1 ? ramp(t, walk, walk + .7) : 0;
  Object.values(sets).forEach((s, i) => { s.el.style.zIndex = i + 1; });
  sets.room.el.style.zIndex = 20; sets.walk.el.style.zIndex = 21; sets.maple.el.style.zIndex = 30;
  for (const [k, s] of Object.entries(sets)) {
    s.el.style.display = op[k] > 0 ? '' : 'none'; s.el.style.opacity = op[k];
    if (op[k] > 0) camera(s, t);
  }
  /* Looking without seeing: the photograph fades back to bare paper. */
  const gone = ramp(t, lost, E('note4') + .5);
  sets.walk.el.style.opacity = op.walk * (1 - gone);
  sets.walk.el.style.filter = `saturate(${1 - gone})`;
  if (op.walk) sets.note.el.style.opacity = gone > 0 ? ramp(t, E('note4') + .3, S('note5') - .1) : 1;

  leaf(sets.note, sets.part, (t - turn1) / TURN);
  if (t >= turn2) leaf(sets.part, sets.opener, (t - turn2) / TURN);
  if (t >= turn3) leaf(sets.opener, sets.reading, (t - turn3) / TURN);

  for (const s of spoken) {
    s.el.style.setProperty('--said', clamp((t - s.t + .08) / .22));
    if (s.mark) s.el.style.setProperty('--sweep', ramp(t, s.t, s.t + .5));
  }
  if (op.opener) {
    /* The patch of sun crosses the floor while the line about it is read. */
    const sun = ramp(t, S('dog2'), E('dog2') + .6), day = ramp(t, S('dog4'), E('dog4'));
    const x = mix(18, 62, sun), y = mix(80, 60, sun);
    light.style.background = `radial-gradient(ellipse 34% 26% at ${x}% ${y}%, rgba(255,226,160,.95), rgba(255,210,130,.35) 55%, rgba(20,16,10,.55) 100%)`;
    light.style.opacity = ramp(t, S('dog2') - 1, S('dog2') + 1) * (1 - ramp(t, E('dog2') + .8, S('dog3') + 1.5));
    dusk.style.opacity = .42 * day * (1 - ramp(t, E('dog5') + .8, turn3 + .2));
    breath.style.transform = `scale(1, ${1 + .011 * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 3.6))})`;
    const r = said('dog3', 'About a meter');
    ruler.forEach((p, i) => { const a = ramp(t, r - .5 + (i ? .15 + i * .2 : 0), r + (i ? .1 + i * .2 : 1.3)); p.style.strokeDasharray = 1; p.style.strokeDashoffset = 1 - a; p.style.opacity = a > .02 ? 1 - ramp(t, S('dog4') + .5, S('dog4') + 2) : 0; });
  }
  if (op.maple) {
    const from = enormous - .3, to = S('maple4') - .3, n = lines.length;
    const z = Number(sets.maple.el.style.transform.match(/scale\(([\d.]+)\)/)[1]);
    lines.forEach((p, i) => {
      const a = from + (to - from - 1.8) * (i / n) ** .8; const d = ramp(t, a, a + 1.8);
      p.style.strokeDashoffset = 1 - d; p.style.opacity = d > 0 ? .85 : 0; p.style.strokeWidth = 1.7 / z;
    });
    /* The page gives way to the drawing's own paper. */
    sets.maple.el.style.background = `rgb(239 233 220 / ${ramp(t, enormous + .2, enormous + 2)})`;
    const c = ramp(t, S('maple5') - .2, E('maple5') + 2.6);
    washes.style.opacity = c > 0 ? 1 : 0;
    washes.style.webkitMask = `radial-gradient(circle at 50% 52%, #000 ${c * 75}%, transparent ${c * 75 + 30 * c + .1}%)`;
  }
  const out = ramp(t, time.total - 2, time.total - .3), into = ramp(t, 0, 1.6);
  stage.style.opacity = Math.min(1 - out, into);
}
window.film = { seek, total: time.total, cues: { cutNote, turn1, turn2, turn3, TURN, room: said('note4', 'in a familiar'), walk: said('note4', 'or on a walk'), lost: said('note4', 'that I have'), enormous, measure: said('dog3', 'About a meter'), dog: S('dog1'), dogEnd: E('dog5'), maple4: S('maple4'), maple5: S('maple5'), part: S('part'), total: time.total } };
