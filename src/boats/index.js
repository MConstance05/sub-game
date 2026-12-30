// The kinds of submarine there are. Every boat in a match says which it is (`s.boat`); there is one so far
import multipurpose from './multipurpose.js';

export const BOATS = { multipurpose };
export const USUAL = multipurpose;
export const boatOf = (s) => BOATS[s?.boat] ?? USUAL;
