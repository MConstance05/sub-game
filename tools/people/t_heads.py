from common import *; import clay, mh
load('body'); o=bpy.data.objects['body']; mr=next(m for m in o.modifiers if m.type=='MULTIRES'); mr.render_levels=2; m=clay.mat('c',(.42,.42,.42)); o.data.materials.append(m)
v,vt,f,ft,grp=mh.man(); F=[q for q,g in zip(f,grp) if g=='body']; me=bpy.data.meshes.new('mh'); me.from_pydata(v.tolist(),[],F); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.materials.append(m); h=link(bpy.data.objects.new('mh',me)); q=h.modifiers.new('s','SUBSURF'); q.render_levels=2
idx=sorted({i for a,g in zip(f,grp) if g=='joint-l-eye' for i in a}); e=v[idx].mean(0); print('mh eye',e, 'top',v[[i for a in F for i in a]].max(0))
el=bpy.data.objects['skeleton'].data.bones['eye_l'].head_local; print('bs eye',el)
c=clay.setup((1300,1500),key=-40,samples=12); c.data.type='ORTHO'; c.data.ortho_scale=.30; s=bpy.context.scene; s.render.image_settings.file_format='JPEG'
for n,ob,ey in (('bs',o,el),('mh',h,Vector(e))):
    o.hide_render=ob is not o; h.hide_render=ob is not h
    for k,l,r in (('front',(0,-2,ey.z),(math.pi/2,0,0)),('side',(2,ey.y+.08,ey.z),(math.pi/2,0,math.pi/2))):
        c.location=l; c.rotation_euler=r; s.render.filepath=PICS+f'/base/q_{n}_{k}.jpg'; bpy.ops.render.render(write_still=True)
