# names.py: the surnames of SURNAMES (src/view/crewcast.js) as they are stitched on a name tape, and U.S. NAVY for the tape beside it, four by thirty-two in one picture of grey. -> src/assets/people/names.webp
# Needs nothing of the other steps. Letters as wide as they are drawn; a long name is drawn together until it fits, as on real tapes
from common import *
import fields as f
text = open(os.path.join(HERE, '../../src/view/crewcast.js'), encoding='utf8').read(); NAMES = text.split('SURNAMES = `')[1].split('`')[0].split() + ['U.S. NAVY']; assert len(NAMES) == 128
W, H, K = 256, 32, 4; HIGH = .70 * H; out = np.zeros((32 * H, 4 * W), np.float32); empty()  # K: drawn larger first; HIGH: a letter, on a tape of 24 mm 17 mm
def outline(t):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.offset = .03; c.space_character = 1.12; o = link(bpy.data.objects.new('t', c)); bpy.context.view_layer.update(); me = o.to_mesh(); me.calc_loop_triangles(); v = np.array([q.co[:2] for q in me.vertices]); r = np.array([q.vertices for q in me.loop_triangles]); bpy.data.objects.remove(o); return v, r
h0, h1 = (lambda v: (v[:, 1].min(), v[:, 1].max()))(outline('H')[0])
for i, t in enumerate(NAMES):
    v, r = outline(t); s = HIGH / (h1 - h0); wide = (v[:, 0].max() - v[:, 0].min()) * s; fit = min(1, .90 * W / (wide * W / (112 / 24 * H))); x = (v[:, 0] - (v[:, 0].min() + v[:, 0].max()) / 2) * s * fit * W / (112 / 24 * H) + W / 2; y = (v[:, 1] - h0) * s + (H - HIGH) / 2; G = np.zeros((H * K, W * K), bool); q_ = np.c_[x, y] * K
    for q in q_[r]:
        lo, hi = np.floor(q.min(0)).astype(int), np.ceil(q.max(0)).astype(int); yy, xx = np.mgrid[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]; e = [(q[(k + 1) % 3][0] - q[k][0]) * (yy - q[k][1]) - (q[(k + 1) % 3][1] - q[k][1]) * (xx - q[k][0]) for k in range(3)]; m = np.all([z >= -1e-6 for z in e], 0) | np.all([z <= 1e-6 for z in e], 0); G[np.clip(yy, 0, H * K - 1)[m], np.clip(xx, 0, W * K - 1)[m]] = True
    a = G.reshape(H, K, W, K).mean((1, 3)); top = (31 - i // 4) * H; out[top:top + H, (i % 4) * W:(i % 4 + 1) * W] = a  # Blender counts lines from below
s = bpy.context.scene; s.view_settings.view_transform = 'Raw'; o = bpy.data.images.new('names', out.shape[1], out.shape[0]); o.colorspace_settings.name = 'Non-Color'; o.pixels.foreach_set(np.dstack([out, out, out, np.ones_like(out)]).ravel()); p = os.path.abspath(os.path.join(HERE, '../../src/assets/people/names.webp')); o.filepath_raw = p; o.file_format = 'WEBP'; o.save(filepath=p, quality=45); print('names', os.path.getsize(p) // 1024, 'KB')
