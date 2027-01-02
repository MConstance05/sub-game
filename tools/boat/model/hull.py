# The outside of the new submarine: hull with its casing, sail, fins, propulsor, every opening with a lid that moves, masts and small parts. Where things are comes from the boat's
# description (src/dev/boats/next.js); this file says what they look like. Metres of the boat: x starboard, y up, z aft.
#   python3 hull.py <boat.json> <out.bin>
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapely.geometry import Polygon, Point, LineString, box as rect, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity
from skin import Surface, Boat, polys, unit
from kit import Mesh
import pack, lids

COAT, SAILCOAT, FINCOAT = [(.0165, .0188, .0212, .47, 0, k, 0) for k in (1, 2, 3)]; DECK = (.0150, .0168, .0190, .60, 0, 4, 0); EDGE = (.012, .013, .014, .7, 0, 0, 0); SLEEVE = (.055, .057, .056, .55, .35, 6, 0); BLACK = (.006, .0065, .007, .85, 0, 0, 0); METAL = (.17, .18, .175, .5, .35, 0, 0); STEEL = (.055, .06, .063, .55, .2, 0, 0)
WHITE = (.55, .56, .54, .6, 0, 0, 0); INNER = (.30, .33, .31, .5, 0, 6, 150); BRONZE = (.125, .082, .042, .40, .75, 0, 0); GLASS = (.01, .016, .02, .06, 0, 0, 0); PLANE = (.0180, .0202, .0226, .47, 0, 3, 0); RED, GREEN = (.16, .008, .006, .10, 0, 0, 0), (.004, .085, .030, .10, 0, 0, 0)
RUSTY, FACED, RING = (.050, .026, .015, .80, .10, 0, 0), (.40, .42, .43, .24, .90, 0, 0), (.036, .041, .046, .46, .15, 4, 0)
ease = lambda k: (lambda t: t * t * t * (t * (6 * t - 15) + 10))(np.clip(k, 0, 1))
smax = lambda a, b, k: np.maximum(a, b) + np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
smin = lambda a, b, k: -smax(-a, -b, k)

class Hull(Boat):
    def __init__(self, d):
        super().__init__(); self.d = d; H = d['hull']; self.R = H['radius']; n, t = H['nose'], H['tail']; self.end = 62.7; self.K = d['casing']
        self.body = lambda z: np.where(z < n['from'], self.R * np.sqrt(np.maximum(0, 1 - np.clip((n['from'] - z) / n['long'], 0, 1) ** n['bend'])), np.where(z > t['from'], self.R * (1 - t['taper'] * np.clip((z - t['from']) / t['long'], 0, 1) ** t['bend']), self.R))
        q = -65 + 17 * np.linspace(0, 1, 4000) ** 3; z = np.concatenate([q, np.linspace(-48, 65, 6000)[1:]]); r = self.body(z); s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(z), np.diff(r)))]); self._z, self._r, self._s = z, r, s; self.S = lambda q: np.interp(q, z, s); self.Z = lambda q: np.interp(q, s, z)
        nose = self.S(-48); us = np.concatenate([[.002, .1, .25, .45, .7], np.arange(1, nose, .55), np.arange(nose, self.S(31), .75), np.arange(self.S(31), self.S(self.end), .5), [self.S(self.end)]]); vs = np.linspace(-np.pi, np.pi, 145) * self.R; self.hull = Surface(self.at, us, vs, 1, 4e-3)
        if (self.hull.normal(np.array([60.]), np.array([0.])) @ [0, 1, 0])[0] < 0: self.hull.side = -1
    def section(self, z): # height of the casing's deck, half its flat width
        k = self.K; on = ease((z - (k['from'] - 13)) / 13.) * ease((k['to'] + 12 - z) / 12.); wide = 2.15 + 1.1 * ease((z + 33) / 27) * ease((37 - z) / 15); return self.body(z) - .55 + on * (k['y'] + .03 - self.R + .55), wide * (.5 + .5 * on)
    def at(self, u, v):
        z = self.Z(u); a = np.abs(v) / self.R; rb = self.body(z); y, w = self.section(z); c, s = np.cos(a), np.sin(a); q = .012 * s * s; rd = np.where(c > .05, 2 * y / (c + np.sqrt(np.maximum(1e-6, c * c + 4 * q * y))), 99.); far = np.hypot(w, y); f = np.arctan2(w, np.maximum(y, .01)) + np.arccos(np.clip(rb / np.maximum(far, 1e-6), 0, 1)); rs = np.where(a < f, rb / np.maximum(.2, np.cos(f - a)), rb)
        rc = np.where((a < 1.5) & (y > 1.5), smin(rd, rs, .30), 0.); r = np.where(y > 1.5, np.maximum(smax(rb, rc - .06 - .5 * ease((a - f) / .25 + .3), .24), rb), rb); r = np.where(a > 1.45, rb, r); return np.stack([np.sign(v) * s * r, c * r, z], -1)
    # ---- outlines on the hull
    def over(self, x, z): # seen from above: which (u, v) lies at x, z
        x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); lo, hi = np.zeros(x.shape), np.full(x.shape, 1.45 * self.R); u = self.S(z)
        for _ in range(40): m = (lo + hi) / 2; big = self.at(u.ravel(), m.ravel())[:, 0].reshape(x.shape) > np.abs(x); hi = np.where(big, m, hi); lo = np.where(big, lo, m)
        return np.stack([u, lo * np.sign(x)], -1)
    def plan(self, shape): f = lambda r: self.over(*np.asarray(r.segmentize(.15).coords).T); return Polygon(f(shape.exterior), [f(q) for q in shape.interiors])
    def beside(self, x, y, z, shape): # an outline in (along z, round the hull) with its middle at a place on the side
        a = np.arctan2(abs(x), y); u0 = self.S(z); du = 1e-2; r = np.linalg.norm(self.at(np.array([u0]), np.array([a * self.R]))[0, :2]); slope = np.linalg.norm(self.at(np.array([u0 + du]), np.array([a * self.R])) - self.at(np.array([u0 - du]), np.array([a * self.R]))) / (2 * du); s = np.sign(x); f = lambda c: np.stack([u0 + np.asarray(c)[:, 0] / slope, s * (a * self.R + np.asarray(c)[:, 1] * self.R / r)], -1)
        return Polygon(f(shape.exterior.segmentize(.15).coords), [f(q.segmentize(.15).coords) for q in shape.interiors])
    def line(self, k, i): # mouth of a weapon's tube, and the way out along its middle
        t = next(p for p in self.d['parts'] if p.get('for') == f'{k}{i}')['tube']; o = np.array(self.d['places'][k][i], float); a, c = np.array(t[0], float), np.array(t[1], float); a, c = (a, c) if np.linalg.norm(a - o) > np.linalg.norm(c - o) else (c, a); return o, unit(c - a)
    def pierce(self, o, way, r, deep=0.0, n=56): # where a round bore of that radius comes through the skin, or through a shell `deep` under it: outline in (u, v), and the same ring in the boat
        e = unit(np.cross(way, [0, 1, 0] if abs(way[1]) < .9 else [0, 0, 1])); f = np.cross(way, e); th = np.arange(n) * 2 * np.pi / n; ring = o + r * (np.cos(th)[:, None] * e + np.sin(th)[:, None] * f); uv = lambda P: np.stack([self.S(P[:, 2]), np.arctan2(P[:, 0], P[:, 1]) * self.R], -1)
        def out(P): q = uv(P); return (np.hypot(P[:, 0], P[:, 1]) > np.linalg.norm(self.at(*q.T)[:, :2], axis=1)) | (P[:, 2] < self._z[0])
        lift = np.zeros((n, 3))
        for _ in range(3 if deep else 1):
            lo, hi = np.full(n, -3.), np.full(n, 5.)
            for _ in range(36): m = (lo + hi) / 2; x = out(ring + lift + m[:, None] * way); hi = np.where(x, m, hi); lo = np.where(x, lo, m)
            P = ring + lift + lo[:, None] * way; q = uv(P); lift = self.hull.normal(*q.T) * deep
        return Polygon(q), ring + lo[:, None] * way
def slab(w, l, r=.1, at=(0, 0)): q = rect(-w / 2 + r, -l / 2 + r, w / 2 - r, l / 2 - r).buffer(r, quad_segs=6); return affinity.translate(q, *at)
def disc(r, at=(0, 0), n=16): return Point(*at).buffer(r, quad_segs=n)
def smaller(p, d): return p.buffer(-d, join_style='mitre')

GAP = .018
STEPS = (-25.45, 25.85) # where the steps lie on both sides, metres aft of the middle
UNDER = (.050, .056, .055, .62, .1, 6, 0)
RUBBER = (.010, .0105, .011, .8, 0, 0, 0)
def hinged(s, l, near, ax):
    """Where a lid really turns: on the edge of its own outline, on the side of `near`, half way along. Comes with the way into the lid, the way out of the hull, and how deep and wide the lid is from there"""
    c = np.array(l.exterior.segmentize(.03).coords); P = s.at(*c.T); q = l.representative_point() if not l.contains(l.centroid) else l.centroid; u, v = np.array([q.x]), np.array([q.y]); mid, up = s.at(u, v)[0], s.normal(u, v)[0]; ax = unit(ax); d = unit(np.cross(ax, up)); d = d * np.sign((near - mid) @ d or 1); k = (P - mid) @ d; edge = P[k > k.max() - .05]; t = (edge - mid) @ ax; h = edge[np.argmin(abs(t))]; h = h - ax * ((h - mid) @ ax) + d * (k.max() - (h - mid) @ d + .012); up = unit(np.cross(d, ax)); up *= np.sign(up @ s.normal(u, v)[0])
    return h, (-d, up, ax, k.max() - k.min(), np.ptp((P - mid) @ ax))
def arms(b, h, pin, thick, name, base, gap, angle=1.8, foot=.11, METAL=METAL, STEEL=STEEL, cheek=None): # two arms under the lid that reach to a pin in the edge of the hole, each between the cheeks of a bracket on the wall of the hole
    into, up, ax, deep, wide = pin; k = min(1, deep / 1.1); w = (.035 * k + .012) * (1.5 if deep > 1.3 else 1); low = thick + .03 * k; now = b.now
    def bar(a, c, r0, r1, t0, t1, ink): # a block: along the axis a to c, into the lid r0 to r1, below the skin t0 to t1
        P = np.array([h + ax * x + into * y - up * z for x in (a, c) for y in (r0, r1) for z in (t0, t1)]); m = P.mean(0)
        for f in ((0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)): q = P[list(f)]; n = unit(np.cross(q[1] - q[0], q[2] - q[0])); n *= np.sign((q.mean(0) - m) @ n); b.add(q, np.repeat(n[None], 4, 0), [[0, 1, 2], [0, 2, 3]], ink)
    def horn(x, r0, r1): # the arm goes on behind the pin as a quarter of a ring, which comes out between the cheeks of its bracket as the lid opens: so lid and hull are joined in every position
        q = np.linspace(-.12, min(angle, .70 if deep > 1.3 else 1.45 if k < .6 else 1.2), 9); d = -np.outer(np.cos(q), up) - np.outer(np.sin(q), into); n = d[:, None]
        for e in (-1, 1): P = np.stack([h + ax * (x + e * w) + d * r0, h + ax * (x + e * w) + d * r1], 1); b.add(P, np.broadcast_to(ax * e, P.shape), [t for i in range(8) for t in ([2 * i, 2 * i + 1, 2 * i + 3], [2 * i, 2 * i + 3, 2 * i + 2])], METAL)
        for r, e in ((r0, -1), (r1, 1)): P = np.stack([h + ax * (x - w) + d * r, h + ax * (x + w) + d * r], 1); b.add(P, np.broadcast_to(n * e, P.shape), [t for i in range(8) for t in ([2 * i, 2 * i + 1, 2 * i + 3], [2 * i, 2 * i + 3, 2 * i + 2])], METAL)
    for x in ((-.24 * wide, .24 * wide) if wide < 3.2 else (-.40 * wide, -.14 * wide, .14 * wide, .40 * wide)):
        b.part(name); horn(x, max(.03, thick * .8), low + .012 * k); bar(x - w, x + w, .015, .46 * deep, thick - .004, low + .012 * k, METAL); bar(x - w, x + w, .003, .05 * k + .02, min(thick, .045), low + .012 * k, METAL)
        b.part(base); [bar(x + e * (w + .006), x + e * (w + .006 + .022 * k), .004, cheek or (.24 if deep > 1.3 or k < .6 else .15) * k, thick + .008, low + foot * k, STEEL) for e in (-1, 1)]; bar(x - w * 1.9, x + w * 1.9, .004, .016, low + .03 * k, low + foot * k, STEEL)
        bar(x - w - .006 - .026 * k, x + w + .006 + .026 * k, -.006, .018, .008, .032, METAL) # the pin itself: with a lid that opens far the arm turns out of the cheeks and leaves it to be seen
    b.part(now)
def ribs(b, s, l, rib, t, no): # the inside of a heavy lid: a frame round it, webs across, and its number, to be read from the middle of the deck while it stands open. The lid turns on its outer edge
    u0, v0, u1, v1 = l.bounds; side = np.sign(v0 + v1); h = lambda k: (v1 - k * (v1 - v0)) if side > 0 else (v0 + k * (v1 - v0)); mid = (u0 + u1) / 2; wide = u1 - u0; n = 2 if wide < 3 else 4; w = .022
    bars = [rib.difference(smaller(rib, .045)), rect(u0, h(.53) - w, u1, h(.53) + w)] + [rect(q - w, min(h(.53), h(1)), q + w, max(h(.53), h(1))) for q in (mid + wide * .48 * (2 * (i + .5) / n - 1) for i in range(n))]; web = unary_union(bars).intersection(rib)
    for q in polys(web): b.sheet(s, q, METAL, -t - .06, back=True); b.wall(s, q, -t, -t - .06, METAL)
    if no: q = text(str(no), .24 if wide > 2 else .19 if wide > 1 else .15); cx, cy = (q.bounds[0] + q.bounds[2]) / 2, (q.bounds[1] + q.bounds[3]) / 2; q = affinity.affine_transform(affinity.translate(q, -cx, -cy), [side, 0, 0, -side, mid, h(.75 if wide > 2 else .70)]); [b.sheet(s, o, WHITE, -t - .010, back=True) for o in polys(q)]
def handled(b, s, l, t, dogs, wheel=.13, webs=(), deep=.045): # the inside of a lid people open by hand: a frame, webs across it, the wheel and the dogs it drives, each on its rod
    rib = smaller(l, .10); ring = rib.difference(smaller(rib, .035)); u0, v0, u1, v1 = l.bounds; c = l.centroid; web = unary_union([ring] + [rect(u0, q - .016, u1, q + .016).intersection(rib) for q in webs])
    for q in polys(web): b.sheet(s, q, METAL, -t - deep, back=True); b.wall(s, q, -t, -t - deep, METAL)
    at = lambda u, v, h: (s.at(np.array([u]), np.array([v]))[0] - s.normal(np.array([u]), np.array([v]))[0] * (t + h)).tolist(); m = Mesh(.4); k = lambda a, r, h: at(c.x + np.cos(a) * r, c.y + np.sin(a) * r, h)
    if wheel: m.pipe([k(a, wheel, .10) for a in np.linspace(0, 2 * np.pi, 25)], .011, 0xa03018, 'paint', 8); [m.pipe([k(0, 0, .10), k(a, wheel, .10)], .008, 0xa03018, 'paint', 6) for a in (.3, 2.394, 4.489)]; m.pipe([k(0, 0, 0), k(0, 0, .115)], .022, 0x7c8588, 'steel', 12)
    for u, v in dogs: m.pipe([at(c.x + (u - c.x) * .12, c.y + (v - c.y) * .12, .03), at(u, v, .03)], .009, 0x9aa2a4, 'steel', 6); m.pipe([at(u - .035, v, .03), at(u + .035, v, .03)], .020, 0x7c8588, 'steel', 8)
    if wheel or dogs: b.mesh(m)
def opening(b, s, name, outline, ink, hinge, axis, angle, deep=.45, thick=.10, tube=None, kind=None, leaf=None, base='skin', floor=True, during=(0, 1), marks=(), slid=False, lining=EDGE):
    """A hole in a surface, its rim and well, and the lid as a part of its own. hinge: a place on the edge; tube: (radius, end) of what lies under it"""
    now = b.now; b.part(base)
    own = kind in ('saildoor', 'bridge') # what lies behind these is a part of its own, which steps aside for the rooms (src/dev/aboard/deck.js)
    if own: b.wall(s, outline, 0, -.16, lining, inward=True); b.part(f'well.{name}', kind='well', pivot=[0, 0, 0], axis=[0, 1, 0], angle=0)
    if floor: b.wall(s, outline, -.16 if own else 0, -deep + (.10 if lining is not EDGE else 0), lining, inward=True); lining is not EDGE and b.wall(s, outline, -deep + .10, -deep, RUSTY, inward=True) # water stands in the corner of the floor
    if floor:
        b.sheet(s, outline if tube is None else outline.difference(tube[2]), BLACK if kind == 'saildoor' else STEEL if tube is None else METAL, -deep)
    if tube: # under it the lining that the game draws (src/view/silo.js); a tube for something else ends in a lid of its own
        if kind in ('uav', 'hatch'): b.part(base if kind == 'uav' else f'well.{name}', **({} if kind == 'uav' else dict(kind='well', pivot=[0, 0, 0], axis=[0, 1, 0], angle=0))); b.wall(s, tube[2], -deep, -deep - 1.2, INNER, inward=True); b.sheet(s, tube[2], (.20, .21, .20, .6, 0, 0, 0), -deep - (.16 if kind == 'uav' else 1.2)); b.part(base)
        rim = tube[2].difference(smaller(tube[2], .05)); (b.sheet(s, rim, METAL, -deep + .03), b.wall(s, rim, -deep + .03, -deep - .12, METAL))
    for i, l in enumerate(leaf or [outline]):
        n = name if len(leaf or [0]) == 1 else f'{name}.{"ab"[i]}'; h = hinge[i] if leaf else hinge; ax = axis[i] if leaf else axis; h, pin = (h, None) if slid else hinged(s, l, np.asarray(h, float), np.asarray(ax, float)); flip = pin is not None and np.cross(np.asarray(ax, float), pin[0]) @ pin[1] * angle < 0; ax = tuple(-q for q in ax) if flip else ax; b.part(n, kind=kind or name.split('.')[0], pivot=h, axis=ax, angle=angle, during=during); q = smaller(l, GAP); b.lid(s, q, ink, thick, under=STEEL, seal=(smaller(l, GAP + .03).difference(smaller(l, GAP + .03 + min(.05, thick * .5))), RUBBER) if thick > .045 and l.area > .1 else None, edge=METAL if thick > .15 else STEEL, marks=marks)
        rib = smaller(l, .16)
        if pin: arms(b, h, pin, thick, n, base, GAP, abs(angle), **(dict(STEEL=METAL, cheek=.07) if kind == 'saildoor' else {})) # the brackets of the door are in the sun while it stands open: short, and of the metal of its arms
        if thick > .08 and rib.area > .1: b.sheet(s, rib, UNDER if kind in ('c', 'n', 'a', 'r') else METAL, -thick - .035, back=True); b.wall(s, rib, -thick, -thick - .035, METAL)
        if pin and (kind or '') in ('c', 'n', 'a', 'r'): ribs(b, s, l, rib, thick + .035, int(name.split('.')[1]) + 1 if '.' in name else None)
        if kind in ('hatch', 'saildoor', 'bridge', 'mastdoor'):
            u0, v0, u1, v1 = l.bounds; c = l.centroid; du, dv = (u1 - u0) / 2, (v1 - v0) / 2; b.part(n)
            if kind == 'hatch' and 'loading' not in name: handled(b, s, l, thick + .035, [(c.x + np.cos(a) * du * .84, c.y + np.sin(a) * du * .84) for a in np.arange(6) * np.pi / 3 + .52], .15)
            elif kind == 'hatch': handled(b, s, l, thick + .035, [], 0, (c.y - dv * .36, c.y + dv * .36)) # no wheel: the one on the lower lid needs the room
            elif kind == 'saildoor': handled(b, s, l, thick, [(c.x + a * du * .84, c.y + e * dv * .80) for a in (-.62, .62) for e in (-1, 1)], .12)
            else: handled(b, s, l, thick, [], 0, (c.y,), .03)
    b.part(now)

def people(b, H, name, x, z, r, tube, shape):
    """A hatch for people: a plate flush with the deck, and under it on the same hinge the pressure lid (lids.py), which lies on a polished seat"""
    now = b.now; o = b.plan(shape); hole = b.plan(tube); D = lids.SEAT; rc = np.sqrt(tube.area / np.pi); mid = b.at(*b.over(np.array([x]), np.array([z])).T)[0]
    b.part('skin'); b.wall(H, o, 0, -D, EDGE, inward=True); b.sheet(H, o.difference(hole), FACED, -D)
    b.part(f'well.{name}', kind='well', pivot=[0, 0, 0], axis=[0, 1, 0], angle=0); b.wall(H, hole, -D, -D - 1.2, INNER, inward=True); b.sheet(H, hole, (.20, .21, .20, .6, 0, 0, 0), -D - 1.2); trunk(b, mid, rc - .005, D)
    near = b.at(*b.over(np.array([x]), np.array([z + r + .03])).T)[0]; h, pin = hinged(H, o, near, np.array([-1., 0, 0])); ax = (-1, 0, 0) if np.cross([-1., 0, 0], pin[0]) @ pin[1] > 0 else (1, 0, 0)
    b.part(name, kind='hatch', pivot=h, axis=ax, angle=1.75, during=(0, 1)); q = smaller(o, GAP); edge = smaller(q, .035); b.lid(H, q, DECK, .042, under=RUSTY, edge=RUBBER, seal=(q.difference(edge), RUBBER)); frame = smaller(q, .05).difference(smaller(q, .066)); b.wall(H, frame, -.042, -.085, RUSTY); b.sheet(H, frame, RUSTY, -.085, back=True)
    m = Mesh(.4); m.push(tuple(mid)); lids.dome(m, rc); lids.under(m, rc, seed=3 + int(z > 0))
    for a in np.arange(10) * np.pi / 5 + .31: c, e = np.cos(a) * (rc - .03), np.sin(a) * (rc - .03); m.rod(.011, .075, lids.STEEL, 'steel', 8, at=(c, -.125, e)); m.rod(.020, .014, lids.STEEL, 'steel', 6, at=(c, -.088, e)) # adjustable studs between the two
    m.pop(); b.mesh(m); arms(b, h, pin, .042, name, 'skin', GAP, 1.75, foot=.088, METAL=(.045, .049, .052, .45, .5, 0, 0)); b.part(now); return o

def bored(b, H, k, i, name, r, grow, ledge, thick, ink, hinge, angle, slide=None, marks=()):
    """An opening for a tube that meets the skin at a slant: the lid covers the whole bore and lies on a ledge round it, and from there a sleeve leads to the lining of the tube, which the game draws (src/view/silo.js)"""
    o, way = b.line(k, i); outline = b.pierce(o, way, r + grow)[0]; hole, ring = b.pierce(o, way, r, ledge); n = H.normal(*[np.array([q]) for q in outline.centroid.coords[0]])[0]; mid = H.at(*[np.array([q]) for q in outline.centroid.coords[0]])[0]; e = b.d['tubes'][k]['top']
    now = b.now; b.part('skin'); b.wall(H, outline, 0, -ledge, EDGE, inward=True); b.sheet(H, outline.difference(hole), METAL, -ledge); gap = (ring - o) @ way; assert gap.min() > e + .01, (name, 'the lining begins outside the sleeve', gap.min(), e)
    deepest.setdefault(k, []).append((round(gap.min(), 2), round(gap.max(), 2))); end = ring + np.outer(e - gap, way); P = np.stack([ring, end]); P = np.concatenate([P, P[:, :1]], 1); c = o + np.outer(gap, way); N = unit(c - ring); N = np.stack([N, N]); N = np.concatenate([N, N[:, :1]], 1); m = P.shape[1]; q = np.arange(2 * m).reshape(2, m); b.add(P, N, np.concatenate([np.stack([q[0, :-1], q[0, 1:], q[1, 1:]], -1), np.stack([q[0, :-1], q[1, 1:], q[1, :-1]], -1)]), SLEEVE)
    near = mid + np.asarray(hinge[0], float) * 2; opening(b, H, name, outline, ink, near, hinge[1], angle, ledge, thick, kind=k, floor=False, marks=marks, slid=slide is not None)
    if slide is not None: b.meta[name].update(slide=aft_under(b, H, name, outline, mid, n, o, way, r, slide, thick))
    else: beside_bore(b, name, outline, o, way, r, angle)
    b.part(now); return outline
def beside_bore(b, name, outline, o, way, r, angle):
    """How far an open lid stands from what comes out of its tube"""
    q = b.meta[name]; c, k = np.asarray(q['pivot'], float), unit(np.asarray(q['axis'], float)); P = b.at(*np.array(outline.exterior.segmentize(.05).coords).T) - c; ring = P
    P = np.concatenate([P * t for t in np.linspace(.0, 1, 12)]); P = P * np.cos(angle) + np.cross(k, P) * np.sin(angle) + k * (P @ k)[:, None] * (1 - np.cos(angle)); d = P + c - o; m = np.linalg.norm(d - np.outer(d @ way, way), axis=1).min() - r; print(f'   {name}: open lid {m:.2f} m from the bore' + ('  TOO NEAR' if m < 0 else ''))
def aft_under(b, H, name, outline, mid, n, o, way, r, far, thick):
    """How a shutter slides: in from its seat, then aft between the skin and the tube. The skin goes outwards there and the tube inwards, so its way follows the skin; straight aft it would lie in the bore"""
    c = np.array(outline.centroid.coords[0]); best = None; P = b.at(*np.array(outline.exterior.segmentize(.1).coords).T); P = np.concatenate([P, P - n * thick]); z = P - o
    for down in np.arange(.16, .60, .02):
        u = np.interp(mid[2] + far, b._z, b._s); q = np.array([[u, c[1]]]); to = b.at(*q.T)[0] - H.normal(*q.T)[0] * down; L = P - mid + to; uv = np.stack([b.S(L[:, 2]), np.arctan2(L[:, 0], L[:, 1]) * b.R], -1); skin = (np.linalg.norm(b.at(*uv.T)[:, :2], axis=1) - np.hypot(L[:, 0], L[:, 1])).min(); d = L - o; tube = np.linalg.norm(d - np.outer(d @ way, way), axis=1).min() - r; m = min(skin, tube)
        if best is None or m > best[0]: best = (m, down, skin, tube, to)
    m, down, skin, tube, to = best; print(f'   {name}: open, {skin:.2f} m under the skin and {tube:.2f} m beside the tube'); fails = m < .02 and print('   ', name, 'SHUTTER TOUCHES', round(down, 2), np.ptp(P, axis=0).round(2), way.round(2), n.round(2))
    sink = min(down, .20); return [(-n * sink).tolist(), (to - mid + n * sink).tolist()]
deepest = {}
def cover(b, H, x, z, r, deep, no=None, n=30): # what shuts a missile's tube below its lid: a dome of brittle plastic in gores that the missile breaks, held by a ring with bolts
    at = lambda q: b.at(*b.over(np.array([q]), np.array([z])).T)[0]; p = at(x); e = at(x + .2) - at(x - .2); b.part('skin'); m = Mesh(.4); m.push(tuple(p), ('z', np.arctan2(e[1], e[0]))); y = -deep - .145; a = np.arange(8) * np.pi / 4 + .2
    m.turned([[r * .985, y - .01], [r * .84, y + .035], [r * .62, y + .07], [r * .36, y + .095], [0, y + .105]], 0x4d5c53, 'paint', n); d = lambda q: y + .105 - .115 * (q / (r * .985)) ** 2
    for t in a: m.pipe([[np.cos(t) * q * r, d(q * r) + .001, np.sin(t) * q * r] for q in (.24, .62, .96)], .009, 0x2c332f, 'rubber', 4)
    m.turned([[r * .25, d(r * .25) + .004], [r * .235, d(r * .235) + .012], [r * .22, d(r * .22) + .004]], 0x2c332f, 'rubber', 18); m.turned([[r * 1.0, y + .0], [r * 1.0, y + .05], [r * .97, y + .06], [r * .915, y + .055], [r * .905, y + .02]], 0x7d8587, 'steel', n)
    for t in np.arange(12 if r > .8 else 6) * np.pi / (6 if r > .8 else 3): m.turned([[.019, y + .055], [.019, y + .074], [0, y + .074]], 0x4c5456, 'steel', 6, at=(np.cos(t) * r * .945, 0, np.sin(t) * r * .945))
    m.pop(); b.mesh(m); q = affinity.translate(affinity.rotate(text(str(no), r * .22), 90 if x > 0 else -90, origin=(0, 0)), x, z); [b.sheet(H, b.plan(o), (.55, .56, .54, .6, 0, 0, 0), y + .1085) for o in getattr(q, 'geoms', [q])]
def lower(b, H, x, z, w, l, deep): # the lower lid of the hatch the torpedoes come in by: pressure tight, with dogs, a wheel and two grips
    at = lambda q: b.at(*b.over(np.array([q]), np.array([z])).T)[0]; b.part('skin'); m = Mesh(.4); m.push(tuple(at(x))); y = -deep + .005; W, L = w - .22, l - .22
    m.box(W, .05, L, 0xb9beb8, 'paint', r=.02, at=(0, y + .035, 0)); m.box(W - .16, .03, L - .16, 0xb9beb8, 'paint', r=.012, at=(0, y + .07, 0)); [m.box(W - .16, .035, .05, 0xb9beb8, 'paint', r=.006, at=(0, y + .095, q)) for q in (-L * .33, -L * .14, L * .14, L * .33)]
    for s in (-1, 1): [(m.box(.10, .035, .07, 0x7c8588, 'steel', r=.006, at=(s * (W / 2 + .01), y + .075, q)), m.turned([[.02, 0], [.02, .03], [0, .03]], 0x4c5456, 'steel', 6, at=(s * (W / 2 + .035), y + .09, q))) for q in np.linspace(-L / 2 + .2, L / 2 - .2, 5)]; m.pipe([[-.14, y + .085, s * L * .42], [-.14, y + .16, s * L * .42], [.14, y + .16, s * L * .42], [.14, y + .085, s * L * .42]], .012, 0x9aa2a4, 'steel', 8, bend=.03)
    a = np.linspace(0, 2 * np.pi, 25); m.turned([[.09, y + .08], [.09, y + .11], [.05, y + .12], [.03, y + .12], [.03, y + .17], [0, y + .17]], 0x7c8588, 'steel', 18); m.pipe([[np.cos(t) * .16, y + .165, np.sin(t) * .16] for t in a], .012, 0xa03018, 'paint', 8); [m.pipe([[0, y + .165, 0], [np.cos(t) * .16, y + .165, np.sin(t) * .16]], .008, 0xa03018, 'paint', 6) for t in (0, 2.094, 4.189)]
    m.pop(); b.mesh(m)
def trunk(b, p, r, top): # what one sees down an open hatch: rungs, a lamp, and the lower hatch with its wheel, shut
    m = Mesh(.4); m.push(tuple(p)); floor = -top - 1.2
    for k in range(4): y = -top - .14 - k * .29; m.pipe([[-.17, y, -r + .01], [-.17, y, -r + .11], [.17, y, -r + .11], [.17, y, -r + .01]], .012, 0x9aa2a4, 'steel', 8, bend=.03)
    m.turned([[0, floor - .01], [r * .84, floor - .01], [r * .84, floor + .05], [r * .76, floor + .075], [r * .35, floor + .10], [0, floor + .10]], 0xb9beb8, 'paint', 32); m.turned([[0, floor + .09], [.03, floor + .09], [.03, floor + .17], [0, floor + .17]], 0x7c8588, 'steel', 12)
    a = np.linspace(0, 2 * np.pi, 25); m.pipe([[np.cos(t) * .15, floor + .16, np.sin(t) * .15] for t in a], .012, 0xa03018, 'paint', 8); [m.pipe([[0, floor + .16, 0], [np.cos(t) * .15, floor + .16, np.sin(t) * .15]], .008, 0xa03018, 'paint', 6) for t in (0, 2.094, 4.189)]
    [m.box(.05, .035, .10, 0x7c8588, 'steel', r=.006, at=(np.cos(t) * r * .88, floor + .04, np.sin(t) * r * .88)) for t in np.arange(6) * np.pi / 3 + .3]; m.box(.16, .09, .06, 0xdfe3da, 'gloss', r=.012, at=(0, -top - .22, r - .03)); m.pop(); b.mesh(m)

def foil(n=22, t=1.0): # half of a slender section: chord 0 to 1, half its thickness
    x = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; y = 5 * (.2969 * np.sqrt(x) - .126 * x - .3516 * x ** 2 + .2843 * x ** 3 - .1036 * x ** 4) * t; return x, np.maximum(y, .006)
def wing(b, name, root, tip, thick, place, hinge=None, turnname=None, ink=PLANE, angle=0, kind='plane', base='skin'):
    """A fin between two chords [front, back, out]. place: (chord place, thickness, out) -> boat. hinge: share of the chord where the moving part begins"""
    x, y = foil(26); k = np.concatenate([np.linspace(0, .93, 9), [.955, .975, .99, 1.0]]); lose = np.concatenate([np.ones(9), [.93, .78, .52, .06]])
    def shell(a, c, blunt):
        xs = np.concatenate([[a], x[(x > a + .01) & (x < c - .01)], [c]]); ys = np.interp(xs, x, y)
        if blunt: d = np.clip((xs - a) / .06, 0, 1); ys = ys * np.sqrt(np.maximum(0, 1 - (1 - d) ** 2)) + .0005
        m = len(xs); loop = np.concatenate([np.stack([xs, ys], -1), np.stack([xs[::-1], -ys[::-1]], -1)]); P = []
        for t, l in zip(k, lose): f, e = root[0] + (tip[0] - root[0]) * t, root[1] + (tip[1] - root[1]) * t; o = root[2] + (tip[2] - root[2]) * t; P.append([place(f + (e - f) * p, thick * (1 - .45 * t) * q * l * (e - f) / (root[1] - root[0]), o) for p, q in loop])
        P = np.array(P); mid = P.mean(1)
        def side(i): # a strip of the loop; turned outwards
            q = P[:, i]; n0 = len(b.parts[b.now]); b.grid(q, ink); A, N, F, I = b.parts[b.now].pop() if len(b.parts[b.now]) > n0 else (None,) * 4
            if A is None: return
            if ((A.reshape(q.shape) - mid[:, None]) * N.reshape(q.shape)).sum() < 0: N = -N
            b.add(A, N, F, I)
        if a < .02: side(list(range(2 * m - 1, m - 1, -1))); side(list(range(0, m)))
        else: side(list(range(0, m))); side(list(range(m, 2 * m)))
        side([2 * m - 1, 0]) if a > .02 else None; side([m - 1, m])
        for j, sg in ((0, -1), (-1, 1)): n = unit(P[-1].mean(0) - P[0].mean(0)) * sg; q = np.concatenate([P[j], P[j].mean(0)[None]]); b.add(q, np.repeat(n[None], 2 * m + 1, 0), [[i, (i + 1) % (2 * m), 2 * m] for i in range(2 * m)], ink)
    now = b.now
    if hinge is None: shell(0, 1, False)
    else:
        b.part(base); shell(0, hinge - .012, False); at = lambda t: np.array(place(root[0] + (tip[0] - root[0]) * t + ((root[1] - root[0]) + ((tip[1] - tip[0]) - (root[1] - root[0])) * t) * (hinge + .035), 0, root[2] + (tip[2] - root[2]) * t)); b.part(turnname, kind=kind, pivot=at(0), axis=unit(at(1) - at(0)), angle=angle); shell(hinge - .034, 1, True) # its round nose reaches into the fixed part, so that no light comes through between them
    b.part(now)

def rooted(b, root, tip, thick, place, share, w=.30): # where the fixed part of a fin grows out of the hull: a hollow fairing round its foot, which runs out towards the part that turns
    x, y = foil(44); m = x < share; xs = np.append(x[m], share); ys = np.interp(xs, x, y); xs, ys = np.concatenate([xs[::-1], xs[1:]]), np.concatenate([ys[::-1], -ys[1:]]); rows = []
    o = float(b.body(root[0] + .9))
    chord = lambda o: [root[j] + (tip[j] - root[j]) * (o - root[2]) / (tip[2] - root[2]) for j in (0, 1)]; t = (o - root[2]) / (tip[2] - root[2]); f, e = chord(o); C = f + (e - f) * xs; T = thick * (1 - .45 * t) * ys * (e - f) / (root[1] - root[0]); turn = np.pi / 2 * np.minimum(1, np.sqrt(xs / .22)); n = np.stack([-np.cos(turn), np.sign(T) * np.sin(turn)], -1) # round its front without a corner
    k = w * np.clip((share - xs) / .30, .03, 1) ** 1.1
    for a in np.linspace(-.03, np.pi / 2, 12):
        oo = o + k * (1 - np.sin(a)); f, e = chord(oo); tt = (oo - root[2]) / (tip[2] - root[2]); c, q = f + (e - f) * xs + n[:, 0] * k * (1 - np.cos(a)), thick * (1 - .45 * tt) * ys * (e - f) / (root[1] - root[0]) + n[:, 1] * k * (1 - np.cos(a)); out = np.sqrt(np.maximum(.01, b.body(c) ** 2 - q ** 2)) + k * (1 - np.sin(a)) - .004; rows.append([place(u, v, r) for u, v, r in zip(c, q, out)])
    P = np.array(rows); b.grid(P, PLANE); A, N, F, I = b.parts[b.now].pop() ; up = np.array(place(C.mean(), 0, 9.)) - np.array(place(C.mean(), 0, 2.)); b.add(A, N if (N @ up).sum() > 0 else -N, F, I)

def text(t, h): # outlines of letters, from the lettering of the game's own typeface
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen
    import words; f = getattr(text, 'f', None) or TTFont(words.FONT); text.f = f; g, cm, u = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm; x, out = 0, []
    for ch in t:
        n = cm[ord(ch)]; pen = DecomposingRecordingPen(g); g[n].draw(pen); rings, c = [], []
        for op, a in pen.value:
            if op == 'moveTo': c = [a[0]]
            elif op == 'lineTo': c.append(a[0])
            elif op in ('qCurveTo', 'curveTo'):
                pts = [np.array(p, float) for p in a]; p0 = np.array(c[-1], float)
                if op == 'curveTo': c += [tuple((1 - s) ** 3 * p0 + 3 * (1 - s) ** 2 * s * pts[0] + 3 * (1 - s) * s * s * pts[1] + s ** 3 * pts[2]) for s in (.25, .5, .75, 1)]
                else:
                    for i in range(len(pts) - 1): e = pts[-1] if i == len(pts) - 2 else (pts[i] + pts[i + 1]) / 2; c += [tuple((1 - s) ** 2 * p0 + 2 * (1 - s) * s * pts[i] + s * s * e) for s in (.33, .67, 1)]; p0 = e
            elif op in ('closePath', 'endPath') and len(c) > 2: rings.append(Polygon(c).buffer(0))
        q = rings[0] if rings else Polygon()
        for r in rings[1:]: q = q.symmetric_difference(r)
        out.append(affinity.translate(q, x, 0)); x += g[n].width
    m = unary_union(out); k = h / (f['OS/2'].sCapHeight or u * .7); return affinity.translate(affinity.scale(m, k, k, origin=(0, 0)), -x * k / 2, -h / 2)

def build(d):
    b = Hull(d); H = b.hull; b.part('skin'); P = P0 = d['places']; whole = H.full(); holes, marks = [], []; tubes = {p['for']: p for p in d['parts'] if p.get('for')}
    mark = lambda q, ink: marks.append((q, ink)); cut = lambda q: (holes.append(q), q)[1]; # a mark is let into the skin when that is made: laid on top, a millimetre up, it would flicker from a hundred metres off
    top = lambda x, z: b.at(*b.over(np.array([x]), np.array([z])).T)[0]
    # ---- openings in the deck. Lids turn about a hinge on their outer edge
    for i, (x, y, z) in enumerate(P['n']): o = cut(b.plan(disc(1.22, (x, z), 20))); s = np.sign(x); on = [(b.plan(disc(.055, (x + np.cos(a * np.pi / 2 + .785) * .86, z + np.sin(a * np.pi / 2 + .785) * .86), 6)), BLACK) for a in range(4)] + [(b.plan(disc(1.06, (x, z), 24).difference(disc(1.035, (x, z), 24)).difference(rect(x - .002, z, x + .002, z + 2))), EDGE)]; opening(b, H, f'silo.{i}', o, DECK, top(x + s * 1.24, z), (0, 0, -s), 1.75, .5, .22, (1.05, None, b.plan(disc(1.05, (x, z), 16))), 'n', marks=on) # on every lid four sockets for the lifting gear and the edge of its pad
    for i, (x, y, z) in enumerate(P['c']): o = cut(b.plan(slab(1.18, 1.34, .16, (x, z)))); s = np.sign(x); opening(b, H, f'cruise.{i}', o, DECK, top(x + s * .60, z), (0, 0, -s), 1.85, .40, .12, (.58, None, b.plan(disc(.58, (x, z), 14))), 'c')
    for i, (x, y, z) in enumerate(P['a']): o = cut(b.plan(slab(.92, .84, .12, (x, z)))); s = np.sign(x); opening(b, H, f'anti.{i}', o, DECK, top(x + s * .47, z), (0, 0, -s), 1.85, .3, .08, (.34, None, b.plan(disc(.34, (x, z), 10))), 'a')
    for i, (x, y, z) in enumerate(P['s']): cut(bored(b, H, 's', i, f'sam.{i}', d['tubes']['s']['r'], .14, .16, .09, COAT, ([-np.sign(x), .6, 0], (0, 0, -np.sign(x))), 2.35))
    for i, (x, y, z) in enumerate(P['d']): cut(bored(b, H, 'd', i, f'decoy.{i}', d['tubes']['d']['r'], .07, .10, .05, COAT, ([0, 1, 0], (0, 0, np.sign(x))), 2.0))
    for i, (x, y, z) in enumerate(P['m']): cut(bored(b, H, 'm', i, f'mine.{i}', d['tubes']['m']['r'], .12, .17, .10, COAT, ([0, 0, -1], (0, np.sign(x), 0)), 1.7))
    cut(bored(b, H, 'p', 0, 'seascan', d['tubes']['p']['r'], .10, .14, .08, COAT, ([0, 1, 0], (0, 1, 0)), 0, 5.7)) # as long as it is because the drone leaves at a slant: a shutter that slides aft under the skin, like those of the torpedo tubes
    x, y, z = P['r'][0]; w, l = 3.1, 3.7; o = cut(b.plan(slab(w, l, .14, (0, z)))); halves = [o.intersection(rect(-1e3, 0, 1e3, 1e3)), o.intersection(rect(-1e3, -1e3, 1e3, 0))]; opening(b, H, 'launcher', o, DECK, [top(w / 2, z), top(-w / 2, z)], [(0, 0, -1), (0, 0, 1)], 2.7, 2.4, .11, None, 'r', leaf=halves)
    for i in range(len(P['t'])): cut(bored(b, H, 't', i, f'torpedo.{i}', d['tubes']['t']['r'], .10, .14, .07, COAT, ([0, 1, 0], (0, 1, 0)), 0, 2.6)) # shutters over the tubes slide back into the bow
    # ---- hatches for people, with the white marks a rescue boat looks for
    for t in d['trunks']:
        if t['id'] == 'sail': continue
        x, z = t['at']; r = t['r'] + (.06 if t['id'] != 'loading' else .0); shape = disc(r + .02, (x, z), 14) if t['id'] != 'loading' else slab(1.25, 2.3, .3, (x, z)); 
        if t['id'] != 'loading': cut(people(b, H, f'hatch.{t["id"]}', x, z, r, disc(r - .05, (x, z), 14), shape)); mark(b.plan(disc(r + .17, (x, z), 20).difference(disc(r + .02, (x, z), 14))), RING) # round the hole it is steel under paint, for hoses and hands
        else: cut(b.plan(shape)); opening(b, H, 'hatch.loading', b.plan(shape), DECK, top(x - .66, z), (0, 0, 1), 1.75, .30, .12, None, 'hatch'); lower(b, H, x, z, 1.25, 2.3, .30)
        if t['id'] != 'loading':
            ringed = disc(1.02, (x, z), 24).difference(disc(.95, (x, z), 24)); mark(b.plan(ringed.difference(rect(-.03, -99, .03, 99)).geoms[0]), WHITE); mark(b.plan(ringed.difference(rect(-.03, -99, .03, 99)).geoms[1]), WHITE)
            for a in range(4): q = affinity.rotate(rect(x + 1.10, z - .035, x + 1.45, z + .035), a * 90 + 45, origin=(x, z)); mark(b.plan(q), WHITE)
    # ---- slots along the casing where water runs in and out, the grilles of the ballast tanks
    for s in (-1, 1):
        for z in np.arange(-43.5, 40, 1.9):
            if any(abs(z - q[2]) < 1.0 for q in P['s'] + P['d']): continue
            zz = np.array([b.S(z)]); y, w = b.section(np.array([z])); a = np.arctan2(w, y)[0] + .5 * np.arccos(np.clip(b.R / np.hypot(w, y), 0, 1))[0]; q = cut(b.beside(s * np.sin(a) * 6, np.cos(a) * 6, z, slab(.85, .13, .06))); b.wall(H, q, 0, -.16, EDGE, inward=True); b.sheet(H, q, BLACK, -.16)
    def grille(q, bars, along): # a pit with bars across
        cut(q); b.wall(H, q, 0, -.22, EDGE, inward=True); b.sheet(H, q, BLACK, -.22); a, c, e, f = q.bounds
        for k in range(bars): t = (k + .5) / bars; r = (rect(a, c + (f - c) * t - .02, e, c + (f - c) * t + .02) if along else rect(a + (e - a) * t - .02, c, a + (e - a) * t + .02, f)).intersection(q.buffer(.002)); b.sheet(H, r, STEEL, -.012); b.wall(H, r, -.012, -.09, STEEL, step=.5)
    for z in (-58.6, -56.4, 56.0, 57.8):
        for s in (-1, 1): r = float(b.body(z)); grille(b.beside(s * np.sin(.17) * r, np.cos(.17) * r, z, slab(1.1, .50, .06)), 6, True)
        for s in (-1, 1): grille(b.beside(s * np.sin(2.86) * r, np.cos(2.86) * r, z, slab(1.35, .85, .06)), 8, True)
    for s in (-1, 1): # sea water for cooling: mouths low on the after sides
        for z in (42.5, 45.2): r = float(b.body(z)); grille(b.beside(s * np.sin(2.0) * r, np.cos(2.0) * r, z, slab(1.6, .9, .12)), 9, True)
    # ---- the sonar along the sides: long low blisters, each of six panels; the line where the dome of the bow begins
    for id in ('array.port', 'array.star'):
        q = next(p for p in d['parts'] if p['id'] == id)['box']; s = np.sign(q[0])
        for k in range(6): z = q[2] - q[5] / 2 + (k + .5) * q[5] / 6; o = b.beside(s * 6.39, q[1], z, slab(q[5] / 6 - .05, 1.55, .12)); b.sheet(H, smaller(o, .06), (.021, .0235, .0265, .42, 0, 0, 0), .085); inner = smaller(o, .06); ramp(b, H, o, inner, .085, (.021, .0235, .0265, .45, 0, 0, 0))
    for z, w in ((-54.2, .05), (-53.95, .02)): u = b.S(z); mark(rect(u - w / 2, H.vs[0], u + w / 2, H.vs[-1]), EDGE)
    for z in (-46, -30.5, -8.2, 24.2, 43.5, 52): u = b.S(z); mark(rect(u - .012, -14, u + .012, 14), EDGE)
    # ---- fairings: the tube of the towed sonar along the starboard side, the rail for safety lines, cleats folded away, anodes
    a = np.arctan2(6.1, 1.9); us = np.linspace(b.S(6), b.S(53.5), 70); q = np.linspace(-1, 1, 15); w_, h_ = np.sin(q * np.pi / 2) * 2.7, (1 - np.sin(q * np.pi / 2) ** 2) ** 1.6; e_ = np.clip(np.minimum(us - us[0], us[-1] - us) / 3.2, 0, 1); k = .20 * np.sin(e_ * np.pi / 2) ** .8 + .003; c = b.at(us, np.full(70, a * b.R)); n = H.normal(us, np.full(70, a * b.R)); t = unit(np.gradient(c, axis=0)); e = np.cross(t, n); b.grid(c[:, None] + e[:, None] * (w_[None, :, None] * k[:, None, None]) + n[:, None] * (h_[None, :, None] * k[:, None, None] - .003), COAT) # it swells out of the skin and sinks back into it, as a cover laid over a tube does
    for z in np.arange(8, 53, 3.0): i = np.argmin(abs(c[:, 2] - z)); L = np.linspace(-.05, .05, 2); b.grid(c[i] + t[i] * L[:, None, None] + (e[i] * (w_[2:-2, None] * k[i]) + n[i] * (h_[2:-2, None] * k[i] + .004))[None], EDGE)
    m = Mesh(.5)
    for z0, z1 in ((-52, -22.9), (-9.2, 47)): # the rail lies along the middle of the deck
        zs = np.arange(z0, z1, .8); keep = [z for z in zs if not any(abs(z - q) < e for q, e in ((-42.5, 1.6), (-47, 1.8), (29.2, 1.6), (36.05, 2.4)))]; runs = np.split(np.array(keep), np.where(np.diff(keep) > 1.2)[0] + 1)
        for r in runs:
            if len(r) < 3: continue
            p = np.array([top(0.0001, z) for z in r]); [m.sweep(q, p, 0x3d4245, 'steel', closed=False) for q in ([[.055, -.01], [.055, .03], [.02, .03], [.02, .012]], [[-.02, .012], [-.02, .03], [-.055, .03], [-.055, -.01]])]; m.sweep([[.02, .014], [-.02, .014]], p, 0x101214, 'rubber', closed=False)
    b.mesh(m)
    for z in (-50.5, -39.6, -24.3, 23.5, 41.5, 46.5):
        for s in (-1, 1): x = s * (1.25 if z in(-24.3, 23.5) else .95); q = cut(b.plan(slab(.24, .62, .12, (x, z)))); b.wall(H, q, 0, -.12, EDGE, inward=True); b.sheet(H, q, BLACK, -.12); mm = Mesh(.4); p = top(x, z); mm.pipe([p + [0, -.13, -.27], p + [0, -.03, -.2], p + [0, -.03, .2], p + [0, -.13, .27]], .038, 0x5a6063, 'steel', 8, bend=.06); b.mesh(mm)
    for z in (49, 51.2, 53.2):
        for a in (.9, 1.35, 1.8, 2.25):
            for s in (-1, 1): r = float(b.body(z)); q = b.beside(s * np.sin(a) * r, np.cos(a) * r, z, slab(.55, .16, .05)); b.sheet(H, smaller(q, .02), (.15, .155, .155, .7, .4, 0, 0), .06); ramp(b, H, q, smaller(q, .02), .06, (.12, .125, .125, .7, .4, 0, 0))
    # ---- domes of the sonar that listens for other sonars and of the underwater telephone: low drops of rubber on the middle line, one ahead of the forward hatch and one far aft
    for z0, long, wide, tall in ((-50.1, 2.3, .46, .34), (44.0, 1.9, .40, .30)):
        t = np.linspace(0, 1, 15); w = np.sin(np.pi * t ** .62) ** .72; P = []
        for k, e in zip(t, w): a = np.linspace(-np.pi / 2, np.pi / 2, 13); zz = z0 + (k - .5) * long; base = top(0.0001, zz); P.append([[np.sin(q) * wide * max(e, .01), base[1] - .03 + np.cos(q) * tall * max(e, .01), zz] for q in a])
        b.grid(np.array(P), (.014, .0155, .017, .40, 0, 0, 0))
    # ---- capstans that lie flush with the deck when they are not used
    for z in (42.9,):
        mark(b.plan(disc(.36, (0, z), 20).difference(disc(.335, (0, z), 20)).difference(rect(-.002, z, .002, z + 2))), EDGE)
        for a in range(6): mark(b.plan(disc(.028, (np.cos(a * np.pi / 3) * .27, z + np.sin(a * np.pi / 3) * .27), 5)), BLACK)
    # ---- draught marks at bow and stern, in feet of ten centimetres as on real hulls: numerals and lines
    for z0, l in ((-52.5, range(-5, 2)), (48.3, range(-4, 2))):
        for s in (-1, 1):
            for k in l:
                y = k * .9 - .3; r = float(b.body(z0)); 
                if abs(y) >= r * .97: continue
                x = np.sqrt(r * r - y * y); g = text(str(9 + k), .24); g = affinity.scale(g, -s, 1, origin=(0, 0)) if False else g
                for q in polys(g): q = affinity.scale(q, s, 1, origin=(0, 0)) ; mark(b.beside(s * x, y, z0, affinity.scale(affinity.rotate(q, 0), -1, -1, origin=(0, 0))), WHITE)
                mark(b.beside(s * x, y, z0 + .42, rect(-.12, -.012, .12, .012)), WHITE)
    # ---- fins at the stern, with the parts that turn; bow planes that fold into slots
    for f in d['fins']:
        g = f['shape']; r0, r1 = [g[0][0], g[-1][0], g[0][1]], [g[1][0], g[2][0], g[1][1]]
        for s in (-1, 1):
            if f['id'] == 'rudder': wing(b, 'rudder', [r0[0] - .2, r0[1], 1.2], r1, f['at'] * .62, lambda c, t, o, s=s: [t * s, o * s, c], .46, f'rudder.{"up" if s > 0 else "down"}', angle=.55, kind='rudder'); rooted(b, [r0[0] - .2, r0[1], 1.2], r1, f['at'] * .62, lambda c, t, o, s=s: [t * s, o * s, c], .44, .62)
            elif f['id'] == 'planes': wing(b, 'planes', [r0[0] - .2, r0[1], 1.2], r1, f['at'] * .62, lambda c, t, o, s=s: [o * s, -t * s, c], .46, f'stern.{"star" if s > 0 else "port"}', angle=.45, kind='stern'); rooted(b, [r0[0] - .2, r0[1], 1.2], r1, f['at'] * .62, lambda c, t, o, s=s: [o * s, -t * s, c], .44, .62)
            else:
                y = f['y']; x0 = np.sqrt(b.R ** 2 - y * y); b.part(f'bow.{"star" if s > 0 else "port"}', kind='bow', pivot=[s * x0, y, (g[0][0] + g[-1][0]) / 2 - .25], axis=[s, 0, 0], angle=.4, slide=[[-s * 2.6, 0, 0]]); at_ = lambda c, t, o, s=s: [o * s, y - t * s, c]; out = x0 + .20; wing(b, 'bow', [r0[0], r0[1], out], r1, .42, at_)
                fx, fy = foil(20); fx, fy = np.concatenate([fx, fx[::-1]]), np.concatenate([fy, -fy[::-1]]); span = r0[1] - r0[0]; plate = np.stack([(fx - .5) * (span + .08) + .5 * (r0[0] + r0[1]), fy * .42 + np.sign(fy) * .022], -1); P = np.array([[at_(c, t, o) for c, t in plate] for o in (out - .03, out + .004)]); b.grid(P, PLANE, wrap=(True, False)) # the plate at its root, and the stock it turns on
                for i, o in ((0, -1), (1, 1)): m_ = len(plate) // 2; b.add(P[i], np.tile([o * s, 0, 0], (len(plate), 1)), [q for j in range(m_ - 1) for q in ([j, j + 1, 2 * m_ - 2 - j], [j, 2 * m_ - 2 - j, 2 * m_ - 1 - j])], PLANE)
                zc = (g[0][0] + g[-1][0]) / 2 - .25; b.lathe([[.19, -s * .9], [.19, s * .04]], STEEL, (s * out, y, zc), 'x', 32)
                b.part('skin'); q = cut(b.beside(s * x0, y, (g[0][0] + g[-1][0]) / 2, slab(3.2, .62, .28))); b.wall(H, q, 0, -.5, EDGE, inward=True); b.sheet(H, q, BLACK, -.5)
                b.part('plug', kind='plug', pivot=[0, 0, 0], axis=[0, 1, 0], angle=0); hole = b.beside(s * x0, y, zc, disc(.27)); ring = b.beside(s * x0, y, zc, disc(.30).difference(disc(.215))); fill = smaller(q, .012).difference(b.beside(s * x0, y, (g[0][0] + g[-1][0]) / 2, slab(3.4, .012, .003))).difference(hole) # shutters close the slot round the stock, with a collar
                for l in polys(fill): b.sheet(H, l, COAT, -.006); b.wall(H, l, -.006, -.05, BLACK)
                b.sheet(H, ring, STEEL, .022); b.wall(H, ring, .022, -.10, STEEL)
    b.part('skin') # (the plug ends here: what follows belongs to the hull that lies still)
    p = d_part(d, 'array.tube')['tube'][1]; b.lathe([[.0, -1.5], [.12, -1.3], [.20, -.8], [.24, 0], [.24, .9], [.21, 1.5], [.135, 1.55], [.13, 1.0], [0, 1.0]][::-1], PLANE, (7.98, 0, 58.7), 'z', 24)
    for s in (-1, 1): b.lathe([[.105 * np.sin(np.pi * q ** .8) ** .6, -2.15 + 3.7 * q] for q in np.linspace(0, 1, 22)][::-1], PLANE, (-7.95, 0, 58.4) if s < 0 else (0, 8.56, 58.4), 'z', 18)
    # ---- what somebody sees who stands on the deck: sockets for the stanchions of a safety line along its edges, small plates with screws over valves and couplings, vents, and the number of every missile beside its door
    taken = unary_union(holes + [q for q, _ in marks]).buffer(.03); free = lambda q: not q.intersects(taken)
    for z in np.arange(-46.2, 45, 2.1):
        for s in (-1, 1):
            x = s * (float(b.section(np.array([z]))[1][0]) - .30); q = b.plan(disc(.05, (x, z), 3))
            if free(q) and not -22.5 < z < -9.3: mark(q, STEEL); mark(b.plan(disc(.028, (x, z), 2)), BLACK)
    for i, z in enumerate(np.arange(-48.6, 46, 2.35)):
        for s in (-1, 1):
            x = s * (.62, 1.45, .50)[i % 3]; r = (.17, .24, .13)[i % 3]; q = b.plan(disc(r + .05, (x, z), 12))
            if not free(q) or (i * 7 + (s > 0) * 3) % 5 > 2 or -22.5 < z < -9.3: continue
            taken = taken.union(q)
            if i % 6 == 4: grille(b.plan(slab(.40, .30, .05, (x, z))), 5, False); continue
            mark(b.plan(disc(r, (x, z), 7).difference(disc(r - .014, (x, z), 7)).difference(rect(x - .001, z, x + .001, z + 2))), EDGE)
            for a in range(6): mark(b.plan(disc(.016, (x + np.cos(a * np.pi / 3) * (r - .045), z + np.sin(a * np.pi / 3) * (r - .045)), 2)), STEEL)
    for k, off, h in (('c', .67 + .15, .17), ('n', 1.22 + .14, .18), ('a', .42 + .05, 0)):
        for i, (x, y, z) in enumerate(d['places'][k]):
            if not h: continue
            g = text(str(i + 1), h); g = affinity.translate(affinity.scale(g, 1, -1, origin=(0, 0)), x - (g.bounds[0] + g.bounds[2]) / 2, z + off + h / 2 + g.bounds[1]); [mark(b.plan(q), WHITE) for q in polys(g) if free(b.plan(q))]
    # ---- steps let into the side, for somebody who climbs out of the water or down to a boat: from under the waterline up to the deck
    for z in STEPS:
        for s in (-1, 1):
            a = np.linspace(.3, 1.3, 400); Y = b.at(np.full(400, b.S(z)), a * b.R)[:, 1]
            for y in np.arange(3.1, 6.3, .36): t = float(np.interp(-y, -Y, a)); q = b.beside(s * np.sin(t) * 6, np.cos(t) * 6, z, slab(.38, .15, .05)); assert q.disjoint(unary_union(holes)), ('a step lies in an opening', z, y); cut(q); b.wall(H, q, 0, -.14, EDGE, inward=True); b.sheet(H, q, BLACK, -.14)
    # ---- the skin itself, last, when all holes are known
    zs = np.concatenate([np.linspace(-51.5, -50.6, 6), np.arange(-50.5, 45.6, .5), np.linspace(45.7, 46.5, 6)]); wide = (b.section(zs)[1] - .22) * np.sqrt(np.clip(np.minimum(zs + 51.6, 46.6 - zs) / 1.1, .02, 1)); d1, d2 = b.over(wide, zs), b.over(-wide, zs); deck = Polygon(np.concatenate([d1, d2[::-1]])); rest = b.inlay(H, whole.difference(unary_union(holes)), marks, deck); b.sheet(H, rest.difference(deck), COAT); b.sheet(H, rest.intersection(deck), DECK[:6] + (90,))
    propulsor(b, d); sail(b, d); return b
def d_part(d, id): return next(p for p in d['parts'] if p['id'] == id)
def ramp(b, s, outer, inner, h, ink): # sloping edge between two outlines of the same kind
    A, B = np.asarray(outer.exterior.segmentize(.12).coords)[:-1], inner.exterior; ds = np.array([B.project(Point(p)) for p in A]); C = np.array([B.interpolate(q).coords[0] for q in ds]); P = np.stack([s.at(*A.T), s.at(*C.T) + s.normal(*C.T) * h]); P = np.concatenate([P, P[:, :1]], 1); n = s.normal(*A.T).mean(0); mid = P[0, :-1].mean(0); d = P[1] - P[0]; t = np.roll(P[0], -1, 0) - np.roll(P[0], 1, 0); N = unit(np.cross(t, d)); N *= np.sign((N * (np.concatenate([s.normal(*A.T), s.normal(*A.T)[:1]]))).sum(-1, keepdims=True)); m = P.shape[1]; i = np.arange(2 * m).reshape(2, m); b.add(P, np.stack([N, N]), np.concatenate([np.stack([i[0, :-1], i[0, 1:], i[1, 1:]], -1), np.stack([i[0, :-1], i[1, 1:], i[1, :-1]], -1)]), ink)
def propulsor(b, d):
    D = d['drive']; R, (z0, z1) = D['radius'], D['duct']; b.part('skin'); r0 = float(b.body(b.end)); b.lathe([[r0, b.end], [r0 - .02, b.end + .02], [.5, b.end + .02]], EDGE, n=64)
    x = np.linspace(0, 1, 15); t = np.maximum(np.interp(x, *foil(26)) * .34, .034 * np.minimum(1, x * 30)); bore = lambda z: np.interp(z, z0 + (z1 - z0) * x, mean - t * .75); mean = R + .24 - .22 * x ** 1.5; prof = np.concatenate([np.stack([mean + t, z0 + (z1 - z0) * x], -1), np.stack([mean - t * .75, z0 + (z1 - z0) * x], -1)[::-1]]); prof = np.concatenate([prof, prof[:1]]); b.lathe(prof, PLANE, n=96, sharp=60)
    def blade(n, zc, chord, inner, outer, pitch, sweep, thick, ink, lean=0.0, fit=False): # chord, pitch: at the root and the tip
        x, y = foil(12)
        for i in range(n):
            a0 = i * 2 * np.pi / n; P = []
            for s in (0, .03, .08, .18, .32, .47, .62, .77, .90, .97, 1, 1.001):
                thin = 0 if s > 1 else (1 - .5 * s) * (1 + .9 * max(0, 1 - s / .10) ** 2) * (.80 if s == 1 else 1); s = min(s, 1); r = inner + (outer - inner) * s; c = chord[0] + (chord[1] - chord[0]) * s; p = pitch[0] + (pitch[1] - pitch[0]) * s; loop = np.concatenate([np.stack([x, y], -1), np.stack([x[::-1], -y[::-1]], -1)[1:-1]]); u = (loop[:, 0] - .45) * c; w = loop[:, 1] * thick * thin; al = u * np.cos(p) - w * np.sin(p); ti = u * np.sin(p) + w * np.cos(p); a = a0 + ti / r + sweep * s ** 1.5; z = zc + al + lean * s; r = r if not fit else inner + (bore(z) - .018 - inner) * s; P.append(np.stack([np.sin(a) * r, np.cos(a) * r, z], -1))
            b.grid(np.array(P), ink, wrap=(True, False))
    blade(9, z0 + .75, (.85, .95), 1.3, R + .12, (.25, .12), 0, .13, PLANE)
    b.part('rotor', kind='rotor', pivot=[0, 0, D['z']], axis=[0, 0, 1], angle=0); e = 64.35; b.lathe([[.5, b.end + .05], [r0 - .02, b.end + .05], [r0 - .01, b.end + .08], [float(b.body(e)), e], [.5, e]], STEEL, n=64); blade(11, D['z'] - .02, (.72, 1.02), 1.25, R - .035, (.62, 1.05), .30, .19, BRONZE, fit=True)
    b.part('skin'); r1 = float(b.body(e)); b.lathe([[.4, e + .03], [r1 - .01, e + .03], [r1 - .02, e + .06], *[[r1 * .985 * np.sqrt(max(0, 1 - q ** 2.1)), e + .06 + 1.56 * q] for q in np.sin(np.linspace(0, np.pi / 2, 18))[1:]]], (.026, .029, .032, .5, 0, 0, 0), n=96)

def sail(b, d):
    s = d['sail']; z0, z1, top, W = s['from'], s['to'], s['top'], s['wide']; base, edge = 6.86, .42; n = 60; q = np.linspace(0, 1, n); xi = np.where(q < .5, 2 * q * q, 1 - 2 * (1 - q) ** 2) * .5 + q * .5; xi = xi ** 1.25
    front = .30; f = np.where(xi < front, np.maximum(0, 1 - np.abs(1 - xi / front) ** 2.3) ** .5, 1 - .93 * np.clip((xi - front) / (1 - front), 0, 1) ** 3.4); loop_x = np.concatenate([f, -f[::-1]]); loop_z = np.concatenate([xi, xi[::-1]]); keep = np.concatenate([[True], np.hypot(np.diff(loop_x), np.diff(loop_z)) > 1e-6]); loop_x, loop_z = np.append(loop_x[keep], loop_x[0]), np.append(loop_z[keep], loop_z[0])
    V = np.concatenate([[0], np.cumsum(np.hypot(np.diff(loop_x) * W, np.diff(loop_z) * (z1 - z0)))]); yt = top - edge
    def place(u, v, grow=0.0): # u: height, going on over the rounded edge; v: along the outline, from the front round
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); a = np.clip((u - yt) / edge, 0, 1.5708); y = np.where(u > yt, yt + np.sin(a) * edge, u); k = np.clip((y - 6.9) / (top - 6.9), 0, 1); x, z = np.interp(v % V[-1], V, loop_x), np.interp(v % V[-1], V, loop_z)
        lz0 = z0 + .55 * k ** 1.5; w = W * (1 - .10 * k); mid = .42; px, pz = x * w, lz0 + z * (z1 - .75 * k ** 1.3 - lz0); dx, dz = x * w, (z - mid) * (z1 - lz0); l = np.hypot(dx / w, dz / (z1 - lz0) * 2) + 1e-6; nx, nz = dx / w / l, dz / (z1 - lz0) * 2 / l; m = np.hypot(nx, nz) + 1e-9; nx, nz = nx / m, nz / m
        # The foot: the deck rises into the sail in one hollow sweep, long ahead and behind, short at the sides where people walk. It leaves the deck level, wherever that lies there, and comes upright without a bend (src/dev/aboard/deckshape.js does the same sum)
        ahead, aft = np.clip(-nz, 0, 1) ** 2, np.clip(nz, 0, 1) ** 2; out, tall = .75 + 1.65 * ahead + .60 * aft, 1.3 + 1.5 * ahead + .5 * aft; t = np.clip((u - 6.9) / tall, 0, 1); fil = out * (1 - (1 - (1 - t) ** 2.4) ** (1 / 2.4)) + np.clip(6.9 - u, 0, 1) * 2 - (1 - np.cos(a)) * edge
        px, pz = px + nx * fil, pz + nz * fil; deck = b.at(*b.over(px.ravel(), pz.ravel()).T)[:, 1].reshape(px.shape) if (t < 1).any() else 6.9; return np.stack([px, y + (1 - t) ** 2 * (deck - 6.9), pz], -1)
    us = np.concatenate([[base, 6.9, 6.902, 6.908, 6.918, 6.932, 6.95, 6.975, 7.005, 7.04, 7.085, 7.14, 7.21, 7.29, 7.38, 7.48, 7.6, 7.75, 7.95, 8.2, 8.5, 8.85, 9.25, 9.7], np.arange(10.2, yt, .5), yt + edge * np.linspace(0, 1.5708, 6)]); vs = np.unique(np.concatenate([V, np.linspace(0, V[-1], 90)])); S = Surface(place, us, vs, 1, 3e-3)
    if S.normal(np.array([10.]), np.array([V[-1] * .25]))[0, 0] < 0: S.side = -1
    b.part('skin'); holes = []; quarter = lambda x, z: np.interp(z, loop_z[:len(loop_z) // 2] * (z1 - z0 - .3) + z0 + .3, V[:len(loop_z) // 2]); side = lambda sg, z, y, q: affinity.translate(affinity.scale(affinity.rotate(q, 90, origin=(0, 0)), 1, sg, origin=(0, 0)), y, quarter(1, z) if sg > 0 else V[-1] - quarter(1, z))
    # The door at the foot of the sail, to starboard, and steps let into the side below the bridge
    o = side(1, -13.3, 8.82, slab(.72, 1.7, .16)); holes.append(o); h = place(8.82, quarter(1, -13.3) - .38)[0:3]; opening(b, S, 'saildoor', o, SAILCOAT, h, (0, 1, 0), -1.9, .9, .07, None, 'saildoor')
    b.part('well.saildoor', kind='well', pivot=[0, 0, 0], axis=[0, 1, 0], angle=0); m = Mesh(.4); v = quarter(1, -13.3); n = S.normal(np.array([8.82]), np.array([v]))[0]; e = lambda y, z, h: (place(y, v)[:3] - n * h + np.array([0, 0, z])).tolist() # the next frame of the sail, pipes, a grip and the lamp
    for z in (-.20, .17): m.pipe([e(7.80, z, .80), e(9.84, z, .80)], .035, 0x59625f, 'paint', 4)
    for z, r, c in ((-.07, .030, 0x6f7a76), (.00, .022, 0x8d8a5a), (.06, .016, 0x2c332f)): m.pipe([e(7.80, z, .78), e(9.84, z, .78)], r, c, 'paint', 10)
    for y in (8.35, 8.95, 9.45): m.pipe([e(y, -.36, .735), e(y, .36, .735)], .014, 0x9aa2a4, 'steel', 6)
    m.pipe([e(8.55, .25, .30), e(8.55, .19, .30), e(9.15, .19, .30), e(9.15, .25, .30)], .014, 0xc9a227, 'paint', 8, bend=.03); m.pipe([e(9.50, -.05, .42), e(9.50, .05, .42)], .045, 0xdfe3da, 'gloss', 12); b.mesh(m); b.part('skin')
    for sg in (-1, 1):
        for k in range(12): y = 7.9 + k * .42; q = side(sg, -18.75, y, slab(.36, .15, .05)); holes.append(q); b.wall(S, q, 0, -.13, EDGE, inward=True); b.sheet(S, q, BLACK, -.13)
        for z in (-20.2, -11.6): q = side(sg, z, 7.75, slab(.9, .16, .06)); holes.append(q); b.wall(S, q, 0, -.16, EDGE, inward=True); b.sheet(S, q, BLACK, -.16)
        c = GREEN if sg > 0 else RED; q = side(sg, -20.9, 12.5, disc(.12)); holes.append(q); b.wall(S, q, 0, -.05, METAL, inward=True); [b.sheet(S, side(sg, -20.9, 12.5, disc(k)), c, l) for k, l in ((.105, -.012), (.085, .006), (.060, .018), (.032, .024))]; rim = side(sg, -20.9, 12.5, disc(.165).difference(disc(.118))); b.sheet(S, rim, METAL, .016); b.wall(S, rim, .016, 0, METAL) # side light: a lens that bulges in a screwed ring
    for y in (7.3, 7.64): q = side(1, -13.3, y, slab(.38, .15, .05)); holes.append(q); b.wall(S, q, 0, -.13, EDGE, inward=True); b.sheet(S, q, BLACK, -.13) # two steps up to the door, and a bar to hold
    m = Mesh(.4); v = quarter(1, -12.74); e = lambda y, h: (place(y, v) + S.normal(np.array([y]), np.array([v]))[0] * h).tolist(); m.pipe([e(8.25, -.01), e(8.25, .075), e(9.45, .075), e(9.45, -.01)], .016, 0x2b3033, 'steel', 8, bend=.04); b.mesh(m)
    b.sheet(S, S.full().difference(unary_union(holes)), SAILCOAT)
    # ---- the top: flat, a little arched, with the bridge, the doors of the masts, the buoy and room for a small drone
    ring = place(np.full(len(V), yt + edge * 1.5708), V); T = Surface(lambda u, v: np.stack([u, np.full(np.shape(u), top) - .0 * u, v], -1), np.arange(-2, 2.01, .5), np.arange(z0, z1 + .01, .5), -1); T.side = 1 if T.normal(np.array([0.]), np.array([-15.]))[0, 1] > 0 else -1; T.side *= 1
    if T.normal(np.array([0.]), np.array([-15.]))[0, 1] < 0: T.side = -T.side
    roof, holes = Polygon(ring[:-1, [0, 2]]).buffer(0), []; P = lambda x, z: np.array([x, top, z])
    zb = -18.75; o = slab(1.15, 1.45, .3, (0, zb)); holes.append(o); hv = [o.intersection(rect(0, -99, 9, 9)), o.intersection(rect(-9, -99, 0, 9))]; opening(b, T, 'bridge', o, DECK, [P(.59, zb), P(-.59, zb)], [(0, 0, -1), (0, 0, 1)], 1.75, 1.32, .06, None, 'bridge', leaf=hv, floor=True, lining=(.085, .094, .100, .62, .05, 0, 0))
    for m in d['masts']:
        x, z = m['at']; r = m['r'] + .1; o = slab(2 * r + .1, 2 * r + .22, .12, (x, z)); holes.append(o); hv = [o.intersection(rect(0, -99, 9, 9)), o.intersection(rect(-9, -99, 0, 9))]; opening(b, T, f'mastdoor.{m["id"]}', o, DECK, [P(r + .05, z), P(-r - .05, z)], [(0, 0, -1), (0, 0, 1)], 1.9, .9, .05, None, 'mastdoor', leaf=hv)
    x, y, z = d['places']['b'][0]; o = disc(.42, (x, z), 14); holes.append(o); opening(b, T, 'buoy.0', o, DECK, P(0, z + .44), (-1, 0, 0), 1.8, .4, .08, (.35, None, disc(.35, (x, z))), 'b')
    for i, x in enumerate((-.32, .32)): o = disc(.25, (x, -20.2), 10); holes.append(o); opening(b, T, f'uav.{i}', o, DECK, P(x, -19.95), (-1, 0, 0), 1.8, .3, .05, (.18, None, disc(.18, (x, -20.2), 10)), 'uav')
    assert roof.buffer(-.03).contains(unary_union(holes)), 'a door of the sail reaches over its rounded edge'; b.sheet(T, roof.difference(unary_union(holes)), DECK)
    cockpit(b, top, zb); masts(b, d, top)

def dial(m, r, hands, n=12): # a round instrument that looks along +z: rim, black face, white strokes, orange hand, glass
    m.push((0, 0, 0), ('x', np.pi / 2)); m.turned([[r, 0], [r, .018], [r - .006, .024], [r - .012, .018], [r - .012, .012]], 0x1b1f22, 'paint', 28); m.turned([[r - .012, .010], [0, .010]], 0x07090a, 'paint', 24)
    for a in np.arange(n) * 2 * np.pi / n: m.push((np.sin(a) * (r - .022), .0108, -np.cos(a) * (r - .022)), ('y', -a)); m.box(.0025, .001, .012, 0xd9ded8, 'paint', r=.0003); m.pop()
    for a, col in hands: m.push((0, .0135, 0), ('y', -a)); m.box(.004, .001, r - .022, col, 'paint', r=.0004, at=(0, 0, -(r - .022) / 2)); m.pop()
    m.turned([[0, .012], [.008, .012], [.008, .016], [0, .017]], 0x9aa2a4, 'steel', 12); m.pop()
def cockpit(b, top, zb):
    """The bridge, where two people stand: painted plates on frames, a desk with what the watch needs, a phone, a loudspeaker, rings to hook on to, a grating with the flap to the ladder. Free for people: |x| under .46"""
    b.part('skin'); m = Mesh(.4); m.push((0, top, zb)); WALLS, TRIM, IRON, YEL, CAB = 0x5f696d, 0x23282b, 0x8f979a, 0xb9982a, 0x141718
    for s in (-1, 1):
        for z in (-.36, 0., .36): m.box(.030, 1.02, .008, WALLS, 'paint', r=.002, at=(s * .560, -.76, z)); m.box(.006, 1.02, .040, WALLS, 'paint', r=.002, at=(s * .544, -.76, z)) # frames: web and flange
        m.box(.022, .008, .95, WALLS, 'paint', r=.002, at=(s * .563, -.70, 0)); m.box(.014, .09, .92, 0x1a1e20, 'rubber', r=.006, at=(s * .566, -.215, 0)) # a stringer, a rubber pad to lean on
        m.pipe([[s * .572, -.30, -.44], [s * .525, -.30, -.44], [s * .525, -.30, .44], [s * .572, -.30, .44]], .014, IRON, 'steel', 10, bend=.03); m.pipe([[s * .525, -.30, 0], [s * .572, -.30, 0]], .010, IRON, 'steel', 8)
        for z in (-.18, .18): m.box(.008, .07, .07, YEL, 'paint', r=.004, at=(s * .570, -.44, z)); a = np.linspace(0, np.pi, 9); m.pipe([[s * (.566 - .032 * np.sin(t)), -.44 + .024 * np.cos(t), z] for t in a], .006, IRON, 'steel', 7, step=1); [m.rod(.006, .006, IRON, 'steel', 6, at=(s * .566, -.44 + q, z + w)) for q in (-.026, .026) for w in (-.026, .026)] # rings for the harness
        m.turned([[0, 0], [.034, 0], [.034, .004], [.030, .008], [0, .008]], CAB, 'rubber', 14, at=(s * .40, -1.292, .62)) # drains
    # forward: the desk, sloped towards the watch
    m.box(.66, .34, .11, 0x343b3f, 'paint', r=.014, at=(0, -.46, -.645)); m.push((0, -.255, -.60), ('x', -.62)); m.box(.70, .17, .07, 0x343b3f, 'paint', r=.014); m.box(.66, .135, .004, 0x202528, 'paint', r=.002, at=(0, 0, .037))
    for x, q, h in ((-.235, .058, [(.7, 0xd8642a), (.7 + np.pi, 0xd9ded8)]), (-.085, .046, [(-.35, 0xd8642a)]), (.035, .046, [(1.9, 0xd8642a)])): m.push((x, .002, .038)); dial(m, q, h, 16 if q > .05 else 12); m.pop()
    for i, x in enumerate((.115, .155, .195)): m.push((x, .030, .039), ('x', np.pi / 2)); m.turned([[.014, 0], [.014, .008], [.010, .011], [.009, .018], [0, .018]], [0xa02a1c, 0x2f5c45, YEL][i], 'plastic', 14); m.pop(); m.box(.030, .012, .002, 0xd9ded8, 'plastic', r=.0005, at=(x, .006, .040)) # alarm, signal horn, lights, each with its plate
    m.push((.155, -.032, .039), ('x', np.pi / 2)); m.turned([[.024, 0], [.024, .006], [.016, .010], [.016, .026], [0, .027]], CAB, 'plastic', 16); m.pop()
    for x in (-.32, .32): [m.push((x, y, .039), ('x', np.pi / 2)) and (m.rod(.006, .004, IRON, 'steel', 6), m.pop()) for y in (-.055, .055)]
    m.pop(); m.box(.045, .11, .035, CAB, 'plastic', r=.010, at=(.285, -.315, -.560)); m.pipe([[.285, -.37, -.560], [.285, -.52, -.545], [.240, -.56, -.555], [.215, -.46, -.585]], .005, CAB, 'rubber', 7, bend=.03) # the microphone on its hook
    for x in (-.25, -.19, -.13): m.pipe([[x, -.62, -.665], [x, -1.30, -.665]], .011, CAB, 'rubber', 8)
    for y in (-.78, -1.08): m.box(.19, .020, .018, IRON, 'steel', r=.003, at=(-.19, y, -.655))
    m.box(.30, .30, .012, WALLS, 'paint', r=.004, at=(.13, -.92, -.700)); [m.push((.13 + x, -.92 + y, -.694), ('x', np.pi / 2)) and (m.rod(.009, .007, IRON, 'steel', 6), m.pop()) for x in (-.13, 0, .13) for y in (-.13, 0, .13) if x or y] # a bolted cover
    # aft: loudspeaker, phone in its box, sockets, and the cables that feed them
    m.push((-.20, -.50, .665), ('x', -np.pi / 2)); m.turned([[0, 0], [.095, 0], [.095, .040], [.080, .052], [.070, .046], [0, .040]], 0x3d4549, 'paint', 26); [m.box(.13, .006, .010, CAB, 'paint', r=.002, at=(0, .047, q)) for q in (-.04, -.02, 0, .02, .04)]; m.pop()
    m.box(.17, .26, .09, 0x3d4549, 'paint', r=.012, at=(.16, -.50, .665)); m.box(.15, .24, .008, 0x485156, 'paint', r=.004, at=(.16, -.50, .618)); m.box(.012, .05, .016, IRON, 'steel', r=.003, at=(.085, -.50, .612)); m.box(.07, .022, .002, 0xd9ded8, 'plastic', r=.0005, at=(.16, -.43, .6130))
    for x, y1 in ((-.20, -.60), (.16, -.64), (.02, -.72)): m.pipe([[x, y1, .69], [x, -1.30, .69]], .010, CAB, 'rubber', 8)
    m.box(.12, .15, .05, WALLS, 'paint', r=.008, at=(.02, -.70, .690)); [m.push((.02 + x, -.70 + y, .664), ('x', -np.pi / 2)) and (m.rod(.006, .005, IRON, 'steel', 6), m.pop()) for x in (-.045, .045) for y in (-.06, .06)]
    for y in (-.86, -1.12): m.box(.46, .018, .016, IRON, 'steel', r=.003, at=(-.02, y, .684))
    # the grating, and in it the flap over the ladder (the flap itself belongs to the sail: fin.py)
    y = -1.283; fl = (-.345, .345, -.495, .195)
    for x in np.arange(-.52, .521, .052):
        long = .655 if abs(x) < .32 else .655 - (.30 - np.sqrt(max(0, .09 - (abs(x) - .275) ** 2))) if abs(x) > .275 else .655; spans = [(-long, long)] if abs(x) > .345 else [(-long, fl[2]), (fl[3], long)]
        for u, v in spans: m.box(.005, .026, v - u, 0x555e62, 'steel', r=.001, at=(x, y, (u + v) / 2))
    for z in np.arange(-.60, .61, .10):
        w = .55 if abs(z) < .45 else .46
        for u, v in ([(-w, w)] if not fl[2] < z < fl[3] else [(-w, fl[0]), (fl[1], w)]): m.box(v - u, .008, .006, 0x555e62, 'steel', r=.001, at=((u + v) / 2, y + .006, z))
    for s in (-1, 1): m.box(.012, .034, fl[3] - fl[2], IRON, 'steel', r=.002, at=(s * .345, y, (fl[2] + fl[3]) / 2)); m.box(.69, .034, .012, IRON, 'steel', r=.002, at=(0, y, fl[2] if s < 0 else fl[3]))
    m.pop(); b.mesh(m)

GREY, PALE, DARK, LENS = 0x3c4448, 0x9da39f, 0x23282b, 0x04070a
def masts(b, d, top):
    """Each mast as it is made: a tube that slides in a bearing, a head that does its work, and where the sea pulls hardest a fairing round the foot. Everything fits through its own doors"""
    shaft, bright = (.050, .058, .062, .34, .5, 0, 0), (.20, .21, .21, .24, .9, 0, 0)
    for q in d['masts']:
        x, z = q['at']; r = q['r']; id = q['id']; h = {'scope.0': 7.7, 'scope.1': 7.45, 'radar': 7.35, 'radio': 7.75, 'snorkel': 6.2}[id]; y = top - .45 # drawn lowered: its head just under the door
        b.part('skin') # the bearing it slides in, seen while the doors are open
        wide = {'scope.0': r * 1.32, 'snorkel': r * .96}.get(id, r * 1.06); o = wide + .004; b.lathe([[o + .015, top - .34], [o + .015, top - .07], [o + .035, top - .05], [o + .085, top - .05], [o + .09, top - .08], [o + .09, top - .34]], STEEL, (x, 0, z), 'y', 24); mm = Mesh(.4); [mm.turned([[0, 0], [.011, 0], [.011, .010], [0, .012]], 0x8a9194, 'steel', 6, at=(x + np.cos(a) * (o + .062), top - .052, z + np.sin(a) * (o + .062))) for a in np.arange(10) * np.pi / 5]; b.mesh(mm)
        b.part(f'mast.{id}', kind='mast', pivot=[x, top, z], axis=[0, 1, 0], angle=0, slide=[[0, h + .55, 0]]); m = Mesh(.4); m.push((x, y, z)); foot = -h - .6
        def tube(rr, a, c, ink=shaft): b.lathe([[0, y + c], [rr - .012, y + c], [rr, y + c - .012], [rr, y + a], [0, y + a]][::-1], ink, (x, 0, z), 'y', 28)
        tube(wide, foot, -h * .58); m.turned([[wide * .8, -h * .58], [wide, -h * .58], [wide + .016, -h * .58 + .012], [wide + .016, -h * .58 + .075], [wide * .8, -h * .58 + .10]], GREY, 'paint', 28) # the lower stage, out of which the upper one slides
        def ring(rr, at, tall=.05, out=.018, col=GREY): m.turned([[rr - .01, at], [rr + out, at + .006], [rr + out, at + tall - .006], [rr - .01, at + tall]], col, 'paint', 28)
        def bolts(rr, at, n, size=.009): # heads of screws, standing out from the tube
            for a in np.arange(n) * 2 * np.pi / n: m.box(size * 2, size * 2, size * 2, 0x8a9194, 'steel', r=size * .5, at=(np.cos(a) * rr, at, np.sin(a) * rr))
        def window(wide, tall, at, out, face=0, col=LENS): # glass in a frame, set into the face that looks `face` radians round from ahead
            m.push((0, 0, 0), ('y', face)); t = .018; m.box(wide + 2 * t, tall + 2 * t, .03, 0x15191b, 'paint', r=.008, at=(0, at, -out)); m.box(wide, tall, .012, col, 'gloss', r=.003, at=(0, at, -out - .0135)); m.pop()
        if id == 'scope.0': # cameras behind flat glass in a head that turns: daylight, heat, a range finder; the aerials that warn of radar round its top
            r *= 1.45; tube(r * .80, foot, -.98); tube(r * .64, -.98, -.50, bright); ring(r * .80, -1.06, .10, .020); bolts(r * .80 + .020, -1.01, 10)
            m.turned([[0, -.52], [r * .74, -.52], [r * .95, -.475], [r, -.455], [r, -.135], [r * .94, -.10], [r * .60, -.088], [0, -.088]], GREY, 'paint', 32); m.box(r * 1.28, .345, r * 1.0, GREY, 'paint', r=.022, at=(0, -.295, -r * .52)); window(r * .78, .135, -.215, r * 1.015); window(r * .34, .085, -.375, r * 1.015, 0, 0x0c1612); m.push((r * .36, 0, 0)); window(.045, .045, -.375, r * 1.015); m.pop(); m.box(r * 1.14, .018, .05, DARK, 'paint', r=.005, at=(0, -.120, -r * 1.02)) # a small roof over the glass keeps the sun and the drops off
            window(.10, .09, -.25, r * .985, np.pi); [m.box(.008, .15, .12, DARK, 'paint', r=.003, at=(sg * r * .985, -.29, .03)) for sg in (-1, 1)]; ring(r * .66, -.53, .03, .012, DARK)
            m.turned([[0, -.09], [r * .52, -.09], [r * .52, -.050], [r * .44, -.022], [r * .2, -.004], [0, 0]], PALE, 'paint', 24); [m.box(.03, .028, .012, LENS, 'gloss', r=.003, at=(np.cos(a) * r * .525, -.07, np.sin(a) * r * .525)) for a in np.arange(8) * np.pi / 4]
        elif id == 'scope.1': # a ball with one window that tips up to the sky, under the dome of the satellite aerial
            tube(r * .86, foot, -1.22); tube(r * .66, -1.22, -.62, bright); ring(r * .86, -1.30, .10, .016); bolts(r * .86 + .016, -1.25, 10)
            m.turned([[0, -.64], [r * .78, -.64], [r * .96, -.60], [r * .96, -.545], [r * .72, -.52], [0, -.52]], GREY, 'paint', 28); a = np.linspace(-1.25, 1.25, 15); R = r * 1.02; m.turned([[0, -.385 - np.sin(1.25) * R]] + [[np.cos(t) * R, -.385 + np.sin(t) * R] for t in a] + [[0, -.385 + np.sin(1.25) * R]], GREY, 'paint', 32)
            m.turned([[R + .004, -.400], [R + .010, -.395], [R + .010, -.375], [R + .004, -.370]], DARK, 'paint', 32); m.push((0, -.385, 0), ('x', .10)); m.box(.19, .17, .05, 0x15191b, 'paint', r=.02, at=(0, .01, -R * .93)); m.box(.145, .125, .012, LENS, 'gloss', r=.012, at=(0, .01, -R * .93 - .024)); m.pop()
            m.turned([[0, -.20], [.125, -.20], [.140, -.185], [.140, -.13], [.128, -.075], [.095, -.030], [.05, -.006], [0, 0]], PALE, 'paint', 28); m.turned([[.138, -.20], [.150, -.197], [.150, -.178], [.138, -.172]], DARK, 'rubber', 28)
        elif id == 'radar': # the bar turns with its mast (outer.js)
            tube(r * .86, foot, -.66); ring(r * .86, -.76, .10, .014); bolts(r * .86 + .014, -.71, 8); m.turned([[0, -.66], [r * .62, -.66], [r * .62, -.54], [r * .92, -.52], [r * .98, -.49], [r * .98, -.42], [r * .80, -.385], [r * .42, -.37], [0, -.37]], GREY, 'paint', 28)
            path = np.array([[0, -.285, t] for t in np.linspace(-.325, .325, 9)]); m.sweep([[-.050, -.072], [-.058, 0], [-.050, .072], [.020, .080], [.046, .045], [.052, 0], [.046, -.045], [.020, -.080]], path, GREY, 'paint', caps=True); m.box(.010, .118, .600, PALE, 'paint', r=.004, at=(-.056, -.285, 0)); [m.box(.03, .165, .016, DARK, 'paint', r=.004, at=(0, -.285, t)) for t in (-.322, .322)]; m.box(.07, .07, .13, GREY, 'paint', r=.015, at=(.01, -.345, 0))
            m.turned([[0, -.205], [.085, -.205], [.098, -.190], [.100, -.135], [.088, -.085], [.055, -.045], [.020, -.030], [.012, 0], [0, 0]], PALE, 'paint', 24)
        elif id == 'radio': # bands of aerials one over another, each in its own sleeve
            tube(r * .86, foot, -1.86); ring(r * .86, -1.96, .10, .016); bolts(r * .86 + .016, -1.91, 8); tube(r * .62, -1.86, -1.02, (.055, .060, .058, .6, 0, 0, 0))
            for k in range(4): t = -1.80 + k * .20; m.turned([[r * .60, t], [r * .84, t + .035], [r * .88, t + .055], [r * .86, t + .085], [r * .60, t + .10]], 0x1b1f21, 'rubber', 24)
            m.turned([[0, -1.02], [r * .80, -1.02], [r * .86, -1.00], [r * .86, -.56], [r * .78, -.53], [0, -.53]], PALE, 'paint', 28); ring(r * .86, -.80, .03, .006, DARK); m.turned([[0, -.53], [r * .50, -.53], [r * .50, -.37], [r * .40, -.33], [r * .15, -.31], [.012, -.30], [.008, 0], [0, 0]], DARK, 'rubber', 18)
        else: # the mast that fetches air: mouths all round under a hood, a valve that shuts when a wave comes, and a plate that shows when it is wet
            tube(r * .90, foot, -.86); ring(r * .90, -.98, .12, .020); bolts(r * .90 + .020, -.92, 14, .011); m.turned([[0, -.60], [r * .70, -.60], [r * .70, -.28], [0, -.28]], 0x0b0d0e, 'paint', 24); m.turned([[r * .70, -.86], [r * .90, -.86], [r * .97, -.82], [r * .97, -.64], [r * .90, -.60], [r * .70, -.60]], GREY, 'paint', 32)
            for a in np.arange(18) * np.pi / 9: m.push((0, 0, 0), ('y', a)); m.box(.014, .33, .075, 0x2b3134, 'steel', r=.004, at=(0, -.44, -r * .82)); m.pop()
            for t in (-.52, -.44, -.36): m.turned([[r * .88, t], [r * .955, t + .006], [r * .955, t + .018], [r * .88, t + .012]], 0x2b3134, 'steel', 32)
            m.turned([[0, -.30], [r * .97, -.30], [r * 1.0, -.285], [r * 1.0, -.17], [r * .93, -.105], [r * .72, -.065], [r * .30, -.050], [0, -.050]], GREY, 'paint', 32); m.turned([[0, -.052], [.07, -.052], [.07, -.018], [.03, 0], [0, 0]], DARK, 'rubber', 16); [m.box(.05, .02, .05, 0x8a9194, 'steel', r=.005, at=(np.cos(a) * r * .8, -.082, np.sin(a) * r * .8)) for a in (0, np.pi)]
        m.pop(); b.mesh(m)
    bridge(b, d, top)
def bridge(b, d, top):
    """What the watch sets up on the sail when the boat is at the surface, and takes down before it dives: screen, rail, lights, whips. Drawn stowed in the bridge"""
    zb = -18.75; up = 1.22; b.part('mast.bridge', kind='mast', pivot=[0, top, zb], axis=[0, 1, 0], angle=0, slide=[[0, up, 0]]); m = Mesh(.4); m.push((0, top - up, zb))
    for x, z, d, w in [(s * .36, -.50, (0, 0, -1), .225) for s in (-1, 1)] + [(s * .44, -.42, (s, 0, 0), .135) for s in (-1, 1)] + [(s * .44, .50, (s, 0, 0), .135) for s in (-1, 1)] + [(s * .40, .58, (0, 0, 1), .145) for s in (-1, 1)] + [(0, .52, (0, 0, 1), .205)]: # everything that stands up here is held by an arm from the wall: a clamp round it, the arm, and where it meets the wall a thick foot that sinks into the curve
        d = np.array(d, float); q = np.array([x, -.065, z]); a = np.abs(d); m.box(.062, .05, .062, DARK, 'paint', r=.008, at=tuple(q)); m.box(*(a * w + (1 - a) * .034), DARK, 'paint', r=.005, at=tuple(q + d * w / 2)); m.box(*(a * .07 + np.array([1, 0, 1]) * (1 - a) * .060 + np.array([0, .065, 0])), DARK, 'paint', r=.008, at=tuple(q + d * w))
    for s in (-1, 1): # the screen stands in two posts with screwed edges
        m.box(.055, .56, .035, DARK, 'paint', r=.006, at=(s * .36, .16, -.50)); [m.box(.014, .014, .010, 0x8a9194, 'steel', r=.003, at=(s * .36, .03 + k * .075, -.464)) for k in range(6)]
        m.pipe([[s * .44, -.10, -.42], [s * .44, .42, -.42], [s * .44, .42, .50], [s * .44, -.10, .50]], .016, 0x8f979a, 'steel', 10, bend=.07); m.pipe([[s * .44, .19, -.42], [s * .44, .19, .50]], .010, 0x8f979a, 'steel', 8); m.turned([[0, -.2], [.022, -.2], [.022, .18], [.012, .22], [.006, 1.35], [0, 1.36]], DARK, 'rubber', 10, at=(s * .40, 0, .58))
    m.sweep([[-.010, .335], [-.010, .352], [.010, .352], [.010, .335]], np.array([[t, .07, -.53 + .30 * (t / .48) ** 2 * .35] for t in np.linspace(-.48, .48, 13)]), DARK, 'rubber')
    m.pipe([[0, -.1, .52], [0, 1.02, .52]], .022, PALE, 'paint', 12); m.turned([[0, 0], [.045, 0], [.048, .012], [.048, .022], [.030, .026], [.030, .085], [.048, .090], [.048, .108], [.020, .125], [0, .125]], DARK, 'paint', 18, at=(0, 1.0, .52)); m.turned([[.0395, .027], [.0415, .03], [.0415, .083], [.0395, .085]], 0xd6dcd6, 'gloss', 18, at=(0, 1.0, .52)) # the white light every vessel under way shows
    m.box(.15, .10, .07, 0x2a3033, 'paint', r=.012, at=(.12, .30, -.40)); m.box(.11, .06, .006, 0x0d2a30, 'gloss', r=.002, at=(.12, .305, -.363)); m.box(.05, .13, .035, 0x191c1e, 'plastic', r=.008, at=(-.14, .29, -.42)); m.turned([[0, 0], [.006, 0], [.004, .13], [0, .13]], 0x191c1e, 'plastic', 6, at=(-.125, .35, -.42)); m.box(.55, .03, .05, DARK, 'paint', r=.006, at=(0, .225, -.43))
    m.pop(); b.mesh(m) # the pane itself is glass: `glass` in src/dev/aboard/outer.js
    b.part('skin'); m = Mesh(.4); m.push((0, 12.62, zb - .55)); [m.box(.84, .022, .026, 0x6f787b, 'steel', r=.003, at=(0, -.011, q)) for q in np.linspace(-.12, .12, 6)]; [(m.box(.03, .05, .28, 0x6f787b, 'steel', r=.004, at=(s * .42, -.02, 0)), m.pipe([[s * .42, -.04, .12], [s * .42, -.40, -.12]], .012, 0x6f787b, 'steel', 6)) for s in (-1, 1)]; m.pop(); b.mesh(m) # a step of bars to look over the screen from

if __name__ == '__main__':
    b = build(json.load(open(sys.argv[1]))); pack.boat(b, sys.argv[2])
