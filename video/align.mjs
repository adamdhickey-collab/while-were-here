/* One long recording in, one wav per line out, plus the time every word starts.
 *
 * For a take made on the ElevenLabs site, or read into a microphone: whisper
 * says roughly when each word falls, and the pauses in the recording say
 * exactly where a line begins and ends. Reports every line where the take skips
 * or changes a word, because the page highlights what the voice says.
 *
 * Needs whisper-cli and WHISPER_MODEL=/path/to/ggml-large-v3-turbo.bin (that model by name).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const near = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i += 1) { const q = [i]; for (let j = 1; j <= b.length; j += 1) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length] <= Math.max(a.length, b.length) / 2 && Math.max(a.length, b.length) > 3; };

export async function align(take, lines, out) {
  const model = process.env.WHISPER_MODEL;
  if (!model || !fs.existsSync(model)) throw new Error('Set WHISPER_MODEL to a whisper.cpp model file.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'take-'));
  const wav = path.join(tmp, 'take.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', take, '-ar', '16000', '-ac', '1', wav]);
  await run('whisper-cli', ['-m', model, '-f', wav, '-ojf', '-of', path.join(tmp, 'take'), '-sow', '-ml', '1', '-nfa', '-mc', '0', '-dtw', 'large.v3.turbo'], { maxBuffer: 1e8 });
  /* the last sounded piece: a comma has a time of its own, somewhere in the pause */
  const ends = (s) => s.tokens.filter((k) => /[\p{L}\p{N}]/u.test(k.text) && !/^\[_/.test(k.text)).at(-1).t_dtw / 100;
  const heard = [];
  for (const s of JSON.parse(fs.readFileSync(path.join(tmp, 'take.json'), 'utf8')).transcription) {
    const w = norm(s.text);
    if (!w) continue;
    /* whisper sometimes hands back a word in two pieces; a new word starts with a space */
    if (heard.length && !/^\s/.test(s.text)) { heard.at(-1).w = norm(heard.at(-1).raw += s.text.trim()); heard.at(-1).end = ends(s); continue; }
    heard.push({ w, raw: s.text.trim(), end: ends(s) });
  }
  const log = spawnSync('ffmpeg', ['-hide_banner', '-i', take, '-af', 'silencedetect=n=-38dB:d=0.12', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const total = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]));
  const from = [...log.matchAll(/silence_start: ([\d.-]+)/g)].map((m) => Number(m[1]));
  const to = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const gaps = from.map((a, i) => ({ a, b: to[i] ?? total }));

  const want = lines.flatMap((l) => l.text.split(/\s+/).map((raw, i) => ({ id: l.id, i, raw, w: norm(raw) })));
  /* Match the two word lists. The recognizer spells numbers its own way ("80",
     "10,000"), so a short stretch that differs is allowed when figures are in it,
     and its words share the time out. These are listed, so they can be listened to. Anything else is a misreading. */
  const A = want.filter((x) => x.w), B = heard, n = A.length, m = B.length; const D = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) D[i][j] = A[i].w === B[j].w ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
  const odd = [], wrong = []; let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i].w === B[j].w) { A[i].end = B[j].end; i += 1; j += 1; continue; }
    const i0 = i, j0 = j; while ((i < n || j < m) && !(i < n && j < m && A[i].w === B[j].w)) { if (j >= m || (i < n && D[i + 1][j] >= D[i][j + 1])) i += 1; else j += 1; }
    const said = B.slice(j0, j), page = A.slice(i0, i); const at = (page[0] || A[i0] || A[i0 - 1]).id; const text = `“${said.map((x) => x.raw).join(' ')}” for “${page.map((x) => x.raw).join(' ')}” (${at})`;
    const same = page.map((x) => x.w).join('') === said.map((x) => x.w).join('');
    /* "root" for "route" is the same sound; so is a Latin name the recognizer cannot spell. */
    const alike = page.length === said.length && page.every((x, k) => near(x.w, said[k].w));
    if (page.length && said.length && (same || alike || (page.length < 5 && said.some((x) => /\d/.test(x.raw))))) { if (!same) odd.push(text); }
    else wrong.push({ line: at, text });
    const t0 = B[j0 - 1]?.end ?? 0, t1 = said.at(-1)?.end ?? B[j0]?.end ?? t0; page.forEach((x, k) => { x.end = t0 + ((t1 - t0) * (k + 1)) / page.length; });
  }
  if (wrong.length > 6) throw new Error(`${path.basename(take)} is not a reading of this text.`);
  if (odd.length) console.log(`  spelled its own way: ${odd.join('; ')}`);

  /* The model marks where a word ends, to about a tenth of a second. So a word
     starts where the last one ended, or where the pause between them ends. */
  const said = want.filter((x) => x.w); const off = [];
  said.forEach((x, k) => {
    const prev = said[k - 1]?.end ?? 0;
    const g = gaps.filter((q) => q.a > prev - 0.2 && q.b < x.end + 0.15 && (q.b - q.a > 0.25 || /[.,?!;:—]$/.test(said[k - 1]?.raw ?? '.')))
      .sort((p, q) => (q.b - q.a) - (p.b - p.a))[0];
    x.gap = g; x.t = g ? g.b : prev;
    if (g && k) off.push(Math.abs(prev - g.a));
  });
  for (let k = want.length - 2; k >= 0; k -= 1) if (want[k].t == null) want[k].t = want[k + 1].t;
  const misread = new Set(wrong.map((x) => x.line));
  /* A line can only be lifted out of the take at a pause. With none, use another take. */
  lines.forEach((l, k) => { const x = want.find((q) => q.id === l.id); if (!k || x.gap) return; const prev = said[said.indexOf(x) - 1].end; const g = gaps.filter((q) => q.b > prev - 0.3 && q.a < prev + 0.6).sort((p, q) => (q.b - q.a) - (p.b - p.a))[0]; if (g) { x.gap = g; x.t = g.b; } else { misread.add(l.id); misread.add(lines[k - 1].id); x.gap = { a: prev, b: prev }; } });
  const timing = {};
  lines.forEach((l, n) => {
    const mine = want.filter((x) => x.id === l.id);
    const next = want.find((x) => x.id === lines[n + 1]?.id);
    const start = Math.max(0, mine[0].t - 0.06);
    const end = next ? Math.max(start + 0.2, Math.min(next.gap.a + 0.25, next.gap.b - 0.06)) : total;
    const file = path.join(out, `${l.id}.wav`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(start), '-to', String(end), '-i', take, '-af', `afade=t=in:d=0.02,afade=t=out:st=${end - start - 0.08}:d=0.08`, '-ar', '48000', '-ac', '1', file]);
    let last = 0;
    timing[l.id] = { dur: end - start, words: mine.map((x) => (last = Math.max(last, x.t - start))) };
  });
  fs.rmSync(tmp, { recursive: true });
  off.sort((a, b) => a - b);
  console.log(`  ${path.basename(take)} · ${heard.length} words · ${wrong.length ? `misread: ${wrong.map((x) => x.text).join('; ')}` : 'all as printed'} · word times agree with the pauses to ${(off[off.length >> 1] * 1000).toFixed(0)} ms (median), ${(off.at(-1) * 1000).toFixed(0)} ms (worst)`);
  return { timing, misread };
}
