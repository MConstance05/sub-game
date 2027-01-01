from common import *
empty()
with bpy.data.libraries.load(BUNDLE) as (a,b): b.objects=['GEO-body_male_realistic']
o=link(b.objects[0])
for k in o.modifiers: k.levels=k.total_levels if False else 1
apply(o); bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world=Matrix(); o.data.transform(Matrix.Translation((2.2643,0,0))); co=verts(o,False); E=edges(o); n=len(co)
print('size',co.min(0),co.max(0), 'sym', abs(co[:,0].max()+co[:,0].min()))
# finger tips of its left hand: local farthest from the wrist
w=np.array([.36,-.03,.95]); hand=(co[:,0]>.33)&(co[:,2]<1.0)
s=np.argmin(np.linalg.norm(co-w,axis=1)); d=geodesic(n,E,co,s); idx=np.where(hand&np.isfinite(d))[0]
near=[[] for _ in range(n)]
for a_,b_ in E: near[a_].append(b_); near[b_].append(a_)
tips=[]
for i in idx[np.argsort(-d[idx])]:
    if all(np.linalg.norm(co[i]-co[t])>.02 for t in tips): 
        seen={i}; fr=[i]
        for _ in range(9): fr=[q for f in fr for q in near[f] if q not in seen and not seen.add(q)]
        if d[i]>=max(d[list(seen)])-1e-9: tips.append(i)
    if len(tips)==5: break
for t in tips:
    g=geodesic(n,E,co,t,.13); print('tip',t,co[t].round(4))
    for r in np.arange(.006,.12,.006):
        q=(abs(g-r)<.003)
        # only the ring that hangs together with the finger
        c=co[q].mean(0); print('  %.3f'%r,c.round(4),'wide %.3f'%np.linalg.norm(co[q]-c,axis=1).max())
