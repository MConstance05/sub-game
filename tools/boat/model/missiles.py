# The missile rooms. Silos: three decks round sixteen tubes of 2.3 m, a way down the middle and one along each side. Cruise: twelve tubes of 1.24 m in two rows, the slanted
# surface-to-air tubes along the sides, the drone's tube below. Seen on photographs of an Ohio class boat: rust-red tubes, cream walls, red emergency lockers, pipes wherever there is room
from structure import *
import lived

RUST, RIM, CREAM, IVORY, FIRE = 0x6c3825, 0x552d1f, 0xb9b39d, 0xaab0a4, 0x7c1c16
inward = lambda s: ('y', -s * np.pi / 2)

def panel_row(m, l, h, d, names, seed=1, col=0x3a4145):
    """Electronics in cabinets side by side: l long, front at +z, zero in the middle of the floor edge in front"""
    rnd = np.random.default_rng(seed); n = len(names); w = l / n
    m.box(l, .08, d - .06, K['dark'], at=(0, .04, -d / 2 - .02)); m.box(l, h - .08, d, 0x5d676b, r=.008, at=(0, .08 + (h - .08) / 2, -d / 2))
    for k, name in enumerate(names):
        with m.push((-l / 2 + (k + .5) * w, 0, 0)):
            kind = int(rnd.integers(3)); face = [0x7d8785, 0x6b7578, 0x8a8f86][int(rnd.integers(3))]; m.box(w - .02, h - .12, .016, face, r=.005, at=(0, .09 + (h - .12) / 2, .006)); m.word(name, .026, at=(0, h - .085, .0147), ink=0x15181a); m.box(.014, .12, .02, K['steel'], 'steel', r=.004, at=(w / 2 - .05, h * .5, .02))
            rows = int((h - .34) / .17)
            for j in range(rows):
                y = .2 + j * .17; what = (kind + j) % 3; m.box(w - .14, .15, .012, [0x2a2f32, 0x394044, 0x59615f][int(rnd.integers(3))], 'plastic', r=.003, at=(-.02, y + .07, .016)); screws(m, [(-.02 + a * (w / 2 - .085), y + .07 + b) for a in (-1, 1) for b in (-.06, .06)], .003, z=.022)
                if what == 0: [m.box(w * .45, .006, .004, K['dark'], 'plastic', r=.001, at=(-.06, y + .03 + q * .014, .023)) for q in range(6)]; [m.dot([0x59e08a, 0x59e08a, 0xffb340][int(rnd.integers(3))], .0035, at=(w * .3, y + .04 + q * .022, .0228)) for q in range(4)]
                elif what == 1: [m.box(.034, .11, .012, 0x3a4145, 'plastic', r=.002, at=(-w * .36 + q * .042, y + .07, .026)) for q in range(int((w - .2) / .042))]; [m.dot(0x59e08a if rnd.random() > .15 else 0xffb340, .003, at=(-w * .36 + q * .042, y + .11, .0325)) for q in range(int((w - .2) / .042))]
                else: 
                    for q in range(int((w - .2) / .075)):
                        with m.push((-w * .34 + q * .075, y + .07, .022), ('x', np.pi / 2)): m.turned([[.021, 0], [.021, .016], [.016, .02], [.016, .026], [0, .026]], K['trim'], 'steel', 10)
def red_locker(m, w, h, d, name, glass=True, col=FIRE):
    """An emergency locker: its front at +z, zero in the middle of its back. Wide ones get two leaves"""
    lo = int(col == FIRE) * 0x020000; m.box(w, h, d, col - lo, 'paint', r=.006, at=(0, 0, d / 2)); n = 2 if w > .8 else 1; lw = (w - .03) / n; m.box(w + .004, .018, .012, K['dark'], r=.003, at=(0, -h / 2 + .012, d)); d > .3 and [m.box(.006, h - .16, d - .14, col - lo, 'paint', r=.003, at=(g * w / 2, 0, d / 2)) for g in (-1, 1)]
    for q in range(n):
        with m.push((-w / 2 + .015 + (q + .5) * lw, 0, d)):
            g = -1 if n == 2 and q == 1 else 1; m.box(lw - .012, h - .05, .014, col, r=.005, at=(0, .008, .006)); m.box(lw - .09, h - .15, .006, col, r=.004, at=(0, .008, .0145)) # a leaf with a pressed field
            [m.box(.02, .07, .018, 0x3c3f40, 'steel', r=.004, at=(-g * (lw / 2 - .008), y, .012)) for y in (-h * .3, h * .3)]
            m.box(.04, .15, .012, 0x2b2d2e, 'plastic', r=.006, at=(g * (lw / 2 - .06), 0, .021)); m.box(.018, .1, .022, K['steel'], 'steel', r=.005, at=(g * (lw / 2 - .06), .005, .032))
            for v in range(5): m.box(min(.22, lw * .5), .007, .008, 0x2a1210 if col == FIRE else K['dark'], r=.002, at=(0, -h * .36 + v * .018, .0185))
            if q == 0: m.box(min(.34, lw * .8), .085, .003, 0xcfcbbb, 'plastic', r=.001, at=(0, h * .3, .0185)); m.word(name, min(.042, lw * .1), at=(0, h * .3 + .008, .0208), ink=0x1a1a1a); m.word('SEALED  ' + str(100 + int(m.rnd.integers(900))), .013, at=(0, h * .3 - .028, .0208), ink=0x6b1a14)
            else: m.push((0, h * .28, .018)); sign(m, int(m.rnd.integers(9)), .17); m.pop()
def reel(m, r=.24):
    """A fire hose on its reel, front at +z"""
    m.hold((0, 0, .019), (0, 0, -1), .6, col=K['trim'], wide=(.1, .1))
    with m.push((0, 0, .02), ('x', np.pi / 2)): m.turned([[0, 0], [r, 0], [r, .012], [.05, .012], [.05, .15], [r, .15], [r, .162], [0, .162]], FIRE, 'paint', 30)
    a = np.linspace(0, 2 * np.pi * 7, 150); q = r * .55 + .02 * a / 6.28; m.pipe(np.stack([np.cos(a) * np.minimum(q, r * .9), np.sin(a) * np.minimum(q, r * .9), .10 + .035 * np.sin(a / 2)], -1), .019, 0x9d5b3b, 'cloth', 7, step=1); m.pipe([[r * .85, 0, .10], [r * 1.05, -.2, .1], [r * .9, -.5, .09], [r * .6, -.42, .1]], .019, 0x9d5b3b, 'cloth', 7, bend=.1); m.turned([[.03, 0], [.022, .03], [.016, .16], [.022, .17], [0, .17]], K['brass'], 'steel', 12, at=(r * .6, -.42, .1)); wheel_ = m.push((0, 0, .2), ('x', np.pi / 2)); wheel(m, .06); m.pop()

SIGNS = [('CAUTION', 'HIGH PRESSURE GAS', 0xd9b01c), ('DANGER', 'TUBE PRESSURISED', 0xb3261b), ('NOTICE', 'TWO PERSONS REQUIRED', 0x2c5c8f), ('CAUTION', 'DRAIN BEFORE OPENING', 0xd9b01c), ('NOTICE', 'LOG EVERY ENTRY', 0x2c5c8f)]
def sign(m, k, w=.2):
    """A small plate with a warning on it, its back at zero"""
    a, b, c = SIGNS[k % len(SIGNS)]; m.box(w, w * .62, .003, 0xd6d3c6, 'plastic', r=.001, at=(0, 0, .002)); m.box(w - .012, w * .2, .001, c, 'plastic', r=0, at=(0, w * .18, .004)); m.word(a, w * .13, at=(0, w * .18, .0052), ink=0x17150f if c == 0xd9b01c else 0xf2efe6); m.word(b, w * .085, at=(0, -w * .06, .0042), ink=0x1c1c1c); m.word(f'TM 4410-{20 + k}', w * .05, at=(0, -w * .2, .0042), ink=0x555555); [m.rod(.004, .003, K['steel'], n=6, at=(x * (w / 2 - .01), y * (w * .31 - .01), .004)) for x in (-1, 1) for y in (-1, 1)] if False else None
def notes(m, n=3, seed=0, board=True):
    """Paper: a list on a clipboard, sheets held with tape"""
    rnd = np.random.default_rng(seed); board and m.box(n * .2 + .32, .36, .01, 0x5b4630, 'cloth', r=.002, at=((n - 1) * .1175, 0, -.005))
    for k in range(n):
        with m.push((k * .235 + rnd.uniform(-.01, .01), rnd.uniform(-.03, .03), .002), ('z', rnd.uniform(-.03, .03))):
            m.box(.19, .26, .002, 0xcfccbf if k % 2 else 0xd8d6cc, 'cloth', r=0); m.word(['WATCH BILL', 'CHECK LIST', 'ROUTE OF LOADS', 'VALVE LINE-UP'][int(rnd.integers(4))], .016, at=(0, .105, .0026), ink=0x1c1c1c); [m.box(rnd.uniform(.09, .15), .003, .0006, 0x55585a, 'cloth', r=0, at=(-.01, .08 - q * .016, .0019)) for q in range(11)]; m.box(.05, .018, .0008, 0xa9a68c, 'plastic', r=0, at=(0, .128, .0023))
def dress(m, R, h, seed, seams=(), skip=(), dark=RIM, pipe=IVORY):
    """What a big tube carries all round: weld seams, conduits with junction boxes, warnings, stencils. skip: angles kept free, each (from, to)"""
    rnd = np.random.default_rng(seed)
    for y in seams: m.turned([[R, y - .012], [R + .005, y - .004], [R + .005, y + .004], [R, y + .012]], dark, 'paint', 56)
    at = lambda a, y, out=0.: m.push((np.sin(a) * (R + out), y, np.cos(a) * (R + out)), ('y', a)); free = lambda a: not any(u <= a <= v for u, v in skip)
    for a in np.arange(-np.pi, np.pi, .42) + rnd.uniform(-.05, .05):
        if not free(a): continue
        k = int(rnd.integers(5))
        if k < 2: # a conduit with a box on it
            y = rnd.uniform(.9, min(1.5, h - .5)); rr = .011; P = lambda b, yy, o=.022: [np.sin(b) * (R + o), yy, np.cos(b) * (R + o)]
            m.pipe([P(a, h), P(a, y)], rr, pipe if k else K['cable'], 'paint' if k else 'rubber', 7); [m.box(.05, .016, .03, K['trim'], 'steel', r=.002, at=P(a, e, .014)) for e in np.arange(y + .3, h - .05, .55)]
            with at(a, y): m.box(.15, .2, .09, [0x8d938b, IVORY][k], r=.008, at=(0, 0, .03)); m.box(.13, .18, .006, [0x7d837c, 0x9da398][k], r=.004, at=(0, 0, .077)); m.word(['JB ', 'TS '][k] + str(int(rnd.integers(10, 99))), .02, at=(0, .05, .0804), ink=0x15181a); m.dot(0x59e08a, .004, at=(.04, -.05, .0804)); m.pipe([[.03, -.1, .035], [.03, -.2, .03], [.06, -.27, .018], [.06, -.285, -.035]], .009, K['cable'], 'rubber', 6, bend=.05); m.box(.05, .05, .024, K['trim'], 'steel', r=.006, at=(.06, -.282, .002))
        elif k == 2:
            with at(a, rnd.uniform(1.3, 1.55), .012): sign(m, int(rnd.integers(9)))
        elif k == 3: # a thin line of steel tube with a small valve
            P = lambda yy: [np.sin(a) * (R + .03), yy, np.cos(a) * (R + .03)]; m.pipe([P(.03), P(h)], .008, K['brass'] if seed % 2 else K['steel'], 'steel', 6); m.push(P(.95)); m.box(.04, .05, .04, K['brass'], 'steel', r=.005); m.box(.012, .012, .07, [K['green'], K['red'], K['blue']][seed % 3], r=.003, at=(0, 0, .045)); m.box(.012, .07, .012, [K['green'], K['red'], K['blue']][seed % 3], r=.003, at=(0, -.02, .08)); m.pop(); [m.box(.03, .014, .03, K['trim'], 'steel', r=.002, at=P(e)) for e in np.arange(.5, h, .6)]
        else:
            with at(a, rnd.uniform(.5, .7), .008): m.word(['LIFT HERE', 'FR 36', 'NO STEP', 'SEAM 4', 'INSP 11/26'][int(rnd.integers(5))], .035, ink=0xc9bfae if dark == RIM else 0x4b5257)
def silo(m, d, i, x, z, r=1.15):
    """One tube where it passes through a deck"""
    s = np.sign(x); lo = d.y - .0; hi = d.top if d.top is not None else float(np.sqrt(SKIN ** 2 - (abs(x) - .2) ** 2)) + .1; h = hi - lo; no = f'{i + 1}'
    with m.part(f'silo.{i}'):
        with m.push((x, lo, z)):
            m.turned([[r, 0], [r, h]], RUST, 'paint', 56)
            m.turned([[r + .09, 0], [r + .09, .018], [r + .02, .022], [r + .012, .07], [r, .075]], RIM, 'paint', 56) # where it stands in the deck
            for a in np.arange(28) * 2 * np.pi / 28: m.rod(.013, .016, RIM, 'paint', n=6, at=(np.cos(a) * (r + .057), .018, np.sin(a) * (r + .057)))
            for y in ((h * .78,) if d.top is not None else (1.05, 1.9)): # a flanged joint
                m.turned([[r, y - .06], [r + .055, y - .055], [r + .06, y - .05], [r + .06, y - .004], [r + .045, y], [r + .06, y + .004], [r + .06, y + .05], [r + .055, y + .055], [r, y + .06]], RIM, 'paint', 56)
                for a in np.arange(36) * 2 * np.pi / 36 + .05: m.rod(.012, .15, 0x4b382f, 'steel', n=6, at=(np.cos(a) * (r + .034), y - .075, np.sin(a) * (r + .034)))
            a0 = np.pi / 2; g = .62; dress(m, r, h, i * 7 + d.no, seams=(h * .36, h * .58) if d.top is not None else (.5, 1.27), skip=[(a0 - g, a0 + g), (-a0 - g, -a0 + g)] + ([(-.55, .55)] if i < 14 else []) + ([(-9, -np.pi + .55), (np.pi - .55, 9)] if i > 1 else []))
            for side_, turn in (('mid', -s * np.pi / 2), ('out', s * np.pi / 2)): # what one sees from the ways
                with m.push((0, 0, 0), ('y', turn)):
                    R = r + .002
                    with m.push((0, d.no == 1 and 1.74 or 1.62, 0), ('y', .22 if side_ == 'out' and d.no > 1 else 0)): # the number on a pale field
                        for q in (-.14, .14): pass
                        label(m, R, .27, .27, 0xb9b29c); m.push((0, 0, R + .006)); m.word(no, .18, ink=0x1a1a1a); m.pop()
                    if side_ == 'mid' or d.no > 1: rail_round(m, f'silos.{d.no}', R, (1.42, 1.45, 1.30)[d.no - 1] if side_ == 'mid' else 1.375)
                    if side_ == 'mid' and d.no == 2: # the door to the missile: bolted, with a handle on both sides
                        with m.push((0, 1.02, 0)): hatch(m, R, .62, .78)
                    elif d.no == 3 and side_ == 'mid':
                        with m.push((0, .85, 0)): hatch(m, R, .5, .5)
                    elif side_ == 'out' and d.no > 1: 
                        with m.push((-.12, .95, R - .03)): cabinet(m, .46, .62, .17, IVORY, f'TUBE {no}'); [m.pipe([[q, .31, .08], [q, .42, .08], [q + .02, .55, .03], [q + .02, h - .97, .03]], .012, K['cable'], 'rubber', 6, bend=.05) for q in (-.12, -.04, .05)]
                    for q, rr, c, su in ((.46, .024, IVORY, 'paint'), (.56, .016, K['steel'], 'steel'), (-.52, .03, IVORY, 'paint')): # pipes up its side
                        a = q / r; X, Z = np.sin(a) * (r + rr + .02), np.cos(a) * (r + rr + .02); m.pipe([[X, 0, Z], [X, h, Z]], rr, c, su, 9); [m.box(.07, .022, .044, K['trim'], 'steel', r=.003, at=(X, y, Z - .012)) for y in np.arange(.4, h, .7)]
                    if d.no == 1 and side_ == 'mid': # the drive of the lid: cylinder, rod, lock
                        with m.push((.0, 2.32 if False else .62, r + .09)): m.rod(.05, .55, IVORY, 'paint', 16, at=(0, -.2, 0)); m.rod(.022, .5, 0x8f9496, 'steel', 12, at=(0, .35, 0)); m.box(.2, .07, .12, RIM, r=.008, at=(0, -.22, -.03)); m.box(.2, .07, .12, RIM, r=.008, at=(0, .38, -.03)); m.pipe([[.05, -.1, 0], [.14, -.1, 0], [.14, -.6, -.06]], .012, K['steel'], 'steel', 7, bend=.03)
def label(m, R, w, h, col):
    a = np.linspace(-w / 2 / R, w / 2 / R, 9); P = np.stack([np.stack([np.sin(a) * (R + .002), 0 * a + y, np.cos(a) * (R + .002)], -1) for y in (-h / 2, h / 2)]); N = np.stack([np.sin(a), 0 * a, np.cos(a)], -1); i = np.arange(8); f = np.concatenate([np.stack([i, i + 1, i + 10], -1), np.stack([i, i + 10, i + 9], -1)]); m.add(P, np.stack([N, N]), np.stack([np.stack([a * R, 0 * a + y], -1) for y in (0, h)]), f, col, 'paint')
def hatch(m, R, w, h):
    """A curved cover on a tube of radius R, with its bolts and two grips; round 0, looking to +z"""
    for t, k, col in ((.03, 1.0, RIM), (.05, .8, RUST)):
        a = np.linspace(-w * k / 2 / R, w * k / 2 / R, 9); H = h / 2 - (1 - k) * w / 2; o = np.concatenate([np.stack([a, np.full(9, -H)], -1), np.stack([a[::-1], np.full(9, H)], -1)]); P = np.stack([np.sin(o[:, 0]) * (R + t), o[:, 1], np.cos(o[:, 0]) * (R + t)], -1); N = np.stack([np.sin(o[:, 0]), 0 * o[:, 0], np.cos(o[:, 0])], -1); i = np.arange(8); m.add(P, N, o * [R, 1], np.concatenate([np.stack([i, i + 1, 16 - i], -1), np.stack([i, 16 - i, 17 - i], -1)]), col, 'paint')
        Q = P - N * (t + .004); q = np.concatenate([P, P[:1]]); b = np.concatenate([Q, Q[:1]]); S = np.stack([b, q], 1); d_ = np.gradient(q, axis=0); n = unit(np.cross(d_, np.concatenate([N, N[:1]]))); g = np.arange(38).reshape(-1, 2); w_ = np.stack([g[:-1, 0], g[1:, 0], g[1:, 1], g[:-1, 1]], -1); ln = np.append(0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))); m.add(S, np.repeat(n[:, None], 2, 1), np.stack([np.repeat(ln[:, None], 2, 1), np.repeat([[0, t]], 19, 0)], -1), np.concatenate([w_[:, [0, 1, 2]], w_[:, [0, 2, 3]]]), col, 'paint')
    bolts = [(x, y) for x in np.linspace(-.45, .45, 5) for y in (-.455, .455)] + [(x, y) for x in (-.45, .45) for y in np.linspace(-.3, .3, 4)]
    for x, y in bolts:
        a = x * w / R
        with m.push((np.sin(a) * (R + .03), y * h, np.cos(a) * (R + .03)), ('y', a), ('x', np.pi / 2)): m.rod(.013, .02, 0x5b4a40, 'steel', n=6)
    for s in (-1, 1): 
        with m.push((s * w * .26, 0, R + .045), ('y', s * .2)): handle(m, .2, .05, .010, K['steel'])
    m.push((0, h * .3, R + .0535)); m.word('ACCESS  2 PERSON RULE', .022, ink=0xe8e4d8); m.pop()

def between(m, d, z, s, k, h):
    full = lambda x: h if d.top is not None else float(np.sqrt((SKIN - .12) ** 2 - x * x)) - d.y # under the hull itself everything goes on up to the lagging
    """What fills the gap between two tubes, 0.7 m wide: valves, starters, a cable shaft. It looks both ways"""
    x0, x1 = .84, 2.98; mid = (x0 + x1) / 2
    for face, x in ((-1, x0), (1, x1)): # towards the middle, towards the side
        with m.push((s * x, d.y, z), ('y', s * face * np.pi / 2)): # +z looks out of the gap, x runs across it
            w = .64 if face < 0 else .6; kind = (k + (face > 0) * 2) % 4
            m.box(w, .1, .3, K['graphite'], at=(0, .05, -.16))
            if kind == 0: m.box(w, 1.25, .34, CREAM, r=.01, at=(0, .72, -.18)); m.push((0, .72, -.01)); cabinet(m, w - .06, 1.15, .012, CREAM, 'GAS PRESSURE'); m.pop(); [m.push((-.14 + q * .14, 1.0, .03)) and (gauge(m, .05, turn=.5 + .1 * q, name=['N2', 'GEN', 'TUBE'][q]) or m.pop()) for q in range(3)]
            elif kind == 1:
                for q in range(3): m.pipe([[-.2 + q * .2, .0, -.1], [-.2 + q * .2, full(x), -.1]], .04, IVORY, 'paint', 12); m.push((-.2 + q * .2, .7 + .28 * q, -.1), ('x', -np.pi / 2)); valve(m, .04, IVORY, [K['red'], K['green'], K['blue']][q]); m.pop(); m.pipe([[-.2 + q * .2, .35, -.1], [-.2 + q * .2, .5, -.1]], .0412, [K['red'], K['green'], K['blue']][q], 'paint', 12)
                m.box(w, .04, .05, K['trim'], 'steel', at=(0, 1.75, -.1))
            elif kind == 2:
                m.box(w, 1.5, .3, 0x6c757a, r=.01, at=(0, .85, -.16))
                for q in range(3): m.push((0, .38 + q * .46, -.005)); m.box(w - .06, .42, .014, 0x7d878c, r=.004); m.box(.05, .08, .03, [K['red'], K['dark'], K['dark']][q], 'plastic', r=.004, at=(w * .32, 0, .02)); m.word(['LID', 'DRAIN PUMP', 'HEATER'][q], .024, at=(-.06, .14, .0076), ink=0x15181a, back=0xb9bbb4); [m.dot(c, .006, at=(w * .32, .1 + j * .03, .0075)) for j, c in enumerate((0x59e08a, 0xffb340))]; m.pop()
            else:
                red = m.push((0, 1.12, -.2)); red_locker(m, w - .08, .72, .2, ['FIRE HOSE', 'SCBA', 'EAB MASKS', 'FOAM'][(k + d.no) % 4]); m.pop(); m.push((-.14, .1, -.08)); extinguisher(m); m.pop(); m.push((.14, .1, -.08)); extinguisher(m); m.pop()
    m.box(x1 - x0 - .5, h, .3, 0x8d8875, at=(s * mid, d.y + h * .5, z)); d.top is None and m.box(1.1, .3, .28, 0x8d8875, at=(s * (x0 + .8), d.y + h + .1, z)) # a cable shaft up through the decks; no view through
    for face, x in ((-1, x0 + .25), (1, x1 - .25)):
        with m.push((s * x, d.y, z), ('y', s * face * np.pi / 2)):
            rnd = np.random.default_rng(k * 5 + int(s) + d.no)
            for q in range(7): m.pipe([[-.24 + q * .035, 0, .025], [-.24 + q * .035, full(x), .025]], rnd.uniform(.009, .015), K['cable'] if q % 3 else 0x5b2a20, 'rubber', 6)
            for y in np.arange(.3, h, .5): m.box(.28, .025, .012, K['trim'], 'steel', r=.002, at=(-.135, y, .046))
            m.pipe([[.07, 0, .05], [.07, full(x), .05]], .045, IVORY, 'paint', 12); m.pipe([[.2, 0, .04], [.2, full(x), .04]], .028, 0x8f9790, 'paint', 10); [m.box(.34, .03, .02, K['trim'], 'steel', r=.002, at=(.13, y, .006)) for y in np.arange(.4, h, .9)]

def shelves(m, l, h, dp, kind, seed=2):
    """Stowage against the side: uprights, shelves, what is on them, straps or a net in front. Front at +z, zero in the middle of the floor edge in front"""
    rnd = np.random.default_rng(seed); n = int(round(l / 1.2)); w = l / n; rows = 4 if h > 1.5 else 3
    for k in range(n + 1): [m.box(.035, h, .035, K['trim'], 'steel', r=.003, at=(-l / 2 + k * w + (.02 if k == 0 else -.02 if k == n else 0), h / 2, z)) for z in (-.02, -dp + .02)]
    for j in range(rows):
        y = .08 + j * (h - .1) / rows; m.box(l, .018, dp, K['trim'], 'steel', r=.003, at=(0, y, -dp / 2)); m.box(l, .05, .012, K['trim'], 'steel', r=.002, at=(0, y + .02, .0)); H = (h - .1) / rows - .06
        for k in range(n):
            x = -l / 2 + k * w + .05
            while x < -l / 2 + (k + 1) * w - .12:
                what = kind if kind != 'food' else ['tins', 'box', 'box', 'sack'][int(rnd.integers(4))]; room = -l / 2 + (k + 1) * w - .04 - x
                if what == 'tins':
                    for a in range(3):
                        for b in range(2):
                            if H > .26 or b == 0: m.turned([[.048, 0], [.05, .004], [.05, .112], [.048, .116], [0, .114]], K['steel'] if a else 0xb8b2a4, 'steel', 12, at=(x + .055, y + .01 + b * .118, -.07 - a * .105)); m.turned([[.0515, .015], [.0515, .1]], [0x9c2b20, 0x2e5c34, 0xb98a2c, 0x35506a][int(rnd.integers(4))], 'plastic', 12, at=(x + .055, y + .01 + b * .118, -.07 - a * .105))
                    x += .115
                elif what == 'sack': bw = min(room, .34); m.soft(bw, min(H, .17), dp * .8, 0xb9ab8c, 'cloth', 3.5, 6, at=(x + bw / 2, y + .01 + min(H, .17) / 2, -dp / 2)); x += bw + .02
                elif what == 'case': bw = min(room, rnd.uniform(.4, .58)); bh = H * rnd.uniform(.7, .95); c = [0x3b4a3f, 0x45505a, 0x2c2f31][int(rnd.integers(3))]; m.box(bw, bh, dp * .86, c, 'plastic', r=.02, at=(x + bw / 2, y + .012 + bh / 2, -dp / 2)); [m.box(.05, .04, .02, K['steel'], 'steel', r=.003, at=(x + bw * q, y + bh * .72, -dp * .06)) for q in (.25, .75)]; m.pipe([[x + bw * .4, y + bh * .4, -dp * .06], [x + bw * .4, y + bh * .4, -.0], [x + bw * .6, y + bh * .4, -.0], [x + bw * .6, y + bh * .4, -dp * .06]], .008, K['dark'], 'plastic', 6, bend=.01); m.push((x + bw / 2, y + bh * .18, -dp * .06 + .002)); m.word(['SPARE PUMP', 'VALVE SET', 'TEST SET 4', 'FILTERS', 'SEALS', 'CABLES'][int(rnd.integers(6))], .022, ink=0xd8d8d0); m.pop(); x += bw + .03
                else: bw = min(room, rnd.uniform(.24, .4)); bh = H * rnd.uniform(.65, .97); m.box(bw, bh, dp * .8, [0x9a7b52, 0xa38560, 0x8c6f4a][int(rnd.integers(3))], 'cloth', r=.004, at=(x + bw / 2, y + .01 + bh / 2, -dp / 2 - .02)); m.box(.05, bh, .0016, 0xc2ad84, 'plastic', r=0, at=(x + bw / 2, y + .01 + bh / 2, -dp * .1 - .0186)); m.push((x + bw * .3, y + bh * .3, -dp * .1 - .017)); m.word(['FLOUR', 'RICE', 'COFFEE', 'BEANS', 'PASTA', 'MILK PWD'][int(rnd.integers(6))], .026, ink=0x2b2620); m.pop(); x += bw + .015
        if kind == 'food' or j: m.pipe([[-l / 2 + .02, y + H * .5, -.01], [-l / 2 + .02, y + H * .5, .02], [l / 2 - .02, y + H * .5, .02], [l / 2 - .02, y + H * .5, -.01]], .006, K['steel'], 'steel', 6, bend=.012) # the bar that keeps it in when the boat leans
def gear(m, l, h, dp):
    """Damage control: shoring beams, plugs, pumps, hoses, in an open red frame"""
    m.box(l, .05, dp, FIRE, r=.005, at=(0, .05, -dp / 2)); m.box(l, .05, dp, FIRE, r=.005, at=(0, h - .03, -dp / 2)); [m.box(.05, h, .05, FIRE, r=.005, at=(x, h / 2, z)) for x in np.linspace(-l / 2 + .03, l / 2 - .03, 6) for z in (-.03, -dp + .03)]
    u = l / 5; x0 = -l / 2
    for k in range(9): m.box(1.72, .085, .085, 0xb08a58, 'wood', r=.004, at=(x0 + u * .5, .125 + (k // 3) * .095, -.1 - (k % 3) * .1)) # timber
    for k in range(7): m.turned([[.0, 0], [.03 + k * .006, 0], [.012 + k * .003, .2], [0, .2]], 0xb08a58, 'wood', 14, at=(x0 + .12 + k * .24, h * .5, -.14)); 
    m.box(u - .1, .02, dp - .1, K['trim'], 'steel', at=(x0 + u * .5, h * .5 - .01, -dp / 2)); m.push((x0 + u * .5, h - .07, .003)); m.box(.7, .09, .01, K['white'], r=.002); m.word('SHORING AND PLUGS', .05, at=(0, 0, .0055), ink=FIRE); m.pop()
    for q in (0, 1): # two portable pumps
        with m.push((x0 + u * (1.28 + q * .46), .064, -dp / 2 + .05)): m.box(.42, .04, .36, K['dark'], at=(0, .03, 0)); m.soft(.24, .3, .24, K['blue'], 'paint', 3, 7, at=(-.05, .19, 0)); m.turned([[.11, 0], [.11, .18], [.07, .22], [0, .22]], K['graphite'], 'paint', 18, at=(-.05, .3, 0)); m.pipe([[.07, .2, 0], [.16, .2, 0], [.16, .36, 0]], .035, K['brass'], 'steel', 12, bend=.04); m.pipe([[-.2, .05, .17], [-.2, .56, .17], [.2, .56, .17], [.2, .05, .17]], .013, K['steel'], 'steel', 8, bend=.05)
    m.box(l - .06, .04, .03, FIRE, r=.004, at=(0, h * .76, -dp + .03))
    for q in range(3): m.push((x0 + u * (1.25 + q * .28), h * .76, -.16)); reel(m, .17); m.pop()
    for q in range(4): m.push((x0 + u * (2.2 + q * .2), h * .41 + .074, -.22)); m.box(.3, h * .82, .3, 0x84211a, r=.01); m.box(.26, h * .74, .01, FIRE, r=.004, at=(0, 0, .152)); m.word(['PIPE KITS', 'PATCHES', 'DRY SUITS', 'LAMPS'][q], .034, at=(0, h * .28, .158), ink=0xf0ece0); m.box(.016, .09, .016, K['steel'], 'steel', at=(.1, 0, .162)); m.pop()
    for q in range(4): m.push((x0 + u * (3.3 + q * .36), .074, -.18)); m.turned([[0, 0], [.085, 0], [.09, .02], [.09, .5], [.06, .56], [.02, .58], [.02, .64], [0, .64]], K['yellow'] if q % 2 else K['trim'], 'paint', 18); m.pop() # air bottles
    for q in range(5): m.push((x0 + u * (3.25 + q * .33), h * .56 + .138, -.1)); m.soft(.2, .24, .16, [0x1c1e20, 0x2b2d2f][q % 2], 'rubber', 3, 6); m.soft(.15, .09, .03, 0x3b5560, 'gloss', 3, 5, at=(0, .03, .075)); m.turned([[.04, 0], [.045, .05], [0, .055]], K['dark'], 'plastic', 12, at=(0, -.13, .05)); m.pop()
    m.box(u * 1.7, .02, dp - .1, K['trim'], 'steel', at=(x0 + u * 4.1, h * .56, -dp / 2))
def airplant(m, l, h, dp, to):
    """Scrubbers, burners and oxygen makers behind one another, each with its pipes"""
    u = l / 4
    for k in range(4):
        with m.push((-l / 2 + (k + .5) * u, 0, 0)):
            m.box(u - .12, .1, dp, K['graphite'], at=(0, .05, -dp / 2))
            if k % 2 == 0:
                m.box(u - .2, h - .3, dp - .08, 0x8d9a93, r=.014, at=(0, .1 + (h - .3) / 2, -dp / 2)); m.push((-.4, .95, -.03)); monitor(m, f'air.{k}', .42, .3, .03, handles=False, buttons=False); m.pop(); m.word(['CO2 SCRUBBER', '', 'H2 BURNER'][k], .05, at=(.25, h - .32, -.0385), ink=0x15181a); 
                for q in range(3): m.push((.12 + q * .2, 1.05, -.03)); gauge(m, .07, turn=.4 + .15 * q, name=['FLOW', 'TEMP', 'PRESS'][q]); m.pop()
                for q in range(9): m.box(u * .7, .012, .01, K['dark'], 'plastic', r=.002, at=(0, .22 + q * .035, -.036))
                e = u / 2 - .1; [(m.box(.008, h - .5, dp - .26, 0x8d9a93, r=.004, at=(g * e, .1 + (h - .3) / 2, -dp / 2)), [m.rod(.008, .006, K['steel'], n=6, at=(0, 0, 0)) for _ in ()], m.box(.012, .05, dp - .1, K['graphite'], r=.003, at=(g * e, .17, -dp / 2)), m.push((g * (e + .0045), h * .55, -dp / 2), ('y', g * np.pi / 2)), m.box(.2, .11, .003, K['steel'], 'steel', r=.001), m.word('ISOLATE BEFORE OPENING', .012, at=(0, .02, .0018), ink=0x15181a), m.word(f'SER {int(m.rnd.integers(1000, 9999))}', .016, at=(0, -.02, .0018), ink=0x15181a), m.pop()) for g in (-1, 1)]; [m.turned([[rr + .0, 0], [rr + .05, 0], [rr + .05, .014], [rr, .018]], 0x7d8a84, 'paint', 18, at=(x, h - .2, -dp / 2)) for x, rr in ((-.7, .09), (.7, .06))]; m.pipe([[-.7, h - .25, -dp / 2], [-.7, to, -dp / 2]], .09, 0xb9c2b8, 'lagging', 16); m.pipe([[.7, h - .25, -dp / 2], [.7, to, -dp / 2]], .06, IVORY, 'paint', 14)
            else:
                for q in (-.55, .0, .55): m.turned([[.0, .1], [.17, .1], [.2, .16], [.2, h - .52], [.19, h - .45], [.15, h - .39], [.1, h - .355], [.05, h - .34], [.05, h - .26], [0, h - .26]], [0x9aa09b, 0x55707c, 0x9aa09b][int((q + .55) / .55 + .01)], 'paint', 26, at=(q, 0, -dp / 2)); [m.turned([[.205, y], [.205, y + .04]], K['steel'], 'steel', 26, at=(q, 0, -dp / 2)) for y in (.45, h - .7)]; m.pipe([[q, h - .3, -dp / 2], [q, h - .1, -dp / 2], [q + .25, h - .1, -dp / 2]], .022, K['brass'], 'steel', 9, bend=.05); m.push((q, .85, -dp / 2 + .202)); m.word('OXYGEN' if q else 'HYDROGEN', .045, ink=0x15181a); m.pop()
                m.pipe([[-.9, h - .1, -dp / 2], [.9, h - .1, -dp / 2]], .024, K['brass'], 'steel', 9); m.push((.3, h - .1, -dp / 2), ('y', np.pi / 2), ('z', np.pi / 2)); valve(m, .024, K['brass'], K['green']); m.pop()

def side_of(m, d, id):
    b = d.box(id); s = np.sign(b[0]); return s, b, m.push((s * (abs(b[0]) - b[3] / 2), b[1] - b[4] / 2, b[2]), inward(s))

def floors(m, d, no):
    """Under the crown: a poured grey coat, plates down the middle. In the middle: nonslip, rubber where people stand. Below: checker plate everywhere, over the bilge"""
    if no == 1: deck(m, d, 0x66706f, 'epoxy', mats=[(0, -6.75, 1.0, .9)]); walkway(m, d, 0, -6.1, 18.1, .84, 1.5, 0x5b6567)
    elif no == 2: deck(m, d, 0x4a5356, 'grit', mats=[(0, z, .96, 3.0) for z in (-2.8, 3.2, 9.2, 15.2)]); [walkway(m, d, s * 3.72, z, z + 2.4, .8, 1.2) for s in (-1, 1) for z in (-4.6, 1.4, 7.4, 13.4)]
    else: deck(m, d, 0x4f585b, 'plate'); [m.box(.05, .004, l, K['yellow'], 'grit', r=.001, at=(s * .52, d.y + .002, z), skip='y') for s in (-1, 1) for z, l in ((6.2, 23.0),)]
def silos(no):
    def room(boat):
        m = Room(); m.boat = boat; d = Deck(boat, no, -7.6, 18.5); y = d.y; h = (d.top if d.top is not None else 5.4) - y; m.air = [[-.74, y, d.z0], [.74, min(y + h, y + 2.5), d.z1]]; m.eye = [0, y + 1.5, 6.2]; side = lambda z: float(d.half(y, z, .09))
        lining(m, d, col=CREAM); ribs(m, d, col=IVORY); floors(m, d, no)
        for end, doors, label_ in ((0, ['command-silos.upper'] if no == 1 else ['command-silos'] if no == 2 else [], 'FRAME 32   MISSILE ROOM'), (1, ['silos-reactor'] if no == 1 else [], 'FRAME 49   REACTOR PASSAGE')): bulkhead(m, d, end, doors, col=CREAM, label=label_)
        for i in range(16): t = d.parts[f'silo.{i}']['tube'][0]; silo(m, d, i, t[0], t[2])
        zs = [-4.3 + 1.5 + 3 * k for k in range(7)]
        for k, z in enumerate(zs): [between(m, d, z, s, k + (s > 0), h) for s in (-1, 1)]
        roof(m, d, col=CREAM, girders=(-.78, .78)) if no > 1 else None
        ya = y + (2.38 if no == 1 else h - .30)
        pipes(m, d, [(-.52, ya, .04, 'FIRE MAIN', (1.2, 12.1)), (-.38, ya + .02, .022, 'HP AIR', ()), (.40, ya, .034, 'HYDRAULIC', (7.1,)), (.53, ya + .01, .03, 'CHILL WATER', ())], z0=-5.9 if no > 1 else None, rise=(.26, 0) if no > 1 else (0, 0)); tray(m, d, .18, ya + (.05 if no == 1 else .01), .24, 7)
        lights(m, d, [(-.12, z) for z in np.arange(-6.6, 18, 2.0)] if no > 1 else [(-.12, z, 2.22) for z in np.arange(-6.6, 18, 2.0)], w=.24, l=.95)
        if no == 1:
            lights(m, d, [(s * 2.2, -6.5, 2.2) for s in (-1, 1)])
            with m.push((3.16, y, -6.5), inward(1)): shelves(m, 1.45, 1.15, .42, 'case', 4)
            note(m, 'silos.1', 'store', (-3.28, y + .53, -6.02), (0, 1, 0), stand=(-2.5, y, -6.02, -np.pi / 2), holds=['plug'], name='kit')
            with m.push((-3.28, y, -6.02), inward(-1)): m.box(.9, .05, .42, K['graphite'], r=.006, at=(0, .025, 0)); m.box(.92, .42, .44, FIRE, r=.012, at=(0, .26, 0)); m.box(.95, .07, .47, FIRE, r=.014, at=(0, .495, 0)); [m.box(.05, .09, .02, K['steel'], 'steel', r=.004, at=(q, .46, .235)) for q in (-.28, .28)]; m.word('FLOODING KIT', .07, at=(0, .3, .2212), ink=0xece6d8); m.word('PLUGS  WEDGES  SHORES', .03, at=(0, .2, .2212), ink=0xece6d8); [m.pipe([[g * .46, .30, -.08], [g * .50, .30, -.08], [g * .50, .30, .08], [g * .46, .30, .08]], .009, K['steel'], 'steel', 8, bend=.02) for g in (-1, 1)]
        else:
            lights(m, d, [(s * 3.75, z) for s in (-1, 1) for z in np.arange(-6.5, 18, 2.6)], w=.22); hs = h - .30
            for s in (-1, 1): duct(m, d, s * 4.3, y + h - .16, .36, .22); pipes(m, d, [(s * 3.35, y + h - .28, .04, 'SEA WATER' if no == 3 else 'FRESH WATER', (-1.7, 10.3)), (s * 3.48, y + h - .27, .022, 'LP AIR', ())], z0=-5.6, rise=(.25, 0))
        for z in np.arange(-3, 17, 5.0): air(m, -.28, y + 2.14, z)
        lanterns(m, d, [(-1.1, 1.95, d.z0 + .17, 0), (1.1, 1.95, d.z0 + .17, 0), (-.62, 2.0, d.z1 - .17, np.pi)])
        if no == 2:
            for id, names in (('lockers.port', ['BREATHING AIR', 'BREATHING AIR', 'FIRE SUITS', 'FOAM', 'THERMAL CAMERA', 'ESCAPE SUITS']), ('lockers.star', ['BREATHING AIR', 'FIRE SUITS', 'FIRE SUITS', 'FOAM', 'MEDICAL', 'ESCAPE SUITS'])):
                s, b, p = side_of(m, d, id)
                with m.part(id):
                    with p: n = len(names); w = b[5] / n; [(m.push((-b[5] / 2 + (k + .5) * w, b[4] / 2, -b[3])), red_locker(m, w - .04, b[4] - .04, b[3] - .02, t, col=[FIRE, FIRE, 0x6f7a7c, FIRE, 0x6f7a7c, 0x8a6a1e][k]), m.pop()) for k, t in enumerate(names)]; [(m.push((-b[5] / 2 + (k + .5) * w + e, b[4] - .02, -b[3] / 2)), f(), m.pop()) for k, e, f in ((0, -.3, lambda: m.box(.42, .22, .3, 0x3b4a3f, 'plastic', r=.02, at=(0, .11, 0))), (1, .2, lambda: m.pipe([[np.cos(a) * (.16 + a * .002), .02 + a * .004, np.sin(a) * (.16 + a * .002)] for a in np.arange(0, 32, .4)], .014, 0x8a5a2c, 'cloth', 7, step=1)), (2, .1, lambda: m.soft(.4, .16, .3, 0x4b5d52, 'cloth', 3, 7, at=(0, .08, 0))), (4, -.2, lambda: [m.box(.3, .05, .22, c, 'cloth', r=.004, at=(0, .025 + q * .05, 0)) for q, c in enumerate((0x39485c, 0x2f3b4a, 0x6a6250))]), (5, .2, lambda: m.turned([[0, 0], [.11, 0], [.13, .22], [.125, .22], [.108, .01], [0, .01]], 0x8f9496, 'steel', 22)))]
            s, b, p = side_of(m, d, 'spares')
            with m.part('spares'):
                with p: shelves(m, b[5], b[4], b[3], 'case', 5)
            s, b, p = side_of(m, d, 'modules')
            with m.part('modules'):
                with p:
                    m.box(b[5], .03, b[3], K['graphite'], r=.004, at=(0, .015, -b[3] / 2)); [m.box(b[5], .05, .05, K['trim'], 'steel', r=.003, at=(0, .05, -.1 - q * .6)) for q in (0, 1)]
                    for q in range(3): m.push((-3.6 + q * 3.5, 0, 0)); m.box(1.9, .9, .72, [0x46525a, 0x3b4a3f, 0x46525a][q], 'paint', r=.02, at=(0, .55, -.42)); [m.box(.05, .92, .74, 0x2c3236, r=.006, at=(x, .55, -.42)) for x in (-.9, -.3, .3, .9)]; m.word(['MISSION MODULE  A', 'MISSION MODULE  B', 'EMPTY'][q], .06, at=(0, .72, -.0585), ink=0xe8e4d8); [m.pipe([[x, .05, -.02], [x, 1.02, -.04], [x, 1.03, -.8]], .012, K['orange'], 'cloth', 6, bend=.05) for x in (-.6, .6)]; m.pop()
        if no == 3:
            for id, f in (('food', lambda b: shelves(m, b[5], b[4], b[3], 'food', 9)), ('air', lambda b: airplant(m, b[5], b[4], b[3], d.top - y + .01)), ('repair', lambda b: gear(m, b[5], b[4], b[3]))):
                s, b, p = side_of(m, d, id)
                with m.part(id):
                    with p: f(b)
        if no > 1: hull_boxes(m, d, [z + .75 for z in d.frames[::3]], -1, 1.95 if no == 2 else 2.0, 3, skip=(0,)); [flank(m, d, s, [(1.62, 5), (1.44, (.019, K['steel'])), (1.36, (.013, K['brass']))], clusters=[z + .75 for z in d.frames[1::3] if z < 17], at=1.98, seed=no * 3) for s in (-1, 1)]
        z, g = d.z0, 1
        with on(m, z, g, .78, 1.42, y): phone(m)
        with on(m, z, g, -1.1, 1.3, y, .11): reel(m)
        youarehere(m, f'silos.{no}', (-1.79, y + 1.55, z + .1125), 0)
        if no < 3:
            with on(m, z, g, 1.5, 1.45, y, .17): monitor(m, f'silos.{no}', .8, .5, .05, handles=False)
        with on(m, z, g, 2.5, 1.35, y, .121): notes(m, 2, no)
        with on(m, d.z1, -1, -1.5, 1.35, y, .117): m.box(1.1, .7, .012, 0x5b4630, 'cloth', r=.004, at=(.1, 0, 0)); m.push((-.28, .05, .008)); notes(m, 3, no + 7, board=False); m.pop()
        up = h - 1.5 if no > 1 else .6
        with on(m, d.z1, -1, 2.45, 1.5, y, .11): lived.breakers(m, name=f'PANEL {no}B', up=up)
        with on(m, d.z1, -1, -2.55, 1.5, y, .11): lived.soundphone(m, 'MISSILE', up=up)
        if no > 1: lived.overhead(m, d, [(['sprinkler', 'detector', 'sprinkler', 'speaker'][(k + (s > 0)) % 4], s * 3.98, z) for s in (-1, 1) for k, z in enumerate(np.arange(-5.2, 17, 2.6))])
        with on(m, d.z1, -1, 1.5, 1.35, y, .112): red_locker(m, .5, .7, .2, 'EAB MASKS')
        ladder(m, d); lived.aged(m, d, 20 + no); return m
    return room

def tube(m, d, i, x, z, r, y0=None, y1=None):
    """A cruise missile tube"""
    lo = d.y if y0 is None else y0; hi = (d.top if d.top is not None else float(np.sqrt(SKIN ** 2 - x * x))) if y1 is None else y1; h = hi - lo; s = np.sign(x)
    with m.part(f'cruise.{i}'):
        with m.push((x, lo, z)):
            m.turned([[r, 0], [r, h]], 0xa3aaa0, 'paint', 44)
            if y0 is None: m.turned([[r + .06, 0], [r + .06, .016], [r + .012, .02], [r, .06]], 0x8b958d, 'paint', 44); [m.rod(.011, .014, 0x8b958d, 'paint', n=6, at=(np.cos(a) * (r + .038), .016, np.sin(a) * (r + .038))) for a in np.arange(18) * np.pi / 9]
            else: # its lower end, over the deck
                lo_ = d.y - lo
                m.turned([[0, -.22], [r * .35, -.20], [r * .8, -.10], [r, 0]], 0x8b958d, 'paint', 44); m.turned([[r, .02], [r + .05, .025], [r + .05, .09], [r, .095]], 0x8b958d, 'paint', 44); [m.rod(.013, .1, 0x6e7678, 'steel', n=6, at=(np.cos(a) * (r + .028), .008, np.sin(a) * (r + .028))) for a in np.arange(20) * np.pi / 10]; m.rod(.13, .18, K['graphite'], 'paint', 20, at=(0, -.36, 0)); m.pipe([[0, -.3, 0], [s * .3, -.34, 0], [s * .5, -.34, .1], [s * .5, lo_ - .01, .1]], .035, K['steel'], 'steel', 10, bend=.06)
            dress(m, r, h, 90 + i * 3 + d.no, seams=(h * .3, h * (.52 if d.no < 3 else .46)), skip=[(s * np.pi / 2 - .55, s * np.pi / 2 + .55), (-s * np.pi / 2 - .9, -s * np.pi / 2 + .9)] + ([(-.6, .6)] if i < 10 else []) + ([(-9, -np.pi + .6), (np.pi - .6, 9)] if i > 1 else []), dark=0x8b958d, pipe=0x8f9790)
            y = h * .74; m.turned([[r, y - .045], [r + .042, y - .04], [r + .042, y + .04], [r, y + .045]], 0x8b958d, 'paint', 44); [m.rod(.010, .11, 0x6e7678, 'steel', n=6, at=(np.cos(a) * (r + .024), y - .055, np.sin(a) * (r + .024))) for a in np.arange(24) * np.pi / 12]
            m.turned([[r + .0012, 1.0 * min(1, h / 2)], [r + .0012, 1.0 * min(1, h / 2) + .05]], K['blue'], 'paint', 44)
            with m.push((0, 0, 0), ('y', s * np.pi / 2)):
                yy = 1.52 if h > 2 else h * .6
                with m.push((0, yy, 0)): label(m, r + .002, .2, .2, 0xe2dfd2); m.push((0, 0, r + .008)); m.word(str(i + 1), .14, ink=0x1a1a1a); m.pop()
                rail_round(m, f'cruise.{d.no}', r, 1.28, .25)
                if d.no == 2:
                    with m.push((0, .72, 0)): hatch_small(m, r)
                for q, rr, c, su in ((.33, .02, IVORY, 'paint'), (.42, .013, K['brass'], 'steel'), (-.36, .016, K['steel'], 'steel')):
                    a = q / r; X, Z = np.sin(a) * (r + rr + .015), np.cos(a) * (r + rr + .015); m.pipe([[X, 0, Z], [X, h, Z]], rr, c, su, 8); [m.box(.05, .018, .04, K['trim'], 'steel', r=.002, at=(X, e, Z - .008)) for e in np.arange(.35, h, .65)]
def hatch_small(m, r):
    with m.push((0, 0, r - .02)):
        with m.push((0, 0, 0), ('x', np.pi / 2)): m.turned([[.20, 0], [.20, .05], [.17, .06], [.16, .075], [0, .08]], 0x8b958d, 'paint', 28); [m.rod(.011, .07, K['steel'], n=6, at=(np.cos(a) * .183, 0, np.sin(a) * .183)) for a in np.arange(10) * np.pi / 5]
        with m.push((0, 0, .11), ('x', np.pi / 2)): wheel(m, .08, K['graphite']); m.rod(.014, .05, K['steel'], n=10, at=(0, -.04, 0))

def sam(m, d, i, t):
    """A surface-to-air tube: it stands slanted along the side and leaves through the roof of the deck"""
    a, b = np.array(t[0]), np.array(t[1]); u = unit(b - a); s = np.sign(a[0]); L = (d.top - .02 - a[1]) / u[1]; ang = np.arctan2(u[0], u[1])
    with m.part(f'sam.{i}'):
        with m.push(a, ('z', -ang)):
            r = .3; m.turned([[0, -.12], [r * .6, -.1], [r, -.02], [r, L]], 0x66747a, 'paint', 32); [m.turned([[r, y], [r + .035, y + .005], [r + .035, y + .05], [r, y + .055]], 0x4b575e, 'paint', 32) for y in (.02, L * .5, L - .12)]
            with m.push((0, L * .30, 0), ('y', -s * np.pi / 2)): label(m, r + .002, .14, .14, 0xe2dfd2); m.push((0, 0, r + .006)); m.word(f'S{i + 1}', .09, ink=0x1a1a1a); m.pop(); m.push((0, .32, r - .01)); m.box(.16, .24, .07, K['graphite'], r=.008); m.dot(0x59e08a, .007, at=(.05, .07, .0355)); m.word('ARMED', .018, at=(-.02, .07, .0358), ink=0xd8d8d0); m.pipe([[0, -.12, 0], [0, -.3, .0], [.05, -.42, -.05]], .016, K['cable'], 'rubber', 7, bend=.05); m.pop()
        hh = a[1] - .2 - d.y; BED = 0x3f484d # a welded bed: foot, two cheeks, shock mounts, a collar round the tube, a stay to the frame behind
        m.box(.86, .03, .8, BED, r=.005, at=(a[0], d.y + .015, a[2])); [m.rod(.016, .02, K['steel'], n=6, at=(a[0] + q * .38, d.y + .03, a[2] + w * .35)) for q in (-1, 1) for w in (-1, 0, 1)]
        for w in (-1, 1):
            m.plate([(-.36, 0), (.36, 0), (.30, .1), (s * .10 + .22, hh + .32), (s * .10 - .22, hh + .32), (-.30, .1)], .022, BED, at=(a[0], d.y + .03, a[2] + w * .345)) if hasattr(m, 'plate') else (m.box(.5, hh + .2, .022, BED, r=.004, at=(a[0] + s * .05, d.y + .03 + (hh + .2) / 2, a[2] + w * .345)), m.box(.62, .05, .06, BED, r=.005, at=(a[0] + s * .05, d.y + hh + .2, a[2] + w * .345)))
            m.box(.05, hh + .16, .07, BED, r=.004, at=(a[0] - .17 + s * .05, d.y + .03 + hh / 2 + .08, a[2] + w * .375)); m.box(.05, hh + .16, .07, BED, r=.004, at=(a[0] + .17 + s * .05, d.y + .03 + hh / 2 + .08, a[2] + w * .375))
            m.push((a[0] + s * .05, d.y + hh + .27, a[2] + w * .345)); m.turned([[0, 0], [.05, 0], [.06, .02], [.045, .035], [.06, .05], [.05, .07], [0, .07]], K['dark'], 'rubber', 14); m.pop()
        m.box(.5, .035, .68, BED, r=.005, at=(a[0] + s * .0, d.y + hh - .02, a[2])); m.push((a[0] - s * .32, d.y + .18, a[2] - .12), ('y', -s * np.pi / 2)); m.box(.34, .2, .1, 0x6c757a, r=.006); [m.box(.03, .16, .03, BED, r=.003, at=(q, -.11, -.02)) for q in (-.13, .13)]; m.word('IGNITER', .024, at=(0, .05, .0505), ink=0xe4e0d4); m.dot(0xffb340, .005, at=(.1, -.04, .0505)); m.pop()
        with m.push(a, ('z', -ang)): m.turned([[r, .28], [r + .05, .285], [r + .05, .36], [r, .365]], BED, 'paint', 32); [m.box(.09, .07, .05, BED, r=.005, at=(0, .32, w * (r + .05))) for w in (-1, 1)]; m.pipe([[s * .3, .9, -.12], [s * .42, .9, -.12], [s * .42, .2, -.12], [s * .24, .1, -.12]], .018, K['cable'], 'rubber', 7, bend=.08)

def cruise(no):
    def room(boat):
        z0 = -27.1 if no == 1 else -38; m = Room(); m.boat = boat; d = Deck(boat, no, z0, -24); y = d.y; top = d.top if d.top is not None else 5.3; h = top - y
        m.air, m.eye = ([[-4.2, y, d.z0], [4.2, y + 2.4, d.z1]], [.0, y + 1.6, -24.7]) if no == 1 else ([[-4.4, y, d.z0], [4.4, top - .25, d.z1]], [2.1, y + 1.5, -31.0])
        lining(m, d); ribs(m, d); at = [d.parts[f'cruise.{i}']['tube'][0] for i in range(12)]
        if no == 1:
            deck(m, d, 0x666d66, 'sheet', mats=[(0, -24.5, 1.1, .7)]); youarehere(m, 'cruise.1', (-1.5, y + 1.55, d.z1 - .1125), np.pi); bulkhead(m, d, 1, ['cruise-command.upper'], label='FRAME 21   CONTROL'); m.cell = .1; m.grid((-5.6, y, d.z0), (11.2, 0, 0), (0, 3.0, 0), K['cream'], hole=lambda p: np.hypot(p[0], p[1]) > SKIN + .1, nu=112, nv=30); round_off(m, SKIN - .1012); m.cell = .14 # a light wall: beyond it there are only tubes
            for x in (-3.1, -2.1, 0, 2.1, 3.1): hh = min(float(d.roof(x, -26, .3)) - y, 2.6); m.box(.045, hh, .008, K['trim'], 'steel', r=.002, at=(x, y + hh / 2, d.z0 + .004), skip='z')
            for i in (10, 11): tube(m, d, i, at[i][0], at[i][2], .62)
            with m.push((-3.12, y, -26.05), inward(-1)): shelves(m, 1.5, 1.15, .42, 'case', 8)
            b = d.box('fans'); s = 1
            with m.part('fans'):
                with m.push((b[0], y, b[2])):
                    m.box(b[3], .1, b[5], K['graphite'], at=(0, .05, 0)); m.box(b[3], 1.62, b[5], 0x9aa39c, r=.012, at=(0, .92, 0)); m.push((-b[3] / 2 - .004, .95, 0), ('y', -np.pi / 2)); m.box(1.4, 1.2, .016, 0x8b958d, r=.006); m.box(1.1, .5, .01, K['dark'], 'grille', r=.002, at=(0, -.3, .01)); m.word('FAN ROOM 1   FILTERS', .05, at=(0, .46, .009), ink=0x15181a); [(m.push((-.3 + q * .3, .2, .02)), gauge(m, .07, turn=.4 + q * .1, name=['DP', 'FLOW', 'TEMP'][q]), m.pop()) for q in range(3)]; m.pop()
                    m.pipe([[0, 1.7, 0], [0, 2.1, 0]], .2, 0xb9c2b8, 'lagging', 20)
            with m.push((3.5, y, -25.4)): m.box(.9, 1.5, 1.6, 0x8b958d, r=.01, at=(.1, .8, 0)) if False else None
            lights(m, d, [(0, -25.35, 2.2), (-2.6, -25.9, 2.0), (2.1, -24.7, 2.1)]); lights(m, d, [(2.72, -25.25, 1.94)], w=.14); lanterns(m, d, [(-1.1, 2.0, d.z1 - .17, np.pi)]); pipes(m, d, [(-.35, y + 2.42, .035, 'TRIM', ()), (-.2, y + 2.42, .022, 'LP AIR', ()), (.3, y + 2.42, .03, 'FIRE MAIN', ()), (.45, y + 2.42, .02, 'HP AIR', ())]); [tray(m, d, s * 1.75, y + 2.25, .34, 11) for s in (-1, 1)]; duct(m, d, 2.19, y + 2.1, .4, .22)
            z = d.z1
            with on(m, z, -1, .72, 1.42, y): phone(m)
            with on(m, z, -1, 1.5, 1.35, y, .11): red_locker(m, .5, .75, .18, 'SCBA')
            with on(m, z, -1, 2.3, 1.35, y, .11): cabinet(m, .6, .7, .2, PALE, 'LAUNCH POWER')
            with on(m, d.z0, 1, -2.6, 1.3, y, .01): cabinet(m, .8, 1.0, .26, PALE, 'TUBE HEATERS')
            with on(m, d.z0, 1, -1.7, .1, y, .1): extinguisher(m)
            with on(m, z, -1, 3.1, 1.45, y, .17): monitor(m, 'cruise.1', .7, .45, .05, handles=False)
        if no > 1:
            deck(m, d, *((0x4b5553, 'grit') if no == 2 else (0x525a5a, 'plate')), mats=[(s * 2.2, z, .9, 4.6) for s in (-1, 1) for z in (-34.4, -28.6)] if no == 2 else []); youarehere(m, f'cruise.{no}', (-1.5, y + 1.55, d.z1 - .1125), np.pi); roof(m, d, girders=(-1.62, 1.62)); bulkhead(m, d, 0, ['torpedo-cruise'] if no == 2 else [], label='FRAME 12   TORPEDO ROOM'); bulkhead(m, d, 1, ['cruise-command'] if no == 2 else [], label='FRAME 21   MESS')
            for i in range(12): tube(m, d, i, at[i][0], at[i][2], .62, y0=None if no == 2 else -1.38)
            for k in range(5): # between the tubes of a row, and between the rows
                z = -34.72 + k * 1.95 + .0
                for s in (-1, 1): m.box(.34, 1.1, .3, [0x8b958d, CREAM][k % 2], r=.01, at=(s * .95, y + .75, z)); m.push((s * 1.125, y + .75, z), ('y', s * np.pi / 2)); m.box(.26, .9, .012, [0x8b958d, CREAM][k % 2], r=.004); m.word(['VENT', 'EQUAL', 'GAS', 'DRAIN', 'POWER'][k], .03, at=(0, .32, .0067), ink=0x15181a); [m.dot(c, .006, at=(-.05 + q * .05, .2, .0065)) for q, c in enumerate((0x59e08a, 0x59e08a, 0xffb340))]; (m.push((0, -.05, .05), ('x', np.pi / 2)), wheel(m, .07, [K['red'], K['green'], K['blue'], K['red'], K['green']][k]), m.rod(.012, .05, K['steel'], n=8, at=(0, -.045, 0)), m.pop()); m.pop(); m.pipe([[s * .95, y + 1.3, z], [s * .95, top, z]], .03, IVORY, 'paint', 10)
            yp = top - .31; zz = dict(z1=-26.3, rise=(0, .28)); pipes(m, d, [(-1.85, yp, .04, 'FIRE MAIN', (-33.2,)), (-2.0, yp, .022, 'HP AIR', ()), (-2.1, yp, .022, 'HP AIR', ())], **zz); pipes(m, d, [(1.85, yp, .04, 'SEA WATER', (-29.3,)), (2.0, yp, .03, 'HYDRAULIC', (-35.1,)), (2.12, yp, .026, 'CHILL WATER', ())])
            for s in (-1, 1): (tray(m, d, s * 2.62, top - .30, .34, 10, z1=-25.5 if s < 0 else None), s < 0 and tray_end(m, d, -2.62, top - .30, .34, -25.5, name='CABLE END 2')) # it ends before the ladder
            lights(m, d, [(s * (1.55 if False else 2.3), z, h - .40) for s in (-1, 1) for z in np.arange(-37.0, -24.4, 2.1)], w=.24); lights(m, d, [(0, z) for z in (-37.2, -25.75)])
            for z in (-36, -31, -26.9): air(m, 1.68, y + 2.10, z)
            lanterns(m, d, [(-1.1, 1.95, d.z0 + .17, 0), (1.1, 1.95, d.z0 + .17, 0), (1.1, 1.95, d.z1 - .17, np.pi)])
            with on(m, d.z1, -1, .76, 1.42, y): phone(m)
            with on(m, d.z0, 1, 1.5, 1.3, y, .11): reel(m)
            with on(m, d.z0, 1, -1.5, 1.35, y, .11): red_locker(m, .55, .75, .18, 'EAB MASKS')
            with on(m, d.z1, -1, 1.6, .1, y, .1): extinguisher(m)
            with on(m, d.z1, -1, 2.3, 1.35, y, .11): cabinet(m, .6, .8, .22, CREAM, 'DEWATERING')
            with on(m, d.z0, 1, 2.3, 1.4, y, .121): notes(m, 3, no)
            with on(m, d.z0, 1, 3.25, 1.5, y, .11): lived.breakers(m, name=f'LAUNCH {no}', up=h - 1.5)
            with on(m, d.z0, 1, -2.35, 1.5, y, .11): lived.soundphone(m, 'CRUISE', up=h - 1.5)
            lived.overhead(m, d, [(['sprinkler', 'detector', 'sprinkler', 'speaker'][(k + (s > 0)) % 4], s * 2.98, z) for s in (-1, 1) for k, z in enumerate(np.arange(-35.9, -26, 2.1))])
        if no == 2:
            for i in range(8): sam(m, d, i, d.parts[f'sam.{i}']['tube'])
            for id, names in (('cabinets.port', ['FIRE CONTROL 1', 'FIRE CONTROL 2', 'NAV DATA', 'TUBE LOGIC A', 'TUBE LOGIC B', 'POWER', 'ALIGNMENT', 'RECORDER']), ('cabinets.star', ['FIRE CONTROL 3', 'FIRE CONTROL 4', 'SAM GUIDANCE', 'DRONE LINK', 'TUBE LOGIC C', 'POWER', 'TEST', 'SPARES'])):
                s, b, p = side_of(m, d, id)
                with m.part(id):
                    with p: panel_row(m, b[5], b[4], b[3], names, 3 + int(s))
            with m.push((-1.56, y + 1.35, -37.1), ('y', np.pi / 2)): pass
        if no == 3:
            b = d.box('pumps')
            with m.part('pumps'):
                for k in range(3): # trim pumps on their beds, air bottles behind
                    with m.push((-2.35, y, b[2] - 3.1 + k * 3.1)):
                        m.box(1.25, .12, 2.1, K['graphite'], r=.01, at=(0, .06, 0)); [m.rod(.05, .05, K['dark'], 'rubber', 12, at=(q, .11, w)) for q in (-.5, .5) for w in (-.85, .85)]
                        with m.push((0, .52, -.45), ('x', np.pi / 2)): m.turned([[0, -.5], [.2, -.5], [.26, -.44], [.26, .38], [.2, .44], [0, .44]], K['blue'], 'paint', 26); [m.box(.02, .8, .05, 0x28405a, r=.004, at=(np.cos(a) * .27, -.03, np.sin(a) * .27)) for a in np.arange(14) * np.pi / 7]
                        for zf in (-.72, -.20): m.box(.46, .20, .09, K['blue'], r=.008, at=(0, .22, zf)); [(m.box(.15, .03, .15, K['blue'], r=.006, at=(e * .27, .135, zf)), m.turned([[0, .17], [.019, .17], [.019, .188], [.011, .188], [.011, .202], [0, .202]], K['steel'], 'steel', 6, at=(e * .285, -.02, zf))) for e in (-1, 1)] # feet of the motor on its bed
                        for e in (-1, 1): m.box(.05, .26, .30, IVORY, r=.008, at=(e * .20, .24, .5)); m.box(.14, .03, .32, IVORY, r=.006, at=(e * .24, .135, .5)); [m.turned([[0, .17], [.019, .17], [.019, .188], [.011, .188], [.011, .202], [0, .202]], K['steel'], 'steel', 6, at=(e * .275, -.02, .5 + q)) for q in (-.11, .11)]
                        a_ = np.linspace(-.15, np.pi + .15, 12)
                        for q in a_[:-1]: c_ = q + (a_[1] - a_[0]) / 2; m.push((.125 * np.cos(c_), .52 + .125 * np.sin(c_), .10), ('z', c_ - np.pi / 2)); m.box(.036, .005, .21, K['yellow'], 'paint', r=.002); m.pop()
                        for e in (-1, 1): m.box(.012, .40, .20, K['yellow'], 'paint', r=.003, at=(e * .127, .32, .10)) # the guard over the coupling
                        m.box(.24, .14, .2, K['blue'], r=.01, at=(0, .82, -.45)); m.pipe([[0, .52, -.05], [0, .52, .25]], .05, K['steel'], 'steel', 14); m.soft(.6, .62, .5, IVORY, 'paint', 2.8, 9, at=(0, .52, .5))
                        with m.push((0, .52, .74), ('x', np.pi / 2)): m.turned([[0, 0], [.2, 0], [.2, .05], [.13, .06], [.13, .3], [0, .3]], IVORY, 'paint', 22)
                        m.pipe([[0, .52, .78], [0, .52, 1.12], [0, 1.3, 1.12], [-.62, 1.3, 1.12], [-.62, h + .01, 1.12]], .09, IVORY, 'paint', 16, bend=.14); m.pipe([[0, .7, .5], [0, 1.5, .5], [-.5, 1.5, .5], [-.5, h + .01, .5]], .08, IVORY, 'paint', 16, bend=.14); m.push((0, 1.2, .5), ('x', -np.pi / 2)); valve(m, .08, IVORY, K['green']); m.pop()
                        with m.push((.52, .95, -.5), ('y', np.pi / 2)): m.box(.4, .5, .12, CREAM, r=.01); m.word(f'TRIM PUMP {k + 1}', .035, at=(0, .18, .0605), ink=0x15181a); [(m.push((-.1 + q * .2, .02, .065)), gauge(m, .065, turn=.5 + .2 * q, name=['IN', 'OUT'][q]), m.pop()) for q in range(2)]; m.box(.05, .05, .02, K['green'], 'plastic', r=.01, at=(-.08, -.16, .065)); m.box(.05, .05, .02, K['red'], 'plastic', r=.01, at=(.08, -.16, .065))
                        m.box(.04, .7, .04, K['trim'], 'steel', at=(.505, .45, -.5))
                for k in range(15): m.turned([[0, .05], [.16, .05], [.19, .1], [.19, 1.22], [.18, 1.28], [.15, 1.34], [.1, 1.385], [.04, 1.405], [.04, 1.48], [0, 1.48]], 0x7b8587, 'paint', 22, at=(-3.75, y, b[2] - 4.35 + k * .62)); m.turned([[.192, 1.05], [.192, 1.15]], K['blue'], 'paint', 22, at=(-3.75, y, b[2] - 4.35 + k * .62)); m.pipe([[-3.75, y + 1.45, b[2] - 4.35 + k * .62], [-3.75, y + 1.58, b[2] - 4.35 + k * .62], [-3.6, y + 1.64, b[2] - 4.35 + k * .62]], .012, K['steel'], 'steel', 6, bend=.03)
                m.pipe([[-3.6, y + 1.64, b[2] - 4.6], [-3.6, y + 1.64, b[2] + 4.5], [-5.75, y + 1.64, b[2] + 4.5]], .03, K['steel'], 'steel', 10, bend=.09); m.hold((-3.6, y + 1.64, b[2] - 4.602), (0, 0, -1), 1.6, .03, K['steel']); [m.box(.04, .05, 9.2, K['graphite'], r=.003, at=(-3.54, y + e, b[2])) for e in (.45, 1.1)]
            t = d.parts['seascan']['tube']; a, c = np.array(t[0]), np.array(t[1]); u = unit(c - a); yaw = np.arctan2(u[0], u[2]); L = np.linalg.norm(c - a)
            with m.part('seascan'): # the drone's tube: its door is at the after end
                with m.push(c, ('y', yaw), ('x', np.pi / 2)):
                    m.turned([[.72, -L - 2.03], [.72, -L / 2], [.72, -.1]], 0x59676f, 'paint', 48); [m.turned([[.72, e], [.77, e + .01], [.77, e + .09], [.72, e + .1]], 0x4b575e, 'paint', 48) for e in np.arange(-L - .1, -.3, 1.6)]; m.turned([[.72, -.14], [.79, -.13], [.79, .02], [.70, .03]], 0x6f777a, 'paint', 48); a_ = np.linspace(0, np.pi / 2, 9); m.turned([[.70 * np.cos(q), .02 + .16 * np.sin(q)] for q in a_][:-1] + [[0, .18]], 0x6f777a, 'paint', 48, sharp=25)
                    for q in np.arange(10) * np.pi / 5: m.push((np.cos(q) * .76, .03, np.sin(q) * .76), ('y', -q)); m.box(.1, .05, .12, 0x8b9092, 'steel', r=.01); m.pop()
                    m.push((0, .24, 0)); wheel(m, .2, K['red']); m.pop()
            with m.push(a, ('y', yaw), ('x', np.pi / 2)): # what it carries on the side of the way: cable pipes with boxes, covers, its name
                R_ = .722; spot = lambda t, q, out=0.: m.push((np.sin(t) * (R_ + out), q, np.cos(t) * (R_ + out)), ('y', t), ('z', np.pi / 2)); P_ = lambda t, q, o: [np.sin(t) * (R_ + o), q, np.cos(t) * (R_ + o)]; A_ = -np.pi / 2
                for t, rr, c_ in ((A_ - .95, .022, IVORY), (A_ - .84, .014, K['steel']), (A_ - .76, .014, K['brass'])): m.pipe([P_(t, .12, rr + .016), P_(t, L - .35, rr + .016)], rr, c_, 'paint' if rr > .02 else 'steel', 10); [m.hold(P_(t, q, .016), [-np.sin(t), 0, -np.cos(t)], .05, .012, K['trim']) for q in np.arange(.5, L - .5, 1.1)]
                MID = .75 + 1.6 * round((L * .5 - .75) / 1.6) # between two of its bands
                for n_, q in enumerate(np.arange(1.2, L - 1.0, 2.6)):
                    if abs(q + .3 - MID) < 1.15: continue # its name stands here
                    with spot(A_ - .30, q + .75): m.box(.30, .22, .09, CREAM, r=.008, at=(0, 0, .04)); m.box(.27, .19, .006, 0x9aa39c, r=.004, at=(0, 0, .087)); m.word(['HEATER', 'HYDROPHONE TEST', 'DRAIN', 'AIR PURGE', 'LINK'][n_ % 5], .024, at=(0, .055, .0905), ink=0x15181a); m.dot(0x59e08a, .005, at=(-.09, -.05, .0905)); m.dot(0xffb340, .005, at=(-.06, -.05, .0905)); m.pipe([[0, .11, .04], [0, .20, -.006], [0, .325, -.048]], .012, K['cable'], 'rubber', 7)
                    with spot(A_ + .18, q - .15): m.turned([[0, .0], [.15, .0], [.15, .03], [.13, .04], [0, .04]], 0x6f7c83, 'paint', 26) if False else None; m.push((0, 0, 0), ('x', np.pi / 2)); m.turned([[.17, -.03], [.17, .026], [.15, .034], [.06, .034], [.05, .05], [0, .05]], 0x6f7c83, 'paint', 28); [m.rod(.010, .014, K['steel'], n=6, at=(np.cos(u_) * .145, .030, np.sin(u_) * .145)) for u_ in np.arange(8) * np.pi / 4]; m.pop()
                with spot(A_ - .02, MID, .004): m.word('SEASCAN', .16, ink=0xdfe3df); m.word('UNMANNED VEHICLE   KEEP CLEAR OF DOOR', .034, at=(0, -.14, 0), ink=0xdfe3df)
            for w in (-35, -32.4, -29.8, -27.4): k = (w - a[2]) / (c[2] - a[2]); X = a[0] + (c[0] - a[0]) * k; m.box(1.3, .12, .14, K['trim'], r=.008, at=(X, y + .06, w)) 
            with m.push((c[0] - .35, y + 1.55, -25.75), ('y', np.pi)): m.word('SEASCAN', .07, ink=0x1c1f20) if False else None
            with on(m, d.z1, -1, 3.35, 1.4, y, .17): monitor(m, 'seascan.0', .7, .46, .05, handles=False)
            with on(m, d.z1, -1, 3.35, .85, y, .11): cabinet(m, .7, .4, .2, 0x767e80, 'DRONE BAY')
        if no > 1: hull_boxes(m, d, [-37.2, -25.0] if no == 2 else [-37.2, -25.6], 1, 1.2, 11); 
        if no == 3: [flank(m, d, s, [(1.80, 6), (1.60 if s > 0 else 2.0, (.022, K['steel']))] + ([(1.5, (.03, PALE)), (1.2, 4)] if s > 0 else []), z0=-36.3, z1=-26.3, clusters=[z + .75 for z in d.frames if z < -27][2 - (s > 0)::3], at=2.02 if s < 0 else .85, seed=9) for s in (-1, 1)]
        if no == 2: hull_boxes(m, d, [-36.9 + 1.5 * q for q in range(8)], -1, 2.1, 12, skip=(0, 2, 4, 6)) if False else None
        ladder(m, d); lived.aged(m, d, 20 + no); return m
    return room
ROOMS = {**{f'silos.{n}': silos(n) for n in (1, 2, 3)}, **{f'cruise.{n}': cruise(n) for n in (1, 2, 3)}}
