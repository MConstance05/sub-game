// What stands between the order to dive and the dive, at the surface: the hatches to the deck and the people out there. Kept by the captain's page (share.js); the crew who shut the hatches are in
// hatches.js and outside.js. No page in here.
//   nobody outside and every upper hatch shut: the boat dives in the same step
//   otherwise everybody is told, all free hatches shut together, and she goes as soon as the last one is home; after `most` seconds she goes in any case
//   an emergency dive (flooding the tanks) goes at once if nobody is outside; otherwise it warns them and gives them `grace` seconds to reach a hatch, or until they are in and it is shut behind them, unless it is ordered a second time
export const DIVE = { most: 12, grace: 5, calm: 1, up: 6.5, hurry: 15 }; // seconds at most; after how long without the wish it is forgotten; the depth above which she counts as surfaced, metres; for how long an emergency makes the crew run

const people = (n) => (n === 1 ? 'One person is' : `${n} people are`);
export function createDiveGate(tell = () => {}) {
  let wish = 0, t = null, hurry = 0, late = false, grace = null, then = null;
  const away = () => { const f = then; grace = then = null; hurry = DIVE.hurry; me.wait = false; f?.(); };
  const me = {
    wait: false, get rig() { return wish > 0 || hurry > 0 || grace !== null; }, get grace() { return grace; }, get hurry() { return hurry > 0; }, get since() { return t; },
    // want: somebody steers her down, or a depth is ordered. depth: how deep she is. out: how many are outside. shut: every upper hatch is home. Answers whether the dive has to wait
    step(dt, { want = false, depth = 0, out = 0, shut = true } = {}) {
      wish = want ? DIVE.calm : Math.max(0, wish - dt); hurry = Math.max(0, hurry - dt); if (depth > DIVE.up) { wish = 0; grace = then = null; }
      if (grace !== null) { grace -= dt; if (grace > 0 && (out || !shut)) return (me.wait = true); away(); return false; }
      if (!wish) { t = null; late = false; return (me.wait = false); } if (shut && !out) return (me.wait = false);
      if (t === null) { t = 0; if (!hurry) tell(out ? `Diving. ${people(out)} outside: get below now. Shift C at the helm dives at once` : 'Diving as soon as the hatches are shut', out ? 'bad' : ''); } else t += dt;
      me.wait = !hurry && t < DIVE.most; if (!me.wait && !hurry && !late) { late = true; tell(out ? `The boat dives. ${people(out)} still outside` : 'The boat dives with a hatch open', 'bad'); } return me.wait;
    },
    /** An emergency. go: what starts it, called now or when those outside have had their seconds. again: ordered by somebody, so that a second time means at once */
    rush({ depth = 0, out = 0, shut = true } = {}, go = null, again = false) {
      if (depth > DIVE.up || hurry) { go?.(); return; } if (grace !== null) { if (again) { then = go ?? then; away(); } return; }
      if (out) { grace = DIVE.grace; then = go; me.wait = true; tell(`EMERGENCY DIVE in ${DIVE.grace} seconds. ${people(out)} outside. Get below now`, 'bad'); return; } then = go; if (!shut) tell('EMERGENCY DIVE. The hatches are still open', 'bad'); away();
    },
    /** Somebody steers her up again: no dive */
    off() { grace = then = null; },
  };
  return me;
}
