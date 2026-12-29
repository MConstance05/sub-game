// In the model viewer: each level of detail of a model, what it is made of, and what drawing it costs. opts.ids: which models; opts.time: also how long drawing takes
const T = opts.time && game.stage.renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2'), gl = game.stage.renderer.getContext(), out = [], mid = (l) => (l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : null);
for (const e of inspect.list()) {
  if ((opts.ids && !opts.ids.includes(e.id)) || e.cat === 'world') continue; const levels = []; let wrong = null;
  try { for (let i = 0; i < Math.max(1, e.lods); i++) {
    inspect.apply({ model: e.id, scene: 'plain', t: 0.5, ...(e.lods > 1 && { lod: i }) }); inspect.rig.draw(); const s = inspect.stats(), cpu = [], gpu = [];
    if (opts.time) for (let n = 0; n < 40; n++) { const q = T && gl.createQuery(), a = performance.now(); if (q) gl.beginQuery(T.TIME_ELAPSED_EXT, q); inspect.rig.draw(); if (q) gl.endQuery(T.TIME_ELAPSED_EXT); cpu.push(performance.now() - a); gl.flush(); if (q) { for (let w = 0; w < 400 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); w++) await new Promise((r) => setTimeout(r, 1)); gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); } }
    levels.push({ meshes: s.meshes, triangles: s.triangles, vertices: s.vertices, materials: s.materials, bones: s.bones, draws: s.picture?.calls ?? 0, drawn: s.picture?.triangles ?? 0, textures: s.textures.length, textureBytes: s.memory, largest: [...s.textures].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((x) => `${x.what} ${x.width}x${x.height}`), cpu: mid(cpu), gpu: mid(gpu), size: s.size });
  } } catch (x) { wrong = x.message; } out.push({ id: e.id, name: e.name, cat: e.cat, levels, wrong });
}
return out;
