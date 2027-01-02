// The camera passing through the surface. While the lens is half under, the scene is drawn twice, once
// in air and once in water, and joined along a wavy waterline. After surfacing, water runs off the glass.
import * as THREE from 'three';
import { shared, waveHeight } from './water.js';

const GLASS = 2.4, APART = 0.5, RUN_OFF = 2.6; // metres to the glass; how far from the surface each half of a split picture is taken; seconds for the glass to clear

export function createWaterline(renderer) {
  const u = { uAir: { value: null }, uLine: { value: new THREE.Vector4() }, uWave: { value: new THREE.Vector3() }, uSplit: { value: 0 }, uWet: { value: 0 }, uAdapt: { value: 0 }, uAspect: { value: 1 }, uTime: shared.uTime, uNormals: shared.uNormals, uDaylight: shared.uAir };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
    vertexShader: 'varying vec2 vN; void main() { vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vN; uniform sampler2D uAir, uNormals; uniform vec4 uLine; uniform vec3 uWave, uDaylight; uniform float uSplit, uWet, uAdapt, uAspect, uTime;
      float film(vec2 p) { // sheets and rivulets sliding down the glass
        float a = texture2D(uNormals, vec2(p.x * 0.42 + 0.03 * sin(p.y * 5.0), p.y * 0.09 + uTime * 0.11)).b;
        float b = texture2D(uNormals, vec2(p.x * 1.1, p.y * 0.3 + uTime * 0.2)).b;
        return smoothstep(0.98 - uWet * 0.62, 1.12 - uWet * 0.5, a * 0.72 + b * 0.4);
      }
      void main() {
        vec2 uv = vN * 0.5 + 0.5, bend = vec2(0.0); float h = 1.0, edge = 0.0, shine = 0.0;
        if (uSplit > 0.5) {
          float wave = vN.x < 0.0 ? mix(uWave.y, uWave.x, -vN.x) : mix(uWave.y, uWave.z, vN.x);
          float x = vN.x * uAspect;
          h = uLine.x + vN.x * uLine.y + vN.y * uLine.z - wave + 0.035 * sin(x * 2.3 + uTime * 2.6) + 0.018 * sin(x * 5.9 - uTime * 4.1) + 0.05 * (texture2D(uNormals, vec2(x * 0.16 + uTime * 0.05, uTime * 0.07)).b - 0.5);
          if (h < 0.0) { // under water: only the dark lip where the surface climbs the glass. The two halves run into each other over a finger of water, never along a line
            gl_FragColor = vec4(0.0, 0.05, 0.08, 0.35 * smoothstep(-0.16, 0.0, h));
            return;
          }
          edge = exp(-h * 9.0);
          bend.y += edge * 0.022;
        }
        if (uWet > 0.0) {
          vec2 p = vec2(vN.x * uAspect, vN.y); float e = 0.02, f = film(p);
          vec2 g = vec2(film(p + vec2(e, 0.0)) - f, film(p + vec2(0.0, e)) - f);
          bend += g * 0.042; shine = clamp(g.y - g.x, 0.0, 1.0) * 0.22 * uWet;
        }
        vec3 c = texture2D(uAir, clamp(uv + bend, 0.001, 0.999)).rgb;
        c = c * (1.0 + uAdapt) + (shine + vec3(0.55, 0.8, 0.85) * edge * 0.10) * uDaylight;
        gl_FragColor = vec4(c, uSplit > 0.5 ? smoothstep(0.0, 0.055, h) : 1.0);
      }`,
  }));
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), flat = new THREE.Camera(), size = new THREE.Vector2(), f = new THREE.Vector3(), r = new THREE.Vector3(), up = new THREE.Vector3();
  scene.add(quad);
  let copy = null, last = null, wet = 0, adapt = 0;
  const seat = new THREE.Vector3(), corner = (sx, sy) => u.uLine.value.x + sx * u.uLine.value.y + sy * u.uLine.value.z - (sx < 0 ? u.uWave.value.x : u.uWave.value.z);

  // Each half of a split picture is drawn only as far as it can be seen. The line at which the glass meets the sea, as a height from 0 to 1: lowest and
  // highest across the screen, or null where the camera hangs too far over to say
  function band() {
    const { x: mid, y: side, z: tall } = u.uLine.value, w = u.uWave.value; if (tall < 0.2) return null;
    const at = [(w.x - mid + side) / tall, (w.y - mid) / tall, (w.z - mid - side) / tall], ripple = 0.11 / tall; // the small ripples of the shader above
    return [(Math.min(...at) - ripple) * 0.5 + 0.5, (Math.max(...at) + ripple) * 0.5 + 0.5];
  }
  const only = (from, to) => { renderer.getSize(size); const a = Math.floor(Math.max(0, from) * size.y), b = Math.ceil(Math.min(1, to) * size.y); renderer.setScissor(0, a, size.x, Math.max(1, b - a)); renderer.setScissorTest(true); };
  const BENT = 0.06, SEEN_BENT = 0.3; // how far away, in heights of the screen, the wet glass can bend the picture, and the wall of a hollow under water

  function grab() {
    renderer.getDrawingBufferSize(size);
    if (!copy || copy.image.width !== size.x || copy.image.height !== size.y) { copy?.dispose(); copy = new THREE.FramebufferTexture(size.x, size.y); copy.minFilter = copy.magFilter = THREE.LinearFilter; u.uAir.value = copy; }
    renderer.copyFramebufferToTexture(copy);
  }

  return {
    // Whose eyes these are. null: a camera in its big glass. { lens, aside }: somebody on foot, whose eyes get wet only where they are. { dry: true }: somebody inside a boat who looks out, with no sea at their eyes however high it stands outside
    eyes: null,
    // onCross(up) is called once each time the lens goes through the surface
    update(dt, camera, time, onCross) {
      const c = camera.position, under = !this.eyes?.dry && c.y < waveHeight(c.x, c.z, time);
      const cut = !last || Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z) > 25; // a jump to another view is not a crossing
      wet = Math.max(0, wet - dt / RUN_OFF); adapt *= Math.exp(-dt * 2.2);
      if (cut || under) wet = 0;
      if (cut) adapt = 0;
      if (!cut && under !== last.under) { if (!under) { wet = 1; adapt = 0.18; } onCross?.(!under); }
      last = { x: c.x, y: c.y, z: c.z, under };
    },
    clear() { last = null; wet = adapt = 0; },
    warm: () => renderer.compileAsync(scene, flat),
    // light(under) sets the scene up for air or water
    render(world, camera, time, light) {
      camera.updateMatrixWorld(); if (this.eyes?.dry) { light(false); renderer.render(world, camera); return; }
      const LENS = this.eyes?.lens ?? GLASS, ASIDE = this.eyes?.aside ?? APART, e = camera.matrixWorld.elements, c = camera.position, t = Math.tan((camera.fov * Math.PI) / 360) * LENS, w = t * camera.aspect;
      r.set(e[0], e[1], e[2]); up.set(e[4], e[5], e[6]); f.set(-e[8], -e[9], -e[10]);
      const at = (s) => waveHeight(c.x + f.x * LENS + r.x * w * s, c.z + f.z * LENS + r.z * w * s, time);
      u.uLine.value.set(c.y + f.y * LENS, r.y * w, up.y * t, 0); u.uWave.value.set(at(-1), at(0), at(1)); u.uAspect.value = camera.aspect;
      const h = [corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)], split = Math.min(...h) < 0.15 && Math.max(...h) > -0.15;
      const sea = waveHeight(c.x, c.z, time);
      if (!split) {
        const under = c.y < sea;
        light(under); renderer.render(world, camera);
        if (under || (wet <= 0 && adapt < 0.01)) return;
        grab();
      } else {
        seat.copy(c);
        const line = band();
        if (line) only(line[0] - BENT, 1);
        c.y = Math.max(seat.y, sea + ASIDE); light(false); renderer.render(world, camera); grab();
        if (line) only(0, line[1] + (shared.uDeeps.value > 0 ? SEEN_BENT : 0.01));
        c.y = Math.min(seat.y, sea - ASIDE); light(true); renderer.render(world, camera); renderer.setScissorTest(false);
        c.copy(seat); camera.updateMatrixWorld();
      }
      u.uSplit.value = split ? 1 : 0; u.uWet.value = wet; u.uAdapt.value = adapt;
      const auto = renderer.autoClear;
      renderer.autoClear = false; renderer.render(scene, flat); renderer.autoClear = auto;
    },
  };
}
