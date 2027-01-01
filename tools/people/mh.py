# mh.py: MakeHuman's man (CC0): shape from its own targets, places of its skin pictures. Used only as a carrier of skin, and later of differences between people
from common import *
import gzip
D = os.path.join(DOWN, 'mpfb2/src/mpfb/data'); T = D + '/targets/'
def base():
    v, vt, f, ft, grp, g = [], [], [], [], [], None
    for l in open(D + '/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(q) for q in p[1:4]])
        elif p[0] == 'vt': vt.append([float(q) for q in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f': a = [q.split('/') for q in p[1:]]; f.append([int(q[0]) - 1 for q in a]); ft.append([int(q[1]) - 1 for q in a]); grp.append(g)
    return np.array(v), np.array(vt), f, ft, grp
def target(v, name, k):
    for l in gzip.open(T + name + '.target.gz', 'rt'):
        if l[0] == '#' or not l.strip(): continue
        i, x, y, z = l.split(); v[int(i)] += np.array([float(x), float(y), float(z)]) * k
def man(extra={}):
    v, vt, f, ft, grp = base(); raw = v.copy()
    target(v, 'macrodetails/caucasian-male-young', 1); target(v, 'macrodetails/universal-male-young-averagemuscle-averageweight', 1)
    for n, k in extra.items(): target(v, n, k)
    w = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1) * .1; return w, vt, f, ft, grp
