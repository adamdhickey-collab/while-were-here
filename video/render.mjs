/* Draw the film. Add --part 2 to draw part 2 of the whole book instead of the pilot.
 *   node video/render.mjs --stills 3,20,45     look at single frames
 *   node video/render.mjs                      the whole picture, silent, plus sound cues
 */
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const part = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : null;
const FPS = 24, JOBS = Number(process.env.JOBS || 8), film = path.resolve('dist/video'), out = part ? path.join(film, `ch${part}`) : film;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = u.startsWith('/video/') ? path.resolve(`.${u}`) : u.startsWith('/film/') ? path.join(film, u.slice(6)) : path.join(path.resolve('build'), u);
  fs.readFile(file, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); return res.end(d); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/video/${part ? `book.html?ch=${part}` : 'film.html'}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
async function open() {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  let broke; p.on('pageerror', (e) => { broke = e; });
  await p.goto(url); 
  for (let i = 0; i < 300 && !broke; i += 1) { if (await p.evaluate(() => !!window.film)) return p; await p.waitForTimeout(100); }
  throw broke || new Error('film never became ready');
}
const shot = async (p, t, quality = 93) => { await p.evaluate((x) => { window.film.seek(x); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, t); return p.screenshot({ type: 'jpeg', quality }); };

try {
  const i = process.argv.indexOf('--stills');
  if (i > 0) {
    fs.mkdirSync(path.join(out, 'stills'), { recursive: true });
    const p = await open();
    const pick = process.argv[i + 1].startsWith('every') ? Array.from({ length: 999 }, (_, n) => String((n + 0.5) * Number(process.argv[i + 1].slice(5)))) : process.argv[i + 1].split(','); const end = await p.evaluate(() => window.film.total);
    for (const t of pick.filter((x) => Number(x) < end)) fs.writeFileSync(path.join(out, 'stills', `${t.padStart(6, '0')}.jpg`), await shot(p, Number(t)));
    fs.writeFileSync(path.join(out, 'cues.json'), JSON.stringify(await p.evaluate(() => window.film.cues)));
  } else {
    /* The frames arrive as JPEG, whose color matrix is not the one players assume
       for HD video; without the conversion below the reds shift. */
    const began = Date.now();
    const pages = await Promise.all(Array.from({ length: JOBS }, open));
    const total = await pages[0].evaluate(() => window.film.total);
    fs.writeFileSync(path.join(out, 'cues.json'), JSON.stringify(await pages[0].evaluate(() => window.film.cues)));
    const frames = Math.ceil(total * FPS), per = Math.ceil(frames / JOBS);
    const parts = await Promise.all(pages.map(async (p, j) => {
      const file = path.join(out, `part${j}.mp4`);
      const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-threads', '2', file], { stdio: ['pipe', 'inherit', 'inherit'] });
      const done = new Promise((r, x) => ff.on('close', (c) => (c ? x(new Error(`ffmpeg ${c}`)) : r())));
      for (let f = j * per; f < Math.min(frames, (j + 1) * per); f += 1) { if (!ff.stdin.write(await shot(p, f / FPS))) await new Promise((r) => ff.stdin.once('drain', r)); }
      ff.stdin.end(); await done; return file;
    }));
    fs.writeFileSync(path.join(out, 'parts.txt'), parts.map((f) => `file '${f}'`).join('\n'));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(out, 'parts.txt'), '-c', 'copy', path.join(out, 'picture.mp4')]);
    parts.forEach((f) => fs.unlinkSync(f));
    console.log(`  picture · ${frames} frames · ${Math.round((Date.now() - began) / 1000)} s`);
  }
} finally { await browser.close(); server.close(); }
