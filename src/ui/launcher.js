// What the launcher behind the sail holds. Every player picks one of four before the match, wherever they choose what they take along, and it stays
// that way until the match is over
import { PODS, ROCKETS, SKYPOD } from '../sim/constants.js';
import { cleanPod, podOf } from '../sim/skypod.js';
import { emptyOf } from '../sim/rules.js';
import { icons } from './icons.js';

const km = (n) => `${n / 1000} km`, NAMES = [
  ['Canisters', `${ROCKETS.count} explosive canisters at a target up to ${km(ROCKETS.maxRange)} away`],
  ['Anti-air missiles', `Shoots at jets, helicopters and radar planes within ${km(SKYPOD.podair.from)}`],
  ['Missile defence', 'Shoots down missiles and bombs that come for you'],
  ['Close-in gun (CIWS)', 'Bullets at missiles, close aircraft and surfaced subs'],
];
const gone = (r) => (r ? [...r.off, ...(r.full ? emptyOf(r.loadout) : [])] : []); // what nobody has in this match
export const podHtml = () => `<section class="racks podpick" id="podpick"><h3>Your launcher <span>Behind the sail</span></h3>${NAMES.map(([name, what], i) => `<label><input type="radio" name="pod" value="${i}">${icons[PODS[i]]}<span>${name}<small>${what}</small></span></label>`).join('')}
  <p class="fine">Works on the surface only. Canisters go where you aim. The other three stay up, look round and fire by themselves. You keep your choice for the whole match.</p></section>`;
// Can be called again whenever the rules have changed. What is not in the match can't be picked, and shows what the boat has instead
export function onPod(s, rules, then) {
  const box = document.querySelector('#podpick'); if (!box) return; const off = gone(rules), can = (k) => !off.includes(PODS[k]), now = podOf(s.pod, can); box.hidden = !PODS.some((_, k) => can(k));
  for (const e of box.querySelectorAll('input')) { const k = Number(e.value); e.disabled = !can(k); e.checked = k === now; e.closest('label').classList.toggle('none', !can(k)); e.onchange = () => { s.pod = cleanPod(k); then?.(); }; }
}
