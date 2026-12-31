/* Drawings the film adds, in the book's own ink. Each is a function of time:
 *   (c, q, s, k)  c canvas · q 0..1 through the shot · s seconds in · k tools
 * k.cue('a phrase') is when that phrase is said, in seconds into the shot. */
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const memo = {}; const once = (n, f) => (memo[n] ??= f());
const line = (c, pts, upto = 1) => {                       // draw the first part of a line
  let left = 0; for (let i = 1; i < pts.length; i += 1) left += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  left *= upto; if (left <= 0) return; c.beginPath(); c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length && left > 0; i += 1) { const [a, b] = [pts[i - 1], pts[i]]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); const p = Math.min(1, left / (d || 1)); c.lineTo(a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p); left -= d; }
  c.stroke();
};
const pen = (c, color, w, a = 1) => { c.strokeStyle = color; c.fillStyle = color; c.lineWidth = w; c.globalAlpha = a; c.lineCap = 'round'; c.lineJoin = 'round'; };

function survey(name, wash) {
  return (c, q, s, k) => {
    const paths = once(`${name}-p`, () => k.survey[name].map((x) => new Path2D(x.d)));
    const z = k.mix(2.6, 0.92, k.ease(q * 1.25)); c.translate(k.W / 2, k.H / 2); c.scale(z, z); c.translate(-800, -810);
    pen(c, k.inks.ink, 1.7 / z, 0.8);
    paths.forEach((p, i) => { const a = k.ramp(q, (i / paths.length) * 0.6, (i / paths.length) * 0.6 + 0.22); if (!a) return; c.setLineDash([a * 9000, 9000]); c.stroke(p); });
    c.setLineDash([]);
    const w = k.ramp(q, 0.62, 0.95); if (w) for (const [x, y, r, ink] of wash) { const g = c.createRadialGradient(x, y, 0, x, y, r * w); g.addColorStop(0, k.inks[ink]); g.addColorStop(1, 'transparent'); c.globalAlpha = 0.26 * w; c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
  };
}

export const DRAWINGS = {
  maple: survey('maple', [[860, 420, 520, 'lavender'], [430, 1060, 520, 'rust'], [420, 560, 420, 'moss']]),
  lake: survey('lake', [[560, 620, 620, 'lake'], [1080, 1060, 440, 'rust'], [1150, 380, 380, 'amber']]),

  /* Bridge after bridge, and one small walker who never gets to the last. */
  bridges(c, q, s, k) {
    const step = 760, x0 = -s * 62; pen(c, k.inks.ink, 2.2, 0.85); const y = 640;
    for (let i = Math.floor(-x0 / step) - 1; i < (k.W - x0) / step + 1; i += 1) {
      const x = x0 + i * step, a = k.ramp(s, (x - 200) / 900, (x - 200) / 900 + 1.6); if (!a) continue;
      const arch = Array.from({ length: 50 }, (_, j) => { const u = j / 49; return [x + 60 + u * (step - 120), y + 170 - Math.sin(Math.PI * u) * 150]; });
      line(c, arch, a); line(c, [[x, y], [x + step, y]], a);
      for (let j = 0; j <= 12; j += 1) { const u = j / 12; const top = y + 170 - Math.sin(Math.PI * u) * 150; line(c, [[x + 60 + u * (step - 120), y], [x + 60 + u * (step - 120), top]], k.clamp(a * 2 - u)); }
    }
    const f = Math.sin(s * 6.4); c.globalAlpha = 1; c.fillStyle = k.inks.rust; c.strokeStyle = k.inks.rust; c.lineWidth = 5; const px = k.W * 0.44;
    c.beginPath(); c.arc(px, y - 66, 8, 0, 7); c.fill(); line(c, [[px, y - 56], [px, y - 28]]); line(c, [[px - 11 * f, y - 2], [px, y - 28], [px + 11 * f, y - 2]]);
  },
  /* Ten thousand small asks, arriving faster than they can be read. */
  feed(c, q, s, k) {
    const r = once('feed', () => { const g = rng(4); return Array.from({ length: 1500 }, () => [g(), g(), g(), g()]); }); const n = r.length * k.ease(q * 1.15 + 0.03);
    for (let i = 0; i < n; i += 1) { const [a, b, d, e] = r[i]; const x = 90 + Math.floor(a * 9) * 200, y = ((b * 1500 - s * (60 + 260 * q)) % 1500 + 1500) % 1500 - 200; c.globalAlpha = 0.16 + 0.5 * d; c.fillStyle = e > 0.965 ? k.inks.rust : k.inks.ink; c.fillRect(x, y, 50 + d * 110, 5); }
  },

  /* No bird has the plan. Each one does what its neighbors just did, a moment later. */
  flock(c, q, s, k) {
    const b = once('flock', () => { const g = rng(9); return Array.from({ length: 2600 }, () => { const a = g() * 6.283, r = Math.sqrt(g()); return [Math.cos(a) * r, Math.sin(a) * r, g(), g()]; }); });
    const at = (i, t) => { const [u, v, n, m] = b[i]; const T = t - 0.75 * (u + 1) - 0.25 * n; const fold = Math.sin(T * 0.52), turn = 0.55 * Math.sin(T * 0.37 + 1);
      const X = u * (560 + 150 * Math.sin(T * 0.31)), Y = v * (150 + 95 * Math.sin(T * 0.44 + 2)) * (1 + 0.8 * u * fold) + 170 * fold * (u * u - 0.35);
      return [k.W / 2 + 270 * Math.sin(T * 0.23) + X * Math.cos(turn) - Y * Math.sin(turn) + 16 * Math.sin(T * 2 + m * 40), 500 + 90 * Math.sin(T * 0.29 + 1) + X * Math.sin(turn) + Y * Math.cos(turn) + 14 * Math.cos(T * 1.7 + n * 40)]; };
    pen(c, k.inks.ink, 2.6, 0.78); c.beginPath(); for (let i = 0; i < b.length; i += 1) { const p = at(i, s + 20), o = at(i, s + 19.9); const d = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1; const l = 6 + 5 * b[i][2]; c.moveTo(p[0], p[1]); c.lineTo(p[0] - ((p[0] - o[0]) / d) * l, p[1] - ((p[1] - o[1]) / d) * l); } c.stroke();
  },
  /* Each new cell starts in the groove between two that are already there. */
  comb(c, q, s, k) {
    const R = 46, cells = once('comb', () => { const g = rng(3), out = []; for (let j = -14; j <= 14; j += 1) for (let i = -24; i <= 24; i += 1) { const x = (i + (j & 1) / 2) * R * 1.732, y = j * R * 1.5; const d = Math.hypot(x, y * 1.25); out.push({ x, y, d: d + g() * 120, w: d ** 2 / 9e4, s: g(), t: g(), odd: i === 5 && j === -2 }); } return out.sort((a, b) => a.d - b.d); });
    c.translate(k.W / 2, k.H / 2); const z = k.mix(2.5, 1.02, k.ease(q)); c.scale(z, z);
    cells.forEach((h, i) => { const a = k.ramp(q, (i / cells.length) * 0.72, (i / cells.length) * 0.72 + 0.1); if (!a) return; const near = Math.exp(-((h.x - 412) ** 2 + (h.y + 138) ** 2) / 9000);
      const cx = h.x + Math.sin(h.y / 170) * h.w * 5 + near * 12, cy = h.y + Math.cos(h.x / 230) * h.w * 4 - near * 9, r = R * 0.93 * (h.odd ? 0.72 : 1);
      const pts = Array.from({ length: 7 }, (_, n) => { const t = (n * Math.PI) / 3 + Math.PI / 6 + near * 0.16; return [cx + Math.cos(t) * r * (1 + 0.05 * Math.sin(h.t * 30 + n * 2) * (0.4 + near * 2)), cy + Math.sin(t) * r]; });
      pen(c, h.odd ? k.inks.rust : k.inks.ink, h.odd ? 3 : 1.8, 0.82); line(c, pts, a);
      if (h.s > 0.72 && a === 1) { c.globalAlpha = 0.2; c.fillStyle = k.inks.amber; c.beginPath(); pts.forEach((p) => c.lineTo(...p)); c.fill(); } });
  },
  /* A watershed: every drop only knows the way down. */
  river(c, q, s, k) {
    const net = once('river', () => { const g = rng(21); const p = [[k.W * 0.5, k.H + 30]]; for (let i = 0; i < 2300; i += 1) p.push([g() * k.W, g() ** 0.9 * (k.H + 10)]);
      const seen = [0], up = [-1], cand = p.slice(1).map((v, i) => i + 1).sort((a, b) => Math.hypot(p[a][0] - p[0][0], (p[a][1] - p[0][1]) * 0.8) - Math.hypot(p[b][0] - p[0][0], (p[b][1] - p[0][1]) * 0.8)); const len = [0];
      for (const i of cand) { let best = 0, bd = 1e9; for (const j of seen) { const d = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]) + (p[j][1] < p[i][1] ? (p[i][1] - p[j][1]) * 1.4 : 0) + len[j] * 0.012; if (d < bd) { bd = d; best = j; } } up[i] = best; len[i] = len[best] + Math.hypot(p[i][0] - p[best][0], p[i][1] - p[best][1]); seen.push(i); }
      const flow = p.map(() => 1); for (const i of [...cand].reverse()) flow[up[i]] += flow[i]; const max = Math.max(...len); return { p, up, len, flow, max }; });
    for (let i = 1; i < net.p.length; i += 1) { const on = (1 - net.len[i] / net.max) * 0.76 - 0.18, a = k.ramp(q, on, on + 0.16); if (!a) continue; const f = Math.sqrt(net.flow[i]); pen(c, f > 5 ? k.inks.lake : k.inks.ink, 0.9 + f * 0.42, 0.5 + Math.min(0.45, f / 24)); const [A, B] = [net.p[i], net.p[net.up[i]]]; const m = [(A[0] + B[0]) / 2 + (B[1] - A[1]) * 0.14, (A[1] + B[1]) / 2 - (B[0] - A[0]) * 0.14]; line(c, [A, m, B], a); }
  },
  /* A corner, and everyone who could not be bothered. */
  corner(c, q, s, k) {
    pen(c, k.inks.ink, 3, 0.9); const e = k.ramp(q, 0, 0.12); for (const o of [0, 120]) line(c, [[-20, 330 - o], [1360 + o, 330 - o], [1360 + o, k.H + 20]], e);
    const r = once('corner', () => { const g = rng(6); return Array.from({ length: 190 }, () => [g(), g(), g(), g() + g() + g() - 1.5]); });
    r.forEach(([a, b, d, n], i) => { const w = k.ramp(q, 0.1 + (i / 190) ** 0.7 * 0.8, 0.2 + (i / 190) ** 0.7 * 0.8); if (!w) return; const spread = 90 * Math.exp(-i / 60) + 16; pen(c, k.inks.rust, 1.5, 0.17); const x0 = 300 + n * spread, y1 = 900 + n * spread * 0.6; line(c, Array.from({ length: 24 }, (_, j) => { const u = j / 23; return [k.mix(x0 - 60, 1420, u) + n * 14, k.mix(300, y1 + 60, u) + Math.sin(u * 3.1) * (30 + n * spread) + Math.sin(u * 9 + a * 6) * 5]; }), w); });
  },
  ants(c, q, s, k) {
    const cut = k.cue('A bicycle passes through it'), heal = k.cue('The line reforms'), P = (u, w) => { const x = -60 + u * 2040; const bump = Math.exp(-((x - 960) ** 2) / 60000); return [x, 560 + 70 * Math.sin(u * 7 + 1) + 34 * Math.sin(u * 17) + bump * 74 * w]; };
    const gap = k.ramp(s, cut + 0.5, cut + 1.1) * (1 - k.ramp(s, heal - 1, heal + 3)), shift = k.ramp(s, heal - 2, heal + 2.5);
    const wheel = (s - cut - 0.2) / 1.1; if (wheel > 0 && wheel < 1) { pen(c, k.inks.ink, 5, 0.75); for (const o of [0, 190]) { const y = k.mix(-280, k.H + 280, wheel) + o; c.beginPath(); c.ellipse(960, y, 9, 88, 0, 0, 7); c.stroke(); } }
    const tread = k.ramp(s, cut + 0.3, cut + 1.2) * (1 - k.ramp(s, heal, heal + 6)); if (tread) { pen(c, k.inks.ink, 9, 0.12 * tread); line(c, [[960, -10], [960, k.H + 10]]); }
    for (let i = 0; i < 150; i += 1) { const dir = i % 5 ? 1 : -1; const u = (((i / 150 + dir * s * 0.017) % 1) + 1) % 1; let [x, y] = P(u, shift); const near = Math.abs(x - 960); const lost = gap * Math.exp(-(near ** 4) / 1.1e8); const a = i * 2.4 + s * (1 + (i % 3) * 0.5); x += lost * (Math.sign(x - 960 || 1) * 95 + Math.cos(a) * 46); y += lost * Math.sin(a * 1.3) * 62 + (i % 2 ? 5 : -5);
      const n = P(u + 0.004 * dir, shift); const h = Math.atan2(n[1] - P(u, shift)[1], n[0] - P(u, shift)[0]) + lost * Math.sin(a) * 2; c.save(); c.translate(x, y); c.rotate(h); pen(c, k.inks.ink, 1.3, 0.9);
      for (const [d, r] of [[-8, 4.4], [-1.5, 2.4], [4, 3]]) { c.beginPath(); c.ellipse(d, 0, r, r * 0.78, 0, 0, 7); c.fill(); } const g = Math.sin(s * 19 + i) * 2.4; c.beginPath(); for (const d of [-4, -1, 2]) { c.moveTo(d, 0); c.lineTo(d + g, 7.5); c.moveTo(d, 0); c.lineTo(d - g, -7.5); } c.moveTo(6, 0); c.lineTo(12, 3 + g / 2); c.moveTo(6, 0); c.lineTo(12, -3 - g / 2); c.stroke(); c.restore(); }
  },
  web(c, q, s, k) {
    const cx = 960, cy = 520, N = 26, hit = k.cue('Vibrations from prey'); const spoke = once('web', () => { const g = rng(8); return Array.from({ length: N }, (_, i) => [((i + g() * 0.5) / N) * 6.283, 640 + g() * 420]); });
    const shake = (a, r) => { const d = s - hit; if (d < 0) return 0; const w = Math.max(0, 1 - Math.abs(((d * 620) % 2600) - (760 - r)) / 170); return w * 11 * Math.sin(s * 46 + r / 20) * Math.exp(-((Math.cos(a - 0.6) - 1) ** 2) * 2) * Math.exp(-d / 14); };
    const P = (i, r) => { const a = spoke[(i + N) % N][0] + (i >= N ? 6.283 : 0); const j = shake(a, r); return [cx + Math.cos(a) * r - Math.sin(a) * j, cy + Math.sin(a) * r * 0.92 + Math.cos(a) * j]; };
    pen(c, k.inks.ink, 1.8, 0.8); spoke.forEach(([, R], i) => { const b = k.ramp(q, (i / N) * 0.1, (i / N) * 0.1 + 0.08); line(c, Array.from({ length: 24 }, (_, j) => P(i, (j / 23) * R)), b); });
    pen(c, k.inks.ink, 1.2, 0.62); for (let r = 58, n = 0; r < 650; r += 21, n += 1) { const b = k.ramp(q, 0.08 + n * 0.007, 0.12 + n * 0.007); if (!b) continue; c.beginPath(); const upto = Math.ceil(N * b); for (let i = 0; i <= upto; i += 1) { const p = P(i, r + (i / N) * 21); if (!i) c.moveTo(...p); else { const o = P(i - 1, r + ((i - 1) / N) * 21); c.quadraticCurveTo(cx + ((p[0] + o[0]) / 2 - cx) * 0.955, cy + ((p[1] + o[1]) / 2 - cy) * 0.955, ...p); } } c.stroke(); }
    const legs = k.ramp(q, 0.02, 0.1); pen(c, k.inks.ink, 4, legs); for (let i = 0; i < 8; i += 1) { const m = [0, 2, 4, 10, 13, 15, 17, 23][i]; const f = P(m, 92), a = spoke[m][0]; line(c, [[cx, cy], [cx + Math.cos(a) * 46 - Math.sin(a) * 16, cy + Math.sin(a) * 46 + Math.cos(a) * 16], f]); }
    c.beginPath(); c.ellipse(cx, cy + 14, 17, 25, 0, 0, 7); c.fill(); c.beginPath(); c.arc(cx, cy - 13, 11, 0, 7); c.fill();
  },

  /* It used to be a real length. */
  cord(c, q, s, k) {
    const free = k.cue('It was what happened when') + 2.4, pull = k.ramp(s, 0, free), gone = k.ramp(s, free, free + 1.6); const x1 = 330, x2 = k.mix(620, 1500, pull); const n = 520, amp = k.mix(46, 7, pull) ; pen(c, k.inks.ink, 4, 0.9);
    const end = k.mix(x2, x1 + 150, gone); c.beginPath(); for (let i = 0; i <= n; i += 1) { const u = i / n; const sag = Math.sin(Math.PI * u) * k.mix(150, 8, pull) * (1 - gone) + gone * 260 * Math.sin(u * 1.57); const a = u * 6.283 * 24; const A = k.mix(amp, 40, gone); const x = k.mix(x1, end, u) + Math.cos(a) * A * 0.7, y = 520 + sag + Math.sin(a) * A; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
    c.beginPath(); c.roundRect(170, 455, 160, 130, 14); c.stroke(); for (let i = 0; i < 12; i += 1) { c.beginPath(); c.arc(214 + (i % 3) * 36, 482 + Math.floor(i / 3) * 25, 5, 0, 7); c.fill(); }
    const wx = x2 + 60 + gone * (s - free) * 70, st = Math.sin(s * 5.6); pen(c, k.inks.acid, 6, 1); c.beginPath(); c.arc(wx, 440, 14, 0, 7); c.fill(); line(c, [[wx, 458], [wx, 530]]); line(c, [[wx - 22 * st, 600], [wx, 530], [wx + 22 * st, 600]]); line(c, [[wx, 478], [wx - 34 * (1 - gone), 514]]);
  },
  /* A blank field, and then not. No words, because the point is the speed. */
  field(c, q, s, k) {
    const go = k.cue('then begins returning words'), rows = once('field', () => { const g = rng(14), o = []; let n = 0; for (let r = 0; r < 11; r += 1) { let x = 0; const lim = r === 10 ? 500 : 1040 + g() * 100; while (x < lim) { const w = 22 + g() * 96; o.push([r, x, w, n, r === 6 && x > 300 && x < 640]); x += w + 15; n += 1; } } return { o, n }; });
    pen(c, k.inks['ink-faint'], 2, 0.6); c.beginPath(); c.roundRect(330, 170, 1260, 740, 18); c.stroke();
    const typed = k.clamp((s - 0.8) / Math.max(1, go - 2.2)); c.fillStyle = k.inks.acid; c.globalAlpha = 0.9; const ask = 520 * typed; for (let x = 0, i = 0; x < ask; i += 1) { const w = 26 + ((i * 37) % 60); c.fillRect(390 + x, 226, Math.min(w, ask - x), 13); x += w + 15; }
    const done = k.clamp((s - go) / 9) * rows.n, wrong = k.ramp(s, k.cue('One claim is wrong'), k.cue('One claim is wrong') + 0.5); let last = [390 + ask, 226];
    for (const [r, x, w, n, bad] of rows.o) if (n < done) { c.globalAlpha = 0.72; c.fillStyle = bad && wrong ? k.inks.lavender : k.inks.ink; c.fillRect(390 + x, 300 + r * 50, w, 13); if (bad) { c.globalAlpha = wrong; c.fillRect(390 + x, 322 + r * 50, w + 15, 3); } last = [390 + x + w, 300 + r * 50]; }
    if ((s * 1.9) % 2 < 1.15 || (s > go && done < rows.n)) { c.globalAlpha = 1; c.fillStyle = k.inks.ink; c.fillRect(last[0] + 9, last[1] - 9, 4, 31); }
  },
  /* The paper route and the blue line agree, and then they do not. */
  fork(c, q, s, k) {
    const part = k.cue('At one junction they divide'); const road = (u, b) => { const x = 160 + u * 1620, m = k.clamp((u - 0.52) / 0.48); return [x, 640 - 150 * Math.sin(u * 4.2) + b * 250 * m * m * (3 - 2 * m) - (1 - b) * 170 * m * m]; }; const A = Array.from({ length: 120 }, (_, i) => road(i / 119, 0)), B = Array.from({ length: 120 }, (_, i) => road(i / 119, 1));
    const r = once('fork', () => { const g = rng(31); return Array.from({ length: 34 }, () => [g() * 1920, g() * 1080, g() * 6.28, 200 + g() * 520]); }); pen(c, k.inks.ink, 1.2, 0.16); r.forEach(([x, y, a, l]) => line(c, Array.from({ length: 14 }, (_, i) => [x + Math.cos(a) * l * (i / 13) + Math.sin(i) * 7, y + Math.sin(a) * l * (i / 13) + Math.cos(i * 1.3) * 7]), k.ramp(q, 0, 0.3)));
    pen(c, k.inks.ink, 3, 0.75); c.setLineDash([16, 12]); line(c, A, k.ramp(q, 0, 0.3)); c.setLineDash([]); const u = k.clamp(s < part ? 0.05 + 0.47 * (s / part) : 0.52 + 0.48 * k.ramp(s, part, part + 9)); pen(c, k.inks.lavender, 9, 0.95); line(c, B.filter((_, i) => i / 119 <= u)); const p = road(u, 1); c.beginPath(); c.arc(p[0], p[1], 15 + 2 * Math.sin(s * 4), 0, 7); c.fill();
  },

  /* Many reasons, one road. */
  routes(c, q, s, k) {
    const r = once('routes', () => { const g = rng(17); return Array.from({ length: 34 }, (_, i) => { const y = -120 + (i / 33) * 1320, b = g() * 240 - 120, j = 0.3 + g() * 0.45; return Array.from({ length: 70 }, (_, n) => { const u = n / 69; const e = u < j ? 0 : ((u - j) / (1 - j)); const m = e * e * (3 - 2 * e); return [-40 + u * 1700, k.mix(y + b * Math.sin(u * 3), 560, m) + Math.sin(u * 13 + i) * 13 * (1 - m)]; }); }); });
    r.forEach((p, i) => { const o = ((i * 13) % 34) / 34; pen(c, k.inks.ink, 1.9, 0.62); const w = k.ramp(q, o * 0.4 - 0.13, o * 0.4 + 0.37); line(c, p, w); const h = p[Math.min(69, Math.floor(w * 69))]; if (w > 0 && w < 1) { c.globalAlpha = 1; c.fillStyle = k.inks.rust; c.beginPath(); c.arc(h[0], h[1], 5, 0, 7); c.fill(); } });
    pen(c, k.inks.rust, 4, k.ramp(q, 0.4, 0.6)); c.beginPath(); c.arc(1660, 560, 15, 0, 7); c.stroke();
  },
  /* One life against the whole of time, then from inside it. */
  bracket(c, q, s, k) {
    const inn = k.ramp(s, k.cue('A small interval can contain'), k.cue('A small interval can contain', 1) + 3), pre = k.clamp(s / k.cue('A small interval can contain')), z = Math.exp(k.mix(0.5 * pre, Math.log(46), inn)); const X = (u) => k.W / 2 + (u - 0.6) * 1760 * z + (1 - inn) * 0.1 * 1760, y = 560; const g = once('br', () => { const r = rng(5); return { far: Array.from({ length: 260 }, () => [r(), r()]), near: Array.from({ length: 900 }, () => [r(), r() + r() - 1, r()]) }; });
    pen(c, k.inks.ink, 2, 0.8); line(c, [[Math.max(-10, X(-0.4)), y], [Math.min(k.W + 10, X(1.6)), y]], k.ramp(s, -0.6, 1.2)); g.far.forEach(([u, h]) => { const early = u * 1.4 - 0.2 < 0.6, f = early ? (u * 1.4 + 0.2) / 0.8 : (u * 1.4 - 0.8) / 0.6; const when = early ? k.mix(k.cue('Before it, the lake froze'), k.cue('mouths that are gone', 1), f) : k.mix(k.cue('After it, the same systems'), k.cue('in altered forms', 1), f); const show = k.ramp(s, when - 0.5, when + 0.5); if (!show) return; const x = X(u * 1.4 - 0.2); if (x < -5 || x > k.W + 5) return; pen(c, k.inks.ink, 1.3, 0.5 * show * (1 - 0.7 * inn)); line(c, [[x, y], [x, y - (12 + h * 46) * show]]); });
    const [a, b] = [X(0.595), X(0.605)]; const h = k.mix(46, 300, inn), t = k.mix(6, 34, inn), w = k.ramp(s, 0.6, 2.4); pen(c, k.inks.rust, 4, w); line(c, [[a + t, y - h], [a, y - h], [a, y + h], [a + t, y + h]]); line(c, [[b - t, y - h], [b, y - h], [b, y + h], [b - t, y + h]]);
    if (inn > 0.2) g.near.forEach(([u, v, n], i) => { const o = k.ramp(inn, 0.25 + n * 0.5, 0.45 + n * 0.5); if (!o) return; const x = k.mix(a + 40, b - 40, u); c.globalAlpha = o * (0.35 + n * 0.5); c.fillStyle = i % 23 ? k.inks.ink : k.inks.rust; c.beginPath(); c.arc(x, y + v * h * 0.84 + 3 * Math.sin(s + n * 20), 2 + n * 4, 0, 7); c.fill(); });
  },
  /* The floor is turning, the house is going around the Sun. */
  orbit(c, q, s, k) {
    const cx = 420, cy = 560; const g = c.createRadialGradient(cx, cy, 30, cx, cy, 330); g.addColorStop(0, k.inks.amber); g.addColorStop(1, 'transparent'); c.globalAlpha = 0.55; c.fillStyle = g; c.fillRect(0, 0, 900, k.H); pen(c, k.inks.ink, 1.6, 0.6); for (let i = 1; i < 6; i += 1) { c.beginPath(); c.arc(cx, cy, 170 + i * 210, -1.2, 1.2); c.stroke(); }
    const a = -0.16 + q * 0.3, R = 1010, ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R; const ray = k.clamp(s / Math.max(1, k.cue('for about eight minutes', 1))); pen(c, k.inks.amber, 5, 0.9); line(c, [[cx + 70, cy + (ey - cy) * 0.07], [ex - 122, ey]], ray); c.globalAlpha = 1; c.fillStyle = k.inks.paper; c.beginPath(); c.arc(ex, ey, 118, 0, 7); c.fill(); pen(c, k.inks.ink, 2.4, 0.9); c.stroke();
    for (let i = 0; i < 9; i += 1) { const l = ((i / 9 + s * 0.03) % 1) * 2 - 1; c.globalAlpha = 0.5; c.beginPath(); c.ellipse(ex, ey, Math.abs(Math.sin((l * Math.PI) / 2)) * 118, 118, 0.2, l > 0 ? -1.57 : 1.57, l > 0 ? 1.57 : 4.71); c.stroke(); } const h = ((s * 0.03) % 1) * 2 - 1, hx = ex + Math.sin((h * Math.PI) / 2) * 100; c.globalAlpha = 1; c.fillStyle = k.inks.rust; c.beginPath(); c.moveTo(hx - 13, ey - 30); c.lineTo(hx, ey - 45); c.lineTo(hx + 13, ey - 30); c.lineTo(hx + 13, ey - 12); c.lineTo(hx - 13, ey - 12); c.fill();
  },
  /* Sparks, over the photograph. */
  sparks(c, q, s, k) { const r = once('sparks', () => { const g = rng(2); return Array.from({ length: 90 }, () => [g(), g(), g(), g()]); }); for (const [a, b, d, e] of r) { const life = (s * (0.16 + d * 0.2) + b) % 1; const x = k.W * 0.5 + (a - 0.5) * 220 + Math.sin(s * 1.3 + e * 9) * 60 * life + life * 170 * (e - 0.3), y = 860 - life * (420 + 420 * d); c.globalAlpha = (1 - life) ** 1.5 * 0.95; c.fillStyle = k.inks.amber; c.beginPath(); c.arc(x, y, 1.4 + 2.6 * d * (1 - life), 0, 7); c.fill(); } },
};
