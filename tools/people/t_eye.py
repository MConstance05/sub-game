from poses import *; import clay, eyes, register as R
load('body'); o=bpy.data.objects['body']; rig=bpy.data.objects['skeleton']; mr=next(m for m in o.modifiers if m.type=='MULTIRES'); mr.render_levels=2
im=eyes.picture(); m=clay.mat('eye',(1,1,1),.06); n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; m.node_tree.links.new(n.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs[0]); o.data.materials.append(clay.mat('c',(.42,.36,.32)))
for s in '_l','_r':
    e=eyes.eye('eye'+s,(0,0,0)); e.data.materials.append(m); b=rig.data.bones['eye'+s]; e.location=b.head_local; g=e.vertex_groups.new(name='eye'+s); g.add(range(len(e.data.vertices)),1,'REPLACE'); q=e.modifiers.new('s','ARMATURE'); q.object=rig
for s in '_l','_r':
    k=eyes.socket('k',rig.data.bones['eye'+s].head_local,1 if s=='_l' else -1); k.data.materials.append(clay.mat('k',(.45,.16,.13),.3))
clay.setup((1100,700),samples=24); B=PICS+'/base/e_'; E=rig.data.bones['eye_l'].head_local
clay.shot(B+'0.jpg',(0,-.12,E.z),.055,0,0); clay.shot(B+'1.jpg',E,.028,0,0); clay.shot(B+'2.jpg',E,.028,70,0)
pose(rig,{'lid_upper_l':(-44,0,0),'lid_lower_l':(8,0,0),'lid_upper_r':(-20,0,0),'jaw':(-10,0,0)}); clay.shot(B+'3.jpg',(0,-.12,E.z),.055,0,0); clay.shot(B+'4.jpg',(0,-.1,E.z-.02),.14,25,0)
pose(rig,{'eye_l':(0,0,20),'eye_r':(0,0,20)}); clay.shot(B+'5.jpg',(0,-.05,E.z),.15,90,0)
