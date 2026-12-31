/* What is read aloud, taken from the printed page. Shared by the narration
 * script (narration.mjs) and the picture (book.js), so they cannot disagree.
 * Running heads, page numbers, margin notes, figure captions and credits are
 * seen but not read. */
export const CHAPTERS = {
  1: { name: 'Look Again', from: 13, to: 32 },
  2: { name: 'What Are We?', from: 33, to: 54 },
  3: { name: 'The World Is Changing', from: 55, to: 76 },
  4: { name: 'While We’re Here', from: 77, to: 102 },
};
const READ = [
  ['.divider__title', 'title'], ['.divider__statement', 'text'],
  ['.essay-title', 'title'], ['.deck', 'text'], ['.opener__lede p', 'text'],
  ['.subhead', 'title'], ['.prose:not(.opener__lede) p', 'text'],
  ['.pull-quote', 'text'], ['.diagram__title', 'title'], ['.diagram__legend .caption', 'text'],
  ['.closing__line', 'text'], ['.closing__coda', 'text'],
  ['.handed__note', 'text'], ['.handed__title', 'title'],
];
/* Lines printed twice on the last page are read once. */
const SEEN_NOT_READ = { 95: ['.closing__line', '.closing__coda'] };
const plain = (el) => {
  const parts = [...el.children].length && el.matches('.divider__title') ? [...el.children].map((c) => c.textContent) : [el.textContent];
  return parts.join(' ').replace(/\s+/g, ' ').trim();
};
export function narrated(section, n) {
  const hits = [];
  for (const [sel, kind] of READ) if (!SEEN_NOT_READ[n]?.includes(sel)) for (const el of section.querySelectorAll(sel)) if (!hits.some((h) => h.el === el)) hits.push({ el, kind });
  hits.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
  return hits.map((h, k) => { let text = plain(h.el); if (!/[.?!…]$/.test(text)) text += '.'; return { ...h, id: `p${n}-${k + 1}`, page: n, text }; });
}
