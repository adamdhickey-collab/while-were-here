/* Write each part's narration from the built book: dist/video/chN/script.json,
 * and the text to paste into ElevenLabs, in pieces, as chN/say-K.txt.
 *   node video/narration.mjs
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { CHAPTERS } from './narrate.js';

const PIECE = 3600;                                       // characters in one recording, at most
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage();
await page.setContent(fs.readFileSync('build/book.html', 'utf8').replace(/<link[^>]*>|<img[^>]*>|<script[\s\S]*?<\/script>/g, ''));
await page.addScriptTag({ type: 'module', content: `${fs.readFileSync('video/narrate.js', 'utf8')}\nwindow.lines = [...document.querySelectorAll('section[data-folio]')].map((s, i) => narrated(s, i + 1).map(({ id, page, kind, text }) => ({ id, page, kind, text })));` });
await page.waitForFunction(() => window.lines);
const all = await page.evaluate(() => window.lines);
await browser.close();

for (const [n, c] of Object.entries(CHAPTERS)) {
  const dir = `dist/video/ch${n}`; fs.mkdirSync(dir, { recursive: true });
  const lines = all.slice(c.from - 1, c.to).flat();
  lines.forEach((l, i) => {
    const prev = lines[i - 1]; const spread = Math.ceil(l.page / 2);
    const turned = !prev ? spread - Math.ceil(c.from / 2) + 1 : spread - Math.ceil(prev.page / 2);
    l.before = turned ? 3.4 + (turned - 1) * 6 : l.kind === 'title' ? 1.4 : prev.kind === 'title' ? 0.9 : prev.page !== l.page ? 0.9 : 0.55;
  });
  /* room for pictures that nothing is said over */
  const HOLD = { 'p32-1': 5, 'p54-1': 5, 'p66-1': 16, 'p99-1': 32 }; for (const l of lines) l.before = HOLD[l.id] ?? l.before;
  const pieces = [[]];
  for (const l of lines) {
    const size = pieces.at(-1).reduce((a, x) => a + x.text.length + 1, 0);
    if (size && (size + l.text.length > PIECE)) pieces.push([]);
    pieces.at(-1).push(l); l.piece = pieces.length;
  }
  fs.writeFileSync(`${dir}/script.json`, JSON.stringify({ name: c.name, tail: { 1: 5, 2: 5, 3: 12, 4: 22 }[n], lines }, null, 1));
  pieces.forEach((p, k) => fs.writeFileSync(`${dir}/say-${k + 1}.txt`, p.map((l) => l.text).join('\n')));
  console.log(`  part ${n} · ${lines.length} lines · ${lines.reduce((a, l) => a + l.text.length + 1, 0)} characters · ${pieces.length} pieces`);
}
