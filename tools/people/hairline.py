# hairline.py: where hair grows on the head: scalp, brows, beard. Fields over places (metres, the 1.79 m figure)
import numpy as np
from common import smooth
def _l(a, x, y): return np.interp(a, x, y)
def scalp(p, soft=.004, low=0):  # 1 under the hair. The line runs over the forehead, back at the temples, down in front of the ear, round behind it and across the nape
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    front = _l(x, [0, .02, .035, .047, .058, .068, .08], [1.752, 1.7515, 1.753, 1.758, 1.752, 1.738, 1.722])  # height of the line seen from the front
    side = _l(y, [-.115, -.095, -.080, -.070, -.060, -.050, -.040, -.030, -.012, .004, .012, .020, .040, .070, .1], [1.76, 1.752, 1.738, 1.715, 1.690, 1.652, 1.646, 1.676, 1.680, 1.634, 1.610, 1.597, 1.588, 1.586, 1.586])
    k = smooth(.050, .072, x) * smooth(-.112, -.085, y) if hasattr(x, 'shape') else 0; k = np.maximum(k, smooth(-.075, -.055, y)); line = front * (1 - k) + side * k
    wob = .0024 * np.sin(p[:, 0] * 310 + 4 * np.sin(p[:, 1] * 170)) + .0011 * np.sin(p[:, 1] * 520 + p[:, 0] * 260); ear = smooth(.0835, .0855, x) * (z < 1.690) * (y > -.052) * (y < .030); return smooth(-soft, soft, z - line + wob + low) * (1 - ear)
BROW = np.array([(.0125, 1.6880, .0052), (.020, 1.6900, .0058), (.030, 1.6925, .0053), (.040, 1.6938, .0043), (.049, 1.6922, .0031), (.057, 1.6885, .0017)])  # x, height, half width
def brow(p):
    x, z = np.abs(p[:, 0]), p[:, 2]; c = np.interp(x, BROW[:, 0], BROW[:, 1]); w = np.interp(x, BROW[:, 0], BROW[:, 2]); return np.exp(-((z - c) / w) ** 2) * smooth(.009, .015, x) * (1 - smooth(.053, .060, x)) * (p[:, 1] < -.08)
def beard(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    top = np.interp(y, [-.165, -.140, -.120, -.095, -.070, -.055, -.040], [1.612, 1.612, 1.610, 1.616, 1.634, 1.655, 1.660]); low = np.interp(y, [-.16, -.10, -.06, -.03], [1.545, 1.538, 1.560, 1.60])
    w = smooth(.010, -.006, z - top) * smooth(-.012, .008, z - low) * (1 - smooth(-.055, -.040, y)); lips = np.exp(-((z - 1.5975) / .0075) ** 4) * np.exp(-(x / .027) ** 4); chin = np.exp(-(x / .012) ** 2) * np.exp(-((z - 1.583) / .004) ** 2) * .3; return w * (1 - lips) * (1 - chin) * (.75 + .25 * smooth(.055, .02, x))
