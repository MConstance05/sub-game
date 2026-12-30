import { CONTEXTS } from '../shared/bindings.js';
import { FINDINGS } from './findings.js';
const $ = (q) => document.querySelector(q), D = { a: ['A', 'Naval command system'], b: ['B', 'Cinematic'], c: ['C', 'Waterline (hybrid)'] };
const SCREENS = [['menu', 'Main menu'], ['lobby', 'Room'], ['teams', 'Teams and bots'], ['loadout', 'Loadout'], ['hud', 'Submarine'], ['map', 'Map and strike'], ['heli', 'Helicopter'], ['jet', 'Fighter jet'], ['ship', 'Destroyer'], ['spectate', 'Watching'], ['settings', 'Settings and keys'], ['pause', 'Pause'], ['results', 'Round over'], ['loading', 'Loading'], ['fault', 'Connection lost']], BOTH = 6;
const small = matchMedia('(max-width:760px)').matches;
const T = { d: 'c', screen: 'menu', size: small ? '1366x768' : '1920x1080', back: 'under', situation: 'hunting', scale: '1', safe: 'false', see: 'none', future: 'true' };
try { Object.assign(T, JSON.parse(localStorage.getItem('study') ?? '{}')); } catch { /* starts from the beginning */ }
if (!D[T.d]) T.d = 'c';
const pick = (k, name, l) => `<label>${name}<select data-k="${k}" id="s-${k}">${l.map(([v, t]) => `<option value="${v}" ${T[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
const have = () => (T.d === 'c' ? SCREENS : SCREENS.slice(0, BOTH));
function bar() {
  if (!have().some(([k]) => k === T.screen)) T.screen = 'hud';
  $('#bar').innerHTML = `<div class="g">${Object.entries(D).map(([k, [l, n]]) => `<button data-d="${k}" aria-pressed="${T.d === k}">${l}${small ? '' : `, ${n}`}</button>`).join('')}</div>${pick('screen', 'Screen', have())}${small ? '<details><summary>Window, light, colours</summary>' : ''}${pick('size', 'Window', [['1366x768', 'Laptop 1366 × 768'], ['1920x1080', '1920 × 1080'], ['2560x1440', '2560 × 1440'], ['3440x1440', '3440 × 1440']])}${pick('back', 'Light', [['under', 'Under water'], ['surface', 'Bright day'], ['dusk', 'Dusk'], ['night', 'Night']])}${pick('situation', 'Situation', [['hunting', 'Hunting'], ['attack', 'Torpedo coming'], ['damaged', 'Damaged']])}${pick('scale', 'Text', [['0.85', 'Small'], ['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Largest']])}${pick('safe', 'Colours', [['false', 'Standard'], ['true', 'For colour blindness']])}${pick('see', 'Seen with', [['none', 'Full colour vision'], ['protan', 'Red blindness'], ['deutan', 'Green blindness'], ['tritan', 'Blue blindness'], ['grey', 'No colour']])}${pick('future', 'Planned systems', [['true', 'Shown'], ['false', 'Hidden']])}<button data-full>Full screen</button>${small ? '</details>' : ''}`;
}
let frame = null, now = null;
const tell = (k) => frame?.contentWindow?.postMessage({ proto: 'set', k, v: T[k] }, '*'), all = () => ['back', 'situation', 'scale', 'safe', 'future'].forEach(tell);
function fit() {
  if (!frame || $('#v-try').hidden) return; const [w, h] = T.size.split('x').map(Number), hold = $('#hold'), full = document.fullscreenElement === hold, W = full ? innerWidth : hold.clientWidth, H = full ? innerHeight : Math.max(small ? 320 : 580, innerHeight - hold.getBoundingClientRect().top - scrollY - (small ? 90 : 46));
  const z = small && !full ? Math.max(W / w, Math.min(1, H / h)) : Math.min(1, W / w, H / h); frame.style.cssText = `width:${w}px;height:${h}px;transform:scale(${z});filter:${T.see === 'none' ? 'none' : T.see === 'grey' ? 'grayscale(1)' : `url(#${T.see})`}`; $('#stage').style.cssText = `width:${w * z}px;height:${h * z}px`;
  $('#say').textContent = `${small ? 'Swipe sideways to see the whole screen. ' : ''}Shown at ${Math.round(z * 100)}% of a ${w} × ${h} window. ${{ a: 'Click and use the keys printed on the soft keys.', b: 'Click through it. Esc goes back.', c: 'Click through it. Esc goes back, M opens the map, and settings let you really change the keys.' }[T.d]} Nothing here is connected to the game.`;
}
function show() {
  try { localStorage.setItem('study', JSON.stringify(T)); } catch { /* not kept */ }
  if (now !== T.d) { now = T.d; $('#stage').innerHTML = `<iframe title="Prototype ${T.d.toUpperCase()}" src="${T.d}.html#${T.screen}"></iframe>`; frame = $('#stage iframe'); frame.onload = all; } else { all(); frame.contentWindow.postMessage({ proto: 'go', screen: T.screen }, '*'); }
  fit();
}
addEventListener('message', (e) => { if (e.source !== frame?.contentWindow || e.data?.proto !== 'at') return; if (SCREENS.some(([k]) => k === e.data.screen) && e.data.screen !== T.screen) { T.screen = e.data.screen; bar(); } });
$('#bar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.d) { T.d = b.dataset.d; bar(); show(); } else $('#hold').requestFullscreen?.().catch(() => {}); });
$('#bar').addEventListener('change', (e) => { const k = e.target.dataset.k; T[k] = e.target.value; show(); });
addEventListener('resize', fit); document.addEventListener('fullscreenchange', fit);

const cmp = SCREENS.slice(0, BOTH), OWN = { menu: 'Today', lobby: 'Today', teams: 'Today: no teams, bots in one list', loadout: 'Today: mixed into the match page', hud: 'Today', map: 'Today' };
$('#v-compare').innerHTML = cmp.map(([k, n]) => `<h2>${n}</h2><div class="four">${[['now', OWN[k]], ['a', 'A, Naval command system'], ['b', 'B, Cinematic'], ['c', 'C, Waterline']].map(([d, t]) => `<figure><img loading="lazy" src="pictures/${d}-${k}.webp" alt="${n}: ${t}"><figcaption>${t}</figcaption></figure>`).join('')}</div>`).join('');
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
$('#v-keys').innerHTML = `<h2>Every key, today and proposed</h2><p>Green marks a change or something new. No live key has been changed. In direction C, Settings lets you try the changes and shows conflicts.</p>${Object.values(CONTEXTS).map((c) => `<h3>${c.name}</h3><div class="scroll"><table><thead><tr><th>What it does</th><th>Today</th><th>Proposed</th><th>Why</th></tr></thead><tbody>${c.list.map(([, a, t, p, w]) => `<tr><td>${esc(a)}</td><td>${esc(t) || '<span style="color:var(--dim)">none</span>'}</td><td class="${t !== p ? 'new' : ''}">${esc(p)}</td><td>${esc(w)}</td></tr>`).join('')}</tbody></table></div>`).join('')}`;
$('#v-findings').innerHTML = FINDINGS;
function route() { const v = ['try', 'compare', 'keys', 'findings'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'try'; for (const m of document.querySelectorAll('main')) m.hidden = m.id !== `v-${v}`; for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.hash === `#${v}`); scrollTo(0, 0); fit(); }
addEventListener('hashchange', route); bar(); route(); show();
