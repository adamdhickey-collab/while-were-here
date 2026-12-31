#!/usr/bin/env python3
"""The maple and lake survey plates as real line paths, so the film can draw it.

    ./.venv/bin/python video/maple.py

Uses scripts/survey.py's own field, warp, seed and levels, so the lines land on
the printed plate exactly and the film can dissolve from one to the other."""
import json, sys
from pathlib import Path
import cv2
import numpy as np
from scipy import ndimage
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import survey

size = 1600
for name, middle in (('maple', [800, 832]), ('lake', [800, 800])):
    cfg = survey.PRESETS[name]
    rng = np.random.default_rng(7)
    t = survey.field(size, cfg['octaves'], rng) * survey.warp_mask(size, cfg['warp'], rng)
    t = (t - t.min()) / float(np.ptp(t))
    sm = ndimage.gaussian_filter(t, sigma=size / 220)
    lo, hi = float(sm.min()), float(sm.max())
    paths = []
    for i in range(cfg['levels']):
        band = (sm > lo + (hi - lo) * (i + .5) / cfg['levels']).astype(np.uint8)
        for c in cv2.findContours(band, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]:
            if len(c) < 60:
                continue
            p = c[:, 0, :].astype(float)
            p = ndimage.gaussian_filter1d(p, 2, axis=0, mode='wrap')[::4]
            r = np.hypot(*(p - middle).T).mean()
            paths.append((r, i, 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + 'Z'))
    paths.sort()
    out = ROOT / f'dist/video/{name}.json'
    out.write_text(json.dumps([{'level': i, 'd': d} for _, i, d in paths]))
    print(f'  {len(paths)} {name} contour lines · {out.stat().st_size // 1024} KB')
