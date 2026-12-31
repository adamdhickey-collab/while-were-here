#!/usr/bin/env python3
"""Move the sun on the essay-one opener to the altitude printed beside it.

    ./.venv/bin/python scripts/resun.py <input.jpg> --out PATH

resurvey.py (29 Aug 2026) corrected the plate's numbers and recorded that the
drawing was right. That was true of the light patch and false of the small solar
diagram: its sun sat 59 degrees above the horizon beside "ALTITUDE 35.0", its
arc was measured from the vertical, and its azimuth arrow pointed at about 198
degrees beside "216.8". An outside review found the first two on 31 Dec 2026.

Altitude is measured up from the horizon. So the sun comes down its own dashed
line until the ray to it climbs 35.0 degrees from the W-E line, the arc moves to
the horizon end of that ray, and the azimuth arrow turns to 216.7 on the drawn
compass (whose perspective is solved from the ellipse and its center). The S
moves to due south. The sun and the lettering are the plate's own ink, lifted
and set down again; only the ray, the arc and the arrow are redrawn, in ink
sampled from the plate.

The printed bearing changes too: 216.8 came from a coarser formula, and the date-
specific one gives 216.66. The new 7 and the decimal point, which resurvey.py had
smudged, are lifted from the plate's own LAT line.

It ran on 31 Dec 2026, on the plate as committed at 301f9cc (twice from that same
file: the bearing was added the second time). The file in the repository is its
OUTPUT. The coordinates mean nothing against any other image.
"""
import argparse, math
import cv2
import numpy as np

ALT, AZ = 35.0, 216.7
# surveyed on a 1170 px crop, converted to the 4000 px plate
K, OX, OY = 2031 / 1170, 52, 130
P = lambda x, y: (OX + K * x, OY + K * y)
VERTEX, SUN, CENTER = P(1025, 804), P(617, 116), P(658, 804)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('input'); ap.add_argument('--out', required=True)
    a = ap.parse_args()
    im = cv2.imread(a.input)
    if im is None or im.shape[:2] != (4000, 4000):
        raise SystemExit('expected the 4000 px plate')
    src = im.astype(np.float32)

    new_sun = (SUN[0], VERTEX[1] - (VERTEX[0] - SUN[0]) * math.tan(math.radians(ALT)))
    dy = int(round(new_sun[1] - SUN[1]))

    mask = np.zeros(im.shape[:2], np.uint8)
    def line(p, q, w): cv2.line(mask, tuple(int(round(v)) for v in p), tuple(int(round(v)) for v in q), 255, w)
    def box(x0, y0, x1, y1):
        (l, t), (r, b) = P(x0, y0), P(x1, y1)
        return int(l), int(t), int(r), int(b)
    def rect(b): cv2.rectangle(mask, b[:2], b[2:], 255, -1)
    sun_box, label_box, s_box = box(566, 64, 667, 166), box(668, 443, 796, 509), box(524, 946, 545, 975)
    for b in (sun_box, label_box, s_box): rect(b)
    line(P(617, 160), (new_sun[0], new_sun[1] + 88), 22)            # dashes above and behind the new sun
    line(P(632, 130), P(1027, 806), 26)                             # the ray
    line(P(634, 134), P(652, 160), 46)
    arc = [P(x, y) for x, y in ((766, 358), (735, 370), (703, 391), (675, 420), (651, 453), (634, 480), (628, 495))]
    for p, q in zip(arc, arc[1:]): line(p, q, 30)
    line(P(770, 354), P(740, 372), 46); line(P(627, 498), P(640, 470), 46)
    line(P(652, 811), P(541, 930), 24); line(P(566, 902), P(541, 930), 52)

    # erase the ink and not the wall around it: a box-shaped fill leaves a box
    gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    hat = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    top = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    dark = gray < 95                                                # on the pot the ink is the lighter mark
    inkish = ((hat > 3) | (dark & (top > 7))).astype(np.uint8) * 255
    mask &= cv2.dilate(inkish, np.ones((9, 9), np.uint8))

    # ink only: a pixel counts if it is darker than its surroundings
    clean = cv2.inpaint(im, mask, 9, cv2.INPAINT_TELEA).astype(np.float32)
    grain = src - cv2.GaussianBlur(src, (0, 0), 3)                  # borrow grain from 60 px to the left
    g = np.roll(grain, 60, axis=1); ok = (np.roll(mask, 60, axis=1) == 0) & (np.abs(g).max(2) < 14)
    clean[(mask > 0) & ok] += g[(mask > 0) & ok]
    out = np.where(mask[..., None] > 0, clean, src)

    def lift(b, tx, ty):
        l, t, r, bt = b
        ratio = np.clip(src[t:bt, l:r] / np.maximum(clean[t:bt, l:r], 1), 0, 1)
        ink = np.clip((0.94 - ratio.min(2)) / 0.10, 0, 1)[..., None]  # leave plain wall behind
        ratio = 1 - (1 - ratio) * ink
        out[t + ty:bt + ty, l + tx:r + tx] *= ratio
    # the old ray's arrowhead sits where the sun's lower-right tick would be
    yy, xx = np.mgrid[0:4000, 0:4000]
    old_head = (xx - SUN[0] > 24) & (yy - SUN[1] > 24) & (np.hypot(xx - SUN[0], yy - SUN[1]) > 47) & (yy < sun_box[3] + 2) & (xx < sun_box[2] + 2)
    src[old_head] = clean[old_head]
    lift(sun_box, 0, dy)
    lift(label_box, int(K * 78), int(K * 88))
    lift(s_box, int(K * (658 - 534)), int(K * 2))

    # ink as printed: the darkest of the lettering on the wall, and the ellipse where it crosses the pot
    l, t, r_, b = label_box; ink = src[t:b, l:r_].reshape(-1, 3)
    col = np.median(ink[ink.mean(1) <= np.percentile(ink.mean(1), 5)], axis=0)
    l, t, r_, b = box(1000, 740, 1036, 900); pot = src[t:b, l:r_].reshape(-1, 3)
    light = np.percentile(pot, 96, axis=0)
    ov = np.zeros((4000 * 2, 4000 * 2), np.uint8)
    def stroke(p, q, w=4.2): cv2.line(ov, tuple(int(round(v * 2 * 16)) for v in p), tuple(int(round(v * 2 * 16)) for v in q), 255, int(round(w * 2)), cv2.LINE_AA, 4)
    def head(tip, deg, n=34, spread=17):
        for s in (-spread, spread):
            r = math.radians(deg + 180 + s); stroke(tip, (tip[0] + n * math.cos(r), tip[1] + n * math.sin(r)))
    # AZIMUTH 216.8 -> 216.7
    def strength(b):
        l, t, r_, bt = b
        c = gray[t:bt, l:r_].astype(np.float32); base = np.percentile(c, 75)
        d = np.clip(base - c - 10, 0, None)
        return (np.clip(d / max(np.percentile(d, 90), 1), 0, 1) ** 0.6)[..., None]
    x0, y0, x1, y1 = 1341, 1662, 1396, 1709
    patch = np.zeros(im.shape[:2], np.uint8); cv2.rectangle(patch, (x0, y0), (x1, y1), 255, -1)
    patch &= cv2.dilate(((hat > 5) | (top > 5)).astype(np.uint8) * 255, np.ones((7, 7), np.uint8))
    filled = cv2.inpaint(im, patch, 5, cv2.INPAINT_TELEA).astype(np.float32)
    out[y0:y1 + 1, x0:x1 + 1] = filled[y0:y1 + 1, x0:x1 + 1]
    for box_, (tx, ty) in (((357, 386, 384, 427), (1365, 1667)), ((312, 412, 327, 428), (1348, 1693))):
        a_ = strength(box_); h_, w_ = a_.shape[:2]; at = out[ty:ty + h_, tx:tx + w_]
        out[ty:ty + h_, tx:tx + w_] = at * (1 - a_) + col * a_
    # ray, from the horizon to just short of the sun
    d = math.degrees(math.atan2(new_sun[1] - VERTEX[1], new_sun[0] - VERTEX[0])); u = (math.cos(math.radians(d)), math.sin(math.radians(d)))
    L = math.dist(VERTEX, new_sun); tip = (VERTEX[0] + u[0] * (L - 52), VERTEX[1] + u[1] * (L - 52))
    stroke(VERTEX, tip); head(tip, d)
    # the arc, at the horizon
    R = 520; pts = [(VERTEX[0] + R * math.cos(math.radians(t)), VERTEX[1] + R * math.sin(math.radians(t))) for t in np.linspace(180, 180 + ALT, 60)]
    for p, q in zip(pts, pts[1:]): stroke(p, q)
    head(pts[0], 90 + 3, 28); head(pts[-1], 270 + ALT - 3, 28)
    # azimuth, on the drawn compass
    n, s_ = 804 - 716, 937 - 804; e = (s_ - n) / (s_ + n); c = n * (1 + e); w = 374
    north, east = math.cos(math.radians(AZ)), math.sin(math.radians(AZ)); k = 1 + e * north
    end = P(658 + w * east / k, 804 - c * north / k)
    stroke((CENTER[0], CENTER[1]), end); head(end, math.degrees(math.atan2(end[1] - CENTER[1], end[0] - CENTER[0])))
    # the ellipse, where the old azimuth arrow touched it
    el = [P(656 + 379 * math.cos(t), 826.5 + 110.5 * math.sin(t)) for t in np.linspace(math.radians(95), math.radians(116), 40)]
    for p, q in zip(el, el[1:]): stroke(p, q)
    # and where the old ray met it, on the pot
    el = [P(656 + 379 * math.cos(t), 826.5 + 110.5 * math.sin(t)) for t in np.linspace(math.radians(-44), math.radians(-4), 40)]
    for p, q in zip(el, el[1:]): stroke(p, q)
    al = cv2.resize(ov, (4000, 4000), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255 * 0.92
    lum = cv2.GaussianBlur(clean, (0, 0), 12).mean(2, keepdims=True)
    t = np.clip((95 - lum) / 25, 0, 1)
    out = out * (1 - al) + (col * (1 - t) + light * t) * al
    cv2.imwrite(a.out, np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95])
    print(f'sun lowered {dy} px; drawn altitude {math.degrees(math.atan2(VERTEX[1]-new_sun[1], VERTEX[0]-new_sun[0])):.1f}; '
          f'azimuth arrow to {end[0]:.0f},{end[1]:.0f}; ink {col.round()}')


if __name__ == '__main__':
    main()
