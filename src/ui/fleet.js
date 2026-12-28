// The aircraft carriers on the page for a match of your own, and the box for them in a standard one.
import { FLEET, cleanFleet } from '../sim/rules.js';

// Turned on once the carriers can fly, fight and take damage. Until then #carrier at the end of the address shows them
export const READY = false;
export const carriersOn = () => READY || (typeof location !== 'undefined' && location.hash === '#carrier');

const SIDES = [['all', 'Everyone'], ['bots', 'The players'], ['players', 'The enemy subs']]; // named after whom it fights
const REARM = FLEET.rearm.map((t) => [String(t), t < 120 ? '1 min' : `${t / 60} min`]), SKILL = [['calm', 'Calm'], ['usual', 'Usual'], ['fierce', 'Fierce']];
export function fleetHtml(f, step, pick, bots) {
  if (!carriersOn()) return ''; const row = (what, small, how) => `<div class="row"><div>${what}${small ? `<small>${small}</small>` : ''}</div>${how}</div>`, n = (k, name) => step(`fleet.${k}`, f[k], FLEET.most[k], name), each = f.count > 1 ? ' each' : '';
  return `<section class="fleet"><h3>Aircraft carrier</h3>
    ${row('Aircraft carriers', 'Run by the computer. They launch jets and helicopters over the whole map', n('count', 'Aircraft carriers'))}
    ${f.count ? `${row(`Jets${each}`, '', n('jets', 'Jets'))}${row(`Helicopters${each}`, '', n('helis', 'Helicopters'))}${row(`Escorts${each}`, 'Destroyers that stay round it, besides those above', n('escorts', 'Escorts'))}
    ${bots ? row('Fights', '', pick('fleet.side', f.side, SIDES)) : ''}
    ${row('Rearming', 'After an aircraft lands, until it can fly again', pick('fleet.rearm', String(f.rearm), REARM))}
    ${row('Its captain', '', pick('fleet.skill', f.skill, SKILL))}
    ${row('Nuclear bombs for its jets', '', pick('fleet.nukes', f.nukes ? '1' : '0', [['0', 'Off'], ['1', 'On']]))}` : ''}</section>`;
}
// The rules after a button of that section, or null when it is not one of them. by: one more or one fewer, value: the one that was picked
export function fleetSet(f, id, { by, value }) {
  if (!id.startsWith('fleet.')) return null; const k = id.slice(6);
  return cleanFleet({ ...f, [k]: by ? f[k] + by : k === 'rearm' ? Number(value) : k === 'nukes' ? value === '1' : value });
}
