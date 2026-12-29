// What is in the model files: triangles, vertices, materials, pictures, clips, and how they are packed. node tools/assess/assets.mjs
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const dir = 'src/assets', row = (...a) => console.log(`| ${a.join(' | ')} |`); row('File', 'KB', 'gzip KB', 'Triangles', 'Meshes', 'Materials', 'Pictures (KB)', 'Clips', 'Extensions'); row(...Array(9).fill('---')); let total = 0, zipped = 0;
for (const f of fs.readdirSync(dir, { recursive: true }).filter((q) => fs.statSync(path.join(dir, q)).isFile()).sort((a, b) => fs.statSync(path.join(dir, b)).size - fs.statSync(path.join(dir, a)).size)) {
  const b = fs.readFileSync(path.join(dir, f)), z = zlib.gzipSync(b).length; total += b.length; zipped += z; const kb = (n) => Math.round(n / 1024);
  if (!f.endsWith('.glb')) { row(f, kb(b.length), kb(z), '', '', '', '', '', ''); continue; }
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); let tris = 0; for (const m of j.meshes ?? []) for (const p of m.primitives) tris += (p.indices !== undefined ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count) / 3;
  const pics = (j.images ?? []).reduce((n, i) => n + (j.bufferViews[i.bufferView]?.byteLength ?? 0), 0);
  row(f, kb(b.length), kb(z), Math.round(tris), j.meshes?.length ?? 0, j.materials?.length ?? 0, `${j.images?.length ?? 0} (${kb(pics)})`, j.animations?.length ?? 0, (j.extensionsUsed ?? []).join(', ') || 'none');
}
row('All', Math.round(total / 1024), Math.round(zipped / 1024), '', '', '', '', '', '');
