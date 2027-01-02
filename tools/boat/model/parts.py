# Things that stand and hang in the rooms of a submarine: seats, desks with their screens, lamps, valves, cable trays, small gear. Each draws itself into a Mesh round its own zero.
import numpy as np
from loosened import loose, looses
from kit import Mesh, unit, rounded, rot, fillet

INK = dict(graphite=0x363c41, cheek=0x4e575d, dark=0x202326, bezel=0x24282b, top=0x666d70, pad=0x141618, key=0x26292c, pale=0xc0c8bb, cream=0xb6b6a8, white=0xc4c8c4, steel=0x9a9ea0, brass=0xa8874a, red=0x9a221a, yellow=0xc8961a, green=0x2f5c45, blue=0x2f4d68, orange=0xb4551c, seat=0x222d40, trim=0x8f979a, grey=0x7c8486, cable=0x1c1e20, amber=0xd08a1e, paper=0xcfcdc2, brown=0x5a4632)
K = INK

class Room(Mesh):
    """A mesh that also remembers its screens, lamps, lettering and small lights"""
    def __init__(self, cell=0.14, seed=3): super().__init__(cell); self.screens, self.lamps, self.words, self.dots, self.panes = [], [], [], [], []; self.rnd = np.random.default_rng(seed); self.names, self.tags, self.now, self.movers, self.holds, self.throats = [''], [], 0, {}, [], []
    def add(self, *a, **k): super().add(*a, **k); self.tags.append(self.now)
    def part(self, name):
        """`with m.part('tube.0'):` what is drawn now belongs to this piece of the description: damage can later find, tint, bend or take away just these triangles"""
        return _Part(self, name)
    def mover(self, name, pivot, axis, **k):
        """The same for a piece that moves by itself: a door, a wheel, a tray. pivot and axis are in the boat's metres, or in those of the place where one is now"""
        M = self.M; self.movers[name] = dict(pivot=(M @ np.asarray(pivot, float) + self.T).tolist(), axis=unit(M @ np.asarray(axis, float)).tolist(), **k); return _Part(self, name)
    def merge(self, o, at=(0, 0, 0), *turns):
        n = len(o.P); super().merge(o, at, *turns); self.tags += [self.now] * n
        with self.push(at, *turns): self.holds += [(self.M @ p + self.T, self.M @ v, self.now, *rest) for p, v, _, *rest in o.holds]
    def hold(self, at, way, most=.9, r=.006, col=None, surf='steel', wide=None, foot=True):
        """A hanger or bracket from `at` in the direction `way` to whatever stands there when the room is finished (settle); nothing is drawn if there is nothing within `most` metres. wide: (w, h) for a flat bracket instead of a round bar"""
        self.holds.append((self.M @ np.asarray(at, float) + self.T, unit(self.M @ np.asarray(way, float)), self.now, most, r, K['steel'] if col is None else col, surf, wide, foot))
    def settle(self):
        """Draws the hangers and brackets, each exactly as long as it has to be. Once, when everything else is in its place (build_room.py)"""
        if not self.holds: return self
        from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
        P, F = np.concatenate(self.P), np.concatenate(self.F); scene = rtcs.EmbreeScene(); TriangleMesh(scene, P[F].astype(np.float32)); at = np.array([h[0] for h in self.holds]); way = np.array([h[1] for h in self.holds]); hit = scene.run((at + way * .003).astype(np.float32), way.astype(np.float32), output=True); far = np.where(hit['primID'] >= 0, hit['tfar'], 9.) + .003; was, mt = self.now, (self.M, self.T)
        for (p, v, tag, most, r, col, surf, wide, foot), t in zip(self.holds, far):
            if t > most or t < .006: continue
            e = unit(np.cross(v, [0, 1., 0] if abs(v[1]) < .9 else [1., 0, 0])); self.now, self.M, self.T = tag, np.stack([e, v, np.cross(e, v)], 1), p # its own y points to where it goes
            if wide: self.box(wide[0], t + .018, wide[1], col, surf, r=.003, at=(0, t / 2 - .005, 0), skip='yY')
            else: self.turned([[r, -.004], [r, t + .004]], col, surf, 7); foot and t > .05 and self.turned([[r * .9, t - .005], [r * 3.2, t - .005], [r * 3.2, t + .003]], col, surf, 10)
        self.now, (self.M, self.T), self.holds = was, mt, []; return self
    def _quad(self, w, h, at=(0, 0, 0)): p = np.array([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]]) + np.asarray(at); return p @ self.M.T + self.T
    def screen(self, id, w, h, at=(0, 0, 0)): self.screens.append(dict(id=id, p=self._quad(w, h, at), size=(w, h)))
    def glass(self, w, h, at=(0, 0, 0), tint=0xd9c56a): self.panes.append(dict(p=self._quad(w, h, at), c=tint)) # clear glass, faintly tinted, with the room in it; seen from +z
    def lamp(self, group, w, h, power=1.0, at=(0, 0, 0)): self.lamps.append(dict(group=group, p=self._quad(w, h, at), power=power))
    def word(self, text, h, at=(0, 0, 0), ink=0xe8e8e0, back=None, font='bold'): self.words.append(dict(text=text, h=h, o=self._quad(1, 1, at), ink=ink, back=back, font=font, tag=self.now))
    def print(self, im, w, h, at=(0, 0, 0), ink=0x101010): # a picture in one ink (grey, 0 to 255) on a quad; several on one place lie over each other in the order given
        x0, y0, x1, y1 = im.getbbox() or (0, 0, 1, 1); W, H = im.size; self.words.append(dict(text='', im=im.crop((x0, y0, x1, y1)), h=1, o=self._quad(w * (x1 - x0) / W, h * (y1 - y0) / H, np.asarray(at, float) + [w * ((x0 + x1) / 2 / W - .5), h * (.5 - (y0 + y1) / 2 / H), 0]), ink=ink, back=None, tag=self.now))
    def dot(self, colour, r=0.004, at=(0, 0, 0)): self.dots.append(dict(c=colour, p=self._quad(r * 2, r * 2, at)))
    def pick(self, l): return l[int(self.rnd.integers(len(l)))]

class _Part:
    def __init__(self, m, name): self.m, self.name = m, name
    def __enter__(self):
        m = self.m; self.was = m.now
        if self.name not in m.names: m.names.append(self.name)
        m.now = m.names.index(self.name)
    def __exit__(self, *a): self.m.now = self.was

UP = ('x', -np.pi / 2) # what lies on a table: its own z becomes up

def screws(m, pts, r=0.004, col=K['steel'], z=0.0):
    for x, y in pts:
        with m.push((x, y, z), ('x', np.pi / 2)): m.turned([[r, 0], [r, 0.0012], [r * 0.6, 0.0022], [0, 0.0022]], col, 'steel', 6)

def seat(m, col=K['seat'], arms=True, head=False):
    """A watch chair on a rail in the deck, looking at -z"""
    m.box(0.16, 0.012, 0.62, K['steel'], 'steel', at=(0, 0.006, 0)); m.box(0.05, 0.02, 0.6, K['dark'], 'steel', at=(0, 0.02, 0)); m.box(0.24, 0.022, 0.24, K['graphite'], at=(0, 0.036, 0))
    for x in (-.09, .09):
        for z in (-.09, .09): m.rod(0.011, 0.014, K['steel'], n=6, at=(x, 0.045, z))
    m.turned([[0.085, .045], [0.06, .07], [0.042, .1], [0.042, .26], [0.052, .262], [0.052, .3], [0.03, .3], [0.03, .36]], K['trim'], 'steel', 18); m.box(0.3, 0.03, 0.28, K['graphite'], at=(0, 0.365, 0)); m.box(0.43, 0.022, 0.42, K['dark'], 'plastic', r=.01, at=(0, 0.386, 0.0))
    m.pipe([[.12, .37, -.02], [.27, .37, -.02], [.29, .372, -.02]], .007, K['steel'], 'steel', 6); m.rod(.013, .04, K['dark'], 'plastic', 8, at=(.29, .352, -.02)) # height lever
    m.soft(0.47, 0.105, 0.47, col, at=(0, 0.437, -0.005), power=5, n=9); m.soft(.36, .05, .34, col, at=(0, .474, -.01), power=4, n=6)
    for s in (-1, 1): m.pipe([[s * .205, .44, -.225], [s * .235, .44, -.205], [s * .235, .44, .195], [s * .205, .44, .215]], .006, K['dark'], 'vinyl', 6) # piping of the cushion
    with m.push((0, 0.40, 0.235), ('x', 0.17)):
        m.box(0.10, 0.26, 0.022, K['trim'], 'steel', at=(0, 0.1, 0.045)); m.soft(0.44, 0.46, 0.085, col, at=(0, 0.36, 0.0), power=5, n=9); m.soft(.34, .3, .05, col, at=(0, .33, -.027), power=4, n=6); m.box(.36, .4, .014, K['dark'], 'plastic', r=.006, at=(0, .36, .046))
        for y in (.24, .48): m.pipe([[-.17, y, -.052], [.17, y, -.052]], .0035, K['dark'], 'vinyl', 5)
        if head:
            for x in (-.07, .07): m.rod(.008, .1, K['steel'], n=8, at=(x, .57, .01))
            m.soft(.27, .15, .08, col, at=(0, .70, 0), n=6)
    if arms:
        for s in (-1, 1): m.pipe([[s * .2, .375, .12], [s * .275, .39, .12], [s * .275, .62, .1], [s * .275, .64, -.12]], .013, K['graphite'], 'paint', 8, bend=.05); m.soft(.06, .035, .27, K['pad'], at=(s * .275, .655, -.02), n=5)

def handle(m, h, out=0.045, r=0.009, col=K['dark']): m.pipe([[0, -h / 2, 0], [0, -h / 2, out], [0, h / 2, out], [0, h / 2, 0]], r, col, 'plastic', 8, bend=0.025)

def monitor(m, id, w=0.80, h=0.485, deep=0.075, buttons=True, handles=True):
    """A bolted display: frame, bezel, glass set back, handles on both sides; its glass looks at +z, zero in the middle of the glass"""
    b = 0.028; m.box(w, h, deep, K['bezel'], 'plastic', r=.012, at=(0, 0, -deep / 2 - .004), skip='Z'); o = rounded(w - .004, h - .004, .014, 3); W, H = w - 2 * b, h - 2 * b - .012
    for s in (-1, 1): m.box(b, h - .02, .012, K['bezel'], 'plastic', r=.004, at=(s * (w / 2 - b / 2 - .002), 0, .003)); m.box(w - 2 * b + .012, b, .012, K['bezel'], 'plastic', r=.002, at=(0, s * (h / 2 - b / 2 - .002), .0015))
    m.box(w - 2 * b, .016, .009, K['bezel'], 'plastic', r=.003, at=(0, -h / 2 + b + .0055, .0005)); m.screen(id, W, H, at=(0, .006, -.002))
    if buttons:
        for k in range(8): m.box(.016, .006, .004, K['key'], 'plastic', r=.0015, at=(-.11 + k * .0315, -h / 2 + b / 2, .0095))
        m.dot(0x59e08a, .0022, at=(w / 2 - .05, -h / 2 + b / 2, .0095)); m.word('EAGLE  D-32' if w > .7 else 'D-22', .0085, at=(-w / 2 + .055, -h / 2 + b / 2, .0095), ink=0x8d9496)
    screws(m, [(x, y) for x in (-w / 2 + .013, w / 2 - .013) for y in (-h / 2 + .013, h / 2 - .013)], z=.008)
    if handles:
        for s in (-1, 1):
            with m.push((s * (w / 2 - .013), 0, .006)): handle(m, h * .52, .042, .0075)

def keycap(m, x, z, w=.0165, d=.0165, col=K['key'], h=.007): m.box(w, h, d, col, 'plastic', r=.0022, at=(x, h / 2, z), skip='y')
def keyboard(m, ball=True):
    """A flat rugged keyboard with a trackball at its right, lying on y = 0, its front towards +z"""
    m.box(.455, .017, .168, K['graphite'], 'plastic', r=.005, at=(0, .0085, 0)); p = .0191
    with m.push((-.031, .017, 0)):
        for r, (n, x0) in enumerate([(14, 0), (14, .004), (13, .008), (12, .012), (7, 0)]):
            z = -.055 + r * .0215
            if r == 4:
                x = -.178
                for w in (1.4, 1.2, 1.2, 5.6, 1.2, 1.2, 1.4): keycap(m, x + w * p / 2, z, w * p - .0028); x += w * p
                continue
            for k in range(n): keycap(m, -.169 + x0 + k * p, z, .0165, .0165, K['key'] if not (r == 0 and k % 4 == 0) else 0x4a3a1a)
        for r in range(2):
            for k in range(3): keycap(m, .115 + k * p, -.055 + r * .0215)
    with m.push((.196, .017, 0)):
        if ball: trackball(m)
def trackball(m, r=.021):
    m.turned([[r + .007, 0], [r + .007, .004], [r + .001, .006], [r - .002, .002]], K['steel'], 'steel', 20); a = np.linspace(-.1, np.pi / 2, 7); m.turned([[r * np.cos(t), r * np.sin(t) * .85 + .001] for t in a][:-1] + [[0, r * .85 + .001]], 0x23508c, 'gloss', 18)
    for x in (-.014, .014): m.box(.024, .006, .018, K['key'], 'plastic', r=.002, at=(x, .003, .045))

def toggle(m, guard=False, up=True):
    m.turned([[.009, 0], [.009, .003], [.0055, .003], [.0055, .007], [0, .007]], K['steel'], 'steel', 10)
    with m.push((0, .006, 0), ('x', .45 if up else -.45)): m.turned([[.0022, 0], [.0032, .017], [.0026, .02], [0, .021]], K['white'], 'steel', 8)
    if guard:
        with m.push((0, .001, -.014), ('x', -.12)): m.box(.022, .02, .003, K['red'], 'plastic', r=.001, at=(0, .012, -.002)); m.box(.022, .003, .034, K['red'], 'plastic', r=.001, at=(0, .023, .014)); [m.box(.002, .02, .03, K['red'], 'plastic', r=.0008, at=(x, .013, .013)) for x in (-.01, .01)]
def knob(m, r=.012, col=K['dark'], turn=0.0):
    m.turned([[r * 1.25, 0], [r * 1.25, .002], [r, .002], [r * .94, .014], [r * .8, .016], [0, .016]], col, 'plastic', 14)
    with m.push((0, .0162, 0), ('y', turn)): m.box(.0018, .0014, r * .8, K['white'], 'plastic', r=.0002, at=(0, 0, -r * .45))
def push(m, col=0x3a3f42, w=.018, lit=None):
    m.box(w + .005, .003, w + .005, K['dark'], 'plastic', r=.001, at=(0, .0015, 0)); m.box(w, .008, w, col, 'plastic', r=.002, at=(0, .005, 0))
    if lit is not None:
        with m.push((0, .0092, 0), UP): m.dot(lit, w * .28)
def gauge(m, r=.05, face=K['paper'], turn=.6, name='BAR'):
    """A dial with its glass towards +z"""
    with m.push((0, 0, 0), ('x', np.pi / 2)): m.turned([[0, -.03], [r * .92, -.03], [r, -.02], [r * 1.02, .006], [r * .93, .012], [r * .9, .005]], K['graphite'], 'paint', 24); m.turned([[r * .91, .003], [r * .78, .003], [r * .45, .003], [r * .16, .003], [0, .003]], face, 'plastic', 24)
    for k in range(11):
        a = np.radians(220 - 26 * k)
        with m.push((np.cos(a) * r * .74, np.sin(a) * r * .74, .0036), ('z', a)): m.box(r * (.16 if k % 5 == 0 else .1), .0016 if k % 5 == 0 else .001, .0004, K['dark'], 'plastic', r=.0001)
    with m.push((0, 0, .005), ('z', np.radians(220 - 260 * turn))): m.box(r * .7, .0025, .001, K['red'], 'plastic', r=.0004, at=(r * .25, 0, 0))
    m.word(name, r * .2, at=(0, -r * .42, .0042), ink=0x202020)
def wheel(m, r=.06, col=K['red'], spokes=4):
    """A valve's hand wheel, its stem along y"""
    th = np.linspace(0, 2 * np.pi, 19); m.pipe(np.stack([np.cos(th) * r, 0 * th, np.sin(th) * r], -1), r * .12, col, 'paint', 7, closed=True, step=1); m.rod(r * .2, r * .3, col, 'paint', 10, at=(0, -r * .15, 0))
    for k in range(spokes): a = k * 2 * np.pi / spokes; m.pipe([[np.cos(a) * r * .15, 0, np.sin(a) * r * .15], [np.cos(a) * r * .95, 0, np.sin(a) * r * .95]], r * .075, col, 'paint', 5, step=1, caps=False)
def valve(m, r, col, wheelcol=K['red']):
    """On a pipe that runs along z with radius r: flanges, body, bonnet, stem and wheel pointing down"""
    for z in (-1, 1): 
        with m.push((0, 0, z * r * 2.6), ('x', np.pi / 2)): m.rod(r * 1.75, r * .45, col, 'paint', 16, at=(0, -r * .22, 0)); [m.rod(r * .2, r * .8, K['steel'], n=6, at=(np.cos(a) * r * 1.42, -r * .4, np.sin(a) * r * 1.42)) for a in np.arange(6) * np.pi / 3]
    m.soft(r * 2.7, r * 2.7, r * 4.4, col, 'paint', 2.6, 6)
    with m.push((0, 0, 0), ('x', np.pi)): m.turned([[r * 1.0, r * .9], [r * 1.0, r * 1.7], [r * 1.35, r * 1.7], [r * 1.35, r * 2.0], [r * .6, r * 2.0], [r * .5, r * 2.9], [0, r * 2.9]], col, 'paint', 14); m.rod(r * .18, r * 1.4, K['steel'], n=8, at=(0, r * 2.8, 0))
    with m.push((0, -r * 4.0, 0)): wheel(m, r * 1.7, wheelcol)
    w = r * 1.7; m.pipe([[w, -r * 4.0, 0], [w + .004, -r * 4.0 - .03, .002]], .0012, K['steel'], 'steel', 4, step=1); m.push((w + .004, -r * 4.0 - .044, .002), ('x', np.pi / 2)); m.rod(.016, .0016, K['brass'], 'steel', 12, at=(0, -.0008, 0)); m.pop() # its number on a brass tag
def flange(m, r, col):
    with m.push((0, 0, 0), ('x', np.pi / 2)): m.rod(r * 1.6, r * .32, col, 'paint', 16, at=(0, -r * .4, 0), bevel=r * .05); m.rod(r * 1.6, r * .32, col, 'paint', 16, at=(0, r * .08, 0), bevel=r * .05); [m.rod(r * .17, r * 1.3, K['steel'], n=6, at=(np.cos(a) * r * 1.3, -r * .65, np.sin(a) * r * 1.3)) for a in np.arange(8) * np.pi / 4]

def light(m, l=1.1, w=.30, group='white', power=1.0, red=True):
    """A lamp under the overhead that shines down (-y): sheet housing, clear cover with a rim, clips, and a short red part for the night"""
    h = .075; m.box(w, h, l, K['white'], 'paint', r=.012, at=(0, h / 2 + .006, 0), skip='y'); m.box(w * .5, .03, l * .5, K['white'], at=(0, h + .02, 0))
    for s in (-1, 1): m.box(.022, .02, l, K['trim'], 'steel', r=.004, at=(s * (w / 2 - .008), .006, 0)); m.box(w - .006, .019, .022, K['trim'], 'steel', r=.004, at=(0, .0062, s * (l / 2 - .008)))
    k = .2 if red else 0; L = l - .03; m.box(w - .03, .012, .014, K['trim'], 'steel', at=(0, .006, L / 2 - L * k)) if red else None
    with m.push((0, .004, -L * k / 2), ('x', np.pi / 2)): m.lamp(group, w - .03, L * (1 - k) - .004, power)
    if red:
        with m.push((0, .004, L / 2 - L * k / 2), ('x', np.pi / 2)): m.lamp('red', w - .03, L * k - .004, 1.0)
    for z in (-l * .3, l * .3): m.box(w + .02, .012, .02, K['steel'], 'steel', r=.002, at=(0, .012, z)); [m.hold((s * w * .32, h + .008, z), (0, 1, 0), .95) for s in (-1, 1)]

def lantern(m):
    """The yellow battery lamp that comes on when the current fails; shines at +z"""
    m.hold((0, .02, -.0425), (0, 0, -1), .4, col=K['trim'], wide=(.07, .09)); m.hold((0, -.05, -.0425), (0, 0, -1), .4, col=K['trim'], wide=(.1, .012))
    m.box(.13, .17, .085, K['yellow'], 'plastic', r=.012); m.pipe([[-.05, .085, 0], [-.05, .12, 0], [.05, .12, 0], [.05, .085, 0]], .008, K['dark'], 'plastic', 7, bend=.02)
    with m.push((0, .012, .042), ('x', np.pi / 2)): m.turned([[.056, 0], [.056, .03], [.05, .036], [.047, .02], [.02, .004], [0, .004]], K['dark'], 'plastic', 20)
    m.lamp('lantern', .066, .066, 1.0, at=(0, .012, .066)); m.word('EMERGENCY', .012, at=(0, -.062, .0435), ink=0x111111); m.box(.02, .012, .012, K['red'], 'plastic', r=.003, at=(.045, .09, .02))
def phone(m, cord=True):
    """A handset in its cradle on a wall, front at +z"""
    m.hold((0, 0, -.0005), (0, 0, -1), .3, col=K['trim'], wide=(.08, .15))
    m.box(.11, .2, .045, K['graphite'], 'plastic', r=.008, at=(0, 0, .022)); m.soft(.05, .055, .045, K['dark'], 'plastic', 3, 5, at=(0, .085, .066)); m.soft(.05, .055, .045, K['dark'], 'plastic', 3, 5, at=(0, -.085, .066)); m.pipe([[0, .085, .085], [0, .05, .1], [0, -.05, .1], [0, -.085, .085]], .014, K['dark'], 'plastic', 8, bend=.04)
    for r in range(3): m.box(.012, .012, .006, K['grey'], 'plastic', r=.002, at=(.04, .03 - r * .025, .047)); 
    m.dot(0xffb340, .003, at=(-.04, .08, .046))
    if cord: t = np.linspace(0, 1, 90); a = t * 2 * np.pi * 15; m.pipe(np.stack([.012 * np.cos(a) + .03 * np.sin(t * np.pi), -.11 - .22 * np.sin(t * np.pi) , .05 + .012 * np.sin(a) + .02 * t], -1), .0028, K['cable'], 'rubber', 5, step=1)
def headset(m):
    """Hanging from a hook at 0"""
    a = np.linspace(-.15, np.pi + .15, 13); m.pipe(np.stack([.075 * np.cos(a), .085 * np.sin(a) - .09, 0 * a], -1), .006, K['dark'], 'plastic', 6, step=1)
    for s in (-1, 1): m.soft(.032, .085, .072, K['dark'], 'vinyl', 3, 6, at=(s * .072, -.125, 0)); m.soft(.02, .06, .05, K['graphite'], 'plastic', 3, 5, at=(s * .09, -.125, 0))
    m.pipe([[.09, -.14, .01], [.085, -.19, .05], [.05, -.21, .07]], .003, K['dark'], 'plastic', 5, bend=.03); m.soft(.014, .014, .022, K['dark'], 'rubber', 2.5, 4, at=(.045, -.212, .073)); m.pipe([[0, .02, -.03], [0, .003, -.03], [0, -.005, .0], [0, .01, .012]], .004, K['steel'], 'steel', 6, bend=.01)
    m.pipe([[-.09, -.16, 0], [-.085, -.26, -.01], [-.05, -.34, -.02], [-.04, -.42, -.03]], .003, K['cable'], 'rubber', 5, bend=.06)
@looses('mug', 'sinks', .0015)
def mug(m, col=K['white']): m.turned([[.0, .003], [.036, .003], [.039, .008], [.04, .09], [.0385, .092], [.036, .09], [.035, .03], [0, .028]], col, 'gloss', 18); m.turned([[.0355, .072], [0, .072]], 0x1c0f08, 'gloss', 16); m.pipe([[.038, .078, 0], [.066, .075, 0], [.066, .028, 0], [.038, .024, 0]], .005, col, 'gloss', 6, bend=.02)
@looses('clipboard', 'soaks', .0015)
def clipboard(m): m.box(.23, .004, .32, K['brown'], 'wood', r=.0015, at=(0, .002, 0)); m.box(.21, .003, .285, K['paper'], 'plastic', r=.0003, at=(.002, .0055, .008)); m.box(.1, .012, .03, K['steel'], 'steel', r=.004, at=(0, .011, -.145)); [m.box(.15 - .02 * (k % 3), .0004, .002, 0x4a4e52, 'plastic', r=0, at=(-.015, .0076, -.09 + k * .018), skip='y') for k in range(11)]
@looses('folder', 'soaks')
def binder(m, col=K['blue'], w=.05): m.box(w, .3, .24, col, 'plastic', r=.005, at=(0, .15, 0)); m.box(w * .7, .09, .001, K['paper'], 'plastic', r=0, at=(0, .2, .1206))
@looses('bottle', 'floats')
def bottle(m): m.turned([[0, 0], [.034, 0], [.036, .01], [.036, .15], [.02, .185], [.016, .19], [.018, .192], [.018, .212], [0, .214]], K['grey'], 'steel', 16)
def extinguisher(m): 
    m.turned([[0, 0], [.07, 0], [.075, .02], [.075, .38], [.05, .43], [.022, .45], [.022, .48], [0, .48]], K['red'], 'gloss', 20); m.box(.03, .05, .1, K['dark'], 'plastic', at=(0, .501, .02)); m.box(.02, .01, .13, K['dark'], 'plastic', at=(0, .53, .03)); m.pipe([[0, .48, -.02], [-.05, .5, -.02], [-.1, .4, 0], [-.096, .2, 0]], .009, K['cable'], 'rubber', 7, bend=.06); m.turned([[0, .03], [.026, .03], [.028, .034], [.013, .17], [.012, .215], [.009, .22]], K['dark'], 'plastic', 14, at=(-.096, 0, 0)); m.box(.05, .02, .03, K['steel'], 'steel', r=.002, at=(-.082, .19, 0)) # the horn, in its clip
    for y in (.1125, .3425): m.hold((0, y, -.0775), (0, 0, -1), .35, col=K['trim'], wide=(.05, .035))
    for y in (.1, .33): m.turned([[.077, y], [.077, y + .025]], K['steel'], 'steel', 20)
    m.word('CO2', .035, at=(0, .24, .0765), ink=0xffffff)
def cabinet(m, w, h, d, col=K['pale'], name=None, vents=True, door=True):
    """An equipment box on a wall, its front at +z, zero in the middle of its back"""
    m.box(w, h, d, col, r=.008, at=(0, 0, d / 2)); 
    if door: m.box(w - .03, h - .03, .012, col, r=.005, at=(0, 0, d + .004)); [m.box(.012, .035, .012, K['steel'], 'steel', r=.003, at=(-w / 2 + .012, y, d + .008)) for y in ((-h * .3, h * .3) if h > .25 else (0,))]; m.box(.018, .045, .014, K['steel'], 'steel', r=.004, at=(w / 2 - .035, 0, d + .016))
    if vents and h > .25:
        for k in range(5): m.box(w * .5, .006, .004, K['dark'], 'plastic', r=.001, at=(0, -h * .3 + k * .016, d + .011))
    if name: m.word(name, min(.022, h * .12), at=(0, h * .32, d + .0115), ink=0x15181a, back=0xb9bbb4)
    screws(m, [(x, y) for x in (-w / 2 + .012, w / 2 - .012) for y in (-h / 2 + .012, h / 2 - .012)], .004, z=d)
