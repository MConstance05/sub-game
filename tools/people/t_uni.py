from common import *; import clay
load('body'); m=clay.mat('c',(.42,.36,.32)); o=bpy.data.objects['body']; o.data.materials.append(m); next(m for m in o.modifiers if m.type=='MULTIRES').render_levels=1
for f,col in (('jersey',(.10,.35,.16)),('trousers',(.10,.11,.15)),('shirt',(.5,.5,.5))):
    if os.path.exists(WORK+'/uniform_'+f+'.blend') and f in (args()[0].split(',')):
        d=take('uniform_'+f); m2=clay.mat(f,col,.8)
        for n,q in d.items():
            if q.type!='MESH' or n in (f,f+'_0'): q.hide_render=True; continue
            q.data.materials.clear(); q.data.materials.append(m2)
clay.setup((800,1100),samples=16); B=PICS+'/base/u_'
for n,s in dict(a=((0,0,.92),1.0,0,3),b=((0,0,.92),1.0,40,3),c=((0,0,.92),1.0,90,3),d=((0,0,.92),1.0,180,3),e=((0,0,1.3),.32,20,5),f=((.3,0,1.15),.25,60,5),g=((.1,0,.75),.35,30,0),h=((.16,0,.25),.28,30,0)).items(): clay.shot(B+n+'.jpg',*s)
