// Who somebody is, in a few numbers, turned into what the drawing needs (docs/character-diversity.md). So far only the model viewer and ?newcrew use it; the public crews are untouched.
// { face, mix: [second face of the same sex, share], build: -0.6 slim to 1 heavy, full: weight in the face beside that of the build, age: 0 (about 22) to 1 (about 55), tone, eyes, hair, style, beard,
// freckles, height: metres, n: a number of their own } -> { form (crewshape.js, crewmotion.js), size, wear(clothes) (the outfit of crewwear.js, on this person) }
import { eyesOf } from './crewshape.js';
import { dressed, washed } from './crewman.js';
import { OUTFITS } from './crewwear.js';

const TALL = 1.79, LEGS = 0.838, TRUNK = 0.436, HEAD = 0.15; // metres of the modelled man: all of him, thigh and shin, spine, and from the head's joint to the crown
// The ten faces: whose they are, and how much weight in the face each can carry before it stops looking like a face (looked at one by one; tools/people/t_faces.py)
export const FACES = { first: { full: 0.9 }, broad: { full: 0.7 }, long: { full: 0.9 }, level: { full: 0.7 }, round: { full: 0.5 }, square: { full: 0.6 }, oval: { woman: 1, full: 0.8 }, wide: { woman: 1, full: 0.6 }, heart: { woman: 1, full: 0.8 }, lean: { woman: 1, full: 0.9 } };
// How much of each colour of the light the skin gives back beside the painted one. The darker, the more blue and green go first. Palms and lips stay lighter (crewman.js)
export const TONES = { fair: [1.06, 1.05, 1.06], light: [1, 1, 1], olive: [0.83, 0.79, 0.70], brown: [0.60, 0.53, 0.45], 'deep brown': [0.38, 0.315, 0.265], dark: [0.225, 0.180, 0.155] };
export const EYES = { grey: [1, 1, 1], blue: [0.80, 1.05, 1.35], green: [0.92, 1.0, 0.72], hazel: [0.95, 0.68, 0.40], brown: [0.95, 0.42, 0.22], dark: [0.42, 0.19, 0.12] }, HAIR = { brown: 0x5b4632, 'dark brown': 0x35281e, black: 0x1c1816, fair: 0xa58a5c, red: 0x8a4a28 };
// What of the hair is worn on the bare head, and what of it still shows under a helmet or a hat; keep: how much of every tuft is left; cover: how thick it stands where it is painted; gone: how far it has gone back
export const STYLES = {
  crop: { on: ['hair'] }, buzz: { on: ['hair'], keep: 0.42, cover: 0.8 }, shaved: { on: [], cover: 0.22 }, parted: { on: ['hair_part'] }, curls: { on: ['hair_curl'] }, 'short curls': { on: ['hair_curl'], keep: 0.55, cover: 0.9 }, thinning: { on: ['hair'], keep: 0.6, cover: 0.75, gone: 0.85 },
  bun: { on: ['hair_back', 'bun'], under: ['bun'] }, braid: { on: ['hair_back', 'braid'], under: ['braid'] }, 'going back': { on: ['hair'], gone: 0.5 },
};
export const BEARDS = { shaven: { stubble: 0.12 }, shadow: { stubble: 0.5 }, stubble: { stubble: 1 }, moustache: { stubble: 0.25, on: ['moustache'] }, beard: { stubble: 1, on: ['beard', 'moustache'] } };
const mixed = (a, b, k) => { const c = (v, s) => (v >> s) & 255; return [16, 8, 0].reduce((o, s) => o | (Math.round(c(a, s) * (1 - k) + c(b, s) * k) << s), 0); }, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const HATS = ['helmet', 'hardhat', 'cap', 'combat'];
export function personOf({ face = 'first', mix = null, build = 0, full = 0, age = 0.15, tone = 'light', eyes = 'grey', hair = 'brown', style, beard = 'shadow', freckles = 0.25, height, n = 0.31, uneven = 0 } = {}) {
  const f = FACES[face], woman = f.woman ? 1 : 0; height ??= woman ? 1.665 : TALL; style ??= woman ? 'bun' : 'crop'; if (mix && !!FACES[mix[0]].woman !== !!woman) throw new Error('A face is mixed only with one of the same sex'); const most = Math.min(f.full, mix ? FACES[mix[0]].full : 1), weight = clamp(full + (build > 0 ? 0.75 * build : 0.35 * build), -0.3, 1) * most;
  const far = (height - (woman ? 1.72 : TALL)) / 0.07, legs = 1 + 0.012 * far, arms = (woman ? 0.975 : 1) + 0.012 * far, trunk = 1 - 0.004 * far, head = (woman ? 1.012 : 1) - 0.017 * far, shoulders = (woman ? 0.90 : 1) + 0.035 * build; // tall people have longer legs and arms, and hardly larger heads
  const now = TALL + LEGS * (legs - 1) + TRUNK * (trunk - 1) + HEAD * (head - 1), old = clamp((age - 0.12) / 0.88, 0, 1), name = (v) => (v === 'first' ? null : v), shape = { face: name(face), mix: mix && [name(mix[0]), mix[1]], build: woman ? Math.min(build, 0.6) : build, woman, full: weight, aged: old, uneven, eye: EYES[eyes] }, form = { ...shape, legs, arms, trunk, head, shoulders, eyes: eyesOf(shape) };
  const S = STYLES[style], B = BEARDS[woman ? 'shaven' : beard], grey = clamp((age - 0.45) * 1.25, 0, 0.75), look = [old * (tone === 'dark' || tone === 'deep brown' ? 0.75 : 1), woman ? 0 : B.stubble, S.cover ?? 1, woman ? 0 : 1, n, freckles * (tone === 'dark' ? 0.2 : 1), S.keep ?? 1, S.gone ?? (woman ? 0 : Math.max(0, age - 0.45) * 0.6)], own = { skin: TONES[tone], hair: mixed(HAIR[hair], 0x9a9690, grey), look };
  // clothes: a name in crewwear.js or an outfit; worn, rest: as in outfitOf (crewman.js)
  const wear = (clothes, worn = 0, rest = false) => { const base = typeof clothes === 'string' ? OUTFITS[clothes] : clothes, hat = base.wear.some((w) => HATS.includes(w)); let list = base.wear.filter((w) => w !== 'hair' && w !== 'hair_low'); if (rest) list = list.map((w) => (w === 'goggles_down' ? 'goggles_up' : w)); list = [...list, 'hair_low', ...(hat ? S.under ?? [] : S.on), ...(B.on ?? [])]; return washed(dressed({ ...base, wear: list, ...own }), worn); };
  return { form, size: height / now, height, woman, wear };
}
