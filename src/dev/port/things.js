// What stands about in a modern port, one by one for the model viewer (src/dev): the vehicles, and the kinds of wall with their windows, doors and gates
import * as THREE from 'three';
import { kit } from '../../view/shipkit.js';
import { coat, packed, steelMat, stoneMat } from './coat.js';
import { PAINTS, vehicles } from './cars.js';

/** k: kits that have been filled; one group of meshes out of them */
function shown(draw, reach, middle) {
  return () => { coat.uNew.value = 1; const k = { stone: kit(), main: kit(), small: kit(), fine: kit(), lamps: [], pools: [] }; draw(k); const g = new THREE.Group(); for (const n of ['stone', 'main', 'small', 'fine']) if (k[n].pos.length) { const m = new THREE.Mesh(packed(k[n], n !== 'stone'), n === 'stone' ? stoneMat() : steelMat()); m.castShadow = m.receiveShadow = true; m.name = n; g.add(m); } return { o: g, reach, middle, tick: null }; };
}
const thing = (id, name, draw, reach, middle) => ({ id: `port-${id}`, name, cat: 'equipment', kind: 'equipment', states: [['']], opts: [], make: shown(draw, reach, middle) });
const row = (list, gap) => (k) => { const v = vehicles(k, 0); list.forEach((f, i) => f(v, (i - (list.length - 1) / 2) * gap)); };
export const portThings = [
  ...['hatch', 'estate', 'saloon', 'suv', 'pickup'].map((n, i) => thing(n, `Car: ${n}`, (k) => vehicles(k, 0).car(n, 0, 0, 0, PAINTS[[1, 9, 7, 2, 5][i]]), [1.1, 1, 2.7], [0, 0.8, 0])),
  thing('cars', 'Cars of the port', row(['hatch', 'estate', 'saloon', 'suv', 'pickup'].map((n, i) => (v, x) => v.car(n, x, 0, 0, PAINTS[i])).concat((v, x) => v.car('suv', x, 0, 0, 0xd6d8d3, { mark: 'guard' })), 2.8), [8.5, 1.4, 2.7], [0, 0.8, 0]),
  thing('vans', 'Van, bus, trucks and fire engine', row([(v, x) => v.van(x, 0, 0, 0xd2d4d0, { name: 'DOCK' }), (v, x) => v.van(x, 0, 0, 0x23384c, { windows: true }), (v, x) => v.bus(x, 0, 0, 0xd2d4d0), (v, x) => v.truck(x, 0, 0, 0x23384c, { name: 'STORES' }), (v, x) => v.truck(x, 0, 0, 0x8a8f92, { load: 'flat' }), (v, x) => v.fire(x, 0, 0), (v, x) => v.lorry(x, 0, 0, 0xd2d4d0, { name: 'NORTH SEA' })], 4.2), [14, 2, 8.3], [0, 1.6, 0]),
  thing('machines', 'Forklift, lift for people, mobile crane, low carrier', (k) => { const v = vehicles(k, 0); v.lift(-9, 0, 0, { load: 0x8a7a58 }); v.scissor(-5, 0, 0, 5); v.crane(2, 0, 0, { L: 22, lift: 1.15 }); v.carrier(10, 0, 0); }, [13, 12, 9], [0, 11, 0]),
];
