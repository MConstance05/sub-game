// The cameras on the outside of the submarine and the displays in the control room that show what they see. The picture is the game's own, drawn once more from where the camera sits: the same sea,
// light, weather and damage, and no more than that. What hides behind a hill or in dark water stays hidden, and nothing is marked in it.
// Each picture is drawn into a corner of the screen just before the room, and copied, as src/view/mirror.js does: into a picture of its own every material would need a second program. One picture at
// most for each one of the game, and only for displays that somebody can see now: a camera nobody looks at costs nothing.
import * as THREE from 'three';
import { daylight, drawWaves, shared, waveHeight } from '../../view/water.js';
import { drawSeaLight } from '../../view/sealight.js';
import { shadeBelow } from '../../view/sunshade.js';
import { clearMirror } from '../../view/mirror.js';
import { boatState } from '../damage/read.js';
import { CAMERAS, FEEDS, views } from './camlist.js';

const WIDE = { low: 448, medium: 560, high: 640 }, OFTEN = 1 / 15, SELDOM = 1 / 7, LARGE = 0.24, R = Math.PI / 180, TEXT = [640, 72]; // dots across; seconds between two pictures of a display that is large in view, or small; radians
const three = (a) => String(Math.round(((a / R) % 360 + 360) % 360) % 360).padStart(3, '0');
/** How long a display may wait for its next picture, seconds, or Infinity: d metres away, size metres, zoom: how much the view is drawn together, aside: how far round its back one stands (1: in front, 0: from the edge) */
// Pictures between two of the screens' own, by the seconds that one takes: below 50 pictures a second the screens would otherwise be drawn in nearly every one of them, and make a slow computer slower still
export const spare = (dt) => (dt < 1 / 50 ? 1 : dt < 1 / 32 ? 2 : 3);
export const waits = (size, d, zoom, aside) => (aside < 0.08 ? Infinity : (size * aside * zoom) / Math.max(d, 0.3) > LARGE ? OFTEN : SELDOM);

const SHOW = /* glsl */ `uPage > 0.5 ? texture2D(uScreens, vA).rgb : feed(vU)`, MORE = /* glsl */ `
  uniform sampler2D uFeed, uText; uniform float uPage, uLive, uNoise; uniform vec2 uDots;
  float grain(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 97.0); }
  vec3 feed(vec2 u) {
    float mean = dot(textureLod(uFeed, vec2(0.5), 20.0).rgb, vec3(0.3, 0.6, 0.1)), gain = clamp(0.42 / max(mean, 0.02), 0.9, 2.8), g = grain(floor(u * uDots) + uNoise * 61.0) - 0.5; /* as a camera in the dark: it turns itself up, and its noise with it */
    vec3 c = uLive * clamp(texture2D(uFeed, u).rgb * gain + g * 0.022 * gain, 0.0, 1.0) + (1.0 - uLive) * vec3(0.045, 0.06, 0.07) * (0.7 + 0.9 * (g + 0.5)); c = pow(c, vec3(2.2)) * (1.0 - 0.35 * dot(u - 0.5, u - 0.5));
    if (abs(u.y - 0.5) > 0.4) { vec4 w = texture2D(uText, vec2(u.x, u.y > 0.5 ? u.y * 5.0 - 4.0 : u.y * 5.0)); c = mix(c, w.rgb, w.a); } /* two lines of writing, along the top and the bottom */
    return c; }`;

export function createCameras(room, pages) {
  // A hit beside a camera puts it out, and so does a boat without power
  const out = (c, me) => boatState(me).power <= 0 || (!c.mast && (me?.sc ?? []).some(([z, a]) => Math.abs(z - c.at[2]) < 3.2 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 2.4 === c.at[1] < 0));
  const feeds = new Map(), screens = room.data.screens.filter((s) => s.id in FEEDS).map((s) => { const [a, b, c, d] = s.p.map((p) => new THREE.Vector3(...p)); return { id: s.id, size: a.distanceTo(b), mid: a.clone().add(c).multiplyScalar(0.5), face: b.clone().sub(a).cross(d.clone().sub(a)).normalize(), ball: new THREE.Sphere(a.clone().add(c).multiplyScalar(0.5), a.distanceTo(c) / 2), u: null }; });
  const at = (a) => new THREE.Vector3(...a), blank = new THREE.DataTexture(new Uint8Array(4), 1, 1), cam = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, frustum = new THREE.Frustum(), M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector2(); blank.needsUpdate = true;
  let shows = views(null), pace = 0, since = 9, turned = 0, drawn = 0, cost = 0, clock = 0; const flat = Object.assign(document.createElement('canvas'), { width: TEXT[0], height: TEXT[1] }), g = flat.getContext('2d', { willReadFrequently: true }); // read back below: kept on the card, the page would wait for it
  for (const s of screens) { s.u = { uFeed: { value: blank }, uText: { value: blank }, uPage: { value: 0 }, uLive: { value: 0 }, uNoise: { value: 0 }, uDots: { value: new THREE.Vector2(320, 180) } }; room.show((id) => (id === s.id ? pages(id) : null), pages.texture, SHOW, MORE, s.u); }
  const feedOf = (id) => { let f = feeds.get(id); if (!f) { const c = CAMERAS.find((q) => q.id === id), t = new THREE.DataTexture(new Uint8Array(TEXT[0] * TEXT[1] * 4), ...TEXT); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; feeds.set(id, (f = { c, copy: null, text: t, said: '', at: -99, live: false, why: '' })); } return f; };

  // Where the camera is now, and why it has no picture
  function place(f, boat, me) {
    const c = f.c; V.set(...c.at); let yaw = c.yaw; f.why = ''; if (c.mast) { const m = boat.children.find((o) => o.userData.name === c.mast); if (!m?.visible || m.userData.v < 0.3) { f.why = 'MAST DOWN'; return false; } V.copy(m.position); V.y -= 0.52; yaw = turned; V.x += Math.sin(yaw) * 0.26; V.z -= Math.cos(yaw) * 0.26; }
    if (out(c, me)) { f.why = 'NO SIGNAL'; return false; } boat.updateWorldMatrix(true, false); cam.p.copy(V).applyMatrix4(boat.matrixWorld); boat.getWorldQuaternion(cam.q).multiply(Q.setFromEuler(E.set(c.pitch, -yaw, 0))); return true;
  }
  // The writing in the picture: which camera, which way it looks, how deep it is
  function write(f, me) {
    const t = f.why ? [f.c.name, '', f.why, ''] : [f.c.name, `${three((me?.h ?? 0) + (f.c.mast ? turned : f.c.yaw))}°`, cam.p.y < -1 ? `${(-cam.p.y).toFixed(0)} m` : '', f.c.mast ? 'x 2' : '']; const k = t.join('|'); if (k === f.said) return; f.said = k;
    g.clearRect(0, 0, ...TEXT); g.font = '600 24px "Barlow Condensed", system-ui, sans-serif'; g.textBaseline = 'middle'; const word = (s, x, y, a) => { if (!s) return; g.textAlign = a; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,10,12,0.55)'; g.strokeText(s, x, y); g.fillStyle = f.why && y > 36 ? '#ffb43c' : '#d5e6e6'; g.fillText(s, x, y); }; word(t[0], 18, 20, 'left'); word(t[1], 622, 20, 'right'); word(t[2], 18, 52, 'left'); word(t[3], 622, 52, 'right');
    const p = g.getImageData(0, 0, ...TEXT).data, w = TEXT[0] * 4; for (let y = 0; y < TEXT[1]; y++) f.text.image.data.set(p.subarray(y * w, (y + 1) * w), (TEXT[1] - 1 - y) * w); f.text.needsUpdate = true;
  }
  // The sea and everything in it as the camera sees it. What the picture of the game needs next is made anew for it anyway
  function shoot(f, stage) {
    const r = stage.renderer, c = stage.camera, was = [c.fov, c.near, c.aspect, c.position.clone(), c.quaternion.clone()], auto = r.autoClear, rings = stage.scene.children.filter((o) => o.name === 'ping'); r.getDrawingBufferSize(size); const w = Math.min(size.x, WIDE[stage.quality] ?? 640), h = Math.min(size.y, Math.round((w * 9) / 16)), dots = r.getPixelRatio();
    if (!f.copy || f.copy.image.width !== w || f.copy.image.height !== h) { f.copy?.dispose(); f.copy = new THREE.FramebufferTexture(w, h); f.copy.minFilter = THREE.LinearMipmapLinearFilter; f.copy.magFilter = THREE.LinearFilter; }
    c.position.copy(cam.p); c.quaternion.copy(cam.q); c.fov = f.c.fov; c.near = 0.12; c.aspect = w / h; c.updateProjectionMatrix(); c.updateMatrixWorld();
    try {
      const under = c.position.y < waveHeight(c.position.x, c.position.z, stage.time); drawWaves(r, stage.time, stage.quality === 'low' ? 0.6 : 1); stage.ocean.userData.choose(); stage.light(under); clearMirror();
      for (const o of [stage.sonar, stage.survey, stage.echoes]) o.show(false); for (const o of rings) o.visible = false; // what the sonar paints into the water is no light
      if (under) shadeBelow(r, shared.uBent.value, stage.objects.values(), stage.seabed, daylight(shared.uEye.value.y) * stage.sunny * stage.openSky); drawSeaLight(r, c, stage.quality, { clear: stage.openSky, sun: stage.sunny, under, screen: stage.objects.get('me').position, spread: spare(pace) > 1, hue: stage.sun.color, floor: stage.terrain.heightAt(shared.uEye.value.x, shared.uEye.value.z) });
      r.autoClear = true; r.setRenderTarget(null); r.setViewport(0, 0, w / dots, h / dots); r.render(stage.scene, c); r.copyFramebufferToTexture(f.copy);
      const gl = r.getContext(); r.state.bindTexture(gl.TEXTURE_2D, r.properties.get(f.copy).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); r.state.unbindTexture();
    } finally { for (const o of rings) o.visible = true; r.getSize(size); r.setViewport(0, 0, size.x, size.y); r.autoClear = auto; [c.fov, c.near, c.aspect] = was; c.position.copy(was[3]); c.quaternion.copy(was[4]); c.updateProjectionMatrix(); c.updateMatrixWorld(); stage.light(); }
  }
  const me = {
    screens, get shows() { return shows; }, set(v) { shows = views(v); }, get drawn() { return drawn; }, get cost() { return cost; }, get turned() { return turned; },
    // The display somebody looks at, close enough to choose: eye and dir in the boat's metres
    aimed(eye, dir, reach = 4) { let best = null, least = reach; for (const s of screens) { V.set(...dir); const k = V.dot(s.face); if (k > -0.05) continue; const t = s.mid.clone().sub(at(eye)).dot(s.face) / k; if (t < 0 || t > least) continue; const p = at(eye).addScaledVector(V, t).sub(s.mid); if (Math.abs(p.y) < s.size * 0.34 && p.length() < s.size * 0.62) { best = s; least = t; } } return best; },
    /** Before the room is drawn: eye is its camera, seen: whether anybody can see into the control room at all */
    step(dt, eye, seen, stage, state) {
      clock += dt; since++; pace += (Math.min(dt, 0.2) - pace) * 0.1; { const m = state.me, q = state.c.find((o) => o.k === state.picked), to = shows.turn ?? (q && m ? Math.atan2(q.x - m.x, m.z - q.z) - m.h : 0), by = Math.atan2(Math.sin(to - turned), Math.cos(to - turned)); turned += Math.sign(by) * Math.min(Math.abs(by), dt * 2.2); } const boat = stage.objects.get('me'); if (!boat || !seen) return; eye.updateMatrixWorld(); frustum.setFromProjectionMatrix(M.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse.copy(eye.matrixWorld).invert())); const zoom = Math.tan(34 * R) / Math.tan((eye.fov * R) / 2); let due = null, most = 0;
      for (const s of screens) {
        const v = shows[s.id]; s.u.uPage.value = v === 'page' ? 1 : 0; if (v === 'page') continue; const f = feedOf(v); V.copy(eye.position).sub(s.mid); const d = V.length(), wait = frustum.intersectsSphere(s.ball) ? waits(s.size, d, zoom, V.dot(s.face) / d) : Infinity;
        Object.assign(s.u.uText, { value: f.text }); s.u.uFeed.value = f.copy ?? blank; s.u.uLive.value = f.live ? 1 : 0; if (wait < Infinity) { const late = (clock - f.at) / wait; if (late >= 1 && late > most) { most = late; due = f; } }
      }
      if (!due || since < spare(pace)) return; since = 0; due.at = clock; due.live = place(due, boat, state.me); write(due, state.me); if (due.live) { const t = performance.now(); shoot(due, stage); drawn++; cost += (performance.now() - t - cost) * 0.1; }
      for (const s of screens) if (feeds.get(shows[s.id]) === due) { s.u.uFeed.value = due.copy ?? blank; s.u.uLive.value = due.live ? 1 : 0; s.u.uNoise.value = (clock * 7.3) % 1; }
    },
    dispose() { for (const f of feeds.values()) { f.copy?.dispose(); f.text.dispose(); } blank.dispose(); },
  };
  return me;
}
