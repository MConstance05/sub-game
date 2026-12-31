# t_look.py [names]: textured pictures of the skin in Blender, before it goes to the game
from poses import *; import clay, eyes
load('hair'); o=bpy.data.objects['skin']; rig=bpy.data.objects['skeleton']; T=WORK+'/textures/'
def tex(m,f,data):
    n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(T+f); n.image.colorspace_settings.name='Non-Color' if data else 'sRGB'; return n
def skinmat():
    m=clay.mat('skin',(1,1,1),.5); t=m.node_tree; b=t.nodes['Principled BSDF']; t.links.new(tex(m,'skin-color.png',0).outputs[0],b.inputs['Base Color']); nm=t.nodes.new('ShaderNodeNormalMap'); nm.uv_map='UVMap'; t.links.new(tex(m,'skin-normal.png',1).outputs[0],nm.inputs[1]); t.links.new(nm.outputs[0],b.inputs['Normal'])
    s=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(tex(m,'skin-arm.png',1).outputs[0],s.inputs[0]); t.links.new(s.outputs[1],b.inputs['Roughness']); b.inputs['Subsurface Weight'].default_value=.25; b.inputs['Subsurface Radius'].default_value=(1,.35,.2); b.inputs['Subsurface Scale'].default_value=.004; b.inputs['Specular IOR Level'].default_value=.4; return m
o.data.materials.append(skinmat())
im=eyes.picture(); em=clay.mat('eye',(1,1,1),.06); n=em.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; em.node_tree.links.new(n.outputs[0],em.node_tree.nodes['Principled BSDF'].inputs[0])
for s in '_l','_r':
    at=rig.data.bones['eye'+s].head_local; e=eyes.eye('eye'+s,at); e.data.materials.append(em); k=eyes.socket('k',at,1 if s=='_l' else -1); k.data.materials.append(clay.mat('k',(.35,.10,.08),.3))
HAIR=(.11,.068,.040)
hm=clay.mat('hair',(1,1,1),.55); t=hm.node_tree; b=t.nodes['Principled BSDF']; n=tex(hm,'hair.png',0); mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[7].default_value=(*HAIR,1); t.links.new(n.outputs[0],mx.inputs[6]); t.links.new(mx.outputs[2],b.inputs['Base Color']); t.links.new(n.outputs[1],b.inputs['Alpha'])
for q in ('hair','hair_low','brows','lashes'): bpy.data.objects[q].data.materials.append(hm)
if __name__=='__main__':
    c=clay.setup((900,1100),samples=48,key=-35); w=bpy.context.scene.world.node_tree.nodes['Background'].inputs; w[0].default_value=(.55,.65,.8,1); w[1].default_value=.35
    B=PICS+'/base/k_'; h=rig.data.bones['middle_01_l'].head_local; S=dict(a=((0,-.06,1.66),.15,0,0),b=((0,-.06,1.66),.15,40,0),c=((0,-.04,1.66),.15,90,0),d=((.03,-.13,1.67),.035,10,0),e=((.01,-.13,1.61),.045,25,0),f=(h,.10,70,10),g=(h,.10,-80,0),h=(h,.045,60,10))
    for k in (args() or S): clay.shot(B+k+'.jpg',*S[k])
