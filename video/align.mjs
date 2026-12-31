/* One long recording in, one wav per line out, plus the time every word starts.
 *
 * For a take made on the ElevenLabs site, or read into a microphone: whisper
 * says roughly when each word falls, and the pauses in the recording say
 * exactly where a line begins and ends. Refuses a take that skips or changes
 * a word, because the page highlights what the voice says.
 *
 * Needs whisper-cli and WHISPER_MODEL=/path/to/ggml-large-v3-turbo.bin (that model by name).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const FEW = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', 20: 'twenty' };
const norm = (w) => { const n = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return FEW[n] || n; };

export function align(take, lines, out) {
  const model = process.env.WHISPER_MODEL;
  if (!model || !fs.existsSync(model)) throw new Error('Set WHISPER_MODEL to a whisper.cpp model file.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'take-'));
  const wav = path.join(tmp, 'take.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', take, '-ar', '16000', '-ac', '1', wav]);
  execFileSync('whisper-cli', ['-m', model, '-f', wav, '-ojf', '-of', path.join(tmp, 'take'), '-sow', '-ml', '1', '-nfa', '-dtw', 'large.v3.turbo'], { stdio: 'ignore' });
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
  let h = 0;
  for (const x of want) {
    if (!x.w) continue;                                  // a dash on its own
    if (heard[h]?.w !== x.w) throw new Error(`The take says “${heard[h]?.raw}” where the page says “${x.raw}” (${x.id}, word ${x.i + 1}).`);
    x.end = heard[h].end; h += 1;
  }
  if (h !== heard.length) throw new Error(`The take has ${heard.length - h} more words than the page.`);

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
  const timing = {};
  lines.forEach((l, n) => {
    const mine = want.filter((x) => x.id === l.id);
    const next = want.find((x) => x.id === lines[n + 1]?.id);
    if (next && !next.gap) throw new Error(`No pause before “${lines[n + 1].text.slice(0, 40)}”, so the take cannot be cut there.`);
    const start = Math.max(0, mine[0].t - 0.06);
    const end = next ? Math.min(next.gap.a + 0.25, next.gap.b - 0.06) : total;
    const file = path.join(out, `${l.id}.wav`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(start), '-to', String(end), '-i', take, '-af', `afade=t=in:d=0.02,afade=t=out:st=${end - start - 0.08}:d=0.08`, '-ar', '48000', '-ac', '1', file]);
    let last = 0;
    timing[l.id] = { dur: end - start, words: mine.map((x) => (last = Math.max(last, x.t - start))) };
  });
  fs.rmSync(tmp, { recursive: true });
  off.sort((a, b) => a - b);
  console.log(`  ${heard.length} words, all as printed · word times agree with the pauses to ${(off[off.length >> 1] * 1000).toFixed(0)} ms (median), ${(off.at(-1) * 1000).toFixed(0)} ms (worst)`);
  return timing;
}
