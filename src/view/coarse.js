// Clouds of water and smoke are worked out step by step along every line of sight, which is slow over a whole large screen.
// They are soft, so they are drawn into a smaller picture first and laid over the scene from there, with their distance, so
// that whatever stands in front still hides them sharply.
import * as THREE from 'three';

const MOST = { low: 0.6e6, medium: 1e6, high: 2.6e6 }; // pixels in the smaller picture
// Builds the programs for drawing `inner` into `to`. For the screen they would be different ones
export function buildFor(renderer, inner, camera, to) { const was = renderer.getRenderTarget(); renderer.setRenderTarget(to); const done = renderer.compileAsync(inner, camera); renderer.setRenderTarget(was); return done; }
export const coarseness = { quality: 'high', most: 0, share: 1, crowd: { deep: 0, smoke: 0 } }; // crowd: how much there is to draw, in columns of water at their thickest. More than one or two share the work between them. most: for trying out other numbers of pixels. share: less of them, for what is thin and blurred. The same for everything in a frame, since the picture is made anew when its size changes
export const crowded = () => { const n = coarseness.crowd.deep + coarseness.crowd.smoke; return n < 1.7 ? 1 : n < 3 ? 0.6 : n < 4.5 ? 0.36 : 0.24; };
// While only a strip of the screen is drawn (waterline.js), only the same strip of a smaller picture is worked out, and a few pixels round it
const strip = new THREE.Vector4(), whole = new THREE.Vector2();
export function sameStrip(renderer, to) {
  to.scissorTest = renderer.getScissorTest(); if (!to.scissorTest) return;
  renderer.getScissor(strip); renderer.getSize(whole); const k = to.height / whole.y, a = Math.max(0, Math.floor(strip.y * k) - 4), b = Math.min(to.height, Math.ceil((strip.y + strip.w) * k) + 4); to.scissor.set(0, a, to.width, b - a);
}
let target = null;
const size = new THREE.Vector2(), was = new THREE.Color();

// `volume` is a material that writes outColor, and its place with place(). Returns the mesh to put in the scene, whose
// material has the same uniforms
export function coarse(volume, geometry) {
  target ??= new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  target.textures[1].minFilter = target.textures[1].magFilter = THREE.NearestFilter;
  volume.fragmentShader = volume.fragmentShader.replace('out vec4 outColor;', 'layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outFar;')
    .replace(/void place\(vec3 w\) \{[^}]*\}/, 'void place(vec3 w) { outFar = vec4((projectionMatrix * viewMatrix * vec4(w, 1.0)).w, 0.0, 0.0, 1.0); }')
    .replace('void main()', 'void volume()') + `\nvoid main() { outFar = vec4(0.0); volume(); outColor = clamp(outColor, 0.0, 1.0); ${volume.premultipliedAlpha ? '' : 'outColor.rgb *= outColor.a;'} }`;
  Object.assign(volume, { blending: THREE.NoBlending, transparent: false, depthTest: false, depthWrite: false });
  const inner = new THREE.Scene(), body = new THREE.Mesh(geometry, volume); body.frustumCulled = false; body.layers.enableAll(); inner.add(body); // on every layer, so that warm.js, which draws on one of its own, draws this too: the card gets a program fully ready only when it is first drawn with
  const u = { ...volume.uniforms, uCol: { value: target.textures[0] }, uFar: { value: target.textures[1] }, uTexel: { value: new THREE.Vector2() }, uSoft: { value: 0 } };
  const show = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, glslVersion: THREE.GLSL3, uniforms: u, vertexShader: volume.vertexShader,
    fragmentShader: /* glsl */ `out vec4 outColor; uniform sampler2D uCol, uFar; uniform vec2 uTexel; uniform float uSoft; uniform mat4 projectionMatrix;
      void main() {
        vec2 uv = gl_FragCoord.xy * uTexel; vec4 c = texture(uCol, uv); if (c.a < 0.004) discard; float d = texture(uFar, uv).r;
        vec2 texel = 1.0 / vec2(textureSize(uCol, 0)); for (int i = 0; i < 9; i++) { float e = texture(uFar, uv + vec2(i % 3 - 1, i / 3 - 1) * texel).r; if (e > 0.0 && (d <= 0.0 || e < d)) d = e; } // the distance is grainy: the nearest of its neighbours keeps the edge at the sea from breaking up into dots
        if (uSoft > 0.0) { vec4 m = vec4(0.0); for (int i = 0; i < 4; i++) m += texture(uCol, uv + (vec2(i % 2, i / 2) - 0.5) * 1.3 * texel); c = mix(c, m * 0.25, uSoft); } // worked out in fewer steps, it is grainy too
        if (d <= 0.0) discard;
        gl_FragDepth = clamp((projectionMatrix[3][2] - projectionMatrix[2][2] * d) / d * 0.5 + 0.5, 0.0, 1.0); outColor = c;
      }`,
  }));
  show.onBeforeRender = (renderer, _, camera) => {
    renderer.getDrawingBufferSize(size); u.uTexel.value.set(1 / size.x, 1 / size.y); u.uSoft.value = +(crowded() < 1);
    const k = Math.sqrt(crowded() * Math.min(1, coarseness.share * (coarseness.most || (MOST[coarseness.quality] ?? MOST.high)) / (size.x * size.y))), w = Math.max(2, Math.round(size.x * k)), h = Math.max(2, Math.round(size.y * k));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    const to = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(was);
    sameStrip(renderer, target); renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.render(inner, camera);
    renderer.setClearColor(was, alpha); renderer.autoClear = auto; renderer.setRenderTarget(to);
  };
  show.userData.dispose = () => { volume.dispose(); show.material.dispose(); };
  show.compile = (renderer, camera) => buildFor(renderer, inner, camera, target);
  return show;
}
