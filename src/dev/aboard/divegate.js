// What stands between the order to dive and the dive, at the surface: the hatches to the deck and the people out there. Kept by the captain's page (share.js); the crew who shut the hatches are in
// hatches.js and outside.js. No page in here.
//   nobody outside and every upper hatch shut: the boat dives in the same step
//   otherwise everybody is told, all free hatches shut together, and she goes as soon as the last one is home; after `most` seconds she goes in any case
//   an emergency dive (flooding the tanks) waits for nothing and says so first
export const DIVE = { most: 12, calm: 1, up: 6.5, hurry: 15 }; // seconds at most; after how long without the wish it is forgotten; the depth above which she counts as surfaced, metres; for how long an emergency makes the crew run

const people = (n) => (n === 1 ? 'One person is' : `${n} people are`);
export function createDiveGate(tell = () => {}) {
  let wish = 0, t = null, hurry = 0, late = false;
  const me = {
    wait: false, get rig() { return wish > 0 || hurry > 0; }, get hurry() { return hurry > 0; }, get since() { return t; },
    // want: somebody steers her down, or a depth is ordered. depth: how deep she is. out: how many are outside. shut: every upper hatch is home. Answers whether the dive has to wait
    step(dt, { want = false, depth = 0, out = 0, shut = true } = {}) {
      wish = want ? DIVE.calm : Math.max(0, wish - dt); hurry = Math.max(0, hurry - dt); if (depth > DIVE.up) wish = 0;
      if (!wish) { t = null; late = false; return (me.wait = false); } if (shut && !out) return (me.wait = false);
      if (t === null) { t = 0; if (!hurry) tell(out ? `Diving. ${people(out)} outside: get below now. Shift C at the helm dives at once` : 'Diving as soon as the hatches are shut', out ? 'bad' : ''); } else t += dt;
      me.wait = !hurry && t < DIVE.most; if (!me.wait && !hurry && !late) { late = true; tell(out ? `The boat dives. ${people(out)} still outside` : 'The boat dives with a hatch open', 'bad'); } return me.wait;
    },
    /** An emergency: she goes now */
    rush({ depth = 0, out = 0, shut = true } = {}) { if (depth > DIVE.up || hurry) return; hurry = DIVE.hurry; me.wait = false; if (out || !shut) tell(out ? `EMERGENCY DIVE. ${people(out)} outside. Get below or swim clear` : 'EMERGENCY DIVE. The hatches are still open', 'bad'); },
  };
  return me;
}
