from common import *
load('body'); o=bpy.data.objects['body']; me=o.data; print('groups',len(o.vertex_groups),'uv',[u.name for u in me.uv_layers],[ (m.name,m.type) for m in o.modifiers])
uv=np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); co=verts(o,False)
T={}
for p in me.polygons:
    q=uv[list(p.loop_indices)]; c=q.mean(0); T.setdefault((int(c[0]),int(c[1])),[]).append((p,q))
S=300
im=np.zeros((S*3,S*9,3),np.float32)
for k,v in sorted(T.items()):
    c=np.array([co[list(p.vertices)].mean(0) for p,_ in v]); a3=sum(p.area for p,_ in v); a2=sum(abs(sum(q[i][0]*q[(i+1)%len(q)][1]-q[(i+1)%len(q)][0]*q[i][1] for i in range(len(q))))/2 for _,q in v)
    print(k,len(v),'centre',c.mean(0).round(2),'min',c.min(0).round(2),'max',c.max(0).round(2),'cover',round(a2,2),'px/mm at 2048',round((a2/a3)**.5*2048/1000,2))
    for p,q in v:
        for i in range(len(q)):
            a,b=q[i],q[(i+1)%len(q)]
            for t in np.linspace(0,1,24): x=a*(1-t)+b*t; im[min(S*3-1,int(x[1]*S)),min(S*9-1,int(x[0]*S))]=1
im[::S]=(1,0,0); im[:,::S]=(1,0,0)
I=bpy.data.images.new('u',S*9,S*3); I.pixels=np.dstack([im,np.ones(im.shape[:2])]).ravel(); I.filepath_raw=PICS+'/base/uv.png'; I.file_format='PNG'; I.save()
