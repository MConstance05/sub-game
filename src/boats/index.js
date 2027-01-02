// The kinds of submarine there are. Every boat in a match says which it is (`s.boat`); there is one so far
import multipurpose from './multipurpose.js';

export const BOATS = { multipurpose };
export let USUAL = multipurpose; // the boat everybody sails. Sizes and places that follow from it are worked out once, when the modules that hold them are loaded (sim/constants.js, sim/ports.js, sim/breach.js, view/hull.js)
export const boatOf = (s) => BOATS[s?.boat] ?? USUAL;
// Another boat for everybody, before anything else has read this one. For the developers of the next submarine (docs/new-submarine.md): the page asks for it in its address, the worker that runs
// their match is told by src/dev/aboard/keep-worker.js. In the public build the line below is never true, and nothing of it is in there
export function sails(boat) { BOATS[boat.id] = boat; USUAL = boat; }
if (import.meta.env && (import.meta.env.DEV || import.meta.env.VITE_DEBUG) && /\bnextboat\b/.test(globalThis.location?.href)) sails((await import('../dev/boats/next.js')).default);
