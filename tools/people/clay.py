# clay.py: fast clay pictures of objects. shot(path, target, radius, az, el)
import bpy, math
from mathutils import Vector
def setup(res=(900,1100), key=-55, samples=24, bg=(0.02,0.025,0.03)):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=True
    p=bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    s.cycles.device='GPU'; s.render.resolution_x,s.render.resolution_y=res; s.view_settings.view_transform='Standard'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*bg,1); w.node_tree.nodes['Background'].inputs[1].default_value=1
    for (az,el,e,size) in ((key,35,4.2,3),(60,15,0.9,20),(180,40,2.2,8)):
        l=bpy.data.lights.new('l','SUN'); l.energy=e; l.angle=math.radians(size); o=bpy.data.objects.new('l',l); s.collection.objects.link(o)
        d=dir_(az,el); o.rotation_euler=(d).to_track_quat('Z','Y').to_euler()
    c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); s.collection.objects.link(o); s.camera=o; return o
def dir_(az,el): # az 0: seen from the front (-y), 90 from its left (+x)
    a,e=math.radians(az),math.radians(el); return Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
def shot(path,to,r,az,el,lens=85):
    s=bpy.context.scene; o=s.camera; o.data.lens=lens; o.data.sensor_fit='VERTICAL'; o.data.sensor_height=36; f=2*math.atan(18/lens); d=r/math.sin(f/2); v=dir_(az,el); o.location=Vector(to)+v*d; o.rotation_euler=v.to_track_quat('Z','Y').to_euler(); o.data.clip_start=0.01; s.render.image_settings.file_format='JPEG'; s.render.filepath=path; bpy.ops.render.render(write_still=True)
def mat(name,c,rough=0.55):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=rough; return m
