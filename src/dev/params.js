// Everything the viewer can be told, as words in its address: #inspect?model=destroyer&view=stern&mode=clay. The panel writes the same words,
// so what is on the screen can always be copied, repeated and photographed. No page and no three.js here.
export const LIGHTS = ['studio', 'rake', 'day', 'sunrise', 'sunset', 'dusk', 'night', 'lamp', 'overcast'];
export const MODES = ['normal', 'clay', 'form', 'wire', 'edges', 'silhouette', 'normals', 'faces', 'uv', 'colour', 'roughness', 'metalness', 'relief', 'ao', 'glow'];
const N = (d, about) => ({ d, about, read: (v) => { const n = Number(v); if (v === '' || !Number.isFinite(n)) throw new Error('wants a number'); return n; }, write: (v) => String(Math.round(v * 1e4) / 1e4) });
const W = (d, about, of) => ({ d, about, of, read: (v) => { if (of && !of.includes(v)) throw new Error(`is one of ${of.join(' ')}`); return v; }, write: String });
const B = (d, about) => ({ d, about, read: (v) => !(v === '0' || v === 'false' || v === 'no'), write: (v) => (v ? '1' : '0') });
const L = (n, about) => ({ d: null, about, read: (v) => { const a = v.split(',').map(Number); if (!n.includes(a.length) || a.some((q) => !Number.isFinite(q))) throw new Error(`wants ${n.join(' or ')} numbers with commas between`); return a; }, write: (v) => v.map((q) => Math.round(q * 1e4) / 1e4).join(',') });
const M = (about) => ({ d: {}, about, read: (v) => Object.fromEntries(v.split(',').filter(Boolean).map((p) => { const i = p.indexOf(':'); if (i < 1) throw new Error('wants name:value pairs with commas between'); const x = p.slice(i + 1), n = Number(x); return [p.slice(0, i), x !== '' && Number.isFinite(n) ? n : x]; })), write: (v) => Object.entries(v).map(([k, x]) => `${k}:${typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x}`).join(',') });
const J = (about) => ({ d: null, about, read: (v) => { try { return JSON.parse(v); } catch { throw new Error('is not JSON'); } }, write: JSON.stringify });

export const PARAMS = {
  model: W('sub', 'which model (inspect.list() or look.mjs --models)'), state: W('', 'what it is doing: the name or the number of one of its states or animations'),
  set: M('its own settings, such as gear:1,doors:1,damage:2'), raw: J('merged into its snapshot, for what has no setting yet'),
  view: W('bow34', 'a named view of presets.js, or az:el'), az: N(null, 'degrees round from the bow, 90 is starboard'), el: N(null, 'degrees up'), zoom: N(1, 'distance: 0.5 is twice as near'),
  at: L([4], 'x,y,z,r: look at this place on the model and r metres round it'), dist: N(null, 'metres from the model, whatever its size'), cam: L([6, 7], 'x,y,z,tx,ty,tz(,roll): the camera exactly, in metres of the model'), box: L([6], 'x,y,z,a,b,c: the middle and half the size to frame, to keep it the same between two versions'),
  fov: N(30, 'field of view, degrees. The game has 58'), ortho: B(false, 'no perspective (plain scene only)'), turn: N(0, 'turns by itself, degrees a second'),
  scene: W('plain', 'plain: by itself on a flat background. sea: in the game world', ['plain', 'sea']), light: W('studio', 'which light. rake: strong and from the side, which shows every bump and flat spot of a shape. lamp: one warm deck lamp overhead at night (plain scene)', LIGHTS), sun: L([2], 'az,el: where the light comes from'), key: N(1, 'strength of the main light'), fill: N(1, 'strength of the light from all round'), exposure: N(1, 'brightness of the picture'),
  bg: W('868b8f', 'background of the plain scene, as a web colour'), ground: B(false, 'a floor with a shadow and squares, in the plain scene'), depth: N(null, 'metres under water, or minus the height above it'),
  mode: W('normal', 'what is drawn', MODES), joints: B(false, 'skeleton, joints and pivots'), points: B(false, 'places where things are fixed or come out'), lod: N(null, 'level of detail, 0 is the finest. Left out: as the game picks it for the distance'), hide: W('', 'names of parts to hide, with commas between'),
  t: N(1, 'the second at which it is caught'), play: B(false, 'runs on from there'), speed: N(1, 'of the animation'), loop: N(0, 'starts again after this many seconds, 0 never'),
  quality: W('high', 'of the graphics', ['low', 'medium', 'high']), ui: B(true, 'the panel'), scale: B(false, 'a scale bar and the name in the picture'),
};
export const defaults = () => Object.fromEntries(Object.entries(PARAMS).map(([k, p]) => [k, p.d && typeof p.d === 'object' ? { ...p.d } : p.d]));
export function read(text) {
  const q = new URLSearchParams(text.replace(/^#?inspect\??/, '').replace(/^\?/, '')), out = {}, wrong = [];
  for (const [k, v] of q) { const p = PARAMS[k]; if (!p) { wrong.push(`${k} is not a setting`); continue; } try { out[k] = p.read(v); } catch (e) { wrong.push(`${k} ${e.message}`); } }
  return { out, wrong };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function write(now) {
  const l = []; for (const [k, p] of Object.entries(PARAMS)) { const v = now[k]; if (v === undefined || v === null || (k !== 'model' && same(v, p.d))) continue; l.push(`${k}=${encodeURIComponent(p.write(v)).replace(/%2C/g, ',').replace(/%3A/g, ':')}`); }
  return `inspect?${l.join('&')}`;
}
