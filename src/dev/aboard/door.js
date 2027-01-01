// The watertight doors in motion. Their leaves are pieces of the rooms themselves (tools/boat/model/leaf.py), so that they have the paint, the shadows and the lamps of the walls round them: the whole leaf
// belongs to the room it swings into, towards the stern, and the other room has a copy of the side it sees, used while only that room is drawn. Here the wheel turns before the leaf swings
import * as THREE from 'three';
import { hinge } from '../boats/shapes.js';
const AT = 0.19, M = new THREE.Matrix4(), A = new THREE.Matrix4(), W = new THREE.Matrix4(); // where the plate stands when shut, from the middle of the wall
const about = (to, axis, [x, y, z], by) => (axis === 'y' ? to.makeRotationY(by) : to.makeRotationZ(by)).premultiply(M.makeTranslation(x, y, z)).multiply(M.makeTranslation(-x, -y, -z));
/** How far the leaf opens: about 103 degrees, or `swing` of the door where something stands beside it */
export const swing = (d) => d.swing ?? 1.8;
// d: the door of the description; `into`, `from`: the zones towards the stern and towards the bow
export function createDoor(d, into, from) {
  const far = swing(d), at = hinge(d), mid = [d.at[0], d.at[1] + (d.top + d.sill) / 2, d.at[2] + AT], put = (room, o, which, gone) => { const now = `${o.toFixed(4)} ${gone}`; if (!room || !room.movers.has(`${which}.${d.id}`) || (room.stand ??= new Map()).get(d.id) === now) return; room.stand.set(d.id, now);
    const a = Math.min(1, o / 0.2), b = Math.max(0, (o - 0.2) / 0.8), swing = about(W, 'y', at, -far * b * b * (3 - 2 * b)).clone(), still = o <= 0; room.pose(`${which}.${d.id}`, still ? null : swing, gone);
    for (const [name, way] of [['wheel', -1], ['far', 1]]) room.pose(`${which}.${d.id}.${name}`, still ? null : about(A, 'z', mid, way * a * 4.4).premultiply(swing), gone); };
  // o: 0 shut to 1 open. The first fifth turns the wheel, the rest swings the leaf
  return { id: d.id, at, set(o, rooms) { const near = rooms.room(into), seen = !!near && rooms.see.has(into); put(near, o, 'door', false); put(rooms.room(from), o, 'back', seen); } };
}
