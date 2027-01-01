// Unpacks a finished room away from the picture: see readRoom in room.js
import { unpack } from './read.js';
onmessage = async ({ data: { id, url } }) => { try { const r = await unpack(url); postMessage({ id, r }, Object.values(r.a).map((v) => v.array.buffer)); } catch (e) { postMessage({ id, error: String(e) }); } };
