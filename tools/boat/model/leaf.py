# The leaf of a watertight door, part of the rooms on both sides of it, so that it has their paint, their shadows and the light of their lamps. Seen from where it swings to (the stern) it is a
# pressed plate with a raised field, a hand wheel in a gear case, and rods that draw eight dogs against the frame; the side to the bow is ribbed, with a second wheel.
#   the room it swings into gets the whole leaf: pieces door.<id> (turns about the hinge), door.<id>.wheel and door.<id>.far
#   the other room gets the side it sees while the door is shut: back.<id>, back.<id>.far, and the throat that leads up to it (src/dev/aboard/door.js puts them in motion)
import numpy as np
from kit import rounded, unit
from parts import K, handle, screws
AT = .19 # the nearer side of the plate, from the middle of the wall

def outline(w, h, r, step=.12): # as rounded(), with points along the straight sides too
    o = rounded(w, h, r, 7); out = []
    for a, b in zip(o, np.roll(o, -1, 0)): n = max(1, int(np.ceil(np.linalg.norm(b - a) / step))); out += [a + (b - a) * t for t in np.arange(n) / n]
    return np.array(out)
def pressed(m, w, h, r, prof, col=0x9ba399, surf='paint', fill=True, g=1):
    """A panel pressed from one sheet, looking at +z (g -1: at -z). prof: [how far inwards from the outline, height]; then it runs level to its middle"""
    o = outline(w, h, r); n = len(o); c = np.stack([np.zeros(n), o[:, 1] * .05], -1); way = c - o; l = np.linalg.norm(way, axis=1); way /= l[:, None]; rows = [(o + way * i, z) for i, z in prof]
    def strip(A, za, B, zb):
        P = np.concatenate([np.column_stack([A, np.full(n, za * g)]), np.column_stack([B, np.full(n, zb * g)])]); i = np.arange(n); j = (i + 1) % n; f = np.concatenate([np.stack([i, j, n + j], -1), np.stack([i, n + j, n + i], -1)]); i0, z0 = np.linalg.norm(B - A, axis=1).mean(), zb - za; s = np.hypot(i0, z0); N = np.tile(np.column_stack([-way * z0 / s, np.full(n, i0 / s * g)]), (2, 1)); m.add(P, N, P[:, :2] + N[:, :2] * P[:, 2:], f if g > 0 else f[:, ::-1], col, surf)
    for (A, za), (B, zb) in zip(rows[:-1], rows[1:]): strip(A, za, B, zb)
    if fill:
        i, z = prof[-1]; k = max(2, int(np.ceil((h / 2 - i) / .07))) # the rows close in on the middle, under the gear case, where nobody sees how narrow they get
       
        for a, b in zip(np.linspace(0, 1, k + 1)[:-1], np.linspace(0, 1, k + 1)[1:]): A, B = (rows[-1][0] + (c - rows[-1][0]) * t for t in (a, b)); strip(A, z, B, z)
def wheel(m, z, g): # its plane at z, looking along g
    a = np.linspace(0, 2 * np.pi, 41); m.pipe(np.stack([.165 * np.cos(a), .165 * np.sin(a), np.full(41, z)], -1), .0125, K['red'], 'gloss', 10, caps=False)
    for t, e in ((.9, .5), (2.5, .34), (4.0, .62), (5.5, .3)): b = np.linspace(t, t + e, 6); m.pipe(np.stack([.165 * np.cos(b), .165 * np.sin(b), np.full(6, z)], -1), .0137, 0x8d6a62, 'steel', 10, caps=False) # hands have worn the paint off here
    with m.push((0, 0, z), ('x', np.pi / 2 * g)): m.turned([[.036, -.018], [.036, .012], [.030, .018], [0, .018]], K['red'], 'gloss', 20); m.turned([[.014, .018], [.014, .027], [.008, .030], [0, .030]], K['steel'], 'steel', 6)
    for k in range(4): t = k * np.pi / 2 + .4; c, s = np.cos(t), np.sin(t); m.pipe([[.03 * c, .03 * s, z], [.10 * c, .10 * s, z - .004 * g], [.16 * c, .16 * s, z]], .0095, K['red'], 'gloss', 8)
def back(m, w, h, PAINT): # the side towards the bow: z 0 is the plate, it looks at -z
    pressed(m, w, h, .22, [(-.0, -.012), (.0, -.001), (.006, .0)], PAINT, g=-1); o = outline(w - .05, h - .05, .195); m.sweep([[-.013, .0], [-.013, .011], [-.006, .015], [.006, .015], [.013, .011], [.013, .0]][::-1], np.column_stack([o, np.zeros(len(o))])[list(range(len(o))) + [0]] * [1, 1, -1], K['dark'], 'rubber', up=(0, 0, -1)) # the seal
    B = .046; WELD = 0x6d756d
    for y in (-.6, 0, .6): m.box(w - .36, .06, B, PAINT, r=.006, at=(0, y, -B / 2), skip='Z'); m.box(w - .34, .078, .007, WELD, r=.003, at=(0, y, -.0025), skip='Z')
    for x in (-.27, .27): [(m.box(.06, .54, B, PAINT, r=.006, at=(x, y, -B / 2), skip='ZyY'), m.box(.078, .53, .007, WELD, r=.003, at=(x, y, -.0025), skip='ZyY')) for y in (-.3, .3)]
    for s in (-1, 1): [(m.box(.06, h / 2 - .78, B, PAINT, r=.006, at=(x, s * (.63 + (h / 2 - .78) / 2), -B / 2), skip='Z'), m.box(.078, h / 2 - .77, .007, WELD, r=.003, at=(x, s * (.635 + (h / 2 - .78) / 2), -.0025), skip='Z')) for x in (-.27, .27)]
    with m.push((0, 0, -.034), ('x', -np.pi / 2)): m.turned([[.100, 0], [.100, .008], [.088, .010], [.088, .016], [.080, .022], [.040, .024], [.040, .03], [.018, .03], [.018, .05]], PAINT, 'paint', 26)
def front(m, w, h, name, PAINT):
    F = .05; Z = F + .016; pressed(m, w, h, .22, [(-.0, .012), (.0, .044), (.006, F), (.088, F), (.104, Z)], PAINT); m.cell = .1
    for y in (-.55, .55): m.box(w - .30, .05, .02, PAINT, r=.007, at=(0, y, Z + .008), skip='z')
    for s in (-1, 1): # the dogs: a guide on the rim, a bolt that reaches over the frame, a rod to the gear case
        for y in (-.72, -.24, .24, .72):
            x = s * (w / 2 - .05); m.box(.075, .066, .034, PAINT, r=.006, at=(x - s * .012, y, F + .016), skip='z'); m.box(.10, .03, .018, K['steel'], 'polished', r=.004, at=(x - s * .018, y, F + .022)); screws(m, [(x - s * .012, y + q) for q in (-.026, .026)], .006, z=F + .033)
            m.pipe([[x - s * .07, y, F + .024], [s * .30, y * .62, Z + .026], [s * .070, y * .11, Z + .026]], .0085, K['steel'], 'steel', 8, bend=.04)
            with m.push((s * .27, y * .56, Z)): m.box(.022, .022, .034, PAINT, r=.004, at=(0, 0, .014), skip='z') # a guide for the rod
    with m.push((0, 0, Z), ('x', np.pi / 2)): m.turned([[.118, -.002], [.118, .020], [.110, .030], [.060, .034], [.046, .036], [.046, .046], [.022, .046], [.022, .066]], PAINT, 'paint', 30)
    screws(m, [(.094 * np.cos(a), .094 * np.sin(a)) for a in np.arange(6) * np.pi / 3 + .2], .007, z=Z + .031)
    for y in (-.62, .62): # hinges on the port side
        m.box(.19, .078, .020, PAINT, r=.005, at=(-w / 2 + .075, y, F + .010), skip='z'); screws(m, [(-w / 2 + .05 + q, y + p) for q in (0, .09) for p in (-.022, .022)], .007, z=F + .020)
        with m.push((-w / 2 - .018, y, F)): m.rod(.019, .13, K['steel'], n=14, at=(0, -.065, 0), bevel=.003)
    with m.push((w / 2 - .165, .23, Z)): handle(m, .27, .055, .0105, K['steel']); [m.box(.034, .05, .006, K['steel'], 'steel', r=.002, at=(0, q * .135, .003), skip='z') for q in (-1, 1)]
    m.box(w - .34, .17, .002, K['steel'], 'polished', r=.001, at=(0, -h / 2 + .215, Z + .001), skip='z'); screws(m, [(x, -h / 2 + .215 + q) for x in (-w / 2 + .19, 0, w / 2 - .19) for q in (-.07, .07)], .004, z=Z + .002) # a plate where boots push it
    with m.push((0, .70, Z)): m.word('SHUT AND DOG', .030, at=(0, .026, .0012), ink=0x23282a); m.word('AFTER PASSING', .030, at=(0, -.016, .0012), ink=0x23282a)
    with m.push((.20, -.36, Z + .0005)): m.box(.17, .075, .0016, 0xb9bcb6, 'plastic', r=.0006, skip='z'); m.word(name, .020, at=(0, .012, .0012), ink=0x15181a); m.word('OPEN <   > SHUT', .0125, at=(0, -.017, .0012), ink=0x7c1f18)
    m.cell = .14
def leaf(m, q, g, floor, col, name):
    """Draws what the room on this side of the door q needs; floor: what its heights count from. g 1: the room towards the stern, which it swings into"""
    w, h = q['wide'] + .10, q['top'] - q['sill'] + .10; x, y, z = q['at'][0], floor + (q['top'] + q['sill']) / 2, q['at'][2] + AT; hinge = (x - q['wide'] / 2 - .05, y, q['at'][2] + .12); who = 'door.' if g > 0 else 'back.'
    with m.mover(who + q['id'], hinge, (0, 1, 0)), m.push((x, y, z)): back(m, w, h, col); g > 0 and front(m, w, h, name, col)
    with m.mover(who + q['id'] + '.far', (x, y, z), (0, 0, 1)), m.push((x, y, z)): wheel(m, -.088, -1)
    if g > 0:
        with m.mover(who + q['id'] + '.wheel', (x, y, z), (0, 0, 1)), m.push((x, y, z)): wheel(m, .05 + .016 + .078, 1)
    else: # from this room's frame up to the plate, a few millimetres behind the frame of the other room, which hides it when it is drawn
        rows = [(-.014, -.045), (-.014, .079), (-.086, .079), (-.086, AT - .003)]
        for (a, za), (b, zb) in zip(rows[:-1], rows[1:]):
            A, B = (outline(q['wide'] + 2 * i, q['top'] - q['sill'] + 2 * i, .2 + i) for i in (a, b)); n = min(len(A), len(B)); A, B = A[:n], B[:n]; P = np.concatenate([np.column_stack([A, np.full(n, za)]), np.column_stack([B, np.full(n, zb)])]) + [x, y, q['at'][2]]; i = np.arange(n); j = (i + 1) % n; f = np.concatenate([np.stack([i, n + i, j], -1), np.stack([j, n + i, n + j], -1)])
            t = unit(np.column_stack([np.roll(A, -1, 0) - np.roll(A, 1, 0), np.zeros(n)])); N = np.cross(t, [0, 0, 1.]) * -1 if za != zb else np.tile([0, 0, -1.], (n, 1)); l = np.append(0, np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))); m.add(P, np.tile(N, (2, 1)), np.column_stack([np.tile(l, 2), np.repeat([za + a, zb + b], n)]), f, 0x8b938c, 'paint')
