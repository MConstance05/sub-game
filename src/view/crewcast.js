// Who works on which ship: for every place in a crew one person, the same for all players and for the whole match, also for somebody who joins late or sees the ship for the first time at the
// end. Nothing about people is sent: everybody works it out from the number of the match (the host picks it, `who` in the snapshots, sent once), the ship and the place. What somebody does, wears or
// looks at, and how finely they are drawn, never enters into it. Only for looks: the rules know nothing of it. Turned into a figure by crewpeople.js, drawn by crewjobs.js
// The ten faces: whose they are, and how much weight in the face each can carry before it stops looking like a face (looked at one by one; tools/people/t_faces.py)
export const FACES = { first: { full: 0.9 }, broad: { full: 0.7 }, long: { full: 0.9 }, level: { full: 0.7 }, round: { full: 0.5 }, square: { full: 0.6 }, oval: { woman: 1, full: 0.8 }, wide: { woman: 1, full: 0.6 }, heart: { woman: 1, full: 0.8 }, lean: { woman: 1, full: 0.9 } };

const mix32 = (h) => { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
const roll = (...n) => { let h = 0x9e3779b9; for (const v of n) h = mix32(h ^ Math.imul((v | 0) + 0x7f4a7c15, 0x27d4eb2d)); return h / 4294967296; }; // 0 to 1, always the same for the same numbers
// Dealt like a pack of cards: within one round nobody gets what another has, and whoever came in the last half of a round does not come again in the first half of the next
function dealt(pack, at, ...n) {
  let l = null; for (let round = 0; round <= Math.floor(at / pack.length); round++) {
    const next = pack.map((_, i) => i); for (let i = next.length - 1; i > 0; i--) { const j = Math.floor(roll(...n, round, i) * (i + 1)); [next[i], next[j]] = [next[j], next[i]]; }
    const late = new Set(l?.slice(pack.length >> 1)); l = [...next.filter((i) => !late.has(i)), ...next.filter((i) => late.has(i))]; }
  return pack[l[at % pack.length]];
}
const pick = (table, r) => { let s = 0; const e = Object.entries(table), all = e.reduce((a, [, w]) => a + w, 0); for (const [k, w] of e) if ((s += w / all) > r) return k; return e.at(-1)[0]; };
const between = (a, b, r) => a + (b - a) * r, bell = (...r) => r.reduce((a, b) => a + b, 0) / r.length * 2 - 1;

const NUMBERS = Array.from({ length: 127 }, (_, i) => i); // of the names; the last place of the picture says U.S. NAVY
const MEN = Object.keys(FACES).filter((f) => !FACES[f].woman), WOMEN = Object.keys(FACES).filter((f) => FACES[f].woman);
// Two in ten on the ships of the Navy are women, one in ten on merchant ships: one in every five, or ten, places, never always the same one
export const SHARE = { carrier: 5, navy: 5, cargo: 10 };
const SKINS = ['fair', 'light', 'light', 'light', 'olive', 'olive', 'olive', 'brown', 'brown', 'deep brown', 'dark', 'fair'];
const LOCKS = { fair: { fair: 3, red: 1.5, brown: 3, 'dark brown': 1.5 }, light: { fair: 1.2, red: 0.5, brown: 3.5, 'dark brown': 3, black: 0.8 }, olive: { brown: 0.8, 'dark brown': 3, black: 4 }, brown: { 'dark brown': 1, black: 5 }, 'deep brown': { black: 1 }, dark: { black: 1 } };
const IRIS = { fair: { blue: 3, grey: 2, green: 1.4, hazel: 1, brown: 1 }, light: { blue: 2, grey: 1.4, green: 1.2, hazel: 1.6, brown: 2 }, olive: { green: 0.4, hazel: 1.2, brown: 3, dark: 1.5 }, brown: { brown: 2, dark: 3 }, 'deep brown': { brown: 1, dark: 3 }, dark: { dark: 1 } };
// Short hair for men in the Navy and at most a moustache, as its rules say; women put theirs up or wear it short. On merchant ships everybody does as they like
const CUTS = { man: { crop: 4, buzz: 3, shaved: 1, parted: 1.5 }, curly: { buzz: 3, 'short curls': 4, shaved: 1.5 }, woman: { bun: 6, braid: 2, parted: 1 }, curlyWoman: { bun: 5, braid: 1.5, 'short curls': 2.5 } };
const SHAVED = { naval: { shaven: 5, shadow: 4, moustache: 1.4 }, cargo: { shaven: 2, shadow: 2.5, stubble: 2.5, moustache: 1, beard: 2.5 } };

// What stands on the name tape (src/assets/people/names.webp, painted from this very list by tools/people/names.py: run it after a change here). Common surnames of every origin, as they come in the
// Navy's ships, dealt to everybody whoever they are: from a name nobody can tell a face. So many that nobody on a ship shares theirs with another
export const SURNAMES = `
  MARTIN HAYES NGUYEN ORTEGA PARKER COLEMAN BRENNAN KOWALSKI FOSTER RAMOS WHITAKER DELGADO SULLIVAN PATEL HARMON BISHOP
  LARSEN JENNINGS MORALES TUCKER REEVES CHAVEZ HOLLOWAY SCHMIDT BARNES OKAFOR DALTON PRICE SANTOS WEBER GRIFFIN TRAN
  MCCOY FLETCHER VARGAS STANTON LINDGREN BOYD ROMERO HUANG CROSS PALMER SANDOVAL GAINES NOVAK HENSLEY REYES COOK
  DUNCAN ALVAREZ PIERCE HOFFMAN KIM TILLMAN OBRIEN CASTILLO VANCE MARSH PEREZ BURKE SHEPHERD DIAZ NORRIS WALLACE
  AGUILAR STEELE KELLER JOYNER RUSSO BRIGGS MENDOZA ELLISON CHEN HUBBARD FITZGERALD LOWE SALAZAR MERCER DAVENPORT YOUNG
  ESPINOZA TATE RHODES GALLAGHER SINGH BLACKWELL CORTEZ MEYER PRUITT FIGUEROA HARDING WATTS PETROV GENTRY CRUZ MCKENNA
  STOKES ABBOTT BAUTISTA THORNTON FARLEY RIVERA JACOBSEN BECK COLLINS SERRANO LANGLEY PARK HOOVER MATTHEWS DURAN GRADY
  WALSH CONTRERAS FINCH BARRETT LEBLANC SIMMONS MEJIA HODGES YATES CALDWELL IBARRA ROWE PETERSEN MAXWELL QUINN`.trim().split(/\s+/);

// The person in place `at` (a whole number that stays theirs) on the ship with this number. kind: carrier, navy or cargo. fits: the work there needs somebody of middling height, for whom the
// wheel or the seat was made; a place keeps its work, so this too is the same for everybody
export function personAt(match, ship, kind, at, fits = false) {
  const r = (k) => roll(match, ship, at, k), every = SHARE[kind] ?? 5, round = Math.floor(at / every), woman = at % every === Math.floor(roll(match, ship, round, 901) * every), naval = kind !== 'cargo';
  const face = woman ? dealt(WOMEN, round, match, ship, 902) : dealt(MEN, at, match, ship, 903), tone = dealt(SKINS, at, match, ship, 904), same = (woman ? WOMEN : MEN).filter((f) => f !== face), curly = r(1) < { olive: 0.12, brown: 0.35, 'deep brown': 0.85, dark: 0.95 }[tone];
  const mix = r(2) < 0.55 ? [same[Math.floor(r(3) * same.length)], between(0.15, 0.45, r(4))] : null, age = between(0.02, 1, r(5) ** (naval ? 1.9 : 1.2)), build = Math.max(-0.6, Math.min(woman ? 0.6 : 1, bell(r(6), r(7)) * 0.95 + 0.12 + 0.12 * age));
  const tall = bell(r(8), r(9), r(10)), height = woman ? (fits ? 1.70 + 0.05 * tall : Math.min(1.80, Math.max(1.55, 1.655 + 0.17 * tall))) : fits ? 1.785 + 0.07 * tall : Math.min(1.92, Math.max(1.65, 1.78 + 0.19 * tall));
  let style = pick(CUTS[(curly ? 'curly' : woman ? 'woman' : 'man') + (curly && woman ? 'Woman' : '')], r(11)); if (!woman && age > 0.4 && r(12) < age * 0.7) style = r(13) < 0.5 && !curly ? 'thinning' : curly ? 'shaved' : 'going back';
  return { face, mix, tone, build, age, height, hair: pick(LOCKS[tone], r(14)), eyes: pick(IRIS[tone], r(15)), style, beard: woman ? 'shaven' : pick(SHAVED[naval ? 'naval' : 'cargo'], r(16)), freckles: r(17) ** 2 * (tone === 'fair' ? 1 : 0.6), full: bell(r(18), r(19)) * 0.3, uneven: bell(r(20), r(21)) * 0.18, n: r(22), name: dealt(NUMBERS, at, match, ship, 905) };
}
