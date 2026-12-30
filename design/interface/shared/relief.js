// The same chart as a relief seen from an angle, as it could lie on a command table in the submarine. The ground is drawn by the graphics card (one mesh, one small
// shader, only when something changes) and the contacts are drawn over it by the flat chart's own code.
import { Chart } from './chart.js';
import { heights, N, R } from './terrain.js';
import { S, clamp, contacts, spot, strikeKind, schedule, heightAt } from './core.js';
const UP = 1.7, VS = `#version 300 es
in vec3 p; uniform mat4 m; out vec3 w; void main(){ w=p; gl_Position=m*vec4(p.x,p.y*${UP.toFixed(1)},p.z,1.); }`, FS = `#version 300 es
precision highp float; in vec3 w; out vec4 o; uniform vec3 deep,mid,high,land,line; uniform float grid; uniform vec2 far;
void main(){ vec3 dx=dFdx(w),dz=dFdy(w); vec3 n=normalize(cross(vec3(dx.x,dx.y*1.4,dx.z),vec3(dz.x,dz.y*1.4,dz.z))); if(n.y<0.)n=-n; float l=clamp(dot(n,normalize(vec3(-.6,.62,-.5))),0.,1.);
 float h=w.y; vec3 c=h>0.?mix(land*.72,land,clamp(h/140.,0.,1.)):h>-60.?mix(mid,high,(h+60.)/60.):mix(deep,mid,clamp((h+330.)/270.,0.,1.)); c*=.42+l*.95;
 float e=fwidth(h)*.9+.001,k=abs(fract(h/50.+.5)-.5)*50.,big=abs(fract(h/100.+.5)-.5)*100.; float a=(1.-smoothstep(0.,e,k))*.34+(1.-smoothstep(0.,e*1.3,big))*.3; a*=smoothstep(30.,6.,fwidth(h)*2.); if(abs(h)<2.*e)a=.9; c=mix(c,line,clamp(a,0.,.9));
 vec2 q=abs(fract((w.xz+2600.)/1000.+.5)-.5)*1000.,f=fwidth(w.xz); float g=max(1.-smoothstep(0.,f.x,q.x),1.-smoothstep(0.,f.y,q.y)); c=mix(c,line,g*.16*grid);
 float r=length(w.xz); float edge=1.-smoothstep(2560.,2745.,r); c=mix(c,line,(1.-smoothstep(0.,fwidth(r)*1.5,abs(r-2600.)))*.6); o=vec4(c*edge,edge); }`;
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export class Relief extends Chart {
  constructor(canvas, back, theme, opt) { super(canvas, theme, { ...opt, live: false }); this.back = back; this.az = opt.az ?? 0; this.el = opt.el ?? 0.86; this.setup(); this.listen(); this.hold(); }
  setup() {
    const g = (this.gl = this.back.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true })); if (!g) { this.flat = true; return; } const sh = (t, s) => { const q = g.createShader(t); g.shaderSource(q, s); g.compileShader(q); if (!g.getShaderParameter(q, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(q)); return q; };
    const p = (this.prog = g.createProgram()); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p); const M = 384, v = new Float32Array(M * M * 3), ix = new Uint32Array((M - 1) * (M - 1) * 6); let k = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = -R + (i / (M - 1)) * 2 * R, z = -R + (j / (M - 1)) * 2 * R; v[k++] = x; v[k++] = heightAt(x, z); v[k++] = z; } k = 0; for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i; ix[k++] = a; ix[k++] = a + M; ix[k++] = a + 1; ix[k++] = a + 1; ix[k++] = a + M; ix[k++] = a + M + 1; }
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, v, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW); const at = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 3, g.FLOAT, false, 0, 0); this.count = ix.length; this.u = (n) => g.getUniformLocation(p, n); g.enable(g.DEPTH_TEST);
  }
  // the camera looks at (x, z) from the south, `el` above the horizon
  matrix() {
    const far = this.span * 1.24, ce = Math.cos(this.el), se = Math.sin(this.el), sa = Math.sin(this.az), ca = Math.cos(this.az), f = [-sa * ce, -se, -ca * ce], eye = [this.x - f[0] * far, -f[1] * far, this.z - f[2] * far], s = [ca, 0, -sa], u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
    const view = [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -(s[0] * eye[0] + s[1] * eye[1] + s[2] * eye[2]), -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]), f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2], 1];
    const t = 1 / Math.tan(0.42), asp = this.w / this.h, zn = 60, zf = 14000, [T, Rr, B, L] = this.inset, ox = (L - Rr) / this.w, oy = (B - T) / this.h; const pr = [t / asp, 0, 0, 0, 0, t, 0, 0, -ox, -oy, (zf + zn) / (zn - zf), -1, 0, 0, (2 * zf * zn) / (zn - zf), 0]; this.view = view; this.eye = eye; return (this.m = mul(pr, view));
  }
  hold() { if (!this.m) this.matrix(); }
  at(x, y, z) { const m = this.m, Y = y * UP, w = m[3] * x + m[7] * Y + m[11] * z + m[15]; return [((m[0] * x + m[4] * Y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.w, (0.5 - (m[1] * x + m[5] * Y + m[9] * z + m[13]) / w * 0.5) * this.h, w]; }
  px(x, z) { if (!this.m) this.matrix(); return this.at(x, Math.max(0, x * x + z * z < 7e6 ? heightAt(x, z) : 0), z); }
  world(u, v) { let a = this.x, b = this.z; for (let i = 0; i < 14; i++) { const [p, q] = this.at(a, 0, b), [px, py] = this.at(a + 10, 0, b), [zx, zy] = this.at(a, 0, b + 10), A = (px - p) / 10, C = (py - q) / 10, B = (zx - p) / 10, D = (zy - q) / 10, d = A * D - B * C || 1e-6, e = u - p, f = v - q; a += clamp((e * D - f * B) / d, -900, 900); b += clamp((A * f - C * e) / d, -900, 900); } return [a, b]; }
  get k() { if (!this.m) return this.w / this.span; const [a, b] = this.at(this.x, 0, this.z), [c, d] = this.at(this.x + 100 * Math.cos(this.az), 0, this.z - 100 * Math.sin(this.az)); return Math.hypot(c - a, d - b) / 100; }
  dir(x, z, h) { const [a, b] = this.at(x, 0, z), [c, d] = this.at(x + Math.sin(h) * 20, 0, z - Math.cos(h) * 20); return Math.atan2(c - a, -(d - b)); }
  ring(x, z, r, col, dash = [], fill) { const g = this.g; g.beginPath(); for (let i = 0; i <= 72; i++) { const a = (i / 72) * 6.28319; g[i ? 'lineTo' : 'moveTo'](...this.at(x + Math.cos(a) * r, 0, z + Math.sin(a) * r)); } if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = col; g.lineWidth = 1.2; g.setLineDash(dash); g.stroke(); g.setLineDash([]); }
  bearing(c) { const g = this.g, o = S.own, t = this.t, from = this.at(o.x, 0, o.z), to = (a, r) => this.at(o.x + Math.sin(a) * r, 0, o.z - Math.cos(a) * r); for (let i = 0; i < 6; i++) { g.fillStyle = t.bear(0.07 * (0.6 + c.conf)); g.beginPath(); g.moveTo(...from.slice(0, 2)); for (let q = -4; q <= 4; q++) g.lineTo(...to(c.b + (c.w * q) / 4, c.r * (0.45 + i * 0.11)).slice(0, 2)); g.fill(); } g.strokeStyle = t.bear(0.8); g.lineWidth = 1.2; g.beginPath(); g.moveTo(...from.slice(0, 2)); g.lineTo(...to(c.b, c.r * 0.92).slice(0, 2)); g.stroke(); this.tag(t.noise(c), ...to(c.b, c.r * 0.62).slice(0, 2), t.unknown); }
  // how deep a submarine is: a thin line from the surface down to it
  stem(x, z, y, col) { const g = this.g, a = this.at(x, 0, z), b = this.at(x, y, z); g.strokeStyle = col; g.lineWidth = 1.2; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.beginPath(); g.ellipse(b[0], b[1], 5, 3, 0, 0, 7); g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
  paint() {
    const g = this.g, L = S.layers, { w, h, dpr } = this; this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.02; this.taken = []; this.matrix();
    if (this.gl && !this.gl.isContextLost()) { const q = this.gl, t = this.t; if (this.back.width !== this.c.width || this.back.height !== this.c.height) { this.back.width = this.c.width; this.back.height = this.c.height; } q.viewport(0, 0, this.back.width, this.back.height); q.clearColor(0, 0, 0, 0); q.clear(q.COLOR_BUFFER_BIT | q.DEPTH_BUFFER_BIT); q.uniformMatrix4fv(this.u('m'), false, this.m); for (const n of ['deep', 'mid', 'high', 'land', 'line']) q.uniform3fv(this.u(n), t[`c_${n}`]); q.uniform1f(this.u('grid'), L.grid ? 1 : 0); q.drawElements(q.TRIANGLES, this.count, q.UNSIGNED_INT, 0); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (L.sensors) this.sensors(); if (L.routes) this.path(this.t.routeOf(), this.t.route, 0); if (S.set.future && L.missions) this.mission(); if (S.set.future && L.ports) this.harbour(); if (L.contacts) for (const c of contacts) if (c.kind === 'bearing') this.bearing(c);
    for (const c of this.seen()) if (c.kind === 'sub' && c.depth) this.stem(c.x, c.z, -c.depth, this.t.side(c)); this.stem(S.own.x, S.own.z, -S.own.depth, this.t.friend);
    if (L.strike) this.arcs(); this.shots(); for (const c of this.seen()) if (c.x !== undefined) this.contact(c); this.me();
  }
  arcs() { // every missile's way through the air
    const g = this.g, t = this.t, o = S.own, p = S.plan, { list } = schedule(p); for (const [i, q] of list.entries()) { const s = spot(q), k = strikeKind(q.kind), big = q.kind === 'icbm' || q.kind === 'deep', top = big ? 1150 : q.kind === 'hyper' ? 420 : 90, side = big ? 0 : (i % 2 ? -1 : 1) * 110 * (Math.floor(i / 2) + 0.6), dx = s.x - o.x, dz = s.z - o.z, l = Math.hypot(dx, dz) || 1, at = (u) => this.at(o.x + dx * u - (dz / l) * side * Math.sin(Math.PI * u), Math.sin(Math.PI * u) * top / UP, o.z + dz * u + (dx / l) * side * Math.sin(Math.PI * u));
      g.strokeStyle = t.strike; g.lineWidth = big ? 2 : 1.6; g.setLineDash(q.kind === 'hyper' ? [14, 4] : big ? [] : [7, 5]); g.beginPath(); for (let u = 0; u <= 40; u++) g[u ? 'lineTo' : 'moveTo'](...at(u / 40).slice(0, 2)); g.stroke(); g.setLineDash([]); this.ring(s.x, s.z, k.r, t.strike, [], t.strikeFill); if (big) this.tag(k.name, ...this.px(s.x, s.z), t.strike);
      if (p.state === 'run' && p.t > q.go && p.t < q.hit) { const [X, Y] = at((p.t - q.go) / q.fly); g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, 4.5, 0, 7); g.fill(); } }
  }
}
