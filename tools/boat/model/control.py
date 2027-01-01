# The control room of the new submarine, deck 1 from the bulkhead at z -24 to the light wall at -12.9. Where desks, seats, helm and table stand comes from the boat's description
# (src/dev/boats/next.js, written out by build.mjs as work/boat.json); this file says what they look like. Metres of the boat.
import json, sys, numpy as np
from kit import *
from parts import *
from leaf import leaf
from structure import cutout, air, round_off
from board import youarehere

D, R, SKIN = 2.9, 5.55, 5.9            # deck, inner edge of the frames, pressure hull
Z0, Z1 = -23.94, -12.94                # inner faces of the two walls
W0 = np.sqrt((R + .3) ** 2 - D ** 2)
hx = lambda y, r=R: np.sqrt(max(0, r * r - y * y)) # half the width at a height
roof = lambda x, r=R: np.sqrt(max(0, r * r - x * x))

def shell(m, boat):
    p = boat['pressure']; first = p['from'] + p['cap']; frames = [z for z in np.arange(first, p['to'], p['step']) if Z0 - .2 < z < Z1 + .2]; a0 = np.arcsin((D - .25) / SKIN); aa = np.linspace(a0, np.pi - a0, 61)
    arc = lambda r, z, q=aa: np.stack([np.cos(q) * r, np.sin(q) * r, np.full(len(q), z)], -1); axis = lambda z, q=aa: np.stack([0 * q, 0 * q, np.full(len(q), z)], -1)
    # Quilted lagging between the frames, thick pads with seams, held by rows of pins
    edges = [Z0 - .02] + frames + [Z1 + .02]
    for za, zb in zip(edges[:-1], edges[1:]):
        n = max(2, int(np.ceil((zb - za) / .15))); v = np.linspace(0, 1, n + 1); A, V = np.meshgrid(aa, v); pad = 1 - np.minimum(1, np.abs(((A - aa[0]) / (aa[-1] - aa[0]) * 15) % 1 - .5) * 2) ** 8 * 1.0; pad *= 1 - np.abs(V * 2 - 1) ** 10; r = SKIN - .10 - .035 * pad; Z = za + (zb - za) * V
        P = np.stack([np.cos(A) * r, np.sin(A) * r, Z], -1); du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0); N = unit(np.cross(du, dv)); N *= np.sign((N * -np.stack([np.cos(A), np.sin(A), 0 * A], -1)).sum(-1, keepdims=True)); i = np.arange(A.size).reshape(A.shape); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        c = np.cross(P.reshape(-1, 3)[f[0, 1]] - P.reshape(-1, 3)[f[0, 0]], P.reshape(-1, 3)[f[0, 2]] - P.reshape(-1, 3)[f[0, 0]]); f = f if np.dot(c, N.reshape(-1, 3)[f[0, 0]]) > 0 else f[:, ::-1]; m.add(P, N, np.stack([A * SKIN, Z], -1), f, 0xc6cdbf, 'lagging')
    for z in frames: # T frames: web, flange, lightening holes, clips
        m.sweep([[-.012, 0], [.012, 0], [.012, .2], [-.012, .2]], arc(SKIN - .06, z), K['pale'], radial=axis(z)); m.sweep([[-.075, .20], [.075, .20], [.075, .222], [-.075, .222]], arc(SKIN - .06, z), K['pale'], radial=axis(z)); m.sweep([[-.05, .223], [.05, .223], [.05, .235], [-.05, .235]], arc(SKIN - .06, z), 0x9aa39a, 'lagging', radial=axis(z))
        for a in np.linspace(a0 + .15, np.pi - a0 - .15, 14):
            for s in (-1, 1):
                with m.push((np.cos(a) * (SKIN - .285), np.sin(a) * (SKIN - .285), z + s * .058), ('z', a + np.pi / 2)): m.rod(.009, .012, K['steel'], n=6)
    return frames

def deck(m):
    # Tiles, with the metal strip along both ways and the edge where the deck ends at the lagging
    y = D; m.cell = .1; x1 = 5.0; m.grid((-x1, y, Z1), (2 * x1, 0, 0), (0, 0, Z0 - Z1), 0x4c565c, 'floor'); m.cell = .14
    for s in (-1, 1): m.box(.05, .006, Z1 - Z0, K['steel'], 'steel', r=.002, at=(s * 1.35, y + .003, (Z0 + Z1) / 2), skip='y'); m.box(.09, .1, Z1 - Z0, K['graphite'], at=(s * 4.32, y + .05, (Z0 + Z1) / 2), skip='y')
    for z in (-23.35, -13.35): m.box(1.1, .012, .7, K['dark'], 'rubber', r=.006, at=(0, y + .006, z), skip='y'); [m.box(1.02, .004, .02, 0x1e2123, 'rubber', r=.002, at=(0, y + .013, z - .3 + k * .05), skip='y') for k in range(13)]
    for z in (-20.9, -15.0): # lift-out plates with their screws
        for s in (-1, 1): 
            with m.push((s * 1.05, y + .0015, z), UP): m.plate(rounded(.44, .6, .03, 3), .0035, 0x59636a, 'floor'); screws(m, [(x, q) for x in (-.18, .18) for q in (-.26, 0, .26)], .008, z=.0035)

def bulkhead(m, z, front, door, col):
    """The watertight bulkhead at the bow end: plate, stiffeners, coaming of the hatch and what hangs on it. front: +1 it looks at +z"""
    ox, oy0, oy1 = door['wide'] / 2, D + door['sill'], D + door['top']; m.cell = .1; 
    with m.push((0, 0, z)): cut = cutout(m, 0, oy0, oy1, door['wide'], (-5, D - .1), col=col)
    inside = lambda p: np.hypot(p[0], p[1]) > SKIN + .1 or cut(p)
    m.grid((-5, D - .1, z), (10, 0, 0), (0, 3.2, 0), col, hole=inside, nu=100, nv=32); round_off(m, SKIN - .1012); m.cell = .14
    for x in (-3.6, -3.0, -2.4, -1.8, -1.2, 1.2, 1.8, 2.4, 3.0, 3.6): h = roof(x, R) - D; m.box(.014, h, .1, col, r=.003, at=(x, D + h / 2, z + .05), skip='zyY'); m.box(.09, h, .012, col, r=.003, at=(x, D + h / 2, z + .106), skip='yY')
    m.box(2.36, .09, .0124, col, r=.003, at=(0, D + 2.28, z + .1066)); m.box(2.36, .014, .098, col, r=.003, at=(0, D + 2.28, z + .05))
    with m.push((0, (oy0 + oy1) / 2, z)):
        o = rounded(door['wide'], oy1 - oy0, .2, 8); path = np.concatenate([o, o[:1]]); path = np.stack([path[:, 0], path[:, 1], 0 * path[:, 0]], -1); m.sweep([[-.02, -.09], [.0, -.09], [.0, .07], [.035, .07], [.035, .10], [-.09, .10], [-.09, .0], [-.02, .0]], np.repeat(path, 1, 0), 0x8b938c, up=(0, 0, 1)); m.sweep([[-.052, .1], [-.03, .1], [-.03, .108], [-.052, .108]], path, K['dark'], 'rubber', up=(0, 0, 1))
    m.throats.append([0, oy0, oy1, door['wide'], z, 1]); m.box(door['wide'] - .42, .008, .1, K['steel'], 'tread', r=.002, at=(0, oy0 + .0205, z)); m.word('FRAME 21   CONTROL', .046, at=(0, D + 2.28, z + .1132), ink=0x1c1f20)
    for x, t in ((-.74, 'WATERTIGHT DOOR'), ): m.box(.3, .11, .004, K['yellow'], 'plastic', r=.001, at=(x, D + 1.75, z + .002)); m.word(t, .026, at=(x, D + 1.77, z + .0046), ink=0x111111); m.word('KEEP CLEAR', .02, at=(x, D + 1.735, z + .0046), ink=0x111111)
    leaf(m, door, 1, D, col, 'DOOR 1-21')

# What differs from desk to desk: the right end of the sloping strip (x -.14 to .14, z -.075 up to .075 down, y out of it), and what stands on the top beside the keyboard
def legend(m, t, x, z, h=.0085, ink=0xc9ced0):
    with m.push((x, .0056, z), UP): m.word(t, h, ink=ink)
def bearing(m, name='BEARING'):
    m.turned([[.050, .005], [.050, .008], [.047, .010], [.036, .010]], K['trim'], 'steel', 36); m.turned([[.034, .005], [.034, .024], [.031, .027], [0, .027]], K['dark'], 'plastic', 30); m.rod(.008, .012, K['grey'], n=14, at=(.018, .027, -.010))
    for k in range(24):
        a = k * np.pi / 12
        with m.push((np.sin(a) * .0425, .0108, -np.cos(a) * .0425), ('y', -a)): m.box(.0012, .0005, .007 if k % 6 else .010, K['dark'], 'plastic', r=.0001)
def strip_sonar(m):
    with m.push((-.072, 0, .010)): bearing(m)
    legend(m, 'LISTEN ON', -.072, -.062)
    for k, t in enumerate(('LEFT', 'RIGHT')):
        with m.push((.028 + k * .062, .005, .020)): knob(m, .019, turn=.8 - k); 
        legend(m, t, .028 + k * .062, .056)
    for k, t in enumerate(('LOW', 'MID', 'HIGH', 'ALL')):
        with m.push((.012 + k * .032, .005, -.040)): push(m, lit=0x7fd8ff if k == 2 else None, w=.02)
        legend(m, t, .012 + k * .032, -.062, .0075)
def strip_keys(m):
    for k in range(12):
        with m.push((-.105 + (k % 3) * .031, .005, -.046 + (k // 3) * .031)): push(m, 0xa9ada4, .025); m.push((0, .0093, 0), UP); m.word('789456123CLR'[k] if k < 9 else ['0', 'CLR', 'ENT'][k - 9], .010 if k < 10 else .0065, ink=0x1a1a1a); m.pop()
    for k, t in enumerate(('HOLD', 'DROP', 'MERGE', 'NEXT')):
        with m.push((.035, .005, -.046 + k * .031)): push(m, lit=[0x59e08a, None, 0xffb340, None][k], w=.022)
        with m.push((.085, .0056, -.046 + k * .031), UP): m.word(t, .0095, ink=0xc9ced0)
def strip_torpedo(m):
    for k in range(4):
        with m.push((-.108 + k * .038, .005, -.026)): toggle(m, guard=True, up=k != 1)
        legend(m, str(k + 1), -.108 + k * .038, .006, .013); m.push((-.108 + k * .038, .0056, .020), UP); m.dot(0x59e08a if k != 1 else 0xffb340, .005); m.pop()
    legend(m, 'TUBE READY', -.05, .046)
    with m.push((.088, 0, .004)): m.turned([[.036, .005], [.036, .012], [.029, .012]], K['yellow'], 'plastic', 28); m.turned([[.022, .005], [.022, .022], [.019, .026], [0, .027]], K['red'], 'plastic', 26)
    legend(m, 'FIRE', .088, .060, .013, 0xffd9d0)
def launch_key(m, k, name):
    """One of the two locks that release a nuclear missile, .24 x .13 m, its y looks out of the panel: a display that says what is wanted, a lamp, and under a striped cover the lock with its key in a clip beside it.
    Key and cover move (src/dev/aboard/keybox.js); what the movement needs is written down with them in the boat's metres"""
    far = lambda p: (m.M @ np.asarray(p, float) + m.T).tolist(); ways = {a: unit(m.M @ np.asarray(v, float)).tolist() for a, v in (('right', (1, 0, 0)), ('up', (0, 1, 0)), ('near', (0, 0, 1)))}
    m.box(.244, .010, .134, 0x2b3033, 'paint', r=.004, at=(0, .002, 0)); screws(m, [], z=0) if False else None
    for x in (-.114, .114):
        for z in (-.059, .059): m.turned([[.0045, 0], [.0045, .002], [.0018, .0028], [0, .0028]], K['steel'], 'steel', 8, at=(x, .007, z))
    with m.push((-.055, .007, -.012), UP): m.box(.112, .074, .010, K['bezel'], 'plastic', r=.003, at=(0, 0, .002)); m.screen(f'keys.{k}', .102, .064, at=(0, 0, .0073))
    with m.push((-.055, .0072, .046), UP): m.word(name, .0105, ink=0xe8e8e0)
    # the well of the lock: a red field with a raised steel collar, the two positions of the key, the clip the key lives in
    m.box(.096, .003, .112, K['red'], 'paint', r=.002, at=(.062, .008, 0)); m.box(.082, .0016, .098, 0x1c2022, 'plastic', r=.001, at=(.062, .0098, 0))
    lock, rest = (.041, .0106, .006), (.088, .0165, .018)
    with m.push(lock): m.turned([[.0185, 0], [.0185, .005], [.0165, .0075], [.0125, .0075], [.0118, .006], [0, .006]], K['steel'], 'steel', 32); m.box(.0028, .0012, .0125, 0x050607, 'plastic', r=0, at=(0, .0064, 0)); m.box(.0022, .0004, .006, 0xf0f0e8, 'plastic', r=0, at=(0, .0078, -.0145))
    for t, x, z in (('SAFE', .041, -.0225), ('RELEASE', .0735, -.0215)):
        with m.push((x, .0108, z), UP): m.word(t, .0068, ink=0xf4f4ea)
    with m.push((.047, .0108, .041), UP): m.word('TWO KEYS', .0075, ink=0xffd76a)
    for z in (.006, .020): m.box(.013, .0055, .004, 0x5a6266, 'plastic', r=.0008, at=(rest[0], .0125, z))
    with m.mover(f'key.{k}', rest, (0, 1, 0), lock=far(lock), **ways): # lies along z, its tip away from the hand
        with m.push(rest):
            brass = 0xd9b45c; m.box(.0022, .0068, .030, brass, 'steel', r=.0003, at=(0, 0, -.015)); [m.box(.0024, .0022, .0026, brass, 'steel', r=.0002, at=(0, -.0040, -.010 - j * .0052)) for j in range(4)]
            with m.push((0, 0, .002), ('x', np.pi / 2)): m.turned([[0, 0], [.0052, 0], [.0052, .004], [0, .004]], brass, 'steel', 16)
            with m.push((0, 0, .0145), ('z', np.pi / 2)): o = [(np.cos(a) * .0125, np.sin(a) * .0105) for a in np.linspace(0, 2 * np.pi, 25)[:-1]]; m.plate([(x, z) for x, z in o], .0032, [0xb3261e, 0x1f5f9e][k == 'b'], 'plastic', at=(0, -.0016, 0), plane='xz')
    with m.mover(f'keycover.{k}', (.110, .0125, 0), (0, 0, 1), lid=-1.9, up=ways['up']): # hinged on the right, clear enough to see that the key is there
        for z in (-.0535, .0535): m.box(.094, .030, .003, K['red'], 'plastic', r=.001, at=(.063, .026, z))
        m.box(.003, .030, .110, K['red'], 'plastic', r=.001, at=(.0165, .026, 0)); m.box(.003, .030, .110, K['red'], 'plastic', r=.001, at=(.1095, .026, 0))
        m.box(.094, .003, .110, 0x16181a, 'plastic', r=.0008, at=(.063, .0420, 0)); m.box(.090, .002, .106, K['red'], 'plastic', r=.0005, at=(.063, .0398, 0))
        for j in range(-4, 5): # slanting stripes, cut off at both sides
            q = [(.008 + j * .0270 + a, b) for a, b in ((0, .0542), (.0135, .0542), (.1219, -.0542), (.1084, -.0542))]
            for side, lim in ((1, .0172), (-1, .1088)):
                cut = []
                for (x0, y0), (x1, y1) in zip(q, q[1:] + q[:1]):
                    i0, i1 = side * (x0 - lim) >= 0, side * (x1 - lim) >= 0; cut += [(x0, y0)] if i0 else []
                    if i0 != i1: k = (lim - x0) / (x1 - x0); cut.append((lim, y0 + k * (y1 - y0)))
                q = cut
            if len(q) > 2: m.plate(q, .0005, 0xb98a08, 'plastic', at=(0, .0434, 0), plane='xz')
        m.box(.014, .005, .030, K['red'], 'plastic', r=.001, at=(.012, .040, 0))
def strip_missile(m):
    with m.push((-.008, .003, .002)): launch_key(m, 'b', 'WEAPONS KEY')
def strip_defence(m):
    with m.push((-.085, 0, .006)): m.turned([[.040, .005], [.040, .008], [.034, .009]], K['yellow'], 'plastic', 30); m.turned([[.012, .005], [.012, .022], [.030, .024], [.031, .034], [.024, .041], [0, .044]], K['red'], 'plastic', 30)
    legend(m, 'DECOYS NOW', -.085, .058, .0095, 0xffe7c0)
    with m.push((.0, 0, .002)): m.turned([[.026, .005], [.026, .010], [0, .010]], K['trim'], 'steel', 26); m.box(.012, .018, .044, K['dark'], 'plastic', r=.004, at=(0, .018, 0))
    for t, a in (('OFF', -.9), ('HAND', 0), ('AUTO', .9)): legend(m, t, np.sin(a) * .047, .002 - np.cos(a) * .042, .008)
    for k in range(6):
        with m.push((.073 + (k % 2) * .036, .005, -.036 + (k // 2) * .036)): push(m, lit=[0x59e08a, 0x59e08a, 0xffb340, 0x59e08a, None, 0x7fd8ff][k], w=.024)
def strip_damage(m):
    for k, (t, c) in enumerate((('FIRE', 0x5a1a14), ('FLOOD', 0x5a1a14), ('LEAK', 0x4a3a12), ('SMOKE', 0x4a3a12), ('AIR', 0x184030), ('POWER', 0x184030), ('PUMPS', 0x184030), ('DOORS', 0x4a3a12))):
        x, z = -.102 + (k % 4) * .068, -.040 + (k // 4) * .038; m.box(.062, .006, .032, c, 'plastic', r=.002, at=(x, .006, z)); m.push((x, .0094, z), UP); m.word(t, .011, ink=0xffffff if k > 3 else 0xd8b0a8); m.pop()
    for k in range(5):
        with m.push((-.105 + k * .034, .005, .050)): toggle(m, up=k % 2 == 0)
    with m.push((.095, .005, .047)): push(m, K['red'], .026)
def top_printer(m):
    m.box(.26, .075, .19, K['grey'], 'plastic', r=.012, at=(.54, .042, -.10)); m.box(.20, .006, .03, K['dark'], 'plastic', r=.002, at=(.54, .0805, -.07)); a = np.linspace(0, 1.9, 9); q = np.stack([.0 * a, .081 + .055 * np.sin(a), -.07 - .055 * (1 - np.cos(a))], -1)
    for i in range(8):
        u, v = q[i], q[i + 1]; n = unit(np.cross([1., 0, 0], v - u)); [m.add(np.array([[.455, *u[1:]], [.625, *u[1:]], [.625, *v[1:]], [.455, *v[1:]]]), np.repeat([g * n], 4, 0), [[0, i * .013], [.17, i * .013], [.17, i * .013 + .013], [0, i * .013 + .013]], np.array([[0, 1, 2], [0, 2, 3]])[:, ::g], K['paper'], 'cloth') for g in (1, -1)]
    m.dot(0x59e08a, .003, at=(.44, .055, -.0045))
def top_chart(m):
    with m.push((.47, .0015, -.075), ('y', .10)):
        m.box(.50, .0015, .25, 0xd9d4c0, 'cloth', r=0); 
        for k in range(1, 8): m.box(.0008, .0004, .25, 0x8fa9b5, 'cloth', r=0, at=(-.25 + k * .0625, .0013, 0))
        for k in range(1, 4): m.box(.50, .0004, .0008, 0x8fa9b5, 'cloth', r=0, at=(0, .0014, -.125 + k * .0625))
        t = np.linspace(0, 2 * np.pi, 26); m.pipe(np.stack([.10 + .055 * np.cos(t) * (1 + .25 * np.sin(3 * t)), 0 * t + .0016, .01 + .05 * np.sin(t) * (1 + .2 * np.cos(2 * t))], -1), .0009, 0x6a5a3a, 'cloth', 4, step=1); m.pipe([[-.22, .0012, .09], [-.05, .0012, .02], [.02, .0012, -.06], [.18, .0012, -.1]], .0009, 0x1d3f8a, 'cloth', 4, step=1)
        for z in (0, .038): m.box(.30, .004, .026, 0x2f3437, 'plastic', r=.001, at=(-.07, .003, .045 + z))
        for x in (-.15, .0): m.box(.012, .002, .055, K['brass'], 'steel', r=.0005, at=(x, .006, .064))
        for g in (-1, 1): m.pipe([[.16, .006, -.03], [.16 + g * .022, .003, .075]], .0022, K['brass'], 'steel', 6)
        m.pipe([[-.2, .005, -.07], [-.05, .005, -.045]], .0035, K['yellow'], 'gloss', 6)
def top_sticks(m):
    with m.push((.50, 0, -.10)):
        m.box(.22, .03, .17, K['graphite'], r=.010, at=(0, .015, 0)); m.turned([[.034, .03], [.030, .036], [.033, .042], [.024, .048], [.026, .054], [.014, .062], [0, .062]], K['dark'], 'rubber', 22, at=(-.045, 0, 0))
        with m.push((-.045, .055, 0), ('x', -.10)): m.turned([[.006, 0], [.006, .05], [.016, .06], [.018, .10], [.016, .135], [.010, .145], [0, .147]], K['dark'], 'plastic', 16); m.rod(.005, .006, K['red'], 'plastic', 12, at=(.004, .144, -.004)); m.box(.008, .016, .01, K['red'], 'plastic', r=.003, at=(0, .11, -.018))
        m.box(.018, .004, .11, K['dark'], 'plastic', r=.001, at=(.06, .031, 0)); m.box(.006, .045, .008, K['steel'], 'steel', r=.001, at=(.06, .05, .015)); m.box(.034, .018, .018, K['yellow'], 'plastic', r=.005, at=(.06, .078, .015))
        with m.push((.0, .0306, .068), UP): m.word('SEASCAN', .011, ink=0xd8dcd8)
def top_phone(m):
    with m.push((.56, .004, -.10), ('x', -np.pi / 2)): phone(m, cord=False)
STRIP = dict(sonar=strip_sonar, flank=strip_sonar, tracks=strip_keys, torpedoes=strip_torpedo, missiles=strip_missile, defence=strip_defence, damage=strip_damage)
TOP = dict(log=top_printer, chart=top_chart, drones=top_sticks, radio=top_phone)
def desk(m, id, name, clutter=0):
    """One watch station: 1.66 m wide, front edge at z 0, going to z -1.2, four displays. Its floor is y 0, somebody sits at z +.43 and looks at -z"""
    W, C = 1.66, K['cheek']; g = K['graphite']
    side_ = [(.0, .70), (.02, .73), (.0, .765), (-.36, .80), (-.44, .98), (-.50, 1.0), (-.44, 1.5), (-.18, 1.555), (-.10, 1.60), (-.24, 2.0), (-.62, 2.02), (-1.2, 1.55), (-1.2, .0), (-.34, .0), (-.34, .52), (-.16, .69)]
    for s in (-1, 1): m.plate([(a, b) for a, b in side_], .026, C, plane='zy', at=(s * (W / 2 - .013) - .013, 0, 0))
    # below the top: two cabinets with doors, between them room for the knees and a plate with slots
    for s in (-1, 1): 
        m.box(.40, .56, .80, g, r=.008, at=(s * .60, .39, -.76), skip='X' if s > 0 else 'x'); m.box(.41, .1, .74, K['dark'], at=(s * .60, .05, -.79))
        with m.push((s * .60, .40, -.36)):
            m.box(.36, .5, .014, 0x33393d, r=.004); [m.box(.25, .008, .004, K['dark'], 'plastic', r=.001, at=(0, -.2 + k * .018, .008)) for k in range(7)]; m.box(.09, .018, .02, K['steel'], 'steel', r=.004, at=(0, .17, .014)); m.word(f'{name.split(" ")[0].upper()} {"A" if s < 0 else "B"}', .014, at=(0, .215, .0076), ink=0xa8b0b2); screws(m, [(x, y) for x in (-.165, .165) for y in (-.235, .235)], z=.007)
    m.box(.80, .70, .02, 0x24282b, r=.003, at=(0, .35, -1.0)); [m.box(.5, .01, .006, K['dark'], 'plastic', r=.001, at=(0, .42 + k * .022, -.988)) for k in range(8)]; m.pipe([[-.38, .13, -.62], [.38, .13, -.62]], .016, K['steel'], 'steel', 8) # foot rail
    for k, x in enumerate((-.3, -.24, .2, .27)): m.pipe([[x, .7, -.93], [x + .02, .45, -.96], [x * .8, .2, -.95], [x * .9, .02, -.97]], .008 + .003 * (k % 2), K['cable'], 'rubber', 6, bend=.1)
    # the top: a padded front edge, a flat part, and a sloping strip with keys below the displays
    m.cell = .05; m.sweep([[0, .7], [.02, .7], [.03, .715], [.03, .735], [.0, .757], [-.05, .764], [-.05, .70]], [[-W / 2 + .026, 0, 0], [W / 2 - .026, 0, 0]] if False else np.stack([np.linspace(-W / 2 + .027, W / 2 - .027, 33), np.zeros(33), np.zeros(33)], -1), K['pad'], 'vinyl')
    m.grid((-W / 2 + .026, .7637, -.0465), (W - .052, 0, 0), (0, .0333, -.3535), K['top'], 'plastic'); m.grid((-W / 2 + .026, .797, -.40), (W - .052, 0, 0), (0, .165, -.09), 0x32373b); m.box(W - .052, .2, .012, g, r=.002, at=(0, .864, -.5));  m.box(W - .052, .06, .444, g, at=(0, .735, -.282), skip='Y'); m.cell = .14
    tilt = ('x', -np.arctan2(.033, .35))
    with m.push((-.02 if clutter % 3 else -.10, .7725, -.155), ('x', np.arctan2(.033, .35))): keyboard(m)
    slope = np.arctan2(.165, .09); ax = ('x', np.pi / 2 - (np.pi / 2 - slope) - 0) # lies in the strip: its y looks out of it
    with m.push((0, .797 + .0825, -.445), ('x', slope)):
        for s in (-1, 1): # a small touch panel and a row of controls on either side
            with m.push((s * .27, .001, 0), UP): m.box(.27, .125, .012, K['bezel'], 'plastic', r=.004, at=(0, 0, .004)); m.screen(f'{id}.touch{0 if s < 0 else 1}', .245, .10, at=(0, 0, .0112))
            if s > 0 and id in STRIP: continue # this side belongs to the work of the desk
            for k in range(6):
                with m.push((s * (.45 + (k % 3) * .034), .002, -.03 + (k // 3) * .034)): push(m, lit=[0x59e08a, 0xffb340, 0x7fd8ff, 0x59e08a, 0xff5a45, 0x59e08a][(k + clutter) % 6] if (k * 7 + clutter) % 4 else None)
            for k in range(3):
                with m.push((s * (.575 + k * .05), .001, -.032)): toggle(m, guard=(k + clutter) % 4 == 0, up=(k + clutter) % 2 == 0)
            for k in range(3):
                with m.push((s * (.575 + k * .05), .001, .035)): knob(m, .013, turn=k * 1.1 + clutter)
            for q, t in ((.42, 'LAMPS'), (.6, 'AUDIO')):
                with m.push((s * (.485 if q < .5 else .625), .0012, .0)): 
                    with m.push((0, 0, 0), UP): m.word(t, .0085, ink=0xc9ced0)
        if id in STRIP:
            with m.push((.565, 0, 0)): m.box(.285, .006, .158, 0x3b4144, r=.003, at=(0, .002, 0)); STRIP[id](m)
        for k in range(5):
            with m.push((-.08 + k * .04, .001, 0)): push(m, 0x2c3033, .024, [0x59e08a, None, 0xffb340, None, 0x7fd8ff][k])
    # displays: two beside each other, two above them that lean over
    with m.push((0, 1.255, -.475), ('x', .06)): [None for s in (-1, 1) if m.push((s * .403, 0, 0)) and (monitor(m, f'{id}.low{0 if s < 0 else 1}', .80, .50) or m.pop())]
    with m.push((0, 1.762, -.205), ('x', .36)): [None for s in (-1, 1) if m.push((s * .403, 0, 0)) and (monitor(m, f'{id}.high{0 if s < 0 else 1}', .80, .42) or m.pop())]
    m.box(W - .052, .5, .05, 0x24282b, at=(0, 1.25, -.60)); m.box(W - .052, .42, .05, 0x24282b, at=(0, 1.78, -.335), ) if False else None; m.box(W - .052, .012, .36, g, at=(0, 1.99, -.43)); m.box(W - .052, .012, .3, 0x24282b, at=(0, 1.535, -.36))
    for k in range(12): m.box(.05, .004, .2, K['dark'], 'plastic', r=.001, at=(-.6 + k * .11, 1.998, -.45))
    with m.push((0, 2.0, -.3)): m.box(.26, .085, .12, K['graphite'], r=.01, at=(0, .045, .0)); m.box(.2, .055, .004, K['dark'], 'grille', r=.001, at=(-.0, .045, .062)); m.word(name.upper(), .026, at=(0, -.035, .115), ink=0xd8dcd8) if False else None
    with m.push((0, 1.545, -.118), ('x', .15)): m.box(.42, .032, .006, 0x101214, 'plastic', r=.002); m.word(name.upper(), .02, at=(0, 0, .0036), ink=0xd8dcd8)
    for k in range(7): x = -.6 + k * .2; m.pipe([[x, 1.95, -.52], [x + .02, 2.07, -.6], [x * .9, 2.14, -.75], [x * .9, 2.0, -1.02]], .009 + .004 * (k % 3), [K['cable'], 0x2c3a44, 0x3c3f3f][k % 3], 'rubber', 6, bend=.12)
    if id in TOP:
        with m.push((0, .7725, -.155), ('x', np.arctan2(.033, .35))): TOP[id](m)
    # headset on its hook, and what people leave lying about
    with m.push((.80 if clutter % 2 else -.80, 1.50, -.10)): headset(m)
    c = clutter
    if c % 3 == 0: m.merge(_one(mug, [K['white'], 0x2c4a6a, 0x7a2420, 0x2b2d2e][c % 4]), (-.66, .7655, -.09), ('y', 1.0 + c))
    if c % 3 == 1 and id not in TOP: m.merge(_one(clipboard), (.56, .7786, -.2), ('y', -.25), ('x', np.arctan2(.033, .35)))
    if c % 3 == 2: m.merge(_one(bottle), (.76, .7655, -.07)); m.merge(_one(clipboard), (-.55, .7786, -.2), ('y', .3), ('x', np.arctan2(.033, .35)))
    if c % 4 == 1: # a note stuck to the frame
        with m.push((-.02, 1.0, -.455), ('x', .1)): m.box(.075, .075, .0006, 0xd9c65a, 'plastic', r=0); m.word('CHECK 0400', .010, at=(0, .01, .0006), ink=0x2a2a2a)
def _one(f, *a, **k): m = Room(); f(m, *a, **k); return m

def helm(m):
    """Two pilots side by side at the bow end, each with two touch displays, a stick and pedals; between them the throttle and the emergency blow. Front edge at z 0, looks at -z, floor y 0"""
    W, g = 1.9, K['graphite']
    side_ = [(0, .66), (.0, .70), (-.18, .74), (-.42, 1.02), (-.46, 1.05), (-.70, 1.05), (-.70, 0), (-.40, 0), (-.40, .50), (-.10, .64)]
    for x in (-W / 2, -.115, .09, W / 2 - .025): m.plate(side_, .025, K['cheek'], plane='zy', at=(x, 0, 0))
    m.box(W - .006, .02, .254, g, at=(0, 1.05, -.58)); m.box(W - .006, 1.0, .026, 0x24282b, at=(0, .52, -.70)); m.cell = .05
    for s in (-1, 1):
        x = s * .52; w = .79; m.grid((x - w / 2, .70, 0), (w, 0, 0), (0, .04, -.18), K['top'], 'plastic'); m.grid((x - w / 2, .74, -.18), (w, 0, 0), (0, .28, -.24), 0x2c3135); m.box(w, .08, .3, g, at=(x, .66, -.16), skip='Y')
        with m.push((x, .88, -.298), ('x', -np.pi / 2 + np.arctan2(.28, .24) - 0)): pass
        with m.push((x, .886, -.302), ('x', -(np.pi / 2 - np.arctan2(.28, .24)))): [None for q in (-1, 1) if m.push((q * .196, 0, .02)) and (monitor(m, f'helm.{"p" if s < 0 else "s"}{0 if q < 0 else 1}', .385, .30, .03, buttons=False, handles=False) or m.pop())]
        with m.push((x, .717, -.085), ('x', np.arctan2(.04, .18))):
            for k in range(9): 
                with m.push((-.3 + k * .045, .0, -.03)): push(m, 0x2c3033, .022, [0x59e08a, 0x7fd8ff, 0xffb340][k % 3] if k % 2 else None)
            with m.push((.27, .0, 0)): trackball(m, .024)
        with m.push((x - s * .30, .715, -.02)): # the stick: gaiter, column, grip with buttons
            m.box(.12, .03, .13, K['dark'], 'plastic', r=.008, at=(0, .012, 0)); m.turned([[.046, .026], [.04, .04], [.043, .046], [.032, .058], [.034, .064], [.02, .08], [.014, .085]], K['dark'], 'rubber', 16); m.rod(.012, .06, K['steel'], n=10, at=(0, .08, 0)); m.soft(.045, .13, .05, K['dark'], 'plastic', 3, 7, at=(0, .185, .004)); m.soft(.05, .04, .055, K['dark'], 'plastic', 3, 6, at=(0, .245, -.006)); m.rod(.007, .008, K['red'], 'plastic', 8, at=(0, .262, -.01)); m.box(.012, .02, .012, K['grey'], 'plastic', at=(0, .235, -.032))
        for q in (-.1, .1): # pedals
            with m.push((x + q, .12, -.42), ('x', .6)): m.box(.11, .015, .24, K['steel'], 'tread', r=.004); m.box(.02, .02, .12, K['graphite'], at=(0, -.02, -.06))
        m.pipe([[x - .33, 1.075, -.47], [x - .33, 1.11, -.47], [x + .33, 1.11, -.47], [x + .33, 1.075, -.47]], .011, K['trim'], 'steel', 8, bend=.03)
    m.cell = .14; m.box(.18, .68, .52, g, at=(0, .34, .1)); m.box(.2, .02, .58, K['top'], 'plastic', at=(0, .69, .1)) # between the seats: throttle, blow levers
    with m.push((-.035, .70, .02)): m.box(.055, .012, .2, K['dark'], 'plastic', at=(0, .006, 0)); m.pipe([[0, .0, -.02], [0, .1, -.05]], .008, K['steel'], 'steel', 8); m.soft(.05, .045, .035, K['dark'], 'plastic', 4, 6, at=(0, .115, -.055)); [m.box(.012, .001, .002, K['white'], 'plastic', r=0, at=(.037, .001, -.09 + k * .02)) for k in range(10)]
    for s in (-1, 1):
        with m.push((s * .045, .70, .24)): m.box(.07, .012, .1, K['yellow'], 'plastic', at=(0, .006, 0)); m.pipe([[0, .01, .0], [0, .09, .03]], .007, K['steel'], 'steel', 8); m.soft(.045, .035, .035, K['red'], 'plastic', 3, 6, at=(0, .1, .034))
    with m.push((.05, .70, -.02)): [m.merge(_one(knob, .013, turn=k), (0, 0, -.05 + k * .045)) for k in range(3)]
    with m.push((0, .702, .305), UP): m.word('EMERGENCY BLOW', .014, ink=0x151515, back=0xd2a01c)
    m.cell = .05; m.grid((-.09, .732, -.18), (.18, 0, 0), (0, .28, -.24), 0x2c3135); m.grid((-.09, .692, 0), (.18, 0, 0), (0, .04, -.18), K['top'], 'plastic') # lies a little below the edges of the plates at both sides; m.cell = .14
    with m.push((0, .88, -.30), ('x', -(np.pi / 2 - np.arctan2(.28, .24)))): [(m.push((0, y, .004)), gauge(m, .042, turn=t, name=n), m.pop()) for y, t, n in ((.09, .35, 'DEPTH'), (-.01, .7, 'HP AIR'), (-.11, .5, 'TRIM'))]

def table(m):
    """The tactical table: 1.15 x 2.2 m, 0.95 m high, a display as large as its top, a rail all round. Round its middle on the floor"""
    L, W, H = 2.2, 1.15, .95; g = K['graphite']
    m.box(1.0, .006, 2.05, K['bezel'], r=.002, at=(0, .9075, 0)) # a frame round the glass, so that nobody looks past it to the floor
    m.box(.66, .09, 1.5, K['dark'], at=(0, .045, 0)); m.box(.72, .60, 1.56, g, r=.02, at=(0, .39, 0))
    for s in (-1, 1): # doors, slots, cable gland, a step for the foot
        for k in range(3):
            with m.push((s * .36, .40, -.5 + k * .5), ('y', s * np.pi / 2)): m.box(.44, .5, .012, K['cheek'], r=.005); [m.box(.3, .008, .004, K['dark'], 'plastic', r=.001, at=(0, -.19 + j * .018, .007)) for j in range(6)]; m.box(.08, .018, .018, K['steel'], 'steel', r=.004, at=(0, .19, .012)); screws(m, [(x, y) for x in (-.2, .2) for y in (-.23, .23)], .0045, z=.006)
        m.pipe([[s * .35, .15, -.7], [s * .40, .15, -.7], [s * .40, .15, .7], [s * .35, .15, .7]], .015, K['steel'], 'steel', 8, bend=.03); [m.box(.05, .02, .02, K['steel'], 'steel', at=(s * .38, .15, z)) for z in (-.6, 0, .6)]
    o = lambda w, l, r: np.array([[a, b] for a, b in rounded(w, l, r, 6)]); ring = lambda w, l, r, y: np.concatenate([np.stack([o(w, l, r)[:, 0], np.full(28, y), -o(w, l, r)[:, 1]], -1), [[o(w, l, r)[0, 0], y, -o(w, l, r)[0, 1]]]])
    # the housing flares out from the cabinet to the top
    a, b = ring(.72, 1.56, .04, .69), ring(1.05, 2.10, .07, .80); n = len(a); P = np.stack([a, b], 1); t = unit(np.gradient(a, axis=0)); N = unit(np.cross(unit(b - a), t)); N *= np.sign((N * (a * [1, 0, 1])).sum(-1, keepdims=True)); i = np.arange(2 * n).reshape(n, 2); q = np.stack([i[:-1, 0], i[1:, 0], i[1:, 1], i[:-1, 1]], -1); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); X = P.reshape(-1, 3); f = f if np.dot(np.cross(X[f[0, 1]] - X[f[0, 0]], X[f[0, 2]] - X[f[0, 0]]), N[0]) > 0 else f[:, ::-1]; ln = np.append(0, np.cumsum(np.linalg.norm(np.diff(b, axis=0), axis=1))); m.add(P, np.repeat(N[:, None], 2, 1), np.stack([np.repeat(ln[:, None], 2, 1), P[..., 1] * 2.5], -1), f, 0x23272a, 'paint')
    m.cell = .06
    prof = [[.0, .80], [.0, .915], [-.012, .93], [-.062, .93], [-.066, .926], [-.066, .912]]
    path = ring(1.05, 2.10, .07, 0); m.sweep([[-x, y] for x, y in prof[::-1]], path, K['cheek'], closed=False)
    m.sweep([[.001, .84], [.004, .84], [.004, .846], [.001, .846]], path, 0x6fd6e8, 'gloss') if False else None
    m.cell = .14; ry, rw = .905, ring(1.115, 2.165, .10, .905); m.pipe(rw, .017, 0x9aa1a0, 'paint', 10, closed=True, step=.12) # the rail one holds on to when the boat leans
    for x, z in [(s * .54, q) for s in (-1, 1) for q in (-.85, -.28, .28, .85)] + [(q, s * 1.065) for s in (-1, 1) for q in (-.3, .3)]: m.box(.045 if abs(x) > .5 else .02, .02, .02 if abs(x) > .5 else .045, K['trim'], 'steel', r=.003, at=(x, .905, z))
    with m.push((0, .9135, 0), UP): m.screen('table', .918, 1.968); 
    for s in (-1, 1): # small panels in the flank, below the rail
        for z in (-.6, .1, .75):
            with m.push((s * .526, .865, z), ('y', s * np.pi / 2)): m.box(.26, .06, .008, K['dark'], 'plastic', r=.003); [m.box(.02, .02, .006, [K['key'], K['key'], K['grey'], K['amber']][k % 4], 'plastic', r=.002, at=(-.1 + k * .028, 0, .006)) for k in range(8)]; m.dot(0x59e08a, .003, at=(.12, .012, .0045))
def table_key(m):
    """The command key, on a bracket at the after end of the table, to the right of whoever works there. Zero as the table's"""
    m.box(.262, .050, .150, K['graphite'], 'paint', r=.006, at=(.37, .895, 1.176)); m.box(.262, .012, .156, K['cheek'], 'paint', r=.004, at=(.37, .918, 1.176))
    for x in (.28, .46): m.box(.022, .05, .10, K['graphite'], r=.003, at=(x, .868, 1.10)); m.pipe([[x, .875, 1.13], [x, .80, 1.05]], .009, K['steel'], 'steel', 8)
    m.pipe([[.37, .872, 1.18], [.37, .80, 1.17], [.37, .70, 1.02], [.34, .62, .80]], .009, K['cable'], 'rubber', 8, bend=.05)
    with m.push((.37, .922, 1.176)): launch_key(m, 'a', 'COMMAND KEY')
def instruments(m, w, h, name, kind):
    """The panels beside the helm, front at +z, zero at the floor: 'port' instruments, 'star' ballast and air"""
    d = .6; m.box(w, h, d, K['cheek'], r=.012, at=(0, h / 2, -d / 2)); m.box(w - .04, .08, .02, K['dark'], at=(0, .06, .004)); m.box(w - .06, h * .36, .014, 0x33393d, r=.005, at=(0, h * .27, .006)); [m.box(.6, .009, .005, K['dark'], 'plastic', r=.001, at=(-.5 + (k // 8) * 1.0, h * .16 + (k % 8) * .022, .014)) for k in range(16)]; m.box(w - .06, h * .47, .014, 0x2b3034, r=.005, at=(0, h * .73, .006)); m.word(name, .035, at=(0, h * .945, .0135), ink=0xd8dcd8)
    if kind == 'port':
        for k, t in enumerate(('port.0', 'port.1')):
            with m.push((-.58 + k * .72, 1.32, .02)): monitor(m, t, .68, .44, .03, handles=False)
        for k in range(6):
            with m.push((.66 + (k % 2) * .22, 1.47 - (k // 2) * .2, .014)): gauge(m, .075, turn=[.4, .7, .3, .55, .62, .2][k], name=['DEPTH', 'SPEED', 'KEEL', 'TEMP', 'SALT', 'ICE'][k])
        with m.push((.0, .9, .014)): [m.merge(_one(push, 0x2c3033, .024, [0x59e08a, None, 0xffb340][k % 3]), (-.8 + k * .06, 0, 0), ('x', np.pi / 2)) for k in range(18)]
    else:
        for r in range(2): # the board of the hull openings: a green bar for shut, a red ring for open
            for k in range(14):
                with m.push((-.80 + k * .075, 1.50 - r * .1, .013)): m.box(.055, .06, .008, K['dark'], 'plastic', r=.003); m.dot(0x59e08a, .011, at=(0, .006, .0045)); m.word(['HATCH', 'VENT', 'FLOOD', 'INDUCT', 'TUBE'][(k + r) % 5], .0075, at=(0, -.02, .0045), ink=0xb9c0c0)
        for k in range(8):
            with m.push((-.78 + k * .13, 1.18, .014), ('x', np.pi / 2)): wheel(m, .045, [K['red'], K['blue'], K['green'], K['grey']][k % 4]); m.rod(.012, .04, K['steel'], n=8, at=(0, -.045, 0))
        for k in range(8):
            with m.push((-.78 + k * .13, 1.30, .0135)): m.word(f'MBT {k // 2 + 1}{"PS"[k % 2]}', .013, ink=0xd0d4d4)
        for k in range(6):
            with m.push((.46 + (k % 3) * .2, 1.48 - (k // 3) * .2, .014)): gauge(m, .08, turn=[.8, .78, .82, .4, .5, .3][k], name=['BANK 1', 'BANK 2', 'BANK 3', 'TRIM F', 'TRIM A', 'HYD'][k])
        with m.push((.0, .93, .014)): [m.merge(_one(toggle, guard=k % 3 == 0), (-.8 + k * .09, 0, 0), ('x', np.pi / 2)) for k in range(19)]
    m.pipe([[-w / 2 + .08, .82, .02], [-w / 2 + .08, .82, .07], [w / 2 - .08, .82, .07], [w / 2 - .08, .82, .02]], .013, K['trim'], 'steel', 8, bend=.03)

def overhead(m, frames, lights):
    y = lambda h: D + h; za, zb = Z0 + .02, Z1 - .02; mid = lambda k: (frames[k] + frames[k + 1]) / 2
    # Air: one large square duct to port with outlets, a round one to starboard
    duct = 0xc2c9bf; m.box(.36, .24, zb - za, duct, r=.012, at=(-.80, y(2.36), (za + zb) / 2)); 
    for z in np.arange(za + .6, zb, 1.22): m.box(.41, .29, .012, duct, r=.002, at=(-.80, y(2.36), z - .008)); m.box(.41, .29, .012, duct, r=.002, at=(-.80, y(2.36), z + .008)); m.pipe([[-1.005, y(2.5), z + .3], [-1.005, y(2.225), z + .3], [-.595, y(2.225), z + .3], [-.595, y(2.5), z + .3]], .007, K['steel'], 'steel', 5, bend=.02); [m.hold((x, y(2.502), z + .3), (0, 1, 0), .9, .007) for x in (-1.005, -.595)]
    for z in np.arange(za + 1.2, zb - .5, 2.44):
        with m.push((-.80, y(2.24), z), ('x', np.pi)): m.box(.30, .035, .30, K['white'], r=.004, at=(0, .015, 0)); [m.box(.26, .006, .022, K['trim'], 'steel', r=.002, at=(0, .036, -.11 + k * .037)) for k in range(7)]; m.box(.26, .003, .26, K['dark'], at=(0, .0325, 0))
    m.pipe([[1.02, y(2.40), za], [1.02, y(2.40), zb]], .10, 0xb9c2b8, 'lagging', 18); [m.pipe([[1.02, y(2.40), z - .02], [1.02, y(2.40), z + .02]], .106, K['steel'], 'steel', 18) for z in np.arange(za + .5, zb, 1.1)]
    # Pipes: [x, height, radius, colour, name, valves at]
    PIPES = [(-.18, 2.50, .035, K['pale'], 'TRIM', (-21.2,)), (-.06, 2.51, .022, K['blue'], 'LP AIR', (-20.9, -14.8)), (.06, 2.50, .045, K['green'], 'AUX SEA WATER', (-22.6, -16.1)), (.22, 2.51, .026, K['pale'], 'CHILL WTR', ()), (.31, 2.51, .026, K['pale'], 'CHILL WTR', ()), (.46, 2.49, .03, K['red'], 'FIRE MAIN', (-17.3,)), (.62, 2.48, .02, K['blue'], 'HP AIR', ()), (.70, 2.48, .02, K['blue'], 'HP AIR', ()), (1.24, 2.33, .03, K['pale'], 'HYD SUPPLY', (-20.2,)), (1.33, 2.31, .02, K['pale'], 'HYD RETURN', ()), (-1.03, 2.36, .032, K['pale'], 'DRAIN', (-15.4,)), (-1.14, 2.33, .02, K['brass'], 'OXYGEN', ()), (-1.24, 2.31, .026, K['pale'], 'POTABLE', (-21.9,)), (2.12, 1.98, .028, 0x717c76, 'REFRIG', ()), (-2.12, 1.98, .028, 0x717c76, 'REFRIG', ())]
    # those that would cross the hatch to the sail go round it, each in its turn so that they keep their distance: {x: [where to, height there, turn]}
    ROUND = {-.18: (.60, 2.315, 5), -.06: (.67, 2.315, 4), .46: (.785, 2.41, 0), .31: (.715, 2.41, 1), .22: (.655, 2.41, 2), .06: (.575, 2.41, 3)}; clear_ = lambda q, x: x not in ROUND or not -20.35 < q < -17.3
    for x, h, r, c, name, vs in PIPES:
        band = c; tone = K['pale'] if name not in ('HP AIR', 'OXYGEN', 'LP AIR') else K['steel']; ink_ = c in (K['red'], K['blue'], K['green']); kink = (.045, .09)[int(r > .025)] * (1 if x > 0 else -1) * (abs(x) < .8) * (x not in ROUND) # pipes are plain, what is in them is told by bands; each steps aside once
        zk = za + 3.0 + (abs(x) * 7.7) % 4.5; m.pipe([[x, y(h), za], [x, y(h), zk], [x + kink * .4, y(h) + .02, zk + .16], [x + kink * .4, y(h) + .02, zk + 1.05], [x, y(h), zk + 1.21], [x, y(h), zb]] if kink else [[x, y(h), za], [x, y(h), -20.25 + .08 * ROUND[x][2]], [x + .05, y(ROUND[x][1]), -20.10 + .08 * ROUND[x][2]], [ROUND[x][0], y(ROUND[x][1]), -19.76 + .08 * ROUND[x][2]], [ROUND[x][0], y(ROUND[x][1]), -18.06 - .08 * ROUND[x][2]], [x + .05, y(ROUND[x][1]), -17.72 - .08 * ROUND[x][2]], [x, y(h), -17.57 - .08 * ROUND[x][2]], [x, y(h), zb]] if x in ROUND else [[x, y(h), za], [x, y(h), zb]], r, tone, 'steel' if tone == K['steel'] else 'paint', 12 if r > .03 else 9, bend=.06, step=.18)
        if ink_ or name == 'OXYGEN': [m.pipe([[x, y(h), q], [x, y(h), q + w_]], r + .0012, band, 'paint', 12 if r > .03 else 9) for q0 in np.arange(za + .55, zb - .5, 1.7) for q, w_ in ((q0, .16), (q0 + .20, .04)) if clear_(q, x) and (x in ROUND or not zk - .3 < q < zk + 1.4)]
        for k, z in enumerate(np.arange(za + 1.0 + (abs(x) * 3.1) % 1, zb - .4, 2.9)): 
            if r > .028 and clear_(z, x):
                with m.push((x, y(h), z)): flange(m, r, tone)
        for z in vs:
            with m.push((x, y(h), z)): valve(m, r, tone, K['red'] if name != 'LP AIR' else K['blue'])
        for z in np.arange(za + 1.7 + (abs(x) * 5.3) % 1.2, zb, 3.4):
            if not clear_(z - .2, x) or not clear_(z + .2, x): continue
            with m.push((x, y(h) - r - .0012, z), ('x', np.pi / 2), ('z', np.pi / 2)): m.word(name + '  >', min(.026, r * .9), ink=0x15181a)
    for z in [q for q in frames if q + .15 < Z1]: # hangers across, on every frame
        for a, b, h in (((-1.34, -.62, 2.20), (.62, 1.42, 2.255)) if -19.65 < z + .11 < -18.15 else ((-1.34, -.30, 2.20), (-.26, 1.42, 2.255))): m.box(b - a, .022, .035, K['trim'], 'steel', r=.003, at=((a + b) / 2, y(h), z + .11)); [m.box(.02, max(.02, roof(x) - .02 - y(h)), .02, K['trim'], 'steel', r=.002, at=(x, (roof(x) - .02 + y(h)) / 2, z + .11)) for x in (a + .02, b - .02)]
    # Cable trays over the ways, full of cables that sag a little between the rungs
    rnd = np.random.default_rng(8)
    for s in (-1, 1):
        for x0, h, w, n in ((1.66, 2.27, .34, 11), (2.02, 2.10, .16, 5)):
            for q in (-1, 1): m.box(.012, .06, zb - za, K['trim'], 'steel', r=.002, at=(s * x0 + q * w / 2, y(h), (za + zb) / 2))
            for z in np.arange(za + .2, zb, .3): m.box(w, .008, .025, K['trim'], 'steel', r=.002, at=(s * x0, y(h) - .024, z))
            for layer in range(2):
                for k in range(n - layer * 3):
                    r = rnd.uniform(.008, .0145); x = s * x0 + (k - (n - layer * 3 - 1) / 2) * w / n * .95; zz = np.append(np.arange(za, zb - .05, .6), zb); px = x + np.cumsum(rnd.normal(0, .003, len(zz))) * .6; px = np.clip(px, x - .012, x + .012); py = y(h) - .012 + r + layer * .022 - .004 * (np.arange(len(zz)) % 2); m.pipe(np.stack([px, py, zz], -1), r, [0x3a3e41, 0x2c2f32, 0x4a5053, 0x5d6568, 0x7b8385, 0x6b2f27, 0x35506a][int(rnd.integers(7))], 'rubber', 6, step=1)
            for z in np.arange(za + .8, zb, 1.5): m.box(w * .95, .03, .012, K['dark'], 'plastic', r=.003, at=(s * x0, y(h) + .015, z))
    # Drops from the trays to the desks
    for s in (-1, 1):
        for k in range(14): z = za + 1.0 + k * .68; m.pipe([[s * 1.98, y(2.12), z], [s * 2.16, y(2.17), z + .05], [s * 2.36, y(2.10), z + .06], [s * 2.52, y(1.99), z + .08]], .010, K['cable'], 'rubber', 6, bend=.08); m.hold((s * 2.52, y(1.978), z + .08), (0, -1, 0), .9, .010, K['cable'], 'rubber')
    for x, z, red in lights:
        with m.push((x, y(2.075), z), ('z', np.sign(x) * .16 if x else 0)): light(m, 1.12, .28)
    # The hatch to the sail, dogged shut, and its ladder folded up beside it
    with m.push((0, y(2.555), -18.9), ('x', np.pi)): m.turned([[.56, 0], [.56, .07], [.50, .075], [.50, .035], [.44, .034], [.37, .033], [.30, .032], [.24, .031], [.20, .0305], [.16, .030], [.12, .030], [.07, .030], [0, .030]], K['white'], 'paint', 40); [m.box(.06, .03, .12, K['steel'], 'steel', at=(np.cos(a) * .5, .085, np.sin(a) * .5)) for a in np.arange(8) * np.pi / 4]; wheel_ = m.push((0, .1, 0)); wheel(m, .16, K['steel']); m.pop(); m.rod(.03, .1, K['steel'], n=12)
    for s in (-1, 1): m.box(.05, .11, .07, K['steel'], 'steel', r=.004, at=(s * .17, y(2.50), -18.36)); m.box(.07, .018, .05, K['steel'], 'steel', r=.004, at=(s * .17, y(2.452), -18.385)) # hooks that take the ladder
    X0 = .52; zl = (-17.0, -14.65); [m.box(.028, .065, zl[1] - zl[0], K['yellow'], 'paint', r=.005, at=(X0 + s * .17, y(2.205), sum(zl) / 2)) for s in (-1, 1)]; [m.pipe([[X0 - .17, y(2.205), q], [X0 + .17, y(2.205), q]], .012, K['steel'], 'steel', 8) for q in np.arange(zl[0] + .14, zl[1], .28)]; [m.box(.40, .010, .03, K['dark'], 'rubber', r=.003, at=(X0, y(2.167), q)) for q in (-16.7, -15.1)]; [m.hold((X0 + s * .205, y(2.18), q), (0, 1, 0), .6, .008, K['trim']) for q in (-16.7, -15.1) for s in (-1, 1)]
    m.box(.30, .05, .004, K['yellow'], 'plastic', r=.001, at=(X0, y(2.205), zl[1] + .004)); m.push((X0, y(2.205), zl[1] + .0068)); m.word('LADDER TO SAIL', .024, ink=0x15181a); m.pop()
    # Speakers, loose air manifolds with their quick couplings, sprinklers, junction boxes
    for k, z in enumerate((-22.4, -19.5, -16.6, -13.9)):
        for s in (-1, 1):
            with m.push((s * 1.36, y(2.14), z + s * .35), ('x', np.pi / 2)): m.box(.17, .17, .07, K['graphite'], r=.01); m.box(.13, .13, .004, K['dark'], 'grille', at=(0, 0, .036)) if (k + (s > 0)) % 2 else [m.rod(.018, .035, K['brass'], n=10, at=(-.05 + j * .05, 0, .0)) for j in range(0)]
    for z in (-21.35, -17.25, -14.4):
        for s in (-1, 1):
            air(m, s * .36, y(2.17), z)
    for z in (-22.8, -20.5, -17.0, -13.6): m.turned([[0, -.09], [.02, -.088], [.02, -.084], [.006, -.08], [.006, -.05], [.012, -.045], [.012, 0]], K['brass'], 'steel', 10, at=(.46, y(2.46), z))

def walls(m, boat, frames):
    z = Z0
    # On the bulkhead: boxes, a clock, gauges, phone, extinguisher, breathing masks
    for x, h, w, hh, d, c, n in ((-1.5, 1.72, .42, .5, .16, K['pale'], 'DISTRIBUTION 1'), (1.5, 1.72, .42, .5, .16, K['pale'], 'DISTRIBUTION 2'), (-1.5, 1.12, .42, .52, .2, K['cream'], 'BATTLE LANTERNS'), (1.5, 1.12, .42, .52, .2, K['cream'], 'BREATHING MASKS'), (-3.3, 1.45, .5, .6, .2, K['pale'], 'GYRO 1'), (3.3, 1.45, .5, .6, .2, K['pale'], 'DAMAGE LOCKER')):
        with m.push((x, D + h, z + .112)): cabinet(m, w, hh, d, c, n)
    with m.push((-.36, D + 2.36, z + .128)): m.turned([[0, 0]] and [[.1, 0], [.1, .04], [.09, .045], [.088, .03], [0, .03]], K['dark'], 'plastic', 24, at=(0, 0, 0)) if False else m.merge(_one(gauge, .1, turn=.45, name='24 H'))
    with m.push((.72, D + 1.42, z + .003)): phone(m)
    with m.push((.74, D + .1, z + .1)): extinguisher(m)
    for x in (-1.9, 1.9): 
        with m.push((x, D + 2.08, z + .16)): lantern(m)
    youarehere(m, 'control', (-2.10, D + 1.55, Z1 - .0125), np.pi)
    # The light wall behind the room: cream panels with strips over the joints, the opening with a black rubber frame
    z = Z1; w0 = boat['doors']['control-lobby']['wide'] / 2; m.throats.append([0, D, D + 2.05, 2 * w0, Z1, -1]); m.cell = .1; hole = lambda p: np.hypot(p[0], p[1]) > SKIN + .1 or (abs(p[0]) < w0 and p[1] < D + 2.05); m.grid((5, D, z), (-10, 0, 0), (0, 3.0, 0), K['cream'], hole=hole, nu=100, nv=30); round_off(m, SKIN - .1012); m.cell = .14
    for x in (-3.1, -2.1, -1.1, 1.1, 2.1, 3.1): h = min(roof(x, 5.6) - D, 2.6); m.box(.045, h, .008, K['trim'], 'steel', r=.002, at=(x, D + h / 2, z - .004), skip='Z')
    for s in (-1, 1): m.box(.06, 2.05, .13, K['trim'], 'steel', r=.01, at=(s * (w0 + .01), D + 1.025, z + .02))
    m.box(2 * w0 - .03, .008, .24, K['steel'], 'tread', r=.002, at=(0, D + .003, z + .07)); m.box(2 * w0 + .08, .07, .13, K['trim'], 'steel', r=.01, at=(0, D + 2.07, z + .02)); m.box(9, .12, .012, K['graphite'], at=(0, D + .06, z - .006)) if False else [m.box(3.4, .12, .012, K['graphite'], at=(s * 2.3, D + .06, z - .006)) for s in (-1, 1)]
    with m.push((0, 0, z), ('y', np.pi)): # seen from inside the room x runs the other way
        with m.push((.0, D + 2.2, .004)): m.word('CONTROL ROOM', .05, ink=0x20262a)
        with m.push((-1.05, D + 1.52, .05)): monitor(m, 'wall.0', .86, .54, .05, handles=False)
        with m.push((1.12, D + 1.52, .05)): monitor(m, 'wall.1', .86, .54, .05, handles=False)
        for x, h, w, hh, d, n in ((-1.05, .92, .62, .42, .2, 'CHARTS'), (1.12, .92, .62, .42, .2, 'PUBLICATIONS'), (-2.0, 1.55, .5, .75, .24, 'FIRST AID'), (2.05, .80, .5, .75, .24, 'EMERGENCY SUITS')):
            with m.push((x, D + h, .008)): cabinet(m, w, hh, d, K['pale'], n)
        with m.push((-.72, D + 1.08, .0)): phone(m)
        with m.push((.74, D + .1, .1)): extinguisher(m)
        with m.push((1.9, D + 2.08, .06)): lantern(m)
        with m.push((-1.9, D + 2.08, .06)): lantern(m)
        m.box(.3, .4, .003, K['paper'], 'plastic', r=.0005, at=(.68, D + 1.62, .002)); m.word('STATION BILL', .026, at=(.68, D + 1.77, .0045), ink=0x9a221a); [m.box(.24, .003, .0005, 0x5a5f62, 'plastic', r=0, at=(.68, D + 1.72 - k * .022, .0043)) for k in range(12)]
    # Behind the desks: electronics against the lagging, their fronts in shadow, with a few lamps
    for s in (-1, 1):
        for p in boat['parts']:
            if p['id'].startswith('racks.') and np.sign(p['box'][0]) == s and p['box'][2] < Z1:
                x, y_, z_, w, h, l = p['box']; m.box(w, h, l, 0x24282b, at=(x, y_, z_)); 
        for k, f in enumerate(np.arange(Z0 + .5, Z1 - .3, .74)): # boxes on the lagging above the desks
            if k % 3 == 2: continue
            yy = D + 1.62 + .12 * (k % 2); x = s * (hx(yy + .17) - .13)
            with m.push((x, yy, f), ('y', -s * np.pi / 2)): cabinet(m, .42, .3, .12, [K['pale'], 0x9aa39c, 0x767e80][k % 3], None, door=k % 2 == 0)

def build(boat):
    m = Room(); m.boat = boat; boat = dict(boat); boat['doors'] = {d['id']: d for d in boat['doors']}; at = {p['id']: p for p in boat['parts']}
    frames = shell(m, boat); deck(m); bulkhead(m, Z0, 1, boat['doors']['cruise-command.upper'], 0xa2aaa0)
    lights = [(s * .98, z, 1) for s in (-1, 1) for z in (-22.1, -20.35, -18.5, -16.6, -14.6)]; lights = [(x * 1.0, z, r) for x, z, r in lights]
    overhead(m, frames, lights); walls(m, boat, frames); n = 0
    names = {}
    for id, p in at.items():
        if id.startswith('desk.') and not id.endswith('.body') and Z0 < p['box'][2] < Z1:
            s = np.sign(p['box'][0]); front = abs(p['box'][0]) - p['box'][3] / 2; key = id[5:]; names[key] = p['name']
            with m.push((s * front, D, p['box'][2]), ('y', -s * np.pi / 2)): desk(m, key, p['name'], n)
            n += 1
        if id.startswith('seat.') and not id.startswith('seat.helm') and Z0 < p['box'][2] < Z1: 
            with m.push((p['box'][0], D, p['box'][2]), ('y', -np.sign(p['box'][0]) * np.pi / 2)): m.merge(_one(seat))
        if id.startswith('seat.helm'):
            with m.push((p['box'][0], D, p['box'][2])): m.merge(_one(seat, head=True))
    b = at['captain']['box']
    with m.push((b[0], D, b[2])): m.merge(_one(seat, col=0x3a2420, head=True))
    b = at['helm']['box']
    with m.push((0, D, b[2] + b[5] / 2)): helm(m)
    # two displays above the helm: what the periscope sees, and the boat
    for s in (-1, 1):
        with m.push((s * .47, D + 1.62, -22.62), ('y', -s * .12), ('x', .12)): monitor(m, f'pilot.{0 if s < 0 else 1}', .9, .56, .06)
        m.pipe([[s * .47, D + 1.88, -22.68], [s * .47, D + 2.5, -22.68]], .02, K['trim'], 'steel', 10); m.box(.16, .12, .03, K['graphite'], at=(s * .47, D + 1.72, -22.70))
    b = at['table']['box']
    with m.push((0, D, b[2])): table(m); table_key(m) # nothing lies on the glass: every part of it is a button or the chart
    for id, k, name in (('plot.port', 'port', 'SHIP INSTRUMENTS'), ('plot.star', 'star', 'BALLAST CONTROL')):
        b = at[id]['box']; s = np.sign(b[0])
        with m.push((s * (abs(b[0]) - b[3] / 2), D, b[2]), ('y', -s * np.pi / 2)): instruments(m, b[5], b[4], name, k)
    return m
def room(boat): import lived; from types import SimpleNamespace; m = build(boat); lived.aged(m, SimpleNamespace(y=D), 41, .08); m.air = [[-4.2, 2.9, -23.9], [4.2, 5.35, -12.95]]; m.eye = [0, 4.75, -19.4]; return m
ROOMS = {'control': room}
