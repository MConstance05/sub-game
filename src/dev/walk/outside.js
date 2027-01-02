// The sea outside, for whoever looks through a hole, stands on the sail or sees the boat from outside: another scene than the rooms, joined to them by one thing only,
// the place and attitude of the boat. Its zero moves along with the boat, so numbers stay small however far the boat is from the middle of the map
import * as THREE from 'three';
import * as S from '../boats/shapes.js';

const N = 96, CELL = 14, away = (i) => { const n = i - N / 2; return n * CELL + Math.sign(n) * Math.max(0, Math.abs(n) - 18) ** 2 * 2.4; }; // fine near the boat, coarse far away
export function createOutside(boat, terrain) {
  const scene = new THREE.Scene(), fog = new THREE.FogExp2(0x0b3a4c, 0.012), hull = new THREE.Group(), fleet = new THREE.Group(), cut = S.cutters(), grey = S.greyMaterial(cut); scene.fog = fog; scene.background = new THREE.Color(0x0b3a4c); let body = null;
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2), sky = new THREE.HemisphereLight(0xbfe4ee, 0x18343c, 1.3); sun.position.set(0.4, 1, 0.3); hull.add(fleet); scene.add(sun, sky, hull);
  const pos = new Float32Array((N + 1) ** 2 * 3), idx = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } const land = new THREE.BufferGeometry(); land.setAttribute('position', new THREE.BufferAttribute(pos, 3)); land.setIndex(idx); const floor = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ color: 0x9a9478, roughness: 1, flatShading: true })); floor.frustumCulled = false; scene.add(floor); let cx = Infinity, cz = 0;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d5b70, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })); scene.add(sea);
  const dots = new Float32Array(700 * 3), home = new Float32Array(700 * 3).map(() => Math.random() * 80), cloud = new THREE.BufferGeometry(); cloud.setAttribute('position', new THREE.BufferAttribute(dots, 3)); const snow = new THREE.Points(cloud, new THREE.PointsMaterial({ color: 0xcfeef2, size: 0.09, transparent: true, opacity: 0.7 })); snow.frustumCulled = false; scene.add(snow); const mod = (v, n) => ((v % n) + n) % n;
  return {
    scene, hull, cut,
    update(b, eyeY) { // everything is written into lists that are there already
      const gx = Math.round(b.x / CELL), gz = Math.round(b.z / CELL); if (gx !== cx || gz !== cz) { cx = gx; cz = gz; for (let j = 0, o = 0; j <= N; j++) for (let i = 0; i <= N; i++, o += 3) { pos[o] = away(i); pos[o + 2] = away(j); pos[o + 1] = terrain.heightAt(cx * CELL + pos[o], cz * CELL + pos[o + 2]); } land.attributes.position.needsUpdate = true; }
      floor.position.set(cx * CELL - b.x, -b.show.y, cz * CELL - b.z); sea.position.y = -b.show.y; hull.rotation.set(b.show.p, -b.h, -b.show.r, 'YXZ');
      for (let i = 0; i < dots.length; i += 3) { dots[i] = mod(home[i] - b.x, 80) - 40; dots[i + 1] = mod(home[i + 1] - b.show.y, 80) - 40; dots[i + 2] = mod(home[i + 2] - b.z, 80) - 40; } cloud.attributes.position.needsUpdate = true;
      const dry = eyeY > 0, deep = Math.min(1, Math.max(0, -eyeY / 220)); snow.visible = !dry; fog.density = dry ? 0.0012 : 0.014; fog.color.set(dry ? 0xa9c4d2 : 0x0f4a5e).lerp(DARK, dry ? 0 : deep); scene.background.copy(fog.color); sea.material.emissive.setHex(dry ? 0 : 0x2f7f92); sea.material.emissiveIntensity = 1 - deep; sun.intensity = dry ? 2.4 : 2.2 * (1 - deep * 0.85); sky.intensity = dry ? 1.6 : 1.3 * (1 - deep * 0.8);
    },
    // The grey hull is only there while it can be seen
    showHull(on) { if (on && !body) { body = new THREE.Group(); for (const g of [S.outerHull(boat), S.openings(boat)]) body.add(new THREE.Mesh(g, grey)); hull.add(body); } if (!on && body) { for (const m of body.children) m.geometry.dispose(); body.removeFromParent(); body = null; } },
    // More boats beside it, for measuring: they share their shapes
    fleet(n) { this.showHull(true); for (const o of [...fleet.children]) o.removeFromParent(); for (let i = 0; i < n; i++) { const o = body.clone(); o.position.set((i % 2 ? 1 : -1) * 45 * Math.ceil((i + 1) / 2), -6 * (i % 3), -20 * i); fleet.add(o); } },
  };
}
const DARK = new THREE.Color(0x04161d);
