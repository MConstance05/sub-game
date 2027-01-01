# webp.py: the painted pictures as the game loads them: 2048, and 1024 for shade, roughness and light through thin places. For whoever stands farther off the game makes them smaller itself. -> src/assets/people/*.webp
from common import *
OUT = os.path.abspath(os.path.join(HERE, '../../src/assets/people')); os.makedirs(OUT, exist_ok=True); s = bpy.context.scene; s.view_settings.view_transform = 'Raw'; s.sequencer_colorspace_settings.name = 'sRGB'
def out(src, name, size, q, alpha=False):
    im = bpy.data.images.load(os.path.join(WORK, src)); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; k = w // size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4); lin = 'color' in name
    if k > 1:
        if lin: a[..., :3] = a[..., :3] ** 2.2
        a = a.reshape(h // k, k, w // k, k, 4).mean((1, 3))
        if lin: a[..., :3] = a[..., :3] ** (1 / 2.2)
        if 'normal' in name: xy = a[..., :2] * 2 - 1; z = np.sqrt(np.clip(1 - (xy ** 2).sum(-1), 0, 1)); l = np.sqrt((xy ** 2).sum(-1) + z * z); a[..., :2] = xy / l[..., None] * .5 + .5
    o = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=alpha); o.colorspace_settings.name = 'Non-Color'; o.alpha_mode = 'CHANNEL_PACKED'; o.pixels.foreach_set(a.astype(np.float32).ravel()); p = os.path.join(OUT, name + '.webp'); o.filepath_raw = p; o.file_format = 'WEBP'; o.save(filepath=p, quality=q); print(name, a.shape[1], os.path.getsize(p) // 1024, 'KB')
for g in ('skin', 'cloth', 'gear', 'work'):
    for kind, q in (('color', 88), ('normal', 88), ('arm', 84)): out(f'textures/{g}-{kind}.png', f'{g}-{kind}', 1024 if kind == 'arm' else 2048, q)
out('textures/skin-own.png', 'skin-own', 1024, 84); out('textures/hair.png', 'hair', 1024, 85, True); out('eye.png', 'eye', 512, 92)
