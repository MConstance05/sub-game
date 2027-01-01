# t_gear.py <file> <views>: equipment on the figure, flat colours by paint
from common import *; import clay, solid as s
sys.argv_=args(); files=args()[0].split(','); views=args()[1].split(',') if len(args())>1 else []; hide=args()[2].split(',') if len(args())>2 else []
load('hair'); sk=bpy.data.objects['skin']; sk.data.materials.append(clay.mat('skin',(.55,.36,.27),.5))
for n in ('hair','hair_low','brows','lashes'): bpy.data.objects[n].hide_render=True
COL=dict(jersey=(.05,.30,.11),rib=(.04,.26,.09),trousers=(.035,.04,.07),shirt=(.5,.5,.5),vest=(.05,.28,.10),webbing=(.10,.10,.08),reflective=(.75,.75,.72),shell=(.04,.28,.10),liner=(.22,.17,.10),cup=(.62,.52,.33),rubber=(.02,.02,.02),foam=(.015,.015,.015),metal=(.5,.5,.5),lens=(.03,.03,.035),elastic=(.03,.03,.03),glove=(.25,.18,.10),gloveknit=(.1,.12,.08),boot=(.02,.02,.02),sole=(.03,.03,.03),lace=(.02,.02,.02),plastic=(.03,.03,.03),label=(.7,.7,.7),zip=(.03,.03,.03),red=(.5,.02,.02),leather=(.05,.04,.03))
M=[clay.mat(n,COL.get(n,(.4,.4,.4)),.1 if n=='lens' else .3 if n in('metal','cup','shell') else .7) for n in s.PAINT_ORDER]
for f in files:
    for n,q in take(f).items():
        if q.type!='MESH' or n.endswith('_0') or n in hide or n in ('jersey','trousers','vest_hi','gloves_hi'): q.hide_render=True; continue
        q.data.materials.clear()
        a=q.data.attributes.get('paint')
        if a: [q.data.materials.append(m) for m in M]; v=np.empty(len(q.data.polygons),np.int32); a.data.foreach_get('value',v); q.data.polygons.foreach_set('material_index',v)
        else: q.data.materials.append(M[s.PAINT_ORDER.index('trousers' if n.startswith('tr') else 'jersey')])
c=clay.setup((800,900),samples=24,key=-35); w=bpy.context.scene.world.node_tree.nodes['Background'].inputs; w[0].default_value=(.55,.65,.8,1); w[1].default_value=.35
S=dict(h1=((0,-.05,1.69),.19,0,0),h2=((0,-.05,1.69),.19,45,5),h3=((0,-.02,1.69),.19,90,0),h4=((0,0,1.70),.19,150,15),h5=((0,0,1.72),.17,20,60),h6=((.03,-.13,1.62),.07,50,-5),v1=((0,0,1.28),.40,0,0),v2=((0,0,1.28),.40,45,5),v3=((0,0,1.28),.40,90,0),v4=((0,0,1.28),.40,180,5),v5=((.06,-.1,1.33),.16,15,0),w1=((0,0,1.02),.22,20,5),b1=((.2,-.02,.09),.20,50,15),b2=((.2,-.02,.09),.20,-20,10),b3=((.2,-.02,.05),.17,0,-50),b4=((.2,-.02,.09),.2,140,15),g1=((.42,-.11,.86),.13,60,0),g2=((.42,-.11,.86),.13,-70,0),a1=((0,0,.9),1.0,0,2),a2=((0,0,.9),1.0,40,2),a3=((0,0,.9),1.0,180,2))
for v in views: clay.shot(PICS+f'/base/g_{v}.jpg',*S[v])
