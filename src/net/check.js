// Messages from other players' computers are checked here before anything looks at what they say. The game only ever sends plain small messages, so whatever is not
// one of those is a mistake or a trick, and is dropped whole. What the values mean is checked where they are used (room.js, game.js): the host always has the last word.
const DEEP = 6, MOST = 2000, TEXT = 400, LARGE = 1e9; // levels, values and letters in one message, and how large a number can be. A match of the host's own, the largest there is, has 3 levels and about 60 values
// Names that every object has already. As a value of its own such a name makes `String(x)` or `Number(x)` throw, or reaches into what all objects share
const TAKEN = new Set(['toString', 'valueOf', 'toJSON', '__proto__', 'constructor', 'prototype', 'hasOwnProperty']);

// Null if it is all right, or else what is wrong with it, in words for whoever reads the report
export function faultOf(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'not a message'; if (typeof m.t !== 'string' || m.t.length > 20) return 'no kind';
  let left = MOST; const look = (v, deep) => {
    if (--left < 0) return 'too much in it';
    if (typeof v === 'string') return v.length > TEXT ? 'a text that is too long' : null;
    if (typeof v === 'number') return Math.abs(v) > LARGE ? 'a number out of all bounds' : null; // Infinity too
    if (v === null || v === undefined || typeof v === 'boolean') return null; if (typeof v !== 'object') return `a ${typeof v}`;
    if (deep >= DEEP) return 'too many levels';
    for (const k of Object.keys(v)) { if (TAKEN.has(k)) return `a value called ${k}`; const w = look(v[k], deep + 1); if (w) return w; } return null;
  }; return look(m, 0);
}
// What to call a message in a report: only its kind, never what else is in it
export const kindOf = (m) => { const word = (v) => (typeof v === 'string' ? v.replace(/[^\w-]/g, '').slice(0, 20) : ''); return [word(m?.t), word(m?.a)].filter(Boolean).join(' ') || 'nothing'; };
