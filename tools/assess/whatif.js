// Runs in the page, before tools/perf/page/scenario.js (see whatif.mjs): what each part of the picture costs, found by leaving it out for one picture and putting it back.
// Nothing of the game is changed for good. Each entry: [name, function that leaves it out and gives back the function that puts it back]
window.__whatif = ({ stage, R, THREE }) => {
  const S = stage.scene, cam = stage.camera, box = new THREE.Box3(), ball = new THREE.Sphere(), v = new THREE.Vector3(), size = R.getDrawingBufferSize(new THREE.Vector2());
  const hide = (list) => { const l = list.filter((o) => o.visible); l.forEach((o) => { o.visible = false; }); return () => l.forEach((o) => { o.visible = true; }); };
  // Leaves out some of the pictures that are drawn before the one on the screen. What they made last time stays in use
  const skip = (which) => () => { const own = R.render; let scenes = 0; R.render = function (scene, camera) { const t = R.getRenderTarget(); if (which(t, scene, scene === S ? ++scenes : 0)) return undefined; return own.call(this, scene, camera); }; return () => { R.render = own; }; };
  const twice = () => { let n = 0; const own = R.render; R.render = (s) => { if (s === S) n++; }; try { stage.render(); } finally { R.render = own; } return n > 1; };
  const meshes = (root) => { const l = []; root.traverseVisible((o) => { if (o.isMesh || o.isPoints || o.isSprite) l.push(o); }); return l; };
  const bounds = (o) => { const g = o.geometry; if (!g) return null; if (!g.boundingSphere) g.computeBoundingSphere(); return ball.copy(o.isInstancedMesh && o.boundingSphere ? o.boundingSphere : g.boundingSphere).applyMatrix4(o.matrixWorld); };
  const dots = (o) => { const b = bounds(o); if (!b || !Number.isFinite(b.radius)) return Infinity; const d = Math.max(0.1, b.center.distanceTo(cam.position) - b.radius); return (2 * b.radius * size.y) / (2 * Math.tan((cam.fov * Math.PI) / 360) * d); };
  const things = () => [...stage.objects.values()].filter((o) => o.visible).flatMap(meshes);
  const floor = () => meshes(stage.seabed), top = (o) => { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); return box.copy(o.boundingBox).applyMatrix4(o.matrixWorld).max.y; } return box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).max.y; };
  const frozen = () => { S.updateMatrixWorld(); const was = S.matrixWorldAutoUpdate; S.matrixWorldAutoUpdate = false; return () => { S.matrixWorldAutoUpdate = was; }; };
  const groups = [
    // The pictures drawn before (light in the sea, shafts, shadows, shade on the deck) are not here: time stands still between two turns, so they are not drawn again. `npm run perf -- render --passes` times those
    ...(twice() ? [['ships in the mirror of the sea', skip((t, s, n) => s === S && n === 1)]] : []),
    ['floor: all of it', () => hide([stage.seabed])],
    ['floor: what lies wholly below 25 m', () => hide(floor().filter((o) => top(o) < -25))],
    ['floor: what lies wholly below 70 m', () => hide(floor().filter((o) => top(o) < -70))],
    ['floor: stones and boulders', () => hide(floor().filter((o) => o.isInstancedMesh))],
    ['floor: beyond 1,200 m', () => hide(floor().filter((o) => { const b = bounds(o); return b && b.center.distanceTo(cam.position) - b.radius > 1200; }))],
    ['things smaller than 2 dots', () => hide(things().filter((o) => dots(o) < 2))],
    ['things smaller than 4 dots', () => hide(things().filter((o) => dots(o) < 4))],
    ['things smaller than 8 dots', () => hide(things().filter((o) => dots(o) < 8))],
    ['particles (points)', () => hide(meshes(S).filter((o) => o.isPoints))],
    ['wakes, bow waves, foam (order 5 to 5.3)', () => hide(meshes(S).filter((o) => o.renderOrder > 5 && o.renderOrder < 5.4))],
    ['smoke, fire and other late things (order above 5.4)', () => hide(meshes(S).filter((o) => o.renderOrder >= 5.4))],
    ['the sea', () => hide([stage.ocean])],
    ['places worked out again (matrices)', frozen],
    // A see-through material with two sides is drawn twice by three.js, back and then front, and marked as changed each time: so its program is looked up again for every such thing in every picture
    ['two turns for see-through two-sided things', () => { const l = new Set(); S.traverseVisible((o) => { for (const m of o.material ? [].concat(o.material) : []) if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) l.add(m); }); l.forEach((m) => { m.forceSinglePass = true; }); return () => l.forEach((m) => { m.forceSinglePass = false; }); }],
    ['sorting of what is drawn', () => { R.sortObjects = false; return () => { R.sortObjects = true; }; }],
  ];
  return groups;
};
// What is sent to the card in a frame, by what it belongs to. Asked just before a picture, from the marks three.js itself goes by
window.__sends = ({ stage }) => {
  const seen = new WeakMap(), out = new Map(); let frames = 0; const add = (name, n) => out.set(name, (out.get(name) ?? 0) + n);
  const look = () => { frames++; stage.scene.traverseVisible((o) => { const g = o.geometry; if (!g) return; const l = Object.entries(g.attributes); if (o.isInstancedMesh) { l.push(['instanceMatrix', o.instanceMatrix]); if (o.instanceColor) l.push(['instanceColor', o.instanceColor]); }
    for (const [k, a0] of l) { const a = a0.isInterleavedBufferAttribute ? a0.data : a0, was = seen.get(a), ver = a.version; if (was === ver) continue; seen.set(a, ver); if (was === undefined) continue; const each = a.array.BYTES_PER_ELEMENT, n = a.updateRanges.length ? a.updateRanges.reduce((s, r) => s + r.count, 0) : a.array.length; add(`${o.name || o.type} ${Object.keys(g.attributes).join('+').slice(0, 60)} (order ${o.renderOrder}, ${a.array.length * each >> 10} KB in all)`, n * each); } }); };
  return { look, give: () => ({ frames, list: [...out].map(([k, n]) => [k, n / 1024 / frames]).sort((a, b) => b[1] - a[1]) }) };
};
// Which materials three.js works out a program for again in the middle of play, how often, and why: see-through with two sides (drawn back and then front, and marked as changed each time),
// or shared by things that need different programs (drawn many at once or one by one, with or without colours of their own), so that it swings to and fro
window.__again = ({ stage }) => {
  const seen = new Map(), n = new Map(); let frames = 0;
  const kind = (o) => [o.isInstancedMesh ? 'many at once' : 'one by one', o.instanceColor && 'colour for each', o.geometry.attributes.color && 'colours of corners ' + o.geometry.attributes.color.itemSize, o.geometry.attributes.tangent && 'tangents', o.geometry.morphAttributes.position && 'morphs', o.isSkinnedMesh && 'bones', o.receiveShadow && 'takes shadows'].filter(Boolean).join(', ');
  const look = () => { frames++; stage.scene.traverseVisible((o) => { if (!o.geometry) return; for (const m of o.material ? [].concat(o.material) : []) { let e = seen.get(m); if (!e) { const own = m.customProgramCacheKey; seen.set(m, (e = { kinds: new Set(), names: new Set(), two: m.transparent && m.side === 2 && !m.forceSinglePass, name: `${m.type} ${m.name || (own.call(m) + '').replace(/\s+/g, ' ').slice(0, 40)}` })); m.customProgramCacheKey = function () { n.set(m, (n.get(m) ?? 0) + 1); return own.call(m); }; } e.kinds.add(kind(o)); if (e.names.size < 6) e.names.add(o.name || o.parent?.name || '-'); } }); };
  return { look, give: () => ({ frames, materials: seen.size, list: [...n].map(([m, v]) => { const e = seen.get(m); return [`${e.name} ${m.color ? '#' + m.color.getHexString() : ''} | ${e.two ? 'see-through, two sides | ' : ''}${[...e.kinds].join(' / ')} | on: ${[...e.names].join(', ')}`, v / frames]; }).sort((x, y) => y[1] - x[1]) }) };
};
// How much of the picture changes when something is left out: the share of the points that differ by more than `step` of 255 in any colour, and the largest difference
window.__differ = (args, step = 3) => {
  const { stage, R } = args, gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, take = () => { stage.render(); const a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const tell = (a, b) => { let n = 0, most = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > step) n++; if (d > most) most = d; } return [(100 * n) / (w * h), most]; };
  take(); const one = take(), out = [['(nothing: the same picture twice)', ...tell(one, take())]]; for (const [name, leave] of window.__whatif(args)) { const back = leave(), b = take(); back(); out.push([name, ...tell(one, b)]); } return out;
};
// How the processor's time in a frame divides over the parts of the game. Put in once for the whole page, under what the scenes themselves replace; `clock` is the real one, as the scenes stop the page's
window.__split = (game, clock) => {
  const st = game.stage, book = { t: {}, frames: 0 }, on = (o, k, name) => { if (typeof o?.[k] !== 'function') throw new Error('Nothing called ' + k); const own = o[k]; o[k] = function (...a) { if (k === 'render' && !book.frames) book.t = {}; /* before the first picture the scene runs up to its beginning without drawing */ const s = clock(); try { return own.apply(this, a); } finally { book.t[name] = (book.t[name] ?? 0) + clock() - s; if (k === 'render') book.frames++; } }; };
  const kind = (o) => Object.getPrototypeOf(o); on(kind(st), 'update', 'view: placing and moving everything (stage.update)'); on(kind(st), 'render', 'drawing: handing it to three.js and the browser (stage.render)'); on(kind(game.hud), 'update', 'display: hud.update'); on(kind(game.hud), 'drawOverlay', 'display: drawOverlay');
  on(kind(game.interp), 'sample', 'snapshots blended (interp.sample)'); on(st.wakes, 'update', '  in the view: wakes.update'); on(st.wakes, 'follow', '  in the view: wakes.follow'); on(st.effects, 'update', '  in the view: effects.update'); on(st.seabed.userData, 'show', '  in the view: seabed.show');
  return { start: () => { book.t = {}; book.frames = 0; }, give: () => ({ frames: book.frames, list: Object.entries(book.t).map(([k, v]) => [k, v / book.frames]) }) };
};
