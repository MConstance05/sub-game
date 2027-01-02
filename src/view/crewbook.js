// Everybody's turns and colours, in one small picture that the graphics card reads: some lines for each person. Here places in it are given out and taken back.
// Which numbers lie in a line is up to those who draw them (crewman.js, crewheld.js)
import * as THREE from 'three';

export const BOOKWIDE = 80, ROWS = 16; const WIDE = BOOKWIDE; // numbers by four in a line, and lines to begin with
let data = new Float32Array(WIDE * ROWS * 4); const book = new THREE.DataTexture(data, WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); book.needsUpdate = true; let tallest = 2048; // lines a picture can have: every graphics card can do this many, most of them eight times as many
export const crewBook = { value: book };
// More lines at the end of the same picture; -1 if it cannot get any taller. The shadows read them all from here
export const bookLimit = (n) => { tallest = Math.max(tallest, n); };
// Only the lines that were written go to the card (wrote); whoever does not say which sends all of it (wroteAll), and so does a picture that is new there
let whole = true; book.onUpdate = () => { whole = false; };
export const wroteAll = () => { whole = true; book.clearUpdateRanges(); book.needsUpdate = true; };
export const wrote = (row, lines) => { if (book.updateRanges.length > 600) wroteAll(); /* nobody has drawn for a while */ if (!whole) for (let i = 0; i < lines; i++) book.addUpdateRange((row + i) * WIDE * 4, WIDE * 4); book.needsUpdate = true; };
function moreLines(n) { const from = book.image.height; if (from + n > tallest) return -1; const d = new Float32Array(WIDE * (from + n) * 4); d.set(data); data = d; book.dispose(); book.image = { data: d, width: WIDE, height: from + n }; wroteAll(); return from; }
export const bookData = () => data;
// Places in it for one kind of figure, each of so many lines one after the other (the detailed people of crewman.js have more bones). There is no fixed number of people: every ship says
// how many it may show when its crew is made (room), and the picture grows then, once, and not while they walk about. What is given back is used again
export function places(lines, made = 0) {
  const free = Array.from({ length: made }, (_, i) => (made - 1 - i) * lines); let wanted = 0, full = false;
  const grow = (n) => { const from = moreLines(n * lines); if (from < 0) { if (n > 1) return grow(n >> 1); if (!full) console.warn('No room for more people on this graphics card:', made); full = true; return; } for (let i = n - 1; i >= 0; i--) free.push(from + i * lines); made += n; };
  return { room(n) { wanted += n; if (wanted > made) grow(Math.ceil((wanted - made) / 16) * 16); }, take() { if (!free.length) grow(16); return free.pop() ?? -1; }, give(row) { free.push(row); }, get free() { return free.length; }, get made() { return made; } };
}
// Whoever is not on the list any more gives their place back
export function clear(rows, list, give) { if (rows.size <= list.length) return; const here = new Set(list); for (const [p, row] of rows) if (!here.has(p)) { rows.delete(p); give(row); } }
// Gives back what one crew's geometry holds, but not the shapes, which it shares with all other crews. It stays whole, so whoever still looks at it finds it as it was
export function letGo(geo) { const index = geo.index, all = { ...geo.attributes }; geo.index = null; for (const k in all) if (k !== 'iWho' && k !== 'iShape') geo.deleteAttribute(k); geo.dispose(); geo.index = index; for (const k in all) geo.setAttribute(k, all[k]); }
// How the graphics card reads a line: a point of somebody goes with up to four bones, and what they do not wear or hold is gone
export const BEND_HEAD = `attribute vec4 aBone, aWeight; attribute vec4 aPart; attribute vec2 iWho; uniform sampler2D uCrew;
  vec4 crewAt(float x) { int i = int(x + 0.5); return texelFetch(uCrew, ivec2(i % ${WIDE}, int(iWho.x + 0.5) + i / ${WIDE}), 0); }
  mat4 crewBone(float b) { return transpose(mat4(crewAt(b * 3.0), crewAt(b * 3.0 + 1.0), crewAt(b * 3.0 + 2.0), vec4(0.0, 0.0, 0.0, 1.0))); }
  float crewHas(float part) { int k = int(part + 0.5); return float(((k < 24 ? int(iWho.y) : int(crewAt(192.0).a)) >> (k % 24)) & 1); } // there are more than 24 pieces: the rest is told in their line of the picture
  mat4 crewTurn() { return crewBone(aBone.x) * aWeight.x + crewBone(aBone.y) * aWeight.y + crewBone(aBone.z) * aWeight.z + crewBone(aBone.w) * aWeight.w; }\n`;
// Whatever has no such numbers (a ship, a jet) has zeros there and stays as it is: this goes for the picture of the shadows too (sunshade.js)
export const BEND_BODY = 'if (aWeight.x > 0.01) { transformed = crewHas(aPart.x) < 0.5 ? vec3(0.0) : (crewTurn() * vec4(transformed, 1.0)).xyz; }';
export const crewShade = { head: '', body: '', uniforms: {} }; // what the shadow of the sun (sunshade.js) needs to know of people of other shapes: filled in by crewman.js, so that nothing of it is in a game without them
