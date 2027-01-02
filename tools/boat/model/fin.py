# The inside of the sail, seen by whoever climbs to the bridge or comes in from the deck. The sea stands in here whenever the boat is down, so nothing is dry or clean: grey coated plates on deep frames with
# rust under every edge, zinc blocks, caged lamps, a grating over the casing. The masts run in bolted wells with their hoists, hoses and cables beside them; beams tie the wells to the sides.
# What moves is a piece of its own (src/dev/aboard/deck.js): door.sail, hatch.sail.top, flap. People need x .42 to 1.24 along starboard free up to 1.97 m, and the landing round the hatch.
import numpy as np
from kit import unit, rounded, SRGB, SURFACES
from parts import Room, K, lantern, wheel, phone
HINGE = .07 # how far behind the edge of a lid its hinge lies

RUNG = .29; STEEL, SEAT = K['steel'], 0x2a2d2f
FLOOR, CEIL, Z0, Z1, DOOR, HATCH = 7.9, 12.24, -20.15, -12.75, -13.3, -18.9
PLATE, FRAME, WELL, GALV, RUST = 0x77807b, 0x666f6b, 0x4b5355, 0x8b9293, 0x6a3d22; SKIN = .085
FRAMES = np.arange(Z0 + .55, Z1, .72); LEVELS = (8.80, 9.75, 10.60, 11.45) # the frames, and the stringers that run through them

def ladder(m, y0, y1, z, feet=False, half=.17, rail=GALV): # flat bars on edge, and round rungs welded through them with a rough sleeve to tread on
    for s in (-half, half):
        m.box(.014, y1 - y0, .062, rail, 'steel' if rail == GALV else 'paint', r=.004, at=(s, (y0 + y1) / 2, z)); m.box(.0155, y1 - y0 - .02, .010, rail, 'steel' if rail == GALV else 'paint', r=.002, at=(s, (y0 + y1) / 2, z - .020))
    for y in np.arange(y0 + .16, y1 - .03, RUNG):
        m.pipe([[-half - .012, y, z], [half + .012, y, z]], .0125, STEEL, 'steel', 9, step=1); m.pipe([[-half + .028, y, z], [half - .028, y, z]], .0155, 0x33383a, 'grit', 10, step=1)
        for s in (-1, 1): m.pipe([[s * (half - .012), y, z], [s * (half - .004), y, z]], [.0135, .020], rail, 'steel', 8, step=1, caps=False) # the weld
    if feet: [m.box(.05, .03, .09, K['dark'], 'rubber', r=.006, at=(s, y0 + .006, z)) for s in (-half, half)]

def half(boat, y, z): # half the width of the sail outside, as hull.py and deckshape.js have it
    s = boat['sail']; k = np.clip((y - 6.9) / (s['top'] - 6.9), 0, 1); bow = s['from'] + .55 * k ** 1.5 - 1.55 * np.clip(1 - (y - 6.7) / 2.1, 0, 1) ** 2.4; end = s['to'] - .75 * k ** 1.3; q = np.clip((z - bow) / (end - bow), 0, 1); f = np.where(q < .3, np.sqrt(np.maximum(0, 1 - np.abs(1 - q / .3) ** 2.3)), 1 - .93 * np.clip((q - .3) / .7, 0, 1) ** 3.4); return s['wide'] * (1 - .1 * k) * f

def nuts(m, pts, r=.010, h=.009, col=STEEL): # hexagons lying on a wall, towards +z
    for p in pts:
        with m.push((*p, 0) if len(p) == 2 else p, ('x', np.pi / 2)): m.turned([[r, 0], [r, h], [r * .5, h], [r * .5, h * 1.7], [0, h * 1.7]], col, 'steel', 6)
def caged(m, power=4.2, red=True):
    """A watertight lamp for places the sea gets into: cast body, thick round glass, bars over it; the red one beside it is for the night"""
    for x, g, p in ((0, 'white', power), (.20, 'red', 2.2))[:2 if red else 1]:
        k = 1 if g == 'white' else .62
        with m.push((x, 0, 0), ('x', np.pi / 2)): m.turned([[.105 * k, 0], [.110 * k, .012], [.098 * k, .030], [.098 * k, .050], [.080 * k, .056], [.076 * k, .050]], 0x59615f, 'paint', 22); [m.pipe([[a * np.cos(t) * k, h, a * np.sin(t) * k] for a, h in ((.098, .046), (.088, .088), (.045, .112), (0, .116))] + [[-a * np.cos(t) * k, h, -a * np.sin(t) * k] for a, h in ((.045, .112), (.088, .088), (.098, .046))], .0042, STEEL, 'steel', 5, bend=.02 * k) for t in (0, np.pi / 3, 2 * np.pi / 3)]; th = np.linspace(0, 2 * np.pi, 19); m.pipe(np.stack([.089 * k * np.cos(th), 0 * th + .086, .089 * k * np.sin(th)], -1), .004, STEEL, 'steel', 5, closed=True, step=1)
        m.lamp(g, .145 * k, .145 * k, p, at=(x, 0, .053)); nuts(m, [(x + .112 * k * np.cos(a), .112 * k * np.sin(a)) for a in (.8, 2.36, 3.93, 5.5)], .008, .012)
    m.turned([[.014, -.145], [.018, -.14], [.018, -.10], [.014, -.09]], K['brass'], 'steel', 10, at=(0, 0, .022)) # the gland of its cable
def zinc(m, l=.26): # a block that the sea eats instead of the steel: pitted, white at its edges
    m.box(l, .075, .042, 0xa9aca6, 'grit', r=.012, at=(0, 0, .030)); [m.box(.05, .028, .010, STEEL, 'steel', r=.002, at=(s * (l / 2 + .018), 0, .008)) for s in (-1, 1)]; nuts(m, [(s * (l / 2 + .028), 0, .013) for s in (-1, 1)])
def glands(m, n, w, y, z, down=-1): # where cables go into a box
    for k in range(n): m.turned([[.011, 0], [.015, .003], [.015, .018], [.009, .024]] if down > 0 else [[.009, -.024], [.015, -.018], [.015, -.003], [.011, 0]], K['brass'], 'steel', 8, at=((k - (n - 1) / 2) * w, y, z))
def box_(m, w, h, d, name=None, n=3): # a cast box for cable joints, its lid bolted all round
    m.box(w, h, d, 0x69726f, 'paint', r=.012, at=(0, 0, d / 2)); m.box(w - .012, h - .012, .014, 0x737c78, 'paint', r=.005, at=(0, 0, d + .005)); glands(m, n, (w - .05) / max(1, n - 1) if n > 1 else 0, -h / 2, d / 2)
    nuts(m, [(x, y, d + .011) for x in (-w / 2 + .024, w / 2 - .024) for y in np.linspace(-h / 2 + .024, h / 2 - .024, 3)], .007, .006)
    if name: m.box(w * .6, .030, .002, 0xb9bbb4, 'plastic', r=.0005, at=(0, 0, d + .013)); m.word(name, .016, at=(0, 0, d + .0145), ink=0x15181a)
def clips(m, pts, w, t=.004): # saddles over a bundle that lies on a wall
    for x, y, d in pts: m.box(w, .024, t, STEEL, 'steel', r=.001, at=(x, y, d)); [m.box(t, .024, d, STEEL, 'steel', r=.001, at=(x + s * w / 2, y, d / 2)) for s in (-1, 1)]

def streaks():
    """Pictures of rust that ran down a wall, and of salt where water dried: sharper than the points of a wall can hold"""
    from PIL import Image
    r = np.random.default_rng(41); out = []
    for k in range(7):
        W, H = 128, 320; x, y = np.meshgrid(np.arange(W) / W, np.arange(H) / H); a = np.zeros((H, W))
        for _ in range(int(r.integers(5, 12))): # each run: thin, wavering, ending in a drop's width
            c, w, l, p = .5 + .30 * r.normal(0, .55), r.uniform(.006, .030), r.uniform(.25, .98), r.uniform(0, 6.3); way = c + .010 * np.sin(y * r.uniform(5, 14) + p) * y; d = np.exp(-((x - way) / (w * (1 - .45 * y))) ** 2); a = np.maximum(a, d * np.clip((l - y) / l, 0, 1) ** .7 * r.uniform(.35, .95))
        n = np.fft.irfft2(np.fft.rfft2(r.normal(size=(H, W))) * np.exp(-(np.hypot(np.fft.fftfreq(H)[:, None], np.fft.rfftfreq(W)[None]) * 16) ** 2), s=(H, W)); n = n / n.std(); top = np.exp(-(y / .05) ** 2) * np.exp(-((x - .5) / .30) ** 4) * np.clip(.55 + .35 * n, 0, 1); veil = .22 * np.exp(-((x - .5) / .22) ** 2) * np.clip(1 - y / .75, 0, 1)
        a = np.clip(np.maximum(np.maximum(a, top), veil) * np.clip(.86 + .20 * n, 0, 1.1), 0, 1) * np.clip(np.minimum(x, 1 - x) / .08, 0, 1) * np.clip((1 - y) / .05, 0, 1); out.append(Image.fromarray((a * 235).astype(np.uint8)))
    return out
def weather(m):
    """Once, at the end: what the sea does. Coats uneven and darker below, a green tide mark over the grating, edges of frames worn and brown"""
    from lived import waves
    soft = [SURFACES.index(k) for k in ('paint', 'steel')]; rust, green = SRGB(RUST), SRGB(0x3a4234)
    for k, (P, N, C, L) in enumerate(zip(m.P, m.N, m.C, m.L)):
        if L[0] not in soft: continue
        big = np.ptp(P, axis=0).max() > .4; y = P[:, 1]; f = 1 + .05 * waves(P, 5, 1.6) + (.018 if big else .03) * waves(P, 9, .45); low = np.clip(1 - (y - FLOOR) / .36, 0, 1) * (np.abs(N[:, 1]) < .5)
        edge = np.clip(waves(P, 21, .8) - .55, 0, 1) * (.30 if not big else .12); wet = (low ** 1.6 * .38)[:, None]; C = C * (f * (1 - .18 * low))[:, None]; C = C * (1 - wet) + green * wet; e = edge[:, None]; m.C[k] = np.clip(C * (1 - e) + rust * e, 0, 1)

def sail(boat):
    m = Room(cell=.13, seed=12); m.boat = boat; m.air = [[-1.2, FLOOR + .02, Z0 + .05], [1.2, CEIL - .05, Z1 - .05]]; m.eye = [.8, 9.6, -16.4]; skin = SKIN; W = PLATE; side = lambda y, z: float(half(boat, y, z)) - skin
    def on(s, y, z, out=0.): return m.push((s * (side(y, z) - out), y, z), ('y', -s * np.pi / 2)) # a place on the side, its front into the boat; its x runs aft to starboard, forward to port
    def wall(s): # the inner side of its plates, with the opening of the door to starboard
        zs, ys = np.arange(Z0, Z1 + .001, .05), np.concatenate([[FLOOR - .31], np.linspace(FLOOR - .02, CEIL + .02, 72)]); zs = np.where(np.abs(np.abs(zs - DOOR) - .375) < .03, DOOR + np.sign(zs - DOOR) * .40, zs); Z, Y = np.meshgrid(zs, ys); X = (half(boat, Y, Z) - skin) * s; P = np.stack([X, Y, Z], -1); N = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))); N *= np.sign(-s * N[..., :1]); i = np.arange(Z.size).reshape(Z.shape); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); c = P.reshape(-1, 3)[q].mean(1)
        if s > 0: q = q[~((np.abs(c[:, 2] - DOOR) < .38) & (c[:, 1] > FLOOR - .02) & (c[:, 1] < FLOOR + 1.775))]
        f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V = P.reshape(-1, 3); n = np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]]); m.add(P, N, np.stack([Z, Y], -1), f if n @ N.reshape(-1, 3)[f[0, 0]] > 0 else f[:, ::-1], W, 'paint')
    def run(s, y, za, zb, prof, col, surf='paint', out=0.): z = np.linspace(za, zb, max(2, int(abs(zb - za) / .14) + 1)); m.sweep(prof, np.stack([np.array([(side(y, q) - out) * s for q in z]), np.full(len(z), y), z], -1), col, surf, up=(-s, 0, 0))
    with m.part('sail'):
        deep = {1: .085, -1: .13}
        for s in (-1, 1):
            wall(s); D = deep[s]
            for z in FRAMES: # T-frames, with a knee at their head and foot
                if s > 0 and abs(z - DOOR) < .58: continue
                y = np.linspace(FLOOR - .02, CEIL, 40); path = np.stack([np.array([side(q, z) * s for q in y]), y, np.full(40, z)], -1); m.sweep([[-.005, 0], [.005, 0], [.005, D], [-.005, D]], path, FRAME, up=(-s, 0, 0)); m.sweep([[-.038, D], [.038, D], [.038, D + .011], [-.038, D + .011]], path, FRAME, up=(-s, 0, 0)); m.sweep([[-.016, 0], [0, .014], [.016, 0]], path, FRAME, closed=False, up=(-s, 0, 0))
                for y0, g in ((CEIL, -1), (FLOOR - .01, 1)):
                    if s > 0 and g > 0: continue
                    with m.push((s * (side(y0, z) - D), y0, z), ('y', 0 if s < 0 else np.pi)): m.plate([(0, 0), (.24, 0), (.24, g * .03), (.03, g * .24), (0, g * .24)], .010, FRAME, 'paint', at=(0, 0, -.005))
            for y in LEVELS:
                for za, zb in (((Z0, Z1),) if s < 0 or y > FLOOR + 1.9 else ((Z0, DOOR - .46), (DOOR + .46, Z1))): run(s, y, za, zb, [[-.004, 0], [.004, 0], [.004, .052], [.010, .058], [.010, .066], [-.010, .066], [-.010, .058], [-.004, .052]], FRAME)
            for z in np.arange(Z0 + .19, Z1, .72): # drains along the foot
                if s > 0 and abs(z - DOOR) < .5: continue
                with on(s, FLOOR + .055, z, .001): m.box(.13, .045, .003, 0x0b0d0e, 'paint', r=.001); m.pipe([[-.08, -.036, .004], [.08, -.036, .004], [.08, .036, .004], [-.08, .036, .004], [-.08, -.036, .004]], .006, FRAME, 'paint', 6, bend=.02)
        for z, g in ((Z0, 1), (Z1, -1)): # bulkheads fore and aft, with upright stiffeners
            b = float(half(boat, 8.2, z)) + .05; m.cell = .07; m.grid((-b * g, FLOOR - .31, z), (2 * b * g, 0, 0), (0, CEIL - FLOOR + .33, 0), W, 'paint'); m.cell = .13
            for x in (-.98, -.62, .32, .68, 1.02) if g > 0 else (-.95, .62, .98):
                if abs(x) < float(half(boat, CEIL, z)) - .1: m.box(.010, CEIL - FLOOR, .08, FRAME, r=.002, at=(x, (CEIL + FLOOR) / 2, z + g * .04)); m.box(.06, CEIL - FLOOR, .010, FRAME, r=.002, at=(x, (CEIL + FLOOR) / 2, z + g * .085))
            for y in (9.28, 10.9): m.box(2 * b - .2, .010, .055, FRAME, r=.002, at=(0, y, z + g * .0275))
        # ---- the floor: gratings in framed panels on beams, clipped down, over the wet plate of the casing
        hatch = lambda p: np.hypot(p[0], p[2] - HATCH) < .55; m.grid((-1.5, FLOOR - .30, Z1), (3, 0, 0), (0, 0, Z0 - Z1), 0x1d2224, 'epoxy', hole=hatch); edges = [Z0 + .02, -19.56, -18.24, -17.3, -16.36, -15.42, -14.48, -13.54, Z1 - .01]
        for z in np.arange(Z0 + .04, Z1, .038):
            b = side(FLOOR, z) - .025; gap = np.sqrt(max(0, .615 ** 2 - (z - HATCH) ** 2)); [m.box(x1 - x0, .032, .005, 0x5d6567, 'steel', r=0, at=((x0 + x1) / 2, FLOOR - .017, z), skip='yxX') for x0, x1 in (((-b, -gap), (gap, b)) if gap else ((-b, b),))]
        for x in np.arange(-1.35, 1.36, .10): # twisted cross bars, flush with the top
            e = np.sqrt(max(0, .615 ** 2 - x * x)); [m.box(.006, .010, z1 - z0, 0x6b7375, 'steel', r=0, at=(x, FLOOR - .006, (z0 + z1) / 2), skip='yzZ') for z0, z1 in (((Z0, HATCH - e), (HATCH + e, Z1)) if e else ((Z0, Z1),)) if abs(x) < side(FLOOR, z0 + .1) - .03]
        for z in edges:
            b = side(FLOOR, z) - .02; gap = .64 if abs(z - HATCH) < .64 else 0
            for x0, x1 in (((-b, -gap), (gap, b)) if gap else ((-b, b),)): m.box(x1 - x0, .040, .012, 0x596163, 'steel', r=.002, at=((x0 + x1) / 2, FLOOR - .019, z)); m.box(x1 - x0, .09, .05, 0x353c3e, 'paint', r=.004, at=((x0 + x1) / 2, FLOOR - .09, z))
            for x in (.56, 1.12, -.56, -1.12):
                if abs(x) < b - .05 and Z0 + .1 < z < Z1 - .1: m.box(.055, .004, .075, STEEL, 'steel', r=.001, at=(x, FLOOR + .001, z)); m.turned([[.010, 0], [.010, .006], [0, .008]], STEEL, 'steel', 6, at=(x, FLOOR + .003, z))
        run(1, FLOOR - .004, Z0, DOOR - .4, [[0, 0], [.03, 0], [.03, .035], [0, .035]], FRAME); run(-1, FLOOR - .004, Z0, Z1, [[0, 0], [.03, 0], [.03, .035], [0, .035]], FRAME)
        for x, r, c in ((-.95, .035, 0x4f585a), (-.80, .022, 0x6f5a3a), (.95, .03, 0x4f585a)): m.pipe([[x, FLOOR - .22, -19.9], [x, FLOOR - .22, -13.0]], r, c, 'paint', 9) # pipes of the casing, under the bars
        # ---- overhead: the floor of the bridge and its beams
        m.grid((-1.45, CEIL, Z0), (2.9, 0, 0), (0, 0, Z1 - Z0), W, 'paint', hole=lambda p: abs(p[0]) < .36 and abs(p[2] - HATCH) < .36)
        for x in (-.62, .62): m.box(.010, .13, Z1 - Z0, FRAME, r=.002, at=(x, CEIL - .065, (Z0 + Z1) / 2), skip='Y'); m.box(.085, .012, Z1 - Z0, FRAME, r=.003, at=(x, CEIL - .136, (Z0 + Z1) / 2))
        for z in (*FRAMES, -18.45): b = side(CEIL, z); m.box(2 * b, .085, .010, FRAME, r=.002, at=(0, CEIL - .043, z), skip='Y') if abs(z - HATCH) > .4 else [m.box(b - .38, .085, .010, FRAME, r=.002, at=(s * (b + .38) / 2, CEIL - .043, z), skip='Y') for s in (-1, 1)]
        [m.box(*q, GALV, 'steel', r=.003, at=p) for q, p in (((.74, .12, .016), (0, CEIL - .045, HATCH - .362)), ((.74, .12, .016), (0, CEIL - .045, HATCH + .362)), ((.016, .12, .74), (.362, CEIL - .045, HATCH)), ((.016, .12, .74), (-.362, CEIL - .045, HATCH)))]
        # ---- the masts in their wells: bolted sections, covers to reach the bearings by, hoists with bright rods, and beams that hold them to the sides
        for i, q in enumerate(boat['masts']):
            r = q['r'] + .045; z = q['at'][1]; big = r > .3; m.turned([[r, FLOOR - .28], [r, CEIL + .01]], WELL, 'paint', 36, at=(0, 0, z))
            for y in (FLOOR + .03, 9.10, 10.30, 11.50):
                m.turned([[r, y - .032], [r + .042, y - .030], [r + .042, y - .002], [r + .039, y], [r + .042, y + .002], [r + .042, y + .030], [r, y + .032]], 0x596264, 'paint', 36, at=(0, 0, z), sharp=20)
                for a in np.arange(12) * np.pi / 6 + .1: [m.turned([[.009, 0], [.009, .011], [.005, .011], [.005, .017], [0, .017]] if g > 0 else [[0, -.011], [.009, -.011], [.009, 0]], STEEL, 'steel', 6, at=((r + .024) * np.cos(a), y + g * .030, z + (r + .024) * np.sin(a))) for g in (-1, 1)]
            for a in (.35, .35 + np.pi): m.box(.018, CEIL - FLOOR, .018, 0x50595b, r=.005, at=(r * np.cos(a), (CEIL + FLOOR) / 2, z + r * np.sin(a))) # the seams of its halves
            with m.push((0, 0, z), ('y', np.pi / 2)): # an oval cover, towards the way
                yc = 9.66; o = rounded(.15, .24, .07, 5); k = len(o); ang = o[:, 0] / r; ring = lambda g, d: np.stack([(r + d) * np.sin(ang * g), yc + o[:, 1] * g, (r + d) * np.cos(ang * g)], -1)
                P = np.concatenate([ring(1, .0), ring(1, .014), ring(.92, .018), [[0, yc, r + .018]]]); I = np.arange(k); J = (I + 1) % k; F = np.concatenate([np.stack([I, J, J + k], -1), np.stack([I, J + k, I + k], -1), np.stack([I + k, J + k, J + 2 * k], -1), np.stack([I + k, J + 2 * k, I + 2 * k], -1), np.stack([I + 2 * k, J + 2 * k, np.full(k, 3 * k)], -1)]); n = unit(np.stack([np.sin(np.append(np.tile(ang, 3), 0)), 0 * P[:, 1], np.cos(np.append(np.tile(ang, 3), 0))], -1)); m.add(P, n, P[:, :2], F, 0x66706f, 'paint')
                for j in range(0, k, 3): a = ang[j] * .84; nutp = ((r + .016) * np.sin(a), yc + o[j, 1] * .84, (r + .016) * np.cos(a)); m.push(nutp, ('y', a), ('x', np.pi / 2)); m.turned([[.007, 0], [.007, .007], [0, .009]], STEEL, 'steel', 6); m.pop()
                with m.push((0, 9.36, r + .002)): m.box(.17, .045, .004, 0xb9bbb4, 'plastic', r=.001); m.word(dict(radar='RADAR', radio='RADIO', snorkel='AIR MAST').get(q['id'], 'PERISCOPE ' + {'0': '1', '1': '2'}.get(q['id'][-1], '')), .022, at=(0, 0, .003), ink=0x15181a); nuts(m, [(-.078, 0, .002), (.078, 0, .002)], .004, .003)
            if not big: # hoist: two cylinders with bright rods, their heads tied to the well, hoses down to the valves
                for s, zz in ((1, z + r + .075), (-1, z + r + .075)):
                    x = s * .085; m.turned([[0, 8.02], [.044, 8.02], [.048, 8.03], [.048, 8.07], [.040, 8.08], [.040, 10.02], [.050, 10.03], [.050, 10.12], [.034, 10.14], [.022, 10.14]], 0x5b6467, 'paint', 18, at=(x, 0, zz)); m.turned([[.019, 10.13], [.019, 11.62]], 0xaab0b2, 'polished', 16, at=(x, 0, zz)); m.turned([[0, 11.62], [.034, 11.62], [.034, 11.70], [0, 11.70]], GALV, 'steel', 12, at=(x, 0, zz))
                    for y in (8.5, 9.5): m.box(.11, .035, .10, FRAME, r=.005, at=(x, y, zz - .03))
                    c = m.rnd.uniform(-.02, .02); m.pipe([[x, 8.14, zz + .038], [x, 8.14, zz + .10], [x + s * .05 + c, 8.02, zz + .11], [x + s * .09, FLOOR - .2, zz + .06]], .0125, K['cable'], 'rubber', 8, bend=.07); m.pipe([[x, 9.96, zz + .038], [x, 9.96, zz + .085], [x, 9.80, zz + .09], [x + s * .01, 8.6 + c, zz + .075], [x + s * .06, FLOOR - .2, zz + .10]], .0125, K['cable'], 'rubber', 8, bend=.08)
                m.box(.30, .05, .11, FRAME, r=.006, at=(0, 11.66, z + r + .06)); m.box(.26, .05, .14, FRAME, r=.005, at=(0, FLOOR + .07, z + r + .075))
            for y in (10.42, 11.62): # beams to both sides, over everybody's head, with a collar round the well
                m.turned([[r, y - .05], [r + .022, y - .05], [r + .022, y + .05], [r, y + .05]], FRAME, 'paint', 36, at=(0, 0, z))
                for s in (-1, 1):
                    a, b = r + .015, side(y, z); l = b - a; x = s * (a + b) / 2; m.box(l, .10, .010, FRAME, r=.002, at=(x, y, z), skip='xX'); [m.box(l, .010, .07, FRAME, r=.002, at=(x, y + g * .05, z), skip='xX') for g in (-1, 1)]; m.box(.012, .17, .16, FRAME, r=.003, at=(s * (b - .006), y, z)); [m.turned([[.010, 0], [.010, .01], [0, .012]], STEEL, 'steel', 6, at=(s * (a + .05 + k * .05), y + .055, z + g * .022)) for k in range(2) for g in (-1, 1)]
        # ---- rail before the masts: pipe through cast sockets, a chain by the door
        for y, r in ((FLOOR + 1.0, .019), (FLOOR + .52, .015)): m.pipe([[.47, y, -18.02], [.47, y, -12.95]], r, GALV, 'steel', 10)
        for z in (-18.0, -16.45, -15.35, -14.2, -12.97): m.pipe([[.47, FLOOR, z], [.47, FLOOR + 1.0, z]], .0175, GALV, 'steel', 10); [m.soft(.052, .052, .056, GALV, 'steel', 2.6, 4, at=(.47, y, z)) for y in (FLOOR + 1.0, FLOOR + .52)]; m.turned([[.050, FLOOR], [.050, FLOOR + .010], [.030, FLOOR + .016], [.027, FLOOR + .06], [.019, FLOOR + .064]], GALV, 'steel', 14, at=(.47, 0, z))
        # ---- port side, where nobody walks: pipes, the trunk of the air mast, valves, cables in saddles
        for j, (x, rr, c) in enumerate(((-.66, .045, 0x5b6467), (-.79, .028, 0x3f5a4c), (-.89, .022, 0x40566a))):
            zz = -18.0 + j * .05; m.pipe([[x, FLOOR - .28, zz], [x, 11.9 - j * .13, zz], [x, 11.9 - j * .13, Z1 + .01]], rr, c, 'paint', 12, bend=.15)
            for y in (8.6, 9.7, 11.0): m.turned([[rr, y - .016], [rr + .014, y - .014], [rr + .014, y + .014], [rr, y + .016]], STEEL, 'steel', 12, at=(x, 0, zz)); m.hold((x - rr - .01, y, zz), (-1, 0, 0), 1.2, .008, FRAME)
            for z in (-16.9, -15.3, -13.9): m.hold((x, 11.9 - j * .13 + rr, z), (0, 1, 0), .6, .007, FRAME); m.push((x, 11.9 - j * .13, z), ('x', np.pi / 2)); m.turned([[rr, -.016], [rr + .012, -.014], [rr + .012, .014], [rr, .016]], STEEL, 'steel', 12); m.pop()
        from machinery import block
        for z, w in ((-16.36, .46), (-14.92, .46)):
            with on(-1, 9.05, z, .03): block(m, w, .30, seed=int(-z * 10), hoses=True, col=0x6c6248)
        def cables(s, z, y0, y1, n, r=.011, pitch=.027): # a bundle down the side between two frames
            with on(s, 0, z, 0):
                for k in range(n): x = (k - (n - 1) / 2) * pitch; lean = lambda y: float(side(y, z) - side(0, z)) * -1; m.pipe([[x, y, lean(y) + .012 + r] for y in np.linspace(y0, y1, 8)], r, K['cable'], 'rubber', 7)
                for y in np.arange(y0 + .15, y1, .42): m.box(n * pitch + .03, .024, .004, STEEL, 'steel', r=.001, at=(0, y, float(side(0, z) - side(y, z)) + .014 + 2 * r)); nuts(m, [(g * (n * pitch / 2 + .006), y, float(side(0, z) - side(y, z)) + .016 + 2 * r) for g in (-1, 1)], .006, .005)
        cables(1, -18.52, 8.92, CEIL - .02, 5); cables(1, -15.64, 9.95, CEIL - .02, 4); cables(-1, -18.52, FLOOR, CEIL - .02, 7); cables(-1, -17.08, FLOOR, CEIL - .02, 5); cables(-1, -14.2, FLOOR, CEIL - .02, 6)
        for s, y, z, w, h, n, name in ((1, 9.35 - .45 + .0, -18.52, .24, .16, 5, 'BRIDGE'), (1, 9.86, -15.64, .22, .16, 4, 'MASTS'), (-1, 10.05, -15.64, .34, .30, 4, None), (-1, 9.2, -17.8, .26, .30, 3, None)):
            with on(s, y, z, .004): box_(m, w, h, .075, name, n)
        for j in range(5): m.pipe([[.86 - j * .030, CEIL - .17, Z0 - .01], [.86 - j * .030, CEIL - .17, Z1 + .01]], .0115, K['cable'], 'rubber', 6)
        for z in np.arange(Z0 + .3, Z1, .72): m.box(.17, .008, .03, STEEL, 'steel', r=.002, at=(.80, CEIL - .186, z)); [m.box(.006, .16, .03, STEEL, 'steel', r=.001, at=(.80 + g * .083, CEIL - .105, z)) for g in (-1, 1)]
        for s, y, z in ((1, 8.35, -17.08), (1, 11.0, -16.36), (1, 11.05, -14.2), (-1, 8.35, -19.24), (-1, 9.2, -14.2), (-1, 11.0, -17.08), (-1, 8.4, -13.4)):
            with on(s, y, z): zinc(m)
        # ---- grips, lines and gear of the watch
        for z0, z1 in ((-18.05, -17.55), (-16.6, -16.1), (-15.16, -14.68)): # a storm rail along starboard, in the bays
            with on(1, 8.98, (z0 + z1) / 2): l = (z1 - z0) / 2; m.pipe([[-l, 0, 0], [-l, 0, .10], [l, 0, .10], [l, 0, 0]], .014, GALV, 'steel', 9, bend=.05); [m.box(.06, .06, .008, GALV, 'steel', r=.003, at=(g * l, 0, .004)) for g in (-1, 1)]
        with on(1, 9.50, -17.08): # harnesses with their lines on hooks, for those who go up
            m.box(.44, .05, .016, FRAME, r=.003, at=(0, .14, .008)); nuts(m, [(-.20, .14, .016), (.20, .14, .016)], .008, .006)
            for k, x in enumerate((-.14, .0, .14)): # each line in a long coil, tied off below the hook, its snap hooks hanging out of it
                m.pipe([[x, .15, .016], [x, .12, .055], [x, .155, .085]], .0055, STEEL, 'steel', 6, bend=.02); col = (0x8b8472, 0x6b3a22, 0x8b8472)[k]; n = 6; t = np.linspace(0, n * 2 * np.pi, n * 20 + 1); w = .034 + .006 * np.sin(t / 5.3 + k) + .010 * (t / t[-1]); l = .235 + .018 * np.sin(t / 7.1 + 2 * k)
                m.pipe(np.stack([x + w * np.sin(t), .130 - l + l * np.cos(t), .034 + .034 * ((t / t[-1] * 2.3 + k * .3) % 1)], -1), .0062, col, 'cloth', 6, step=.02)
                for q in range(4): m.pipe([[x - .038, .03 - q * .012, .030], [x - .042, .03 - q * .012, .070], [x + .042, .034 - q * .012, .072], [x + .038, .034 - q * .012, .030]], .0062, col, 'cloth', 6, bend=.015)
                for g in (-1, 1): m.pipe([[x + g * .012, -.30, .045], [x + g * .016, -.38 - .02 * g, .045]], .0062, col, 'cloth', 6); y = -.40 - .02 * g; m.pipe([[x + g * .016, y, .045], [x + g * .016 + .014, y - .024, .045], [x + g * .016, y - .055, .045], [x + g * .016 - .014, y - .024, .045], [x + g * .016, y, .045]], .0042, GALV, 'steel', 6, bend=.010)
        with on(1, 8.17, -14.56 - .36): m.box(.56, .34, .13, 0x667070, 'paint', r=.012, at=(0, 0, .068)); m.box(.57, .03, .14, 0x707a79, 'paint', r=.006, at=(0, .165, .070)); [m.box(.03, .07, .012, STEEL, 'steel', r=.003, at=(g * .18, .12, .138)) for g in (-1, 1)]; m.box(.30, .05, .003, 0xb9bbb4, 'plastic', r=.001, at=(0, .0, .1345)); m.word('BRIDGE GEAR', .026, at=(0, 0, .1365), ink=0x15181a)
        # ---- the ladder to the bridge: feet bolted down, four pairs of brackets on pads, hand holds beside the opening
        with m.push((0, 0, HATCH)):
            ladder(m, FLOOR + .06, CEIL + .0, -.42); back = Z0 - HATCH
            for s in (-1, 1):
                m.box(.06, .012, .13, GALV, 'steel', r=.002, at=(s * .195, FLOOR + .066, -.42)); m.box(.012, .07, .10, GALV, 'steel', r=.002, at=(s * .182, FLOOR + .10, -.42))
                for y in (8.62, 9.78, 10.94, 11.90): l = -.45 - back; m.box(.012, .045, l, GALV, 'steel', r=.003, at=(s * .186, y, -.45 - l / 2 + .03)); m.box(.09, .13, .012, GALV, 'steel', r=.003, at=(s * .20, y, back + .006)); m.push((s * .20, y, back + .012)); nuts(m, [(.026, .042), (-.026, .042), (.026, -.042), (-.026, -.042)]); m.pop()
                m.pipe([[s * .27, CEIL - .05, -.35], [s * .27, CEIL - .62, -.35], [s * .27, CEIL - .62, back + .01]], .014, 0xb0841a, 'paint', 9, bend=.06) # hand holds, the only bright colour: seen from below and in red light
            m.pipe([[.0, FLOOR + .5, -.50], [0, CEIL - .1, -.50]], .006, STEEL, 'steel', 7); [m.box(.05, .03, .10, GALV, 'steel', r=.004, at=(0, y, -.52)) for y in (FLOOR + .5, 10.0, CEIL - .1)]; [m.box(.024, .006, abs(back) - .52, GALV, 'steel', r=.001, at=(0, y, (back - .52) / 2)) for y in (FLOOR + .5, 10.0, CEIL - .1)] # the wire one hooks on to
            m.turned([[.53, FLOOR - .29], [.66, FLOOR - .29], [.66, FLOOR + .004], [.62, FLOOR + .012], [.56, FLOOR + .012], [.545, FLOOR + .05], [.48, FLOOR + .05], [.48, FLOOR + .02]], 0x59615f, 'paint', 56, sharp=40); m.turned([[.505, FLOOR + .0505], [.485, FLOOR + .0505]], 0xa9afb0, 'polished', 48); [m.turned([[.011, FLOOR + .011], [.011, FLOOR + .022], [.006, FLOOR + .022], [.006, FLOOR + .030], [0, FLOOR + .030]], STEEL, 'steel', 6, at=(.592 * np.cos(a), 0, .592 * np.sin(a))) for a in np.arange(20) * np.pi / 10]
        with m.push((.86, 9.55, Z0 + .096)): m.box(.30, .12, .005, K['white'], 'plastic', r=.001); m.word('TO THE BRIDGE', .030, at=(0, .02, .004), ink=0x15181a); m.word('MASTS MOVE WITHOUT WARNING', .013, at=(0, -.03, .004), ink=0x8a1f18); nuts(m, [(-.14, .05, .002), (.14, .05, .002), (-.14, -.05, .002), (.14, -.05, .002)], .004, .003)
        # ---- lamps: caged, low enough to throw shadows; the red halves show the way at night
        for s, y, z in (*((1, 10.15, q) for q in (-19.24, -17.8, -16.36, -14.92)), (1, 10.2, -13.3), *((-1, 10.35, q) for q in (-19.24, -16.4, -14.2)), (-1, 11.3, -18.5), (1, 11.5, -17.08)):
            with on(s, y, z): caged(m, 4.6)
        with m.push((.50, 11.35, Z0 + .005)): caged(m, 4.0)
        for s, y, z in ((1, 8.22, -18.52), (1, 8.30, -16.36), (1, 8.35, -12.9), (-1, 8.35, -17.5)): # low red lamps, so that the way from the hatch to the door is found at night
            with on(s, y, z): m.box(.26, .09, .05, 0x59615f, 'paint', r=.008, at=(0, 0, .025)); m.lamp('red', .20, .045, 1.3, at=(0, 0, .0515))
        for s, y, z in ((1, 10.45, -15.64), (-1, 9.6, -18.9)): # battery lamps: by the door, and opposite the ladder
            with m.push((s * (side(y, z) - .15), y, z), ('y', -s * np.pi / 2), ('x', .35)): lantern(m)
        with on(1, 9.28, -15.64, .006): phone(m, cord=True)
        # The door: its frame through the thickness of the skin, and the leaf from inside. The outer side belongs to the hull
        x0 = float(half(boat, FLOOR + .9, DOOR)) - skin; o = rounded(.72, 1.70, .16, 8); seal = rounded(.65, 1.63, .13, 8); big = rounded(.90, 1.88, .22, 8); cy = 8.82; xf = float(half(boat, big[:, 1] + cy, big[:, 0] + DOOR).min()) - skin - .02 # the wall leans and bends: the face of the frame stands before its nearest point, so that no corner of the opening shows beside it
        def strip(a, b, ca, cb, face, col, kind): # between two outlines with the same number of points; face: -1 inboard, 0 towards the middle of the opening, 1 away from it
            a, b = np.concatenate([a, a[:1]]), np.concatenate([b, b[:1]]); k = len(a); run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(a, axis=0).T))]); wide = max(abs(cb - ca), np.hypot(*(a - b).T).max()); P = np.concatenate([np.stack([np.full(k, c), q[:, 1] + cy, q[:, 0] + DOOR], -1) for q, c in ((a, ca), (b, cb))]); i = np.arange(k - 1); F = np.concatenate([np.stack([i, i + 1, i + 1 + k], -1), np.stack([i, i + 1 + k, i + k], -1)])
            t = np.gradient(a, axis=0); out = np.stack([t[:, 1], -t[:, 0]], -1); out *= np.sign((out * a).sum(1, keepdims=True)); out = np.concatenate([out, out]); N = np.tile([-1., 0, 0], (2 * k, 1)) if face < 0 else unit(np.stack([np.zeros(2 * k), out[:, 1], out[:, 0]], -1)) * (1 if face else -1)
            c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); F = np.where(((c * N[F].mean(1)).sum(1) < 0)[:, None], F[:, ::-1], F); m.add(P, N, np.stack([np.concatenate([run, run]), np.repeat([0., wide], k)], -1), F, col, kind)
        strip(big, big, xf, xf + .16, 1, FRAME, 'paint'); strip(big, o, xf, xf, -1, FRAME, 'paint'); strip(o, o, xf, x0 + skin + .02, 0, STEEL, 'steel'); strip(o, seal, x0 + skin - .008, x0 + skin - .008, -1, SEAT, 'rubber') # the seat the leaf closes on
    with m.mover('door.sail', (1.4291, cy, -13.86), (0, 1, 0), turn=1.9):
        lx = x0 + skin - .03; m.plate(np.stack([rounded(.70, 1.68, .15, 5)[:, 0] + DOOR, rounded(.70, 1.68, .15, 5)[:, 1] + cy], -1), .02, PLATE, 'paint', 'zy', at=(lx, 0, 0)); [m.box(.035, .05, .60, FRAME, r=.004, at=(lx - .016, y, DOOR)) for y in (8.3, 8.82, 9.34)]; [m.box(.035, 1.5, .05, FRAME, r=.004, at=(lx - .014, cy, DOOR + s * .2)) for s in (-1, 1)]
        with m.push((lx - .075, 8.95, DOOR), ('z', np.pi / 2)): wheel(m, .12, K['red'], 4); m.rod(.018, .06, STEEL, 'steel', 12, at=(0, -.06, 0))
        with m.push((lx - .036, 9.10, DOOR), ('y', -np.pi / 2)): m.word('SHUT BEFORE DIVING', .026, at=(0, .09, .002), ink=0x8a1f18)
    from trunks import hinge; import lids
    with m.mover('hatch.sail.top', (0, 7.95, -18.9 + .48 + HINGE), (1, 0, 0), turn=1.75), m.push((0, 0, -18.9)): lids.dome(m, .48, 7.95 + lids.SEAT - .012, top=.105, flat=.5); lids.under(m, .48, 7.95 + lids.SEAT - .012); hinge(m, .48, 7.96, 1); m.pipe([[-.12, 8.0, -.30], [-.12, 8.07, -.30], [.12, 8.07, -.30], [.12, 8.0, -.30]], .011, K['yellow'], 'steel', 8, bend=.03); m.rod(.022, .10, STEEL, 'steel', 12, at=(0, 8.02, 0)); m.push((0, 8.07, 0)); wheel(m, .15, K['red'], 5); m.pop()
    with m.mover('flap', (0, CEIL + .02, -18.9 - .34), (1, 0, 0), turn=-1.45): m.box(.66, .03, .66, 0x5f686a, 'tread', r=.004, at=(0, CEIL + .022, -18.9)); [m.box(.60, .04, .03, 0x5f686a, 'paint', r=.003, at=(0, CEIL - .005, -18.9 + q)) for q in (-.2, .2)] # in the floor of the bridge; it hangs down before the ladder's upper end while somebody goes through
    runs, r = streaks(), np.random.default_rng(8)
    with m.part('sail'): # rust under stringers and nuts, salt on the dark wells
        for s in (-1, 1):
            for z in np.arange(Z0 + .19, Z1, .72):
                for y in LEVELS + (CEIL - .10,):
                    for _ in range(int(r.choice([0, 1, 1, 2]))):
                        w, h, x = r.uniform(.07, .20), r.uniform(.25, .80), r.uniform(-.20, .20); yc = y - .012 - h / 2
                        if s > 0 and abs(z - DOOR) < .75 and yc - h / 2 < FLOOR + 2.0 or yc - h / 2 < FLOOR: continue
                        with on(s, yc, z + s * 0 + x, .006), m.push((0, 0, 0), ('x', 0)): m.print(runs[int(r.integers(7))], w, h, ink=int(r.choice([0x6e3c1c, 0x7d4722, 0x5a3a26])))
        for x in (-.80, -.5, .5, .85, 1.1):
            for y in (10.88, 9.26): h = r.uniform(.3, .7); m.push((x, y - h / 2, Z0 + .004)); m.print(runs[int(r.integers(7))], r.uniform(.08, .18), h, ink=0x5e351d); m.pop()
        for q in boat['masts'][:4]:
            R = q['r'] + .045
            for y in (9.06, 10.26, 11.46):
                for a in r.uniform(.2, 2.6, 3): h = r.uniform(.25, .6); m.push((R * np.sin(a), y - h / 2, q['at'][1] + R * np.cos(a)), ('y', a), ); m.print(runs[int(r.integers(7))], .075, h, at=(0, 0, .0055), ink=int(r.choice([0x6d3d20, 0x8d9692, 0x8d9692]))); m.pop()
    weather(m); return m
