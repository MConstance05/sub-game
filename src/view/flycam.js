// Behind and a little above the helicopter you fly. The mouse turns the view, and the nose follows it
import { doorCamera } from './doorgun.js';
import { waveHeight } from './water.js';
import { clamp } from '../sim/constants.js';

export function flyCamera(stage, dt, q) {
  if (stage.door && q.ak === 1) { doorCamera(stage, dt, q, stage.door); return; }
  const v = stage.view, cam = stage.camera, cp = Math.cos(v.pitch), x = Math.sin(v.yaw) * cp, y = Math.sin(v.pitch), z = -Math.cos(v.yaw) * cp, fov = 58 - 34 * v.zoom; let d = v.dist * 0.24 * (1 - 0.35 * v.zoom);
  const lift = 3 + d * 0.16; for (let k = 0; k < 10 && q.y + lift - y * d < stage.terrain.heightAt(q.x - x * d, q.z - z * d) + 3; k++) d *= 0.85; // rather closer than through a hillside
  if (Math.abs(fov - cam.fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); }
  cam.position.set(q.x - x * d, q.y + lift - y * d, q.z - z * d);
  cam.position.y = Math.max(cam.position.y, stage.terrain.heightAt(cam.position.x, cam.position.z) + 3, waveHeight(cam.position.x, cam.position.z, stage.time) + 2.5);
  cam.rotation.set(v.pitch, -v.yaw, 0); stage.focusReady = stage.focusAir = false; stage.chaseFrom = null;
  if ((stage.shake = Math.max(0, stage.shake - dt * 1.3)) > 0) { const s = clamp(stage.shake, 0, 1) ** 2 * 0.02; cam.rotation.x += (Math.random() - 0.5) * s; cam.rotation.y += (Math.random() - 0.5) * s; }
}
