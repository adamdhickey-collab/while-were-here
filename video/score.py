#!/usr/bin/env python3
"""Score, effects and narration for one part of the whole-book film.

    ./.venv/bin/python video/score.py 2          mix part 2 and join it to its picture
    ./.venv/bin/python video/score.py 2 --mix    only the sound

Run after render.mjs --part 2, which writes the cues. Everything but the voice
is synthesized here, so nothing needs a license. Sounds are asked for by name in
direction.js; each one is a function below."""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

R = 48000
part = sys.argv[1]
D = Path(__file__).resolve().parent.parent / 'dist/video' / f'ch{part}'
cue = json.loads((D / 'cues.json').read_text())
tl = json.loads((D / 'timeline.json').read_text())
if abs(cue['total'] - tl['total']) > .05: sys.exit(f'Part {part}: the cues are older than the voice. Run render.mjs --part {part} first.')
TOTAL = cue['total']; N = int(TOTAL * R)
rng = np.random.default_rng(10 + int(part))
pi2 = 2 * np.pi

def band(x, lo, hi, order=2): return sosfilt(butter(order, [lo, hi], 'band', fs=R, output='sos'), x)
def span(d): return np.arange(max(1, round(d * R))) / R
def hiss(d): return rng.standard_normal(max(1, round(d * R)))
def edges(x, fi, fo):
    t = np.arange(len(x)) / R; return x * np.clip(t / fi, 0, 1) * np.clip((len(x) / R - t) / fo, 0, 1)
def wander(d, every, lo=0, hi=1):
    n = max(3, int(d / every) + 2); return np.interp(span(d), np.linspace(0, d, n), rng.uniform(lo, hi, n))
def add(bus, x, at, pan=0.0):
    i = int(at * R)
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), len(bus) - i)
    if n <= 0: return
    bus[i:i + n, 0] += (x[:n] * np.cos((pan + 1) * np.pi / 4)).astype(np.float32)
    bus[i:i + n, 1] += (x[:n] * np.sin((pan + 1) * np.pi / 4)).astype(np.float32)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
music = np.zeros((N, 2), np.float32); fx = np.zeros((N, 2), np.float32)

# --- effects: long ones take a length, short ones ring once -------------------
def ping(f, d, decay, a=1): t = span(d); return a * np.sin(pi2 * f * t) * np.exp(-t * decay)
def knock(lo, hi, d, decay, a=1): return a * band(hiss(d), lo, hi) * np.exp(-span(d) * decay)

def birds(a, d, g):
    for at in rng.uniform(0, max(.1, d - .6), max(2, int(d / 1.7))):
        f = rng.uniform(2700, 4200); pan = rng.uniform(-.8, .8); v = rng.uniform(.008, .02) * g
        for j in range(rng.integers(2, 5)):
            u = span(rng.uniform(.05, .10)); s = np.sin(np.pi * u / u[-1])
            add(fx, v * np.sin(pi2 * np.cumsum(f * rng.uniform(.92, 1.1) + 700 * s) / R) * s ** 2, a + at + j * rng.uniform(.10, .15), pan)
def steps(a, d, g, gap=.58):
    for i, t in enumerate(np.arange(0, max(gap * 4, d), gap)):
        u = span(.22); x = hiss(.22)
        add(fx, g * (.09 * band(x, 90, 420) * np.exp(-u * 32) + .045 * band(x, 1500, 5000) * np.exp(-u * 45)), a + t + rng.uniform(-.015, .015), .18 * (-1) ** i)
def wind(a, d, g): x = hiss(d + 3); add(fx, edges(band(x, 140, 700) * wander(d + 3, 1.7, .25, 1), 1.6, 1.8) * .030 * g, a - 1)
def street(a, d, g): x = hiss(d + 1); add(fx, edges(band(x, 250, 1400) * wander(d + 1, 2.4, .5, 1), 1, .3) * .012 * g, a)
def rain(a, d, g):
    n = d + 2; x = edges(band(hiss(n), 900, 7000), 1, 1.4) * .014; drops = np.zeros(len(x)); at = rng.integers(0, len(x), int(26 * n)); drops[at] = rng.uniform(.2, 1, len(at))
    add(fx, g * (x + edges(band(drops, 1200, 5200), .8, 1) * .30), a - .6)
def water(a, d, g):
    n = d + 2; add(fx, edges(band(hiss(n), 180, 1500) * wander(n, .55, .2, 1) + .35 * band(hiss(n), 1500, 4200) * wander(n, .22, 0, 1), 1.4, 1.8) * .030 * g, a - .6)
def pour(a, d, g):
    d = min(d, 4.5); t = span(d); x = band(hiss(d), 500, 3800) * wander(d, .08, .5, 1) + .5 * np.sin(pi2 * np.cumsum(np.linspace(420, 900, len(t))) / R) * wander(d, .05, 0, .4); add(fx, edges(x, .15, .3) * .024 * g, a, .2)
def boil(a, d, g):
    n = d + 1; add(fx, edges(band(hiss(n), 90, 600) * wander(n, .09, .1, 1), .8, 1) * .05 * g, a)
def drip(a, d, g):
    water(a, d, .35 * g)
    for at in np.arange(.2, d, .82): u = span(.12); add(fx, .035 * g * np.sin(pi2 * (900 * u + 2600 * u * u)) * np.exp(-u * 38), a + at + rng.uniform(-.12, .12), rng.uniform(-.5, .5))
def fire(a, d, g):
    n = d; x = band(hiss(n), 70, 520) * wander(n, .3, .5, 1) * .05; pops = np.zeros(len(x)); at = rng.integers(0, len(x), int(9 * n)); pops[at] = rng.uniform(.1, 1, len(at)) ** 3
    add(fx, g * edges(x + band(pops, 700, 7000) * 1.6, 1.5, 3), a)
def leaves(a, d, g): n = d + 1; add(fx, edges(band(hiss(n), 2500, 9000) * wander(n, .16, 0, 1) ** 2, 1, 1.2) * .035 * g, a)
def crickets(a, d, g):
    t = span(d); add(fx, edges(np.sin(pi2 * 4300 * t) * (np.sin(pi2 * 26 * t) > 0) * (np.sin(pi2 * .85 * t) > .1), .8, 1) * .006 * g, a, .5); add(fx, edges(np.sin(pi2 * 3900 * t) * (np.sin(pi2 * 23 * t) > 0) * (np.sin(pi2 * .7 * t + 2) > .2), .8, 1) * .005 * g, a, -.5)
def hum(a, d, g):
    t = span(d + 1); add(fx, edges(sum(v * np.sin(pi2 * f * t) for f, v in ((60, .5), (120, 1), (180, .35), (240, .3))) * .012 + band(hiss(d + 1), 60, 500) * .009, .7, .7) * g, a - .3)
def drone(a, d, g): t = span(d + 2); add(fx, edges(sum(np.sin(pi2 * f * t + 2 * np.sin(pi2 * .07 * t)) for f in (55, 55.4, 82.5)) * .022 + band(hiss(d + 2), 40, 160) * .03, 2, 2) * g, a - .5)
def bees(a, d, g):
    t = span(d + 1); x = 0
    for f in (208, 221, 236, 251): ph = np.cumsum(f * (1 + .03 * (wander(d + 1, .25) - .5))) / R; x = x + ((ph % 1) - .5) * wander(d + 1, .4, .2, 1)
    add(fx, edges(band(x, 180, 1600), .8, .9) * .020 * g, a)
def purr(a, d, g): t = span(d + 1); add(fx, edges(band(hiss(d + 1), 120, 700) * (np.sin(pi2 * .24 * t) ** 2) ** 1.5, 1, 1) * .024 * g, a)          # a dog breathing
def clock(a, d, g):
    for i, at in enumerate(np.arange(0, d, 1.0)): add(fx, ping(2100 if i % 2 else 1850, .05, 160, .045 * g), a + at, .4)
def ticks(a, d, g):
    for at in np.sort(rng.uniform(0, max(.2, d), int(d * 9))): add(fx, knock(3000, 9000, .02, 300, rng.uniform(.02, .07) * g), a + at, rng.uniform(-.7, .7))
def keys(a, d, g):
    at = 0; d = max(d, 1.6)
    while at < d: add(fx, knock(900, 5200, .06, 75, rng.uniform(.05, .10) * g) + ping(170, .06, 60, .02 * g), a + at, rng.uniform(-.25, .25)); at += rng.choice([.09, .12, .15, .22, .5], p=[.3, .3, .2, .15, .05])
def pencil(a, d, g): d = max(.8, min(d, 5)); t = span(d); add(fx, edges(band(hiss(d), 2200, 7000) * np.abs(np.sin(pi2 * t * 1.7 + 2 * np.sin(t * 2.3))) ** 1.5, .12, .25) * .022 * g, a, .2)
def saw(a, d, g):
    for i, at in enumerate(np.arange(0, max(1.6, min(d, 4.5)), .42)): u = span(.36); add(fx, band(hiss(.36), 1100 if i % 2 else 800, 5200)[:len(u)] * np.sin(np.pi * u / .36) * (.7 + .3 * np.sin(pi2 * 95 * u)) * .040 * g, a + at, -.2)
def wings(a, d, g):
    for at in np.arange(0, max(1.2, min(d, 6)), .085): add(fx, knock(400, 2600, .07, 45, .045 * g * np.exp(-at * .35)), a + at + rng.uniform(0, .03), np.clip(-.6 + at * .3, -.8, .8))
def cards(a, d, g):
    for at in np.arange(0, max(1, d), .55): add(fx, knock(700, 6000, .09, 50, rng.uniform(.06, .11) * g), a + at + rng.uniform(-.12, .12), rng.uniform(-.5, .5))
def modem(a, d, g):
    d = min(d, 3.2); t = span(d); f = np.where((t * 9).astype(int) % 2, 1270, 2025); add(fx, edges(np.sin(pi2 * np.cumsum(f) / R) * .5 + band(hiss(d), 900, 2800) * (t > d * .5) * .5, .1, .4) * .014 * g, a, .3)
def tape(a, d, g): d = max(1, min(d, 4)); add(fx, knock(300, 3000, .08, 60, .12 * g), a); add(fx, edges(band(hiss(d), 2500, 9000), .1, .2) * .010 * g + ping(118, d, .3, .006 * g), a + .08); add(fx, knock(300, 2500, .08, 60, .10 * g), a + d)
def car(a, d, g): n = max(4, min(d, 12)) + 1; t = span(n); s = np.sin(np.pi * t / n) ** 2; add(fx, band(hiss(n), 60, 480) * s * .055 * g, a - .5, -.2); add(fx, band(hiss(n), 500, 2600) * s ** 3 * .018 * g, a - .5, .3)
def plane(a, d, g): n = max(6, d + 3); t = span(n); add(fx, band(hiss(n), 70, 360) * np.sin(np.pi * t / n) ** 2 * .055 * g, a - 1)
# short ones
def cup(a, d, g): add(fx, ping(2350, .5, 13, .05 * g) + ping(3720, .5, 20, .025 * g) + np.pad(knock(300, 2500, .06, 70, .10 * g), (0, round(.5 * R) - round(.06 * R))), a, .2)
def door(a, d, g): add(fx, knock(300, 2200, .1, 40, .10 * g), a); add(fx, knock(50, 260, .35, 14, .30 * g), a + .5)
def mast(a, d, g):
    for at in (0, .55, 1.7, 2.1): add(fx, ping(1480, .5, 11, .024 * g) + ping(2790, .5, 16, .013 * g), a + at, .45)
def bike(a, d, g):
    n = 2.2; t = span(n); x = np.zeros(len(t)); x[(np.arange(0, n, .055) * R).astype(int)] = 1; s = np.sin(np.pi * t / n) ** 2; add(fx, (band(x, 1800, 6500) * .5 + band(hiss(n), 400, 2500) * .012) * s * g, a - .5)
def buzz(a, d, g):
    for at in (0, .42): t = span(.28); add(fx, edges(np.sign(np.sin(pi2 * 158 * t)) * .010 + ping(79, .28, 0, .05), .02, .04) * g, a + at, .3)
def pluck(a, d, g):
    for i, at in enumerate(np.arange(0, max(1, d), .7)): add(fx, ping([392, 440, 587, 494][i % 4], 1.2, 5, .020 * g) + ping([784, 880, 1174, 988][i % 4], 1.2, 9, .010 * g), a + at, rng.uniform(-.6, .6))
def snap(a, d, g): t = span(.3); add(fx, band(hiss(.3), 1500, 7000) * (t / .3) ** 2 * .04 * g, a); add(fx, knock(500, 5200, .1, 60, .28 * g), a + .3)
def tag(a, d, g):
    for at in (0, .23, .61): add(fx, ping(3350, .4, 16, .030 * g) + ping(5210, .4, 24, .016 * g), a + at, .15)
def beep(a, d, g): add(fx, edges(ping(1180, .11, 0, .022 * g), .01, .02), a); add(fx, edges(ping(1570, .16, 0, .022 * g), .01, .05), a + .15)
def shutter(a, d, g): add(fx, knock(900, 6500, .04, 110, .24 * g), a); add(fx, knock(500, 4000, .06, 80, .17 * g), a + .085)
def ring(a, d, g):
    for at in (0, 2.4): t = span(1.3); add(fx, edges((np.sin(pi2 * 440 * t) + np.sin(pi2 * 480 * t)) * (.6 + .4 * np.sin(pi2 * 20 * t)), .02, .3) * .012 * g, a + at, .35)
def switch(a, d, g): add(fx, knock(900, 5500, .04, 120, .22 * g), a, .3)
def stamp(a, d, g):
    for at in (0, .9, 1.8): add(fx, knock(70, 600, .16, 34, .34 * g), a + at)
def bell(a, d, g): add(fx, sum(ping(f, 5, k, v) for f, k, v in ((294, .8, 1), (588, 1.2, .6), (706, 1.6, .5), (882, 2, .3), (1176, 2.6, .25))) * .022 * g, a, -.35)
def voice(a, d, g):                                                                 # two notes from across the street, no words
    for at, f0, f1 in ((0, 330, 300), (.38, 262, 235)):
        t = span(.34); ph = np.cumsum(np.linspace(f0, f1, len(t))) / R; add(fx, edges(band((ph % 1) - .5, 500, 1500), .05, .12) * .03 * g, a + at, .6)
def turn(at):
    t = span(1.5); x = hiss(1.5)
    s = band(x, 500, 3200) * np.exp(-((t - .55) / .28) ** 2) + .8 * band(x, 1800, 8000) * np.exp(-((t - .85) / .16) ** 2)
    add(fx, .075 * s * wander(1.5, .025, .7, 1), at + .1, .3); add(fx, .08 * np.sin(pi2 * 85 * t) * np.exp(-((t - 1.32) / .04) ** 2), at + .1, -.3)

# Each sound is made on its own and set to a level before it goes in, measured at its
# loudest half second: beds sit well under the voice, single events come forward.
BED = {'birds', 'street', 'wind', 'rain', 'water', 'drip', 'fire', 'leaves', 'crickets', 'hum', 'drone', 'bees', 'purr', 'clock', 'ticks', 'car', 'plane', 'boil'}
half = R // 2
def loudest(x): return max(float(np.sqrt((x[i:i + half].astype(float) ** 2).mean())) for i in range(0, max(1, len(x) - half), half // 2))
all_fx = fx
for s in cue['sounds']:
    if s['kind'] not in globals(): sys.exit(f"No sound called {s['kind']}.")
    d = max(0, s['b'] - s['a']); fx = np.zeros((int((d + 14) * R), 2), np.float32); globals()[s['kind']](2, d, 1)
    x = fx * 10 ** ((-37 if s['kind'] in BED else -33) / 20) * s['gain'] / loudest(fx)
    i = int((s['a'] - 2) * R); x = x[max(0, -i):]; i = max(0, i); n = min(len(x), N - i); all_fx[i:i + n] += x[:n]
fx = all_fx
for t in cue['turns']: turn(t)

# --- score: felt piano over a slow pad, a key for each part --------------------
MOODS = {   # chords as bass + three voices, seconds a chord lasts, seconds a note lasts
    'light':   ([(38, 57, 62, 66), (35, 54, 62, 66), (43, 55, 59, 66), (45, 57, 61, 64)], 8.0, 1.0),
    'pattern': ([(40, 59, 64, 67), (43, 59, 62, 66), (36, 55, 64, 67), (38, 57, 62, 66)], 6.0, .5),
    'dark':    ([(33, 52, 60, 64), (41, 53, 57, 64), (38, 53, 57, 60), (40, 52, 59, 64)], 12.0, 2.0),
    'walk':    ([(43, 59, 62, 67), (40, 55, 59, 67), (36, 55, 60, 64), (38, 54, 57, 62)], 7.2, .9)}
chords, bar, step = MOODS[cue['mood']]
cache = {}
def note(m, dur=6.0):
    if m not in cache:
        t = span(dur); f = hz(m); x = 0
        for k, a in enumerate([1, .42, .16, .07, .03], 1): x = x + a * np.sin(pi2 * f * k * (1 + .0004 * k * k) * t) * np.exp(-t * (.55 + .5 * k + m / 90))
        cache[m] = x * np.minimum(1, t / .012) * np.minimum(1, (dur - t) / .5)
    return cache[m]
def pad(ms, a, b, v, fi=3, fo=4):
    d = b - a; t = span(d); x = 0
    for m in ms:
        for det in (-.12, .11): x = x + np.sin(pi2 * hz(m + det) * t + rng.uniform(0, 6)) * (.7 + .3 * np.sin(pi2 * t * rng.uniform(.05, .12)))
    add(music, edges(x, min(fi, d / 2), min(fo, d / 2)) / len(ms) / 2 * v, a)
def passage(a, b, vel, slow=1):
    t, k = a, 0; s = step * slow
    while t < b:
        c = chords[int((t - a) // bar) % 4]; near = min(1, (b - t) / 5 + .25)
        if k % max(1, round(bar / s / 2)) == 0: add(music, note(c[0]) * vel * .9 * near, t, -.2)
        if rng.random() < .82: add(music, note(c[1 + (k * 2) % 3] + (12 if k % 5 == 3 else 0)) * vel * rng.uniform(.5, .9) * near, t + rng.uniform(0, .05), rng.uniform(-.4, .4))
        t += s; k += 1
    for i in range(int(np.ceil((b - a) / bar))):
        x = a + i * bar; pad([m for m in chords[i % 4][1:]], x, min(b + 3, x + bar + 3), .045)
# Music opens the part, returns at each headline and under each long picture, and
# otherwise leaves the voice alone: a quarter of the time or so there is none.
want = [(0.4, 26, .26)]
want += [(l['start'] - 1.5, l['start'] + 30, .19) for l in tl['lines'] if l['kind'] == 'title']
want += [(a - .5, b + 2, .22) for a, b in cue['plates'] if b - a > 5]
last = tl['lines'][-1]; want += [(last['start'] - 6, TOTAL - 3, .26)]
want.sort(); runs = []
for a, b, v in want:
    if runs and a < runs[-1][1] + 4: runs[-1][1] = max(b, runs[-1][1]); runs[-1][2] = max(v, runs[-1][2])
    else: runs.append([max(0, a), b, v])
for a, b, v in runs: passage(a, min(b, TOTAL - 1), v, 2 if v < .2 else 1)
end = chords[0]
for m, d in ((end[0], 0), (end[1], .3), (end[2], .7), (end[3], 1.2), (end[1] + 12, 1.9)): add(music, note(m) * .3, max(0, TOTAL - 6.5) + d, (m - 58) / 40)

# --- one room around all of it -------------------------------------------------
t = span(2.6); ir = np.stack([band(hiss(2.6), 180, 5200) * np.exp(-t * 2.6) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0))
wet = lambda x, g: x + g * np.stack([fftconvolve(x[:, c], ir[:, c].astype(np.float32))[:N] for c in (0, 1)], 1)
music, fx = wet(music, .5), wet(fx, .12)

vo = np.zeros(N, np.float32)
for l in tl['lines']:
    r, x = wavfile.read(D / 'voice' / f"{l['id']}.wav"); assert r == R
    i = int(l['start'] * R); x = x.astype(np.float32)[:N - i] / 32768; vo[i:i + len(x)] += x
loud = np.abs(vo) > .02
vo *= 10 ** (-19 / 20) / np.sqrt((vo[loud] ** 2).mean())
env = np.convolve(np.abs(vo)[::480], np.ones(60) / 60, 'same'); env = np.interp(np.arange(N), np.arange(len(env)) * 480, env)
duck = (1 - .5 * np.clip(env / .05, 0, 1)).astype(np.float32)[:, None]
music *= .62 * duck; fx *= 1.3 * (1 - .35 * (1 - duck) * 2)
mix = (vo[:, None] + music + fx) * np.minimum(1, (TOTAL - np.arange(N, dtype=np.float32) / R) / 2)[:, None]
db = lambda x: round(float(20 * np.log10(np.sqrt((x.astype(float) ** 2).mean()) + 1e-9)), 1)
bare = sum(b - a for a, b, _ in runs) / TOTAL
print(f"  part {part} · rms dB: voice {db(vo[loud])} · music under it {db(music[loud])} · effects under it {db(fx[loud])} · music {bare:.0%} of the time · {len(cue['sounds'])} sounds")

if '--levels' in sys.argv:   # how loud each effect is at its loudest half second
    for s in cue['sounds']:
        x = fx[max(0, int((s['a'] - .5) * R)):int((max(s['b'], s['a'] + 1) + 1) * R)].astype(float); k = R // 2
        print(f"    {s['kind']:9} {s['a']:6.1f} s  {max(db(x[i:i + k]) for i in range(0, max(1, len(x) - k), k // 2)):6.1f} dB")

wavfile.write(D / 'mix-raw.wav', R, mix.astype(np.float32))
# One gain for the whole part, not a leveler: a leveler would lift the quiet moments up to meet the voice.
said = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', D / 'mix-raw.wav', '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
gain = -16 - float(re.findall(r'I:\s+(-?[\d.]+) LUFS', said)[-1])
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', D / 'mix-raw.wav', '-af', f'volume={gain}dB,aresample=192000,alimiter=limit=0.82:level=false:attack=2:release=60,aresample=48000', '-c:a', 'pcm_s16le', D / 'mix.wav'], check=True)
(D / 'mix-raw.wav').unlink()
if '--mix' not in sys.argv:
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', D / 'picture.mp4', '-i', D / 'mix.wav', '-i', D / 'captions.srt', '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', D / f'part-{part}.mp4'], check=True)
    print(f'  → dist/video/ch{part}/part-{part}.mp4')
