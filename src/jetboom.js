// The boom of a fighter jet that flies faster than sound. Behind it trails a cone of pressure that sweeps over everything: nobody hears the jet
// coming, and then the bang arrives with the edge of the cone, one bang for each time it goes over. Called every frame with what is in sight.
import { JET } from './sim/constants.js';

const HEARD = 4500; // metres to the side of its path
export function createJetBooms(bang) { // bang(place, metres away, seconds late)
  let was = new Map(), ear = null;
  return (s, at) => {
    const now = new Map(), jumped = !ear || Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) > 150; ear = { x: at.x, y: at.y, z: at.z }; // the view went somewhere else: nothing swept over it
    for (const q of s?.ac ?? []) {
      if (q.ak !== 2 || q.fa || !(q.v >= JET.mach * (was.get(q.i)?.on ? 0.96 : 1))) { if (q.ak === 2) now.set(q.i, { on: false }); continue; }
      const c = Math.cos(q.p), dx = at.x - q.x, dy = at.y - q.y, dz = at.z - q.z, along = -(dx * Math.sin(q.h) * c + dy * Math.sin(q.p) - dz * Math.cos(q.h) * c), d = Math.hypot(dx, dy, dz), side = Math.sqrt(Math.max(0, d * d - along * along)), M = Math.max(1.02, q.v / JET.mach);
      const inside = along > side * Math.sqrt(M * M - 1), old = was.get(q.i); now.set(q.i, { on: true, inside });
      if (!old || jumped || !inside || old.inside) continue; if (!old.on) bang(q, d, d / JET.mach); else if (side < HEARD) bang(q, d, 0); // it has just broken through, and the sound still has to come here; or the cone goes over
    }
    was = now;
  };
}
