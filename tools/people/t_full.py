# t_full.py <views> [hide]: the whole person with all textures, in Blender
from t_look import *
def matof(g):
    m=clay.mat(g,(1,1,1),.6); t=m.node_tree; b=t.nodes['Principled BSDF']; c=tex(m,g+'-color.png',0); a=tex(m,g+'-arm.png',1); s=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(a.outputs[0],s.inputs[0]); nt=tex(m,g+'-normal.png',1)
    sp=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(nt.outputs[0],sp.inputs[0]); cb=t.nodes.new('ShaderNodeCombineColor'); t.links.new(sp.outputs[0],cb.inputs[0]); t.links.new(sp.outputs[1],cb.inputs[1]); cb.inputs[2].default_value=.97; nm=t.nodes.new('ShaderNodeNormalMap'); nm.uv_map='UVMap'; t.links.new(cb.outputs[0],nm.inputs[1]); t.links.new(nm.outputs[0],b.inputs['Normal'])
    x=t.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[7].default_value=TINT[g]; t.links.new(s.outputs[2],x.inputs[0]); t.links.new(c.outputs[0],x.inputs[6]); t.links.new(x.outputs[2],b.inputs['Base Color']); t.links.new(s.outputs[1],b.inputs['Roughness'])
    r=t.nodes.new('ShaderNodeMath'); r.operation='GREATER_THAN'; r.inputs[1].default_value=.9; t.links.new(sp.outputs[2],r.inputs[0]); t.links.new(r.outputs[0],b.inputs['Metallic']); return m
TINT=dict(cloth=(.10,.56,.20,1),gear=(.085,.42,.16,1))
if __name__=='__main__':
    views=args()[0].split(','); hide=(args()[1].split(',') if len(args())>1 else [])
    for g in ('cloth','gear'):
        m=matof(g)
        for n,q in take('painted_'+g).items():
            if q.type!='MESH': continue
            q.data.materials.clear(); q.data.materials.append(m); q.hide_render=n in hide
    for n in hide:
        if n in bpy.data.objects: bpy.data.objects[n].hide_render=True
    if 'gloves' not in hide:  # skin under gloves and clothes is left out, as in the game
        import bmesh; b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[f for f in b.faces if f.calc_center_median().z<1.1],context='FACES'); b.to_mesh(o.data); b.free()
    c=clay.setup((900,1100),samples=48,key=-35); w=bpy.context.scene.world.node_tree.nodes['Background'].inputs; w[0].default_value=(.55,.65,.8,1); w[1].default_value=.45
    V=dict(a1=((0,0,.9),1.0,0,2),a2=((0,0,.9),1.0,40,2),a3=((0,0,.9),1.0,180,2),h1=((0,-.05,1.68),.20,0,0),h2=((0,-.05,1.68),.20,45,5),h3=((0,-.02,1.69),.20,90,0),h4=((0,0,1.70),.19,150,15),c1=((0,-.1,1.28),.30,10,0),c2=((0,0,1.30),.33,185,5),c3=((.05,-.15,1.30),.13,15,0),l1=((0,0,.62),.42,30,0),b1=((.2,-.02,.08),.18,40,15),b2=((.2,.0,.10),.18,140,10),b3=((.2,-.02,.08),.18,-60,-40),g1=((.42,-.11,.86),.12,60,0),g2=((.42,-.11,.86),.12,-70,0),s1=((.25,0,1.25),.28,70,5),w1=((0,-.05,1.04),.18,15,5))
    for v in views: clay.shot(PICS+f'/base/f_{v}.jpg',*V[v])
