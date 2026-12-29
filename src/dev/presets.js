// From where each kind of model is looked at when it is reviewed. Shared by the viewer (inspect.js), by the tool that takes the pictures
// (look.mjs) and by the tests, so nothing here touches the page or three.js.
//
// A shot: { name, az, el }              all of it. az: degrees round from the bow, 90 is starboard. el: degrees up
//         { ..., at: [x, y, z], r }     a part of it. at: a place in the box round the model, from -1 to 1 (starboard, up, aft). r: how much is seen round it, as a part of half its length
//         { ..., spot: [x, y, z], r }   the same in metres of the model itself, for places that are known exactly
//         { ..., joint: 'hand_r', r }   round a joint, wherever the pose has taken it. r in metres
//         { ..., with: {...} }          other settings of the viewer for this picture only (params.js)

export const ANGLES = {
  front: [0, 4], rear: [180, 4], right: [90, 4], left: [-90, 4], top: [90, 88], under: [60, -50], bottom: [90, -88], bow34: [42, 14], stern34: [142, 16], port34: [-42, 14], portstern34: [-142, 16], low: [65, 1], high: [50, 48], below34: [42, -28],
};
const all = (...names) => names.map((name) => ({ name, az: ANGLES[name][0], el: ANGLES[name][1] }));
const near = (name, az, el, at, r, o) => ({ name, az, el, at, r, ...o });
const joint = (name, az, el, joint, r, o) => ({ name, az, el, joint, r, ...o });
const again = (name, az, el, o) => ({ name, az, el, with: o });

const hullShots = [
  near('bow', 38, 8, [0, 0, -0.88], 0.15), near('stern', 145, 10, [0, 0, 0.88], 0.15), near('underneath aft', 150, -24, [0, -0.7, 0.86], 0.15),
];
const BARE_HEAD = { with: { set: { helmet: 0 } } };
export const SETS = {
  submarine: [...all('bow34', 'stern34', 'left', 'top', 'front', 'rear', 'below34'), ...hullShots, near('sail', 48, 14, [0, 0.55, -0.3], 0.18), near('missile deck', 60, 42, [0, 0.4, 0.05], 0.2)],
  ship: [
    ...all('bow34', 'stern34', 'left', 'right', 'front', 'rear', 'top', 'below34'), ...hullShots,
    near('superstructure', 50, 16, [0, 0.1, -0.1], 0.24), near('superstructure aft', 140, 18, [0, 0.1, 0.15], 0.24), near('deck forward', 35, 38, [0, -0.35, -0.6], 0.16), near('deck aft', 145, 38, [0, -0.35, 0.65], 0.16),
    { name: 'waterline', az: 70, el: 2, spot: [0, 1, 0], at: [0, 0, -0.3], r: 0.18 }, near('hull below', 65, -18, [0, -0.85, 0], 0.4),
    again('at sea', 42, 9, { scene: 'sea' }), again('at sea aft', 145, 14, { scene: 'sea' }),
  ],
  aircraft: [
    ...all('bow34', 'stern34', 'left', 'front', 'rear', 'top', 'bottom', 'below34'),
    near('nose', 40, 12, [0, 0, -0.75], 0.28), near('cockpit', 60, 26, [0, 0.2, -0.5], 0.22), near('tail', 145, 16, [0, 0.2, 0.75], 0.34), near('belly', 60, -45, [0, -0.3, 0], 0.4), near('wing root', 75, 30, [0.3, 0, 0], 0.3),
    again('in the air', 42, 14, { scene: 'sea' }),
  ],
  weapon: [...all('bow34', 'stern34', 'left', 'top', 'front', 'rear'), near('nose', 40, 10, [0, 0, -0.8], 0.25), near('middle', 60, 18, [0, 0, 0], 0.3), near('tail', 142, 14, [0, 0, 0.8], 0.25), again('at work', 45, 12, { scene: 'sea' })],
  equipment: [...all('bow34', 'stern34', 'left', 'front', 'top', 'under'), near('upper part', 45, 20, [0, 0.55, 0], 0.5), near('lower part', 45, 5, [0, -0.55, 0], 0.5)],
  character: [
    ...all('front', 'left', 'rear').map((s) => ({ ...s, el: 2 })), { name: 'three quarter', az: 38, el: 6 },
    joint('face', 0, 0, 'head', 0.17), joint('face three quarter', 38, 4, 'head', 0.17), joint('face side', 90, 0, 'head', 0.17), joint('head behind', 160, 12, 'head', 0.19),
    joint('right hand', 60, 5, 'hand_r', 0.13), joint('left hand', -60, 5, 'hand_l', 0.13), joint('chest and clothing', 25, 6, 'chest', 0.34), joint('hips and belt', 30, 0, 'root', 0.3), joint('boots', 40, 14, 'foot_r', 0.24),
    joint('shoulder raised', 35, 8, 'arm_r', 0.28, { with: { state: 'reach', t: 1 } }), joint('elbow bent', 60, 5, 'fore_r', 0.22, { with: { state: 'hips', t: 1 } }), joint('knee bent', 60, 4, 'shin_r', 0.3, { with: { state: 'kneel', t: 1 } }), { name: 'crouched', az: 40, el: 6, with: { state: 'squat', t: 1 } },
    joint('skin', 50, 4, 'head', 0.07, { with: { light: 'rake' } }), joint('face lit from the side', 20, 0, 'head', 0.17, { with: { light: 'rake', bg: '23282d' } }), { name: 'lit from the side', az: 30, el: 4, with: { light: 'rake', bg: 'c9d2d8' } },
    { name: 'running', az: 90, el: 3, with: { state: 'run', t: 0.7 } }, { name: 'walking', az: 60, el: 4, with: { state: 'walk', t: 0.6 } },
  ],
  human: [ // a person with a real face and hands. First bare, then in cloth, then with everything on: gear hides faults
    ...all('front', 'rear', 'left', 'right').map((s) => ({ ...s, el: 2 })), { name: 'three quarter', az: 38, el: 6 }, { name: 'three quarter left', az: -38, el: 6 }, { name: 'three quarter behind', az: 142, el: 8 }, { name: 'from above', az: 20, el: 70 },
    joint('face', 0, 0, 'head', 0.16), joint('face three quarter', 38, 3, 'head', 0.16), joint('face side', 90, 0, 'head', 0.16), joint('head behind', 160, 10, 'head', 0.18), joint('eyes', 8, 0, 'eye_r', 0.045), joint('ear', 90, 0, 'head', 0.07, BARE_HEAD), joint('hair', 40, 35, 'head', 0.16, BARE_HEAD), joint('bare face', 0, 0, 'head', 0.16, BARE_HEAD), joint('bare face three quarter', -38, 3, 'head', 0.16, BARE_HEAD), joint('bare face side', -90, 0, 'head', 0.16, BARE_HEAD), joint('neck and collar', 25, 5, 'neck_01', 0.14, BARE_HEAD),
    joint('shoulder', 50, 12, 'upperarm_r', 0.2), joint('chest', 12, 4, 'spine_03', 0.27), joint('back', 180, 6, 'spine_03', 0.27), joint('belt', 25, 0, 'pelvis', 0.2), joint('right hand', 75, 5, 'middle_01_r', 0.11), joint('left hand', -75, 5, 'middle_01_l', 0.11), joint('bare right hand', 75, 5, 'middle_01_r', 0.11, { with: { set: { gloves: 0 } } }), joint('bare left palm', 90, 10, 'middle_01_l', 0.11, { with: { set: { gloves: 0, test: 3, much: 0.8 } } }), joint('knees', 35, 3, 'calf_r', 0.26), joint('boots', 40, 14, 'foot_r', 0.2),
    joint('helmet', 130, 20, 'head', 0.19), joint('headset', 75, 2, 'head', 0.15), joint('radio', 35, 6, 'on radio', 0.12),
    joint('elbow bent', 60, 5, 'lowerarm_r', 0.2, { with: { set: { test: 3 } } }), joint('arm raised', 25, 5, 'upperarm_r', 0.3, { with: { set: { test: 1 } } }), joint('knee bent', 70, 4, 'calf_r', 0.3, { with: { set: { test: 6 } } }), joint('fist', 60, 5, 'middle_01_r', 0.1, { with: { set: { fist: 1 } } }),
    { name: 'kneeling at work', az: 50, el: 8, with: { state: 'work', t: 1.2 } }, { name: 'walking', az: 75, el: 3, with: { state: 'walk', t: 0.6 } }, { name: 'thumbs up', az: 30, el: 4, with: { state: 'thumbs_up', t: 1.6 } }, { name: 'lit from the side', az: 30, el: 4, with: { light: 'rake', bg: 'c9d2d8' } }, { name: 'uniform', az: 30, el: 4, with: { set: { set_: 1 } } }, { name: 'shirt and trousers', az: 30, el: 4, with: { set: { set_: 2 } } },
  ],
  marine: [
    ...all('left', 'right', 'front', 'top', 'bottom', 'bow34', 'stern34', 'below34').map((s) => (s.name === 'left' || s.name === 'right' ? { ...s, el: 0 } : s)),
    near('face', 0, 0, [0, 0, -0.85], 0.16), near('face three quarter', 38, 6, [0, 0, -0.78], 0.26), near('face side', 90, 0, [0, 0, -0.75], 0.26), near('mouth from below', 25, -35, [0, -0.1, -0.78], 0.24),
    near('back fin', 75, 14, [0, 0.45, 0], 0.3), near('side fin', 60, 25, [0.35, -0.1, -0.3], 0.34), near('tail', 100, 6, [0, 0, 0.82], 0.28), near('tail root', 140, 18, [0, 0, 0.62], 0.24), near('belly', 80, -50, [0, -0.3, -0.1], 0.45),
    near('skin', 80, 12, [0, 0.1, -0.35], 0.1, { with: { light: 'rake' } }), { name: 'lit from the side', az: 55, el: 6, with: { light: 'rake', bg: 'c9d2d8' } }, { name: 'dark behind', az: -60, el: 4, with: { bg: '182630' } },
    ...[0.25, 0.5, 0.75, 1].map((t, i) => again(`swimming ${i + 1}`, 90, 80, { t: 1 + t })),
    again('in the sea', 50, 6, { scene: 'sea' }), again('in the sea, front', 12, 2, { scene: 'sea' }),
  ],
  scenery: [again('ahead', 0, 12, { scene: 'sea' }), again('right side', 90, 12, { scene: 'sea' }), again('high up', 45, 50, { scene: 'sea' })],
};
// The same model in every way of looking at its making
export const TECH = ['clay', 'form', 'wire', 'normals', 'faces', 'uv', 'colour', 'roughness', 'metalness', 'relief', 'silhouette'].map((mode) => ({ name: mode, az: 42, el: 14, with: { mode } }));
// The shape by itself, before any skin or paint: clay without its fine relief, light from the side, dark behind. For a living thing also its face and joints
const SHAPED = { human: ['bare face', 'bare face three quarter', 'bare face side', 'ear', 'eyes', 'bare right hand', 'bare left palm', 'shirt and trousers', 'uniform'], marine: ['face', 'face three quarter', 'face side', 'mouth from below', 'tail', 'tail root'], character: ['face', 'face three quarter', 'face side', 'head behind', 'right hand', 'chest and clothing', 'elbow bent', 'knee bent'], ship: ['bow', 'stern'], submarine: ['bow', 'stern', 'sail'], aircraft: ['nose', 'cockpit', 'tail', 'wing root'], weapon: ['nose', 'tail'] };
const BARE = { mode: 'form', light: 'rake', bg: '23282d' };
const QUICK = all('bow34', 'stern34', 'left', 'top');

const clean = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const shotId = clean;
// The pictures for a review. set: 'review' (all of its kind, and its own places), 'parts', 'shape' (clay in slanting light), 'tech', 'quick', 'turn' (all the way round), or names of shots and az:el pairs with commas between
export function shotsFor({ kind, spots = [] }, set = 'review') {
  const own = new Set(spots.map((q) => clean(q.name))), whole = [...(SETS[kind] ?? SETS.equipment).filter((q) => !own.has(clean(q.name))), ...spots]; // a place of the model itself replaces the general one of that name
  if (set === 'review') return whole; if (set === 'tech') return TECH; if (set === 'quick') return QUICK;
  if (set === 'shape') return [...all('left', 'front', 'top', 'bow34', 'stern34', 'below34'), ...(SHAPED[kind] ?? []).map((n) => findShot({ kind, spots }, n))].map((s) => ({ ...s, with: { ...s.with, ...BARE } }));
  if (set === 'parts') return whole.filter((s) => s.at || s.spot || s.joint); if (set === 'turn') return Array.from({ length: 12 }, (_, i) => ({ name: `round ${String(i * 30).padStart(3, '0')}`, az: i * 30, el: 10 }));
  return set.split(',').map((n) => findShot({ kind, spots }, n.trim()) ?? (() => { throw new Error(`No view called ${n}. There are: ${[...Object.keys(ANGLES), ...whole.map((s) => clean(s.name))].filter((v, i, a) => a.indexOf(v) === i).join(', ')}`); })());
}
export function findShot({ kind, spots = [] }, name) {
  const id = clean(name); if (/^-?[\d.]+:-?[\d.]+$/.test(name)) { const [az, el] = name.split(':').map(Number); return { name: `az${az}el${el}`, az, el }; }
  return spots.find((s) => clean(s.name) === id) ?? (SETS[kind] ?? SETS.equipment).find((s) => clean(s.name) === id) ?? (ANGLES[id] ? { name: id, az: ANGLES[id][0], el: ANGLES[id][1] } : null) ?? TECH.find((s) => s.name === id) ?? null;
}
