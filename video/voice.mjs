/* Narration, one file per line, plus the time every word starts.
 *
 *   node video/voice.mjs                     temporary voice (macOS `say`), free, offline
 *   node video/voice.mjs --elevenlabs        your ElevenLabs voice
 *   node video/voice.mjs --elevenlabs --voice "Name or id" --model eleven_v3
 *   node video/voice.mjs --elevenlabs --only dog2,maple3     re-record just those
 *   node video/voice.mjs --take file.mp3     one recording of the whole script (see align.mjs)
 *
 * The ElevenLabs key is typed at a hidden prompt (or read from
 * ELEVENLABS_API_KEY) and is never written to disk or printed.
 * Words go to dist/video/voice/, which is gitignored.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { align } from './align.mjs';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1]; };
const eleven = args.includes('--elevenlabs');
const take = opt('take');
const chapter = opt('part');                // --part 2 voices part 2 of the whole-book film
const base = chapter ? `dist/video/ch${chapter}` : 'dist/video';
const scriptFile = chapter ? `${base}/script.json` : 'video/script.json';
const only = opt('only')?.split(',');
const out = path.resolve(`${base}/voice`);
fs.mkdirSync(out, { recursive: true });
const { lines } = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
const jsonFile = path.join(out, 'timing.json');
const old = fs.existsSync(jsonFile) ? JSON.parse(fs.readFileSync(jsonFile, 'utf8')) : { lines: {} };
const source = take ? 'recorded' : eleven ? 'elevenlabs' : 'temporary';
if (only && old.source !== source) throw new Error('--only needs an earlier full run with the same voice, or the film would mix two voices.');
const timing = { source, lines: only ? old.lines : {} };

const duration = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));
/* Every voice ends as the same 48 kHz mono wav, silence trimmed from the front only. */
const toWav = (src, dst) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src, '-ar', '48000', '-ac', '1', dst]);
const wordStarts = (text) => [...text.matchAll(/\S+/g)].map((m) => m.index);

function temporary(line) {
  const aiff = path.join(out, `${line.id}.aiff`); const wav = path.join(out, `${line.id}.wav`);
  execFileSync('say', ['-v', 'Daniel', '-r', '150', '-o', aiff, line.text]);
  toWav(aiff, wav); fs.unlinkSync(aiff);
  const dur = duration(wav);
  /* `say` reports no word times, so estimate: letters, plus a pause for punctuation. */
  const cost = [...line.text].map((c) => (/[.?!]/.test(c) ? 9 : /[,—]/.test(c) ? 5 : 1));
  const total = cost.reduce((a, b) => a + b, 0) - 8;
  const upTo = (i) => cost.slice(0, i).reduce((a, b) => a + b, 0);
  return { dur, words: wordStarts(line.text).map((i) => Math.min(dur, (upTo(i) / total) * dur)) };
}

function askKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  if (!process.stdin.isTTY) throw new Error('Run this in a terminal so it can ask for the key.');
  return new Promise((done) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question('ElevenLabs API key (hidden): ', (k) => { rl.close(); console.log(''); done(k.trim()); });
    rl._writeToOutput = () => {};
  });
}
async function api(key, url, body) {
  const r = await fetch(`https://api.elevenlabs.io${url}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`ElevenLabs answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}
async function pickVoice(key) {
  const { voices } = await api(key, '/v1/voices');
  const want = opt('voice');
  const mine = want
    ? voices.filter((v) => v.voice_id === want || v.name.toLowerCase() === want.toLowerCase())
    : voices.filter((v) => ['professional', 'cloned'].includes(v.category));
  if (mine.length === 1) return mine[0];
  const list = (mine.length ? mine : voices).map((v) => `  ${v.name}  (${v.category})  ${v.voice_id}`).join('\n');
  throw new Error(`Say which voice with --voice "Name or id":\n${list}`);
}

const todo = lines.filter((l) => !only || only.includes(l.id));
if (take) {
  /* One recording, or one per piece of a part, with "a|b" where there are several
     takes of a piece. Each line comes from the first take that reads it as printed. */
  const pieces = take.split(',');
  await Promise.all(pieces.map(async (alts, i) => {
    let left = pieces.length > 1 ? lines.filter((l) => l.piece === i + 1) : lines; const all = left;
    for (const f of alts.split('|')) {
      if (!left.length) break;
      const dir = path.join(out, path.basename(f, '.mp3')); fs.mkdirSync(dir, { recursive: true });
      const r = await align(f, all, dir); const good = left.filter((l) => !r.misread.has(l.id));
      for (const l of good) { timing.lines[l.id] = r.timing[l.id]; fs.copyFileSync(path.join(dir, `${l.id}.wav`), path.join(out, `${l.id}.wav`)); }
      left = left.filter((l) => r.misread.has(l.id)); fs.rmSync(dir, { recursive: true });
    }
    if (left.length) throw new Error(`No take reads ${left.map((l) => l.id).join(', ')} as printed.`);
  }));
} else if (!eleven) {
  for (const l of todo) timing.lines[l.id] = temporary(l);
} else {
  const key = await askKey();
  const voice = await pickVoice(key);
  const model = opt('model') || 'eleven_multilingual_v2';
  console.log(`  voice: ${voice.name} · ${model} · ${todo.reduce((n, l) => n + l.text.length, 0)} characters`);
  for (const l of todo) {
    const r = await api(key, `/v1/text-to-speech/${voice.voice_id}/with-timestamps?output_format=mp3_44100_128`,
      { text: l.text, model_id: model });
    const mp3 = path.join(out, `${l.id}.mp3`); const wav = path.join(out, `${l.id}.wav`);
    fs.writeFileSync(mp3, Buffer.from(r.audio_base64, 'base64')); toWav(mp3, wav); fs.unlinkSync(mp3);
    /* Alignment is per character of the text sent. */
    const at = r.alignment.character_start_times_seconds;
    timing.lines[l.id] = { dur: duration(wav), words: wordStarts(r.alignment.characters.join('')).map((i) => at[i]) };
    console.log(`  ✓ ${l.id}`);
  }
}
fs.writeFileSync(jsonFile, JSON.stringify(timing, null, 1));

/* The one clock everything else reads: picture, sound and captions. */
let t = 0; const plan = [];
for (const l of lines) {
  const v = timing.lines[l.id]; t += l.before;
  plan.push({ id: l.id, page: l.page, kind: l.kind, text: l.text, start: t, end: t + v.dur, words: v.words.map((w) => t + w) });
  t += v.dur;
}
const total = t + JSON.parse(fs.readFileSync(scriptFile, 'utf8')).tail;
fs.writeFileSync(`${base}/timeline.json`, JSON.stringify({ source, total, lines: plan }, null, 1));

/* Captions, two short rows at most, cut at word times. */
const stamp = (s) => new Date(s * 1000).toISOString().slice(11, 23).replace('.', ',');
let n = 0; const srt = [];
for (const l of plan) {
  const words = l.text.split(/\s+/); let from = 0; let len = 0;
  words.forEach((w, i) => {
    len += w.length + 1;
    const last = i === words.length - 1;
    if (last || len > 62 || (len > 28 && /[.,?!—]$/.test(w))) {
      srt.push(`${n += 1}\n${stamp(l.words[from])} --> ${stamp(last ? l.end + 0.3 : l.words[i + 1])}\n${words.slice(from, i + 1).join(' ')}\n`);
      from = i + 1; len = 0;
    }
  });
}
fs.writeFileSync(`${base}/captions.srt`, srt.join('\n'));
console.log(`  ${source} voice · ${plan.length} lines · film runs ${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, '0')}`);
