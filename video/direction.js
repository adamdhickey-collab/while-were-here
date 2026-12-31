/* What the camera does besides read. Cues are words from the narration, so a new
 * voice re-times everything. '>phrase' is when the phrase ends; '+1.5' shifts it.
 *
 * plates  a picture (img, by its name in the book) or a drawing fills the frame
 * looks   the camera leaves the text for something else on the page
 * marks   the pen goes under these words; about two to a spread, no more
 * turns   when to turn to a spread that has nothing to read
 * sounds  [kind, from, to, gain], made in score.py
 */
const flicker = (q, t) => `brightness(${1 + 0.1 * Math.sin(t * 9.1) * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 23)})`;

/* The dots of "What the editor kept" gather as the room is described, then the ring, then the point. */
const kept = (k) => {
  const svg = k.pageOf(22).querySelector('svg'); const dots = [...svg.querySelectorAll('circle')].filter((c) => Number(c.getAttribute('r')) < 2); const rest = [...svg.querySelectorAll('.fn-ink > *, .fn-hair > *')];
  const a = k.at('p22-1'), b = k.at('p22-1', 1), c = k.at('p22-2');
  return (t) => { dots.forEach((d, i) => { const at = a + (b - a) * (((i * 61) % dots.length) / dots.length) * 0.9; d.style.opacity = t < k.at('p21-1') ? 1 : 0.25 + 0.75 * k.ramp(t, at, at + 0.4); }); rest.forEach((e) => { e.style.opacity = 0.25 + 0.75 * k.ramp(t, c, c + 1.4); }); };
};
/* The advertisers light up one after another, faster than anyone could object. */
const list = (k) => {
  const li = [...k.pageOf(65).querySelectorAll('li')]; const a = k.at('p66-1 -12.5'), b = k.at('p66-1 -1.5');
  return (t) => { if (t < a - 2 || t > b + 4) return; const n = li.length * k.clamp((t - a) / (b - a)) ** 1.6; li.forEach((e, i) => { const d = n - i; e.style.color = d > 0 && d < 5 ? 'var(--accent-3)' : ''; e.style.opacity = d > 0 ? 1 : 0.42; }); };
};
/* The cursor in the last photograph, which has been waiting to blink. */
const cursor = (k) => {
  const img = k.pageOf(76).querySelector('img'); const patch = document.createElement('div'); const src = img.getAttribute('src');
  img.parentElement.style.position ||= 'relative'; patch.style.cssText = `position:absolute;left:49%;top:44%;width:8%;height:9%;background:url('/${src}');background-size:1250% 1111.1%;background-position:${(41 / 92) * 100}% ${(44 / 91) * 100}%;-webkit-mask:radial-gradient(closest-side,#000 60%,transparent)`; img.after(patch);
  return (t) => { patch.style.opacity = (t % 1.1) < 0.62 ? 0 : 1; };
};

export const DIRECTION = {
  1: {
    mood: 'light', live: [kept],
    plates: [
      { img: 'ordinary-days-01b-tabletop-object', from: 'Not on the vacation', to: 'coffee before work', move: [[0.33, 0.5, 1.15], [0.3, 0.52, 1.45]] },
      { draw: 'maple', from: 'and it was enormous', to: 'Something about me had', hold: 2.2, fade: 0.5 },
      { img: 'attention-01-familiar-room', from: 'The room you are sitting in', to: 'since you sat down', move: [[0.45, 0.5, 1.02], [0.18, 0.42, 1.7]] },
      { img: 'ephemera-01-window-plant', from: 'You would be overwhelmed', to: 'as it did on the first', move: [[0.5, 0.45, 1.05], [0.5, 0.42, 1.5]], dark: true },
      { draw: 'feed', from: 'A notification is a suggestion', to: 'most likely to be taken' },
      { draw: 'bridges', from: 'Every destination eventually becomes', to: 'life begins pointing somewhere else' },
      { img: 'survey-02-corner-maple', from: 'We’ve seen the tree before', to: 'how the tree gets lost', move: [[0.5, 0.5, 1.5], [0.5, 0.5, 1.02]], look: (q) => `saturate(${1 - q}) contrast(${1 - 0.55 * q}) brightness(${1 + 0.05 * q})` },
      { img: 'ordinary-days-01a-dog-afternoon-light', from: 'So does a dog', to: 'never once find it uninteresting', move: [[0.5, 0.6, 1.1], [0.53, 0.66, 1.75]] },
      { img: 'attention-03-light-on-a-wall', from: 'They lower the speed of the world', to: 'can catch up with you', move: [[0.35, 0.36, 1.35], [0.3, 0.3, 1.05]] },
      { img: 'part-1-divider-sidewalk-birds', from: 'Birds arrive and leave', to: 'The world does not', move: [[0.62, 0.3, 1.5], [0.38, 0.3, 1.5]] },
      { img: 'ordinary-days-01l-fabiola-sign', from: 'But every person around us', to: 'Internal conversations', move: [[0.5, 0.2, 1.25], [0.47, 0.72, 1.9]] },
      { draw: 'lake', from: 'It may simply require understanding', to: 'It is your life p28', hold: 1.6 },
      { img: 'ordinary-days-01j-quiet-close', from: 'One more walk', to: 'when nothing happened', move: [[0.35, 0.27, 2.05], [0.35, 0.27, 1.75]] },
      { img: 'field-note-01-lake', from: 'The mooring lines lifted', to: 'and returned', move: [[0.4, 0.45, 1.1], [0.62, 0.42, 1.65]] },
      { img: 'field-note-01-lake', from: 'The bright patch beneath the hulls', to: 'joining itself again', move: [[0.12, 0.55, 1.9], [0.25, 0.62, 1.5]], hold: 2 },
    ],
    looks: [
      { page: 14, on: '.reading__inset', from: 'Which sounds like consolation', z: 2.1, for: 2.6 },
      { page: 16, on: '.reading__inset', from: 'You have experienced a paraphrase', z: 2.0, for: 3.4 },
      { page: 17, on: '.reading__inset', from: '>Another person’s face', z: 2.0, for: 2.2 },
      { page: 18, on: '.margin-note', from: '>supposed to be +0.1', z: 2.3, for: 1.4 },
      { page: 21, from: 'p21-1 -0.6', z: 1.0, for: 3.6 },
      { page: 22, on: '.diagram__stage', from: 'p22-1', to: 'p22-3', z: 1.5, push: 1.08 },
      { page: 23, from: 'Walking, sitting still, boredom', z: 1.0, for: 3 },
      { page: 25, on: '.reading__inset', from: 'We turn them into categories', z: 2.2, for: 4 },
      { page: 28, on: '.reading__inset', from: 'None of which requires', z: 1.9, for: 3 },
      { page: 30, from: '>worth yet +0.4', z: 1.15, for: 4 },
      { page: 31, from: 'p32-1 -2.4', z: 1.05, for: 3.2 },
    ],
    marks: ['chapter headings are not the book', 'closer to an editor', 'a paraphrase', 'who is directing the editor p17-3', 'consumption without digestion', 'but not by force', 'which is slowness', 'the person underneath it', 'whether I showed up for them', 'becoming more interested', 'The world does not', 'some mornings I look up'],
    sounds: [
      ['birds', 'p13-1', 'that follow'], ['cup', 'coffee before work', null], ['street', 'There is a maple', 'and it was enormous -0.2'], ['steps', 'I walked under it', 'most mornings', 0.7], ['pencil', 'and it was enormous', 'the entire time'],
      ['hum', 'The room you are sitting in', 'the refrigerator hum'], ['clock', 'The room you are sitting in', 'since you sat down'], ['buzz', 'A notification is a suggestion', null], ['keys', 'A feed is ten thousand', 'likely to be taken', 0.7],
      ['wind', 'Hunger. Cold.', 'edge of a field'], ['drip', 'watching water move through a gutter', 'carrying home'], ['rain', 'We know what rain is', 'gets lost', 0.6], ['steps', 'Walking works', null], ['birds', 'The light changes', 'no longer does'], ['wings', 'Birds arrive and leave', null],
      ['birds', 'ten minutes on a back step', 'a decade later'], ['cup', 'with a cup of coffee', null], ['street', 'One more walk', 'old house', 0.6], ['door', 'come through the door', null], ['water', 'p32-1 -2.5', '>joining itself again +2.5'], ['mast', 'A loose line tapped', 'the next wave'],
    ],
  },
  2: {
    mood: 'pattern',
    turns: {},
    plates: [
      { img: 'part-2-divider-branching', from: 'It is being held in place', to: 'cannot see it', move: [[0.27, 0.27, 1.9], [0.72, 0.72, 1.7]] },
      { img: 'systems-01-observation-hive', from: 'Each bee stops at cell after cell', to: 'and separate', move: [[0.5, 0.68, 1.35], [0.5, 0.62, 1.05]] },
      { draw: 'comb', from: 'None can see the whole comb', to: 'the last one left' },
      { img: 'systems-02-starling-flock', from: 'can turn through the winter sky', to: 'being folded', move: [[0.55, 0.4, 1.0], [0.62, 0.4, 1.12]] },
      { draw: 'flock', from: 'The birds do not all watch', to: 'a coherent edge', fade: 1.6 },
      { img: 'systems-05-physarum-network', from: 'It extends thin tubes', to: 'that do not', move: [[0.32, 0.5, 1.02], [0.36, 0.5, 1.3]], dark: true },
      { draw: 'comb', from: 'New cells begin in the grooves', to: 'the material requires it' },
      { draw: 'river', from: 'Water follows slope', to: 'Nobody drew the river p41-2', hold: 1.4 },
      { draw: 'corner', from: 'A footpath appears', to: 'routes to water' },
      { img: 'systems-06-geese-path', from: 'Nobody designed the total result', to: 'pieces of it', move: [[0.35, 0.42, 1.25], [0.62, 0.36, 1.45]] },
      { draw: 'ants', from: 'A line of ants crosses', to: 'where movement had stopped' },
      { draw: 'web', from: 'An orb-weaving spider sits', to: 'the animal’s body' },
      { img: 'intelligence-01-pencil-mark', from: 'A pencil line crosses', to: 'measurement being repeated', move: [[0.3, 0.5, 1.6], [0.55, 0.45, 1.1]] },
      { img: 'systems-03-muqarnas-vault', from: 'A long calculation becomes unstable', to: 'must be remembered', move: [[0.5, 0.42, 1.0], [0.5, 0.36, 1.45]] },
      { img: 'intelligence-02-cards-table', from: 'Scrabble tiles can be moved', to: 'the categories have names', move: [[0.35, 0.5, 1.0], [0.55, 0.5, 1.15]], dark: true },
      { img: 'hand-02-overwriting-diagram', from: 'Previous minds are present', to: 'which edge needs a guard', move: [[0.35, 0.45, 1.5], [0.6, 0.5, 1.7]] },
      { img: 'hand-01-marginalia-set', from: 'Writing makes the effect durable', to: 'a reader born later', move: [[0.5, 0.2, 1.05], [0.5, 0.62, 1.05]] },
      { img: 'intelligence-07-child-hand', from: 'A notebook can be lost', to: 'impressive consistency', move: [[0.5, 0.3, 1.12], [0.5, 0.6, 1.3]] },
      { img: 'intelligence-06-closing-hands', from: 'The builder returns to the tape', to: 'from comparing them', move: [[0.5, 0.25, 1.05], [0.5, 0.7, 1.25]], dark: true },
      { img: 'field-note-02-dog-tag', from: 'She was asleep when I checked it', to: 'never been lost', move: [[0.55, 0.62, 1.05], [0.56, 0.72, 1.7]], dark: true },
      { img: 'field-note-02-tag-code', from: 'I scanned it once', to: 'was not missing', move: [[0.5, 0.5, 1.02], [0.45, 0.45, 1.35]], dark: true, hold: 2.4 },
    ],
    looks: [
      { page: 33, from: 'p34-1 -1.6', z: 1.1, for: 1.2 },
      { page: 35, on: '.opener__plate', from: 'p36-1 -1.2', z: 1.35, for: 1.4 },
      { page: 37, from: 'A flock suggests a leader', z: 1.25, dy: 0.22, for: 3 },
      { page: 38, on: '.reading__inset', from: 'The flock is not controlled from above', z: 2.0, for: 4 },
      { page: 39, on: 'figure, .figure', from: 'Researchers placed food', z: 1.7, for: 4 },
      { page: 42, on: '.reading__inset', from: 'That is why it can be useful', z: 2.0, for: 4 },
      { page: 45, from: 'Human attention is narrow', z: 1.0, for: 3 },
      { page: 50, on: '.reading__inset', from: 'The pencil line can be measured', z: 2.0, for: 3 },
      { page: 52, from: '>answers back +0.3', z: 1.1, for: 3.4 },
      { page: 53, from: 'p54-1 -2.4', z: 1.05, for: 3 },
    ],
    marks: ['answering what the last one left', 'held together from beside', 'Each part follows a narrow set of conditions', 'solving only the conditions touching it', 'The limits are what give the pattern its shape', 'The pattern persists by changing', 'the structure changed what the spider could perceive', 'The other preserves the location', 'about four chunks at once', 'a small archive made operational', 'inheritance put back into motion', 'between support and surrender', 'answers back'],
    sounds: [
      ['bees', 'p36-1 -1', 'and separate'], ['bees', 'None can see the whole comb', 'the last one left', 0.6], ['wings', 'can turn through the winter sky', 'a coherent edge'], ['wind', 'can turn through the winter sky', 'held together from beside', 0.7], ['bees', 'New cells begin in the grooves', 'the material requires it', 0.5],
      ['water', 'Water follows slope', 'Nobody drew the river p41-2'], ['steps', 'A footpath appears', 'the same corner', 0.8], ['bike', 'A bicycle passes through it', null], ['ticks', 'A line of ants crosses', 'where movement had stopped', 0.6], ['pluck', 'Vibrations from prey', 'those signals move'],
      ['pencil', 'A pencil line crosses', 'quarter inches'], ['snap', 'The tape measure snaps shut', null], ['saw', 'A saw can now be placed', 'being repeated'], ['cards', 'Scrabble tiles can be moved', 'the categories have names'], ['pencil', 'Writing makes the effect durable', 'born later', 0.6], ['saw', 'p51-1', 'does not fit p51-1', 0.8], ['snap', 'The builder returns to the tape', null],
      ['hum', 'p54-1 -2', 'was not missing', 0.8], ['tag', 'The tag clicks against her bowl', null], ['beep', 'Somewhere a server confirmed', null],
    ],
  },
  3: {
    mood: 'dark', calm: 1.1, live: [list, cursor],
    plates: [
      { img: 'part-3-divider-alcazar-baths', from: 'not after it', to: 'vantage point that ever exists', move: [[0.5, 0.5, 1.02], [0.37, 0.53, 2.1]], dark: true, hold: 0.9 },
      { img: 'before-time-01-father-portrait', from: 'There is one expression', to: 'no same afternoon to return to', whole: true, dark: true, move: [[0.5, 0.5, 0.86], [0.5, 0.5, 0.94]], fade: 1.6 },
      { img: 'before-time-02-answering-machine', from: 'A telephone rang', to: 'on a machine', move: [[0.6, 0.5, 1.02], [0.7, 0.55, 1.35]], dark: true },
      { draw: 'cord', from: 'It also created intervals', to: 'the length of a wire p60-1', dark: true, hold: 1.2 },
      { img: 'before-time-04-waiting-clock', from: 'Nostalgia edits inconvenience', to: 'stranded without help', move: [[0.45, 0.5, 1.02], [0.62, 0.45, 1.3]], dark: true },
      { img: 'before-time-05-artifact-array', from: 'A forgotten name once', to: 'the friend reported it', move: [[0.5, 0.75, 1.02], [0.52, 0.82, 1.35]], dark: true },
      { draw: 'field', from: 'A blank field sits', to: 'the tone is almost right', dark: true, fade: 0.5 },
      { img: 'privilege-07-grill-screen', from: 'The machinery disappears behind', to: 'date in a textbook', move: [[0.5, 0.4, 1.05], [0.5, 0.3, 1.35]], dark: true },
      { img: 'privilege-05-dog-under-desk', from: 'Generative systems appeared', to: 'an answer form', move: [[0.4, 0.82, 1.3], [0.45, 0.6, 1.02]], dark: true },
      { img: 'privilege-02-machine-timeline', from: 'The old way of working', to: 'inside that overlap', move: [[0.2, 0.5, 1.02], [0.78, 0.5, 1.02]] },
      { img: 'privilege-04-two-reviewing', from: 'The costs are being built', to: 'speed of copying', move: [[0.55, 0.5, 1.02], [0.48, 0.5, 1.3]], dark: true },
      { img: 'privilege-08-vhs-shelf', from: 'Objects can be preserved', to: 'waiting beside it', move: [[0.55, 0.42, 1.1], [0.58, 0.4, 1.5]], dark: true },
      { draw: 'fork', from: 'A phone has been giving directions', to: 'old road never reached', dark: true, hold: 1 },
    ],
    looks: [
      { page: 55, from: 'p56-1 -1.8', z: 1.1, for: 1.4 },
      { page: 57, on: '.opener__plate', from: 'p58-1 -1.4', z: 1.2, for: 1.6 },
      { page: 57, on: '.opener__plate', from: 'A man sits for a portrait', z: 1.25, for: 5, push: 1.12 },
      { page: 60, on: '.reading__inset, .figure', from: 'Absence was not a setting', z: 1.9, for: 1 },
      { page: 65, from: 'p66-1 -13', to: 'p66-1 -4.5', z: 2.1, dy: -0.22 },
      { page: 71, on: 'figure, .figure', from: 'A designer can produce', z: 1.6, for: 3.6 },
      { page: 73, on: '.reading__inset, .figure', from: 'The final page contains', z: 1.9, for: 4 },
      { page: 76, from: '>no longer needs it +0.4', z: 1.0, for: 12, push: 1.12 },
    ],
    marks: ['cannot be checked on the drive home', 'the length of a wire p60-1', 'Scarcity could be frustrating', 'connection and surveillance in the same device', 'retrieval has become part of thought', 'It gives them comparison', 'arrives as a convenience', 'finish a task before lunch p67-3', 'Fluency and reliability arrive as separate properties', 'the subtle failure', 'what effort becomes invisible', 'The important artifact is the former rule', 'not with a closing date'],
    sounds: [
      ['drone', 'p56-1 -3', '>ever exists +1'], ['shutter', 'The photographer chooses the moment', null], ['modem', 'then a slow connection', 'the telephone line'], ['ring', 'A telephone rang', null], ['tape', 'or left a message', 'on a machine'], ['wind', 'when a body moved beyond', 'the length of a wire p60-1', 0.7],
      ['shutter', 'One photograph used one frame', null], ['car', 'Directions adjust while', 'car moves p62-1', 0.7], ['clock', 'Nostalgia edits inconvenience', 'stranded without help'], ['buzz', 'toward a search field', null, 0.8], ['drone', 'p66-1 -13.5', 'as a convenience', 0.9], ['ticks', 'p66-1 -13', 'p66-1 -4', 0.7],
      ['keys', 'A sentence is typed into it', null], ['keys', 'then begins returning words', 'almost right', 0.8], ['hum', 'A blank field sits', 'office work', 0.7], ['switch', 'Electric light becomes', null], ['tape', 'A rotary telephone in a museum', 'waiting beside it', 0.7], ['car', 'p75-1 -1', 'old road never reached'], ['beep', 'its voice arriving', null, 0.7], ['hum', 'p75-3', '>no longer needs it +12', 0.8],
    ],
  },
  4: {
    mood: 'walk', calm: 1.45,
    turns: { 97: '>answer when we can p95-3 +5', 101: '>Misery Is p99-3 +5' },
    plates: [
      { img: 'part-4-divider-walk', from: 'Nothing here is therefore smaller', to: 'therefore smaller', move: [[0.5, 0.35, 1.05], [0.48, 0.55, 1.45]], hold: 1.6 },
      { img: 'pilgrimage-01-worn-threshold', from: 'The shadow of the person', to: 'the feet begin', move: [[0.5, 0.72, 1.2], [0.5, 0.42, 1.08]] },
      { draw: 'routes', from: 'Pilgrimage begins with a plain fact', to: 'the distance before it p81-3', hold: 5 },
      { img: 'pilgrimage-05-stamped-booklet', from: 'Stamps, repeated prayers', to: 'progress countable', move: [[0.5, 0.78, 1.02], [0.5, 0.8, 1.4]], dark: true },
      { img: 'pilgrimage-07-switchbacks', from: 'On a long route', to: 'the next marker', move: [[0.55, 0.45, 1.0], [0.6, 0.5, 1.22]] },
      { img: 'pilgrimage-01-worn-threshold', from: 'Weight shifts forward', to: 'about something else entirely', move: [[0.5, 0.95, 1.6], [0.5, 0.62, 1.3]] },
      { img: 'pilgrimage-05-cordoba-bridge', from: 'A gate, a square', to: 'action belongs next', move: [[0.5, 0.8, 1.02], [0.5, 0.62, 1.1]], dark: true },
      { img: 'pilgrimage-02-fatima-esplanade', from: 'The destination usually looks smaller', to: 'has been completed', move: [[0.4, 0.5, 1.0], [0.55, 0.45, 1.05]] },
      { draw: 'bracket', from: 'Against the whole of time', to: 'the contents a location', hold: 1 },
      { img: 'here-05-evening-wall', from: 'A person stands at the sink', to: 'across the yard', move: [[0.6, 0.6, 1.02], [0.7, 0.66, 1.3]], look: (q) => `brightness(${1 - 0.12 * q})` },
      { draw: 'maple', from: 'A tree beside the sidewalk', to: 'recorded without numbers' },
      { img: 'here-02-house-section', from: 'Electricity becomes a switch', to: 'movement in another room', move: [[0.3, 0.5, 1.02], [0.7, 0.5, 1.02]] },
      { img: 'ordinary-days-01a-dog-afternoon-light', from: 'p95-1', to: 'inside the warmer part', move: [[0.5, 0.55, 1.02], [0.54, 0.66, 1.6]], lead: 0.6 },
      { draw: 'orbit', from: 'The light has traveled', to: 'around the Sun' },
      { img: 'here-08-dog-resting', from: 'The dog finds the useful part', to: 'closes her eyes', move: [[0.42, 0.42, 1.02], [0.4, 0.38, 1.2]] },
      { img: 'ordinary-days-01a-dog-afternoon-light', from: 'Then the light leaves the floor', to: 'resting in shadow', move: [[0.54, 0.66, 1.6], [0.52, 0.62, 1.35]], look: (q) => `brightness(${1 - 0.62 * q}) saturate(${1 - 0.6 * q})` },
      { img: 'here-10-ano-viejo-burning', from: '>answer when we can p95-3 +12', to: '>answer when we can p95-3 +22', hold: 0.4, move: [[0.5, 0.62, 1.05], [0.52, 0.76, 1.8]], look: flicker, over: 'sparks', dark: true },
      { img: 'handed-01-love-of-my-life', from: 'To the Love of My Life', to: 'Love of My Life', hold: 2, move: [[0.5, 0.42, 1.1], [0.52, 0.4, 1.35]] },
      { img: 'handed-02-misery-is', from: 'p99-3', to: 'Misery Is', hold: 2.2, move: [[0.45, 0.25, 1.05], [0.45, 0.32, 1.2]] },
    ],
    looks: [
      { page: 77, from: 'p78-1 -1.8', z: 1.1, for: 1.4 },
      { page: 81, from: 'Time has not been removed', z: 1.3, dy: 0.2, for: 2.4 },
      { page: 84, on: '.reading__inset, .figure', from: 'Towns learned the rhythm', z: 1.9, for: 3.6 },
      { page: 85, on: '.reading__inset, .figure', from: 'They travel to a battlefield', z: 1.6, for: 4 },
      { page: 87, on: '.figure:not(.ground *)', from: 'The sacred route uses', z: 1.5, for: 4 },
      { page: 89, from: 'Most of a life’s hours', z: 1.0, for: 3 },
      { page: 91, on: '.figure', from: 'The visible thing can be understood', z: 1.5, for: 5 },
      { page: 94, on: '.reading__inset, .figure', from: 'A smaller practice is enough', z: 2.0, for: 4 },
      { page: 95, on: '.closing__line', from: '>answer when we can p95-3 +0.5', z: 1.7, for: 4 },
      { page: 97, from: '>answer when we can p95-3 +7', z: 1.15, for: 3.6, push: 1.1 },
      { page: 98, from: '>answer when we can p95-3 +22', z: 1.0, for: 5 },
      { page: 102, from: '>Misery Is p99-3 +8', z: 1.3, for: 20, push: 1.08 },
    ],
    marks: ['the strip that stayed clear p80-3', 'made into one of its materials', 'Wake, then walk to the next place', 'The question has been placed among other facts', 'other people’s work p84-1', 'the miles were real', 'a fixed edge p86-1', 'the same pavement as errands and deliveries', 'the only section available for experience', 'by hundreds of days that did not announce themselves', 'Explanation is not the end of wonder', 'one familiar thing return to the foreground', 'what it is made of while it lasts', 'occasional openings', 'answer when we can p95-3'],
    sounds: [
      ['wind', 'p78-1 -3', '>therefore smaller +2'], ['leaves', 'p78-1 -2', '>therefore smaller +1'], ['steps', 'Each person arrived', 'and went down'], ['steps', 'It cannot arrive early', 'reaches the skin', 0.7], ['wind', 'Weather reaches the skin', null, 0.8], ['stamp', 'Stamps, repeated prayers', null], ['steps', 'Wake, then walk', 'next place p82-1'], ['wind', 'On a long route', 'the next marker'], ['steps', 'Weight shifts forward', 'something else entirely'],
      ['bell', 'Arrival needs a fixed edge', null, 0.8], ['crickets', 'A gate, a square', 'action belongs next', 0.8], ['street', 'The yellow arrow points', 'lifting stones'], ['rain', 'A person stands at the sink', 'across the yard'], ['pour', 'A glass of water is', 'from the table'], ['hum', 'A nervous system that treated', 'finish breakfast'], ['switch', 'Electricity becomes a switch', null], ['hum', 'A machine’s hum becomes audible', 'in the room', 1.2],
      ['purr', 'p95-1', 'closes her eyes', 0.8], ['pour', 'water runs long enough', 'fill a pot'], ['voice', 'Someone outside calls', null], ['plane', 'A plane passes above', 'between the branches'], ['boil', 'The pot will boil', 'next room'], ['crickets', '>answer when we can p95-3 +5', '>answer when we can p95-3 +12', 0.8], ['fire', '>answer when we can p95-3 +11', '>answer when we can p95-3 +27', 2.2], ['bell', '>answer when we can p95-3 +11.6', null],
    ],
  },
};
