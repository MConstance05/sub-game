// The port as everybody sees it: dock, gate and the water in it. For now in grey boxes, to find out whether the sea can be kept out of a drained dock (docs/naval-port-design.md, section 10)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { throughWater } from '../../view/seabed.js';
import { setDock, setLevel } from '../../view/docked.js';
import { P, STATE } from './numbers.js';
import { onSite, siteOf } from './site.js';

const D = P.dock, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// In the port's frame: x to the right looking out through the gate, y up, z back into the dock (so out is -z, as for a boat)
const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
function walls() {
  const L = D.half, W = D.wide, O = W + D.wall, low = P.ground.pad - 4, l = [box(-W - 0.5, W + 0.5, low, D.floor, -L - D.gate, L + 0.5), box(-O, -W, low, D.top, -L - D.gate, L + D.wall), box(W, O, low, D.top, -L - D.gate, L + D.wall), box(-W, W, low, D.top, L, L + D.wall)];
  for (let z = -72; z <= 72; z += 6) l.push(box(-1.4, 1.4, D.floor, D.floor + D.block, z - 0.6, z + 0.6)); return mergeGeometries(l);
}
export function createPortView(stage) {
  let group = null, gate = null, water = null, at = null, level = 0, shut = 0;
  const clear = () => { if (group) { stage.scene.remove(group); group.traverse((o) => o.geometry?.dispose()); } group = gate = water = at = null; };
  onSite((q) => setDock(q && { x: q.x, z: q.z, fx: q.fx, fz: q.fz, half: D.half, wide: D.wide, calm: [-P.ground.back, P.ground.out, P.ground.wide] }));
  function build(q) {
    clear(); at = q; group = new THREE.Group(); group.name = 'port'; group.position.set(q.x, 0, q.z); group.rotation.y = -q.hdg; const grey = (c) => throughWater(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    const m = new THREE.Mesh(walls(), grey(0x8d8f8c)); gate = new THREE.Mesh(box(-D.wide, D.wide, D.floor, D.top - 0.5, -D.half - D.gate + 1, -D.half - 1), grey(0x5d6f7a)); m.receiveShadow = m.castShadow = gate.castShadow = gate.receiveShadow = true; water = stage.ocean.userData.dock(2 * D.half, 2 * D.wide); group.add(m, gate, water); stage.scene.add(group);
  }
  return {
    clear, get group() { return group; }, get at() { return at; },
    /** po: { s: state, l: level, g: how far the gate is shut } of the newest picture of the match */
    update(dt, po) {
      const q = po ? siteOf(stage.terrain) : null; if (!q) { if (group) clear(); return; } if (q !== at) { build(q); level = po.l; shut = po.g; }
      const k = Math.min(1, dt * 6); level += (po.l - level) * k; shut += (po.g - shut) * k; if (Math.abs(po.l - level) < 0.003) level = po.l; setLevel(level); water.visible = level > D.floor + 0.04; gate.position.x = (1 - clamp(shut, 0, 1)) * (2 * D.wide + 0.5); void STATE;
    },
  };
}
