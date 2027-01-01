// Reads the file of a finished room or hull: the numbers lie in steps, each as the difference to the one before (tools/boat/model/pack.py). No page needed, so a worker can do it
const TYPES = { float32: Float32Array, uint8: Uint8Array, int8: Int8Array, uint32: Uint32Array, uint16: Uint16Array };
export async function unpack(url) { // see the end of tools/boat/model/build_room.py
  const b = new Uint8Array(await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), a = {};
  for (const [k, { type, at, rows, each, bytes, kind, lo, step }] of Object.entries(head.arrays)) {
    const array = new TYPES[type](rows * each), all = rows * each, from = 4 + n + at, whole = type !== 'float32', wide = bytes === 2 && !whole;
    if (kind === 'high') { let top = 0; for (let i = 0; i < all; i++) { const v = top - (b[from + i] | (b[from + all + i] << 8) | (b[from + 2 * all + i] << 16)); array[i] = v; if (v >= top) top = v + 1; } }
    else for (let c = 0; c < each; c++) { let v = 0; for (let r = 0; r < rows; r++) { const i = c * rows + r, z = b[from + i] | (b[from + all + i] << 8); v += z & 1 ? -((z + 1) >> 1) : z >> 1; if (wide) v &= 0xffff; array[r * each + c] = whole ? v : v * step[c] + lo[c]; } }
    a[k] = { array, each };
  }
  return { ...head, a };
}
