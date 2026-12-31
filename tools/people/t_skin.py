from common import *; import clay, register as R, time
load('body'); o=bpy.data.objects['body']; eye=bpy.data.objects['skeleton'].data.bones['eye_l'].head_local.copy()
for m in list(o.modifiers):
    if m.type!='MULTIRES': o.modifiers.remove(m)
    else: m.levels=2; m.render_levels=2
apply(o); co=verts(o,False); F=[list(p.vertices) for p in o.data.polygons]; s=R.Skin(co,F,eye); k=np.where(co[:,2]>1.45)[0]; t=time.time(); uv,d=s.places(co[k]); print(len(k),'points',time.time()-t,'s; off by mm',np.percentile(d,[50,90,99,100])*1e3)
c=np.ones((len(co),4)); c[:,:3]=.6; c[k,:3]=R.sample(R.picture(R.SKIN),uv); a=o.data.color_attributes.new('skin','BYTE_COLOR','POINT'); a.data.foreach_set('color_srgb',c.ravel()); o.data.polygons.foreach_set('use_smooth',[True]*len(F))
m=clay.mat('skin',(1,1,1),.5); n=m.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name='skin'; m.node_tree.links.new(n.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs[0]); o.data.materials.clear(); o.data.materials.append(m)
clay.setup((800,1000),samples=16)
for n,az in (('0',0),('1',40),('2',90),('3',180)): clay.shot(PICS+f'/base/s_{n}.jpg',(0,-.05,1.67),.16,az,0)
