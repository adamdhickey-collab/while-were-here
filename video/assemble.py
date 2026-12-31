#!/usr/bin/env python3
"""Join the opening and the four parts into one film, with chapters and captions.

    ./.venv/bin/python video/assemble.py

The opening is the pilot, up to the page turn that part 1 begins with."""
import json, math, re, subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile

R, FPS = 48000, 24
D = Path(__file__).resolve().parent.parent / 'dist/video'
NAMES = {1: 'Look Again', 2: 'What Are We?', 3: 'The World Is Changing', 4: 'While We’re Here'}
run = lambda *a: subprocess.run(['ffmpeg', '-y', '-v', 'error', *map(str, a)], check=True)
def loudness(f):
    said = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', said)[-1])
def frames(f): return int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip().strip(','))

tl = json.loads((D / 'timeline.json').read_text()); cut = json.loads((D / 'cues.json').read_text())['turn3']; n = math.floor(cut * FPS)
run('-i', D / 'picture.mp4', '-frames:v', n, '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', D / 'opening.mp4')
x = wavfile.read(D / 'mix.wav')[1].astype(np.float32) / 32768 * 10 ** ((-16 - loudness(D / 'mix.wav')) / 20)
x = x[:round(n / FPS * R)]; k = int(1.2 * R); x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None]

pieces = [(D / 'opening.mp4', np.tanh(x / .82) * .82, D / 'captions.srt', [(0, 'Opening')], tl['source'])]
for p in NAMES:
    d = D / f'ch{p}'; t = json.loads((d / 'timeline.json').read_text()); temp = '' if t['source'] != 'temporary' else ' (temporary voice)'
    marks = [(0, f'Part {p}: {NAMES[p]}{temp}')] + [(l['start'] - 1, l['text'].rstrip('.')) for i, l in enumerate(t['lines']) if l['kind'] == 'title' and l['start'] > 20 and t['lines'][i - 1]['kind'] != 'title']
    pieces.append((d / 'picture.mp4', wavfile.read(d / 'mix.wav')[1].astype(np.float32) / 32768, d / 'captions.srt', marks, t['source']))

def clock(s): ms = round(s * 1000); return f'{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}'
def secs(c): h, m, s = c.replace(',', '.').split(':'); return int(h) * 3600 + int(m) * 60 + float(s)
at, audio, subs, marks = 0.0, [], [], []
for f, a, srt, m, source in pieces:
    length = frames(f) / FPS; want = round((at + length) * R) - round(at * R)
    audio.append(np.pad(a, ((0, max(0, want - len(a))), (0, 0)))[:want]); marks += [(at + max(0, s), name) for s, name in m]
    for block in srt.read_text().strip().split('\n\n'):
        _, when, *text = block.split('\n'); a0, b0 = map(secs, when.split(' --> '))
        if a0 < length: subs.append(f'{len(subs) + 1}\n{clock(at + a0)} --> {clock(at + min(b0, length))}\n' + '\n'.join(text))
    print(f'  {int(at // 60):02}:{int(at % 60):02}  {m[0][1]}'); at += length
wavfile.write(D / 'film.wav', R, (np.clip(np.concatenate(audio), -1, 1) * 32767).astype(np.int16))
(D / 'film.srt').write_text('\n\n'.join(subs) + '\n')
(D / 'film.txt').write_text('\n'.join(f"file '{p[0]}'" for p in pieces))
esc = lambda s: re.sub(r'([=;#\\\n])', r'\\\1', s); ends = [s for s, _ in marks[1:]] + [at]
(D / 'film.meta').write_text(';FFMETADATA1\ntitle=While We’re Here\nartist=Adam Hickey\n' + ''.join(f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={round(s * 1000)}\nEND={round(e * 1000)}\ntitle={esc(name)}\n' for (s, name), e in zip(marks, ends)))
name = 'while-were-here-film' + ('-draft' if any(p[4] == 'temporary' for p in pieces) else '')
run('-f', 'concat', '-safe', '0', '-i', D / 'film.txt', '-i', D / 'film.wav', '-i', D / 'film.srt', '-map', '0:v', '-map', '1:a', '-map', '2:s',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', D / 'joined.mp4')
# Chapters go in on their own pass: written during the join, their timing overflows and QuickTime shows none.
run('-i', D / 'joined.mp4', '-i', D / 'film.meta', '-map', '0:v', '-map', '0:a', '-map', '0:s', '-map_metadata', '1', '-map_chapters', '1', '-c', 'copy', '-movie_timescale', '1000', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', D / f'{name}.mp4')
(D / 'film.wav').unlink(); (D / 'joined.mp4').unlink()
print(f'  {int(at // 60):02}:{int(at % 60):02}  end · {len(marks)} chapters · {len(subs)} captions → dist/video/{name}.mp4')
