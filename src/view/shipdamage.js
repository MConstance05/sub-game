// How a damaged cargo ship looks: ragged holes with decks, frames and stowed containers behind them, plating peeled back,
// wrecked and sliding containers, and the clean break when its back goes. Everything is worked out in the shader from the
// list of hits, so a ship that nobody has touched costs next to nothing.
import * as THREE from 'three';
import { throughWater } from './seabed.js';

export const MOST = 8, PIECES = 20, FIRES = 8;
const COMMON = /* glsl */ `
  uniform vec4 uHits[${MOST}]; uniform float uKinds[${MOST}]; uniform int uCount; uniform vec2 uCut; uniform float uBurning, uTime, uRoll, uTrim;
  uniform vec4 uFires[${FIRES}]; uniform float uHeat[${FIRES}]; uniform int uLit;
  varying vec3 vShip;
  float sh(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lumpy(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sh(i), sh(i + vec3(1,0,0)), f.x), mix(sh(i + vec3(0,1,0)), sh(i + vec3(1,1,0)), f.x), f.y), mix(mix(sh(i + vec3(0,0,1)), sh(i + vec3(1,0,1)), f.x), mix(sh(i + vec3(0,1,1)), sh(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float tornAt(vec3 p) { return p.z + (lumpy(p * vec3(0.35, 0.35, 0.1)) - 0.5) * 9.0 + (lumpy(p * 0.9) - 0.5) * 3.0; }`;

// `kind`: 'hull' and 'steel' lose whatever is inside a hole, 'inner' is what shows behind them and has smaller holes, 'cargo' is whole containers
export function shipMaterial(options, kind, u) {
  const within = kind === 'inner' || kind === 'holds'; // 'holds' is the inside of a ship without funnels
  const mat = throughWater(new THREE.MeshStandardMaterial(options)), wet = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => {
    wet(s); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}${kind === 'cargo' ? '\nattribute vec3 aBox; varying float vScorch;' : `\nattribute float _piece; uniform float uGone[${PIECES}], uStump;`}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vShip = position;` + (kind === 'cargo' ? /* glsl */ `
      vScorch = 0.0;
      if (uCount > 0 || uCut.x > -900.0 || uCut.y < 900.0) {
        float own = sh(aBox * 0.37 + 2.0), gone = 0.0, shove = 0.0; vec3 off = vec3(0.0);
        for (int i = 0; i < uCount; i++) {
          if (uKinds[i] < 0.5) continue; // torpedoes don't reach the deck
          vec3 q = aBox - uHits[i].xyz; q.z *= 0.62; q.y *= 0.5; float d = length(q) / uHits[i].w;
          if (d < 1.15 + own * 0.75) gone = 1.0;
          float k = 1.0 - smoothstep(1.3, 3.1, d); shove = max(shove, k * step(0.25, own)); off += normalize(q + vec3(0.0, 0.8, 0.0)) * k * (0.4 + own); vScorch = max(vScorch, 1.0 - smoothstep(1.4, 3.6 + own, d));
        }
        vec3 c = position - aBox; // knocked crooked
        float a = (own - 0.5) * shove * 1.3, b = (fract(own * 7.0) - 0.5) * shove * 0.9;
        c.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * c.xz; c.xy = mat2(cos(b), -sin(b), sin(b), cos(b)) * c.xy;
        // Lashings give way as she leans, the top ones first, and the boxes go over the side
        float lean = max(abs(uRoll) * 1.5, abs(uTrim)), hold = 0.16 + own * 0.42 - (aBox.y - 9.0) * 0.012, slip = max(0.0, lean - hold) / 0.09, side = sign(uRoll + 0.0001);
        off += vec3(side * slip * 16.0, -slip * slip * 7.0, sign(uTrim) * -slip * 3.0 * step(0.2, abs(uTrim))); if (slip > 2.2) gone = 1.0;
        float brk = min(abs(aBox.z - uCut.x), abs(aBox.z - uCut.y)); if (brk < 7.0 + own * 12.0 || aBox.z < uCut.x || aBox.z > uCut.y) gone = 1.0;
        transformed = aBox + c * (1.0 - gone) + off;
      }` : /* glsl */ `
      if ((uGone[int(_piece + 0.5)] > 0.5) != (uStump > 0.5)) transformed = vec3(0.0); // torn off, or what is left where something was`));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\nfloat dGlow = 0.0;${kind === 'cargo' ? ' varying float vScorch;' : within ? ` uniform float uGone[${PIECES}];` : ''}`).replace('#include <color_fragment>', `#include <color_fragment>
      ${kind === 'cargo' ? 'if (vScorch > 0.0) { float r = lumpy(vShip * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.012, 0.011, 0.01), vec3(0.09, 0.045, 0.025), r), clamp(vScorch * (0.75 + r * 0.6), 0.0, 0.96)); }' : /* glsl */ `
      if (uCount > 0 || uLit > 0 || uCut.x > -900.0 || uCut.y < 900.0) {
        float rough = lumpy(vShip * 0.75) * 0.6 + lumpy(vShip * 2.1) * 0.4, torn = 0.0, scorch = 0.0, open = 0.0;
        if (uCut.x > -900.0 || uCut.y < 900.0) { float at = tornAt(vShip), room = min(at - uCut.x, uCut.y - at); if (room < 0.0) discard; torn = 1.0 - smoothstep(0.1, 0.35, room); scorch = 0.7 * (1.0 - smoothstep(0.5, 7.0, room)); open = 1.0 - smoothstep(0.0, 16.0, room); }
        for (int i = 0; i < uCount; i++) {
          vec3 q = vShip - uHits[i].xyz; float under = uKinds[i] < 0.5 ? 1.0 : 0.0, d = length(q * vec3(${within ? '0.75' : '0.55'}, 1.0, 0.85)) / uHits[i].w${within ? ' * 1.5' : ''}, edge = 0.52 + 0.55 * (rough - 0.35);
          if (d < edge) discard;
          torn = max(torn, 1.0 - smoothstep(edge, edge + 0.045, d));
          scorch = max(scorch, (1.0 - smoothstep(0.6, (under > 0.5 ? 1.7 : 2.6) + rough * 1.2, d)) * (under > 0.5 ? 0.8 : 1.0));
          float streak = under < 0.5 ? smoothstep(0.55, 0.8, lumpy(vec3(vShip.x * 0.8, 0.0, vShip.z * 0.8))) * (1.0 - smoothstep(0.0, uHits[i].w * 2.4, length(q.xz))) * step(vShip.y, uHits[i].y) : 0.0; scorch = max(scorch, streak * 0.75); // soot run down the side
          open = max(open, 1.0 - smoothstep(edge, edge + 1.7, d));
          dGlow += (1.0 - under) * exp(-d * 1.2) * (0.6 + 0.4 * sin(uTime * 17.0 + float(i) * 2.1) * sin(uTime * 5.3 + vShip.z));
        }
        for (int i = 0; i < uLit; i++) { // fires: black where the flames licked up the plating, and their light on it while they burn
          vec3 q = vShip - uFires[i].xyz; q.y *= q.y > 0.0 ? 0.5 : 1.3; float d = length(q) / uFires[i].w;
          scorch = max(scorch, 1.0 - smoothstep(0.25, 0.95 + rough * 0.75, d)); dGlow += uHeat[i] * exp(-d * 2.6) * 1.1 * (0.65 + 0.35 * sin(uTime * 15.0 + float(i) * 2.7) * sin(uTime * 6.1 + vShip.z * 0.6));
        }
        if (uLit > 0) dGlow *= 0.04 + 0.2 * rough * rough; // by day a fire hardly lights the plating round it
        ${within ? /* glsl */ `// rooms and holds: dark beyond the reach of daylight, ribbed, streaked with rust and oil
        float rib = max(smoothstep(0.84, 0.92, abs(sin(vShip.z * 1.05))), smoothstep(0.9, 0.96, abs(sin(vShip.y * 1.2))) * 0.8);
        ${kind === 'holds' ? '' : 'if (vShip.y > 15.3 && ((uGone[2] > 0.5 && abs(vShip.z - 7.9) < 8.0) || (uGone[3] > 0.5 && abs(vShip.z - 28.8) < 8.0))) discard;'} // nothing stands up out of a funnel that has lost its top
        diffuseColor.rgb *= (0.12 + 0.55 * open) * mix(0.6, 1.25, rib) * mix(1.1, 0.45, smoothstep(0.35, 0.7, lumpy(vShip * vec3(0.7, 0.3, 0.7) + 5.0)));
        scorch = min(1.0, scorch * 1.1);` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.010), clamp(scorch * (0.6 + 0.6 * rough), 0.0, 0.95));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.12, 0.11), torn * 0.75);
        ${kind !== 'hull' ? '' : `if (!gl_FrontFacing) { // the back of the plating: frames and stringers
          float frame = max(smoothstep(0.80, 0.9, abs(sin(vShip.z * 1.3))), smoothstep(0.88, 0.95, abs(sin(vShip.y * 1.5))) * 0.8);
          diffuseColor.rgb = mix(vec3(0.035, 0.022, 0.017), vec3(0.17, 0.10, 0.075), frame) * (1.0 - 0.7 * scorch);
        }`}
      }`}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.34, 0.08) * min(dGlow, 1.1) * uBurning * ' + (within ? '0.9' : '0.16') + ';');
  };
  mat.customProgramCacheKey = () => 'ship-' + kind;
  return mat;
}

export const damageUniforms = (time) => ({ uHits: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uKinds: { value: new Array(MOST).fill(0) }, uCount: { value: 0 }, uCut: { value: new THREE.Vector2(-999, 999) }, uBurning: { value: 0 }, uRoll: { value: 0 }, uTrim: { value: 0 }, uGone: { value: new Array(PIECES).fill(0) }, uStump: { value: 0 }, uFires: { value: Array.from({ length: FIRES }, () => new THREE.Vector4()) }, uHeat: { value: new Array(FIRES).fill(0) }, uLit: { value: 0 }, uTime: time });

// Plates bent out of the way round a hole in the side. `wide(z, y, side)` is half the width of the hull there
export function peeled([x, y, z, r], wide) {
  const side = Math.sign(x) || 1, pos = [], n = 18, rnd = (i) => { const v = Math.sin(i * 91.7 + z * 12.9 + y * 78.2) * 43758.5; return v - Math.floor(v); };
  const at = (a, k, out) => { const Y = y + Math.sin(a) * k * r, Z = z + Math.cos(a) * k * r * 1.18; return [side * (wide(Z, Y, side) + out), Y, Z]; };
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd(i) * 0.6) / n) * 6.283, w = 0.13 + rnd(i + 20) * 0.1, out = rnd(i + 40) < 0.55 ? 1 : -1, len = r * (0.1 + 0.24 * rnd(i + 60) ** 2);
    const A = at(a - w, 0.62, 0.04), B = at(a + w, 0.62, 0.04), C = at(a - w * 0.8, 0.5, out * len * 0.45), D = at(a + w * 0.8, 0.49, out * len * 0.5), E = at(a - w * 0.3, 0.42, out * len * 1.1), F = at(a + w * 0.5, 0.44, out * len);
    pos.push(...A, ...B, ...C, ...B, ...D, ...C, ...C, ...D, ...E, ...D, ...F, ...E);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

// Holes, fire and the break, from what the host says about a ship. `half(cut)` draws the whole ship, or one of the two parts of a
// broken one; `moved(aft, cutAt)` hands over whatever turns or moves on the part behind the break
export function breakable(g, hits, { half, wide, bentMat, fix = (h) => h, holed = () => {}, moved }) {
  const u = g.userData, fore = half(new THREE.Vector2(-999, 999)), bent = new THREE.Group(); let aft = null, shown = 0, cutAt = null;
  g.add(fore, bent); g.rotation.order = 'YXZ';
  u.fore = fore;
  u.damage = (q) => {
    const list = q.ht ?? [];
    hits.uBurning.value = q.fv ?? 0; hits.uRoll.value = q.r ?? 0; hits.uTrim.value = q.p ?? 0;
    hits.uLit.value = Math.min(FIRES, q.fs?.length ?? 0); q.fs?.slice(0, FIRES).forEach(([x, y, z, v, most], i) => { hits.uFires.value[i].set(x, y, z, 2.5 + 4.5 * most); hits.uHeat.value[i] = v; });
    const mark = list.length ? list.length * 1000 + list.at(-1)[2] : 0;
    if (mark !== shown) {
      shown = mark; hits.uCount.value = Math.min(MOST, list.length); for (const o of bent.children) o.geometry.dispose(); bent.clear();
      list.slice(0, MOST).forEach((h, i) => {
        const [x, y, z, r, kind] = fix(h), low = kind === 0, X = low ? Math.sign(x || 1) * wide(z, y, Math.sign(x || 1)) : x;
        hits.uHits.value[i].set(X, y, z, r * (kind === 1 ? 1.25 : 1)); hits.uKinds.value[i] = kind;
        if (low) bent.add(new THREE.Mesh(peeled([X, y, z, r], wide), bentMat));
      });
      fore.userData.inner.visible = list.length > 0; holed(hits.uHits.value.slice(0, hits.uCount.value));
    }
    if (q.br !== undefined && !aft) { // its back is broken: from now on two parts, each turning about the keel at the break
      cutAt = q.br; aft = half(new THREE.Vector2(cutAt, 999)); fore.userData.own.uCut.value.set(-999, cutAt); g.add(aft); moved(aft, cutAt); fore.userData.inner.visible = aft.userData.inner.visible = true;
      const near = [...bent.children]; for (const m of near) (m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).center.z > cutAt && aft.add(m);
    }
    if (aft) { // both broken ends sink lowest
      const f = q.fo ?? 0, gap = q.y < -20 ? 5 : f * 7;
      for (const [o, a, away] of [[fore, f * 0.42, -gap], [aft, f * -0.5, gap]]) { o.rotation.x = a; o.position.set(0, Math.sin(a) * cutAt - f * 5, cutAt * (1 - Math.cos(a)) + away); }
    }
  };
  u.unbend = () => { for (const o of bent.children) o.geometry.dispose(); };
}
