// The in-game display: panels are HTML, and anything tied to the 3D view is drawn on a canvas.
import { Deck } from './deck.js';
import { PODS, THROTTLES, sweepsOf, SUB, WORLD, KNOT, TORPEDO, MISSILE, HYPER, PLAN, ICBM, DEEPNUKE, burstAt, ROCKETS, ANTI, BUOY, AWACS, HELI, SAM, DECOY, PING, SCAN, QUIET, ARRAY, LISTEN, LOADS, NUKETORP, TOMAHAWK, heardFrom, hearingOf, MINE, DAMAGE_CONTROL, BLOW, PLUNGE, PILOT, SYSTEMS, SYSTEM_REPAIR, ROUND, ORBITAL, JET, clamp, wrapAngle, bearingTo } from '../sim/constants.js';
import { KINDS } from '../sim/jetaim.js';
import { LOADS as JETLOAD } from '../jetfly.js';
import { lightRange, sheetsAt, lands, passTime } from '../sim/orbital.js';
import { icons } from './icons.js';
import { hyperTime } from '../sim/hyper.js';
import { drawDepth, tagDepth } from './burstdepth.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const AMBER = '#ffc452', RED = '#ff5a45', WHITE = '#e9f1f3', OWN = '#7fe3c4', ICE = '#9fd8ff', NAVY = '#c3ccd2', CALM = '#a9b8bd';
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
const deg3 = (a) => String(Math.round(((a * 180) / Math.PI + 360) % 360) % 360).padStart(3, '0');
export const km = (m) => (m / 1000).toFixed(m < 9950 ? 1 : 0) + ' km';
const FAST = '#ffe27a', big = (k) => k === 'n' || k === 'd'; // hypersonics, and whether a kind on the plan is an SLBM
const DEPTH_MAX = 440, TARGET_ROOM = 48; // the second: pixels beside the depth gauge for the depth you are going to
const many = (n) => (n === Infinity ? '∞' : n);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;

const SLOTS = [
  ['torpedo', '1', 'Torpedo'], ['missile', '2', 'Cruise missile'], ['hyper', '⇧ 2', 'Hypersonic missile: Shift with 2. Very fast, never turns, from 2 km away. For targets near the surface'], ['decoy', '3', 'Decoy'], ['scan', '4', 'SeaScan drone. N turns its fake submarine noise on or off'], ['mine', '5', 'Sonar mine'], ['anti', '6', 'Anti-missile missile. Z turns auto fire on or off'], ['rockets', '7', ''], ['icbm', '8', 'SLBM for the surface, aimed on the map'], ['deep', '9', 'SLBM that sinks and goes off deep under water, aimed on the map'],
  ['ping', 'F', 'Active ping'], ['array', 'H', 'Towed sonar array'], ['quiet', 'Q', 'Silent running'], ['repair', '', 'Damage control. It starts by itself when something is damaged, then takes a minute to recharge'], ['blow', '⇧ Space', 'Emergency surface: Shift with Space'], ['plunge', '⇧ C', 'Emergency dive: Shift with C floods the ballast tanks and sinks to 150 m. Again levels off'],
];

const AIR = [['buoy', 'R', 'Radio buoy. Links you with aircraft while you are deeper than your mast reaches'], ['plane', '0', 'Radar plane, called to your buoy or to you'], ['heli', 'J', 'Submarine-hunting helicopter, sent to a spot on the map. J again moves it. B flies it yourself'], ['jet', 'U', 'Fighter jet, sent to a spot on the map with the weapons you choose. U again flies it yourself, Shift with U moves it'], ['sam', 'K', 'Surface-to-air missile. Shift with K turns automatic fire on or off']];
// And what a helicopter has while you fly it
const FLYER = [['flytorp', '1', 'Torpedo, dropped where you look', 'torpedo'], ['flydart', '2', 'Hellfire, at what you have identified on the surface', 'hellfire'], ['flygun', 'Q', 'Door guns. You aim, on the side you look out of', 'cannon'], ['flydip', 'F', 'Sonar on a cable, while it hovers low', 'dip'], ['flyflare', '', 'Flares, against missiles. The crew throws them by itself', 'flare'], ['flyback', 'B', 'Give it back to its crew', 'sub']];
// And a jet
const JETROW = [['jetgun', '1', 'Gun. Hold it down', 'cannon'], ['jetmain', '2', 'The weapons it was sent with', 'hellfire'], ['jetheat', 'Q', 'Heat-seeking missile, at aircraft', 'hellfire'], ['jetflare', 'F', 'Flares, against missiles that follow heat. They go off by themselves, and F throws some sooner', 'flare'], ['jetjam', 'E', 'Jammer, against missiles with radar. It starts by itself, and E starts it sooner', 'jammer'], ['jetback', 'U', 'Give it back to its pilot', 'sub']];

const PLAN_BUTTON = { x: 30, y: 68, w: 138, h: 32 };
const SCAN_BUTTON = { x: 30, y: 30, w: 138, h: 32 }; // on the large map
export class Hud {
  constructor(root, overlay, terrain) {
    this.root = root;
    this.overlay = overlay;
    this.g = overlay.getContext('2d');
    root.innerHTML = `
      <div class="top"><div class="roster" data-r="left"></div><div class="clock"><b data-r="time"></b><span data-r="round"></span></div><div class="roster" data-r="right"></div></div>
      <div class="alerts" data-r="alerts" aria-live="polite"></div>
      <div class="ribbons" data-r="ribbons"></div>
      <div class="feed" data-r="feed"></div>
      <div class="ship panel"><div class="air">${AIR.map(([id, key, name]) => `<div class="slot" data-w="${id}" title="${name}"><i class="cool"></i>${icons[id]}<kbd>${key}</kbd><em></em><b class="auto"></b></div>`).join('')}</div>
        <div class="systems" data-r="systems">${[...SYSTEMS, 'flood'].map((s) => `<span data-s="${s}" title="${s}">${icons[s]}</span>`).join('')}<span class="cover" data-r="cover" title="Hidden by terrain">${icons.cover}</span></div>
        <div class="hullrow">${icons.sub}<div><div class="hullbar"><i data-r="hull"></i></div><span class="hullnum" data-r="hullnum"></span></div></div>
        <div class="helm">
          <div class="telegraph" data-r="telegraph">${[...THROTTLES].reverse().map((t) => `<span>${t.name}</span>`).join('')}</div>
          <div class="read">
            <div class="big"><b data-r="speed"></b><small>kn</small></div>
            <div class="big"><b data-r="depth"></b><small>m deep</small></div>
            <div class="rudder"><i data-r="rudder"></i></div>
            <div class="noise"><label>Noise</label><div><i data-r="noise"></i></div><span data-r="heard"></span></div>
          </div>
        </div>
      </div>
      <canvas class="depth" data-r="gauge"></canvas><div class="sidehint" data-r="side"></div>
      <div class="weapons" data-r="weapons">${SLOTS.map(([id, key, name]) => `<div class="slot" data-w="${id}" title="${name}"><i class="cool"></i>${icons[id]}<kbd>${key}</kbd><em></em>${id === 'anti' ? '<b class="auto">Auto</b>' : id === 'scan' || id === 'quiet' || id === 'array' || id === 'plunge' || id === 'rockets' ? '<b class="auto"></b>' : ''}${id === 'torpedo' ? '<div class="tubes"><i></i><i></i><i></i><i></i></div>' : id === 'decoy' ? '<div class="tubes"><i></i><i></i></div>' : ''}</div>`).join('')}<div class="racks" data-r="racks"></div></div>
      <div class="weapons flybar">${FLYER.map(([id, key, name, icon]) => `<div class="slot" data-w="${id}" title="${name}"><i class="cool"></i>${icons[icon]}<kbd>${key}</kbd><em></em><b class="auto"></b></div>`).join('')}</div>
      <div class="weapons flybar jetbar">${JETROW.map(([id, key, name, icon]) => `<div class="slot" data-w="${id}" title="${name}"><i class="cool"></i>${icons[icon]}<kbd>${key}</kbd><em></em><b class="auto"></b></div>`).join('')}</div>
      <div class="hint" data-r="hint"></div>
      <div class="deck" data-r="deck"></div><canvas class="fall" data-r="fall" title="Passive sonar: what you hear, by direction, newest at the top"></canvas><div class="look" data-r="look"></div><canvas class="map" data-r="map"></canvas>`;
    this.r = Object.fromEntries([...root.querySelectorAll('[data-r]')].map((e) => [e.dataset.r, e]));
    this.slots = Object.fromEntries([...root.querySelectorAll('[data-w]')].map((e) => [e.dataset.w, { el: e, cool: e.querySelector('.cool'), n: e.querySelector('em') }]));
    this.sys = Object.fromEntries([...root.querySelectorAll('[data-s]')].map((e) => [e.dataset.s, e]));
    this.tele = [...this.r.telegraph.children].reverse();
    this.tubes = [...root.querySelectorAll('[data-w=torpedo] .tubes i')]; this.pair = [...root.querySelectorAll('[data-w=decoy] .tubes i')];
    this.deck = new Deck(this.r.deck);
    this.bigMap = false; this.mapAt = { x: 0, z: 0 }; this.mapZoom = 1; this.mapMid = { x: 0, z: 0 };
    this.terrain = terrain; this.chart = this.drawChart(terrain);
    this.last = {};
    document.fonts?.addEventListener?.('loadingdone', () => { this.gaugeKey = null; });
    this.resize();
  }

  resize() {
    const d = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = d;
    this.overlay.width = window.innerWidth * d; this.overlay.height = window.innerHeight * d;
    this.gaugeKey = null; this.mapDrawn = 0;
    for (const k of ['map', 'gauge']) { const c = this.r[k], b = c.getBoundingClientRect(); if (b.width) { c.width = b.width * d; c.height = b.height * d; } }
  }

  // The submarine from above can be hidden. What is on the right keeps clear of it
  toggleDeck(on) { this.showDeck = on; this.root.classList.toggle('decked', on); }

  // Only touch the page when a value really changed
  set(el, key, v) { const id = el.dataset.r + key; if (this.last[id] === v) return; this.last[id] = v; if (key === 'text') el.textContent = v; else if (key === 'width') el.style.width = v; else if (key === 'left') el.style.left = v; else el.className = v; }

  newMap() { this.chart = this.drawChart(this.terrain); this.mapZoom = 1; this.mapMid = { x: 0, z: 0 }; this.mapAt = { x: 0, z: 0 }; this.mapDrawn = 0; }
  drawChart(terrain) {
    const n = 1024, c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d'), img = g.createImageData(n, n), R = WORLD.hardRadius;
    const stops = [[-440, 8, 26, 38], [-330, 13, 42, 58], [-220, 22, 66, 84], [-110, 44, 104, 120], [-30, 92, 156, 162], [-0.1, 142, 192, 186], [0, 176, 160, 120], [25, 122, 134, 86], [200, 170, 168, 148]];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * 2 * R - R, z = ((j + 0.5) / n) * 2 * R - R, h = terrain.heightAt(x, z);
        let s = 1; while (s < stops.length - 1 && h > stops[s][0]) s++;
        const a = stops[s - 1], b = stops[s], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
        const light = 1 + clamp((terrain.heightAt(x - 14, z - 14) - h) * -0.012, -0.28, 0.28);
        const line = h < 0 && Math.floor(h / 50) !== Math.floor(terrain.heightAt(x + (2 * R) / n, z) / 50) ? 0.8 : 1;
        for (let k = 0; k < 3; k++) img.data[(j * n + i) * 4 + k] = (a[k + 1] + (b[k + 1] - a[k + 1]) * t) * light * line;
        img.data[(j * n + i) * 4 + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // Weapons that are switched off in this match have no button
  bar(off) {
    this.offs = off; this.deck.clear();
    const none = (...k) => k.every((q) => off.includes(q)), gone = { icbm: none('icbm') || none('surface'), deep: none('icbm') || none('deep'), torpedo: none('torpedo', 'needle', 'tomahawk', 'nuketorp'), buoy: none('plane', 'heli', 'jet'), asroc: none('torpedo'), bait: none('decoy'), rockets: none(...PODS), hawk: none('heli') };
    for (const [id, q] of Object.entries(this.slots)) q.el.hidden = gone[id] ?? off.includes(id);
  }

  setRoster(players, meId, wins, sunk) {
    const card = (p) => `<div data-id="${esc(p.id)}" class="player ${sunk.has(p.id) ? 'sunk' : ''} ${p.online ? '' : 'away'}" style="--c:${p.color}">${icons.sub}<span>${esc(p.name)}${p.id === meId ? ' <small>you</small>' : ''}</span><span class="pips">${Array.from({ length: wins }, (_, i) => `<i class="${i < p.score ? 'on' : ''}"></i>`).join('')}</span></div>`;
    this.r.left.parentElement.classList.toggle('many', players.length > 6);
    const half = Math.ceil(players.length / 2);
    this.r.left.innerHTML = players.slice(0, half).map(card).join('');
    this.r.right.innerHTML = players.slice(half).map(card).join('');
  }

  note(html, box = 'feed', ms = 7000, cls = '') {
    if (this.hush) return; // meant for a captain, not for a spectator
    const e = document.createElement('div');
    e.className = cls; e.innerHTML = html;
    this.r[box].append(e);
    while (this.r[box].children.length > 5) this.r[box].firstChild.remove();
    setTimeout(() => e.remove(), ms);
  }
  alert(key, text, cls = 'warn') { (this.alerts ??= new Map()).set(key, { text, cls, until: performance.now() + 400 }); }
  clearNotes() { for (const k of ['feed', 'ribbons', 'alerts']) this.r[k].innerHTML = ''; this.last = {}; }

  update({ me, air = {}, drone, now, round, practice, custom, limit = ROUND.limit, sweeps = true, ffa, hint, terrain, auto, incoming, watched }) {
    const r = this.r;
    if (watched && practice) limit = Infinity; // it goes on until somebody ends it
    if (this.limit !== limit || this.swept !== sweeps) { this.limit = limit; this.swept = sweeps; this.sweeps = sweeps ? sweepsOf(limit) : []; }
    const left = now < 0 ? Math.ceil(-now) : limit === Infinity ? now : now < this.sweeps[0] ? this.sweeps[0] - now : Math.max(0, limit - now); // without a limit it counts up
    this.set(r.time, 'text', practice && now >= 0 && !watched ? (custom ? 'CUSTOM MATCH' : 'PRACTICE') : now < 0 ? String(left) : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`);
    const next = this.sweeps.find((t) => t > now);
    this.set(r.round, 'text', practice ? (watched ? 'Goes on until you leave' : ffa ? 'Every sub for itself' : 'Weapons refill') : now < 0 ? `Round ${round} starts` : limit === Infinity ? `Round ${round} · no time limit` : !this.sweeps.length ? `Round ${round} · time left` : now < this.sweeps[0] ? `Round ${round} · until sweeps` : `Time left · ${next ? `sweep in ${Math.ceil(next - now)} s` : 'last sweep is over'}`);
    this.set(r.hint, 'text', hint ?? '');
    const t = performance.now();
    let html = '';
    for (const [k, a] of this.alerts ?? []) { if (a.until < t) this.alerts.delete(k); else html += `<div class="${a.cls}">${a.text}</div>`; }
    if (this.last.alertHtml !== html) { this.last.alertHtml = html; r.alerts.innerHTML = html; }
    this.root.classList.toggle('dead', !me?.alive);
    if (!me) return;
    if (me.alive && this.showDeck) this.deck.update(me, this.offs);

    this.set(r.hull, 'width', me.hull + '%');
    this.set(r.hull, 'class', me.hull > 60 ? '' : me.hull > 30 ? 'mid' : 'low');
    this.set(r.hullnum, 'text', `Hull ${me.hull}%`);
    this.set(r.speed, 'text', String(Math.round(me.v / KNOT)));
    this.set(r.depth, 'text', String(Math.round(-me.y)));
    this.set(r.rudder, 'left', 50 + me.rud * 46 + '%');
    this.set(r.noise, 'width', clamp(me.n * 78, 0, 100) + '%');
    this.set(r.noise, 'class', me.n > 0.75 ? 'low' : me.n > 0.4 ? 'mid' : '');
    this.set(r.heard, 'text', `heard to ${km(heardFrom(me.n))}`);
    const most = me.qo ? QUIET.throttle : me.ao || me.ar > 0 ? ARRAY.throttle : 9;
    this.tele.forEach((e, i) => { e.classList.toggle('on', i === Math.min(me.thr, most)); e.classList.toggle('off', i > most); });
    SYSTEMS.forEach((k, i) => { const v = me.sys[i]; this.sys[k].className = v > 0 ? 'bad' : ''; this.sys[k].style.setProperty('--p', v > 0 ? 1 - v / SYSTEM_REPAIR : 1); });
    this.set(r.cover, 'class', me.cv ? (me.cv & 4 ? 'cover on low' : 'cover on') : 'cover'); r.cover.title = me.cv & 4 ? 'Hidden by terrain, and torpedoes will pass you by' : 'Hidden by terrain';
    this.sys.flood.className = me.fl > 0 ? 'bad flash' : '';

    const ready = me.tubes.filter((q) => q === 0).length;
    const dive = -me.y > SUB.missileDepth, { buoy, plane, heli, jet, enemyAir } = air;
    this.slot('jet', '', jet ? 0 : me.jcd / JET.again, jet || (me.jc > 0 && me.lk)); this.slots.jet.el.classList.toggle('out', !!jet); this.tag('jet', jet ? (jet.left > 0 ? clock(jet.left) : 'Leaving') : me.jcd > 0 ? clock(me.jcd) : '');
    const load = LOADS[me.ld] ?? 'torpedo', sub = load === 'tomahawk';
    if (this.last.load !== load) { this.last.load = load; const e = this.slots.torpedo.el; e.querySelector('svg').outerHTML = icons[load]; e.title = { torpedo: 'Torpedo', tomahawk: 'Tomahawk, fired from a torpedo tube', needle: 'Needle: very fast, runs dead straight, no homing', nuketorp: 'Nuclear torpedo: slow, homes a little, goes off near its target' }[load] + '. Tab changes what is loaded'; }
    const stock = me.rk ? me.rk[me.ld] : sub ? me.tk : load === 'nuketorp' ? me.nt : Infinity; this.racks(me);
    this.slot('torpedo', stock, ready ? 0 : 1, ready > 0 && stock > 0 && (!sub || -me.y <= TOMAHAWK.deepest));
    this.tubes.forEach((e, i) => { const q = me.tubes[i]; e.style.setProperty('--p', 1 - q / TORPEDO.reload); e.className = q === 0 ? 'ready' : q < 0 ? 'none' : ''; }); // no mark for a tube there is nothing left for
    this.slot('missile', me.ms, me.mcd / MISSILE.cooldown, me.ms > 0 && me.mcd === 0 && !dive && !(this.lockAt && -this.lockAt.y >= MISSILE.deepest));
    const at = this.lockAt; this.slot('hyper', me.hy, me.mcd / HYPER.cooldown, me.hy > 0 && me.mcd === 0 && !dive && !(at && Math.hypot(at.x - me.x, at.z - me.z) < HYPER.minRange) && !(at && -at.y >= HYPER.deepest));
    this.slot('decoy', me.dn, me.dcd / (me.dq[0] > 0 ? DECOY.gap : DECOY.reload), me.dcd === 0 && me.dn > 0);
    this.pair.forEach((e, i) => { const up = i < Math.min(me.dq[0], me.dn); e.style.setProperty('--p', i < me.dn ? 1 - me.dq[1] / DECOY.reload : 0); e.className = up ? 'ready' : i < me.dn ? '' : 'none'; });
    this.slot('scan', drone ? drone.bat : '', drone ? 1 - drone.bat / SCAN.life : me.xcd / SCAN.reload, !!drone || me.xcd === 0);
    this.slots.scan.el.classList.toggle('out', !!drone); this.slots.scan.el.classList.toggle('auto', !!drone);
    const doing = !drone ? '' : drone.q ? 'Noise' : drone.idle ? 'Watch' : 'Moving'; if (this.last.doing !== doing) { this.last.doing = doing; this.slots.scan.el.querySelector('b').textContent = doing; }
    this.slot('mine', me.mn, me.ncd / MINE.cooldown, me.mn > 0 && me.ncd === 0);
    this.slot('anti', me.an, me.acd / ANTI.cooldown, me.an > 0 && me.acd === 0 && -me.y <= ANTI.depth);
    this.slots.anti.el.classList.toggle('auto', !!auto); this.slots.anti.el.classList.toggle('urge', !!incoming && !auto && me.an > 0 && me.acd === 0 && -me.y <= ANTI.depth && Math.hypot(incoming.x - me.x, incoming.y - me.y, incoming.z - me.z) < ANTI.range);
    for (const [id, n, deep] of [['icbm', me.ib, 0], ['deep', me.ud, 1]]) { const on = [me.ip, ...(me.iq ?? [])].find((q) => q && q[3] === deep); this.slot(id, n, on ? Math.min(1, on[0] / on[6]) : 0, n > 0 && !dive); this.slots[id].el.classList.toggle('urge', !!on); }
    const lo = me.lo ?? 0, held = lo ? me.la[lo] : me.rs, box = this.slots.rockets.el, went = me.pd && this.last.lift > me.pd[1]; this.last.lift = me.pd?.[1] ?? 0;
    if (this.last.pod !== lo) { this.last.pod = lo; box.querySelector('svg').outerHTML = icons[PODS[lo]]; box.title = `${['Canister launcher: twelve explosive canisters', 'Launcher with anti-air missiles: goes up, looks round and fires by itself', 'Launcher with missile defence: goes up, looks round and fires by itself', 'Launcher with a close-in gun: goes up, looks round and fires by itself'][lo]}. Only on the surface`; }
    this.slot('rockets', held, lo ? 0 : me.pdc / ROCKETS.reload, held > 0 && (lo > 0 || me.pdc === 0) && -me.y <= ROCKETS.awash && !this.offs?.includes(PODS[lo])); box.classList.toggle('out', !!me.pd); this.tag('rockets', me.pd && lo ? (went ? 'Folding' : me.pd[1] < 1 ? 'Rising' : me.lt ? 'Firing' : 'Watch') : '');
    this.slot('buoy', me.bn, me.bw ? 0 : me.bcl / BUOY.cooldown, me.bw || (me.bn > 0 && me.bcl === 0 && -me.y <= BUOY.deepest)); this.slots.buoy.el.classList.toggle('out', !!me.bw); this.tag('buoy', me.bw === 2 ? (buoy?.left < 60 ? clock(buoy.left) : buoy?.ta ? 'Dragged' : `${buoy?.cl ?? 0} m`) : me.bw ? 'Rising' : '');
    this.slot('plane', me.aw, 0, plane || (me.aw > 0 && me.lk)); this.slots.plane.el.classList.toggle('out', !!plane); this.tag('plane', plane ? (plane.on ? clock(plane.left) : plane.left > 0 ? 'Coming' : 'Leaving') : '');
    this.slot('heli', '', heli ? 0 : me.hcd / HELI.again, heli || (me.hc > 0 && me.lk)); this.slots.heli.el.classList.toggle('out', !!heli); this.tag('heli', heli ? (heli.left > 0 ? clock(heli.left) : 'Leaving') : me.hcd > 0 ? clock(me.hcd) : '');
    this.slot('sam', me.sm, me.smc / SAM.cooldown, me.sm > 0 && me.smc === 0 && -me.y <= SAM.depth); this.tag('sam', this.autoSam ? 'Auto' : ''); this.slots.sam.el.classList.toggle('urge', !this.autoSam && enemyAir && me.sm > 0 && me.smc === 0 && -me.y <= SAM.depth);
    this.slot('ping', '', me.pcd / PING.cooldown, me.pcd === 0 && me.sys[1] <= 0);
    const hush = me.qo ? (me.qp < 1 ? `${Math.ceil((1 - me.qp) * QUIET.shift)} s` : 'On') : me.qp > 0 ? `${Math.ceil(me.qp * QUIET.shift)} s` : '';
    this.slot('quiet', '', me.qp > 0 && me.qp < 1 ? (me.qo ? 1 - me.qp : me.qp) : 0, true);
    this.slots.quiet.el.classList.toggle('auto', !!hush); if (this.last.hush !== hush) { this.last.hush = hush; this.slots.quiet.el.querySelector('b').textContent = hush; }
    const tow = me.ao ? (me.ar < 1 ? `${Math.ceil((1 - me.ar) * ARRAY.time)} s` : 'Out') : me.ar > 0 ? `${Math.ceil(me.ar * ARRAY.time)} s` : '';
    this.slot('array', '', me.acr > 0 ? me.acr / ARRAY.spare : me.ar > 0 && me.ar < 1 ? (me.ao ? 1 - me.ar : me.ar) : 0, me.acr === 0);
    this.slots.array.el.classList.toggle('auto', !!tow); if (this.last.tow !== tow) { this.last.tow = tow; this.slots.array.el.querySelector('b').textContent = tow; }
    const still = me.qo || me.qp > 0, broken = me.fl > 0 || me.sys.some((q) => q > 0);
    this.slot('repair', me.rt > 0 ? 'working' : '', me.rcd / DAMAGE_CONTROL.cooldown, me.rcd === 0 && broken && !still);
    this.slots.repair.el.classList.toggle('urge', me.rcd === 0 && broken);
    this.slot('blow', '', me.bcd / BLOW.cooldown, me.bcd === 0 && -me.y > 12);
    this.slot('plunge', '', me.dvt ? 0 : me.dvc / PLUNGE.cooldown, me.dvt > 0 || (me.dvc === 0 && -me.y < PLUNGE.depth - PLUNGE.least));
    this.slots.plunge.el.classList.toggle('auto', me.dvt > 0); if (this.last.plunge !== me.dvt) { this.last.plunge = me.dvt; this.slots.plunge.el.querySelector('b').textContent = me.dvt ? `${me.dvt} m` : ''; }
    this.drawGauge(me, terrain);
  }

  // Limited torpedoes: how many of each kind are left, the one in the tubes marked
  racks(me) {
    const key = me.rk ? `${me.ld}:${me.rk}` : ''; if (this.last.racks === key) return; this.last.racks = key;
    this.r.racks.innerHTML = me.rk ? LOADS.map((k, i) => (me.rk[i] || i === me.ld ? `<span class="${i === me.ld ? 'on' : ''}">${icons[k]}<b>${many(me.rk[i])}</b></span>` : '')).join('') : '';
  }

  // The row of a helicopter you fly, or none
  flyer(q, me, gunner) {
    if (this.last.flying !== !!q) this.root.classList.toggle('flying', (this.last.flying = !!q)); if (!q) return; const down = me.fd || q.cb > 0, P = PILOT;
    this.slot('flytorp', q.tl, me.fc / P.drop.every, q.tl > 0 && !me.fc && !down); this.slot('flydart', q.hl, me.dc / HELI.hellfire.every, q.hl > 0 && !me.dc); this.tag('flydart', me.dc && q.hl ? `${me.dc} s` : '');
    const heat = me.gh ?? [0, 0], much = heat.reduce((a, h) => (Math.abs(h) > Math.abs(a) ? h : a), 0); this.slot('flygun', '', Math.abs(much), much >= 0); this.slots.flygun.el.classList.toggle('out', !!gunner); this.tag('flygun', much < 0 ? 'Hot' : gunner ? 'Yours' : 'Auto');
    this.slot('flydip', '', 0, down || Math.abs(q.v) < P.dip.speed); this.slots.flydip.el.classList.toggle('out', !!down); this.tag('flydip', me.fd === 2 ? 'Listening' : me.fd ? 'Lowering' : q.cb > 0 ? 'Raising' : '');
    this.slot('flyflare', q.fl ?? 0, 0, q.fl > 0); this.tag('flyflare', q.fl > 0 ? 'Auto' : ''); this.slot('flyback', '', 0, true); this.tag('flyback', 'Boat');
  }

  // The row of a jet you fly
  jetRow(q, me) {
    if (this.last.jetting !== !!q) { this.last.jetting = !!q; this.root.classList.toggle('jetting', !!q); } if (!q) return; this.root.classList.toggle('flying', (this.last.flying = true));
    const load = KINDS[q.ld ?? 0]; if (this.last.jetload !== load) { this.last.jetload = load; this.slots.jetmain.el.querySelector('svg').outerHTML = icons[{ radar: 'hellfire', ship: 'missile', nuke: 'icbm' }[JET.loads[load][0]] ?? 'bomb']; this.slots.jetmain.el.title = JETLOAD[q.ld ?? 0][2]; }
    this.slot('jetgun', q.rd, 1 - q.rd / JET.gun.rounds, q.rd > 0 && !((q.sy ?? 0) & 1)); this.tag('jetgun', (q.sy ?? 0) & 1 ? 'Out' : ''); this.tag('jetmain', (q.sy ?? 0) & 4 ? 'Out' : ''); this.slot('jetmain', q.mw, 0, q.mw > 0 && !((q.sy ?? 0) & 4)); this.slot('jetheat', q.hm, 0, q.hm > 0); this.slot('jetflare', q.fl, 0, q.fl > 0); this.tag('jetflare', q.fl > 0 ? 'Auto' : '');
    this.slot('jetjam', '', q.jm ? 0 : q.jc / JET.jam.every, (q.jm || !q.jc) && !((q.sy ?? 0) & 2)); this.tag('jetjam', (q.sy ?? 0) & 2 ? 'Out' : q.jm ? 'On' : q.jc ? `${q.jc} s` : 'Auto'); this.slot('jetback', '', 0, true); this.tag('jetback', 'Boat');
  }

  slot(id, n, cool, ok) {
    const s = this.slots[id];
    if (s.v !== n) { s.v = n; s.n.textContent = many(n); }
    s.cool.style.height = clamp(cool, 0, 1) * 100 + '%';
    s.el.classList.toggle('ok', !!ok);
  }

  tag(id, text) { const s = this.slots[id]; if (s.tag === text) return; s.tag = text; s.el.querySelector('.auto').textContent = text; s.el.classList.toggle('auto', !!text); }
  canHover({ x, z }) { return Math.hypot(x, z) <= WORLD.battleRadius && this.terrain.heightAt(x, z) <= -HELI.shallow; }

  drawGauge(me, terrain) {
    const c = this.r.gauge, g = c.getContext('2d'), d = this.dpr;
    if (!c.width) return;
    g.setTransform(d, 0, 0, d, 0, 0);
    const w = c.width / d - TARGET_ROOM, h = c.height / d, top = 14, bot = h - 14, x = w - 34;
    const y = (dep) => top + (clamp(dep, 0, DEPTH_MAX) / DEPTH_MAX) * (bot - top);
    const floor = -terrain.heightAt(me.x, me.z), crush = me.cr ?? SUB.crushDepth, target = `${Math.round(-me.oy)} m`, key = [w, h, d, ...[y(floor), y(crush), y(-me.oy), y(-me.y)].map((q) => Math.round(q * d * 2)), target].join();
    if (this.gaugeKey === key) return; // nothing has moved by half a pixel
    this.gaugeKey = key;
    g.clearRect(0, 0, w + TARGET_ROOM, h);
    g.fillStyle = 'rgba(8,24,33,0.6)'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(4,14,20,0.7)'; g.fillRect(x, top, 22, bot - top);
    g.fillStyle = 'rgba(127,227,196,0.35)'; g.fillRect(x, y(0), 22, y(SUB.missileDepth) - y(0));
    g.fillStyle = 'rgba(159,216,255,0.28)'; g.fillRect(x, y(SUB.missileDepth), 22, y(ANTI.depth) - y(SUB.missileDepth));
    g.fillStyle = 'rgba(233,241,243,0.45)'; g.fillRect(x, y(0), 22, y(SUB.periscopeDepth) - y(0));
    g.fillStyle = 'rgba(255,90,69,0.4)'; g.fillRect(x, y(crush), 22, bot - y(crush));
    g.fillStyle = '#7d705a'; g.fillRect(x, y(floor), 22, bot - y(floor));
    g.font = `500 12px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 3;
    g.fillStyle = 'rgba(233,241,243,0.75)';
    for (let q = 0; q <= 400; q += 100) { g.fillRect(x - 5, y(q) - 0.5, 5, 1); if (q) g.fillText(q, x - 9, y(q)); }
    g.fillStyle = WHITE; g.fillText('Satellite', x - 9, y(0) + 2);
    g.fillStyle = OWN; g.fillText('Missiles', x - 9, y(SUB.missileDepth) - 2);
    g.fillStyle = ICE; g.fillText('Anti-missile', x - 9, y(ANTI.depth) - 1);
    g.fillStyle = '#8fc7dd'; g.fillText('Layer', x - 9, y(WORLD.layerDepth) + 1);
    g.setLineDash([3, 3]); g.strokeStyle = '#8fc7dd'; g.beginPath(); g.moveTo(x - 6, y(WORLD.layerDepth)); g.lineTo(x + 22, y(WORLD.layerDepth)); g.stroke(); g.setLineDash([]);
    g.fillStyle = RED; g.fillRect(x - 5, y(crush) - 1, 27, 2); { const at = crush + 22, near = Math.round(at / 100) * 100; g.fillText(crush < SUB.crushDepth - 4 ? `Crush ${crush}` : 'Crush', x - 9, y(Math.abs(at - near) < 20 ? near + (at < near ? -22 : 22) : at)); }
    g.shadowBlur = 0;
    const oy = y(-me.oy); g.strokeStyle = AMBER; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 3, oy); g.lineTo(w + 5, oy); g.stroke(); g.lineWidth = 1;
    // The depth you are going to, on a tag of its own at the end of the amber line
    g.font = `700 16px ${FONT}`; g.textAlign = 'left'; const tag = g.measureText(target).width + 9, ty = clamp(oy, 10, h - 10);
    g.fillStyle = 'rgba(8,24,33,0.82)'; g.fillRect(w + 4, ty - 10, tag, 20); g.fillStyle = AMBER; g.fillRect(w + 4, ty - 10, 2, 20); g.fillText(target, w + 10, ty + 1);
    const my = y(-me.y); g.fillStyle = WHITE; g.beginPath(); g.moveTo(x + 22, my); g.lineTo(x + 32, my - 6); g.lineTo(x + 32, my + 6); g.fill(); g.fillRect(x, my - 1, 22, 2);
  }

  // ---- chart -------------------------------------------------------------
  // Lines of bearing: where each sound came from, strong or faint, and the ones before it so that you can see them cross
  bearings(g, X, Y, s, lines, names) {
    const long = WORLD.hardRadius * 1.2;
    for (const [k, l] of lines) {
      const all = [...l.old, l.live], tip = (q, b, d) => [X(q.ox + Math.sin(b) * d), Y(q.oz - Math.cos(b) * d)];
      all.forEach((q, i) => {
        const live = i === all.length - 1 && !l.over, age = clamp(1 - (l.live.t - q.t) / 75, 0.15, 1), x = X(q.ox), y = Y(q.oz);
        const fade = (a) => { const f = g.createRadialGradient(x, y, 0, x, y, long * s); f.addColorStop(0, `rgba(255,196,82,${a})`); f.addColorStop(0.6, `rgba(255,196,82,${a * 0.55})`); f.addColorStop(1, 'rgba(255,196,82,0)'); return f; };
        if (live) { g.fillStyle = fade(0.14 + 0.3 * q.n); g.beginPath(); g.moveTo(x, y); g.arc(x, y, long * s, q.b - q.w - Math.PI / 2, q.b + q.w - Math.PI / 2); g.fill(); }
        g.strokeStyle = fade(live ? 0.55 + 0.45 * q.n : 0.4 * age); g.lineWidth = live ? 1 + 1.4 * q.n : 1; g.beginPath(); g.moveTo(x, y); g.lineTo(...tip(q, q.b, long)); g.stroke();
      });
      g.lineWidth = 1; g.fillStyle = g.strokeStyle = AMBER; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${this.bigMap ? 15 : 11}px ${FONT}`;
      if (l.fix && !l.over) { // about here, going by where they cross
        const x = X(l.fix.x), y = Y(l.fix.z); g.setLineDash([3, 3]); g.beginPath(); g.arc(x, y, Math.max(6, l.fix.err * s), 0, 7); g.stroke(); g.setLineDash([]); g.fillText(names.get(k), x, y + 0.5);
      } else g.fillText(names.get(k), ...tip(l.live, l.live.b + (this.bigMap ? 0.05 : 0.09), 900));
    }
  }

  // The listening display: direction from left to right, north in the middle, and time running down
  drawFall({ me, contacts, state, yaw }) {
    const c = this.r.fall; if (!me?.alive) return;
    // Which way you look: moved every frame, while the rest is drawn twice a second
    this.r.look.style.transform = `translateX(${((wrapAngle(yaw) / (Math.PI * 2)) * 100).toFixed(2)}%)`;
    const now = performance.now(), N = 180, ROWS = 80, f = (this.fall ??= Object.assign(document.createElement('canvas'), { width: N, height: ROWS })), q = f.getContext('2d', { willReadFrequently: true });
    if (now - (this.fallAt ?? 0) < 500) return;
    this.fallAt = now;
    if (this.fallFor !== this.last) { this.fallFor = this.last; q.clearRect(0, 0, N, ROWS); } // a new round
    const towed = me.ar > 0.9;
    const ears = clamp(hearingOf(me.v, me.qp ?? 0, me.ar) * (me.sys[1] > 0 && !towed ? 0.45 : 1), 0, 2.2), own = Math.min(1, Math.abs(me.v) / SUB.vmax), row = q.createImageData(N, 1), sound = new Float32Array(N), alarm = new Float32Array(N);
    const put = (to, b, w, n) => { const at = ((b / (Math.PI * 2) + 0.5) * N + N) % N, wide = Math.max(1.1, (w / (Math.PI * 2)) * N * 0.7); for (let k = -8; k <= 8; k++) { const i = (Math.floor(at) + k + N) % N, off = (k - (at % 1) + 0.5) / wide; to[i] = Math.max(to[i], n * Math.exp(-off * off)); } };
    for (const o of contacts) if (!o.lost && !o.mine && !o.sat) { if (o.b !== undefined) put(sound, o.b, o.w, 0.4 + 0.6 * o.n); else if (o.v !== undefined) put(sound, bearingTo(me.x, me.z, o.x, o.z), 0.03, 0.3 + 0.7 * Math.min(1, Math.abs(o.v) / SUB.vmax)); }
    for (const t of state?.tp ?? []) if (!t.o) put(alarm, bearingTo(me.x, me.z, t.x, t.z), 0.03, 1);
    for (let i = 0; i < N; i++) {
      const b = (i / N - 0.5) * Math.PI * 2, deaf = !towed && Math.abs(wrapAngle(b - me.h)) > 2.6 ? 0.45 : 1; // straight astern your own screw drowns it all
      const v = clamp((0.05 + Math.random() * (0.09 + 0.24 * own)) * (0.6 + 0.4 * deaf) + sound[i] * (1 - 0.25 * Math.random()), 0, 1), a = alarm[i];
      row.data.set([20 + 235 * Math.max(a, v ** 2.2 * 0.75), 40 + 205 * v * (1 - a * 0.7), 46 + 150 * v * (1 - a * 0.7), 255], i * 4);
    }
    q.globalCompositeOperation = 'copy'; q.drawImage(f, 0, 1); q.globalCompositeOperation = 'source-over'; q.putImageData(row, 0, 0);
    const d = this.dpr, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#0a1c24'; g.fillRect(0, 0, w, h); g.imageSmoothingEnabled = true; g.drawImage(f, 0, 17, w, h - 32);
    g.font = `600 12px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = 'rgba(233,241,243,0.85)'; g.fillText('Listening', 6, 9);
    g.textAlign = 'right'; g.fillStyle = ears < 0.6 ? AMBER : OWN; g.fillText(`Hearing ${Math.round(ears * 100)}%`, w - 6, 9);
    g.textAlign = 'center'; g.fillStyle = 'rgba(233,241,243,0.7)'; for (const [n, k] of [['S', 0.02], ['W', 0.25], ['N', 0.5], ['E', 0.75], ['S', 0.98]]) g.fillText(n, w * k, h - 7);
  }

  // How many metres so many pixels are on the map as it is zoomed now
  metres(px) { return (px * WORLD.hardRadius * 2) / (this.r.map.width / this.dpr) / this.mapZoom; }
  drawMap({ lock, me, contacts, state, yaw, players, meId, survey, riding, lines, names, eye }) {
    const c = this.r.map, g = c.getContext('2d'), d = this.dpr;
    if (!c.width) return;
    // 25 times a second is plenty for a small chart. The large one has a pointer on it, so it keeps up with the mouse
    const now = performance.now();
    if (!this.bigMap && now - (this.mapDrawn ?? 0) < 38) return;
    this.mapDrawn = now;
    const w = c.width / d, R = WORLD.hardRadius, zoom = this.bigMap ? this.mapZoom : 1, s = (w / (R * 2)) * zoom, mid = this.bigMap ? this.mapMid : { x: 0, z: 0 };
    g.setTransform(d, 0, 0, d, 0, 0);
    const X = (x) => (x - mid.x) * s + w / 2, Y = (z) => (z - mid.z) * s + w / 2, side = R * 2 * s;
    g.clearRect(0, 0, w, w); g.drawImage(this.chart, X(-R), Y(-R), side, side);
    if (survey) g.drawImage(survey, X(-R), Y(-R), side, side); // the floor your SeaScan has charted
    g.strokeStyle = 'rgba(220,238,242,0.13)'; g.lineWidth = 1;
    const cells = 8;
    g.beginPath();
    for (let i = 1; i < cells; i++) { const q = -R + (i * 2 * R) / cells, x = Math.round(X(q)) + 0.5, y = Math.round(Y(q)) + 0.5; g.moveTo(x, 0); g.lineTo(x, w); g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke();
    g.fillStyle = 'rgba(220,238,242,0.55)'; g.font = `500 ${this.bigMap ? 13 : 10}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top';
    for (let i = 0; i < cells; i++) { // a square that is cut off keeps its name at the edge
      const a = -R + (i * 2 * R) / cells, b = a + (2 * R) / cells, x = Math.max(0, X(a)), y = Math.max(0, Y(a)); if (X(b) - x > 12 && x < w) g.fillText(String(i + 1), x + 3, 2); if (Y(b) - y > 30 && y < w && (i || zoom > 1)) g.fillText('ABCDEFGH'[i], 3, y + (y < 14 ? 16 : 2));
    }
    g.strokeStyle = 'rgba(255,90,69,0.55)'; g.beginPath(); g.arc(X(0), Y(0), WORLD.battleRadius * s, 0, 7); g.stroke();

    const color = (id) => players.find((p) => p.id === id)?.color ?? (eye ? NAVY : WHITE), hue = (q, own = OWN) => (eye ? color(q.ow) : q.o ? own : RED); // eye: where a spectator is, who sees whose everything is
    if (eye) this.mapEye(g, X(eye.x), Y(eye.z), yaw, s);
    for (const q of state?.mn ?? []) if (q.o && !eye) { g.strokeStyle = 'rgba(159,216,255,0.4)'; g.fillStyle = 'rgba(159,216,255,0.05)'; g.beginPath(); g.arc(X(q.x), Y(q.z), MINE.far * s, 0, 7); g.fill(); g.stroke(); }
    for (const q of state?.ac ?? []) if (q.o && q.on) { // how far your radar plane sees
      g.strokeStyle = 'rgba(159,216,255,0.75)'; g.fillStyle = 'rgba(159,216,255,0.09)'; g.setLineDash([6, 4]); g.beginPath(); g.arc(X(q.cx), Y(q.cz), AWACS.sees * s, 0, 7); g.fill(); g.stroke(); g.setLineDash([]);
    }
    for (const q of state?.ac ?? []) if (q.o && q.sp && q.left > 0 && q.i !== me?.fy) { // the spot your helicopter hunts around
      g.strokeStyle = 'rgba(159,216,255,0.6)'; g.setLineDash([3, 4]); g.beginPath(); g.arc(X(q.cx), Y(q.cz), (q.ak === 2 ? JET.patrol : 340) * s, 0, 7); g.stroke(); g.setLineDash([]);
    }
    if (me?.alive) {
      const from = riding ?? me, x = X(from.x), y = Y(from.z);
      const cone = g.createRadialGradient(x, y, 0, x, y, 900 * s); cone.addColorStop(0, 'rgba(255,255,255,0.3)'); cone.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cone; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 900 * s, yaw - Math.PI / 2 - 0.45, yaw - Math.PI / 2 + 0.45); g.fill();
      g.strokeStyle = 'rgba(127,227,196,0.55)'; g.setLineDash([4, 4]); g.beginPath(); g.arc(X(me.x), Y(me.z), (350 + 2400 * me.n) * s, 0, 7); g.stroke(); g.setLineDash([]);
    }
    if (me?.alive && lines) this.bearings(g, X, Y, s, lines, names);
    for (const q of contacts) {
      if (q.mine || q.ship || (q.calm && !q.friend) || q.b !== undefined) continue;
      const x = X(q.x), y = Y(q.z);
      g.globalAlpha = q.lost ? 0.45 : 1;
      if (q.l === 1) { g.strokeStyle = AMBER; g.fillStyle = 'rgba(255,196,82,0.14)'; g.beginPath(); g.arc(x, y, Math.max(5, q.err * s), 0, 7); g.fill(); g.stroke(); g.fillStyle = AMBER; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y + 0.5); } else this.mapSub(g, x, y, q.h, color(q.k));
      g.globalAlpha = 1;
    }
    for (const q of state?.mn ?? []) {
      if (!q.l && !eye) continue;
      if (q.l === 1) { g.strokeStyle = RED; g.fillStyle = 'rgba(255,90,69,0.14)'; g.setLineDash([3, 3]); g.beginPath(); g.arc(X(q.x), Y(q.z), Math.max(5, q.err * s), 0, 7); g.fill(); g.stroke(); g.setLineDash([]); }
      this.mineMark(g, X(q.x), Y(q.z), this.bigMap ? 6 : 4, hue(q, ICE));
    }
    for (const q of state?.tr ?? []) if (q.n || eye) { g.fillStyle = q.w ? (eye ? NAVY : RED) : CALM; g.save(); g.translate(X(q.x), Y(q.z)); g.rotate(q.h); g.beginPath(); if (q.cl) { g.moveTo(-1.5, -15); g.lineTo(1.5, -15); g.lineTo(2, -8); g.lineTo(3.6, -6); g.lineTo(3.6, 14); g.lineTo(-1.8, 15); g.lineTo(-3.8, 12); g.lineTo(-3.8, -5); g.lineTo(-1.8, -8); } else if (q.w) { g.moveTo(0, -9); g.lineTo(2.4, -3); g.lineTo(2.4, 5); g.lineTo(1.5, 7); g.lineTo(-1.5, 7); g.lineTo(-2.4, 5); g.lineTo(-2.4, -3); } else if (q.k) { g.moveTo(0, -7); g.lineTo(2.6, -3); g.lineTo(2.6, 6); g.lineTo(-2.6, 6); g.lineTo(-2.6, -3); } else g.ellipse(0, 0, 1.8, 4, 0, 0, 7); g.fill(); g.restore(); }
    for (const t of state?.tp ?? []) { if (t.nk) { g.strokeStyle = hue(t); g.globalAlpha = t.nk === 2 ? 0.8 : 0.4; g.setLineDash([4, 4]); g.beginPath(); g.arc(X(t.x), Y(t.z), NUKETORP.radius * s, 0, 7); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; } g.fillStyle = hue(t); g.save(); g.translate(X(t.x), Y(t.z)); g.rotate(t.h); g.fillRect(-1, -4, 2, 8); if (t.wr && this.bigMap) { g.strokeStyle = OWN; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.stroke(); } g.restore(); }
    for (const m of state?.ml ?? []) { g.strokeStyle = hue(m); g.lineWidth = 2; g.beginPath(); g.arc(X(m.x), Y(m.z), 3.5, 0, 7); g.stroke(); g.lineWidth = 1; }
    for (const m of state?.an ?? []) { g.fillStyle = hue(m); g.beginPath(); g.arc(X(m.x), Y(m.z), 1.8, 0, 7); g.fill(); }
    for (const q of state?.sd ?? []) { 
      if (q.o && q.f >= 1) { // how far it sees, and where it was sent
        g.strokeStyle = 'rgba(255,224,138,0.5)'; g.fillStyle = 'rgba(255,224,138,0.07)'; g.beginPath(); g.arc(X(q.x), Y(q.z), SCAN.sight * s, 0, 7); if (!q.q) { g.fill(); g.stroke(); }
        if (q.to) this.route(g, X, Y, q);
      }
      g.fillStyle = hue(q, '#ffe08a'); g.save(); g.translate(X(q.x), Y(q.z)); g.rotate(q.h); g.beginPath(); g.moveTo(0, -5); g.lineTo(3, 4); g.lineTo(-3, 4); g.fill(); g.restore(); }
    for (const m of state?.jm ?? []) { g.fillStyle = hue(m); g.beginPath(); g.arc(X(m.x), Y(m.z), 1.8, 0, 7); g.fill(); }
    this.shipAt = null; if (state?.ob) this.orbit(g, X, Y, s, state);
    for (const q of state?.dc ?? []) { g.fillStyle = hue(q); g.fillRect(X(q.x) - 1.5, Y(q.z) - 1.5, 3, 3); }
    for (const q of state?.by ?? []) this.buoyMark(g, X(q.x), Y(q.z), this.bigMap ? 7 : 5, hue(q, ICE));
    for (const q of state?.ac ?? []) if (q.dk === undefined) this.airMark(g, X(q.x), Y(q.z), this.bigMap ? 1.5 : 1, hue(q, ICE), q);
    for (const m of state?.sa ?? []) { g.fillStyle = hue(m); g.beginPath(); g.arc(X(m.x), Y(m.z), 1.8, 0, 7); g.fill(); }
    const held = lock && contacts.find((c) => c.k === lock && (c.b === undefined || c.fix)); // four corners round the locked target
    if (held && me?.alive) { const { x, z } = held.fix ?? held, b = this.bigMap ? 15 : 10, l = b * 0.45; for (const [w, col] of [[3.6, 'rgba(4,14,20,0.7)'], [1.7, OWN]]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (const i of [-1, 1]) for (const j of [-1, 1]) { g.moveTo(X(x) + i * (b - l), Y(z) + j * b); g.lineTo(X(x) + i * b, Y(z) + j * b); g.lineTo(X(x) + i * b, Y(z) + j * (b - l)); } g.stroke(); } g.lineWidth = 1; }
    if (me) this.mapSub(g, X(me.x), Y(me.z), me.h, color(meId), true);
    // Where your own SLBM will come down, and how far the blast reaches
    const plan = this.plan, planning = this.bigMap && this.strike === 'plan';
    const blast = (x, z, live, deep) => { g.strokeStyle = deep ? '#7fc8ff' : '#ff8a3c'; g.fillStyle = `rgba(${deep ? '90,180,255' : '255,110,40'},${live ? 0.24 : 0.13})`; g.lineWidth = 1.6; g.beginPath(); g.arc(X(x), Y(z), (deep ? DEEPNUKE.radius : ICBM.radius) * s, 0, 7); g.fill(); g.stroke(); if (!deep && this.bigMap) { g.save(); g.globalAlpha *= 0.55; g.lineWidth = 1; g.setLineDash([3, 6]); g.beginPath(); g.arc(X(x), Y(z), ICBM.shock.reach * s, 0, 7); g.stroke(); g.restore(); } g.beginPath(); g.moveTo(X(x) - 5, Y(z)); g.lineTo(X(x) + 5, Y(z)); g.moveTo(X(x), Y(z) - 5); g.lineTo(X(x), Y(z) + 5); g.stroke(); g.lineWidth = 1; };
    for (const q of [me?.ip, ...(me?.iq ?? [])]) if (q && !q[4]) { blast(q[1], q[2], true, q[3]); if (this.bigMap && q[7]) tagDepth(g, X(q[1]), Y(q[2]), FONT, q[7]); }
    if (this.bigMap && me?.alive && plan?.shots.length) this.planMarks(g, X, Y, me, blast, planning);
    for (const m of state?.ml ?? []) if (m.to) { blast(m.to[0], m.to[1], true, m.dp); if (this.bigMap && m.to[2]) tagDepth(g, X(m.to[0]), Y(m.to[1]), FONT, m.to[2]); }
    for (const b of state?.jb ?? []) if (b.w === 2 && b.tx !== undefined) blast(b.tx, b.tz, true); else { g.strokeStyle = hue(b); g.lineWidth = 1.4; g.beginPath(); g.arc(X(b.x), Y(b.z), 2.6, 0, 7); g.stroke(); g.lineWidth = 1; }
    if (this.bigMap && !planning && this.strike !== 'jet') { const by = this.strike === 'deep' ? 'Shift and scroll to zoom' : 'Scroll to zoom', tag = zoom > 1 ? `${zoom.toFixed(1)}×${this.strike === 'deep' ? ` · ${by}` : ''}` : by; g.font = `500 14px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'top'; const long = g.measureText(tag).width; g.fillStyle = 'rgba(4,14,20,0.6)'; g.fillRect(w - long - 14, 18, long + 14, 22); g.fillStyle = 'rgba(233,241,243,0.85)'; g.fillText(tag, w - 7, 22); }
    if (eye && this.bigMap) this.watchMap(g, X, Y, w, contacts, color, players);
    if (planning && me?.alive) this.planMode(g, X, Y, w, me, blast, contacts); else if (this.bigMap && this.strike === 'jet' && me?.alive) this.jetMode(g, X, Y, w, s, state); else
    if (this.bigMap && this.strike === 'heli' && me?.alive) {
      const { x, z } = this.mapAt, ok = this.canHover(this.mapAt); g.strokeStyle = ok ? ICE : RED; g.fillStyle = ok ? 'rgba(159,216,255,0.16)' : 'rgba(255,90,69,0.12)'; g.lineWidth = 1.6; g.beginPath(); g.arc(X(x), Y(z), HELI.reach * s, 0, 7); g.fill(); g.stroke(); this.airMark(g, X(x), Y(z), 1.6, ok ? ICE : RED, { ak: 1, h: 0 });
      g.fillStyle = 'rgba(4,14,20,0.78)'; g.fillRect(0, w - 30, w, 30); g.font = `600 17px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ok ? ICE : RED; g.fillText(ok ? `Click to ${state.ac.some((q) => q.o && q.sp && q.ak === 1) ? 'move' : 'send'} the helicopter here · J to cancel` : 'The helicopter needs open water inside the battle area', w / 2, w - 14);
    } else if (this.bigMap && this.strike && me?.alive) {
      const { x, z } = this.mapAt, d = Math.hypot(x - me.x, z - me.z), tom = this.strike === 'tomahawk', fast = this.strike === 'hyper', cruise = this.strike === 'cruise', pod = this.strike === 'rockets', deep = this.strike === 'deep', floor = deep ? -this.terrain.heightAt(x, z) : 999, shoal = floor < DEEPNUKE.shallowest, least = fast ? HYPER.minRange : tom ? TOMAHAWK.minRange : cruise ? MISSILE.minRange : pod ? ROCKETS.minRange : deep ? DEEPNUKE.minRange : ICBM.minRange, far = d > (pod ? ROCKETS.maxRange : cruise ? MISSILE.maxRange : Infinity), up = (this.strike === 'icbm' || fast) && this.overShip(), near = !up && (d < least || far || shoal);
      if (!up) if (pod) { g.strokeStyle = 'rgba(255,178,122,0.6)'; g.setLineDash([6, 6]); for (const r of [ROCKETS.minRange, ROCKETS.maxRange]) { g.beginPath(); g.arc(X(me.x), Y(me.z), r * s, 0, 7); g.stroke(); } g.setLineDash([]); g.strokeStyle = '#ffb27a'; g.fillStyle = 'rgba(255,178,122,0.18)'; g.lineWidth = 1.6; g.beginPath(); g.arc(X(x), Y(z), Math.max(7, (ROCKETS.spread + 14) * s), 0, 7); g.fill(); g.stroke(); g.lineWidth = 1; } else
      if (tom || cruise || fast) { if (fast) this.tooClose(g, X(me.x), Y(me.z), s); g.strokeStyle = fast ? (near ? RED : FAST) : '#ffb27a'; g.lineWidth = 1.6; g.beginPath(); g.arc(X(x), Y(z), 9, 0, 7); g.moveTo(X(x) - 14, Y(z)); g.lineTo(X(x) + 14, Y(z)); g.moveTo(X(x), Y(z) - 14); g.lineTo(X(x), Y(z) + 14); g.stroke(); g.lineWidth = 1; } else blast(x, z, false, deep);
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(X(me.x), Y(me.z)); g.lineTo(X(x), Y(z)); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(4,14,20,0.78)'; g.fillRect(0, w - 30, w, 30); g.font = `600 17px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = near ? RED : deep ? '#9fd8ff' : '#ffb27a'; g.fillText(up ? (fast ? 'Click to fire a hypersonic at the orbital ship · ⇧2 to cancel' : 'Click to launch the SLBM at the orbital ship · 8 to cancel') : shoal ? 'The sea is too shallow there for the deep missile' : far ? (cruise ? `Too far. Cruise missiles reach ${km(MISSILE.maxRange)}` : `Too far. The canisters reach ${km(ROCKETS.maxRange)}`) : near ? (fast ? `Too close, ${km(d)} away. A hypersonic missile needs ${HYPER.minRange / 1000} km` : `Too close to you. Pick a spot at least ${least} m away`) : fast ? `Click to fire a hypersonic, ${km(d)}, there in ${Math.round(hyperTime(d))} s${this.shipAt ? ', or on the orbital ship' : ''} · ⇧2 to cancel` : tom ? `Click to send a Tomahawk here, ${km(d)} away · M to cancel` : cruise ? `Click to send a cruise missile here, ${km(d)} away · 2 to cancel` : pod ? `Click to launch canisters here, ${km(d)} away · 7 to cancel` : deep ? `Click to launch the deep missile here, ${km(d)} away. The wheel sets its depth · 9 to cancel` : `Click to launch the SLBM here, ${km(d)} away${this.shipAt ? ', or on the orbital ship' : ''} · 8 to cancel`, w / 2, w - 15, w - 16);
      if (deep && !near) drawDepth(g, X(x), Y(z), w, FONT, this.burst, floor, this.boatNear(contacts, x, z));
    } else if (this.bigMap && this.looksOn) { // the map of somebody else
      g.fillStyle = 'rgba(4,14,20,0.72)'; g.fillRect(0, w - 30, w, 30); g.font = `600 17px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e9f1f3'; g.fillText('Hold the mouse wheel to move the map · M to close', w / 2, w - 14);
    } else if (this.bigMap && me?.alive) { // the pointer. With the SeaScan switched on, a click sends it there
      const on = this.scanOn, x = X(this.mapAt.x), y = Y(this.mapAt.z), draw = (width, col) => { g.lineWidth = width; g.strokeStyle = col; g.beginPath(); if (on) g.arc(x, y, 7, 0, 7); for (const [i, j] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(x + i * 4, y + j * 4); g.lineTo(x + i * 12, y + j * 12); } g.stroke(); };
      draw(3.4, 'rgba(4,14,20,0.7)'); draw(1.5, on ? '#ffe08a' : '#e9f1f3'); g.lineWidth = 1;
      const over = this.overScan();
      g.font = `600 16px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [B, lit, hot, col, text] of [[PLAN_BUTTON, false, this.overScan(PLAN_BUTTON), '#ffb27a', 'I · Strike plan'], [SCAN_BUTTON, on, over, '#ffe08a', `4 · SeaScan ${on ? 'on' : 'off'}`]]) {
        g.fillStyle = lit ? col : 'rgba(4,14,20,0.8)'; g.fillRect(B.x, B.y, B.w, B.h); g.strokeStyle = lit || hot ? col : 'rgba(233,241,243,0.5)'; g.lineWidth = hot ? 2 : 1; g.strokeRect(B.x, B.y, B.w, B.h);
        g.fillStyle = lit ? '#08141a' : '#e9f1f3'; g.fillText(text, B.x + B.w / 2, B.y + B.h / 2 + 1);
      }
      draw(1.5, on ? '#ffe08a' : '#e9f1f3'); g.lineWidth = 1;
      g.fillStyle = 'rgba(4,14,20,0.72)'; g.fillRect(0, w - 30, w, 30); g.font = `600 17px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const wired = state?.tp?.some((t) => t.wr); g.fillStyle = on ? '#ffe08a' : '#e9f1f3';
      g.fillText(this.overScan(PLAN_BUTTON) ? 'Click to plan a strike with cruise missiles and SLBMs' : over ? `Click to switch SeaScan clicks ${on ? 'off' : 'on'}` : on ? (this.adding ? 'Click to add a stop to the SeaScan route' : 'Click to send your SeaScan there · hold Shift for a route · 4 to stop') : wired ? 'Right-click to send your torpedo there · M to close' : 'Click a target to lock it · hold the mouse wheel to move the map · M to close', w / 2, w - 14);
    }
  }
  // How deep the nearest boat you know of within reach of a blast there is, if you know that too
  boatNear(contacts, x, z) { let best = DEEPNUKE.radius, y; for (const c of contacts) { const at = c.b === undefined ? c : c.fix; if (!at || c.ship || c.mine || !Number.isFinite(c.y)) continue; const d = Math.hypot(at.x - x, at.z - z); if (d < best) { best = d; y = -c.y; } } return y; }
  // What the wheel sets the depth of now: a deep SLBM on the plan under the pointer, or else the next one to be placed. Nothing: the wheel zooms
  depthOf() {
    if (!this.bigMap || (this.strike !== 'deep' && this.strike !== 'plan')) return null; if (this.strike === 'deep') return { set: this, ...this.mapAt };
    const near = this.metres(18), on = this.plan.shots.find((q) => q.k === 'd' && Math.hypot(q.x - this.mapAt.x, q.z - this.mapAt.z) < near); if (on) return { set: on, x: on.x, z: on.z, placed: true };
    if (this.plan.kind !== 'd') return null; const c = this.planOn?.(), at = c ? c.fix ?? c : this.mapAt; return { set: this, x: at.x, z: at.z };
  }
  // The ring a hypersonic missile can't come down in
  tooClose(g, x, y, s) { g.save(); g.fillStyle = 'rgba(255,90,69,0.10)'; g.strokeStyle = 'rgba(255,132,112,0.85)'; g.lineWidth = 1.4; g.setLineDash([6, 6]); g.beginPath(); g.arc(x, y, HYPER.minRange * s, 0, 7); g.fill(); g.stroke(); g.restore(); }
  // The way the SeaScan will go: a cross where it ends, and numbered dots on the way
  // The orbital ship itself and its light on the sea, where its missile comes down, and where it falls once it has been hit
  overShip() { const q = this.shipAt; return !!q && Math.hypot(this.mapAt.x - q.x, this.mapAt.z - q.z) * q.s < 26; }
  orbit(g, X, Y, s, state) {
    const { pass: p, m, w, bl, nx, x: ox, z: oz, h = 0 } = state.ob, off = bl ? clamp((bl.to - state.now) / ORBITAL.blind, 0, 1) : 0; this.shipAt = w ? null : { x: ox, z: oz, s }; g.save(); g.lineCap = 'round';
    if (!w) {
      if (this.bigMap) { g.strokeStyle = 'rgba(159,212,255,0.35)'; g.lineWidth = 1.2; g.setLineDash([3, 6]); g.beginPath(); g.arc(X(ox), Y(oz), lightRange() * s, 0, 7); g.stroke(); g.setLineDash([]); } // how far its light reaches
      const aim = this.bigMap && (this.strike === 'icbm' || this.strike === 'hyper'), over = aim && this.overShip(), sent = !!state.me?.ip?.[4], k = this.bigMap ? 1.5 : 1, col = over || sent ? '#ff8a3c' : aim ? '#ffd08a' : off ? '#8b99a3' : '#9fd4ff';
      g.save(); g.translate(X(ox), Y(oz)); g.rotate(h); g.scale(k, k); for (const [q, c] of [[4.4, 'rgba(4,14,20,0.75)'], [1.8, col]]) { g.lineWidth = q; g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 3.4, 0, 7); g.moveTo(-3.4, 0); g.lineTo(-12, 3); g.moveTo(3.4, 0); g.lineTo(12, 3); g.stroke(); }
      g.restore(); if (off) this.passLabel(g, X(ox), Y(oz) + 20 * k, `${this.bigMap ? 'Scan off · ' : ''}${Math.ceil(off * ORBITAL.blind)} s`, '#c3ced6');
      if (aim || sent) { g.strokeStyle = col; g.lineWidth = 1.6; g.setLineDash(over || sent ? [] : [4, 4]); g.beginPath(); g.arc(X(ox), Y(oz), 26, 0, 7); g.stroke(); g.setLineDash([]); }
    } else if (state.now < w.at + ORBITAL.down) {
      const left = (w.at + ORBITAL.down - state.now) / ORBITAL.down, r = ORBITAL.core * ORBITAL.crash * s; g.lineWidth = 1.8; g.strokeStyle = '#ff7a2c'; g.fillStyle = 'rgba(255,110,40,0.2)'; g.beginPath(); g.arc(X(w.tx), Y(w.tz), r, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(X(w.tx), Y(w.tz), Math.max(3, r * left), 0, 7); g.stroke();
    }
    if (nx && !w) this.nextPass(g, X, Y, s, nx, state.now);
    for (const [w, c] of [[6, 'rgba(60,140,255,0.28)'], [2, '#9fd4ff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); for (const [a, b, d, e] of sheetsAt(p, state.now)) { g.moveTo(X(a), Y(b)); g.lineTo(X(d), Y(e)); } g.stroke(); }
    if (m) {
      const x = X(m.x), y = Y(m.z), left = clamp((lands(m) - state.now) / (ORBITAL.lock + ORBITAL.fall), 0, 1); g.lineWidth = 1.8; g.strokeStyle = '#ff7a2c'; g.fillStyle = 'rgba(255,110,40,0.2)';
      g.beginPath(); g.arc(x, y, ORBITAL.core * s, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(x, y, Math.max(3, ORBITAL.core * s * left), 0, 7); g.stroke();
    }
    g.restore();
  }
  passLabel(g, x, y, text, col) { g.font = `600 ${this.bigMap ? 15 : 13}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(4,14,20,0.85)'; g.strokeText(text, x, y); g.fillStyle = col; g.fillText(text, x, y); }
  // Where it will search next, as your radar plane tells you: all the sea its sheets will pass over, where they begin and which way they go. The time is missing while it is still on its way to an open missile door
  nextPass(g, X, Y, s, nx, now) {
    if (this.nextSeen?.n !== nx.n || this.nextSeen.x !== nx.x || this.nextSeen.z !== nx.z) { const T = passTime(nx.k), at = { ...nx, at: 0 }, all = []; for (let i = 0; i <= 40; i++) all.push(sheetsAt(at, (T * i) / 40)); this.nextSeen = { n: nx.n, x: nx.x, z: nx.z, all }; }
    const { all } = this.nextSeen, line = (list) => { g.beginPath(); for (const [a, b, c, d] of list) { g.moveTo(X(a), Y(b)); g.lineTo(X(c), Y(d)); } g.stroke(); };
    g.save(); g.lineCap = 'butt'; g.lineWidth = Math.max(2, 2 * ORBITAL.width * s); g.strokeStyle = 'rgba(255,208,138,0.17)'; line(all.flat()); // one path, so that it is the same shade all over
    g.lineCap = 'round'; const k = Math.floor((performance.now() / 1000 / 2.6 % 1) * 40); g.lineWidth = 1.2; g.strokeStyle = `rgba(255,208,138,${0.55 * (1 - k / 40)})`; line(all[k]); // and a faint copy that runs ahead
    g.setLineDash([5, 4]); for (const [w, c] of [[3.8, 'rgba(4,14,20,0.6)'], [1.8, '#ffd08a']]) { g.lineWidth = w; g.strokeStyle = c; line(all[0]); } g.setLineDash([]);
    this.passLabel(g, X(nx.x), Y(nx.z), nx.at ? `${this.bigMap ? 'Next scan · ' : ''}${Math.max(0, Math.ceil(nx.at - now))} s` : this.bigMap ? 'On its way to a missile door' : 'Next', '#ffd08a'); g.restore();
  }
  route(g, X, Y, q) {
    const stops = [q.to, ...(q.way ?? [])].map(([x, z]) => [X(x), Y(z)]), last = stops.length - 1, next = this.bigMap && this.scanOn && this.adding && last < SCAN.stops - 1;
    g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(q.x), Y(q.z)); for (const [x, y] of stops) g.lineTo(x, y); g.stroke();
    if (next) { g.globalAlpha = 0.6; g.beginPath(); g.moveTo(...stops[last]); g.lineTo(X(this.mapAt.x), Y(this.mapAt.z)); g.stroke(); g.globalAlpha = 1; } // where another click would take it
    g.setLineDash([]); g.strokeStyle = g.fillStyle = '#ffe08a'; g.lineWidth = 1.5; g.font = `600 14px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    stops.forEach(([x, y], i) => {
      g.beginPath();
      if (i === last) { g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke(); } else { g.arc(x, y, 2.6, 0, 7); g.fill(); }
      if (last && this.bigMap) g.fillText(i + 1, x + 8, y - 7);
    });
    g.lineWidth = 1;
  }
  // A spectator on the map: where they are and which way they look
  mapEye(g, x, y, yaw, s) {
    const far = 700 * s, cone = g.createRadialGradient(x, y, 0, x, y, far); cone.addColorStop(0, 'rgba(255,255,255,0.42)'); cone.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cone; g.beginPath(); g.moveTo(x, y); g.arc(x, y, far, yaw - Math.PI / 2 - 0.5, yaw - Math.PI / 2 + 0.5); g.fill(); g.fillStyle = 'rgba(4,14,20,0.7)'; g.beginPath(); g.arc(x, y, 4.4, 0, 7); g.fill(); g.fillStyle = WHITE; g.beginPath(); g.arc(x, y, 2.8, 0, 7); g.fill();
  }
  // Their large map: names, a pointer, and what a click does
  watchMap(g, X, Y, w, contacts, color, players) {
    g.font = `600 15px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3;
    for (const q of contacts) { const name = players.find((p) => p.id === q.k)?.name, x = X(q.x), y = Y(q.z) + 21; if (!name || x < 0 || x > w || y > w - 34) continue; g.strokeStyle = 'rgba(4,14,20,0.75)'; g.strokeText(name, x, y); g.fillStyle = color(q.k); g.fillText(name, x, y); }
    const x = X(this.mapAt.x), y = Y(this.mapAt.z); for (const [k, col] of [[3.4, 'rgba(4,14,20,0.7)'], [1.5, WHITE]]) { g.lineWidth = k; g.strokeStyle = col; g.beginPath(); for (const [i, j] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(x + i * 4, y + j * 4); g.lineTo(x + i * 12, y + j * 12); } g.stroke(); } g.lineWidth = 1;
    g.fillStyle = 'rgba(4,14,20,0.72)'; g.fillRect(0, w - 30, w, 30); g.font = `600 17px ${FONT}`; g.fillStyle = WHITE; g.fillText('Click on something to follow it, or anywhere to go there · M to close', w / 2, w - 14, w - 24);
  }
  mapSub(g, x, y, h, col, own) {
    const k = this.bigMap ? 1.5 : 1;
    g.save(); g.translate(x, y); g.rotate(h); g.scale(k, k);
    g.beginPath(); g.moveTo(0, -8); g.lineTo(4.5, 6); g.lineTo(0, 3.5); g.lineTo(-4.5, 6); g.closePath();
    g.lineWidth = own ? 2.5 : 1.5; g.strokeStyle = own ? '#fff' : 'rgba(0,0,0,0.85)'; g.stroke(); g.fillStyle = col; g.fill(); g.restore();
  }
  // A sonar mine: a small dot under an umbrella of three strokes
  mineMark(g, x, y, r, col) {
    const draw = () => { g.beginPath(); for (const a of [-1, 0, 1]) { g.moveTo(x + a * r * 0.45, y - r * 0.5); g.lineTo(x + a * r * 1.15, y - r * (1.35 - 0.45 * Math.abs(a))); } g.moveTo(x + r * 0.5, y + r * 0.2); g.arc(x, y + r * 0.2, r * 0.5, 0, 7); g.stroke(); };
    g.lineWidth = 3.4; g.strokeStyle = 'rgba(4,14,20,0.6)'; draw(); g.lineWidth = 1.5; g.strokeStyle = col; draw(); g.fillStyle = col; g.fill(); g.lineWidth = 1;
  }
  // A radio buoy: a float with an aerial and two waves
  buoyMark(g, x, y, r, col) {
    const draw = () => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - r * 1.2); for (const e of [0.65, 1.2]) for (const k of [0, Math.PI]) { g.moveTo(x + Math.cos(k - 0.7) * r * e, y - r * 1.2 + Math.sin(k - 0.7) * r * e); g.arc(x, y - r * 1.2, r * e, k - 0.7, k + 0.7); } g.stroke(); g.beginPath(); g.arc(x, y, r * 0.42, 0, 7); g.stroke(); };
    g.lineWidth = 3.4; g.strokeStyle = 'rgba(4,14,20,0.6)'; draw(); g.lineWidth = 1.4; g.strokeStyle = col; draw(); g.fillStyle = col; g.fill(); g.lineWidth = 1;
  }
  // An aircraft from above, nose towards its heading: a swept wing, or a rotor and a tail
  airMark(g, x, y, k, col, q) {
    g.save(); g.translate(x, y); g.rotate(q.h ?? 0); g.scale(k, k); g.lineCap = 'round';
    const draw = () => { g.beginPath(); if (q.ak === 2) { g.moveTo(0, -8); g.lineTo(1.6, -2); g.lineTo(7, 3.4); g.lineTo(1.6, 3.6); g.lineTo(3.6, 7.4); g.lineTo(0, 6.2); g.lineTo(-3.6, 7.4); g.lineTo(-1.6, 3.6); g.lineTo(-7, 3.4); g.lineTo(-1.6, -2); g.closePath(); } else if (q.ak) { g.moveTo(0, -3.5); g.lineTo(0, 7); g.moveTo(-2, 7); g.lineTo(2, 7); g.moveTo(-5, -5); g.lineTo(5, 5); g.moveTo(5, -5); g.lineTo(-5, 5); } else { g.moveTo(0, -7); g.lineTo(0, 7); g.moveTo(-7, 2); g.lineTo(0, -2.5); g.lineTo(7, 2); g.moveTo(-3, 7.5); g.lineTo(0, 5.5); g.lineTo(3, 7.5); } g.stroke(); };
    g.lineWidth = 3.6; g.strokeStyle = 'rgba(4,14,20,0.7)'; draw(); g.lineWidth = 1.7; g.strokeStyle = col; draw(); g.restore();
  }
  // ---- sending the jet: `this.jetLoad` is what it will carry
  jetButtons() {
    const all = this.r.map.width / this.dpr, w = Math.min(122, (all - 20) / 5 - 5), left = (all - 5 * (w + 5) + 5) / 2;
    return KINDS.map((id, i) => ({ id, a: `${i + 1} · ${JETLOAD[i][0]}`, b: JETLOAD[i][1], no: id === 'nuke' && this.offs?.includes('jetnuke'), x: left + i * (w + 5), y: 22, w, h: 42 }));
  }
  overLoad() { return this.jetButtons().find((b) => this.overScan(b)) ?? null; }
  canFly({ x, z }) { return Math.hypot(x, z) <= WORLD.battleRadius; }
  jetMode(g, X, Y, w, s, state) {
    const at = this.mapAt, out = state.ac.some((q) => q.o && q.ak === 2 && !q.fa), over = out ? null : this.overLoad(), ok = this.canFly(at), col = ok ? ICE : RED, i = Math.max(0, KINDS.indexOf(this.jetLoad));
    if (!over) { g.strokeStyle = col; g.fillStyle = ok ? 'rgba(159,216,255,0.14)' : 'rgba(255,90,69,0.1)'; g.lineWidth = 1.6; g.beginPath(); g.arc(X(at.x), Y(at.z), JET.patrol * s, 0, 7); g.fill(); g.stroke(); this.airMark(g, X(at.x), Y(at.z), 1.7, col, { ak: 2, h: 0 }); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 1;
    if (!out) for (const b of this.jetButtons()) {
      const lit = b.id === this.jetLoad && !b.no, hot = over?.id === b.id, tint = b.id === 'nuke' ? '#ffb27a' : ICE; g.globalAlpha = b.no ? 0.45 : 1; g.fillStyle = lit ? tint : 'rgba(4,14,20,0.86)'; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = lit || hot ? tint : 'rgba(233,241,243,0.5)'; g.lineWidth = hot ? 2.4 : 1; g.strokeRect(b.x, b.y, b.w, b.h);
      g.fillStyle = lit ? '#08141a' : '#e9f1f3'; g.font = `600 14px ${FONT}`; g.fillText(b.a, b.x + b.w / 2, b.y + 14, b.w - 6); g.font = `500 14px ${FONT}`; g.fillText(b.no ? 'switched off' : b.b, b.x + b.w / 2, b.y + 30, b.w - 6); g.globalAlpha = 1;
    }
    if (over) { const px = X(at.x), py = Y(at.z); g.strokeStyle = '#e9f1f3'; g.lineWidth = 1.6; g.beginPath(); for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(px + a * 4, py + b * 4); g.lineTo(px + a * 12, py + b * 12); } g.stroke(); g.lineWidth = 1; }
    g.fillStyle = 'rgba(4,14,20,0.78)'; g.fillRect(0, w - 30, w, 30); g.font = `600 17px ${FONT}`; g.fillStyle = over ? '#e9f1f3' : col;
    g.fillText(over ? (over.no ? 'Nuclear bombs for jets are switched off in this match' : `${over.b}, with 2 heat seekers and a gun`) : !ok ? 'Pick a spot inside the battle area' : out ? 'Click to move the jet here · U to cancel' : `Click to send the jet here with ${JETLOAD[i][1]} · U to cancel`, w / 2, w - 14);
  }
  // ---- the strike plan: `this.plan` = { shots: [{ k: 'm' cruise, 'n' nuclear or 'd' deep SLBM, x, z, ship, on: the contact it follows, lost }], sync, kind: what the next click places }
  // The buttons along the top of the map while you plan, two short lines each: [what it does, its lines, lit]
  planButtons(me) {
    const P = this.plan, n = (k) => P.shots.filter((q) => q.k === k).length, off = this.off ?? [], list = [];
    if (!off.includes('missile')) list.push(['m', '2 · Cruise', `${n('m')} of ${this.planMost('m', me)}`, P.kind === 'm']);
    if (!off.includes('hyper')) list.push(['h', '⇧2 · Hypersonic', `${n('h')} of ${this.planMost('h', me)}`, P.kind === 'h']);
    if (!off.includes('icbm') && !off.includes('surface')) list.push(['n', '8 · SLBM', `${n('n')} of ${this.planMost('n', me)}`, P.kind === 'n']);
    if (!off.includes('icbm') && !off.includes('deep')) list.push(['d', '9 · Deep SLBM', `${n('d')} of ${this.planMost('d', me)}`, P.kind === 'd']);
    list.push(['sync', 'Y · Together', P.sync ? 'on' : 'off', P.sync], ...(this.planTarget?.() ? [['lock', 'L · Target', this.planTarget(), false]] : []), ['clear', 'Backspace', 'clear all', false], ['go', 'Enter', me.sp ? 'call it off' : 'start strike', false]);
    const all = this.r.map.width / this.dpr, w = Math.min(124, (all - 20) / list.length - 5), left = (all - list.length * (w + 5) + 5) / 2;
    return list.map(([id, a, b, lit], i) => ({ id, a, b, lit, x: left + i * (w + 5), y: 22, w, h: 42 }));
  }
  // How many of this kind the plan can take: what is on board, and no more than there are hatches
  planMost(k, me) { return k === 'm' || k === 'h' ? Math.min(k === 'h' ? me.hy : me.ms, PLAN.cruise) : Math.min(k === 'n' ? me.ib : me.ud, PLAN.nukes - this.plan.shots.filter((q) => big(q.k) && q.k !== k).length); }
  overPlan(me) { return this.planButtons(me).find((b) => this.overScan(b))?.id ?? null; }
  overPlanButton() { return this.overScan(PLAN_BUTTON); }
  planMarks(g, X, Y, me, blast, live) {
    let n = 0; const round = new Map(); g.save(); if (!live) g.globalAlpha = 0.55; // round: how many missiles each followed target has, drawn in a ring round it
    for (const q of this.plan.shots) {
      const at = q.ship ? this.shipAt : q; if (!at) continue; let x = X(at.x), y = Y(at.z);
      const on = q.on ?? (q.ship && !big(q.k) ? 'ship' : null); // several for the orbital ship stand round it as well
      if (on) {
        const col = q.lost ? 'rgba(233,241,243,0.75)' : '#ffb27a'; if (!round.has(on)) { round.set(on, 0); g.strokeStyle = col; g.lineWidth = 1.4; g.setLineDash(q.lost ? [4, 4] : []); g.beginPath(); g.arc(x, y, 14, 0, 7); g.stroke(); g.setLineDash([]); if (q.lost && live) { g.fillStyle = col; g.font = `600 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText('last seen here', x, y + 36); } }
        if (!big(q.k)) { const k = round.get(on), a = k * (Math.PI / 6); round.set(on, k + 1); x += Math.sin(a) * 24; y -= Math.cos(a) * 24; }
      }
      if (big(q.k)) { if (q.ship) { g.strokeStyle = '#ff8a3c'; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y, 26, 0, 7); g.stroke(); } else { blast(q.x, q.z, false, q.k === 'd'); if (q.k === 'd') tagDepth(g, x, y, FONT, burstAt(q.burst, -this.terrain.heightAt(q.x, q.z))); } continue; }
      n++; g.strokeStyle = 'rgba(255,178,122,0.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(me.x), Y(me.z)); g.lineTo(x, y); g.stroke();
      g.fillStyle = 'rgba(4,14,20,0.85)'; g.strokeStyle = q.k === 'h' ? FAST : '#ffb27a'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.stroke(); g.fillStyle = q.k === 'h' ? FAST : '#ffd2b0'; g.font = `600 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x, y + 1);
    }
    g.restore();
  }
  planMode(g, X, Y, w, me, blast, contacts) {
    const P = this.plan, { x, z } = this.mapAt, over = this.overPlan(me), up = (P.kind === 'n' || P.kind === 'h') && this.overShip(), on = over || up ? null : this.planOn?.(), at = on ? on.fix ?? on : { x, z }, why = over ? null : this.planNo?.(P.kind, at.x, at.z, up), px = X(at.x), py = Y(at.z);
    if (!over) {
      if (P.kind === 'h') this.tooClose(g, X(me.x), Y(me.z), Math.abs(X(1000) - X(0)) / 1000);
      const D = this.depthOf(); if (big(P.kind) && !up && !D?.placed) blast(at.x, at.z, false, P.kind === 'd');
      g.strokeStyle = why ? RED : P.kind === 'd' ? '#7fc8ff' : P.kind === 'h' ? FAST : '#ffb27a'; g.lineWidth = 1.6; g.beginPath(); if (!big(P.kind)) g.arc(px, py, 9, 0, 7); for (const [i, j] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(px + i * 5, py + j * 5); g.lineTo(px + i * 14, py + j * 14); } g.stroke(); g.lineWidth = 1;
    }
    const D = over ? null : this.depthOf(), sea = D ? -this.terrain.heightAt(D.x, D.z) : 0; if (D && (D.placed || !why)) drawDepth(g, X(D.x), Y(D.z), w, FONT, D.set.burst, sea, this.boatNear(contacts, D.x, D.z));
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const b of this.planButtons(me)) {
      const col = b.id === 'go' ? '#ff9a5c' : b.id === 'd' ? '#9fd8ff' : b.id === 'h' ? FAST : '#ffb27a', hot = over === b.id; g.fillStyle = b.lit ? col : 'rgba(4,14,20,0.86)'; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = b.lit || hot || b.id === 'go' ? col : 'rgba(233,241,243,0.5)'; g.lineWidth = hot ? 2.4 : 1; g.strokeRect(b.x, b.y, b.w, b.h);
      g.fillStyle = b.lit ? '#08141a' : b.id === 'go' ? col : '#e9f1f3'; g.font = `600 14px ${FONT}`; g.fillText(b.a, b.x + b.w / 2, b.y + 14, b.w - 6); g.font = `500 14px ${FONT}`; g.fillText(b.b, b.x + b.w / 2, b.y + 30, b.w - 6);
    }
    if (over) { g.strokeStyle = '#e9f1f3'; g.lineWidth = 1.6; g.beginPath(); for (const [i, j] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(px + i * 4, py + j * 4); g.lineTo(px + i * 12, py + j * 12); } g.stroke(); g.lineWidth = 1; }
    const say = { m: 'cruise missiles', h: 'hypersonic missiles', n: 'the SLBM', d: 'the deep SLBM' };
    const text = over ? { sync: P.sync ? 'The cruise missiles wait until your SLBMs are ready to leave' : 'Everything leaves as soon as it is ready', lock: `Click to add ${{ m: 'a cruise missile', h: 'a hypersonic missile', n: 'an SLBM', d: 'a deep SLBM' }[P.kind]} for the locked target. It follows it until launch`, clear: 'Take every target off the plan', go: me.sp ? 'What has not left yet stays on board' : `You have to be at ${SUB.missileDepth} m or shallower, and stay there` }[over] ?? `Click, then pick targets for ${say[over]}` : D?.placed ? 'The wheel sets its depth, with Shift it zooms · right-click takes it off' : why ?? (up ? `Click to aim ${say[P.kind].replace('missiles', 'missile').replace(/^h/, 'a h')} at the orbital ship` : on ? `Click to target this ${on.lost ? 'lost contact' : 'contact'}, ${this.nameOf(on)} · the missile follows it until launch` : P.kind === 'd' ? 'Click to place the deep SLBM · the wheel sets its depth, with Shift it zooms' : `Click to add a target for ${say[P.kind]} · right-click takes one off · I closes`);
    g.fillStyle = 'rgba(4,14,20,0.78)'; g.fillRect(0, w - 30, w, 30); g.font = `600 17px ${FONT}`; g.textAlign = 'center'; g.fillStyle = why ? RED : '#ffd2b0'; g.fillText(text, w / 2, w - 14, w - 16);
  }
  // Whether the pointer is on one of the buttons in the corner of the large map
  overScan(B = SCAN_BUTTON) {
    const w = this.r.map.width / this.dpr, k = (w / (WORLD.hardRadius * 2)) * this.mapZoom, x = w / 2 + (this.mapAt.x - this.mapMid.x) * k, y = w / 2 + (this.mapAt.z - this.mapMid.z) * k;
    return x > B.x && x < B.x + B.w && y > B.y && y < B.y + B.h;
  }
  // Held by the wheel button, the map moves with the mouse and the pointer stays on the same place
  dragMap(dx, dy) {
    if (this.mapZoom === 1) { this.pointMap(dx, dy); return; }
    const R = WORLD.hardRadius, k = (R * 2) / (this.r.map.width / this.dpr) / this.mapZoom, A = this.mapAt, M = this.mapMid, half = (R / this.mapZoom) * 0.9;
    M.x -= dx * k; M.z -= dy * k; this.keepMap(); A.x = clamp(A.x, M.x - half, M.x + half); A.z = clamp(A.z, M.z - half, M.z + half);
  }
  // While the large map is up the mouse moves a pointer on it, and pushes the view along at the edges when it is zoomed in
  pointMap(dx, dy) {
    const R = WORLD.hardRadius, k = (R * 2) / (this.r.map.width / this.dpr) / this.mapZoom, A = this.mapAt, M = this.mapMid, half = (R / this.mapZoom) * 0.9;
    A.x = clamp(A.x + dx * k, -R * 0.98, R * 0.98); A.z = clamp(A.z + dy * k, -R * 0.98, R * 0.98);
    M.x = clamp(M.x, A.x - half, A.x + half); M.z = clamp(M.z, A.z - half, A.z + half); this.keepMap();
  }
  // Puts the pointer where the free cursor is
  placePointer(px, py) {
    const b = this.r.map.getBoundingClientRect(), R = WORLD.hardRadius, k = (R * 2) / b.width / this.mapZoom;
    this.mapAt.x = clamp(this.mapMid.x + (px - b.left - b.width / 2) * k, -R * 0.98, R * 0.98); this.mapAt.z = clamp(this.mapMid.z + (py - b.top - b.height / 2) * k, -R * 0.98, R * 0.98);
  }
  // The wheel zooms in on whatever is under the pointer
  zoomMap(turn) {
    const was = this.mapZoom, A = this.mapAt, M = this.mapMid; this.mapZoom = clamp(was * Math.exp(-turn * 0.0014), 1, 6 * Math.max(1, WORLD.wide)); if (this.mapZoom < 1.03) this.mapZoom = 1;
    const k = was / this.mapZoom; M.x = A.x - (A.x - M.x) * k; M.z = A.z - (A.z - M.z) * k; this.keepMap();
  }
  keepMap() { const most = WORLD.hardRadius * (1 - 1 / this.mapZoom); this.mapMid.x = clamp(this.mapMid.x, -most, most); this.mapMid.z = clamp(this.mapMid.z, -most, most); }
  viewHint(html) { if (this.last.side !== html) { this.last.side = html; this.r.side.innerHTML = html; } } // beside the top of the depth gauge
  toggleMap(from) { this.bigMap = !this.bigMap; this.scanOn = false; if (this.bigMap && from) { this.mapAt = { x: from.x, z: from.z }; this.mapMid = { x: from.x, z: from.z }; this.keepMap(); } if (!this.bigMap) this.strike = false; this.r.map.classList.toggle('large', this.bigMap); this.resize(); }

  // ---- markers over the 3D view -------------------------------------------
  // How far the corners have closed on the locked target, from 0 to 1 over a fifth of a second
  lockOn(key) {
    const now = performance.now();
    if (this.locked?.key !== key) this.locked = { key, at: now };
    const k = clamp((now - this.locked.at) / 200, 0, 1);
    return 1 - (1 - k) ** 3;
  }
  // Four fine corners: white and wide around a suggested target, pale green and close once it is locked
  corners(g, x, y, k) {
    x = Math.floor(x) + 0.5; y = Math.floor(y) + 0.5; // on whole pixels, so fine lines stay crisp
    const b = 42 - 10 * k, l = 8 + 2 * k, mix = (from, to) => Math.round(from + (to - from) * k);
    const draw = (width, tint) => {
      g.lineWidth = width; g.strokeStyle = tint ?? `rgba(${mix(244, 125)},${mix(252, 245)},${mix(255, 207)},0.95)`; g.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + sx * b, y + sy * (b - l)); g.lineTo(x + sx * b, y + sy * b); g.lineTo(x + sx * (b - l), y + sy * b); }
      g.stroke();
      if (k < 1) return;
      if (!tint) g.strokeStyle = WHITE;
      g.beginPath(); for (const [sx, sy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(x + sx * 32, y + sy * 32); g.lineTo(x + sx * 26, y + sy * 26); } g.stroke();
    };
    draw(3.2, 'rgba(2,18,27,0.5)'); draw(1.4); // a soft dark edge keeps it clear against the sky
  }

  drawOverlay({ sea, stage, me, contacts, lock, suggest, aim, state, players, yaw, zoom, spectating, riding, bare }) {
    const g = this.g, d = this.dpr, W = window.innerWidth, H = window.innerHeight;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H); if (bare) return;
    g.lineJoin = 'round';
    const shade = g.createLinearGradient(0, 0, 0, 150);
    shade.addColorStop(0, 'rgba(5,18,26,0.62)'); shade.addColorStop(0.6, 'rgba(5,18,26,0.34)'); shade.addColorStop(1, 'rgba(5,18,26,0)');
    g.fillStyle = shade; g.fillRect(0, 0, W, 150);
    if (!(this.bigMap && !me && H < 760)) this.compass(g, W, yaw, me, contacts, players); // a spectator's map covers it on a small screen
    const p = {};
    const text = (s, x, y, col = WHITE, size = 14, weight = 600) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(4,14,20,0.7)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
    const from = riding?.ak ? riding : me ?? stage.camera.position; // the helicopter you fly


    for (const q of contacts) {
      const pl = players.find((o) => o.id === q.k), col = q.mine || q.war ? RED : q.ship ? CALM : q.l === 1 ? AMBER : pl?.color ?? WHITE;
      const range = Math.hypot(q.x - from.x, q.z - from.z), mine = q.k === lock;
      stage.project(q.x, q.y + (q.ship ? 38 : q.l === 2 && !q.mine ? 14 : 0), q.z, p);
      if (!p.on) { if (mine) this.edgeArrow(g, W, H, p, col); continue; }
      if (q.calm) { g.globalAlpha = 0.75; text(q.name, p.x, p.y, q.friend ? OWN : q.war ? RED : CALM, 13, 500); g.globalAlpha = 1; continue; }
      const known = q.l === 2, offered = q.k === suggest && !spectating;
      g.globalAlpha = q.lost ? 0.5 : 1;
      if (q.b !== undefined) { // only a direction: a band as wide as the bearing may be out
        const half = clamp((q.w * H) / 1.1, 10, 140), a = (0.35 + 0.5 * q.n) * (q.lost ? 0.5 : 1); g.strokeStyle = AMBER; g.lineWidth = 1 + 1.2 * q.n; g.globalAlpha = a; g.beginPath(); for (const e of [-1, 1]) { g.moveTo(p.x + e * (half - 5), p.y - 16); g.lineTo(p.x + e * half, p.y - 16); g.lineTo(p.x + e * half, p.y + 16); g.lineTo(p.x + e * (half - 5), p.y + 16); } g.stroke(); g.globalAlpha = 1;
      } else if (!known) { // somewhere in here
        g.strokeStyle = AMBER; g.lineWidth = 1.3; g.setLineDash([5, 5]); g.beginPath(); g.arc(p.x, p.y, clamp((q.err / Math.max(range, 1)) * (H / 1.1), 14, 120), 0, 7); g.stroke(); g.setLineDash([]);
      }
      if (mine || offered) this.corners(g, p.x, p.y, mine ? this.lockOn(q.k) : 0);
      if (q.buoy) this.buoyMark(g, p.x, p.y, 9, RED); else if (q.mine) this.mineMark(g, p.x, p.y, 8, RED); else this.diamond(g, p.x, p.y, 7, col, mine);
      if (known && !q.lost && !q.mine) {
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(p.x - 32, p.y - 58, 64, 2.5);
        g.fillStyle = q.hull > 60 ? '#5fe39a' : q.hull > 30 ? AMBER : RED; g.fillRect(p.x - 32, p.y - 58, (64 * q.hull) / 100, 2.5);
      }
      text(q.buoy ? 'Radio buoy' : q.mine ? 'Mine' : q.ship ? (q.cl ? 'Aircraft carrier' : q.war ? 'Destroyer' : 'Cargo ship') + (q.hull > 0 ? '' : ', sinking') : known ? pl?.name ?? 'Contact' : q.rd ? 'Radar plane report' : q.sat ? 'Satellite report' : q.name ?? 'Unknown', p.x, p.y - (q.mine ? 21 : 70), WHITE, 14, 500);
      text(q.b === undefined ? km(range) : q.fix ? `about ${km(Math.hypot(q.fix.x - from.x, q.fix.z - from.z))}` : q.n > 0.55 ? 'Loud · direction only' : q.n > 0.25 ? 'Direction only' : 'Faint · direction only', p.x, p.y + (q.mine ? 20 : 62), WHITE, 13, 500);
      g.globalAlpha = 1;
    }

    for (const q of state?.tr ?? []) if (q.pl) { // a whale that has just given itself away
      stage.project(q.x, q.y, q.z, p); if (!p.on) continue;
      g.strokeStyle = CALM; g.lineWidth = 1.6; g.beginPath(); g.ellipse(p.x, p.y, 13, 7, 0, 0, 7); g.stroke(); text(`${q.c ? 'Whales' : 'Whale'} ${km(Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z))}`, p.x, p.y + 21, CALM, 13, 500);
    }
    for (const q of state?.mn ?? []) { // your own mines, and any you know only roughly
      if (!(q.o || q.l === 1)) continue;
      stage.project(q.x, q.y, q.z, p);
      if (!p.on) continue;
      const range = Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z), col = q.o ? ICE : RED;
      if (stage.chase?.mine && stage.chase.i === q.i) continue; // looking right at it
      if (q.l === 1) { g.strokeStyle = RED; g.lineWidth = 1.3; g.setLineDash([5, 5]); g.beginPath(); g.arc(p.x, p.y, clamp((q.err / Math.max(range, 1)) * (H / 1.1), 14, 160), 0, 7); g.stroke(); g.setLineDash([]); }
      this.mineMark(g, p.x, p.y, 7, col); text(q.o ? km(range) : `Mine near here ${km(range)}`, p.x, p.y + 17, col, 13, 500);
    }
    for (const q of state?.by ?? []) if (q.o) { stage.project(q.x, q.y + 4, q.z, p); if (p.on) { this.buoyMark(g, p.x, p.y, 7, ICE); text(`Radio buoy ${km(Math.hypot(q.x - from.x, q.z - from.z))}`, p.x, p.y + 15, ICE, 13, 500); } }
    for (const q of state?.ac ?? []) {
      if (q.fa || q.dk !== undefined || (stage.chase?.wide && stage.chase.i === q.i) || stage.fly?.i === q.i) continue; // going down, or you are flying along
      stage.project(q.x, q.y + (q.ak === 1 ? 6 : q.ak ? 4 : 12), q.z, p); const col = q.o ? ICE : RED, range = Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z);
      if (!p.on) { if (!q.o && me?.alive && !spectating && range < SAM.range) this.edgeArrow(g, W, H, p, col); continue; }
      const draw = (width, tint) => { g.lineWidth = width; g.strokeStyle = tint; g.beginPath(); g.moveTo(p.x - 7, p.y - 14); g.lineTo(p.x, p.y - 7); g.lineTo(p.x + 7, p.y - 14); g.stroke(); }; draw(3.4, 'rgba(4,14,20,0.6)'); draw(1.8, col);
      text(`${q.ak === 2 ? 'Jet' : q.ak ? 'Helicopter' : 'Radar plane'} ${km(range)}`, p.x, p.y - 24, col, 13, 600);
    }
    for (const m of state?.sa ?? []) { stage.project(m.x, m.y, m.z, p); if (p.on && !m.w && !(stage.chase?.i === m.i)) { const col = m.o ? OWN : RED; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 4, 0, 7); g.stroke(); text(km(Math.hypot(m.x - from.x, m.y - from.y, m.z - from.z)), p.x, p.y + 15, col, 13, 500); } }
    for (const t of state?.tp ?? []) {
      stage.project(t.x, t.y, t.z, p);
      const range = Math.hypot(t.x - from.x, t.y - from.y, t.z - from.z), col = t.o ? OWN : RED;
      if (p.on) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y + 6); g.lineTo(p.x + 7, p.y - 6); g.lineTo(p.x - 7, p.y - 6); g.closePath(); g.stroke(); text(t.o ? (t.hm ? 'homing' : km(range)) : `${t.nd ? 'Needle' : t.nk ? 'Nuclear torpedo' : 'Torpedo'} ${km(range)}`, p.x, p.y + 17, col, 13); } else if (!t.o && range < (t.nk ? 2000 : 1300)) this.edgeArrow(g, W, H, p, RED, true);
    }

    for (const m of state?.ml ?? []) { // a missile that is coming for you, wherever you are looking
      if (m.in === undefined || spectating) continue;
      stage.project(m.x, m.y, m.z, p);
      if (!p.on) { this.edgeArrow(g, W, H, p, RED, true); continue; }
      const draw = (width, col) => { g.lineWidth = width; g.strokeStyle = col; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(p.x + s * 13, p.y - 7); g.lineTo(p.x + s * 13, p.y - 13); g.lineTo(p.x + s * 7, p.y - 13); g.moveTo(p.x + s * 13, p.y + 7); g.lineTo(p.x + s * 13, p.y + 13); g.lineTo(p.x + s * 7, p.y + 13); } g.stroke(); };
      draw(3.4, 'rgba(4,14,20,0.6)'); draw(1.6, RED); text(`Missile ${Math.max(0, Math.ceil(m.in))} s`, p.x, p.y + 25, '#ff9384', 14);
    }
    for (const q of state?.sd ?? []) {
      if (q.o && riding) continue;
      stage.project(q.x, q.y + 3, q.z, p);
      if (p.on) { const col = q.o ? '#ffe08a' : RED; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 5, 0, 7); g.stroke(); text(`${q.o ? 'SeaScan' : 'Enemy drone'} ${km(Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z))}`, p.x, p.y + 17, col, 13, 500); }
    }
    if (riding?.f >= 1 && !riding.q) this.cursor(g, stage, riding, W, H, text);
    if (me?.alive && !spectating && !riding) {
      const cx = W / 2, cy = H / 2;
      if (sea) { // aiming a Tomahawk at the sea: the ring on the water shows where, and this how far
        for (const [w, col] of [[3, 'rgba(4,14,20,0.35)'], [1.4, sea.bad ? '#ff9384' : 'rgba(255,255,255,0.95)']]) {
          g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.moveTo(cx + sx * 42, cy + sy * 34); g.lineTo(cx + sx * 42, cy + sy * 42); g.lineTo(cx + sx * 34, cy + sy * 42); }
          for (const [x, y] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) { g.moveTo(cx + x * 6, cy + y * 6); g.lineTo(cx + x * 16, cy + y * 16); } g.stroke();
        }
        text(sea.bad ?? km(sea.d), cx, cy + 60, sea.bad ? '#ff9384' : WHITE, 15, 500); return;
      }
      if (aim) { // firing by hand: put the crosshair on this ring so that the torpedo and the target meet
        stage.project(aim.x, aim.y, aim.z, p);
        if (p.on) { const col = aim.good ? '#5fd38d' : WHITE; g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 10, 0, 7); g.stroke(); text('intercept', p.x, p.y + 23, col, 12, 500); }
      }
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(cx, cy - 4); g.lineTo(cx, cy + 12); g.moveTo(cx - 26, cy); g.lineTo(cx - 6, cy); g.moveTo(cx + 6, cy); g.lineTo(cx + 26, cy); g.stroke();
      if (zoom > 0.5) { g.globalAlpha = 0.6; g.beginPath(); for (let i = -10; i <= 10; i++) { if (!i) continue; const x = cx + i * W * 0.035; g.moveTo(x, cy); g.lineTo(x, cy + (i % 5 ? 5 : 11)); } g.moveTo(cx - W * 0.35, cy); g.lineTo(cx + W * 0.35, cy); g.stroke(); g.globalAlpha = 1; }
    }
  }

  // Steering a drone: a fine ring lies on the sea floor where the cursor points, and the drone makes for it
  cursor(g, stage, d, W, H, text) {
    const cam = stage.camera, cx = W / 2, cy = H / 2, look = (this.look ??= cam.position.clone()), p = {};
    cam.getWorldDirection(look);
    let t = 12, hit = null;
    for (let i = 0; i < 80 && !hit; i++, t *= 1.05) { const x = cam.position.x + look.x * t, z = cam.position.z + look.z * t, y = stage.terrain.heightAt(x, z); if (y > cam.position.y + look.y * t) hit = { x, y, z }; }
    if (hit) {
      const r = clamp(t * 0.05, 3, 14), ring = (width, col) => {
        g.lineWidth = width; g.strokeStyle = col; g.beginPath(); let pen = false;
        for (let i = 0; i <= 36; i++) { const a = (i / 36) * 6.2832, x = hit.x + Math.sin(a) * r, z = hit.z + Math.cos(a) * r; stage.project(x, stage.terrain.heightAt(x, z) + 0.4, z, p); if (p.behind) { pen = false; continue; } if (pen) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); pen = true; }
        g.stroke();
      };
      ring(3.4, 'rgba(4,14,20,0.5)'); ring(1.5, '#ffe08a');
    }
    g.fillStyle = 'rgba(4,14,20,0.6)'; g.beginPath(); g.arc(cx, cy, 3.4, 0, 7); g.fill();
    g.fillStyle = WHITE; g.beginPath(); g.arc(cx, cy, 2, 0, 7); g.fill();
    if (!hit) text('Point at the sea floor to steer', cx, cy + 22, WHITE, 13, 500);
  }

  diamond(g, x, y, r, col, full) { // a detected submarine, in its captain's colour, solid once locked
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
    g.lineWidth = 3.5; g.strokeStyle = 'rgba(4,14,20,0.6)'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = col; g.stroke();
    if (full) { g.fillStyle = col; g.fill(); }
  }
  edgeArrow(g, W, H, p, col, big) {
    let dx = p.x - W / 2, dy = p.y - H / 2; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const k = Math.min((W / 2 - 70) / Math.abs(dx || 1e-6), (H / 2 - 150) / Math.abs(dy || 1e-6)), s = big ? 1.5 : 1;
    g.save(); g.translate(W / 2 + dx * k, H / 2 + dy * k); g.rotate(Math.atan2(dy, dx)); g.scale(s, s);
    g.beginPath(); g.moveTo(12, 0); g.lineTo(-6, -9); g.lineTo(-2, 0); g.lineTo(-6, 9); g.closePath(); g.strokeStyle = 'rgba(4,14,20,0.8)'; g.lineWidth = 3; g.stroke(); g.fillStyle = col; g.fill(); g.restore();
  }
  compass(g, W, yaw, me, contacts, players) {
    const half = Math.min(260, W * 0.25), y = 82, span = 1.05, cx = W / 2;
    const at = (a) => { const q = wrapAngle(a - yaw); return Math.abs(q) < span ? cx + (q / span) * half : null; };
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 4;
    for (let q = 0; q < 360; q += 5) {
      const x = at((q * Math.PI) / 180);
      if (x === null) continue;
      g.globalAlpha = 1 - (Math.abs(x - cx) / half) ** 2;
      g.fillStyle = WHITE; g.fillRect(x - 0.5, y, 1, q % 15 ? 5 : 9);
      if (q % 15 === 0) { const n = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[q]; g.font = `${n ? 700 : 500} ${n ? 16 : 13}px ${FONT}`; g.fillText(n ?? q, x, y + 20); }
    }
    g.globalAlpha = 1;
    if (me) {
      const x = at(me.h); if (x !== null) { g.fillStyle = OWN; g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x - 5, y - 7); g.lineTo(x + 5, y - 7); g.fill(); }
      for (const q of contacts) { const b = at(bearingTo(me.x, me.z, q.x, q.z)); if (b !== null) { g.fillStyle = q.mine || q.war ? RED : q.ship ? CALM : q.l === 1 ? AMBER : players.find((o) => o.id === q.k)?.color ?? WHITE; g.beginPath(); g.arc(b, y - 4, 3.5, 0, 7); g.fill(); } }
    }
    g.font = `700 15px ${FONT}`; g.fillStyle = '#fff'; g.fillText(deg3(yaw), cx, y + 38);
    g.shadowBlur = 0;
  }
  clearOverlay() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.overlay.width, this.overlay.height); }
}
