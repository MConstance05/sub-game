// Which pieces of the boat can work, given the ones that can't: whatever needs one of those stops as well, and so on. Machines that need one another (power for the coolant pumps, steam for the power) go on
// together once they run. One pass over the whole list instead of a search for each question
import next from '../boats/next.js';
import { choices, register } from '../boats/register.js';

export const LIST = register(next), ROWS = new Map(LIST.map((r) => [r.id, r]));
const NEEDY = LIST.filter((r) => r.needs.length).map((r) => [r.id, r.needs.map(choices)]);
/** bad: Set of ids that don't work themselves. Returns the Set of all that don't work */
export function stopped(bad) {
  const out = new Set(bad); for (let more = out.size > 0; more;) { more = false; for (const [id, needs] of NEEDY) if (!out.has(id) && needs.some((n) => n.every((c) => out.has(c)))) { out.add(id); more = true; } } return out;
}
