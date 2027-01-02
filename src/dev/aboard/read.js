// Reads the file of a finished room or hull: the numbers lie in steps, each as the difference to the one before (tools/boat/model/pack.py). No page needed, so a worker can do it
const TYPES = { float32: Float32Array, uint8: Uint8Array, int8: Int8Array, uint32: Uint32Array, uint16: Uint16Array };
//   steps: points and their places in the pictures also as the 16 bit steps they are kept in (raw: 0 to 1 once the card has read it, times `far`, plus `lo`), a third less for the graphics card
export async function unpack(url, steps = false) { // see the end of tools/boat/model/build_room.py
  const b = new Uint8Array(await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), a = {};
  for (const [k, { type, at, rows, each, bytes, kind, lo, step }] of Object.entries(head.arrays)) {
    const array = new TYPES[type](rows * each), all = rows * each, from = 4 + n + at, whole = type !== 'float32', wide = bytes === 2 && !whole, wide4 = each + (each & 1), raw = steps && wide && !k.includes('.') ? new Uint16Array(rows * wide4) : null;
    if (kind === 'high') { let top = 0; for (let i = 0; i < all; i++) { const v = top - (b[from + i] | (b[from + all + i] << 8) | (b[from + 2 * all + i] << 16)); array[i] = v; if (v >= top) top = v + 1; } }
    else for (let c = 0; c < each; c++) { let v = 0; for (let r = 0; r < rows; r++) { const i = c * rows + r, z = b[from + i] | (b[from + all + i] << 8); v += z & 1 ? -((z + 1) >> 1) : z >> 1; if (wide) v &= 0xffff; array[r * each + c] = whole ? v : v * step[c] + lo[c]; if (raw) raw[r * wide4 + c] = v; } }
    a[k] = { array, each, ...(raw && { raw, pad: wide4, lo, far: step.map((q) => q * 65535) }) };
  }
  return { ...head, a };
}
