from poses import *; import clay
load('body'); o=bpy.data.objects['body']; rig=bpy.data.objects['skeleton']; clay.setup((800,900),samples=12); o.data.materials.append(clay.mat('c',(.42,.42,.42)))
next(m for m in o.modifiers if m.type=='MULTIRES').render_levels=1
out=PICS+'/base/p_'
def shot(n,b,r,az,el): clay.shot(out+n+'.jpg',(rig.pose.bones[b].head if isinstance(b,str) else b),r,az,el)
pose(rig,{}); 
pose(rig,curl('l',(80,95,60),(20,30,50))); shot('a_fist1','middle_01_l',.11,90,0); shot('a_fist2','middle_01_l',.11,-60,0); shot('a_fist3','middle_01_l',.11,20,0)
pose(rig,curl('l',(20,25,15),(5,10,10))); shot('b_relax','middle_01_l',.12,60,0)
pose(rig,{'lowerarm_l':(90,0,0)}); shot('c_elbow','lowerarm_l',.3,60,5)
pose(rig,{}); world(rig,'clavicle_l','Y',-22); world(rig,'upperarm_l','Y',-85); shot('d_up','upperarm_l',.35,0,5); shot('d_up2','upperarm_l',.35,150,5)
pose(rig,{}); world(rig,'upperarm_l','Y',30); shot('d_down','upperarm_l',.35,0,5)
pose(rig,{'thigh_l':(-80,0,0),'calf_l':(90,0,0)}); shot('e_knee','calf_l',.5,60,5)
pose(rig,{'lid_upper_l':(20,0,0),'lid_upper_r':(20,0,0)}); shot('f_lid','eye_l',.05,0,0)
pose(rig,{'lid_upper_l':(-30,0,0)}); shot('f_lid2','eye_l',.05,0,0)
pose(rig,{'head':(0,50,0)}); shot('g_head','neck_01',.25,0,0)

pose(rig,{'thumb_01_l':(35,0,0)}); shot('h_th1','middle_01_l',.11,-20,0); pose(rig,{'thumb_01_l':(0,0,35)}); shot('h_th2','middle_01_l',.11,-20,0);pose(rig,{'thumb_01_l':(0,35,0)}); shot('h_th3','middle_01_l',.11,-20,0); pose(rig,{}); shot('h_th0','middle_01_l',.11,-20,0)
pose(rig,{'thumb_02_l':(50,0,0),'thumb_03_l':(50,0,0)}); shot('h_th4','middle_01_l',.11,-20,0)
