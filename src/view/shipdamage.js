// How a damaged cargo ship looks: ragged holes with decks, frames and stowed containers behind them, plating peeled back,
// wrecked and sliding containers, and the clean break when its back goes. Everything is worked out in the shader from the
// list of hits, so a ship that nobody has touched costs next to nothing.
import * as THREE from 'three';
import { throughWater } from './seabed.js';
import { tornPlate } from './tornplate.js';
import { halves, SINKS } from './halves.js';
import { SLIDE, pastUniforms, remember, broken } from './cargoslide.js';

export const MOST = 8, PIECES = 20, FIRES = 8;
const COMMON = /* glsl */ `
  uniform vec4 uHits[${MOST}]; uniform float uKinds[${MOST}]; uniform int uCount; uniform vec2 uCut; uniform float uBurning, uTime, uRoll, uTrim;
  uniform vec4 uFires[${FIRES}]; uniform float uHeat[${FIRES}], uSoot[${FIRES}]; uniform int uLit; uniform vec4 uBroke;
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
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}${kind === 'cargo' ? `\nattribute vec4 aBox; varying float vScorch;${SLIDE}` : `\nattribute float _piece; uniform float uGone[${PIECES}], uStump;`}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vShip = position;` + (kind === 'cargo' ? /* glsl */ `
      vScorch = 0.0;
      if (uCount > 0 || uPast[0] > 0.0 || uCut.x > -900.0 || uCut.y < 900.0) {
        vec3 box = aBox.xyz; float own = abs(aBox.w), gone = 0.0, shove = 0.0; vec3 off = vec3(0.0);
        for (int i = 0; i < uCount; i++) {
          if (uKinds[i] < 0.5) continue; // torpedoes don't reach the deck
          vec3 q = box - uHits[i].xyz; q.z *= 0.62; q.y *= 0.5; float d = length(q) / uHits[i].w;
          if (d < 1.15 + own * 0.75) gone = 1.0;
          float k = 1.0 - smoothstep(1.3, 3.1, d); shove = max(shove, k * step(0.25, own)); off += normalize(q + vec3(0.0, 0.8, 0.0)) * k * (0.4 + own); vScorch = max(vScorch, 1.0 - smoothstep(1.4, 3.6 + own, d));
        }
        vec3 c = position - box; // knocked crooked
        float a = (own - 0.5) * shove * 1.3, b = (fract(own * 7.0) - 0.5) * shove * 0.9;
        c.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * c.xz; c.xy = mat2(cos(b), -sin(b), sin(b), cos(b)) * c.xy;
        float nose; vec4 way = slid(box, own, nose); off += way.xyz; if (way.w < 0.0 || (aBox.w < 0.0 && dot(way.xyz, way.xyz) > 0.0)) gone = 1.0; // over the side; and lashing rods (below 0) are off as soon as it moves
        float r = way.w * (uRoll < 0.0 ? 1.0 : -1.0); c.xy = mat2(cos(r), sin(r), -sin(r), cos(r)) * c.xy; r = max(way.w, 0.0) * (fract(sin(box.z * 2.1 + box.x) * 47.3) - 0.5) * 1.1; c.xz = mat2(cos(r), sin(r), -sin(r), cos(r)) * c.xz;
        if (nose != 0.0) { // into the gap: end down, and where the blast was, stove in
          float k = min(abs(nose), 1.0) * step(own, 0.45); c.y *= 1.0 - 0.3 * k * (0.6 + 0.4 * sin(c.z * 1.1 + own * 20.0)); c.x *= 1.0 + 0.12 * k * sin(c.z * 0.9 + own * 9.0); c.yz = mat2(cos(nose), sin(nose), -sin(nose), cos(nose)) * c.yz;
        }
        if (box.z <= uCut.x || box.z > uCut.y) gone = 1.0; // on the other half
        transformed = box + c * (1.0 - gone) + off;
      }` : /* glsl */ `
      if ((uGone[int(_piece + 0.5)] > 0.5) != (uStump > 0.5)) transformed = vec3(0.0); // torn off, or what is left where something was`));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\nfloat dGlow = 0.0, dDark = 0.0;${kind === 'cargo' ? ' varying float vScorch;' : within ? ` uniform float uGone[${PIECES}];` : ''}`).replace('#include <color_fragment>', `#include <color_fragment>
      ${kind === 'cargo' ? 'if (vScorch > 0.0) { float r = lumpy(vShip * 0.8) * 0.45 + lumpy(vShip * vec3(2.6, 1.1, 2.6)) * 0.35 + lumpy(vShip * 7.0) * 0.2; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.014, 0.013, 0.012), vec3(0.052, 0.029, 0.019), r * smoothstep(0.45, 0.9, vScorch)), clamp(vScorch * (0.78 + r * 0.42), 0.0, 0.96)); }' : /* glsl */ `
      if (uCount > 0 || uLit > 0 || uCut.x > -900.0 || uCut.y < 900.0) {
        float rough = lumpy(vShip * 0.75) * 0.6 + lumpy(vShip * 2.1) * 0.4, torn = 0.0, scorch = 0.0, open = 0.0;
        if (uCut.x > -900.0 || uCut.y < 900.0) { float at = tornAt(vShip), room = min(at - uCut.x, uCut.y - at); if (room < 0.0) discard; float seen = smoothstep(0.0, 3.0, uBroke.y); torn = seen * (1.0 - smoothstep(0.1, 0.35, room)); scorch = seen * 0.7 * (1.0 - smoothstep(0.5, 7.0, room)); open = seen * (1.0 - smoothstep(0.0, 16.0, room)); } // the crack shows as it opens, not all at once
        for (int i = 0; i < uCount; i++) {
          vec3 q = vShip - uHits[i].xyz; float under = uKinds[i] < 0.5 ? 1.0 : 0.0, d = length(q * vec3(${within ? '0.75' : '0.55'}, 1.0, 0.85)) / uHits[i].w${within ? ' * 1.5' : ''}, edge = 0.52 + 0.55 * (rough - 0.35);
          if (d < edge) discard;
          torn = max(torn, 1.0 - smoothstep(edge, edge + 0.045, d));
          scorch = max(scorch, (1.0 - smoothstep(0.6, (under > 0.5 ? 1.7 : 2.6) + rough * 1.2, d)) * (under > 0.5 ? 0.8 : 1.0));
          float streak = under < 0.5 ? smoothstep(0.55, 0.8, lumpy(vec3(vShip.x * 0.8, 0.0, vShip.z * 0.8))) * (1.0 - smoothstep(0.0, uHits[i].w * 2.4, length(q.xz))) * step(vShip.y, uHits[i].y) : 0.0; scorch = max(scorch, streak * 0.75); // soot run down the side
          open = max(open, 1.0 - smoothstep(edge, edge + 1.7, d)); dDark = max(dDark, 1.0 - smoothstep(1.6, 5.5, d + rough));
          dGlow += (1.0 - under) * exp(-d * 1.2) * (0.6 + 0.4 * sin(uTime * 17.0 + float(i) * 2.1) * sin(uTime * 5.3 + vShip.z));
        }
        for (int i = 0; i < uLit; i++) { // fires: black where the flames licked up the plating, and their light on it while they burn
          vec3 q = vShip - uFires[i].xyz; q.y *= q.y > 0.0 ? 0.5 : 1.3; float d = length(q) / uFires[i].w;
          float old = uSoot[i], k = d / (0.62 + 0.75 * old); // the longer it burns the wider it blackens, with thin soot far beyond the black
          scorch = max(scorch, (1.0 - smoothstep(0.25, 0.95 + rough * 0.75, k)) * (0.62 + 0.38 * old)); scorch = max(scorch, old * 0.55 * (1.0 - smoothstep(0.7, 2.1, k + (rough - 0.5) * 0.9))); dGlow += uHeat[i] * exp(-d * 2.6) * 1.1 * (0.65 + 0.35 * sin(uTime * 15.0 + float(i) * 2.7) * sin(uTime * 6.1 + vShip.z * 0.6));
        }
        ${within ? 'if (uLit > 0) ' : ''}dGlow *= 0.04 + 0.2 * rough * rough; // by day a fire hardly lights the plating round it
        ${within ? /* glsl */ `// rooms and holds: dark beyond the reach of daylight, ribbed, streaked with rust and oil
        float rib = max(smoothstep(0.84, 0.92, abs(sin(vShip.z * 1.05))), smoothstep(0.9, 0.96, abs(sin(vShip.y * 1.2))) * 0.8);
        ${kind === 'holds' ? '' : 'if (vShip.y > 15.3 && ((uGone[2] > 0.5 && abs(vShip.z - 7.9) < 8.0) || (uGone[3] > 0.5 && abs(vShip.z - 28.8) < 8.0))) discard;'} // nothing stands up out of a funnel that has lost its top
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))), 0.55); diffuseColor.rgb *= (0.10 + 0.36 * open) * mix(0.8, 1.12, rib) * (0.55 + 0.9 * rough) * mix(1.1, 0.45, smoothstep(0.35, 0.7, lumpy(vShip * vec3(0.7, 0.3, 0.7) + 5.0)));
        scorch = min(1.0, scorch * 1.1);` : ''}
        dDark = max(dDark, scorch); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.58, 0.47), smoothstep(0.05, 0.4, scorch) * smoothstep(0.85, 0.4, scorch) * smoothstep(0.25, 0.75, rough) * 0.6); // paint that has blistered brown
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.010), clamp(scorch * (0.6 + 0.6 * rough), 0.0, 0.95));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.12, 0.11), torn * 0.75);
        ${kind !== 'hull' ? '' : `if (!gl_FrontFacing) { // the back of the plating: frames and stringers
          float frame = max(smoothstep(0.93, 0.965, abs(sin(vShip.z * 1.3))), smoothstep(0.95, 0.98, abs(sin(vShip.y * 1.5))) * 0.8);
          diffuseColor.rgb = mix(vec3(0.034, 0.029, 0.026), vec3(0.095, 0.078, 0.068), frame) * (0.5 + rough) * (1.0 - 0.7 * scorch);
        }`}
      }`}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.34, 0.08) * min(dGlow, 1.1) * uBurning * ' + (within ? '0.9' : '0.16') + ';');
  };
  mat.customProgramCacheKey = () => 'ship-' + kind;
  return mat;
}

export const damageUniforms = (time) => ({ uHits: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uKinds: { value: new Array(MOST).fill(0) }, uCount: { value: 0 }, uCut: { value: new THREE.Vector2(-999, 999) }, uBurning: { value: 0 }, uRoll: { value: 0 }, uTrim: { value: 0 }, ...pastUniforms(), uGone: { value: new Array(PIECES).fill(0) }, uStump: { value: 0 }, uFires: { value: Array.from({ length: FIRES }, () => new THREE.Vector4()) }, uHeat: { value: new Array(FIRES).fill(0) }, uSoot: { value: new Array(FIRES).fill(1) }, uLit: { value: 0 }, uTime: time });

let torn = null; const tornSteel = () => (torn ??= throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, envMapIntensity: 0.5, side: THREE.DoubleSide }))); // the same for every ship

// Holes, fire and the break, from what the host says about a ship. `half(cut)` draws the whole ship, or one of the two parts of a
// broken one; `plate`: like `wide`, but 0 where there is no plating, so that
// no torn steel hangs in the air. `moved(aft, cutAt)` hands over whatever turns or moves on the part behind the break
export function breakable(g, hits, { half, wide, sinks, plate = wide, skin = null, fix = (h) => h, holed = () => {}, moved }) {
  const u = g.userData, fore = half(new THREE.Vector2(-999, 999)), bent = new THREE.Group(); let aft = null, shown = 0, cutAt = null;
  g.add(fore, bent); g.rotation.order = 'YXZ';
  u.fore = fore; u.hits = hits; u.cutAt = null; u.rims = [];
  u.damage = (q) => {
    const list = q.ht ?? [];
    hits.uBurning.value = q.fv ?? 0; hits.uRoll.value = q.r ?? 0; hits.uTrim.value = q.p ?? 0; remember(hits, hits.uTime.value); broken(hits, q, hits.uTime.value);
    hits.uLit.value = Math.min(FIRES, q.fs?.length ?? 0); q.fs?.slice(0, FIRES).forEach(([x, y, z, v, most, soot = 1], i) => { hits.uFires.value[i].set(x, y, z, 2.5 + 4.5 * most); hits.uHeat.value[i] = v; hits.uSoot.value[i] = soot; });
    const mark = list.length ? list.length * 1000 + list.at(-1)[2] : 0;
    if (mark !== shown) {
      shown = mark; hits.uCount.value = Math.min(MOST, list.length); for (const o of bent.children) o.geometry.dispose(); bent.clear(); u.rims = [];
      list.slice(0, MOST).forEach((h, i) => {
        const [x, y, z, r, kind] = fix(h), low = kind === 0, X = low ? Math.sign(x || 1) * wide(z, y, Math.sign(x || 1)) : x;
        hits.uHits.value[i].set(X, y, z, r * (kind === 1 ? 1.25 : 1)); hits.uKinds.value[i] = kind;
        const strips = tornPlate([X, y, z], r * (kind === 1 ? 1.25 : 1), kind, { skin, wide: plate }); u.rims.push(strips?.userData.rim ?? []); if (strips) bent.add(new THREE.Mesh(strips, tornSteel()));
      });
      fore.userData.inner.visible = list.length > 0; holed(hits.uHits.value.slice(0, hits.uCount.value));
    }
    if (q.br !== undefined && !aft) { // its back is broken: from now on two parts, each turning about the keel at the break
      cutAt = u.cutAt = q.br; aft = half(new THREE.Vector2(cutAt, 999)); fore.userData.own.uCut.value.set(-999, cutAt); g.add(aft); moved(aft, cutAt); fore.userData.inner.visible = aft.userData.inner.visible = true;
      const near = [...bent.children]; for (const m of near) (m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).center.z > cutAt && aft.add(m);
    }
    if (aft) { // both broken ends sink lowest
      const T = sinks ?? SINKS.destroyer, two = halves(q, T);
      [fore, aft].forEach((o, n) => { const h = two[n]; o.rotation.set(h.a, 0, h.r); o.position.set(0, h.y, h.z); }); hits.uTilt.value.set(two[0].a, two[1].a); hits.uBroke.value.w = ((two[1].z - two[0].z) + (T.length / 2 - cutAt) * (1 - Math.cos(two[1].a)) - (-T.length / 2 - cutAt) * (1 - Math.cos(two[0].a))) / 2; // half the gap
    }
  };
  u.partAt = (z) => (aft && z > cutAt ? aft : fore); // which half a place is on
  u.unbend = () => { for (const o of bent.children) o.geometry.dispose(); };
}
