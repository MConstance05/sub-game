# t_measure.py: the sizes of the head, in millimetres, beside those of grown men (means of published surveys, spread in brackets)
from common import *; import face
load('skin'); o = bpy.data.objects['skin']; p = verts(o)
try: import refine; p = refine.warp(p)
except ImportError: refine = None
q = verts(o); h = q[:, 2] > 1.45; W = p[h]; Q = q[h]; mm = lambda v: round(float(v) * 1000, 1)
def at(x, y, z): i = np.argmin(((Q - (x, y, z)) ** 2).sum(1)); return W[i]  # by its place before the change
mid = np.abs(Q[:, 0]) < .004; prof = W[mid & (Q[:, 1] < -.05)]; prof = prof[np.argsort(prof[:, 2])]
top = W[:, 2].max(); print('top', mm(top)); chinz = min((r for r in prof if r[1] < -.115), key=lambda r: r[2]); print('chin underside', chinz.round(4))
print('head height', mm(top - chinz[2]), '(232 +-11)'); s = Q[:, 2] > 1.70; print('head length', mm(W[:, 1].max() - W[s & mid][:, 1].min()), '(197 +-7)  breadth', mm(2 * np.abs(W[(Q[:, 2] > 1.71)][:, 0]).max()), '(152 +-6)')
for z in np.arange(1.47, 1.80, .01):
    if z > 1.785: break
    k = (np.abs(Q[:, 2] - z) < .005) & ~((np.abs(Q[:, 0]) > .078) & (Q[:, 1] > -.045) & (Q[:, 2] > 1.61) & (Q[:, 2] < 1.70)); v = W[k]; f = np.abs(Q[k][:, 0]) < .004; w = v[np.argmax(v[:, 0])]; print('z', round(z, 2), 'width', mm(v[:, 0].max() - v[:, 0].min()), 'at y', mm(w[1]), 'front', mm(v[f][:, 1].min()) if f.any() else '', 'back', mm(v[f][:, 1].max()) if f.any() else '')
