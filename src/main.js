import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { THROTTLES, SATELLITE, SUB, TORPEDO, MISSILE, ROUND, WORLD, clamp, wrapAngle, bearingTo, missileFlightTime } from './sim/constants.js';
import { buildTerrain } from './sim/terrain.js';
import { Session } from './net/session.js';
import { Interpolator } from './net/interp.js';
import { Stage } from './view/stage.js';
import { Hud, esc } from './ui/hud.js';
import { Sound } from './ui/audio.js';

const $ = (s, el = document) => el.querySelector(s);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('sub-game.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sub-game.' + k, JSON.stringify(v)); } catch { /* private window */ } },
};
const settings = { name: '', volume: 0.7, quality: 'high', sensitivity: 1, ...store.get('settings', {}) };
const save = () => store.set('settings', settings);

const screen = $('#screen'), hudEl = $('#hud'), view = $('#view');
const sound = new Sound(settings.volume);
const terrain = buildTerrain();
const interp = new Interpolator();

let stage, hud;
let session = null;
let lobby = null; // latest lobby message
let round = null; // latest round message while playing
let meId = null;
let result = null; // last match result, shown in the lobby
let status = null;
let paused = false;
const play = { thr: 2, lock: null, contacts: new Map(), sunk: new Set(), keys: new Set(), sent: '', dead: 0, watch: 0, banner: null, moved: false, dived: false, fired: false };

// ---- screens ---------------------------------------------------------------
const CONTROLS = [
  ['W S', 'Speed up, slow down'], ['A D', 'Steer'], ['Space C', 'Rise, dive (hold)'], ['Mouse', 'Look and aim'], ['Wheel', 'Camera distance'], ['Right button', 'Zoom in'],
  ['Left button or 1', 'Fire a torpedo where you aim'], ['2', 'Launch a missile at the locked contact'], ['3', 'Drop a decoy'], ['X', 'Lock the contact nearest your aim'],
  ['F', 'Active sonar ping'], ['R', 'Damage control'], ['B', 'Emergency surface'], ['M', 'Large map'], ['Esc', 'Menu'],
];
const controlsHtml = () => `<dl class="controls">${CONTROLS.map(([k, v]) => `<div><dt>${k.split(' ').length <= 2 && !/button|Mouse|Wheel/.test(k) ? k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('') : `<kbd>${k}</kbd>`}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const TIPS = `<ul class="tips">
  <li><b>Slow is quiet.</b> Speed carries your sound for kilometres and deafens your own sonar.</li>
  <li><b>Hide.</b> Mountains, canyons and the thermal layer at ${WORLD.layerDepth} m all block sonar.</li>
  <li><b>A ping finds everyone nearby,</b> and shows everyone where you are.</li>
  <li><b>Come up for a satellite report.</b> Hold at ${SUB.periscopeDepth} m or shallower for ${SATELLITE.time} seconds to see roughly where everyone is. Your mast can be spotted from ${(SATELLITE.spotRange / 1000).toFixed(1)} km.</li>
  <li><b>Missiles</b> need you at ${SUB.missileDepth} m or shallower, and the launch gives you away.</li>
  <li><b>After ${ROUND.sweepStart / 60} minutes</b> sweeps start revealing every submarine.</li></ul>`;

function show(html, cls = '') { screen.className = cls; screen.innerHTML = html; screen.hidden = !html; }

function menu(error) {
  leavePlay();
  const code = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) ?? '';
  show(`<main class="menu">
    <h1>Sub Game</h1>
    <p class="lede">Hunt your friends in nuclear submarines. Last one alive wins.</p>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
    <form id="go">
      <label>Your name<input id="name" maxlength="16" autocomplete="off" value="${esc(settings.name)}" placeholder="Captain"></label>
      ${code ? `<button class="primary" name="join">Join room ${code}</button><div class="or"><button type="button" id="other">Do something else</button></div>` : `
      <button class="primary" type="button" id="host">Host a match</button>
      <div class="join"><label>Room code<input id="code" maxlength="4" autocomplete="off" spellcheck="false"></label><button name="join">Join</button></div>
      <button type="button" class="quiet" id="alone">Practise alone</button>`}
    </form>
  </main>`);
  const name = () => { settings.name = $('#name').value.trim(); save(); sound.start(); return settings.name; };
  $('#go').onsubmit = (e) => { e.preventDefault(); const c = code || $('#code').value.trim(); if (c.length === 4) join(c, name()); else $('#code').focus(); };
  if ($('#host')) $('#host').onclick = () => host(name());
  if ($('#alone')) $('#alone').onclick = () => host(name(), true);
  if ($('#other')) $('#other').onclick = () => { history.replaceState(null, '', location.pathname); menu(); };
}

function newSession() {
  session?.close();
  result = null;
  session = new Session({
    message: onMessage,
    status: (s) => { status = s; },
    failed: (text) => { session = null; status = null; sessionStorage.removeItem('seat'); menu(text); },
  });
  return session;
}
function host(name, alone = false) {
  waiting(alone ? 'Preparing to dive…' : 'Opening a room…');
  newSession().host(name, { alone });
  session.alone = alone;
}
function join(code, name) {
  waiting(`Joining room ${esc(code.toUpperCase())}…`);
  let seat = null;
  try { seat = JSON.parse(sessionStorage.getItem('seat')); } catch { /* none */ }
  newSession().join(code, name, seat?.code === code.toUpperCase() ? seat.token : undefined);
}
function waiting(text) {
  show(`<main class="menu"><p class="lede">${text}</p><button class="quiet" id="cancel">Cancel</button></main>`);
  $('#cancel').onclick = leave;
}
function leave() {
  session?.close(); session = null; status = null;
  sessionStorage.removeItem('seat');
  history.replaceState(null, '', location.pathname);
  menu();
}

function lobbyScreen() {
  const isHost = lobby.host === meId, url = `${location.origin}${location.pathname}?room=${lobby.code}`;
  const n = lobby.players.length;
  const byId = (id) => lobby.players.find((p) => p.id === id);
  show(`<main class="menu lobby">
    ${result ? `<div class="result"><h2>${result.winner ? `${esc(result.name)} wins the match` : 'The match is a draw'}</h2>
      <table><tr><th>Captain</th><th>Rounds won</th><th>Sunk</th></tr>${result.players.map((p) => `<tr><td><i style="background:${p.color}"></i>${esc(p.name)}</td><td>${p.score}</td><td>${p.kills}</td></tr>`).join('')}</table></div>` : ''}
    <div class="roomcode"><span>Room code</span><b>${esc(lobby.code)}</b><button id="copy">Copy invite link</button></div>
    <ul class="crew">${lobby.players.map((p) => `<li><i style="background:${p.color}"></i>${esc(p.name)}${p.id === meId ? ' (you)' : ''}<span>${p.online ? (p.id === lobby.host ? 'Host' : 'Ready') : 'Disconnected'}</span></li>`).join('')}
      ${n < 4 ? `<li class="empty">${n === 1 ? 'Waiting for another captain to join' : `Room for ${4 - n} more`}</li>` : ''}</ul>
    <div class="wins"><span>Rounds to win</span>${[1, 2, 3].map((k) => `<button data-n="${k}" ${isHost ? '' : 'disabled'} class="${k === lobby.wins ? 'on' : ''}">${k}</button>`).join('')}</div>
    ${isHost ? `<button class="primary" id="start" ${n < 2 ? 'disabled' : ''}>Start match</button><p class="fine">You are hosting, so keep this tab open until the match ends.</p>` : `<p class="lede">${esc(byId(lobby.host)?.name ?? 'The host')} will start the match.</p>`}
    <button class="quiet" id="leave">Leave room</button>
    <details><summary>Controls and tips</summary>${controlsHtml()}${TIPS}</details>
  </main>`);
  $('#copy').onclick = async (e) => { try { await navigator.clipboard.writeText(url); e.target.textContent = 'Link copied'; } catch { prompt('Copy this link', url); } };
  for (const b of screen.querySelectorAll('[data-n]')) b.onclick = () => session.send({ t: 'wins', n: Number(b.dataset.n) });
  if ($('#start')) $('#start').onclick = () => session.send({ t: 'start' });
  $('#leave').onclick = leave;
}

function pauseScreen() {
  paused = true;
  play.keys.clear();
  show(`<main class="menu pause">
    <h2>${round?.practice ? 'Practice' : 'The match is still running'}</h2>
    <button class="primary" id="resume">Back to the helm</button>
    <div class="settings">
      <label>Volume<input type="range" id="vol" min="0" max="1" step="0.05" value="${settings.volume}"></label>
      <label>Mouse speed<input type="range" id="sens" min="0.3" max="2.5" step="0.1" value="${settings.sensitivity}"></label>
      <label>Graphics<select id="qual">${['low', 'medium', 'high'].map((q) => `<option ${q === settings.quality ? 'selected' : ''} value="${q}">${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></label>
    </div>
    ${controlsHtml()}${TIPS}
    <button class="quiet" id="leave">${session?.isHost && !round?.practice ? 'Leave and end the match for everyone' : 'Leave'}</button>
  </main>`, 'over');
  $('#resume').onclick = resume;
  $('#vol').oninput = (e) => { settings.volume = Number(e.target.value); sound.setVolume(settings.volume); save(); };
  $('#sens').oninput = (e) => { settings.sensitivity = Number(e.target.value); save(); };
  $('#qual').onchange = (e) => { settings.quality = e.target.value; stage.setQuality(settings.quality); save(); };
  $('#leave').onclick = leave;
}
function resume() { paused = false; show(''); sound.start(); lockPointer(); }
function lockPointer() { const p = view.requestPointerLock?.(); p?.catch?.(() => {}); }

function leavePlay() {
  round = null; paused = false;
  hudEl.hidden = true;
  hud?.clearOverlay();
  play.contacts.clear(); play.keys.clear(); play.banner = null;
  interp.reset(); stage?.clear();
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---- messages from the host --------------------------------------------------
function onMessage(m) {
  switch (m.t) {
    case 'joined':
      meId = m.id;
      if (!session.isHost) sessionStorage.setItem('seat', JSON.stringify({ code: m.code, token: m.token }));
      if (m.code) history.replaceState(null, '', session.isHost ? location.pathname : `?room=${m.code}`);
      break;
    case 'lobby':
      lobby = m;
      if (session.alone) { if (m.phase === 'lobby' && !session.started) { session.started = true; session.send({ t: 'start' }); } } else if (m.phase === 'lobby') lobbyScreen();
      if (round) refreshRoster();
      break;
    case 'round': startRound(m); break;
    case 's':
      if (!round) break;
      interp.push(m, performance.now() / 1000);
      if (play.fresh && m.me) { play.fresh = false; stage.view.yaw = m.me.h; play.thr = m.me.thr; }
      noteContacts(m);
      break;
    case 'ev': if (round) onEvent(m.ev); break;
    case 'roundEnd': {
      if (!round) break;
      round.players = m.players;
      refreshRoster();
      const w = m.players.find((p) => p.id === m.winner);
      play.banner = { title: !w ? 'Nobody wins the round' : w.id === meId ? 'You win the round' : `${w.name} wins the round`, text: m.reason === 'time' ? 'Time ran out. The strongest hull takes it.' : m.final ? 'That decides the match.' : 'Next round starts shortly.', until: Infinity };
      if (w?.id === meId) sound.good();
      break;
    }
    case 'matchEnd':
      result = { winner: m.winner, name: m.players.find((p) => p.id === m.winner)?.name, players: [...m.players].sort((a, b) => b.score - a.score || b.kills - a.kills) };
      leavePlay();
      break;
    case 'err': { const text = m.m; session?.close(); session = null; sessionStorage.removeItem('seat'); menu(text); break; }
    default:
  }
}

function startRound(m) {
  const first = !round;
  round = { ...m, players: [...m.players, ...m.targets] };
  result = null;
  interp.reset(); stage.clear();
  Object.assign(play, { lock: null, contacts: new Map(), sunk: new Set(), dead: 0, watch: 0, sent: '', banner: null, fresh: true, thr: 2 });
  hudEl.hidden = false;
  hud.clearNotes(); hud.resize();
  refreshRoster();
  if (first) { show(''); paused = false; if (!document.pointerLockElement) lockPointer(); }
}
const refreshRoster = () => hud.setRoster(round.practice ? [] : lobby?.players?.map((p) => ({ ...p, ...round.players.find((q) => q.id === p.id), online: p.online })) ?? round.players, meId, round.wins, play.sunk);
const who = (id) => { const p = round.players.find((q) => q.id === id); return p ? `<b style="color:${p.color}">${id === meId ? 'You' : esc(p.name)}</b>` : 'Someone'; };

// Remember where contacts were last heard, for a while after they fade
function noteContacts(m) {
  const now = m.now, live = new Set();
  for (const c of m.c) {
    if (c.l === 2 && !c.alive) continue;
    const old = play.contacts.get(c.k);
    if (!old || old.lost) { if (m.me?.alive && now > 0) sound.contact(); }
    play.contacts.set(c.k, { ...c, seen: now, lost: false });
    live.add(c.k);
  }
  for (const [k, c] of play.contacts) if (!live.has(k)) { if (c.l === 1 || now - c.seen > 25 || play.sunk.has(k)) play.contacts.delete(k); else c.lost = true; }
  if (play.lock && !play.contacts.has(play.lock)) play.lock = null;
  if (!play.lock && play.contacts.size) lockNearest();
}

function lockNearest(next) {
  const me = interp.latest?.me;
  if (!me) return;
  const off = (c) => Math.abs(wrapAngle(bearingTo(me.x, me.z, c.x, c.z) - stage.view.yaw));
  const list = [...play.contacts.values()].sort((a, b) => off(a) - off(b));
  if (!list.length) { if (next) sound.denied(); return; }
  play.lock = next && list[0].k === play.lock && list[1] && off(list[1]) < 0.5 ? list[1].k : list[0].k;
  if (next) sound.click();
}

const NAMES = { engine: 'engine', sonar: 'sonar', tubes: 'torpedo tubes', rudder: 'steering' };
const CAUSES = { torpedo: 'a torpedo', missile: 'a missile', flooding: 'flooding', collision: 'a collision', grounding: 'running aground', 'crush depth': 'diving too deep', abandoned: 'leaving the match' };
function onEvent(e) {
  const fx = stage.effects, ear = stage.camera.position;
  const near = (x, y, z) => clamp(1 - Math.hypot(x - ear.x, y - ear.y, z - ear.z) / 1500, 0, 1);
  const mine = e.own === meId;
  switch (e.e) {
    case 'boom': {
      fx.explosion(e.x, e.y, e.z, e.k);
      const n = near(e.x, e.y, e.z);
      sound.boom(n);
      if (n > 0.6) stage.shake = Math.max(stage.shake, (n - 0.6) * 2.2);
      break;
    }
    case 'splash': fx.splash(e.x, e.z); break;
    case 'breach': fx.breach(e.x, e.z); break;
    case 'launch':
      if (mine) sound.torpedo();
      else { const me = interp.latest?.me; if (me?.alive) { sound.warn(); hud.note(`Torpedo launch heard, bearing ${String(Math.round((bearingTo(me.x, me.z, e.x, e.z) * 180) / Math.PI + 360) % 360).padStart(3, '0')}`, 'feed', 6000, 'warn'); } }
      break;
    case 'missile': sound.missile(); if (!mine) hud.note(`${who(e.own)} launched a missile`, 'feed', 7000, 'warn'); break;
    case 'decoy': sound.decoy(); break;
    case 'ping': fx.ping(e.x, e.y, e.z, true); sound.ping(true); break;
    case 'pinged': fx.ping(e.x, e.y, e.z, false); sound.ping(false); hud.note('Enemy ping. Their position is marked.', 'feed', 6000, 'warn'); break;
    case 'echo': sound.echoBack(); hud.note('Contact by ping', 'ribbons', 3500, 'good'); break;
    case 'respawn':
      play.sunk.delete(e.id);
      if (e.id === meId) { play.fresh = true; play.dead = 0; play.banner = null; play.lock = null; play.contacts.clear(); interp.reset(); } else hud.note(`${who(e.id)} is back`, 'feed', 5000);
      break;
    case 'satellite': sound.report(); hud.note(e.n ? 'Satellite report received' : 'Satellite report: no enemies found', 'ribbons', 4000, 'good'); break;
    case 'sweep': sound.ping(false); hud.note('Surveillance sweep: every submarine is revealed', 'feed', 7000, 'warn'); break;
    case 'blow': if (mine) sound.blow(); else hud.note('Ballast tanks blowing nearby', 'feed'); break;
    case 'homing': sound.warn(); break;
    case 'fooled': hud.note('Decoy worked', 'ribbons', 4000, 'good'); sound.good(); break;
    case 'repaired': hud.note('Repairs complete', 'ribbons', 3500, 'good'); sound.good(); break;
    case 'bump': stage.shake = 0.9; sound.boom(0.6); sound.groan(0.2); hud.note(`Hull struck: ${Math.round(e.d)}% damage`, 'ribbons', 4000, 'bad'); break;
    case 'hit':
      if (e.to === meId) {
        stage.shake = 1.5; sound.hit();
        const parts = [...e.broken.map((k) => NAMES[k]), ...(e.flood ? ['flooding'] : [])];
        hud.note(`Hit by ${CAUSES[e.k]}: ${e.d}% damage${parts.length ? `<small>${parts.join(', ')}</small>` : ''}`, 'ribbons', 5000, 'bad');
      } else { hud.note(`${e.k === 'missile' ? 'Missile' : 'Torpedo'} hit: ${e.d}%${e.broken.length ? `<small>${e.broken.map((k) => NAMES[k]).join(', ')} damaged</small>` : ''}`, 'ribbons', 5000, 'good'); sound.good(); }
      break;
    case 'sunk': {
      const last = play.contacts.get(e.id);
      play.sunk.add(e.id); play.contacts.delete(e.id);
      if (e.id !== meId) stage.wreck({ x: e.x, y: e.y, z: e.z, ...(last ? { h: last.h, p: last.p, r: last.r } : {}) });
      hud.note(e.by ? `${who(e.by)} sank ${e.id === meId ? '<b>you</b>' : who(e.id)}` : `${who(e.id)} ${e.id === meId ? 'were' : 'was'} lost to ${CAUSES[e.k] ?? 'the sea'}`, 'feed', 10000);
      if (e.by === meId) hud.note('Submarine sunk', 'ribbons', 6000, 'good big');
      if (e.id === meId) { play.dead = performance.now(); sound.groan(0.4); sound.groan(1.8); play.banner = { title: 'You were sunk', text: round.practice ? 'You get a new submarine in a moment.' : 'Watching the rest of the round. Click to change view.', until: performance.now() + 6000 }; }
      refreshRoster();
      break;
    }
    default:
  }
}

// ---- input -----------------------------------------------------------------
const act = (a, extra) => session?.send({ t: 'act', a, ...extra });
const refuse = (text) => { sound.denied(); hud.note(text, 'ribbons', 2500, 'bad'); };

function fireTorpedo() {
  const me = interp.latest?.me;
  if (!me?.alive || interp.latest.now < 0) return;
  if (!me.tubes.includes(0)) { refuse(me.tubes.some((t) => t > 0) ? 'Tubes are reloading' : 'No torpedoes left'); return; }
  const c = play.contacts.get(play.lock), yaw = stage.view.yaw;
  let depth = Math.max(4, -me.y);
  if (c && Math.abs(wrapAngle(bearingTo(me.x, me.z, c.x, c.z) - yaw)) < 0.7) depth = -c.y; // run at the target's depth
  act('torpedo', { hdg: yaw, depth });
  play.fired = true;
}
function fireMissile() {
  const s = interp.latest, me = s?.me;
  if (!me?.alive || s.now < 0) return;
  if (me.ms <= 0) { refuse('No missiles left'); return; }
  if (me.mcd > 0) { refuse('Missile not ready'); return; }
  if (-me.y > SUB.missileDepth) { refuse(`Rise to ${SUB.missileDepth} m to launch missiles`); return; }
  const c = play.contacts.get(play.lock);
  if (!c) { refuse('Missiles need a contact. Press X to lock one.'); return; }
  let x = c.x, z = c.z;
  for (let i = 0; i < 3; i++) { // aim where the target will be when the warhead gets there
    const t = -me.y / 24 + missileFlightTime(Math.hypot(x - me.x, z - me.z)) + -c.y / 48, v = c.lost ? 0 : c.v ?? 0;
    x = c.x + Math.sin(c.h ?? 0) * v * t; z = c.z - Math.cos(c.h ?? 0) * v * t;
  }
  if (Math.hypot(x - me.x, z - me.z) < MISSILE.minRange) { refuse('Target is too close for a missile'); return; }
  act('missile', { x, z, depth: -c.y });
}

const KEYS = {
  KeyW: () => { play.thr = Math.min(THROTTLES.length - 1, play.thr + 1); play.moved = true; sound.click(); },
  KeyS: () => { play.thr = Math.max(0, play.thr - 1); sound.click(); },
  Digit1: fireTorpedo, Digit2: fireMissile,
  Digit3: () => { const m = interp.latest?.me; if (m?.dec <= 0) refuse('No decoys left'); else if (m?.dcd > 0) refuse('Decoy not ready'); else act('decoy'); },
  KeyF: () => { const m = interp.latest?.me; if (m?.sys[1] > 0) refuse('Sonar is damaged'); else if (m?.pcd > 0) refuse('Ping is recharging'); else act('ping'); },
  KeyR: () => { const m = interp.latest?.me; if (m?.rcd > 0) refuse('Damage control is recharging'); else act('repair'); },
  KeyB: () => { if (interp.latest?.me?.bcd > 0) refuse('Emergency surface is recharging'); else act('blow'); },
  KeyX: () => lockNearest(true),
  KeyM: () => hud.toggleMap(),
};
const playing = () => round && !paused;
window.addEventListener('keydown', (e) => {
  if (!round || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape' && document.pointerLockElement) { document.exitPointerLock(); return; }
  if (e.code === 'Escape') { if (paused) resume(); else pauseScreen(); return; }
  if (!playing()) return;
  if (['Space', 'KeyC', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  play.keys.add(e.code);
  if (!e.repeat) KEYS[e.code]?.();
});
window.addEventListener('keyup', (e) => play.keys.delete(e.code));
window.addEventListener('blur', () => play.keys.clear());
view.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (round) e.preventDefault(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && round && !paused) pauseScreen(); });
let buttons = 0;
window.addEventListener('mousedown', (e) => {
  buttons = e.buttons;
  if (!playing() || screen.contains(e.target)) return;
  sound.start();
  if (!document.pointerLockElement) { lockPointer(); return; }
  if (e.button === 0) { if (interp.latest?.me?.alive) fireTorpedo(); else play.watch++; }
});
window.addEventListener('mouseup', (e) => { buttons = e.buttons; });
window.addEventListener('mousemove', (e) => {
  if (!playing() || !(document.pointerLockElement || e.buttons)) return;
  if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; // some browsers report a jump on lock
  const v = stage.view, k = 0.0021 * settings.sensitivity * (1 - v.zoom * 0.68);
  v.yaw = wrapAngle(v.yaw + e.movementX * k);
  v.pitch = clamp(v.pitch - e.movementY * k, -1.35, 0.9);
});
window.addEventListener('wheel', (e) => { if (playing()) stage.view.dist = clamp(stage.view.dist * Math.exp(e.deltaY * 0.0009), 75, 330); }, { passive: true });
window.addEventListener('resize', () => { stage.resize(); hud.resize(); });
window.addEventListener('beforeunload', (e) => { if (session?.isHost && !session.alone && lobby?.players.length > 1) e.preventDefault(); });
window.addEventListener('pagehide', () => { if (session?.isHost) session.close(); });

function sendHelm() {
  const k = play.keys, on = (...c) => c.some((q) => k.has(q));
  const rud = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0);
  const dive = (on('Space', 'ArrowUp') ? 1 : 0) - (on('KeyC', 'ArrowDown') ? 1 : 0);
  if (dive) play.dived = true;
  const s = `${play.thr},${rud},${dive}`;
  // Repeat now and then in case the host just restarted the round
  if (s === play.sent && performance.now() - play.sentAt < 500) return;
  play.sent = s; play.sentAt = performance.now();
  session.send({ t: 'in', thr: play.thr, rud, dive });
}

function hintText(s) {
  if (!s?.me?.alive || s.now < 0) return s?.now < 0 ? 'W and S set your speed · A and D steer · C dives' : '';
  if (!play.moved) return 'Press W to speed up and S to slow down. Faster is louder.';
  if (!play.dived) return 'Hold C to dive or Space to rise.';
  if (!play.contacts.size && s.now > 25 && s.now < 60) return 'No contacts yet. Rise to 18 m for a satellite report, or press F to ping.';
  if (!play.fired && play.contacts.get(play.lock)?.l === 2) return 'Put your aim on the lead ring and click to fire a torpedo.';
  return '';
}

// ---- main loop ---------------------------------------------------------------
const target = new THREE.Vector3();
let last = performance.now(), slow = 0, warned = 0, groaned = 0, idleYaw = 0.6;
function frame(t = performance.now()) {
  const dt = Math.min(0.1, Math.max(0.001, (t - last) / 1000));
  last = t;
  if (round) gameFrame(dt, t); else idleFrame(dt);
  stage.render();
}
function idleFrame(dt) {
  // Behind the menus: a submarine running on the surface near an island
  idleYaw += dt * 0.025;
  idleState.now += dt;
  Object.assign(stage.view, { yaw: idleYaw, pitch: -0.1, dist: 150, zoom: 0 });
  stage.update(dt, idleState, target.set(idleState.me.x, idleState.me.y, idleState.me.z));
  sound.ambience({ on: false, speed: 0, under: false });
}
const idleState = { now: 0, me: { x: -60, y: -SUB.surfaceDepth, z: 330, h: -0.9, p: 0, r: 0, v: 7, vy: 0, rud: 0, alive: true }, c: [], tp: [], ml: [], dc: [] };

function gameFrame(dt, t) {
  const s = interp.sample(t / 1000), me = s?.me;
  if (playing()) sendHelm();
  const v = stage.view;
  v.zoom += ((playing() && buttons & 2 ? 1 : 0) - v.zoom) * Math.min(1, dt * 12);

  let watching = null;
  if (me && !me.alive && t - play.dead > 5000) {
    const list = s.c.filter((c) => c.l === 2 && c.alive);
    watching = list[play.watch % (list.length || 1)] ?? null;
  }
  const at = watching ?? me;
  if (at) target.set(at.x, at.y, at.z);
  stage.update(dt, s, at ? target : null);

  const contacts = [...play.contacts.values()].map((c) => (!c.lost && s?.c.find((q) => q.k === c.k)) || c);
  let aim = null;
  const c = contacts.find((q) => q.k === play.lock);
  if (me?.alive && c && c.l === 2 && !c.lost) {
    let x = c.x, z = c.z, time = 0;
    for (let i = 0; i < 4; i++) { time = Math.hypot(x - me.x, z - me.z) / (TORPEDO.speed - 3); x = c.x + Math.sin(c.h) * c.v * time; z = c.z - Math.cos(c.h) * c.v * time; }
    if (time < TORPEDO.life) aim = { x, y: c.y, z, hdg: bearingTo(me.x, me.z, x, z) };
  }

  if (status) hud.alert('net', esc(status));
  if (playing() && !document.pointerLockElement) hud.alert('click', 'Click to take the helm', 'ok');
  if (me?.alive && s.now > 0) {
    const homing = s.tp.filter((q) => !q.o && q.hm);
    if (homing.length) {
      const d = Math.min(...homing.map((q) => Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z)));
      hud.alert('homing', `Torpedo homing on you · ${Math.round(d / 10) * 10} m`, 'danger');
      if (t - warned > 300 + d * 0.9) { warned = t; sound.warn(); }
    }
    if (-me.y > SUB.crushDepth - 25) { hud.alert('deep', -me.y > SUB.crushDepth ? 'Hull is being crushed. Rise now.' : 'Close to crush depth', -me.y > SUB.crushDepth ? 'danger' : 'warn'); if (t - groaned > 4000) { groaned = t; sound.groan(); } }
    const f = Math.sign(me.v || 1) * 150, under = me.y - terrain.heightAt(me.x, me.z), ahead = me.y - terrain.heightAt(me.x + Math.sin(me.h) * f, me.z - Math.cos(me.h) * f);
    if (Math.min(under, ahead) < 22 && Math.abs(me.v) > 3) hud.alert('ground', ahead < 22 ? 'Terrain ahead' : 'Shallow bottom');
    if (Math.hypot(me.x, me.z) > WORLD.battleRadius) hud.alert('edge', 'Edge of the battle area. Turn back.');
    if (me.fl > 0 && me.rt === 0) hud.alert('flood', me.rcd === 0 ? 'Flooding. Press R for damage control.' : 'Flooding', 'danger');
    if (me.rt > 0) hud.alert('dc', 'Damage control at work', 'ok');
    if (me.cav && me.thr >= 4) hud.alert('cav', 'Propeller is cavitating. Very loud. Slow down or go deeper.');
    if (me.mast) hud.alert('mast', me.scd > 0 ? `Mast up · next satellite report in ${Math.ceil(me.scd)} s` : `Mast up · receiving satellite report ${Math.ceil(SATELLITE.time - me.sat)} s`, 'ok');
    if (me.exp > 0) hud.alert('exp', 'Your position is revealed');
  }
  if (play.banner && t < play.banner.until) hud.alert('banner', `<strong>${esc(play.banner.title)}</strong>${esc(play.banner.text)}`, 'banner');
  if (s && s.now < 0) hud.alert('count', `<strong>${Math.ceil(-s.now)}</strong>Get ready`, 'banner');

  hud.update({ me, now: s?.now ?? -1, round: round.n, practice: round.practice, hint: hintText(s), terrain });
  hud.drawMap({ me, contacts, state: s, yaw: v.yaw, players: round.players, meId });
  hud.drawOverlay({ stage, me, contacts, lock: play.lock, aim, state: s, players: round.players, yaw: v.yaw, zoom: v.zoom, spectating: !me?.alive });
  sound.ambience({ on: !!me?.alive, speed: Math.min(1, Math.abs(me?.v ?? 0) / SUB.vmax), cav: me?.cav, under: stage.under });

  // Drop the quality once if this computer cannot keep up
  slow = dt > 0.04 ? slow + dt : Math.max(0, slow - dt * 0.5);
  if (slow > 6 && !document.hidden && settings.quality !== 'low') { slow = 0; settings.quality = settings.quality === 'high' ? 'medium' : 'low'; stage.setQuality(settings.quality); hud.note(`Graphics set to ${settings.quality} to keep the game smooth`, 'feed'); }
}

try {
  stage = new Stage(view, terrain);
  hud = new Hud(hudEl, $('#overlay'), terrain);
  stage.setQuality(settings.quality);
  if (import.meta.env.DEV || import.meta.env.VITE_DEBUG) window.game = { stage, hud, interp, play, frame, sendHelm, THREE, get session() { return session; }, get round() { return round; }, pauseLoop() { stage.renderer.setAnimationLoop(null); }, idleState, onEvent };
  stage.renderer.setAnimationLoop(frame);
  menu();
} catch (err) {
  console.error(err);
  show('<main class="menu"><h1>Sub Game</h1><p class="error">This game needs WebGL, and your browser could not start it. Turn on hardware acceleration in your browser settings, or try Chrome, Edge or Firefox.</p></main>');
}
