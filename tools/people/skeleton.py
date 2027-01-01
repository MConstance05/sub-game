# skeleton.py: the one skeleton of all people. Places are metres on the untouched Blender Studio man (1.69 m, facing -y, z up); body.py scales them with the figure.
# Names follow the common game mannequin (pelvis, spine_01, upperarm_l ...), so that movements made for other figures can be carried over by name.
J = {
 'root': (0,0,0), 'pelvis': (0,.010,.915), 'spine_01': (0,.022,1.000), 'spine_02': (0,.030,1.110), 'spine_03': (0,.036,1.225), 'neck_01': (0,.038,1.412), 'head': (0,-.014,1.528), 'head_end': (0,-.014,1.69),
 'jaw': (0,-.043,1.545), 'jaw_end': (0,-.137,1.478),
 'clavicle_l': (.022,-.018,1.366), 'upperarm_l': (.176,.020,1.334), 'lowerarm_l': (.303,.020,1.102), 'hand_l': (.374,-.060,.886), 
 'thigh_l': (.088,.004,.878), 'calf_l': (.136,.012,.466), 'foot_l': (.171,.058,.086), 'ball_l': (.206,-.090,.020), 'ball_end_l': (.214,-.135,.012),
 'eye_l': (.0329,-.1218,1.5737),
}
# fingers: from the centre line of each finger (t_joints.py): knuckle, middle joint, last joint, tip
F = {
 'thumb': ((.3855,-.0905,.8515),(.3700,-.1300,.8385),(.3695,-.1585,.8195),(.3659,-.1744,.8033)),
 'index': ((.4035,-.1165,.8200),(.4185,-.1495,.7795),(.4197,-.1609,.7570),(.4150,-.1717,.7460)),
 'middle': ((.4105,-.1020,.8130),(.4305,-.1285,.7575),(.4331,-.1386,.7334),(.4269,-.1468,.7218)),
 'ring': ((.4120,-.0850,.8080),(.4295,-.0998,.7545),(.4277,-.1077,.7295),(.4233,-.1180,.7174)),
 'pinky': ((.4070,-.0690,.8050),(.4205,-.0630,.7590),(.4240,-.0628,.7370),(.4224,-.0601,.7223)),
}
for f, p in F.items():
    for i in range(3): J[f'{f}_0{i+1}_l'] = p[i]
    J[f'{f}_end_l'] = p[3]
PARENT = {'pelvis':'root','spine_01':'pelvis','spine_02':'spine_01','spine_03':'spine_02','neck_01':'spine_03','head':'neck_01','jaw':'head','clavicle_l':'spine_03','upperarm_l':'clavicle_l','lowerarm_l':'upperarm_l','hand_l':'lowerarm_l',
 'thigh_l':'pelvis','calf_l':'thigh_l','foot_l':'calf_l','ball_l':'foot_l','eye_l':'head','lid_upper_l':'head','lid_lower_l':'head','upperarm_twist_l':'upperarm_l','lowerarm_twist_l':'lowerarm_l'}
for f in F:
    for i in range(3): PARENT[f'{f}_0{i+1}_l'] = f'{f}_0{i}_l' if i else 'hand_l'
TAIL = {'pelvis':'spine_01','spine_01':'spine_02','spine_02':'spine_03','spine_03':'neck_01','neck_01':'head','head':'head_end','jaw':'jaw_end','clavicle_l':'upperarm_l','upperarm_l':'lowerarm_l','lowerarm_l':'hand_l','hand_l':'middle_01_l','thigh_l':'calf_l','calf_l':'foot_l','foot_l':'ball_l','ball_l':'ball_end_l'}
for f in F:
    for i in range(3): TAIL[f'{f}_0{i+1}_l'] = f'{f}_0{i+2}_l' if i < 2 else f'{f}_end_l'
def right(n): return n[:-2] + '_r' if n.endswith('_l') else n
