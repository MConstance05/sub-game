import * as THREE from 'three';

// Model files hold colours in two ways, three numbers a corner or four. One paint on both would make three.js look up its program again each time it changes from the one to
// the other, dozens of times in every frame. The fourth is never used (test/models.test.js looks for new files like that)
export function threeColours(geo) {
  const c = geo.attributes.color; if (!c || c.itemSize === 3) return geo; const a = new Float32Array(c.count * 3);
  for (let i = 0; i < c.count; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
