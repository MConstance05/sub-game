# hairline.py: where hair grows on the head: scalp, brows, beard. Fields over places (metres, the 1.79 m figure)
import numpy as np
from common import smooth
def _l(a, x, y): return np.interp(a, x, y)
SIDE = ([-.115, -.095, -.080, -.075, -.070, -.065, -.050, -.045, -.030, -.012, .002, .010, .018, .030, .050, .070, .1], [1.76, 1.752, 1.738, 1.716, 1.684, 1.644, 1.640, 1.668, 1.670, 1.669, 1.634, 1.600, 1.588, 1.582, 1.572, 1.568, 1.568])
LINE = np.array(SIDE).T
def above(p):  # how far above the line a place is, and how much it belongs to the sides and the nape
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    front = _l(x, [0, .02, .035, .047, .058, .068, .08], [1.7560, 1.7550, 1.7545, 1.7550, 1.7485, 1.7360, 1.7210])  # height of the line seen from the front
    side = _l(y, *SIDE)
    k = smooth(.050, .072, x) * smooth(-.112, -.085, y); k = np.maximum(k, smooth(-.075, -.055, y)); line = front * (1 - k) + side * k
    wob = .0032 * np.sin(p[:, 0] * 310 + 4 * np.sin(p[:, 1] * 170)) + .0011 * np.sin(p[:, 1] * 520 + p[:, 0] * 260); d = np.full(len(z), 9.)
    for a, b in zip(LINE, LINE[1:]): e = b - a; t = np.clip(((y - a[0]) * e[0] + (z - a[1]) * e[1]) / (e @ e), 0, 1); d = np.minimum(d, np.hypot(y - a[0] - t * e[0], z - a[1] - t * e[1]))
    return (z - line) * (1 - k) + np.where(z > side, d, -d) * k + wob, k  # at the sides measured straight to the line, which stands steep there
def on_ear(p, isl):  # isl: in the ear's part of the layout, which also holds the bare skull round it
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; return isl & (z < 1.694) & ((x > .0805) | ((y < .002) & (y > -.047) & ((z < 1.676) | (x > .0765))))
def scalp(p, soft=.004, low=0):  # 1 under the hair. The line runs over the forehead, back at the temples, down in front of the ear, round behind it and across the nape
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; e, _ = above(p); ear = smooth(.0850, .0870, x) * (z < 1.690) * (y > -.040) * (y < .012); return smooth(-soft, soft, e + low) * (1 - ear)
def fade(p):  # clipped shorter and shorter down the sides and the nape: 0 at the line (stubble, painted on the skin), 1 where the hair has its length
    e, k = above(p); y = p[:, 1]; high = np.interp(y, [-.09, -.05, .0, .05, .1], [.0145, .0145, .022, .058, .072]); return (1 - k) + k * smooth(np.interp(y, [-.07, -.045, 0], [.0015, .003, .010]), high, e)
BROW = np.array([(.0125, 1.6888, .0060), (.020, 1.6900, .0066), (.030, 1.6913, .0062), (.040, 1.6920, .0053), (.049, 1.6910, .0040), (.058, 1.6880, .0024)])  # x, height, half width
def brow(p):
    x, z = np.abs(p[:, 0]), p[:, 2]; c = np.interp(x, BROW[:, 0], BROW[:, 1]); w = np.interp(x, BROW[:, 0], BROW[:, 2]); return np.exp(-((z - c) / w) ** 2) * smooth(.009, .015, x) * (1 - smooth(.053, .060, x)) * (p[:, 1] < -.08)
def beard(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    top = np.interp(y, [-.165, -.140, -.120, -.095, -.070, -.055, -.040], [1.612, 1.612, 1.610, 1.616, 1.634, 1.655, 1.660]); low = np.interp(y, [-.16, -.10, -.06, -.03], [1.545, 1.538, 1.560, 1.60])
    w = smooth(.010, -.006, z - top) * smooth(-.012, .008, z - low) * (1 - smooth(-.055, -.040, y)); lips = np.exp(-((z - 1.5975) / .0075) ** 4) * np.exp(-(x / .027) ** 4); chin = np.exp(-(x / .012) ** 2) * np.exp(-((z - 1.583) / .004) ** 2) * .3; return w * (1 - lips) * (1 - chin) * (.75 + .25 * smooth(.055, .02, x))
