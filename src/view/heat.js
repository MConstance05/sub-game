// The air over an explosion shimmers for a moment: whatever is behind it is seen bent, by a front that runs outwards and by the hot air that rises after it.
// It copies the picture as far as it has been drawn, so there are only two at a time, and only near the camera.
import * as THREE from 'three';
import { shared } from './water.js';
import { glows } from './glow.js';

export function createHeat(scene) {
  let copy = null; const size = new THREE.Vector2(), picture = { value: null }, screen = { value: size }, square = new THREE.PlaneGeometry(2, 2); let stamp = -1;
  const pool = [0, 1].map(() => {
    const u = { uCopy: picture, uScreen: screen, uNoise: shared.uNoise, uAt: { value: new THREE.Vector3() }, uSize: { value: 1 }, uAge: { value: 0 }, uOwn: { value: 0 } };
    const o = new THREE.Mesh(square, glows(new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'uniform vec3 uAt; uniform float uSize; varying vec2 vN; void main() { vN = position.xy; vec4 p = viewMatrix * vec4(uAt, 1.0); p.xy += position.xy * uSize; gl_Position = projectionMatrix * p; }',
      fragmentShader: /* glsl */ `uniform sampler2D uCopy, uNoise; uniform vec2 uScreen; uniform float uAge, uOwn; varying vec2 vN;
        void main() {
          float r = length(vN), front = exp(-pow(abs(r - 0.15 - 0.8 * sqrt(uAge)) * 11.0, 2.0)) * (1.0 - uAge), hot = smoothstep(0.75, 0.1, r) * (1.0 - uAge) * smoothstep(0.0, 0.15, uAge), edge = smoothstep(1.0, 0.8, r);
          vec2 n = vec2(texture2D(uNoise, vN * 0.55 + vec2(uOwn, -uAge * 0.5)).r, texture2D(uNoise, vN.yx * 0.6 + vec2(uAge * 0.35, uOwn)).r) - 0.5, push = (-vN / max(r, 0.05) * front * 0.030 + n * (hot * 0.045 + front * 0.03)) * edge;
          if (dot(push, push) < 2e-7) discard; gl_FragColor = vec4(texture2D(uCopy, clamp(gl_FragCoord.xy / uScreen + push * vec2(uScreen.y / uScreen.x, 1.0), 0.001, 0.999)).rgb, 1.0);
        }` })));
    o.frustumCulled = false; o.visible = false; o.renderOrder = 6.6; o.onBeforeRender = (renderer) => { // once for each picture, by whichever is drawn first
      if (stamp === renderer.info.render.frame) return; stamp = renderer.info.render.frame; renderer.getDrawingBufferSize(size); if (!copy || copy.image.width !== size.x || copy.image.height !== size.y) { copy?.dispose(); copy = new THREE.FramebufferTexture(size.x, size.y); copy.minFilter = copy.magFilter = THREE.LinearFilter; picture.value = copy; } renderer.copyFramebufferToTexture(copy);
    }; scene.add(o); return { o, u, t: 9, life: 1, big: 0 };
  });
  return {
    burst(x, y, z, big) { const b = pool.find((p) => !p.o.visible) ?? pool.reduce((a, p) => (p.big < a.big ? p : a)); if (b.o.visible && b.big > big) return; Object.assign(b, { t: 0, life: 0.55 + big * 0.022, big }); b.u.uAt.value.set(x, y, z); b.o.position.set(x, y, z); b.u.uOwn.value = Math.random(); b.o.visible = true; },
    update(dt, camera, under, few) {
      for (const b of pool) { if (!b.o.visible) continue; b.t += dt; const k = b.t / b.life, d = camera.position.distanceTo(b.u.uAt.value); if (k >= 1 || under || few < 0.5 || d > 60 + b.big * 26 || d < b.big * 0.6) { b.o.visible = false; continue; } b.u.uAge.value = k; b.u.uSize.value = b.big * 2.6; b.u.uAt.value.y += dt * b.big * 0.35; }
    },
    clear() { for (const b of pool) b.o.visible = false; },
  };
}
