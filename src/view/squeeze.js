// Makes pictures small on the graphics card, on the card itself, while the game loads: a quarter of the memory for the same number of points. The files stay the small WebP they are, and nothing
// more has to be fetched. Colours and everything else become BC7 (its mode 6: one line of 16 steps between two colours for each 4 x 4 points), slopes become BC5 (two numbers, 8 steps each).
// Every desktop card of the last ten years reads both; where one doesn't, the pictures stay as they were. Used by the detailed people (crewman.js, crewheld.js) and the jet (jetview.js).
//   pack(renderer, texture, 'color' | 'data' | 'slope', { kind }) -> a texture to use in its place, or null. The old one is let go
// kind: for 'color': a second texture whose blue goes into the see-through part of this one (slopes have no room for it)
import * as THREE from 'three';

const FULL = `#version 300 es
  void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
const HEAD = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D; uniform sampler2D uFrom, uKind; uniform int uLevel; uniform bool uCurve, uWithKind; out uvec4 o;
  vec4 at(ivec2 p) { ivec2 size = textureSize(uFrom, uLevel); vec4 c = texelFetch(uFrom, min(p, size - 1), uLevel); if (uCurve) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c.rgb));
    if (uWithKind) { ivec2 other = textureSize(uKind, uLevel); c.a = texelFetch(uKind, min(p, other - 1), uLevel).b; } return c * 255.0; }`;
const BC7 = `${HEAD}
  vec4 P[16]; const int W[16] = int[16](0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64);
  struct Ends { ivec4 a, b; int pa, pb; }; // seven bits for each colour, and one more that all four of them share
  void lay(vec4 e, out ivec4 q, out int p) { float best = 1e9; for (int k = 0; k < 2; k++) { ivec4 t = clamp(ivec4(floor((e - float(k)) * 0.5 + 0.5)), ivec4(0), ivec4(127)); vec4 d = vec4(t * 2 + k) - e; float off = dot(d, d); if (off < best) { best = off; q = t; p = k; } } }
  Ends ends(vec4 a, vec4 b) { Ends e; lay(clamp(a, 0.0, 255.0), e.a, e.pa); lay(clamp(b, 0.0, 255.0), e.b, e.pb); return e; }
  float choose(Ends e, out int n[16]) { // the nearest of the 16 steps for every point; how far off they are together
    ivec4 a = e.a * 2 + e.pa, b = e.b * 2 + e.pb; vec4 way = vec4(b - a); float l = dot(way, way), off = 0.0;
    for (int i = 0; i < 16; i++) { float t = l > 0.0 ? clamp(dot(P[i] - vec4(a), way) / l, 0.0, 1.0) : 0.0; int g = int(t * 15.0 + 0.5), pick = g; float best = 1e9;
      for (int k = max(0, g - 1); k <= min(15, g + 1); k++) { vec4 d = vec4(((64 - W[k]) * a + W[k] * b + 32) >> 6) - P[i]; float q = dot(d, d); if (q < best) { best = q; pick = k; } } n[i] = pick; off += best; } return off; }
  void main() {
    ivec2 from = ivec2(gl_FragCoord.xy) * 4; vec4 mid = vec4(0.0), lo = vec4(255.0), hi = vec4(0.0); for (int i = 0; i < 16; i++) { P[i] = at(from + ivec2(i & 3, i >> 2)); mid += P[i] / 16.0; lo = min(lo, P[i]); hi = max(hi, P[i]); }
    mat4 c = mat4(0.0); for (int i = 0; i < 16; i++) { vec4 d = P[i] - mid; c += outerProduct(d, d); } vec4 way = hi - lo + 0.01; for (int k = 0; k < 8; k++) { vec4 t = c * way; float l = max(max(abs(t.x), abs(t.y)), max(abs(t.z), abs(t.w))); if (l < 1e-4) break; way = t / l; } way = normalize(way);
    float s = 1e9, t = -1e9; for (int i = 0; i < 16; i++) { float k = dot(P[i] - mid, way); s = min(s, k); t = max(t, k); }
    int n[16], m[16]; Ends e = ends(mid + way * s, mid + way * t); float off = choose(e, n);
    for (int k = 0; k < 2; k++) { // with those steps, the two ends that fit best
      float aa = 0.0, bb = 0.0, ab = 0.0; vec4 u = vec4(0.0), v = vec4(0.0); for (int i = 0; i < 16; i++) { float w = float(W[n[i]]) / 64.0, x = 1.0 - w; aa += x * x; bb += w * w; ab += x * w; u += P[i] * x; v += P[i] * w; }
      float det = aa * bb - ab * ab; if (abs(det) < 1e-4) break; Ends f = ends((u * bb - v * ab) / det, (v * aa - u * ab) / det); float now = choose(f, m); if (now >= off) break; off = now; e = f; n = m; }
    if (n[0] > 7) { ivec4 q = e.a; e.a = e.b; e.b = q; int p = e.pa; e.pa = e.pb; e.pb = p; for (int i = 0; i < 16; i++) n[i] = 15 - n[i]; } // the first step has one bit less
    uvec4 a = uvec4(e.a), b = uvec4(e.b); o = uvec4(64u | a.r << 7 | b.r << 14 | a.g << 21 | b.g << 28, b.g >> 4 | a.b << 3 | b.b << 10 | a.a << 17 | b.a << 24 | uint(e.pa) << 31, uint(e.pb) | uint(n[0]) << 1, 0u);
    for (int i = 1; i < 8; i++) o.z |= uint(n[i]) << (i * 4); for (int i = 8; i < 16; i++) o.w |= uint(n[i]) << ((i - 8) * 4);
  }`;
const BC5 = `${HEAD}
  uvec2 one(float v[16]) { float lo = 255.0, hi = 0.0; for (int i = 0; i < 16; i++) { lo = min(lo, v[i]); hi = max(hi, v[i]); } uint a = uint(hi + 0.5), b = uint(lo + 0.5); uvec2 q = uvec2(a | b << 8, 0u); if (a == b) return q;
    for (int i = 0; i < 16; i++) { int k = int((float(a) - v[i]) / float(a - b) * 7.0 + 0.5); uint n = k <= 0 ? 0u : k >= 7 ? 1u : uint(k + 1); int at = 16 + i * 3; if (at < 32) { q.x |= n << at; if (at > 29) q.y |= n >> (32 - at); } else q.y |= n << (at - 32); } return q; }
  void main() { ivec2 from = ivec2(gl_FragCoord.xy) * 4; float x[16], y[16]; for (int i = 0; i < 16; i++) { vec4 c = at(from + ivec2(i & 3, i >> 2)); x[i] = c.r; y[i] = c.g; } o = uvec4(one(x), one(y)); }`;

// What happens beyond the edge of a picture has to stay as it was: models come with places outside 0 to 1, and repeat there
const EDGE = { [THREE.RepeatWrapping]: 'REPEAT', [THREE.MirroredRepeatWrapping]: 'MIRRORED_REPEAT', [THREE.ClampToEdgeWrapping]: 'CLAMP_TO_EDGE' };

const programs = new WeakMap(); // one set for each graphics context
const checked = (gl, t) => { if (t && !t.sure) { for (const p of [t.bc7, t.bc5]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { programs.delete(gl); throw new Error(`squeeze: ${gl.getProgramInfoLog(p)}`); } t.sure = true; } return t; };
const tools = (gl) => checked(gl, begun(gl));
// Asks for the programs without waiting for them, so that they are built while the files are still on their way
export const readyToPack = (renderer) => { begun(renderer.getContext()); };
function begun(gl) {
  if (programs.has(gl)) return programs.get(gl); const seven = gl.getExtension('EXT_texture_compression_bptc'), five = gl.getExtension('EXT_texture_compression_rgtc'); let t = null;
  if (seven && five) { const make = (text) => { const p = gl.createProgram(); for (const [kind, s] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, text]]) { const q = gl.createShader(kind); gl.shaderSource(q, s); gl.compileShader(q); gl.attachShader(p, q); gl.deleteShader(q); } gl.linkProgram(p); return p; }; t = { seven, five, bc7: make(BC7), bc5: make(BC5), empty: gl.createVertexArray() }; }
  programs.set(gl, t); return t;
}
export const canPack = (renderer) => { const gl = renderer.getContext(); return !!(gl.getExtension('EXT_texture_compression_bptc') && gl.getExtension('EXT_texture_compression_rgtc')); };
// Lets the programs go once everything is packed
export function packed(renderer) { const gl = renderer.getContext(), t = programs.get(gl); if (t) { gl.deleteProgram(t.bc7); gl.deleteProgram(t.bc5); gl.deleteVertexArray(t.empty); } programs.delete(gl); }

export function pack(renderer, texture, what, { kind = null } = {}) {
  const gl = renderer.getContext(), t = tools(gl), { width: w, height: h } = texture.image ?? {}; if (!t || !w || w % 4 || h % 4) return null;
  renderer.initTexture(texture); if (kind) renderer.initTexture(kind); const raw = (x) => renderer.properties.get(x).__webglTexture; if (!raw(texture)) return null;
  const curve = texture.colorSpace === THREE.SRGBColorSpace, format = what === 'slope' ? t.five.COMPRESSED_RED_GREEN_RGTC2_EXT : curve ? t.seven.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : t.seven.COMPRESSED_RGBA_BPTC_UNORM_EXT, p = what === 'slope' ? t.bc5 : t.bc7, levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
  const blocks = gl.createTexture(), frame = gl.createFramebuffer(), shelf = gl.createBuffer(), out = gl.createTexture(), bw = w / 4, bh = h / 4, U = (n) => gl.getUniformLocation(p, n);
  try {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, blocks); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, bw, bh); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, blocks, 0);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, shelf); gl.bufferData(gl.PIXEL_PACK_BUFFER, bw * bh * 16, gl.STREAM_COPY);
    gl.bindTexture(gl.TEXTURE_2D, out); gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl[EDGE[texture.wrapS]]], [gl.TEXTURE_WRAP_T, gl[EDGE[texture.wrapT]]]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(texture.anisotropy, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.useProgram(p); gl.bindVertexArray(t.empty); for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.CULL_FACE, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(c); gl.colorMask(true, true, true, true); gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.uniform1i(U('uFrom'), 0); gl.uniform1i(U('uKind'), 1); gl.uniform1i(U('uCurve'), curve ? 1 : 0); gl.uniform1i(U('uWithKind'), kind ? 1 : 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, raw(kind ?? texture)); gl.activeTexture(gl.TEXTURE0);
    for (let l = 0; l < levels; l++) {
      const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), x = Math.ceil(lw / 4), y = Math.ceil(lh / 4); gl.bindTexture(gl.TEXTURE_2D, raw(texture)); gl.viewport(0, 0, x, y); gl.uniform1i(U('uLevel'), l); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, shelf); gl.readPixels(0, 0, x, y, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, shelf); gl.bindTexture(gl.TEXTURE_2D, out); gl.compressedTexSubImage2D(gl.TEXTURE_2D, l, 0, 0, lw, lh, format, x * y * 16, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    }
    const wrong = gl.getError(); if (wrong) throw new Error(`squeeze: ${wrong}`);
  } catch (e) { gl.deleteTexture(out); console.warn(e); return null; } finally { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.deleteFramebuffer(frame); gl.deleteTexture(blocks); gl.deleteBuffer(shelf); renderer.resetState(); }
  const small = new THREE.ExternalTexture(out); Object.assign(small, { colorSpace: texture.colorSpace, flipY: false, name: texture.name, wrapS: texture.wrapS, wrapT: texture.wrapT, channel: texture.channel }); small.userData.size = [w, h]; small.addEventListener('dispose', () => gl.deleteTexture(out)); return small;
}

// Several pictures of one kind (see pack), in place of which the packed ones are used; packed once more when the card was taken away and has come back. Where the card cannot read them, or without one, they stay as they are
export function packAll(renderer, was, what = 'data') {
  if (!renderer || !canPack(renderer)) return was; const now = was.map((t) => pack(renderer, t, what)); packed(renderer); if (now.includes(null)) { for (const t of now) t?.dispose(); return was; } for (const t of was) t.dispose();
  renderer.domElement.addEventListener('webglcontextrestored', () => { now.forEach((t, i) => { was[i].needsUpdate = true; t.sourceTexture = pack(renderer, was[i], what).sourceTexture; was[i].dispose(); }); packed(renderer); }); return now;
}
// The skin of an animal, in place: colours and shine as above, slopes as two numbers. Three.js works out the third one where the format of the picture says that there are two
export function packSkin(renderer, paint) {
  const { map, normalMap, roughnessMap, metalnessMap } = paint, flat = [map, roughnessMap].filter(Boolean), now = packAll(renderer, flat); if (now === flat) return; paint.map = now[0]; if (roughnessMap) paint.roughnessMap = now[1]; if (metalnessMap) { if (metalnessMap !== roughnessMap) throw new Error('shine and metal share one picture'); paint.metalnessMap = now[1]; }
  const one = [normalMap], [slopes] = packAll(renderer, one, 'slope'); if (slopes !== normalMap) { slopes.format = THREE.RED_GREEN_RGTC2_Format; paint.normalMap = slopes; }
}

// Paint that is drawn while the game loads (missiles, torpedoes, mines, aircraft) and never changes after that. `painted` notes such a picture; once everything is there all of them are packed in place: every
// material keeps the picture it has, and only what lies on the card is a quarter as large. What is drawn later, and all of it after the card was taken away for a moment, is packed by the next call, or stays as it is
const paints = new Set();
export const painted = (texture) => { paints.add(texture); texture.addEventListener('dispose', () => paints.delete(texture)); return texture; };
export async function packPaints(renderer, rest = () => {}) { // rest: waited for after every few of them, so that the page goes on answering
  if (!canPack(renderer)) return 0; let n = 0;
  for (const t of paints) {
    const mine = renderer.properties.get(t); if (mine.packed && mine.packed === mine.__webglTexture) continue; const small = pack(renderer, t, 'color'); if (!small) continue;
    renderer.getContext().deleteTexture(mine.__webglTexture); mine.packed = mine.__webglTexture = small.sourceTexture; if (++n % 4 === 0) await rest();
  }
  packed(renderer); return n;
}
