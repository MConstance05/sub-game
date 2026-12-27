// How many of the twelve missile hatches hold a hypersonic, and how many a cruise missile. Every player picks this before the match, wherever they
// choose what they take along, and it stays that way until the match is over
import { HYPER } from '../sim/constants.js';
import { cleanMix } from '../sim/hyper.js';
import { CRUISE } from '../sim/ports.js';

const N = CRUISE.length, both = (off = []) => !off.includes('missile') && !off.includes('hyper'); // with one of them switched off the other has all the hatches
export const mixHtml = (s, off, map = s.map) => (both(off) ? `<section class="racks" id="mix"><h3>Your missile hatches <span>${N}</span></h3><label><span>Hypersonic<small></small></span><input type="range" min="0" max="${N}" step="1" aria-label="Hypersonic missiles, the rest are cruise missiles"><b></b></label>
  <p class="fine">Hypersonic missiles are much faster but fly dead straight, only from ${HYPER.minRange / 1000} km, and hardly reach below ${HYPER.half + 20} m.<span id="mixfar"${map === 'small' ? '' : ' hidden'}> On the small map hardly anything is that far away.</span></p></section>` : '');
export const mixMap = (map) => { const e = document.querySelector('#mixfar'); if (e) e.hidden = map !== 'small'; };
export function onMix(s, off, then) {
  const box = document.querySelector('#mix'); if (!box) return; const e = box.querySelector('input'), show = () => { const n = (s.hyper = cleanMix(s.hyper)); e.value = n; e.nextElementSibling.textContent = n; box.querySelector('small').textContent = `and ${N - n} cruise`; };
  e.oninput = () => { s.hyper = Number(e.value); show(); }; e.onchange = () => then?.(); show();
}
