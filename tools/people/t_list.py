from common import *
for f in args():
    for n,q in take(f).items():
        print(f, n, q.type, len(q.data.polygons) if q.type=='MESH' else [ (b.name, tuple(round(v,3) for v in b.head_local)) for b in q.data.bones][:3], [u.name for u in q.data.uv_layers] if q.type=='MESH' else '', [round(v,2) for v in q.dimensions], [a.name for a in q.data.attributes if not a.name.startswith('.')] if q.type=='MESH' else '', [m.type for m in q.modifiers])
