// Clouds of water and smoke are worked out step by step along every line of sight, which is slow over a whole large screen.
// They are soft, so they are drawn into a smaller picture first and laid over the scene from there, with their distance, so
// that whatever stands in front still hides them sharply.
import * as THREE from 'three';

const MOST = { low: 0.6e6, medium: 1e6, high: 2.6e6 }; // pixels in the smaller picture
// Builds the programs for drawing `inner` into `to`. For the screen they would be different ones
export function buildFor(renderer, inner, camera, to) { const was = renderer.getRenderTarget(); renderer.setRenderTarget(to); const done = renderer.compileAsync(inner, camera); renderer.setRenderTarget(was); return done; }
export const coarseness = { quality: 'high', most: 0, share: 1 }; // most: for trying out other numbers of pixels. share: less of them, for what is thin and blurred. The same for everything in a frame, since the picture is made anew when its size changes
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
  const u = { ...volume.uniforms, uCol: { value: target.textures[0] }, uFar: { value: target.textures[1] }, uTexel: { value: new THREE.Vector2() } };
  const show = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, glslVersion: THREE.GLSL3, uniforms: u, vertexShader: volume.vertexShader,
    fragmentShader: /* glsl */ `out vec4 outColor; uniform sampler2D uCol, uFar; uniform vec2 uTexel; uniform mat4 projectionMatrix;
      void main() {
        vec2 uv = gl_FragCoord.xy * uTexel; vec4 c = texture(uCol, uv); float d = texture(uFar, uv).r;
        for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? 1.0 : -1.0, i % 2 == 0 ? 1.0 : -1.0) * 0.75 / vec2(textureSize(uCol, 0)); float e = texture(uFar, uv + o).r; if (e > 0.0 && (d <= 0.0 || e < d)) d = e; }
        if (c.a < 0.004 || d <= 0.0) discard;
        gl_FragDepth = clamp((projectionMatrix[3][2] - projectionMatrix[2][2] * d) / d * 0.5 + 0.5, 0.0, 1.0); outColor = c;
      }`,
  }));
  show.onBeforeRender = (renderer, _, camera) => {
    renderer.getDrawingBufferSize(size); u.uTexel.value.set(1 / size.x, 1 / size.y);
    const k = Math.min(1, Math.sqrt(coarseness.share * (coarseness.most || (MOST[coarseness.quality] ?? MOST.high)) / (size.x * size.y))), w = Math.max(2, Math.round(size.x * k)), h = Math.max(2, Math.round(size.y * k));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    const to = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(was);
    renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.render(inner, camera);
    renderer.setClearColor(was, alpha); renderer.autoClear = auto; renderer.setRenderTarget(to);
  };
  show.compile = (renderer, camera) => buildFor(renderer, inner, camera, target);
  return show;
}
