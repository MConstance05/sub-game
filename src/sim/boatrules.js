// The place where a kind of submarine brings its own rules of damage (damage/rules.js for the next one). Nobody hands any over in the public game: then a boat has no `s.dmg`, and everything
// in game.js goes on as it always did. Called only for boats that carry `s.dmg`, which begin() gives those the rules are for
let rules = null;
export const setRules = (r) => { rules = r; };
export const begin = (g, s) => { rules?.begin(g, s); return s; };
/** Boats that are lost but still whole, and go on by themselves */
export const adrift = (g, dt) => { if (g.hulks?.length) rules.adrift(g, dt); };
export const wrecksSeen = (g, near) => (g.hulks?.length ? { hk: rules.wrecks(g, near) } : null);
export const harmOf = (s) => (s.dmg ? rules : null);

// The naval port (port/rules.js), in the same way: without rules of it there is none, `g.port` stays empty and nothing below does anything
let port = null;
export const setPort = (r) => { port = r; };
export const foundPort = (g) => { port?.found(g); };
export const portOf = (g) => (g.port ? port : null);
/** In the hands of the port: nobody can hurt this boat or aim at it */
export const sheltered = (g, s) => s.berth === true && !!port?.shelters(g, s);
