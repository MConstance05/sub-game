# The paint of the vehicles: what each material is made of, how it is worn and why, worked out by Cycles and baked into two pictures (build.py):
# colour, and how rough it is. Wear sits where it has a cause: chips on edges, rust below them, dirt low down and in corners, boot marks on top.
import bpy, math


def lin(h): return tuple((((h >> s & 255) / 255 + 0.055) / 1.055) ** 2.4 if (h >> s & 255) > 10 else (h >> s & 255) / 255 / 12.92 for s in (16, 8, 0)) + (1,)


# name: colour, roughness, and what happens to it
LOOK = {
    'yellow': (0xcb8f0b, 0.45, 'paint'), 'white': (0xbfbcb0, 0.46, 'paint'), 'red': (0xa3150f, 0.40, 'paint'), 'stripe': (0xa01a14, 0.45, 'paint'), 'chock': (0xc98a10, 0.5, 'paint'), 'grey': (0x8d9396, 0.5, 'paint'), 'olive': (0x4a4f33, 0.55, 'paint'), 'white_missile': (0xc9ccca, 0.45, 'clean'),
    'hazard': (0xcb8f0b, 0.45, 'hazard'), 'nonskid': (0x26272a, 0.95, 'nonskid'), 'steel': (0x8a8c8c, 0.42, 'metal'), 'chrome': (0xb9bdc0, 0.16, 'clean'), 'dark': (0x1d1f21, 0.62, 'metal'), 'black': (0x141517, 0.5, 'clean'), 'rubber': (0x1b1b1c, 0.86, 'rubber'), 'seat': (0x17181a, 0.58, 'clean'),
    'mesh': (0x2c2e30, 0.6, 'mesh'), 'rail': (0xbab7ab, 0.45, 'rail'), 'tape': (0xe8a50c, 0.35, 'clean'), 'tape_blue': (0x2a5f9e, 0.5, 'clean'), 'lens': (0xcfdde2, 0.08, 'lens'), 'lamp_red': (0x8e0d08, 0.12, 'lens'), 'lamp_amber': (0xd0690a, 0.12, 'lens'), 'gauge': (0xd8d8cf, 0.25, 'gauge'), 'mirror': (0x9fb2bd, 0.06, 'clean'),
    'hose': (0x8a7a5a, 0.85, 'clean'), 'rope': (0x2e2c29, 0.6, 'clean'), 'chain': (0x6b4a33, 0.75, 'clean'), 'strap': (0x8a5a18, 0.8, 'clean'), 'wood': (0x8a6b45, 0.8, 'clean'), 'band': (0xd8b018, 0.5, 'clean'), 'brown': (0x5a3a20, 0.5, 'clean'), 'ink': (0x101112, 0.55, 'clean'), 'ink_red': (0xa3150f, 0.55, 'clean'), 'ink_yellow': (0xd8b018, 0.55, 'clean'), 'glass': (0x24343a, 0.05, 'flat'),
}


def make():
    for name, (hexa, rough, kind) in LOOK.items():
        m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear()
        def n(k, **a):
            o = N.new('ShaderNode' + k)
            for p, v in a.items(): setattr(o, p, v)
            return o
        def math_(op, a, b=None, c=None, clamp=False):
            o = n('Math', operation=op, use_clamp=clamp)
            for i, v in enumerate((a, b, c)):
                if v is None: continue
                if isinstance(v, (int, float)): o.inputs[i].default_value = v
                else: L.new(v, o.inputs[i])
            return o.outputs[0]
        def step(v, a, b): o = n('MapRange', interpolation_type='SMOOTHSTEP'); L.new(v, o.inputs['Value']); o.inputs['From Min'].default_value = a; o.inputs['From Max'].default_value = b; return o.outputs['Result']
        def mix(f, a, b):
            o = n('Mix', data_type='RGBA'); i = o.inputs
            for s, v in ((i[0], f), (i[6], a), (i[7], b)):
                if isinstance(v, (tuple, int, float)): s.default_value = v
                else: L.new(v, s)
            return o.outputs[2]
        def num(f, a, b): return math_('ADD', math_('MULTIPLY', a, math_('SUBTRACT', 1.0, f)), math_('MULTIPLY', b, f))
        pos = n('TexCoord').outputs['Object']
        def noise(scale, stretch=(1, 1, 1), detail=4, off=0.0):
            p = n('Mapping'); L.new(pos, p.inputs['Vector']); p.inputs['Scale'].default_value = stretch; p.inputs['Location'].default_value = (off, off * 1.7, off * 0.6); o = n('TexNoise'); L.new(p.outputs[0], o.inputs['Vector']); o.inputs['Scale'].default_value = scale; o.inputs['Detail'].default_value = detail; o.inputs['Roughness'].default_value = 0.62; return o.outputs[0]
        x = n('SeparateXYZ'); L.new(pos, x.inputs[0]); X_, Y_, Z_ = x.outputs; g = n('NewGeometry'); nx = n('SeparateXYZ'); L.new(g.outputs['True Normal'], nx.inputs[0]); up = nx.outputs[2]
        ao = n('AmbientOcclusion'); ao.inputs['Distance'].default_value = 0.45; ao.samples = 8; shut = ao.outputs['AO']
        base = lin(hexa); wide, mid, small = noise(1.1), noise(6.0, off=3.1), noise(38.0, off=7.7)
        col, rou = base, rough
        if kind in ('paint', 'hazard', 'rail'):
            if kind == 'hazard': s = math_('FRACT', math_('MULTIPLY', math_('ADD', X_, Z_), 5.6)); col = mix(step(s, 0.49, 0.51), base, lin(0x17181a))
            if kind == 'rail': s = math_('FRACT', math_('MULTIPLY', math_('ADD', X_, Y_), 9.0)); q = math_('FRACT', math_('MULTIPLY', Z_, 15.0)); col = mix(math_('MULTIPLY', math_('MULTIPLY', step(s, 0.22, 0.26), math_('SUBTRACT', 1.0, step(s, 0.74, 0.78))), math_('MULTIPLY', step(q, 0.30, 0.36), math_('SUBTRACT', 1.0, step(q, 0.70, 0.76)))), base, lin(0x16181a))
            # sun and salt fade it in patches, and it was touched up here and there
            pale = mix(0.5, col, lin(0xcfc4a0 if name in ('yellow', 'chock', 'hazard') else 0xbdb9ac)); col = mix(math_('MULTIPLY', step(wide, 0.40, 0.72), 0.40), col, pale); col = mix(math_('MULTIPLY', step(mid, 0.35, 0.65), 0.16), col, lin(0x5e4a24 if name in ('yellow', 'chock', 'hazard') else 0x77726a if name == 'white' else 0x3a1512 if name in ('red', 'stripe') else 0x303330))
            rou = num(step(wide, 0.4, 0.7), rough, rough + 0.16)
            # dirt: in corners, and towards the deck
            dirt = math_('MULTIPLY', math_('SUBTRACT', 1.0, step(shut, 0.25, 0.85)), math_('ADD', 0.45, math_('MULTIPLY', mid, 0.7)), clamp=True); low = math_('MULTIPLY', math_('SUBTRACT', 1.0, step(math_('ADD', Z_, math_('MULTIPLY', mid, 0.25)), 0.25, 0.85)), 0.58)
            soil = math_('MAXIMUM', math_('MULTIPLY', dirt, 0.72), low); col = mix(soil, col, lin(0x2b241c)); rou = num(soil, rou, 0.85)
            # boots and gear on what looks up
            tread = math_('MULTIPLY', step(up, 0.8, 0.95), math_('MULTIPLY', step(math_('ADD', math_('MULTIPLY', small, 0.5), math_('MULTIPLY', mid, 0.5)), 0.44, 0.62), 0.24)); col = mix(tread, col, lin(0x3b352c)); rou = num(tread, rou, 0.8)
            # chipped edges: primer, then steel that rusts; and what rain washes down from there
            bev = n('Bevel'); bev.samples = 8; bev.inputs['Radius'].default_value = 0.022; d = n('VectorMath', operation='DOT_PRODUCT'); L.new(bev.outputs[0], d.inputs[0]); L.new(g.outputs['Normal'], d.inputs[1]); edge = math_('SUBTRACT', 1.0, step(d.outputs['Value'], 0.80, 0.985))
            worn = math_('MULTIPLY', edge, step(math_('ADD', math_('MULTIPLY', small, 0.5), math_('MULTIPLY', mid, 0.5)), 0.49, 0.56)); spots = math_('MULTIPLY', step(noise(17.0, off=1.3, detail=6), 0.625, 0.66), step(wide, 0.46, 0.6)); chip = math_('MAXIMUM', worn, spots)
            streak = math_('MULTIPLY', math_('MULTIPLY', step(noise(9.0, (1, 1, 0.07), 3, 5.5), 0.55, 0.72), step(noise(2.2, off=9.1), 0.46, 0.62)), math_('SUBTRACT', 1.0, step(math_('ABSOLUTE', up), 0.3, 0.6)))
            col = mix(math_('MULTIPLY', streak, 0.58), col, lin(0x6e3f1c)); col = mix(math_('MULTIPLY', chip, 0.9), col, mix(step(small, 0.45, 0.6), lin(0x5a3019), lin(0x6d6a66))); rou = num(chip, rou, 0.72)
        elif kind == 'metal':
            col = mix(math_('MULTIPLY', step(mid, 0.5, 0.68), 0.45), base, lin(0x5b3820)); dirt = math_('SUBTRACT', 1.0, step(shut, 0.2, 0.8)); col = mix(math_('MULTIPLY', dirt, 0.6), col, lin(0x14120f)); rou = num(step(mid, 0.45, 0.65), rough, 0.8)
        elif kind == 'nonskid':
            grit = step(noise(120.0, detail=2), 0.35, 0.7); col = mix(math_('MULTIPLY', grit, 0.35), base, lin(0x4a4a4a)); col = mix(math_('MULTIPLY', step(math_('ADD', math_('MULTIPLY', mid, 0.6), math_('MULTIPLY', wide, 0.4)), 0.52, 0.66), 0.40), col, lin(0x5c4028)); col = mix(math_('MULTIPLY', step(noise(4.0, off=4.4), 0.56, 0.7), 0.5), col, lin(0x6b6862))
        elif kind == 'rubber':
            col = mix(step(mid, 0.3, 0.7), base, lin(0x2c2a27)); col = mix(math_('MULTIPLY', math_('SUBTRACT', 1.0, step(shut, 0.3, 0.9)), 0.5), col, lin(0x4a4338)); rou = num(step(small, 0.4, 0.6), 0.80, 0.94)
        elif kind == 'mesh':
            s = math_('FRACT', math_('MULTIPLY', math_('ADD', X_, Y_), 28.0)); q = math_('FRACT', math_('MULTIPLY', Z_, 28.0)); wire = math_('MAXIMUM', step(math_('ABSOLUTE', math_('SUBTRACT', s, 0.5)), 0.27, 0.36), step(math_('ABSOLUTE', math_('SUBTRACT', q, 0.5)), 0.27, 0.36)); col = mix(wire, lin(0x08090a), lin(0x4b4e50)); rou = 0.62
        elif kind == 'lens':
            fr = n('LayerWeight'); ring_ = math_('FRACT', math_('MULTIPLY', math_('ADD', X_, Z_), 70.0)); col = mix(math_('MULTIPLY', step(ring_, 0.4, 0.6), 0.25), base, tuple(c * 0.45 for c in base[:3]) + (1,)); col = mix(math_('MULTIPLY', math_('SUBTRACT', 1.0, step(shut, 0.3, 0.9)), 0.4), col, lin(0x15171a))
        elif kind == 'gauge':
            col = mix(step(math_('FRACT', math_('MULTIPLY', math_('ADD', math_('MULTIPLY', X_, 1.0), math_('MULTIPLY', Z_, 0.6)), 62.0)), 0.80, 0.84), base, lin(0x151515)); rou = 0.2
        elif kind == 'clean':
            col = mix(math_('MULTIPLY', step(mid, 0.4, 0.7), 0.3), base, tuple(c * 0.5 for c in base[:3]) + (1,)); col = mix(math_('MULTIPLY', math_('SUBTRACT', 1.0, step(shut, 0.25, 0.85)), 0.5), col, tuple(c * 0.25 for c in base[:3]) + (1,))
        # the light of the sky does not reach into every corner
        if kind != 'flat':
            k = math_('ADD', 0.42, math_('MULTIPLY', step(shut, 0.05, 0.95), 0.58)); m_ = n('Mix', data_type='RGBA', blend_type='MULTIPLY'); m_.inputs[0].default_value = 1.0; i = m_.inputs[6]
            if isinstance(col, tuple): i.default_value = col
            else: L.new(col, i)
            c = n('CombineColor'); [L.new(k, s) for s in c.inputs[:3]]; L.new(c.outputs[0], m_.inputs[7]); col = m_.outputs[2]
        e, r = n('Emission', name='COLOUR'), n('Emission', name='ROUGH'); out = n('OutputMaterial', name='OUT')
        if isinstance(col, tuple): e.inputs[0].default_value = col
        else: L.new(col, e.inputs[0])
        c = n('CombineColor')
        for s in c.inputs[:3]:
            if isinstance(rou, (int, float)): s.default_value = rou
            else: L.new(rou, s)
        L.new(c.outputs[0], r.inputs[0]); L.new(e.outputs[0], out.inputs[0]); t.nodes.new('ShaderNodeTexImage').name = 'INTO'


def use(which):   # what comes out of every material: 'COLOUR' or 'ROUGH'
    for m in bpy.data.materials:
        if m.node_tree and 'OUT' in m.node_tree.nodes: t = m.node_tree; t.links.new(t.nodes[which].outputs[0], t.nodes['OUT'].inputs[0])


def swatches():   # a little plate of every material: what is too small for a place of its own on the picture takes its colour from there
    names = list(LOOK); me = bpy.data.meshes.new('swatches'); v, f = [], []
    for i in range(len(names)): x = i * 0.5; v += [(x, 0, 0), (x + 0.2, 0, 0), (x + 0.2, 0, 0.2), (x, 0, 0.2)]; f.append((4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3))
    me.from_pydata(v, [], f); [me.materials.append(bpy.data.materials[n]) for n in names]
    for i, q in enumerate(me.polygons): q.material_index = i
    me.uv_layers.new(name='UVMap'); o = bpy.data.objects.new('swatches', me); bpy.context.scene.collection.objects.link(o); return o
