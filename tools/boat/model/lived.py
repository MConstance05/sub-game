# What makes the living quarters look used: panels on the hull's side, boxes and cables on walls and under the deck above, pictures, paper, what people leave on and round their berths,
# and how surfaces darken with the years. Each thing is drawn round its own zero with its front at +z. Used by quarters.py and living.py
from structure import *

GREYBOX, LEAD = 0x8d9596, 0x24272a
def tone(m, col, much=.05): return np.clip(SRGB(col) * (1 + m.rnd.uniform(-much, much)), 0, 1)
def waves(P, seed, size): # smooth unevenness over the boat, about -1 to 1, `size` metres from one patch to the next
    r = np.random.default_rng(seed); o = np.zeros(len(P))
    for _ in range(6): k = r.normal(size=3); k *= 2 * np.pi / size / np.linalg.norm(k) * r.uniform(.6, 1.5); o += np.sin(P @ k + r.uniform(0, 6.3))
    return o / 2.6
def aged(m, d, seed=1, grime=.13):
    """Once, at the end of a room: every surface a little uneven in colour, darker where shoes and mops reach, the floor worn in patches"""
    from kit import SURFACES
    hard = SURFACES.index('floor')
    for k, (P, N, C, L) in enumerate(zip(m.P, m.N, m.C, m.L)):
        h = P[:, 1] - d.y; big = np.ptp(P, axis=0).max() > .5; f = 1 + (.030 if big else .015) * waves(P, seed, 1.4)
        if big: f = f * (1 - grime * np.clip(1 - h / .32, 0, 1) * np.where(h > .01, 1, 0) * np.where(np.abs(N[:, 1]) < .5, 1, 0)); f = np.where((L == hard) & (N[:, 1] > .9), f * (1 - .055 * np.clip(waves(P, seed + 5, .9) + .3, 0, 1)), f)
        m.C[k] = np.clip(C * f[:, None], 0, 1)

def athull(m, d, s, z, h, off=.335):
    """A place on the hull's side at height h above the floor, its front to the middle of the boat, leaning as the hull leans. Use with `with`"""
    R = float(d.R(z)) - off; a = np.arcsin(np.clip((d.y + h) / R, -1, 1)); return m.push((s * np.cos(a) * R, np.sin(a) * R, z), ('z', s * a), ('y', -s * np.pi / 2))
def clad(m, d, s, z0, z1, h0, h1, col, surf='wood', pitch=.875, off=.315, strip=K['trim']):
    """Panels on the hull's side, over the frames, from height h0 to h1 above the floor, in steel strips"""
    n = max(1, round((z1 - z0) / pitch)); zz = np.linspace(z0, z1, n + 1); R = lambda z: float(d.R(z)) - off; ang = lambda h, z: np.arcsin(np.clip((d.y + h) / R(z), -1, 1)); k = max(3, int((h1 - h0) / .16))
    for a, b in zip(zz[:-1], zz[1:]):
        Z, T = np.meshgrid(np.linspace(a, b, 6), np.linspace(0, 1, k + 1)); A = ang(h0, (a + b) / 2) + (ang(h1, (a + b) / 2) - ang(h0, (a + b) / 2)) * T; r = R((a + b) / 2); P = np.stack([s * np.cos(A) * r, np.sin(A) * r, Z], -1); N = -np.stack([s * np.cos(A), np.sin(A), 0 * A], -1)
        i = np.arange(Z.size).reshape(Z.shape); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); X = P.reshape(-1, 3); c = np.cross(X[f[0, 1]] - X[f[0, 0]], X[f[0, 2]] - X[f[0, 0]]); m.add(P, N, np.stack([Z + m.rnd.uniform(0, 9), A * r + m.rnd.uniform(0, 9)], -1), f if np.dot(c, N.reshape(-1, 3)[f[0, 0]]) > 0 else f[:, ::-1], tone(m, col), surf)
    for z in zz:
        q = np.linspace(ang(h0, z), ang(h1, z), k + 1); arc = np.stack([s * np.cos(q) * R(z), np.sin(q) * R(z), 0 * q + z], -1); ax = np.stack([0 * q, 0 * q, 0 * q + z], -1); m.sweep([[-.017, -.01], [.017, -.01], [.017, .004], [-.017, .004]], arc, strip, 'steel', radial=ax)
        for h in np.arange(h0 + .08, h1 - .04, .24):
            with athull(m, d, s, z, h, off + .0042), m.push((0, 0, 0), ('x', np.pi / 2)): m.turned([[.0045, 0], [.0035, .0016], [0, .0016]], K['steel'], 'steel', 6)
    for h in (h0, h1):
        with athull(m, d, s, (z0 + z1) / 2, h, off): m.box(z1 - z0 + .034, .03, .018, strip, 'steel', r=.003)

# ---- on walls, each with its pipe or cable
def conduit(m, x, y, up, z=.014, r=.0095, col=0xa3aaa4):
    """A painted pipe with cables in it, from the top of a box up to the deck above, where it goes through"""
    m.turned([[r, 0], [r * 1.7, .002], [r * 1.7, .02], [r, .024]], K['steel'], 'steel', 8, at=(x, y, z)); m.pipe([[x, y, z], [x, y + up, z]], r, col, 'paint', 7, step=.5, caps=False)
    for q in np.arange(.18, up - .05, .45): m.box(r * 4.4, .016, .004, K['steel'], 'steel', r=.001, at=(x, y + q, z + r)); m.box(.008, .016, z, K['steel'], 'steel', r=.001, at=(x + r * 1.6, y + q, z / 2))
def socket(m, up=.9, n=2):
    m.box(.075 * n + .03, .12, .045, GREYBOX, 'steel', r=.006, at=(0, 0, .0225)); conduit(m, 0, .06, up)
    for k in range(n):
        x = (k - (n - 1) / 2) * .075; m.box(.045, .078, .005, 0xa89f86, 'plastic', r=.002, at=(x, 0, .047)); [m.box(.004, .010, .0016, LEAD, 'plastic', r=.0004, at=(x + q * .008, y, .0498)) for q in (-1, 1) for y in (-.017, .021)]
def switch(m, up=1.0): m.box(.085, .12, .05, GREYBOX, 'steel', r=.007, at=(0, 0, .025)); conduit(m, 0, .06, up); m.box(.014, .034, .018, LEAD, 'plastic', r=.004, at=(0, .006, .056)); m.box(.05, .014, .0022, LEAD, 'plastic', r=.0005, at=(0, -.042, .0508)); m.word('LIGHTS', .010, at=(0, -.042, .0528))
def soundphone(m, name='MESS', up=.9):
    """The telephone that needs no current: a grey box with a dial for the stations and a crank, its handset beside it"""
    m.box(.20, .26, .10, GREYBOX, r=.010, at=(0, 0, .05)); conduit(m, .05, .13, up, .05); [m.box(.03, .30, .02, K['steel'], 'steel', r=.002, at=(q * .07, 0, .0095)) for q in (-1, 1)]
    with m.push((-.035, .05, .1002), ('x', np.pi / 2)): m.turned([[.048, 0], [.048, .006], [.044, .008], [0, .008]], LEAD, 'plastic', 22); m.turned([[.016, .008], [.014, .026], [0, .027]], K['dark'], 'plastic', 12)
    for a in np.arange(10) * np.pi / 5: m.box(.002, .008, .0006, K['paper'], 'plastic', r=0, at=(-.035 + .038 * np.cos(a), .05 + .038 * np.sin(a), .1092)) if abs(np.cos(a)) < .5 else m.box(.008, .002, .0006, K['paper'], 'plastic', r=0, at=(-.035 + .038 * np.cos(a), .05 + .038 * np.sin(a), .1092))
    m.pipe([[.06, .03, .10], [.06, .03, .125], [.06, -.03, .125], [.06, -.03, .14]], .006, K['steel'], 'steel', 7, bend=.01); m.box(.14, .03, .003, LEAD, 'plastic', r=.001, at=(-.01, -.07, .1012)); m.word(name, .016, at=(-.01, -.07, .1034))
    m.pipe([[-.145, .10, .05], [-.145, -.10, .05]], .013, LEAD, 'plastic', 9); [(m.push((-.145, q * .10, .052), ('x', np.pi / 2)), m.turned([[0, -.02], [.026, -.02], [.030, .012], [.026, .026], [0, .026]], LEAD, 'plastic', 14), m.pop()) for q in (-1, 1)]; m.box(.05, .03, .05, K['steel'], 'steel', r=.003, at=(-.118, .03, .03))
    t = np.linspace(0, 1, 40); m.pipe(np.stack([-.145 + .09 * t + .012 * np.cos(t * 60), -.125 - .16 * np.sin(t * np.pi) - .005 * t, .05 + .012 * np.sin(t * 60)], -1), .0035, LEAD, 'rubber', 5, step=.5)
def alarms(m, up=.8):
    """The three handles that wake everybody"""
    m.box(.40, .20, .012, 0x737c7e, r=.003, at=(0, 0, .006))
    for k, (c, t) in enumerate(((0x8a6a12, 'COLLISION'), (0x8a1f18, 'GENERAL'), (0x2b5a3a, 'DIVING'))):
        x = (k - 1) * .128; m.box(.10, .135, .07, c, r=.010, at=(x, .012, .045)); m.push((x, .02, .08), ('x', np.pi / 2)); m.turned([[.034, 0], [.034, .010], [.026, .014], [0, .014]], c, 'paint', 16); m.pop(); m.box(.014, .085, .016, K['dark'], 'plastic', r=.005, at=(x, .045, .102)); m.box(.094, .024, .003, LEAD, 'plastic', r=.001, at=(x, -.076, .0132)); m.word(t, .0125, at=(x, -.076, .0155)); conduit(m, x, .08, up, .045)
def breakers(m, w=.34, h=.44, name='LIGHTING', up=.7, col=0x8f9898):
    """A distribution panel, its lid closed, a window on the switches"""
    m.box(w, h, .11, col, r=.008, at=(0, 0, .055)); m.box(w - .05, h - .06, .008, col, r=.004, at=(0, -.005, .114)); n = int((w - .12) / .032)
    m.box(w - .10, .15, .003, LEAD, 'plastic', r=.002, at=(0, .05, .1187)); [(m.box(.016, .026, .008, 0x3a4144, 'plastic', r=.003, at=(x, y, .123)), m.box(.018, .006, .001, K['paper'], 'plastic', r=0, at=(x, y - .026, .1208))) for y in (.092, .024) for x in (np.arange(n) - (n - 1) / 2) * .032]
    m.box(w * .6, .03, .003, LEAD, 'plastic', r=.001, at=(0, h / 2 - .052, .1192)); m.word(name, .016, at=(0, h / 2 - .052, .1214)); m.box(w * .5, .10, .0012, K['paper'], 'plastic', r=.0003, at=(0, -h / 2 + .10, .1190)); [m.box(w * .4, .0022, .0005, 0x45494c, 'plastic', r=0, at=(0, -h / 2 + .135 - q * .012, .1204)) for q in range(6)]
    m.box(.02, .05, .02, K['steel'], 'steel', r=.004, at=(w / 2 - .018, 0, .124)); [conduit(m, x, h / 2, up, .055) for x in (-w * .25, 0, w * .25)]
@looses('note', 'soaks')
def sheet_(m, w=.20, h=.27, col=K['paper'], title=None, tape=True):
    """One sheet of paper taped to a wall, its corners a little curled"""
    u, v = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(-1, 1, 5)); P = np.stack([u * w / 2, v * h / 2, .003 + .006 * (np.abs(u) * np.abs(v)) ** 4 * np.where(v < 0, 1, .2)], -1); i = np.arange(25).reshape(5, 5); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); m.add(P, np.broadcast_to([0., 0, 1], P.shape), P[..., :2], np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), tone(m, col, .04), 'plastic')
    n = int((h - .09) / .016); [m.box(w * .74 * m.rnd.uniform(.5, 1), .0026, .0004, 0x45494c, 'plastic', r=0, at=(-w * .03, h / 2 - .062 - q * .016, .0044)) for q in range(n) if m.rnd.random() > .12]; m.word(title, min(.018, w * .09), at=(0, h / 2 - .030, .0045), ink=0x15181a) if title else m.box(w * .5, .006, .0004, 0x2b2f32, 'plastic', r=0, at=(0, h / 2 - .030, .0044))
    if tape: [m.box(.035, .016, .0006, 0x8fa6b0, 'gloss', r=0, at=(s * w * .36, h / 2 - .002, .0048)) for s in (-1, 1)]
def papers(m, n=3, titles=(), step=.23):
    for k in range(n):
        with m.push(((k - (n - 1) / 2) * step + m.rnd.uniform(-.008, .008), m.rnd.uniform(-.02, .02), 0), ('z', m.rnd.uniform(-.025, .025))): sheet_(m, .20, .27, int(m.rnd.choice([0xc4c2b7, 0xc4c2b7, 0xbdb672, 0x9fb5bd, 0xb99a9a])), titles[k] if k < len(titles) else None)

# ---- pictures: fields of colour that run into one another, as in a photograph seen from a step away
def field(m, w, h, at, top, low, n=1):
    x, y, z = at; P = np.array([[x + a * w / 2, y + b * h / 2, z] for b in (-1, 1) for a in (-1, 1)]); m.add(P, [[0, 0, 1.]] * 4, P[:, :2], [[0, 1, 3], [0, 3, 2]], np.array([SRGB(low)] * 2 + [SRGB(top)] * 2), 'gloss')
def photo(m, w, h, kind=None, z=.001):
    """kind: sea (the boat under way), crew (people in rows on a pier), home (a house and trees), face"""
    kind = kind or str(m.rnd.choice(['sea', 'crew', 'home', 'face'])); r = m.rnd; c = lambda l: int(r.choice(l)); e = .0011
    if kind == 'sea': hz = r.uniform(.05, .18) * h; field(m, w, h / 2 - hz, (0, hz + (h / 2 - hz) / 2, z), c([0x4a6a86, 0x6a7f8e, 0x8a7a72]), c([0xa9b6bc, 0xb8a48c])); field(m, w, h / 2 + hz, (0, (hz - h / 2) / 2, z), 0x3a5a6a, 0x16262f); L = w * .36; y = hz - h * .07; m.plate([(-L, y), (L * .9, y - h * .015), (L, y + h * .02), (L * .1, y + h * .05), (L * .08, y + h * .17), (-L * .12, y + h * .17), (-L * .15, y + h * .055), (-L * .95, y + h * .045)], .0006, 0x14181b, 'plastic', at=(0, 0, z + e)); m.plate([(-L, y + h * .01), (-L * .9, y - h * .035), (L * 1.2, y - h * .05), (L * .9, y - h * .01)], .0005, 0xa9b4b6, 'plastic', at=(0, 0, z + e * 2.2))
    elif kind == 'crew':
        field(m, w, h, (0, 0, z), c([0x8a99a2, 0x6a7a86]), 0x5a5c58); m.box(w, h * .30, .0005, 0x23292d, 'plastic', r=0, at=(0, h * .02, z + e)); n = max(4, int(w / h * 5))
        for j in range(2):
            for k in range(n): x = (k - (n - 1) / 2 + .5 * (j % 2) - .25) * w * .88 / n; y = -h * (.02 + .17 * j); m.box(w * .72 / n, h * .30, .0006, [0x1c2633, 0x23303c][j], 'plastic', r=0, at=(x, y - h * .13, z + e * (2 + j * 2))); m.plate([(x + h * .038 * np.cos(a), y + h * .06 + h * .048 * np.sin(a)) for a in np.arange(7) * 2 * np.pi / 7], .0006, c([0x9a745a, 0x6a4a36, 0xab8468, 0x4a3326]), 'plastic', at=(0, 0, z + e * (2 + j * 2)))
    elif kind == 'home': field(m, w, h, (0, 0, z), 0x6a8fae, 0xa8b5b0); m.box(w, h * .34, .0005, c([0x4a6236, 0x6a6a42]), 'plastic', r=0, at=(0, -h * .33, z + e)); m.box(w * .42, h * .26, .0005, c([0xa9a08c, 0x8a4a3a, 0x9aa6a8]), 'plastic', r=0, at=(w * .05, -h * .08, z + e * 2)); m.plate([(-w * .20, h * .05), (w * .30, h * .05), (w * .05, h * .22)], .0005, 0x4a342c, 'plastic', at=(0, 0, z + e * 3)); m.plate([(-w * .36 + w * .13 * np.cos(a), h * .05 + h * .18 * np.sin(a)) for a in np.arange(9) * 2 * np.pi / 9], .0005, 0x2f4a2a, 'plastic', at=(0, 0, z + e * 3))
    else:
        field(m, w, h, (0, 0, z), c([0x54707e, 0x7a6a5a, 0x4a5a48]), c([0x8a9a9a, 0xa08a74])); hair = c([0x1c1512, 0x4a3020, 0x8a6a3a, 0x2a1c14]); skin = c([0xa67e62, 0x6a4a36, 0xb58c70, 0x54392a]); k = r.integers(1, 3)
        for q in range(k): x = (q - (k - 1) / 2) * w * .36; el = lambda a, b, y, col, j: m.plate([(x + a * np.cos(t), y + b * np.sin(t)) for t in np.arange(11) * 2 * np.pi / 11], .0005, col, 'plastic', at=(0, 0, z + e * j)); el(w * .24, h * .22, -h * .36 + h * .0, c([0x6a2a2a, 0x27507a, 0x8a8a80, 0x3a5a3a]), 1 + q * 3); el(w * .125, h * .19, h * .09, hair, 2 + q * 3); el(w * .095, h * .145, h * .055, skin, 3 + q * 3)
def framed(m, w, h, kind=None, col=0x191a1c, mount=.02):
    m.box(w, h, .018, col, 'gloss', r=.004, at=(0, 0, .009)); m.box(w - .024, h - .024, .002, 0xbdbbb0, 'plastic', r=.0004, at=(0, 0, .0185))
    with m.push((0, 0, .0197)): photo(m, w - .024 - 2 * mount, h - .024 - 2 * mount, kind)
def gallery(m, cols, rows, w=.17, h=.13, gap=.03, kinds=('crew', 'sea', 'crew', 'home', 'sea')):
    for i in range(cols):
        for j in range(rows):
            with m.push(((i - (cols - 1) / 2) * (w + gap), (j - (rows - 1) / 2) * (h + gap), 0)): framed(m, w, h, kinds[int(m.rnd.integers(len(kinds)))], [0x191a1c, 0x191a1c, 0x3a2418][int(m.rnd.integers(3))], .010)
def crest(m, r=.16, col=0x1f3350):
    """The boat's badge on a wooden board"""
    a = np.linspace(0, np.pi, 9); o = [(r * 1.15, r * 1.2), (-r * 1.15, r * 1.2)] + [(-r * 1.15 * np.cos(t), -r * .15 - r * 1.25 * np.sin(t)) for t in a]; m.plate(o, .018, 0x4a2e20, 'wood', sharp=40)
    with m.push((0, 0, .018), ('x', np.pi / 2)): m.turned([[r, 0], [r, .006], [r * .92, .012], [r * .86, .006], [0, .006]], K['brass'], 'polished', 36); m.turned([[r * .85, .0075], [0, .0075]], col, 'gloss', 30)
    z = .027; L = r * .62; m.plate([(-L, -.012), (-L * .8, -.028), (L * .8, -.022), (L, 0), (L * .8, .014), (L * .05, .016), (L * .02, .048), (-L * .22, .048), (-L * .26, .016), (-L * .85, .012)], .004, 0xb8b6a8, 'steel', at=(0, 0, z)); [m.plate([(-L + k * L * .5, -.055 + .008 * (k % 2)), (-L + k * L * .5 + L * .48, -.055 + .008 * ((k + 1) % 2)), (-L + k * L * .5 + L * .48, -.048 + .008 * ((k + 1) % 2)), (-L + k * L * .5, -.048 + .008 * (k % 2))], .003, 0xb8b6a8, 'steel', at=(0, 0, z)) for k in range(4)]; s = [(r * .13 * (1 if k % 2 == 0 else .42) * np.sin(k * np.pi / 5), r * .48 + r * .13 * (1 if k % 2 == 0 else .42) * np.cos(k * np.pi / 5)) for k in range(10)][::-1]; m.plate(s, .004, K['brass'], 'polished', at=(0, 0, z))
    m.box(r * .9, .03, .003, K['brass'], 'steel', r=.001, at=(0, -r * 1.13, .0195)); m.box(r * .7, .003, .0006, LEAD, 'plastic', r=0, at=(0, -r * 1.13, .0216))

# ---- under the deck above. Zero lies on the plate; y runs down from it as less than 0
def manifold(m, n=4):
    """Breathing air for masks, when the air of the boat is foul: a brass bar along z with quick couplings that hang down"""
    l = n * .085 + .04; m.box(.045, .045, l, K['brass'], 'steel', r=.006, at=(0, -.235, 0)); [m.box(.06, .014, .02, K['steel'], 'steel', r=.002, at=(0, -.205, q * l * .38)) for q in (-1, 1)]; [m.pipe([[0, .0, q * l * .38], [0, -.20, q * l * .38]], .006, K['steel'], 'steel', 6, step=1, caps=False) for q in (-1, 1)]
    for k in range(n): z = (k - (n - 1) / 2) * .085; m.turned([[.010, -.065], [.014, -.063], [.014, -.045], [.018, -.043], [.018, -.020], [.012, -.016], [.012, 0]], K['steel'], 'steel', 10, at=(0, -.257, z)); m.turned([[0, -.0645], [.009, -.0645]][::-1], LEAD, 'plastic', 8, at=(0, -.257, z))
    m.pipe([[0, -.235, l / 2], [0, -.235, l / 2 + .06], [0, 0, l / 2 + .06]], .008, K['steel'], 'steel', 7, bend=.03); [(m.push((q * .0235, -.235, 0), ('y', q * np.pi / 2)), m.word('BREATHING AIR', .018, ink=0x111111), m.pop()) for q in (-1, 1)]
def speaker(m): m.box(.20, .09, .20, GREYBOX, r=.012, at=(0, -.05, 0)); m.turned([[.0, -.101], [.075, -.101], [.080, -.095]], LEAD, 'grille', 20); m.pipe([[.1, -.05, 0], [.16, -.05, 0], [.16, .01, 0]], .008, 0xa3aaa4, 'paint', 7, bend=.03)
def detector(m): m.turned([[0, -.052], [.03, -.05], [.045, -.036], [.055, -.022], [.055, 0]], K['white'], 'plastic', 18); [m.box(.006, .010, .02, LEAD, 'plastic', r=.001, at=(.047 * np.cos(a), -.030, .047 * np.sin(a))) for a in np.arange(6) * np.pi / 3]; m.push((.022, -.0505, 0), ('x', np.pi / 2)); m.dot(0xff3a25, .003, at=(0, 0, .001)); m.pop()
def sprinkler(m, drop=.20): m.pipe([[0, .01, 0], [0, -drop, 0]], .011, 0x8a1f18, 'paint', 8, step=1); m.turned([[0, -.05], [.022, -.049], [.022, -.046], [.005, -.042], [.005, -.03], [.011, -.02], [.014, 0]], K['brass'], 'steel', 10, at=(0, -drop, 0))
def junction(m, runs=((-.5, 0), (.5, 0)), w=.15):
    """A box for cables with its lid, cables along the plate from it: to (x, z), where each goes up through the deck"""
    m.box(w, .065, w, GREYBOX, r=.008, at=(0, -.034, 0)); m.box(w - .02, .006, w - .02, GREYBOX, r=.003, at=(0, -.0685, 0)); [m.rod(.006, .004, K['steel'], n=6, at=(a * (w / 2 - .02), -.0755, b * (w / 2 - .02))) for a in (-1, 1) for b in (-1, 1)]
    for x, z in runs:
        L = np.hypot(x, z); u = np.array([x, z]) / L; v = np.array([-u[1], u[0]])
        for o in (-.03, .0, .03): p = lambda t, y: [u[0] * t + v[0] * o, y, u[1] * t + v[1] * o]; m.pipe([p(w / 2 - .005, -.03), p(L - .05, -.03), p(L, -.02), p(L + .01, .01)], .0085, K['cable'], 'rubber', 6, bend=.03, caps=False)
        for t in np.arange(w / 2 + .14, L - .05, .30): m.push((u[0] * t, -.041, u[1] * t), ('y', -np.arctan2(u[1], u[0]))); m.box(.016, .004, .10, K['steel'], 'steel', r=.001); m.pop()
def harness(m, d, x0, x1, z, n=4, seed=3, y=-.135):
    """Cables side by side along a beam, across the boat, clipped to it"""
    rnd = np.random.default_rng(seed + int(abs(z) * 10)); y = d.top + y
    for k in range(n): r = rnd.uniform(.008, .014); yy = y - (k - (n - 1) / 2) * .027; xs = np.linspace(x0, x1, max(4, int((x1 - x0) / .5))); p = np.stack([xs, yy + rnd.normal(0, .003, len(xs)), 0 * xs + z], -1); e0, e1 = x0 - .05 - .02 * k, x1 + .05 + .02 * k; m.pipe(np.concatenate([[[e0, d.top + .01, z], [e0, yy + .02, z]], p, [[e1, yy + .02, z], [e1, d.top + .01, z]]]), r, [0x2c2f32, 0x1c1e20, 0x3a3e41, 0x5d6568][int(rnd.integers(4))], 'rubber', 6, step=.6, caps=False)
    for x in np.arange(x0 + .2, x1 - .05, .42): m.box(.022, n * .027 + .03, .006, K['steel'], 'steel', r=.001, at=(x, y, z + .016)); m.box(.022, .016, .05, K['steel'], 'steel', r=.001, at=(x, y + n * .0135 + .012, z - .006))
def rows(m, d, lanes, z0=None, z1=None, drop=.135, seed=3):
    """What runs along the boat under a deck beside the large pipes: lanes: [x, kind, (from, to)]. 'cables': a flat bundle on bars, 'conduit': three painted tubes, 'lines': small pipes with their colour bands"""
    r = np.random.default_rng(seed)
    for x, kind, *ends in lanes:
        a, b = ends[0] if ends else (z0 or d.z0, z1 or d.z1); y = d.top - drop; n = {'cables': 7, 'conduit': 3, 'lines': 2}[kind]; gap = {'cables': .021, 'conduit': .034, 'lines': .05}[kind]
        for k in range(n):
            q = x + (k - (n - 1) / 2) * gap; R = float(r.uniform(.007, .0098)) if kind == 'cables' else .0115 if kind == 'conduit' else (.015, .011)[k]; col = int(r.choice([0x3a3e41, 0x2c2f32, 0x4a5053, 0x7b8385, 0x6b2f27, 0x35506a])) if kind == 'cables' else 0xaab0a8 if kind == 'conduit' else 0xa9b0a4
            m.pipe([[q, y - R, a], [q, y - R, b]], R, col, 'rubber' if kind == 'cables' else 'paint', 6 if kind == 'cables' else 8, step=.9)
            if kind == 'lines':
                for z in np.arange(a + .7 + k * .2, b, 2.3): m.pipe([[q, y - R, z], [q, y - R, z + .09]], R + .0012, [K['blue'], K['green'], K['red']][int(r.integers(3))], 'paint', 8)
        for z in np.arange(a + .35, b - .1, .9): m.box(n * gap + .05, .004, .03, K['steel'], 'steel', r=.001, at=(x, y - .030 if kind == 'lines' else y - .025, z)); m.box(n * gap + .05, .006, .03, K['steel'], 'steel', r=.001, at=(x, y + .004, z)); [m.box(.006, .135, .006, K['steel'], 'steel', r=.001, at=(x + s * (n * gap / 2 + .016), y + .045, z)) for s in (-1, 1)]
def overhead(m, d, things):
    """[kind, x, z, more] under the deck above, or under the hull on deck 1"""
    for k, x, z, *a in things:
        with m.push((x, d.roof(x, z, .145) if d.top is None else d.top, z)): globals()[k](m, *a)

# ---- what people own and wear
CLOTH = [0x1f3355, 0x202a22, 0x4a4d50, 0x5a1f22, 0x6a5a3c, 0x27507a, 0x86888a, 0x1a1c1f]
@looses('shoes', 'soaks', .0015)
def sneakers(m, col=None, sole=0xa9a9a2):
    col = col or int(m.rnd.choice([0x2b3036, 0x6a6e72, 0x7a2420, 0x27507a, 0xa3a49e]))
    for s in (-1, 1):
        with m.push((s * .065 + m.rnd.uniform(-.01, .01), 0, m.rnd.uniform(-.03, .03)), ('y', s * .1 + m.rnd.uniform(-.2, .2))): m.soft(.092, .035, .275, sole, 'rubber', 3.4, 5, at=(0, .017, 0)); m.soft(.082, .075, .17, col, 'cloth', 2.6, 6, at=(0, .05, .035)); m.soft(.084, .055, .26, col, 'cloth', 2.6, 6, at=(0, .042, -.002)); m.soft(.05, .012, .07, LEAD, 'cloth', 3, 4, at=(0, .0865, .065)); [m.box(.045, .004, .007, sole, 'cloth', r=.001, at=(0, .076 - .009 * k, -.01 - k * .018), skip='y') for k in range(3)]
@looses('slippers', 'floats', .0015)
def slides(m, col=0x1f2a3a):
    for s in (-1, 1):
        with m.push((s * .065, 0, 0), ('y', s * .12)): m.soft(.095, .028, .27, 0x1b1d1f, 'rubber', 3, 5, at=(0, .014, 0)); m.soft(.10, .055, .085, col, 'vinyl', 2.6, 6, at=(0, .035, -.045))
@looses('bag', 'soaks')
def bag(m, col=None, h=.42, w=.24): # a laundry bag on a cord, heavy at the bottom
    from quarters import sheetlike # which itself begins with this file
    col = col or int(m.rnd.choice(CLOTH)); a = np.linspace(0, 2 * np.pi, 31); p = m.rnd.uniform(0, 6, 3); rows = [np.stack([w * r * np.cos(a) * (f := 1 + k * (np.sin(7 * a + p[0]) + .6 * np.sin(11 * a + p[1] + t * 2)) + .07 * np.sin(2 * a + p[2] + t * 3) * (t < .9)), np.full(31, -h * t) + (.012 * np.sin(3 * a + p[1]) if .3 < t < .97 else 0), w * r * np.sin(a) * f * .84], -1) for r, t, k in ((.17, .08, .16), (.13, .12, .20), (.07, .17, .10), (.15, .22, .16), (.25, .31, .12), (.34, .42, .085), (.41, .54, .06), (.45, .67, .045), (.455, .79, .05), (.41, .89, .05), (.30, .965, .05), (.14, .995, .04), (.01, 1.0, 0))]; sheetlike(m, np.array(rows)[::-1], col, 'cloth', both=False, wrap=True, flip=True); m.pipe([[0, -h * .17, 0], [0, 0, 0]], .004, K['paper'], 'cloth', 5)
@looses('cap', 'soaks')
def cap(m, col=0x1a2436): m.soft(.17, .17, .20, col, 'cloth', 2.1, 5, at=(0, .0, .05)); m.soft(.15, .012, .11, col, 'cloth', 2.4, 3, at=(0, -.045, .165))
@looses('headphones', 'sinks')
def headphones(m): a = np.linspace(0, np.pi, 12); m.pipe(np.stack([.075 * np.cos(a), .09 * np.sin(a), 0 * a], -1), .007, LEAD, 'plastic', 7, step=1); [(m.push((s * .075, -.01, 0), ('z', np.pi / 2)), m.turned([[0, -.018], [.033, -.016], [.037, 0], [.033, .016], [0, .018]], 0x33383c, 'vinyl', 14), m.pop()) for s in (-1, 1)]
@looses('tablet', 'sinks', .0015)
def tablet(m, w=.20, h=.14): m.box(w, h, .008, 0x15171a, 'plastic', r=.003, at=(0, h / 2, 0)); field(m, w - .018, h - .018, (0, h / 2, .0052), *[(0x3a6a8a, 0x1a2a3a), (0x8a5a3a, 0x2a1a22), (0x2a3a4a, 0x10161c)][int(m.rnd.integers(3))])
def fan_(m): # a small fan clipped to the shelf
    m.box(.03, .05, .03, LEAD, 'plastic', r=.004, at=(0, .02, 0)); m.push((0, .11, .02)); [m.pipe(np.stack([r * np.cos(a), r * np.sin(a), 0 * a + z], -1), .002, 0x6a7276, 'steel', 4, closed=True, step=1) for a in (np.linspace(0, 2 * np.pi, 15),) for r, z in ((.062, .0), (.062, .03))]; [m.pipe([[.062 * np.cos(a), .062 * np.sin(a), .03], [0, 0, .034], [-.062 * np.cos(a), -.062 * np.sin(a), .03]], .0014, 0x6a7276, 'steel', 4) for a in np.arange(4) * np.pi / 4]; [(m.push((0, 0, .015), ('z', a), ('x', .0)), m.soft(.03, .055, .006, 0x4a5a66, 'plastic', 2.2, 4, at=(0, .03, 0)), m.pop()) for a in np.arange(3) * 2.094]; m.pop()
def pennant(m, col, l=.34): m.plate([(0, .06), (0, -.06), (l, 0)], .0016, col, 'cloth'); m.box(.018, .125, .003, 0xb0ae9e, 'cloth', r=.0006, at=(.004, 0, .0012))
@looses('teddy', 'soaks', .0015)
def teddy(m, col=0x7a5a3a): m.soft(.10, .12, .09, col, 'cloth', 2.1, 4, at=(0, .06, 0)); m.soft(.085, .08, .08, col, 'cloth', 2.1, 4, at=(0, .145, .005)); [m.soft(.03, .03, .018, col, 'cloth', 2, 3, at=(s * .034, .185, 0)) for s in (-1, 1)]; [m.soft(.038, .038, .085, col, 'cloth', 2.1, 3, at=(s * .038, .025, .055)) for s in (-1, 1)]; [m.soft(.032, .075, .035, col, 'cloth', 2.1, 3, at=(s * .058, .085, .02)) for s in (-1, 1)]; m.soft(.03, .022, .022, 0x9a7a54, 'cloth', 2, 3, at=(0, .135, .045)); m.soft(.008, .007, .006, LEAD, 'gloss', 2, 2, at=(0, .142, .056)); [m.soft(.007, .007, .005, LEAD, 'gloss', 2, 2, at=(s * .018, .158, .043)) for s in (-1, 1)]
