// Unpacks a finished room away from the picture: see readRoom in room.js
import { unpack } from './read.js';
onmessage = async ({ data: { id, url } }) => { try { const r = await unpack(url, true); postMessage({ id, r }, Object.values(r.a).flatMap((v) => (v.raw ? [v.array.buffer, v.raw.buffer] : [v.array.buffer]))); } catch (e) { postMessage({ id, error: String(e) }); } };
