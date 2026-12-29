# poses.py: test poses for joints and hands. Turns in degrees about the bone's own axes (x bends), on the skeleton of skeleton.py
from common import *
FING = ('index', 'middle', 'ring', 'pinky')
def curl(s, a, th=(0, 0, 0), only=FING, spread=0):
    o = {}
    for i, f in enumerate(only):
        for k in range(3): o[f'{f}_0{k+1}_{s}'] = (a[k], 0, (spread * (1.5 - i)) if k == 0 else 0)
    for k in range(3): o[f'thumb_0{k+1}_{s}'] = th[k] if isinstance(th[k], tuple) else (th[k], 0, 0)
    return o
RIG = None
def pose(rig, p):
    for b in rig.pose.bones: b.rotation_mode = 'XYZ'; b.rotation_euler = (0, 0, 0); b.location = (0, 0, 0)
    for n, r in p.items():
        q = rig.pose.bones[n]; q.rotation_euler = [math.radians(v) for v in r]
    bpy.context.view_layer.update()
def world(rig, n, axis, deg):  # turns a bone about an axis of the room, on top of its pose
    b = rig.pose.bones[n]; h = b.head.copy(); b.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h) @ b.matrix; bpy.context.view_layer.update()
