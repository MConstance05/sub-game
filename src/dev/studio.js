// Light for the viewer. It goes through the stage's own light(), so day, night and the sea stay what they are in the game, and changes only what was asked for
import * as THREE from 'three';
import * as water from '../view/water.js';
import * as sea from '../view/sealight.js';
import { towards } from './lens.js';

export const CLOCK = { studio: null, rake: null, day: null, overcast: null, sunset: 50, dusk: 95, night: 220, lamp: 220, sunrise: 610 }; // seconds of the day of the game
const { shared, SUN } = water, dir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// now: () => the settings, and `heading`: which way the model points
export function tune(stage, now) {
  const light = stage.light; stage.light = function (...a) {
    this.clock = CLOCK[now().light] ?? null; this.openSky = now().light === 'overcast' ? 0 : 1; light.apply(this, a); const p = now(), under = shared.uUnder.value > 0.5;
    if (p.light === 'overcast') { // made for the viewer: the game has no clouded sky yet
      for (const [k, v] of [['uHor', 0.52], ['uMid', 0.44], ['uZen', 0.36], ['uGlow', 0], ['uHalo', 0], ['uLit', 0.5], ['uDark', 0.36]]) shared[k]?.value.set(v * 0.97, v, v * 1.04); shared.uDisc?.value.set(0, 0, 0, 0.9994); shared.uKey?.value.setScalar(0.12);
      this.sun.intensity *= under ? 0.45 : 0.1; this.sky.intensity *= 1.5; if (!under) { shared.uFog.value.setRGB(0.52, 0.55, 0.58, THREE.LinearSRGBColorSpace); this.scene.fog.color.copy(shared.uFog.value).convertSRGBToLinear(); } this.sky.color.set(0xc9ced3); this.sky.groundColor.set(0x4a4d50);
    }
    if (p.sun) { SUN.set(...towards(p.sun[0], Math.max(2, p.sun[1]))).applyAxisAngle(UP, -p.heading); shared.uSunAt?.value.copy(SUN); this.sun.position.copy(SUN); sea.bendSun?.(); }
    this.sun.intensity *= p.key; this.sky.intensity *= p.fill; this.scene.environmentIntensity *= p.fill; this.renderer.toneMappingExposure *= p.exposure;
  };
  return () => { stage.light = light; delete stage.light; stage.openSky = 1; };
}

// The plain scene: the sky and the sea have no say in it. Returns what puts everything back
export function plainLight(stage, p, camera) {
  const { scene } = stage, was = [], set = (o, k, v) => { was.push([o, k, o[k]]); o[k] = v; }; stage.light(false);
  set(shared.uNet, 'value', 0); if (shared.uShaftHue) { const c = shared.uShaftHue.value.clone(); was.push([shared.uShaftHue, 'value', shared.uShaftHue.value]); shared.uShaftHue.value = c.setScalar(0); }
  set(shared.uFogDensity, 'value', 0); set(scene.fog, 'density', 0); for (const k of ['uFlare', 'uLamp']) set(shared[k].value, 'w', 0); set(shared.uShadeOn ?? {}, 'value', 0); if (shared.uDusk) { was.push([shared.uDusk, 'value', shared.uDusk.value]); shared.uDusk.value = shared.uDusk.value.clone().setRGB(1, 1, 1); }
  if (p.light === 'studio') {
    scene.environmentIntensity = 0.75 * p.fill; if (!p.sun) { if (p.ground) dir.set(...towards(48, 52)); else { dir.set(-0.55, 0.75, 0.75).applyQuaternion(camera.quaternion); dir.y = Math.max(dir.y, 0.25); } stage.sun.position.copy(dir).normalize(); }
  }
  if (p.light === 'rake') { // across the picture from the upper left and a little from the front, with just enough from all round to see into the shade
    scene.environmentIntensity = 0.2 * p.fill; stage.sky.intensity *= 0.3; stage.sun.intensity *= 1.25; if (!p.sun) stage.sun.position.copy(dir.set(-0.9, 0.42, 0.22).applyQuaternion(camera.quaternion)).normalize();
  }
  if (p.light === 'lamp') { // one warm lamp on a mast at night, and hardly anything from all round
    const c = stage.sun.color.clone(); was.push([stage.sun, 'color', stage.sun.color]); stage.sun.color = c.set(0xffd2a0); scene.environmentIntensity = 0.5 * p.fill; stage.sky.intensity *= 0.6; stage.sun.intensity = 2.6 * p.key; if (!p.sun) stage.sun.position.copy(dir.set(-0.5, 0.8, 0.5).applyQuaternion(camera.quaternion)).normalize();
  }
  return () => { for (const [o, k, v] of was.reverse()) o[k] = v; stage.light(); };
}

// A floor with squares, and the shadow of the model on it: drawn from the light once, whatever its shaders do to it, and laid down blurred
export function createGround() {
  const target = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: true }), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10), u = { uSeen: { value: target.texture }, uFrom: { value: new THREE.Matrix4() }, uInk: { value: new THREE.Color() }, uStep: { value: 1 }, uFar: { value: 1 }, uMid: { value: new THREE.Vector3() }, uDark: { value: 0.5 } };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `varying vec3 vP; uniform sampler2D uSeen; uniform mat4 uFrom; uniform vec3 uInk, uMid; uniform float uStep, uFar, uDark;
      float lines(float s) { vec2 q = vP.xz / s, d = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec2(1e-5)); return 1.0 - min(min(d.x, d.y), 1.0); }
      void main() { vec4 a = uFrom * vec4(vP, 1.0); vec2 c = a.xy * 0.5 + 0.5; float s = 0.0; for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) s += texture2D(uSeen, c + vec2(float(i), float(j)) * 0.0022).a; s /= 49.0; if (c.x < 0.01 || c.y < 0.01 || c.x > 0.99 || c.y > 0.99) s = 0.0;
        float fade = 1.0 - smoothstep(0.45, 1.0, distance(vP.xz, uMid.xz) / uFar), g = max(lines(uStep) * 0.18, lines(uStep * 10.0) * 0.4); gl_FragColor = vec4(mix(vec3(0.0), uInk, step(s * uDark, g * 0.5)), max(s * uDark, g) * fade); }` }));
  plane.renderOrder = -1; plane.frustumCulled = false; plane.name = 'inspect-ground'; const was = new THREE.Color();
  return { plane, target, show(stage, o, box, sun, bg) { // box: the model in the world as it stands in the plain scene
    const mid = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2, d = sun.clone().normalize(), { renderer, scene } = stage; if (d.y < 0.12) { d.y = 0.12; d.normalize(); }
    eye.left = eye.bottom = -r * 1.05; eye.right = eye.top = r * 1.05; eye.near = r * 0.05; eye.far = r * 6; eye.position.copy(mid).addScaledVector(d, r * 3); eye.up.set(0, 0, Math.abs(d.y) > 0.99 ? 1 : 0); if (!eye.up.z) eye.up.set(0, 1, 0); eye.lookAt(mid); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
    const back = scene.background, alpha = renderer.getClearAlpha(); renderer.getClearColor(was); plane.visible = false; scene.background = null; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(null); renderer.setClearColor(was, alpha); scene.background = back; plane.visible = true;
    u.uFrom.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); u.uMid.value.copy(mid); u.uFar.value = r * 4; plane.scale.set(r * 8, 1, r * 8); plane.position.set(mid.x, box.min.y - r * 0.002, mid.z); u.uStep.value = 10 ** Math.floor(Math.log10(r)); const lum = bg.r * 0.3 + bg.g * 0.6 + bg.b * 0.1; u.uInk.value.setScalar(lum > 0.2 ? 0 : 0.7);
  } };
}
