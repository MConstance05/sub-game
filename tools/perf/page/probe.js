// Put into a page before the game loads. Keeps the books on what is asked of the graphics card: memory by kind, graphics programs, passes and uploads,
// without asking the card anything back, so that nothing waits. Nothing here is part of the game.
//
// Memory is what the game asked for, exactly (size, format, mipmaps, samples), counted once however many objects share it. What the driver adds for itself is not in it.
(() => {
  const P = WebGL2RenderingContext.prototype, G = WebGL2RenderingContext;
  const BYTES = new Map([ // bytes for each pixel of an internal format
    [G.R8, 1], [G.R8I, 1], [G.R8UI, 1], [G.R16F, 2], [G.R16I, 2], [G.R16UI, 2], [G.R32F, 4], [G.R32I, 4], [G.R32UI, 4], [G.RG8, 2], [G.RG16F, 4], [G.RG32F, 8], [G.RG32I, 8], [G.RG32UI, 8],
    [G.RGB8, 4], [G.SRGB8, 4], [G.RGB565, 2], [G.R11F_G11F_B10F, 4], [G.RGB9_E5, 4], [G.RGB16F, 8], [G.RGB32F, 16], [G.RGBA8, 4], [G.SRGB8_ALPHA8, 4], [G.RGBA4, 2], [G.RGB5_A1, 2], [G.RGB10_A2, 4], [G.RGBA16F, 8],
    [G.RGBA32F, 16], [G.RGBA8I, 4], [G.RGBA8UI, 4], [G.RGBA32I, 16], [G.RGBA32UI, 16], [G.RGBA16I, 8], [G.RGBA16UI, 8],
    [G.DEPTH_COMPONENT16, 2], [G.DEPTH_COMPONENT24, 4], [G.DEPTH_COMPONENT32F, 4], [G.DEPTH24_STENCIL8, 4], [G.DEPTH32F_STENCIL8, 8], [G.STENCIL_INDEX8, 1],
    [0x8e8c, 1], [0x8e8d, 1], [0x8dbd, 1], /* packed: BC7, BC7 for colours, BC5 */
    [G.RED, 1], [G.RG, 2], [G.RGB, 4], [G.RGBA, 4], [G.DEPTH_COMPONENT, 4], [G.DEPTH_STENCIL, 4], [G.LUMINANCE, 1], [G.ALPHA, 1],
  ]);
  const isDepth = (f) => [G.DEPTH_COMPONENT16, G.DEPTH_COMPONENT24, G.DEPTH_COMPONENT32F, G.DEPTH24_STENCIL8, G.DEPTH32F_STENCIL8, G.DEPTH_COMPONENT, G.DEPTH_STENCIL].includes(f);
  const book = { textures: 0, targets: 0, depth: 0, buffers: 0, renderbuffers: 0, peak: 0, uploads: 0, uploadBytes: 0, programs: 0, compiles: 0, unknown: 0, draws: 0, passes: 0 };
  const things = new Map(), bound = new Map(), kindOf = { tex: 'textures', target: 'targets', depth: 'depth', buf: 'buffers', rb: 'renderbuffers' };
  let unit = 0;
  const total = () => book.textures + book.targets + book.depth + book.buffers + book.renderbuffers;
  const put = (o, k, part, bytes, more) => {
    if (!o) return; let t = things.get(o); if (!t) things.set(o, (t = { k, parts: new Map(), bytes: 0, ...more })); else Object.assign(t, more);
    const was = t.parts.get(part) ?? 0; t.parts.set(part, bytes); t.bytes += bytes - was; book[kindOf[t.k]] += bytes - was; book.peak = Math.max(book.peak, total());
  };
  const move = (o, k) => { const t = things.get(o); if (!t || t.k === k) return; book[kindOf[t.k]] -= t.bytes; t.k = k; book[kindOf[k]] += t.bytes; };
  const drop = (o) => { const t = things.get(o); if (t) { book[kindOf[t.k]] -= t.bytes; things.delete(o); } };
  const wrap = (name, before, after) => { const was = P[name]; if (!was) return; P[name] = function (...a) { before?.call(this, a); const r = was.apply(this, a); after?.call(this, a, r); return r; }; };
  const face = (t) => (t >= G.TEXTURE_CUBE_MAP_POSITIVE_X && t <= G.TEXTURE_CUBE_MAP_NEGATIVE_Z ? G.TEXTURE_CUBE_MAP : t), at = (t) => bound.get(`${unit}:${face(t)}`);
  const size = (f, type) => { const b = BYTES.get(f); if (b === undefined) { book.unknown++; return 4; } return f === G.RGBA && type === G.HALF_FLOAT ? 8 : f === G.RGBA && type === G.FLOAT ? 16 : b; };

  wrap('activeTexture', ([t]) => { unit = t; });
  wrap('bindTexture', ([t, o]) => { bound.set(`${unit}:${t}`, o); });
  wrap('texStorage2D', ([t, levels, f, w, h]) => { levels = Math.floor(levels); let n = 0; for (let l = 0; l < levels; l++) n += Math.max(1, w >> l) * Math.max(1, h >> l) * size(f); put(at(t), isDepth(f) ? 'depth' : 'tex', 'all', n * (t === G.TEXTURE_CUBE_MAP ? 6 : 1), { w, h, d: t === G.TEXTURE_CUBE_MAP ? 6 : 1, f, levels }); });
  wrap('texStorage3D', ([t, levels, f, w, h, d]) => { levels = Math.floor(levels); let n = 0; for (let l = 0; l < levels; l++) n += Math.max(1, w >> l) * Math.max(1, h >> l) * (t === G.TEXTURE_3D ? Math.max(1, d >> l) : d) * size(f); put(at(t), isDepth(f) ? 'depth' : 'tex', 'all', n, { w, h, d, f, levels }); });
  wrap('texImage2D', (a) => { const [t, level, f] = a, long = a.length > 6, s = a[a.length - 1], w = long ? a[3] : s?.videoWidth ?? s?.naturalWidth ?? s?.width ?? 0, h = long ? a[4] : s?.videoHeight ?? s?.naturalHeight ?? s?.height ?? 0; put(at(t), isDepth(f) ? 'depth' : 'tex', `${t}:${level}`, w * h * size(f, long ? a[7] : a[4]), level ? {} : { w, h, d: face(t) === G.TEXTURE_CUBE_MAP ? 6 : 1, f, levels: 1 }); });
  wrap('texImage3D', ([t, level, f, w, h, d]) => put(at(t), 'tex', `${t}:${level}`, w * h * d * size(f), level ? {} : { w, h, d, f, levels: 1 }));
  wrap('compressedTexImage2D', (a) => { const s = a[6]; put(at(a[0]), 'tex', `${a[0]}:${a[1]}`, typeof s === 'number' ? s : s?.byteLength ?? 0, a[1] ? {} : { w: a[3], h: a[4], d: 1, f: a[2], levels: 1, packed: true }); });
  wrap('compressedTexSubImage2D', (a) => { const t = things.get(at(a[0])), n = typeof a[7] === 'number' ? a[7] : a[7]?.byteLength ?? 0; if (t && !t.packed) { t.packed = true; put(at(a[0]), 'tex', 'all', 0); } if (t) put(at(a[0]), 'tex', `${a[0]}:${a[1]}`, n); });
  wrap('generateMipmap', ([t]) => { const o = at(t), q = things.get(o); if (q && !q.parts.has('all') && q.levels === 1) { const whole = q.bytes; put(o, q.k, 'mips', whole / 3, { levels: Math.floor(Math.log2(Math.max(q.w, q.h, 1))) + 1 }); } });
  for (const n of ['texSubImage2D', 'texSubImage3D']) wrap(n, (a) => { book.uploads++; const s = a[a.length - 1]; book.uploadBytes += s?.byteLength ?? (s?.width ?? 0) * (s?.height ?? 0) * 4; });
  wrap('deleteTexture', ([o]) => drop(o));
  for (const n of ['framebufferTexture2D', 'framebufferTextureLayer']) wrap(n, (a) => { const o = n.endsWith('2D') ? a[3] : a[2]; if (o && things.get(o)?.k === 'tex') move(o, 'target'); });
  wrap('bindBuffer', ([t, o]) => { bound.set(`b${t}`, o); });
  wrap('bindVertexArray', () => { bound.delete(`b${G.ELEMENT_ARRAY_BUFFER}`); });
  wrap('bufferData', ([t, d]) => { const n = typeof d === 'number' ? d : d?.byteLength ?? 0; put(bound.get(`b${t}`), 'buf', 'all', n, { index: t === G.ELEMENT_ARRAY_BUFFER }); book.uploads++; book.uploadBytes += typeof d === 'number' ? 0 : n; });
  wrap('bufferSubData', (a) => { book.uploads++; book.uploadBytes += a[4] ? a[4] * (a[2].BYTES_PER_ELEMENT ?? 1) : a[2]?.byteLength ?? 0; });
  wrap('deleteBuffer', ([o]) => drop(o));
  wrap('bindRenderbuffer', ([, o]) => { bound.set('rb', o); });
  wrap('renderbufferStorage', ([, f, w, h]) => put(bound.get('rb'), 'rb', 'all', w * h * size(f), { w, h }));
  wrap('renderbufferStorageMultisample', ([, n, f, w, h]) => put(bound.get('rb'), 'rb', 'all', w * h * size(f) * Math.max(1, n), { w, h, samples: n }));
  wrap('deleteRenderbuffer', ([o]) => drop(o));
  wrap('compileShader', () => { book.compiles++; }); wrap('linkProgram', () => { book.programs++; });
  wrap('bindFramebuffer', () => { book.passes++; });
  const DRAWS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements'];
  // A line of its own in every program of this visit, so that the graphics driver cannot know any of them from an earlier one. It changes nothing in the picture
  if (globalThis.opts?.salt) { const was = P.shaderSource, n = (1 + (parseInt(String(globalThis.opts.salt).replace(/\D/g, '').slice(-8), 10) % 9e6)) * 1e-30; P.shaderSource = function (s, text) { return was.call(this, s, /gl_FragCoord|pc_fragColor|out\s+(highp |mediump |lowp )?vec4/.test(text) && this.getShaderParameter(s, G.SHADER_TYPE) === G.FRAGMENT_SHADER ? text.replace(/\}\s*$/, () => (/pc_fragColor/.test(text) ? `pc_fragColor.r += ${n.toExponential(6)} * gl_FragCoord.x; }` : '}')) : text); }; }
  // Counting only: everything is prepared and counted as usual, but the pictures are not drawn. Without a graphics card that is thirty times faster, and every count is the same
  if (globalThis.opts?.count) for (const n of DRAWS) P[n] = function () { book.draws++; };

  window.__perf = {
    book, total, things,
    memory: () => ({ textures: book.textures, targets: book.targets, depth: book.depth, buffers: book.buffers, renderbuffers: book.renderbuffers, total: total(), peak: book.peak, unknownFormats: book.unknown }),
    // The largest ones: what they are, how large
    largest: (k = 'tex', n = 12) => [...things.values()].filter((t) => t.k === k).sort((a, b) => b.bytes - a.bytes).slice(0, n).map((t) => ({ bytes: t.bytes, w: t.w, h: t.h, d: t.d, levels: t.levels, samples: t.samples })),
    resetPeak() { book.peak = total(); },
    longTasks: [], steps: [], began: performance.now(),
  };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.longTasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
  let was = ''; const look = setInterval(() => { const s = document.getElementById('load-text')?.textContent ?? ''; if (s !== was) { was = s; window.__perf.steps.push([Math.round(performance.now()), s.slice(0, 60)]); } if (s === 'Ready') clearInterval(look); }, 10);
})();
