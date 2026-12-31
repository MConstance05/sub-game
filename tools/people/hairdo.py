# hairdo.py, run by hair.py in its own room: the other cuts, buns, moustache and beard, from the same tufts and the same field of where hair grows. Each is a piece one can wear (crewpeople.js);
# shaved, clipped and thinning heads need no piece: the game shortens and thins the cut there is (crewman.js). Under a helmet or a cap: hair_low, with bun or braid
rng = np.random.default_rng(23); at_z = lambda y: np.interp(y, [-.125, -.095, -.076, -.064, -.050, .030, .060, .10], [1.722, 1.702, 1.664, 1.618, 1.610, 1.610, 1.614, 1.618])
def grow(name, length, way, gap, wide, steps, lift, tries=60000, dens_=None, cards=(0, 6), low=0., jitter=.12, edge=.4, stop=None, seg=None, wider=0.):
    # length(p), way(p, q, N, t): where a tuft at root p goes when it has come to q; lift(p, t): how far it stands off the head there; gap: metres between roots
    M_, C = Mesh(), {}; w_ = A_ * (dens if dens_ is None else dens_); w_ = w_ if not wider else np.maximum(w_, A_ * dens.max() * hairline.scalp(cen, .002, wider) * (cen[:, 2] > 1.672) * (cen[:, 1] < .03) * ~hairline.on_ear(cen, np.abs(cen[:, 0]) > .07)); n = 0
    for i in rng.choice(len(A_), tries, p=w_ / w_.sum()):
        v = co[F[i]]; p = rng.dirichlet(np.ones(len(v))) @ v
        if dens_ is None and hairline.scalp(p[None], .0015, low)[0] < .5: continue
        if abs(p[0]) > .062 and p[2] < 1.668 and p[1] < .012 and name != 'hair_curl' and dens_ is None: continue  # nothing over the ear
        g = gap(p) if callable(gap) else gap; k = tuple(np.floor(p / .02).astype(int))
        if any(np.linalg.norm(q - p) < g for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) for q in C.get((k[0] + a, k[1] + b, k[2] + c), ())): continue
        C.setdefault(k, []).append(p); L = length(p) * rng.uniform(.85, 1.12); rim = hairline.scalp(p[None], .008, -.006)[0] if dens_ is None else 1; q = p.copy(); N = smoothn(p); P, NN, SS = [p - N * .0004], [N], []; turn = rng.normal(0, jitter); D = None
        for j in range(1, steps + 1):
            t = j / steps; D = way(p, q, N, t); D = unit(D - N * (D @ N)); X = np.cross(N, D); D = unit(D + X * turn); q2 = q + D * L / steps; c, m = near(q2); m = smoothn(c); far = np.linalg.norm(q2 - c)
            q = c if far < .02 else q2; N = m if far < .02 else N; h = lift(p, t) * (.5 + .5 * rim); pt = q + N * h
            if stop is not None and pt[2] < stop: pt[2] = stop + rng.uniform(0, .004)
            SS.append(unit(np.cross(D, N))); P.append(pt); NN.append(unit(N + D * .12 + X * rng.normal(0, .08)))
        if dens_ is None and name != 'hair_curl' and any(abs(q[0]) > .0800 and q[2] < 1.692 and -.050 < q[1] < .012 for q in P): continue  # none lies over the ear
        SS = [SS[0], *SS]; w = (wide(p) if callable(wide) else wide) * rng.uniform(.8, 1.2) * (edge + (1 - edge) * rim); c = rng.integers(*cards); tilt = rng.normal(0, .22); SS = [unit(x * math.cos(tilt) + a * math.sin(tilt)) for x, a in zip(SS, NN)]; n += 1
        M_.strip(P, SS, [w * (.55 + .45 * min(1, 2.5 * j / steps)) * (1 - .35 * max(0, 2 * j / steps - 1)) for j in range(steps + 1)], c / 12.4, (c + 1) / 12.4, 0, 1, {'head': 1}, NN)
    print(name, n, 'tufts'); return M_
# --- a side parting: longer on top, combed over from a line on his left; short sides
PART = .030
def w_part(p, q, N, t): top = smooth(1.725, 1.765, q[2]); s = 1 if p[0] > PART else -1; return np.array((s * (1.0 if p[0] < PART else .7), .55 + .3 * t, -.15)) * top + np.array((0, .45, -.95)) * (1 - top)
grow('hair_part', lambda p: (.010 + .008 * smooth(1.66, 1.735, p[2])) * (1 - smooth(1.735, 1.765, p[2])) + .044 * smooth(1.735, 1.765, p[2]), w_part, lambda p: (.0036 + .0012 * smooth(1.735, 1.765, p[2])) * (.5 if abs(p[0] - PART) < .009 and p[2] > 1.74 else 1), lambda p: .0052 + .0060 * smooth(1.735, 1.765, p[2]), 4, lambda p, t: (.0065 * math.sin(min(1, t * 1.25) * 2.0) + .0012) * smooth(1.70, 1.76, p[2]) + .0028 * t).make('hair_part')
# --- tight curls, close to the head
def w_curl(p, q, N, t): a = 7.0 * p[0] * 90 + 5.0 * p[1] * 110 + 31 * p[2] * 9; r = np.array((math.sin(a), math.cos(a * 1.3), math.sin(a * .7 + 1))); return r
grow('hair_curl', lambda p: .0075 + .0045 * smooth(1.68, 1.75, p[2]), w_curl, .0036, .0058, 2, lambda p, t: (.0050 + .0100 * smooth(1.67, 1.75, p[2])) * (t ** .6), cards=(6, 12), jitter=1.2, edge=.55, tries=90000).make('hair_curl')
# --- drawn back tight to the nape, with a bun low enough to sit below a helmet or a cap
KNOT = np.array((0, .066, 1.633)); kn, kN = near(KNOT + (0, .05, 0)); kN = unit(kN); KNOT = kn
w_back = lambda p, q, N, t: unit(KNOT + (0, .02, .0) - q) + np.array((0, .5, .25)) * smooth(-.02, -.10, q[1]) + np.array((0, .5, .9)) * (smooth(1.722, 1.698, q[2]) * smooth(.004, -.012, q[1]))  # over the ear, not across it
def l_back(p): return min(.058, max(.010, np.linalg.norm(KNOT - p) * .9))
inside = lambda p: smooth(0, .016, hairline.above(p[None])[0][0] + .012)  # 0 at the line, where single locks begin finely, 1 a finger's breadth further in
grow('hair_back', l_back, w_back, lambda p: .0026 + .0028 * inside(p), lambda p: .0042 + .0098 * inside(p), 4, lambda p, t: .0016 + .0030 * math.sin(t * 2.6), jitter=.05, edge=.85, low=.012, wider=.010).make('hair_back')
def solid_(M_, P, r, sides, uv, flat=.6, squash=None):  # a tube along the places P (closed if the ends meet), its hair running along it
    P = np.array(P); n = len(P); at = len(M_.v); T_ = np.gradient(P, axis=0); 
    for i in range(n):
        t = unit(T_[i]); a = unit(np.cross(t, kN)); b = np.cross(a, t); rr = r(i / (n - 1))
        for j in range(sides + 1): g = 2 * math.pi * j / sides; d = a * math.cos(g) + b * math.sin(g) * flat; M_.v.append(P[i] + d * rr); M_.n.append(unit(a * math.cos(g) * flat + b * math.sin(g))); M_.uv.append(uv(j / sides, i / (n - 1))); M_.w.append({'head': 1})
    for i in range(n - 1):
        for j in range(sides): k = at + i * (sides + 1) + j; M_.f.append((k, k + sides + 1, k + sides + 2, k + 1))
aX = unit(np.cross((0, 0, 1.), kN)); aY = np.cross(kN, aX); ring = lambda a, r, h: KNOT + aX * r * math.cos(a) + aY * r * math.sin(a) + kN * h
BU = Mesh(); solid_(BU, [KNOT + aY * z_ + kN * .009 for z_ in np.linspace(-.021, .021, 9)], lambda t: .024 * math.sqrt(max(0, 1 - (2 * t - 1) ** 2)) + 1e-4, 10, lambda u, v: (.975, .5), flat=.72)  # the inside, which only shows between the tufts
for i in range(260):  # and tufts wound round it
    a0, r0 = rng.uniform(0, 2 * np.pi), .0275 * math.sqrt(rng.uniform(.02, 1)); P, NN, SS = [], [], []; dr = rng.normal(0, .10)
    for t in np.linspace(0, 1, 6): a = a0 + 1.35 * t; r = np.clip(r0 * (1 + dr * (t - .5)), .001, .0275); h = .001 + .0285 * math.sqrt(max(0, 1 - (r / .0285) ** 2)) + rng.uniform(0, .0006); P.append(ring(a, r, h)); n_ = unit((aX * math.cos(a) + aY * math.sin(a)) * r / .0285 + kN * math.sqrt(max(.02, 1 - (r / .0285) ** 2))); NN.append(n_); SS.append(unit(np.cross(n_, -aX * math.sin(a) + aY * math.cos(a))))
    c = rng.integers(0, 6); BU.strip(P, SS, [.0085] * 6, c / 12.4, (c + 1) / 12.4, .15, .85, {'head': 1}, NN)
BU.make('bun')
BR = Mesh(); solid_(BR, [KNOT + aY * z_ + kN * .010 for z_ in np.linspace(-.014, .014, 7)], lambda t: .015 * math.sqrt(max(0, 1 - (2 * t - 1) ** 2)) + 1e-4, 8, lambda u, v: (.975, .5), flat=.7)
for s_ in range(3):  # a braid of three, laid in a coil
    P = []; turns = 8.0
    for t in np.linspace(0, 1, 130): a = t * 2 * np.pi * 2.1; r = .0250 - .0185 * t; ph = 2 * np.pi * (t * turns * 1.9 + s_ / 3); P.append(ring(a, r + .0052 * math.sin(ph), .0100 + .0130 * t + .0036 * math.sin(2 * ph)))
    solid_(BR, P, lambda t: .0050 * min(1, 14 * t + .3, 14 * (1 - t) + .2), 5, lambda u, v, c=s_: ((c + .15 + .7 * u) / 12.4, .25 + .45 * abs((v * 24) % 2 - 1)), flat=.85)
BR.make('braid')
# --- on the face
brd = hairline.beard(cen); lipz = np.interp(np.abs(cen[:, 0]), [0, .012, .026, .034], [1.6105, 1.6115, 1.6050, 1.5985]); mou = (np.abs(cen[:, 2] - lipz) < .0058) * (np.abs(cen[:, 0]) < .033) * (np.abs(cen[:, 0]) > .0012) * (cen[:, 1] < -.12) * 1.
grow('moustache', lambda p: .0088, lambda p, q, N, t: np.array((np.sign(p[0]) * (.55 + 12 * abs(p[0])), 0, -1.)), .0013, .0030, 1, lambda p, t: .0007 + .0022 * t, tries=16000, dens_=mou, cards=(6, 12), jitter=.18).make('moustache')
full_ = brd * (brd > .35) * (1 - mou) * (np.abs(cen[:, 0]) < .0765) * (cen[:, 1] < -.046)  # none on the lobe of the ear
grow('beard', lambda p: .0060 + .004 * smooth(1.60, 1.565, p[2]), lambda p, q, N, t: np.array((.12 * np.sign(p[0]), -.12, -1.)), .0025, .0040, 1, lambda p, t: .0006 + .0026 * t, tries=40000, dens_=full_, cards=(6, 12), jitter=.2).make('beard')
