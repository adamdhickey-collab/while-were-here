#!/usr/bin/env python3
"""Score, effects and narration, mixed to the film's own cues.

    ./.venv/bin/python video/sound.py

Everything but the voice is synthesized here, so nothing needs a license.
Run after render.mjs, which writes dist/video/cues.json."""
import json, subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

R = 48000
D = Path(__file__).resolve().parent.parent / 'dist/video'
cue = json.loads((D / 'cues.json').read_text())
tl = json.loads((D / 'timeline.json').read_text())
line = {l['id']: l for l in tl['lines']}
N = int(cue['total'] * R)
rng = np.random.default_rng(11)
T = np.arange(N) / R

def band(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=R, output='sos'), x)
def gate(a, b, fi=1.0, fo=1.0):
    return np.clip((T - a) / fi, 0, 1) * np.clip((b - T) / fo, 0, 1)
def add(bus, x, at, pan=0.0):
    i = int(at * R); n = min(len(x), N - i)
    if n <= 0: return
    bus[i:i + n, 0] += x[:n] * np.cos((pan + 1) * np.pi / 4)
    bus[i:i + n, 1] += x[:n] * np.sin((pan + 1) * np.pi / 4)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

# --- score: felt-piano notes over a slow pad -------------------------------
def note(m, vel=1.0, dur=5.5):
    t = np.arange(int(dur * R)) / R; f = hz(m); x = 0
    for k, a in enumerate([1, .42, .16, .07, .03], 1):
        x = x + a * np.sin(2 * np.pi * f * k * (1 + .0004 * k * k) * t) * np.exp(-t * (.55 + .5 * k + m / 90))
    return x * np.minimum(1, t / .012) * np.minimum(1, (dur - t) / .5) * vel
def pad(ms, a, b, fi=3, fo=4):
    x = np.zeros(N)
    for m in ms:
        for det in (-.12, .11):
            x += np.sin(2 * np.pi * hz(m + det) * T + rng.uniform(0, 6)) * (.7 + .3 * np.sin(2 * np.pi * T * rng.uniform(.05, .12)))
    return x * gate(a, b, fi, fo) / len(ms) / 2

music = np.zeros((N, 2))
chords = [(38, 57, 62, 66), (35, 54, 62, 66), (43, 55, 59, 66), (45, 57, 61, 64)]
def passage(a, b, step, vel, bar=8.0):
    t, k = a, 0
    while t < b:
        c = chords[int((t - a) // bar) % 4]
        if k % 4 == 0: add(music, note(c[0], vel * .9, 7), t, -.2)
        add(music, note(c[1 + (k * 2) % 3] + (12 if k % 5 == 3 else 0), vel * rng.uniform(.55, .9)), t + rng.uniform(0, .05), rng.uniform(-.4, .4))
        t += step; k += 1
passage(.6, cue['cutNote'] + 2, 1.0, .30)
passage(line['note1']['start'], cue['room'], 2.0, .16)
passage(cue['turn1'] + .5, cue['turn2'], 1.0, .24)
passage(cue['turn2'] + 1, cue['dog'], 1.0, .18)
passage(line['dog4']['start'], cue['dogEnd'] - 1.5, 2.0, .15)
for m, d in ((38, 0), (50, .1), (57, .5), (62, 1.0), (66, 1.6), (69, 2.3), (74, 3.1), (78, 4.0)):   # the tree opens
    add(music, note(m, .36, 7), cue['enormous'] + .15 + d, (m - 58) / 40)
for m, d in ((43, 0), (55, .05), (59, .35), (66, .7), (74, 1.2)):                                       # and you do
    add(music, note(m, .34, 7), cue['maple5'] + .7 + d, (m - 58) / 40)
pads = .05 * pad((50, 57, 62), 0, cue['cutNote'] + 3) + .04 * pad((47, 54, 62), cue['turn1'], cue['dog'] + 2) \
    + .035 * pad((43, 50, 59), line['dog4']['start'], cue['dogEnd'] + 1) + .07 * pad((38, 50, 57, 66), cue['enormous'], cue['maple4'] + .6, 2, 2) \
    + .06 * pad((43, 55, 62, 66), cue['maple5'] + .5, cue['total'], 1.5, 3)
music += pads[:, None]

# --- effects ----------------------------------------------------------------
fx = np.zeros((N, 2)); noise = rng.standard_normal(N)
def turn(at):
    n = int(1.5 * R); t = np.arange(n) / R; x = rng.standard_normal(n)
    sweep = band(x, 500, 3200) * np.exp(-((t - .55) / .28) ** 2) + .8 * band(x, 1800, 8000) * np.exp(-((t - .85) / .16) ** 2)
    sweep *= .7 + .3 * np.interp(t, np.linspace(0, 1.5, 60), rng.random(60))
    add(fx, .10 * sweep, at + .1, .3); add(fx, .10 * np.sin(2 * np.pi * 85 * t) * np.exp(-((t - 1.32) / .04) ** 2), at + .1, -.3)
for k in ('turn1', 'turn2', 'turn3'): turn(cue[k])

room = band(noise, 60, 500) * .010                                                 # an ordinary room...
hum = sum(a * np.sin(2 * np.pi * f * T) for f, a in ((60, .5), (120, 1), (180, .35), (240, .3))) * .011
inside = gate(cue['room'] - .3, cue['walk'] + .4, .6, .6) + gate(cue['dog'] - 2, cue['dogEnd'] + 1.5, 2, 1.5)
fx += ((room + hum) * inside)[:, None]
street = band(noise, 250, 1400) * (.6 + .4 * np.sin(2 * np.pi * T / 7)) * .009       # ...and the street, which stops
fx += (street * gate(cue['turn3'] + 1, cue['enormous'] + .1, 2, .12))[:, None]
for a, b in ((cue['room'], cue['walk']),):
    for t in np.arange(a, b, 1.0):
        n = int(.05 * R); u = np.arange(n) / R; add(fx, .05 * np.sin(2 * np.pi * 2100 * u) * np.exp(-u * 160), t, .4)
for i, t in enumerate(np.arange(cue['walk'] + .1, line['note4']['end'] + .3, .58)):  # footsteps, fading with the picture
    n = int(.22 * R); u = np.arange(n) / R; x = rng.standard_normal(n)
    v = np.interp(t, [cue['lost'], line['note4']['end'] + .3], [1, .05])
    add(fx, v * (.10 * band(x, 90, 420) * np.exp(-u * 32) + .05 * band(x, 1500, 5000) * np.exp(-u * 45)), t, .18 * (-1) ** i)
def chirp(at, f, pan, v):
    for j in range(rng.integers(2, 5)):
        n = int(rng.uniform(.05, .10) * R); u = np.arange(n) / R; f0 = f * rng.uniform(.92, 1.1)
        ph = 2 * np.pi * np.cumsum(f0 + 700 * np.sin(np.pi * u / u[-1])) / R
        add(fx, v * np.sin(ph) * np.sin(np.pi * u / u[-1]) ** 2, at + j * rng.uniform(.10, .15), pan)
for t in np.sort(rng.uniform(cue['turn1'] + 1.2, cue['turn2'] - .5, 15)): chirp(t, rng.uniform(2700, 4200), rng.uniform(-.8, .8), rng.uniform(.008, .022))
for t in rng.uniform(cue['turn3'] + 2, cue['enormous'] - 1, 9): chirp(t, rng.uniform(2700, 3900), rng.uniform(-.8, .8), rng.uniform(.004, .010))
def pencil(a, b, v):
    s = band(noise, 2200, 7000) * np.abs(np.sin(2 * np.pi * T * 1.7 + 2 * np.sin(T * 2.3))) ** 1.5
    fx[:] += (v * s * gate(a, b, .15, .3))[:, None]
pencil(cue['measure'] - .5, cue['measure'] + .9, .022)
pencil(cue['enormous'], cue['maple4'] - .6, .011)

# --- one room around all of it ------------------------------------------------
n = int(2.6 * R); t = np.arange(n) / R
ir = np.stack([band(rng.standard_normal(n), 180, 5200) * np.exp(-t * 2.6) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0))
wet = lambda x, g: x + g * np.stack([fftconvolve(x[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
music, fx = wet(music, .5), wet(fx, .12)

voice = np.zeros(N)
for l in tl['lines']:
    r, x = wavfile.read(D / 'voice' / f"{l['id']}.wav"); assert r == R
    x = x.astype(float) / 32768; i = int(l['start'] * R); x = x[:N - i]; voice[i:i + len(x)] += x
loud = np.abs(voice) > .02
voice *= 10 ** (-19 / 20) / np.sqrt((voice[loud] ** 2).mean())
env = np.convolve(np.abs(voice)[::480], np.ones(60) / 60, 'same'); env = np.interp(np.arange(N), np.arange(len(env)) * 480, env)
duck = 1 - .5 * np.clip(env / .05, 0, 1)
mix = voice[:, None] + music * .62 * duck[:, None] + fx * 1.3
mix *= np.minimum(1, (cue['total'] - T) / 2.0)[:, None]
wavfile.write(D / 'mix.wav', R, (np.tanh(mix * .95) * 32767).astype(np.int16))
db = lambda x: round(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9), 1)
print('  rms dB — voice while speaking', db(voice[loud]), '· music under it', db((music * .62 * duck[:, None])[loud]), '· effects', db(fx * 1.3), '· peak', round(float(np.abs(mix).max()), 2))

name = 'while-were-here-pilot' + ('' if tl['source'] == 'elevenlabs' else '-temp-voice')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', D / 'picture.mp4', '-i', D / 'mix.wav', '-i', D / 'captions.srt',
                '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000',
                '-c:a', 'aac', '-b:a', '256k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', D / f'{name}.mp4'], check=True)
print(f'  → dist/video/{name}.mp4')
