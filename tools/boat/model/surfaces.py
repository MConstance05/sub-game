# The fine structure of all surfaces of the interior: one tile for each, drawn here from noise and simple patterns. Red, green: direction of the small bumps; blue: roughness; the
# fourth: brighter or darker than the colour given (half: as it is). Written as two pictures side by side (no transparency, which would spoil packing).
import sys, numpy as np
from PIL import Image
from kit import SURFACES
S = 512; rng = np.random.default_rng(5); y, x = np.mgrid[0:S, 0:S] / S
def noise(f, seed=0, stretch=(1, 1)): # tileable: random waves of about f periods, by filtering in frequency space
    r = np.random.default_rng(seed).normal(size=(S, S)); k = np.fft.fftfreq(S) * S; kx, ky = np.meshgrid(k * stretch[0], k * stretch[1]); q = np.hypot(kx, ky); g = np.exp(-((np.log(np.maximum(q, .1) / f)) ** 2) / .35); n = np.fft.ifft2(np.fft.fft2(r) * g).real; return n / n.std()
def fbm(f, seed, o=4, stretch=(1, 1)): return sum(noise(min(f * 2 ** i, 230), seed + i, stretch) / 2 ** i for i in range(o)) / 1.6
def tile(h, rough, tone, bump): # h: height, in units where bump is the steepness
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * bump; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * bump; l = np.sqrt(dx ** 2 + dy ** 2 + 1); return np.stack([.5 - .5 * dx / l, .5 + .5 * dy / l, np.clip(rough, .04, 1), np.clip(tone, 0, 1)], -1) # the picture's y runs down
def spots(n, r, seed, soft=.4): # round marks at random places
    q = np.random.default_rng(seed); o = np.zeros((S, S))
    for _ in range(n): a, b, s = q.random(), q.random(), r * q.uniform(.4, 1.3); d = np.hypot((x - a + .5) % 1 - .5, (y - b + .5) % 1 - .5); o = np.maximum(o, np.clip((s - d) / (s * soft), 0, 1) * q.uniform(.4, 1))
    return o
wear = np.clip(fbm(5, 40) * .5, -1, 1); scratch = np.clip(noise(120, 7, (1, .02)) - 2.4, 0, 1) + np.clip(noise(110, 8, (.03, 1)) - 2.6, 0, 1); T = {}
T['paint'] = tile(fbm(95, 1, 2) * .17 + fbm(7, 4, 2) * .34 - spots(26, .006, 3) * .8, .43 + .045 * wear + .05 * noise(80, 2) * .3 + .015 * fbm(3, 6, 3), .5 + .010 * wear + .003 * fbm(3, 9, 3) - .10 * spots(26, .005, 3), .22) # a sprayed coat on steel that is not quite even: a fine grain and long, soft waves
T['steel'] = tile(noise(180, 11, (1, .04)) * .6 + scratch, .34 + .07 * noise(170, 11, (1, .04)) + .06 * wear, .5 + .02 * noise(170, 11, (1, .04)) + .03 * wear, .35)
T['plastic'] = tile(fbm(150, 21, 2), .52 + .05 * wear + .05 * noise(60, 22) * .4, .5 + .02 * wear + .10 * scratch, .3)
v = noise(46, 31); cells = np.clip(np.abs(v) * 1.6, 0, 1) ** .5; T['vinyl'] = tile(cells * 1.3 + noise(150, 32) * .1, .46 + .10 * (1 - cells) + .05 * wear, .5 - .10 * (1 - cells) + .02 * wear, 1.1)
g = lambda n, w: np.minimum(np.abs((x * n) % 1 - .5), np.abs((y * n) % 1 - .5)); seam = np.clip((np.maximum(np.abs((x * 2 + .5) % 1 - .5) * -1 + 0, np.abs((y * 2 + .5) % 1 - .5) * -1) + .008) / .008, 0, 1); chips = spots(420, .0045, 51, .3); chips2 = spots(420, .0045, 52, .3); quarter = np.kron(np.random.default_rng(3).normal(size=(2, 2)), np.ones((S // 2, S // 2)))
T['floor'] = tile(-seam * 2 + fbm(40, 53, 3) * .10, .36 + .10 * fbm(4, 54, 3) + .3 * seam, .5 + .10 * chips - .10 * chips2 + .02 * quarter + .03 * fbm(3, 55) - .28 * seam, .45)
weave = np.sin(x * 2 * np.pi * 64) * (np.sin(y * 2 * np.pi * 64) > 0) + np.sin(y * 2 * np.pi * 64) * (np.sin(y * 2 * np.pi * 64) <= 0); T['lagging'] = tile(fbm(9, 61, 3) * .32 + weave * .22 + fbm(40, 62, 2) * .10, .60 + .04 * wear, .5 + .012 * fbm(4, 63) - .012 * np.clip(-fbm(6, 61, 3), 0, 2), .50)
T['rubber'] = tile(fbm(90, 71, 2) * .5, .58 + .08 * wear, .5 + .03 * wear, .6); T['gloss'] = tile(fbm(4, 81, 2) * .10, .17 + .03 * wear, .5 + .01 * wear, .3)
u, w = (x * 8) % 1 - .5, (y * 8) % 1 - .5; hole = np.clip((.30 - np.hypot(u, w)) / .05, 0, 1); T['grille'] = tile(-hole * 3, .4 + .4 * hole, .5 * (1 - hole * .92), .5); T['cloth'] = tile(weave * .8 + fbm(20, 91, 2) * .4, .86 + .04 * wear, .5 + .05 * weave + .03 * wear, .6)
long = (1, .03); grain = np.clip(noise(26, 95, long) * .55 + noise(70, 97, long) * .45 + noise(9, 98, (1, .10)) * .35, -2, 2); pores = np.clip(noise(190, 96, (1, .05)) - .9, 0, 1); T['wood'] = tile(grain * .10 - pores * .5, .44 + .05 * wear + .06 * pores, .5 + .050 * grain - .10 * pores, .20) # veneer: streaks of many widths along the board, fine pores
a = (x * 6 + y * 6) % 1; b = (x * 6 - y * 6) % 1; cell = ((np.floor(x * 6 + y * 6) + np.floor(x * 6 - y * 6)) % 2) > 0; bar = np.where(cell, np.clip((.16 - np.abs(a - .5)) / .06, 0, 1) * np.clip((.42 - np.abs(b - .5)) / .06, 0, 1), np.clip((.16 - np.abs(b - .5)) / .06, 0, 1) * np.clip((.42 - np.abs(a - .5)) / .06, 0, 1)); T['tread'] = tile(bar * 2.4 + scratch, .42 - .12 * bar + .05 * wear, .5 + .06 * bar, .7)
T['polished'] = tile(noise(150, 101, (1, .05)) * .22 + scratch * .3, .15 + .03 * wear + .04 * fbm(3, 102, 3), .5 + .03 * wear, .10)
# ---- floors. sheet: one piece of vinyl with a fine fleck, scuffed by boots; epoxy: a poured coat, nearly smooth; grit: rolled nonslip, coarse and dull; studs: rubber with round studs; quarry: fired tiles in
# dark joints, for the galley; plate: checker plate, paint left between the bars, metal on them
scuff = np.clip(np.abs(noise(7, 210, (1, .35))) - 1.9, 0, 1) * .5 + np.clip(noise(60, 211, (.5, .06)) * (noise(4, 212) > .3) - 2.0, 0, 1); fleck = spots(900, .0032, 213, .5) - spots(900, .0032, 214, .5)
T['sheet'] = tile(fbm(160, 215, 2) * .10 + fbm(5, 216, 2) * .25, .40 + .06 * fbm(4, 217, 3) + .16 * scuff, .5 + .050 * fleck + .018 * fbm(3, 218, 3) - .05 * scuff, .28)
T['epoxy'] = tile(fbm(26, 221, 3) * .22 - spots(40, .004, 222) * .6, .27 + .07 * fbm(4, 223, 3) + .22 * scuff, .5 + .014 * fbm(3, 224, 4) - .055 * scuff - .10 * spots(30, .006, 222, .6), .30)
g1 = np.clip(fbm(52, 231, 3), -1, 2.2); T['grit'] = tile(g1 * .85 + noise(150, 232) * .35, .78 + .05 * g1 - .07 * np.clip(fbm(3, 233, 2), 0, 2), .5 + .055 * g1 + .016 * fbm(3, 234, 3) + .018 * np.clip(fbm(3, 233, 2), 0, 2), 1.0)
u, w = (x * 8) % 1 - .5, (y * 8) % 1 - .5; rr = np.hypot(u, w); stud = np.clip((.36 - rr) / .05, 0, 1); T['studs'] = tile(stud * 2.6 + fbm(90, 241, 2) * .08, .62 - .14 * stud + .05 * wear, .5 - .10 * (1 - stud) * np.clip((.55 - rr) / .2, 0, 1) + .05 * stud + .03 * fbm(4, 242), .75)
u, w = np.abs((x * 4) % 1 - .5), np.abs((y * 4) % 1 - .5); joint = np.clip((np.maximum(u, w) - .466) / .014, 0, 1); each = np.kron(np.random.default_rng(9).normal(size=(4, 4)), np.ones((S // 4, S // 4))); T['quarry'] = tile(-joint * 2.2 + fbm(40, 251, 3) * .16, .40 + .06 * fbm(8, 252, 3) + .35 * joint, .5 + .035 * each + .03 * fbm(20, 253, 3) - .20 * joint, .5)
def bars(n): # lens-shaped bars, each across its neighbours
    a, b = x * n + y * n, x * n - y * n; i, j = np.floor(a), np.floor(b); p, q = a - i - .5, b - j - .5; f = (i + j) % 2 > 0; p, q = np.where(f, q, p), np.where(f, p, q); return np.clip((1 - np.hypot(p / .44, q / .13 * 1.0)) * 1.9, 0, 1)
bar = bars(5); dirt = np.clip(fbm(4, 262, 3), -1, 1.5); T['plate'] = tile(bar * 3.4 + fbm(60, 261, 2) * .12, .55 - .22 * bar + .07 * dirt + .04 * wear, .46 + .30 * bar * np.clip(.75 + .35 * fbm(5, 263, 2), 0, 1) - .03 * dirt, .62)
l = np.concatenate([T[k] for k in SURFACES], 0); l = np.round(np.clip(l, 0, 1) * 255).astype(np.uint8)
im = np.concatenate([np.stack([l[..., 0], l[..., 1], np.full(l.shape[:2], 128, np.uint8)], -1), np.stack([l[..., 2], l[..., 3], l[..., 2]], -1)], 1); Image.fromarray(im).save(sys.argv[1], quality=88, method=4); import os; print(im.shape, os.path.getsize(sys.argv[1]) // 1024, 'KB')
