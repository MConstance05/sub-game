import { faults, whyNot, hasWebGL, COPY, STOPPED, BROKEN } from './faults.js'; // first, so that it hears of everything
import { createSubmarine } from './view/boat.js';
import { createTorpedo } from './view/submarine.js';
import { mixHtml, onMix, mixMap } from './ui/mix.js';
import { podHtml, onPod } from './ui/launcher.js';
import { planHyper, hyperTime } from './sim/hyper.js';
import { createDart, createMissile, createBooster } from './view/missiles.js';
import { createDrone } from './view/drone.js';
import { createMine } from './view/mine.js';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { planFlight, hitsLand, SINK } from './sim/flight.js';
import { sheetsAt, awayFrom, nearPass, fallAt, lands } from './sim/orbital.js';
import { FALL } from './view/orbitalfall.js';
import { MOST, KINDS as FIGHTERS, WATCHKINDS, WEAPONS, START, cleanRules, describe, tubesUsed, LOADOUT, UNLIMITED, SILOCOUNT, emptyOf, limitOf } from './sim/rules.js';
import { unpackStock } from './sim/stock.js';
import { createFlight, WHY } from './fly.js';
import { PODS, SKYPOD, CARRIER, WARSHIP, THROTTLES, KNOT, SCAN, QUIET, ARRAY, BUOY, AWACS, HELI, SAM, LOADS, RACKS, fitRacks, torpedoOf, TOMAHAWK, NEEDLE, NUKETORP, needleTime, WIRE, MINE, COVER, SATELLITE, SIGHT, SUB, PLUNGE, TORPEDO, DECOY, MISSILE, HYPER, PLAN, ICBM, crushDepthOf, DEEPNUKE, burstAt, deepShelter, DEEPWAVE, ROCKETS, ANTI, ROUND, sweepsOf, DAY, ORBITAL, WORLD, JET, clamp, wrapAngle, bearingTo, missileFlightTime } from './sim/constants.js';
import { buildTerrain } from './sim/terrain.js';
import { createFloors } from './floors.js';
import { USUAL } from './sim/maps.js';
import { mapPick, mapRow, onMap, floorPick, floorRow, onFloor, lengths } from './ui/mappick.js';
import { Session } from './net/session.js';
import { fleetHtml, fleetSet } from './ui/fleet.js';
import { crewHtml, goHtml } from './ui/lobby.js';
import { worthWatching, MAX_WATCHERS } from './sim/spectate.js';
import { createWatch, WATCHKEYS } from './watch.js';
import { createEyes, createTeller, lookOf } from './eyes.js';
import { drawWatch } from './ui/watchmarks.js';
import { lostNames } from './sim/losses.js';
import { factsFrom, noTorpedo, noMissile, noBallistic, noPod, noSam, noAnti, noMine, noBuoy, noDecoy, noScan } from './sim/orders.js';
import { remembered, hosting, forget, isUsual, orders, SETUPS, setupOf, WATCHED, packing } from './ui/remember.js';
import { Interpolator, DELAY } from './net/interp.js';
import { Stage } from './view/stage.js';
import { createShowcase, SHOWN } from './view/showcase.js';
import { createGuide } from './ui/guide.js';
import { createJetFlight, eitherFlight, JETWHY } from './jetfly.js';
import { KINDS as JETLOADS } from './sim/jetaim.js';
import { jetEvent } from './jetnews.js';
import { deckEvent } from './decknews.js';
import { carrierEvent } from './carriernews.js';
import { createJetBooms } from './jetboom.js';
import { loading } from './ui/loading.js';
import { Hud, esc, km } from './ui/hud.js';
import { turnDepth } from './ui/burstdepth.js';
import { Sound } from './ui/audio.js';

const $ = (s, el = document) => el.querySelector(s);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('sub-game.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sub-game.' + k, JSON.stringify(v)); } catch { /* private window */ } },
};
const settings = { name: '', volume: 0.7, quality: 'high', sensitivity: 1, war: true, carrier: false, bombs: true, jet: 'air', auto: false, autoSam: false, wins: 1, custom: START, map: USUAL, limited: false, racks: RACKS.usual, hyper: HYPER.count, pod: 0, ...store.get('settings', {}) };
Object.assign(settings, remembered(settings));
const own = () => (creating === 'menu' ? settings.solo : settings); // the match on that screen: the one to play alone, or the one they host
let creating = null; // the screen for a match of your own is open: 'menu', or 'lobby' when a room already is
const save = () => store.set('settings', settings);

const screen = $('#screen'), hudEl = $('#hud'), view = $('#view'), flashEl = $('#flash');
faults.tell = () => { if (round) hud?.note('Something went wrong<small>Reload the page if the game acts strangely. Details are in the menu, Esc</small>', 'feed', 12_000); };
const sound = new Sound(settings.volume);
await loading.step(0.12, 'Shaping the sea floor');
const terrain = buildTerrain(), floors = createFloors(terrain);
const interp = new Interpolator();

let stage, hud, flight, jetBooms, watch; // watch: the camera of whoever only watches
let session = null;
let lobby = null; // latest lobby message
let round = null; // latest round message while playing
let selfId = null, meId = null; // who you are, and whose submarine is drawn as your own: another's while you look through their eyes as a spectator (eyes.js)
let result = null; // last match result, shown in the lobby
let status = null;
let paused = false;
const play = { thr: 2, lock: null, suggest: null, chase: null, kill: null, scan: null, skipped: 0, contacts: new Map(), sunk: new Set(), lines: new Map(), names: new Map(), heardAt: new Map(), keys: new Set(), sent: '', dead: 0, watch: 0, banner: null, moved: false, dived: false, fired: false };

// ---- screens ---------------------------------------------------------------
const CONTROLS = [
  ['W S', 'Speed up, slow down'], ['A D', 'Steer'], ['Space C', 'Rise, dive (hold)'], ['Mouse', 'Look and aim'], ['Wheel', 'Camera distance'], ['Right button', 'Zoom in. Near the surface with Tomahawks loaded, it raises the view and puts a ring on the sea: click to fire at that spot'],
  ['Click or 1', 'Fire a torpedo at the locked target, or at the point under your cursor, up or down, if none is locked'], ['Tab', `Step through what the torpedo tubes hold: torpedoes, Tomahawks, Needles or nuclear torpedoes. Changing takes as long as a reload. A Needle is a rocket torpedo, more than twice as fast, that runs dead straight and can't home. A nuclear torpedo is slow and loud, but it goes off near its target and sinks what is close. A Tomahawk can be fired from ${TOMAHAWK.deepest} m or shallower: its capsule climbs to the surface, then the missile flies to the locked target. With none locked, pick a spot on the map. On the way it locks on to a surfaced enemy within ${TOMAHAWK.seeSurfaced} m, or one at periscope depth within ${TOMAHAWK.seeMast} m, but never a deeper one`], ['2', `Launch a cruise missile at the locked target. With none locked, pick a spot on the map: near it, the missile homes in on a surfaced boat or one at periscope depth. It reaches down to ${MISSILE.full} m and does nothing below ${MISSILE.deepest} m`], ['Shift with 2', `Launch a hypersonic missile, at least ${HYPER.minRange / 1000} km away and as far as you like. With a target locked it is aimed ahead of it, otherwise pick a spot on the map. Nothing can turn it on the way`], ['3', `Drop a decoy. Two are ready at a time, ${DECOY.gap} seconds apart. ${DECOY.reload} seconds after the last one you have two again`], ['4', 'Launch the SeaScan drone, then switch between it and your submarine. It follows your cursor, and keeps watch when you leave it'], ['N', 'Make the SeaScan sound like a submarine, to lure enemies. It then sails like one, slowly: steer it with W S, A D, Space and C. Left alone it holds its course and depth. It finds nothing meanwhile'], ['5', 'Drop a sonar mine. It hangs where you leave it, pings when an enemy comes in range and explodes if they get really close'], ['6', 'Fire an anti-missile missile at the closest missile heading for you'], ['Z', 'Turn auto fire for anti-missile missiles on or off. While you fly a jet or helicopter it is always on'], ['7', `The launcher behind the sail, on the surface only. With canisters: ${ROCKETS.count} explosive ones at the locked target, or at a spot you pick on the map, ${ROCKETS.minRange} to ${ROCKETS.maxRange} m away. Hold 7 to raise it without firing, so that it fires sooner, and hold it again to fold it away. With the other loads it comes up, looks round and fires by itself until you press 7 again. You choose the load before the match`], ['8', 'Aim an SLBM on the map, then click to launch it. Press 8 again to call it off before it leaves'], ['9', 'The same with the missile that goes off deep under water. The wheel sets how deep, and Shift with the wheel zooms the map. In a strike plan it works the same way, also with the pointer on one that you have placed'], ['T', 'Lock the suggested target, or unlock'], ['X', 'Switch to the target you look at, or to the next one you know of. Shift and X goes back. A click on the large map also picks a target'], ['V', 'Ride along with your torpedoes, missiles and anti-missile missiles, newest first, then your aircraft and mines. The mouse looks around an aircraft or a mine, and the wheel moves closer to an aircraft or further off. Also skips the kill cam'], ['← → ↑ ↓', `Steer the torpedo you are watching, while its guidance wire holds. On the large map, the right button sends it to a spot. Otherwise they steer your submarine`], ['← →', 'After you are sunk, switch between the players you watch'], ['E', 'Straight back to your submarine from any other view'],
  ['R', `Release a radio buoy, from ${BUOY.deepest} m or shallower and at ${Math.round(BUOY.fastest / KNOT)} knots or slower. It stays joined to you by a ${BUOY.cable} m cable, which breaks if you go faster. At the end of the cable you drag the buoy along, at ${Math.round(BUOY.drag / KNOT)} knots or slower. Aircraft can be called while it works, or without one at periscope depth or shallower`], ['0', 'Call the radar plane to your buoy'], ['J', 'Call the submarine-hunting helicopter to a spot on the map. While it is flying, J again moves it to another spot'], ['B', `Fly your helicopter yourself, while you have a radio buoy or are at periscope depth or shallower. W S A D move it, the nose follows the mouse, Space and C go up and down. Click or 1 drops a torpedo where you look, 2 fires a Hellfire at a target on the surface, F lowers and raises the sonar while it hovers. Q puts you behind a door gun: hold the left button to fire out of the side you look towards, A and D turn the helicopter, and Q goes back. B again gives it back to its crew, who also take over if the link breaks. The crew throws out flares by itself`], ['U', `Call your fighter jet to a spot on the map, with the weapons you pick there with 1 to 5. While it is flying, U puts you at its stick, as long as you have contact, and Shift with U moves it. The nose follows the mouse. W speeds up, Shift with W lights the afterburners, which use fuel ${JET.thirst} times as fast and take it past the speed of sound, S slows down for tighter turns, A and D turn, Space and C go up and down. Hold the mouse button or 1 for the gun, 2 fires the weapons it carries, Q a heat seeker, flares and the jammer work by themselves, and F or E sets them off sooner. U gives it back to its pilot`], ['I', 'Strike plan: give your cruise missiles and SLBMs their targets on the map, then launch them all with Enter. Click an enemy you have found, or press L for the locked target, and they follow it until they leave'], ['Shift with K', 'Automatic surface-to-air missiles on or off'], ['K', `Fire a surface-to-air missile at an enemy aircraft you can see, from ${SAM.depth} m or shallower`],
  ['Esc', 'Close the map, a target view or the camera you are watching, or else open the menu'], ['P', `Switch between the view above and below the water, at ${SUB.periscopeDepth} m or shallower`], ['F', 'Active sonar ping'], ['Q', 'Silent running on or off'], ['H', `Towed sonar array out or in. Pressing it again while the array is coming in cuts it loose`], ['⇧ Space', 'Shift with Space, emergency surface. Blows the ballast tanks, and the submarine shoots up'], ['⇧ C', `Shift with C, emergency dive. Floods the ballast tanks and sinks fast to ${PLUNGE.depth} m, or to a safe depth above a nearer sea floor. The same again, or Space, levels off sooner`], ['M', 'Large map. The wheel zooms, and holding the wheel button moves the map. To send the SeaScan, switch it on with 4 or the button on the map, then click where it should go. Hold Shift and click several places to give it a route'], ['Ctrl', 'Hold it to free the cursor, so you can click the buttons, the speeds and the map. Let go to look around again. Ctrl with W closes the browser tab, which only full screen can prevent in Chrome and Edge. Elsewhere the browser asks first'], ['O', 'Show or hide your submarine from above, over the map. It shows every missile hatch: blue-green is loaded, amber is getting ready, red has gone. Hold Ctrl and click an SLBM silo to open or shut it, or Shift and click for all sixteen'], ['G', 'Full screen on or off'], ['Esc', 'Menu'],
];
const controlsHtml = (list = CONTROLS) => `<dl class="controls">${list.map(([k, v]) => `<div><dt>${k.split(' ').length <= 2 && !/button|Mouse|Wheel|Ctrl/.test(k) || /^W A/.test(k) ? k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('') : `<kbd>${k}</kbd>`}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const TIPS = `<ul class="tips">
  <li><b>What each ship, aircraft and weapon does,</b> and what helps against it, is in the guide. Here is how to use them.</li>
  <li><b>Slow is quiet.</b> Speed carries your sound for kilometres and deafens your own sonar.</li>
  <li><b>Listening is safe but only gives a direction.</b> Amber lines on the map point at what you hear, wider when it is faint. Move sideways and listen again: where the lines cross is the enemy. The strip above the map shows the last 40 seconds of sound by direction. Slow down to hear further, and run silent to hear furthest. Lying still or running silent, a submarine makes almost no sound.</li>
  <li><b>Not every sound is an enemy.</b> Whales and cargo ships make noise too. Get close, look around at periscope depth or ping, and the game marks them for what they are.</li>
  <li><b>A destroyer may be hunting too.</b> The host can switch it off before the match. The computer sails it, and it is after everyone, by the same sonar rules as you. Slow down, go silent and stay away from it, or sink it: fire several torpedoes from different sides, and steer round its decoys while the wire holds. Its helicopter lands on the stern to reload or stays there a while to listen. Hit the pad and it can't land any more.</li>
  <li><b>An aircraft carrier can join in</b> if the host switches it on. Its jets and helicopters search the whole map and attack what they find, then land to rearm. Those you shoot down don't come back. Its escorts listen for you, but the carrier itself is almost deaf. Slip past them and use torpedoes, about ${Math.round(100 / CARRIER.damage.torpedo.harm)} of them. It shoots down most missiles.</li>
  <li><b>Make your own match.</b> Press Play alone, or pick a custom match in a room you host: choose the enemy submarines and how each one fights, how many destroyers and cargo ships there are, and which weapons are allowed.</li>
  <li><b>Pick a target.</b> The game suggests the best enemy you have detected. T locks it, and T again goes back to free aim. X steps through everything else you know of, and Shift with X steps back. Look straight at something and press X to lock onto that, or click it on the large map.</li>
  <li><b>Run silent when you hide or stalk.</b> Q hushes your submarine: enemies hear it from half as far, and torpedoes must come closer to find it. Meanwhile you go no faster than 1/3, tubes don't reload and nothing gets repaired. It takes ${QUIET.shift} seconds to start or end. Stop your engines as well and nobody detects you until they are ${QUIET.still} m away. Deeper than ${QUIET.unseen} m, satellite reports miss you as well.</li>
  <li><b>Steer your torpedoes.</b> Each one trails a guidance wire. Ride along with V and use W, A, S and D or the arrow keys: W is up, S is down. Your submarine holds its course and speed meanwhile. Or open the map and right-click where it should go. Steering overrides its homing, so you can pull it off a decoy. Let go and it hunts by itself again. The wire snaps if you go faster than ${THROTTLES[3].name}, turn hard or change depth fast, and it runs out after ${WIRE.length} m. The torpedo then carries on alone, and decoys can fool it.</li>
  <li><b>Tow an array to hear further.</b> H lets out microphones on a long cable. In ${ARRAY.time} seconds you hear ${Math.round((ARRAY.hear - 1) * 100)}% further, straight behind you too, and even with a damaged sonar. But the cable slows you down and holds you at ${THROTTLES[ARRAY.throttle].name} until it is back in. In a hurry you can cut it, but the next one takes ${ARRAY.spare / 60} minutes.</li>
  <li><b>Mind your hull.</b> A sound submarine can go down to ${SUB.crushDepth} m. A damaged one can't: at half its hull it is crushed below about ${Math.round(crushDepthOf(50) / 10) * 10} m, and at a quarter below about ${Math.round(crushDepthOf(25) / 10) * 10} m. The red part of the depth gauge shows your own limit. Enemy submarines have the same limit, so a damaged one can't hide in the deep.</li>
  <li><b>Hide.</b> Mountains, canyons and the thermal layer at ${WORLD.layerDepth} m all block sonar. Creeping within ${COVER.floor} m of the sea floor at 1/3 speed or slower also makes you harder to hear and to ping. A small mountain symbol by your hull bar shows when terrain hides you. Stop the engine there and it glows: torpedoes that have not locked onto you yet will pass you by.</li>
  <li><b>A ping gives exact positions,</b> which you need to lock a target. It finds everyone nearby and lights up the sea floor, but shows everyone where you are. A submarine also throws a dark shadow across the lit sea floor behind it, so look for shapes that don't belong there. It gets darker the deeper you go, and by 300 m a ping is the only way to see.</li>
  <li><b>Come up for a satellite report.</b> Hold at ${SUB.periscopeDepth} m or shallower for ${SATELLITE.time} seconds to see roughly where every submarine on the map is, except those running silent below ${QUIET.unseen} m. Stay up and a new report comes every ${SATELLITE.time} seconds. Dive, and the wait starts again. Other submarines can spot your mast from up to ${SIGHT.mast} m and your hull on the surface from up to ${SIGHT.hull} m. A destroyer sees both from more than twice as far.</li>
  <li><b>Plan a strike.</b> Press I and click on the map to give each cruise missile and SLBM a target: 2, Shift with 2, 8 and 9 pick which kind the next click places. Click an enemy you have found, or press L for the locked target, and the missile follows it until it leaves. If contact is lost before that, it goes to where the target was last seen. Then press Enter at ${SUB.missileDepth} m or shallower and it all leaves by itself. With Together on, the cruise missiles wait until the bay doors stand open, so that everything leaves at about the same time. Go deeper than ${ICBM.abort} m and the strike ends. What has not left stays on board.</li>
  <li><b>Missiles</b> need you at ${SUB.missileDepth} m or shallower, and the launch gives you away. They explode if an island is in the way.</li>
  <li><b>Hypersonic missiles</b> share the ${HYPER.count + 8} missile hatches with cruise missiles. Before the match you choose how many of each you take, and that stays so. Shift with 2 fires one. They go through the speed of sound right after launch and reach a target 5 km away in about 8 seconds, but they need ${HYPER.minRange / 1000} km and fly dead straight to where you aimed. They hit hardest down to ${HYPER.full} m, half as hard at ${HYPER.half} m and do nothing below ${HYPER.deepest} m. If one is coming for you, turn and dive at once: that is the best way out of it. An anti-missile missile stops only about one in ${Math.round(1 / HYPER.caught)}.</li>
  <li><b>Limited torpedoes</b> is a setting of the match. Then every captain chooses beforehand how many torpedoes, Tomahawks, Needles and nuclear torpedoes to take, up to ${RACKS.most} together. What is left shows above the torpedo button. Every round starts with a full load.</li>
  <li><b>Tomahawks</b> go in the torpedo tubes, ${TOMAHAWK.count} a round unless torpedoes are limited. Press Tab until they load. They can leave from ${TOMAHAWK.deepest} m down and give away where the capsule surfaces, not where you are. They fly low and climb over islands, but they are slower than the missiles in the hatches. Fired at a locked target, one steers after it, but it only dives to ${TOMAHAWK.dives} m and goes off there. Once it is in the water a decoy can fool it, but diving deeper is the surer way out. Fired at a spot, it locks on to a surfaced boat within ${TOMAHAWK.seeSurfaced} m, and once in the sea to anything within ${TOMAHAWK.near} m that is no deeper than that.</li>
  <li><b>The canister launcher</b> behind the sail only works on the surface. Press 7 and the deck opens, it rises, turns to your target and throws ${ROCKETS.count} explosive canisters one after another, up to ${ROCKETS.maxRange / 1000} km. They land spread out, sink and explode next to a submarine or at ${ROCKETS.deepest} m at the latest, so anyone deeper is safe. You have ${ROCKETS.salvos} loads a round. With a locked target they are aimed ahead of it, at where it will be when they get there. Without one you pick a spot on the map. Hold 7 to raise the launcher without firing: it waits, tilted up, and then the canisters leave up to two seconds sooner. It stays up until you hold 7 again, dive, or have emptied it.</li>
  <li><b>The launcher can hold something else.</b> You choose one of four loads before the match, and that stays so. Anti-air missiles go after jets, helicopters and radar planes within ${SKYPOD.podair.from / 1000} km. Missile defence shoots down cruise missiles, Tomahawks, Hellfires, anti-ship missiles and bombs that come for you or a friend beside you. The close-in gun fires bullets at missiles, at aircraft within ${SKYPOD.podgun.air} m and at surfaced submarines. Press 7 and the launcher stays up, looks round and fires by itself. It needs you on the surface, and every shot shows enemies where you are. You can launch missiles and carry out a strike plan while the launcher is up, whatever it holds. Several missiles at once can get through, and none of the three stops SLBMs or torpedoes.</li>
  <li><b>The second big bay holds a deep SLBM.</b> Press 9 and pick a spot on the map. The wheel sets how deep it goes off there, from ${DEEPNUKE.highest} m down to just above the sea floor, which is where it goes if you leave it alone. It sinks submarines nearby and reaches ${DEEPNUKE.radius} m, but rock takes most of it, and ${DEEPNUKE.calm[0]} m deep or shallower you feel little, unless it was set shallow and goes off close to you. So diving saves you from the first kind, and coming up saves you from this one. When the blast breaks through the surface it sends out a wave, which damages ships and shallow submarines within ${DEEPWAVE.near} m. The deeper it goes off, the smaller the burst, the wave and that damage.</li>
  <li><b>Everyone has one SLBM for the surface a round</b>, an SLBM launched from under water, unless the host set another number. Press 8 at ${SUB.missileDepth} m or shallower and pick a spot on the map. It takes ${ICBM.prepare} seconds to get ready, or ${ICBM.prepare - ICBM.saves} if you open its silo by hand, before you fire or while it gets ready, with the bay doors opening for the last ${ICBM.doors}, and the flight takes ${ICBM.flight}. It hits everything within ${ICBM.radius} m that is less than ${ICBM.safe} m deep, you included, and sinks ships within ${ICBM.wreck} m. Its shockwave goes on to ${ICBM.shock.reach} m and does a little damage to ships, aircraft and submarines near the surface. Only a destroyer can shoot it down: it has ${WARSHIP.shield.count} missiles for that, for SLBMs that would come down near it, and each works ${WARSHIP.shield.chance * 100}% of the time. Everyone hears it leave, but only with a mast up, at ${SUB.periscopeDepth} m or shallower, do satellites tell you that the doors are opening, that it is on its way and when it comes down. Nobody is told which of the two kinds it is.</li>
  <li><b>Call for aircraft.</b> Press R to release a radio buoy. It floats up from as deep as ${BUOY.deepest} m, so you can stay hidden, and works for ${BUOY.life / 60} minutes. A cable joins you to it: faster than ${Math.round(BUOY.fastest / KNOT)} knots it breaks. ${BUOY.cable} m away it is all out, and then you drag the buoy along if you go no faster than ${Math.round(BUOY.drag / KNOT)} knots. Faster, or if the buoy catches on land, and you lose it. Every call shows enemies where the buoy is, but not where you are. At ${SUB.periscopeDepth} m or shallower your own mast does the same job, but then a call gives you away. Go deeper without a buoy and you lose contact with your aircraft. Enemies can destroy the buoy. Without contact you can't call anyone or see what the plane sees.</li>
  <li><b>The helicopter</b> hunts for ${HELI.stay / 60} minutes around the spot you pick. Press J again to move it, as long as you have contact, or B to fly it yourself. It lowers a sonar into the sea and drops a homing torpedo by parachute on what it finds. It also fires Hellfire missiles at submarines on the surface and at the destroyer, and at a cargo ship if you send it right to one. It has ${HELI.torpedo.count} of each. Once it has left, the next one takes ${HELI.again / 60} minutes. If one finds you, dodge its torpedo like any other. You can hear it coming at ${HELI.heardTo} m or shallower. Enemy helicopters within ${HELI.guns.range} m of each other fight it out with their door guns.</li>
  <li><b>The fighter jet</b> comes to the spot you pick with one of five loads: radar missiles, anti-ship missiles, heavy bombs, small bombs or nuclear bombs, always with ${JET.heat.count} heat seekers and a gun with ${JET.gun.rounds} rounds. Its fuel lasts ${JET.stay / 60} minutes, and the next one is ready ${JET.again / 60} minutes after it is gone. On its own it patrols an area ${(JET.patrol * 2) / 1000} km across and attacks aircraft, destroyers and submarines near the surface. One that fires a missile, or that you have a sure fix on, it goes after from further off. Anti-ship missiles only hit boats on the surface. Heavy bombs hurt you down to about ${JET.bomb.deep} m, small ones to ${JET.sdb.deep} m and nuclear ones to ${JET.nuke.deep} m. Hits can kill one of its engines, make its wings lift less and shoot off flaps and tailplanes, and then it turns worse. It turns up on radar only at close range, and its flares and jammer stop many missiles. A jet that flies into another aircraft destroys both. If only the wings clip, both are damaged, and sometimes a wing comes off.</li>
  <li><b>Shoot aircraft down</b> with K, from ${SAM.depth} m or shallower. Shift with K makes your submarine do it by itself. You have to know where they are: raise your mast, get close enough to hear them, or have your own radar plane up. The helicopter throws out flares, which work about half the time. A nuclear blast takes down everything flying over it, and its shockwave damages what flies nearby.</li>
  <li><b>You can shake off a torpedo.</b> Drop a decoy early, about 300 m away, while you slow down and turn. While you fly a jet or helicopter, your crew drops decoys for you. If that fails, keep your speed up, and 3 to 4 seconds before it hits turn hard and dive or rise. It overshoots, then searches and may try again. Rock in between breaks its lock too.</li>
  <li><b>The SeaScan finds things for you.</b> It shows submarines within ${SCAN.sight} m, or ${SCAN.creeping} m if they hide on the sea floor, and you can lock on while it has them in view. It also marks mines within ${SCAN.mines} m. It flies past them safely. To clear them, press Y: then it flies into a mine you point it at or send it to, and is lost with it. Left alone it keeps watch and its battery lasts twice as long. Enemies see it from ${SCAN.seen} m, or with a ping.</li>
  <li><b>If a mine finds you,</b> its second ping gives you its exact place. Lock it with X and clear it with a torpedo, from more than ${MINE.fuse} m away.</li>
  <li><b>Where you are hit matters.</b> A hit at the stern breaks the engine or steering, one at the bow breaks the sonar or torpedo tubes.</li>
  <li><b>The orbital ship</b> is an option of a custom match. Its sheets of blue light search the sea and find submarines down to ${ORBITAL.sees} m, and destroyers. Then everyone is warned, and a missile hits that spot ${ORBITAL.lock + ORBITAL.fall} seconds later. Get far away from it, or dive below ${ORBITAL.under} m. It drifts slowly and only searches near itself: the dashed circle on the map. It hears very loud submarines above ${ORBITAL.ear} m, though only roughly where they are, and searches there next. It sees SLBM doors open and comes over that submarine to search. You can bring it down: press 8, then click its mark on the map. It shoots down about ${ORBITAL.saved * 100}% of the missiles sent at it. If yours gets through, stay away from where it falls. A radar missile from your jet can't bring it down, but puts its light out for ${ORBITAL.blind} seconds: climb under it, point the nose up at it and press 2. A hypersonic missile does the same and is stopped far less often: press Shift with 2 with no target locked, then click the ship on the map. With a radar plane up you see where it will scan next, ${ORBITAL.lead} seconds before.</li>
  <li><b>A round lasts up to ${lengths()} minutes,</b> longer on a larger map. ${ROUND.sweepLast / 60} minutes before the end a sweep shows every submarine to everyone for a few seconds. The next ones come every minute, and every ${ROUND.sweepSoon} seconds in the last ${ROUND.sweepLate / 60} minutes. In a custom match the host can pick ${ROUND.least} to ${ROUND.most} minutes, or no limit, and can switch the sweeps off. Without a limit there are none.</li></ul>`;

let shows, guide; // the models in the guide, and its pages
const GUIDE_BUTTON = '<button type="button" class="wide" data-guide>Guide to the ships and weapons</button>';
screen.addEventListener('click', (e) => { if (e.target.closest('[data-guide]')) guide?.open(); });
// Only there when something went wrong
function troubleHtml() { return `${faults.incomplete ? '<p class="fine">Some of the game’s files could not be downloaded, so things may be missing. Reload the page to try again.</p>' : ''}${faults.seen || faults.incomplete ? COPY : ''}`; }
function show(html, cls = '') { screen.className = cls; screen.innerHTML = html; screen.hidden = !html; }

function menu(error) {
  leavePlay(); creating = null;
  const code = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) ?? '';
  show(`<main class="menu">
    <h1>Sub Game</h1>
    <p class="lede">Hunt your friends in nuclear submarines. Last one alive wins.</p>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
    <form id="go">
      <label>Your name<input id="name" maxlength="16" autocomplete="off" value="${esc(settings.name)}" placeholder="Captain"></label>
      ${code ? `<button class="primary" name="join">Join room ${code}</button><div class="or"><button type="button" id="other">Do something else</button></div>` : `
      <button class="primary" type="button" id="host">Host a match</button>
      <button class="wide" type="button" id="alone">Play alone</button>
      <div class="join"><label>Room code<input id="code" maxlength="4" autocomplete="off" spellcheck="false"></label><button name="join">Join</button></div>`}
    </form>
    <button class="quiet" data-guide>Guide to the ships and weapons</button>${troubleHtml()}
  </main>`);
  const name = () => { settings.name = $('#name').value.trim(); save(); sound.start(); return settings.name; };
  $('#go').onsubmit = (e) => { e.preventDefault(); const c = code || $('#code').value.trim(); if (c.length === 4) join(c, name()); else $('#code').focus(); };
  if ($('#host')) $('#host').onclick = () => host(name());
  if ($('#alone')) $('#alone').onclick = () => { name(); creator('menu'); };
  if ($('#other')) $('#other').onclick = () => { history.replaceState(null, '', location.pathname); menu(); };
}

// A match of your own: who is in it, how it ends and which weapons work
// The match to play alone, which starts with the ready-made ones, or a custom match in a room
function creator(from) {
  creating = from; const r = own().custom, watch = from === 'menu' && settings.solo.watch, idle = watch && !worthWatching(r), kindsLeft = MOST.bots - r.bots.length;
  const step = (id, n, most, name) => `<div class="step"><button type="button" data-step="${id}" data-by="-1" aria-label="Fewer: ${name}" ${n <= 0 ? 'disabled' : ''}>−</button><b>${n}</b><button type="button" data-step="${id}" data-by="1" aria-label="More: ${name}" ${n >= most ? 'disabled' : ''}>+</button></div>`;
  const pick = (id, now, list) => `<fieldset class="pick" aria-label="${id}">${list.map(([v, n]) => `<label><input type="radio" name="${id}" value="${v}" ${v === now ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>`;
  const top = screen.querySelector('.creator') ? screen.scrollTop : 0, on = document.activeElement?.dataset, back = on?.step ? `[data-step="${on.step}"][data-by="${on.by}"]` : null;
  show(`<main class="menu creator">
    <h2>${from === 'menu' ? 'Play alone' : 'Custom match'}</h2>
    ${from === 'menu' ? `<div class="command role"><span>You</span>${pick('role', watch ? '1' : '0', ROLES)}</div>
    <section class="setups">${pick('setup', String(watch && setupOf(r) === 0 ? WATCHED[0] : setupOf(r)), SETUPS.map(([n], i) => [String(i), watch && i === WATCHED[0] ? 'Endless' : n]).filter((_, i) => !watch || WATCHED.includes(i)))}<p class="fine">${watch ? 'Computer submarines fight each other. You fly around freely and see everything.' : SETUPS[setupOf(r)]?.[1] ?? 'Your own match.'}</p></section>` : ''}
    <section><h3>${watch ? 'Submarines' : 'Enemy submarines'} <span>${r.bots.length ? `${r.bots.length} of ${MOST.bots}` : 'None'}</span></h3>
      ${FIGHTERS.map(([k, name, what]) => { const n = r.bots.filter((q) => q === k).length; return `<div class="row"><div>${name}<small>${(watch && WATCHKINDS[k]) || what}</small></div>${step(k, n, n + kindsLeft, name)}</div>`; }).join('')}
      ${r.bots.length && !watch ? `<div class="row"><div>Sides</div>${pick('sides', r.sides, [['team', 'Players against them'], ['ffa', 'Every sub for itself']])}</div>` : ''}</section>
    <section><h3>On the surface</h3>
      <div class="row"><div>Destroyers<small>Run by the computer, they hunt everyone</small></div>${step('warships', r.warships, MOST.warships, 'Destroyers')}</div>
      <div class="row"><div>Cargo ships</div>${step('cargo', r.cargo, MOST.cargo, 'Cargo ships')}</div></section>
    ${fleetHtml(r.fleet, step, pick, r.bots.length && r.sides !== 'ffa')}
    <section><h3>The match</h3>
      ${from === 'menu' ? `<div class="row"><div>Map</div>${mapPick(own().map)}</div><div class="row"><div>Sea floor</div>${floorPick(own().layout)}</div>` : ''}
      <div class="row"><div>When a sub is sunk</div>${pick('ends', r.ends ? '1' : '0', [['1', 'Out for the round'], ['0', 'Comes back']])}</div>
      ${r.ends && from === 'menu' ? `<div class="row"><div>Rounds to win</div>${pick('wins', String(own().wins), [['1', '1'], ['2', '2'], ['3', '3']])}</div>` : ''}
      ${r.ends ? `<div class="row"><div>Round length<small id="lengthnote"></small></div><div class="length"><input type="range" id="length" min="${ROUND.least}" max="${ROUND.most + 1}" step="1" aria-label="Round length in minutes" value="${r.minutes === UNLIMITED ? ROUND.most + 1 : r.minutes}"><b></b></div></div>
      <div class="row" id="sweeprow"><div>Surveillance sweeps<small id="sweepnote"></small></div>${pick('sweeps', r.sweeps ? '1' : '0', [['0', 'Off'], ['1', 'On']])}</div>` : ''}
      <div class="row"><div>Torpedoes<small>${r.full ? 'Decided by the full custom loadout' : `Limited: everyone chooses up to ${RACKS.most}`}</small></div>${r.full ? '<b class="set">See below</b>' : pick('limited', r.limited ? '1' : '0', LIMITS)}</div>
      <div class="row"><div>Full custom loadout<small>You set how many of each weapon every sub carries</small></div>${pick('full', r.full ? '1' : '0', [['0', 'Off'], ['1', 'On']])}</div>
      <div class="row"><div>Orbital ship<small>Scans the sea from high above. What it finds within ${ORBITAL.sees} m of the surface, it strikes</small></div>${pick('orbital', r.orbital ? '1' : '0', [['0', 'Off'], ['1', 'On']])}</div>
      <div class="row"><div>Day and night<small>${r.orbital ? 'Always dusk while the orbital ship is on' : `A full day takes ${DAY.cycle / 60} minutes, with a sunset and a sunrise in the first ten`}</small></div>${pick('day', r.day ? '1' : '0', [['0', 'Off'], ['1', 'On']])}</div></section>
    ${r.full ? loadoutHtml(r) : ''}<div ${watch ? 'hidden' : ''}>${racksHtml()}${r.full ? '' : mixHtml(settings, r.off, own().map)}${podHtml()}</div>
    <section><h3>Weapons allowed <button type="button" class="quiet" id="all">${r.off.length ? 'Allow all' : 'Clear all'}</button></h3>
      <div class="arms">${WEAPONS.map(([k, n]) => `<label class="check"><input type="checkbox" data-arm="${k}" ${r.off.includes(k) ? '' : 'checked'}>${n}</label>`).join('')}</div></section>
    ${from === 'menu' ? `<div class="dock"><button class="primary" id="solo" ${idle ? 'disabled' : ''}>${watch ? 'Start watching' : 'Start'}</button>${idle ? '<p class="ask" role="status">Choose at least two submarines, or one and a warship.</p>' : ''}</div><button class="quiet" id="back">Back</button>` : '<div class="dock"><button class="primary" id="done">Use these rules</button></div><button class="quiet" id="forget">Reset to defaults</button>'}
  </main>`);
  screen.scrollTop = top; if (back) (screen.querySelector(`${back}:not(:disabled)`) ?? screen.querySelector(`[data-step="${on.step}"]:not(:disabled)`))?.focus({ preventScroll: true });
  const change = (o) => { own().custom = cleanRules({ ...own().custom, ...o }); save(); creator(from); };
  for (const b of screen.querySelectorAll('[data-step]')) b.onclick = () => {
    const k = b.dataset.step, by = Number(b.dataset.by), fleet = fleetSet(r.fleet, k, { by }); if (fleet) { change({ fleet }); return; } if (k in r) { change({ [k]: r[k] + by }); return; }
    const bots = [...r.bots]; if (by > 0) bots.push(k); else bots.splice(bots.lastIndexOf(k), 1);
    change({ bots: FIGHTERS.flatMap(([q]) => bots.filter((o) => o === q)) });
  };
  for (const b of screen.querySelectorAll('.creator .pick:not(.mappick) input')) b.onchange = () => { const fleet = fleetSet(r.fleet, b.name, { value: b.value }); if (fleet) change({ fleet }); else if (b.name === 'role') { settings.solo.watch = b.value === '1'; save(); creator(from); } else if (b.name === 'setup') change(SETUPS[b.value][2]); else if (b.name === 'wins') { own().wins = Number(b.value); save(); } else change(b.name === 'ends' ? { ends: b.value === '1' } : b.name === 'limited' ? { limited: b.value === '1' } : b.name === 'full' ? { full: b.value === '1' } : b.name === 'orbital' ? { orbital: b.value === '1' } : b.name === 'sweeps' ? { sweeps: b.value === '1' } : b.name === 'day' ? { day: b.value === '1' } : { sides: b.value }); };
  for (const b of screen.querySelectorAll('[data-arm]')) b.onchange = () => { own().custom = cleanRules({ ...own().custom, off: b.checked ? own().custom.off.filter((k) => k !== b.dataset.arm) : [...own().custom.off, b.dataset.arm] }); save(); $('#all').textContent = own().custom.off.length ? 'Allow all' : 'Clear all'; showRacks(); };
  const length = $('#length'), showLength = () => { const m = own().custom.minutes, free = m === UNLIMITED; length.nextElementSibling.textContent = free ? 'Unlimited' : `${m} min`; $('#lengthnote').textContent = free ? 'Until one side is left, without sweeps' : r.bots.length && r.sides !== 'ffa' ? 'Nobody wins if time runs out' : 'On time, the least damaged wins'; $('#sweeprow').style.display = free ? 'none' : ''; $('#sweepnote').textContent = `Show every sub for a few seconds, again and again from ${clockOf(sweepsOf(m * 60)[0] ?? 0)} on`; };
  if (length) { length.oninput = () => { const n = Number(length.value); own().custom = cleanRules({ ...own().custom, minutes: n > ROUND.most ? UNLIMITED : n }); save(); showLength(); }; showLength(); }
  const showRacks = () => { onMix(settings, own().custom.off, save); onPod(settings, own().custom, save); onRacks(own().custom.limited && !own().custom.full && tubesUsed(own().custom), own().custom.off); if (own().custom.full) onLoadout(); }; showRacks();
  $('#all').onclick = () => change({ off: own().custom.off.length ? [] : WEAPONS.map(([k]) => k) });
  onMap((map) => { own().map = map; save(); mixMap(map); floors.ready(map, own().layout); }); onFloor((layout) => { own().layout = layout; save(); floors.ready(own().map, layout); });
  if ($('#solo')) $('#solo').onclick = () => { creating = null; host(settings.name, true); };
  if ($('#back')) $('#back').onclick = () => menu();
  if ($('#forget')) $('#forget').onclick = () => change(START);
  if ($('#done')) $('#done').onclick = () => { creating = null; session.send({ t: 'rules', rules: own().custom }); lobbyScreen(); };
}

const clockOf = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
// The full custom loadout: a slider for each weapon, and a box that makes it unlimited
const loadoutHtml = (r) => `<section class="racks loadout" id="loadout"><h3>Every sub carries <button type="button" class="quiet" id="usual">Back to normal</button></h3>${LOADOUT.map(([k, , name, most]) => `<label data-load="${k}"><span>${name}${NOTES[k] ? `<small>${NOTES[k]}</small>` : ''}</span><input type="range" min="0" max="${most}" step="1" aria-label="${name}"><b></b></label><label class="check" data-free="${k}"><input type="checkbox" ${r.loadout[k] === UNLIMITED ? 'checked' : ''}>Unlimited</label>`).join('')}<p class="fine">Radio buoys, the radar plane, the helicopter and the SeaScan stay as they are.</p></section>`;
const NOTES = { missile: 'Share 12 hatches with the hypersonic ones', hyper: `Very fast and straight, from ${HYPER.minRange / 1000} km away, no deeper than ${HYPER.deepest} m`, icbm: `Both kinds share ${SILOCOUNT} silos`, rockets: `${ROCKETS.count} canisters in each`, podair: 'Against aircraft. Fires by itself', podshield: 'Against missiles and bombs. Fires by itself', podgun: 'Bullets against missiles, close aircraft and surfaced boats' };
function onLoadout() {
  const box = $('#loadout'), rows = LOADOUT.map(([k, of, , most, usual]) => { const row = box.querySelector(`[data-load="${k}"]`), free = box.querySelector(`[data-free="${k}"]`); return { k, of, most, usual, row, free, slide: row.querySelector('input'), tick: free.querySelector('input'), out: row.querySelector('b') }; });
  const L = () => own().custom.loadout, other = { icbm: 'deep', deep: 'icbm', missile: 'hyper', hyper: 'missile' }, room = (k, most) => (other[k] ? most - Math.max(0, L()[other[k]]) : most);
  const draw = () => { for (const q of rows) { const n = L()[q.k], free = n === UNLIMITED; q.row.hidden = q.free.hidden = own().custom.off.includes(q.of); q.tick.checked = free; q.slide.disabled = free; if (!free) q.slide.value = n; q.out.textContent = free ? '∞' : n; } };
  const set = (k, n) => { own().custom = cleanRules({ ...own().custom, loadout: { ...L(), [k]: n } }); save(); draw(); onPod(settings, own().custom, save); };
  for (const q of rows) {
    q.slide.oninput = () => set(q.k, Math.min(Number(q.slide.value), room(q.k, q.most)));
    q.tick.onchange = () => set(q.k, q.tick.checked ? UNLIMITED : Math.min(Math.max(q.usual === UNLIMITED ? q.most : q.usual, Number(q.slide.value)), room(q.k, q.most)));
  }
  $('#usual').onclick = () => { own().custom = cleanRules({ ...own().custom, loadout: null }); save(); draw(); onPod(settings, own().custom, save); };
  draw();
}

// Limited torpedoes: how many of each this player takes along
const ROLES = [['0', 'Command a submarine'], ['1', 'Watch']], LIMITS = [['0', 'Unlimited'], ['1', 'Limited']], RACKNAMES = [['Torpedoes', 'Home in on their target'], ['Tomahawks', 'Fly to a target far away'], ['Needles', 'Very fast, dead straight'], ['Nuclear', `Slow, huge blast, ${RACKS.each[3]} at most`]];
const racksHtml = () => `<section class="racks" id="racks" hidden><h3>Your torpedoes <span></span></h3>${RACKNAMES.map(([n, what], i) => `<label><span>${n}<small>${what}</small></span><input type="range" min="0" max="${RACKS.each[i]}" step="1" data-rack="${i}"><b></b></label>`).join('')}</section>`;
function onRacks(on, off, then) {
  const box = $('#racks'), inputs = [...box.querySelectorAll('input')]; off ??= []; box.hidden = !on; if (box.hidden) return;
  const draw = () => {
    const now = fitRacks(settings.racks, off), sum = now.reduce((a, n) => a + n, 0);
    box.querySelector('h3 span').textContent = `${sum} of ${RACKS.most}`;
    inputs.forEach((e, i) => { e.closest('label').hidden = off.includes(LOADS[i]); e.value = now[i]; e.nextElementSibling.textContent = now[i]; });
  };
  inputs.forEach((e, i) => {
    e.oninput = () => { const now = fitRacks(settings.racks, off), rest = now.reduce((a, n, k) => a + (k === i ? 0 : n), 0); now[i] = Math.min(Number(e.value), RACKS.most - rest); settings.racks = now; draw(); };
    e.onchange = () => { save(); then?.(); };
  });
  draw();
}

// The map this player last chose, for the next match they host
function keepMap(map) { settings.map = map; save(); }
function keepFloor(layout) { settings.layout = layout; save(); }

function newSession() {
  session?.close();
  result = null;
  session = new Session({
    message: onMessage,
    status: (s) => { status = s; },
    failed: (text) => { session = null; status = null; sessionStorage.removeItem('seat'); menu(text); },
    // A message of a guest that was no good is no concern of the player. An error of the game is, and the match has ended then anyway
    fault: ({ kind, what, about, ...err }) => faults.report(`${{ input: 'Message from a player', inside: 'Match', link: 'Connection' }[kind]}: ${what}`, err, { quiet: kind !== 'inside', about }),
  });
  return session;
}
function host(name, alone = false) {
  waiting(alone ? 'Preparing to dive…' : 'Opening a room…');
  if (!alone) { hosting(settings); save(); }
  newSession().host(name, { alone });
  session.alone = alone;
}
// Alone there is no lobby: the match starts at once, and starts again when asked to
function startAlone() {
  session.started = true;
  const { custom, wins, map, layout, watch } = settings.solo;
  for (const m of [{ t: 'watch', on: watch }, { t: 'rules', rules: custom }, { t: 'wins', n: wins }, { t: 'map', map }, { t: 'layout', layout }, ...packing(settings), { t: 'start' }]) session.send(m);
}
function resultHtml() {
  if (!result) return ''; if (result.broken) return `<p class="error" role="alert">${BROKEN}</p>${faults.seen ? COPY : ''}`; const w = result.winner, title = w === 'bots' ? `The ${result.watched ? 'computer’s' : 'enemy'} submarines win the match` : w === 'players' ? (result.watched ? 'The players win the match' : result.players.filter((p) => !p.bot).length > 1 ? 'Your side wins the match' : 'You win the match') : w ? `${esc(result.name)} wins the match` : 'The match is a draw';
  return `<div class="result"><h2>${title}</h2>
      <table><tr><th>Captain</th><th>Rounds won</th><th>Sunk</th></tr>${result.players.map((p) => `<tr><td><i style="background:${p.color}"></i>${esc(p.name)}</td><td>${p.score}</td><td>${p.kills ?? ''}</td></tr>`).join('')}</table></div>`;
}
function againScreen() {
  show(`<main class="menu">${resultHtml()}<button class="primary" id="again">${result?.watched ? 'Watch another' : 'Play again'}</button><button class="wide" id="edit">Change the match</button><button class="quiet" id="leave">Main menu</button></main>`);
  $('#again').onclick = startAlone; $('#edit').onclick = () => { leave(); creator('menu'); }; $('#leave').onclick = leave;
}
function join(code, name) {
  waiting(`Joining room ${esc(code.toUpperCase())}…`);
  let seat = null;
  try { seat = JSON.parse(sessionStorage.getItem('seat')); } catch { /* none */ }
  newSession().join(code, name, seat?.code === code.toUpperCase() ? seat.token : undefined);
}
function waiting(text) {
  show(`<main class="menu"><p class="lede">${text}</p><div class="busy"><i></i></div><button class="quiet" id="cancel">Cancel</button></main>`);
  $('#cancel').onclick = leave;
}
function leave() {
  session?.close(); session = null; status = null;
  sessionStorage.removeItem('seat');
  history.replaceState(null, '', location.pathname);
  menu();
}

// Most of the lobby only changes with the match itself. When it is only about who is here and who is ready, just that is drawn again
function lobbyKey() { return JSON.stringify([lobby.code, lobby.host, lobby.rev, lobby.rules, lobby.wins, lobby.limited, lobby.war, lobby.carrier, lobby.bombs, lobby.roam, lobby.map, lobby.layout, watcher(), noChange(), result]); }
const seated = (l) => (l ?? []).filter((p) => !p.watch); // those with a submarine
const watcher = () => !!lobby?.players.find((p) => p.id === meId)?.watch, roomFor = (watch) => (watch ? lobby.players.length - seated(lobby.players).length < MAX_WATCHERS : seated(lobby.players).length < 4), noChange = () => !roomFor(!watcher());
function lobbyLive() {
  const go = $('#go-live'), held = go.contains(document.activeElement);
  $('#crew').innerHTML = crewHtml(lobby, meId);
  if ($('#forget')) $('#forget').hidden = isUsual(settings);
  for (const b of screen.querySelectorAll('[data-remove]')) b.onclick = () => session.send({ t: 'remove', id: b.dataset.remove });
  const html = goHtml(lobby, meId, session.unreadied);
  if (go.dataset.html !== html) { go.dataset.html = html; go.innerHTML = html; if (held) go.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }
  if ($('#start')) $('#start').onclick = () => session.send({ t: 'start' });
  if ($('#ready')) $('#ready').onclick = () => { const on = !lobby.players.find((p) => p.id === meId)?.ready; session.unreadied = false; if (on) { for (const o of packing(settings)) session.send(o); } session.send({ t: 'ready', on, rev: lobby.rev }); };
}
// Was this player ready until the host changed the match?
function noteReady(before, m) {
  const mine = (l) => l?.players.find((p) => p.id === meId)?.ready;
  if (mine(m) || m.phase !== 'lobby') session.unreadied = false; else if (before?.code === m.code && before.phase === 'lobby' && mine(before) && before.rev !== m.rev) session.unreadied = true;
}
function lobbyScreen() {
  const drawn = screen.querySelector('.lobby'), key = lobbyKey();
  if (drawn?.dataset.key === key) { lobbyLive(); return; }
  const top = drawn ? screen.scrollTop : 0, open = !!drawn?.querySelector('details')?.open;
  const isHost = lobby.host === meId, url = `${location.origin}${location.pathname}?room=${lobby.code}`;
  const custom = lobby.rules, watch = watcher(), out = !custom || custom.ends;
  show(`<main class="menu lobby">
    ${resultHtml()}
    <div class="roomcode"><span>Room code</span><b>${esc(lobby.code)}</b><button id="copy">Copy invite link</button></div>
    <ul class="crew" id="crew"></ul>
    <div class="command role"><span>You</span><fieldset class="pick" aria-label="You">${ROLES.map(([v, t]) => `<label><input type="radio" name="role" value="${v}" ${watch === (v === '1') ? 'checked' : noChange() ? 'disabled' : ''}><span>${t}</span></label>`).join('')}</fieldset></div>
    ${watch ? '<p class="fine watching">You fly around freely and see everything. Nobody can hear you, and you can’t change anything.</p>' : ''}
    <div class="command"><span>Match</span>${isHost ? `<fieldset class="pick kind" aria-label="Match">${[['', 'Standard'], ['1', 'Custom']].map(([v, t]) => `<label><input type="radio" name="kind" value="${v}" ${!!custom === !!v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>` : `<b>${custom ? 'Custom' : 'Standard'}</b>`}</div>
    ${mapRow(lobby.map, isHost)}
    ${floorRow(lobby.layout, isHost)}
    ${custom ? `<ul class="rules">${describe(custom).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>${isHost ? '<button class="wide" id="edit">Change the match</button>' : ''}` : ''}
    ${custom && !custom.ends ? '' : '<div class="wins"><span>Rounds to win</span>'}${custom && !custom.ends ? '' : [1, 2, 3].map((k) => `<button data-n="${k}" ${isHost ? '' : 'disabled'} class="${k === lobby.wins ? 'on' : ''}">${k}</button>`).join('') + '</div>'}
    ${tubesUsed(custom) && !custom?.full ? `<div class="command"><span>Torpedoes</span>${isHost ? `<fieldset class="pick limit" aria-label="Torpedoes">${LIMITS.map(([v, t]) => `<label><input type="radio" name="limit" value="${v}" ${lobby.limited === (v === '1') ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>` : `<b>${lobby.limited ? 'Limited' : 'Unlimited'}</b>`}</div>` : ''}
    <div ${watch ? 'hidden' : ''}>${racksHtml()}
    ${custom?.full ? '' : mixHtml(settings, custom?.off, lobby.map)}
    ${podHtml()}</div>
    ${custom ? '' : isHost ? `<label class="check war"><input type="checkbox" id="war" ${lobby.war ? 'checked' : ''}>A destroyer patrols the surface and hunts everyone</label>` : `<div class="command"><span>Destroyer that hunts everyone</span><b>${lobby.war ? 'On' : 'Off'}</b></div>`}
    ${custom ? '' : isHost ? `<label class="check war"><input type="checkbox" id="carrier" ${lobby.carrier ? 'checked' : ''}>An aircraft carrier with its jets, helicopters and an escort fights everyone</label>` : `<div class="command"><span>Aircraft carrier</span><b>${lobby.carrier ? 'On' : 'Off'}</b></div>`}
    ${custom ? '' : isHost ? `<label class="check war"><input type="checkbox" id="bombs" ${lobby.bombs ? 'checked' : ''}>Jets may carry nuclear bombs</label>` : `<div class="command"><span>Nuclear bombs for jets</span><b>${lobby.bombs ? 'On' : 'Off'}</b></div>`}
    ${!out ? '' : isHost ? `<label class="check war"><input type="checkbox" id="roam" ${lobby.roam ? 'checked' : ''}>Sunk players fly around freely until the round ends</label>` : `<div class="command"><span>Free camera for sunk players</span><b>${lobby.roam ? 'On' : 'Off'}</b></div>`}
    <div id="go-live"></div>${isHost ? '<p class="fine">You are hosting, so keep this tab open until the match ends.</p>' : ''}
    ${isHost ? `<button class="quiet" id="forget">Reset to defaults</button>` : ''}
    <button class="quiet" id="leave">Leave room</button>
    <details><summary>Controls and tips</summary>${GUIDE_BUTTON}${controlsHtml()}${TIPS}</details>
  </main>`);
  screen.querySelector('.lobby').dataset.key = key; screen.querySelector('.lobby details').open = open; screen.scrollTop = top; lobbyLive();
  onMap((map) => { keepMap(map); session.send({ t: 'map', map }); });
  onFloor((layout) => { keepFloor(layout); session.send({ t: 'layout', layout }); });
  onMix(settings, custom?.off, () => { save(); session.send({ t: 'hatches', hyper: settings.hyper }); lobbyLive(); });
  onPod(settings, custom, () => { save(); session.send({ t: 'launcher', pod: settings.pod }); lobbyLive(); });
  onRacks(lobby.limited && tubesUsed(custom), custom?.off, () => { session.send({ t: 'racks', racks: settings.racks }); lobbyLive(); });
  for (const b of screen.querySelectorAll('.limit input')) b.onchange = () => { const on = b.value === '1'; if (custom) settings.custom.limited = on; else settings.limited = on; save(); session.send({ t: 'limit', on }); };
  for (const b of screen.querySelectorAll('.kind input')) b.onchange = () => { settings.kind = b.value ? 'custom' : 'standard'; save(); session.send({ t: 'rules', rules: b.value ? settings.custom : null }); };
  if ($('#edit')) $('#edit').onclick = () => creator('lobby');
  $('#copy').onclick = async (e) => { try { await navigator.clipboard.writeText(url); e.target.textContent = 'Link copied'; } catch { prompt('Copy this link', url); } };
  for (const b of screen.querySelectorAll('[data-n]')) b.onclick = () => { settings.wins = Number(b.dataset.n); save(); session.send({ t: 'wins', n: settings.wins }); };
  if ($('#forget')) $('#forget').onclick = () => { forget(settings); save(); for (const o of packing(settings)) session.send(o); for (const o of orders(settings)) session.send(o); delete screen.querySelector('.lobby').dataset.key; lobbyScreen(); };
  if ($('#war')) $('#war').onchange = (e) => { settings.war = e.target.checked; save(); session.send({ t: 'war', on: settings.war }); };
  if ($('#carrier')) $('#carrier').onchange = (e) => { settings.carrier = e.target.checked; save(); session.send({ t: 'carrier', on: settings.carrier }); };
  if ($('#bombs')) $('#bombs').onchange = (e) => { settings.bombs = e.target.checked; save(); session.send({ t: 'bombs', on: settings.bombs }); };
  if ($('#roam')) $('#roam').onchange = (e) => { settings.roam = e.target.checked; save(); session.send({ t: 'roam', on: settings.roam }); };
  for (const b of screen.querySelectorAll('.role input')) b.onchange = () => session.send({ t: 'watch', on: b.value === '1' });
  $('#leave').onclick = leave;
}

function pauseScreen() {
  paused = true;
  play.keys.clear();
  show(`<main class="menu pause">
    <h2>${round?.watched ? 'You are watching' : round?.custom && round.practice && !session?.alone ? 'Custom match' : round?.practice ? 'Practice' : 'The match is still running'}</h2>
    <button class="primary" id="resume">${round?.watched ? 'Back to the match' : 'Back to the helm'}</button>
    <div class="settings">
      <label>Volume<input type="range" id="vol" min="0" max="1" step="0.05" value="${settings.volume}"></label>
      <label>Mouse speed<input type="range" id="sens" min="0.3" max="2.5" step="0.1" value="${settings.sensitivity}"></label>
      ${round?.watched ? '<div hidden>' : ''}<label class="check"><input type="checkbox" id="auto" ${settings.auto ? 'checked' : ''}>Fire anti-missile missiles automatically</label>
      <label class="check"><input type="checkbox" id="autosam" ${settings.autoSam ? 'checked' : ''}>Fire surface-to-air missiles automatically</label>${round?.watched ? '</div>' : ''}
      <label>Graphics<select id="qual">${['low', 'medium', 'high'].map((q) => `<option ${q === settings.quality ? 'selected' : ''} value="${q}">${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></label>
    </div>
    ${GUIDE_BUTTON}${watch.on || eyes.id ? controlsHtml(WATCHKEYS) : ''}${round?.watched ? '' : controlsHtml() + TIPS}
    ${session?.isHost && !session.alone && round?.practice ? '<button class="wide" id="end">End the match and go back to the room</button>' : ''}
    ${troubleHtml()}<button class="quiet" id="leave">${session?.isHost && !session.alone && !round?.practice ? 'Leave and end the match for everyone' : 'Leave'}</button>
  </main>`, 'over');
  $('#resume').onclick = resume;
  if ($('#end')) $('#end').onclick = () => session.send({ t: 'end' });
  $('#vol').oninput = (e) => { settings.volume = Number(e.target.value); sound.setVolume(settings.volume); save(); };
  $('#sens').oninput = (e) => { settings.sensitivity = Number(e.target.value); save(); };
  $('#auto').onchange = (e) => { settings.auto = e.target.checked; save(); };
  $('#autosam').onchange = (e) => { settings.autoSam = e.target.checked; save(); };
  $('#qual').onchange = (e) => { settings.quality = e.target.value; stage.setQuality(settings.quality); save(); };
  $('#leave').onclick = leave;
}
function resume() { paused = false; show(''); sound.start(); lockPointer(); }
// For a second after Escape the browser refuses, so it asks once more
function lockPointer(again = true) { const p = view.requestPointerLock?.(); p?.catch?.(() => { if (again) setTimeout(() => { if (playing() && !cursorFree && !document.pointerLockElement) lockPointer(false); }, 1300); }); }

function leavePlay() {
  closeEyes(); round = null; paused = false; watch?.stop();
  hudEl.hidden = true;
  hud?.clearOverlay();
  rideDrone(false); if (hud?.bigMap) hud.toggleMap();
  play.contacts.clear(); play.keys.clear(); play.banner = play.chase = play.kill = null;
  interp.reset(); stage?.clear();
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---- messages from the host --------------------------------------------------
function onMessage(m) {
  switch (m.t) {
    case 'joined':
      closeEyes(); selfId = meId = m.id;
      if (!session.isHost) sessionStorage.setItem('seat', JSON.stringify({ code: m.code, token: m.token }));
      if (m.code) history.replaceState(null, '', session.isHost ? location.pathname : `?room=${m.code}`);
      break;
    case 'lobby':
      noteReady(lobby, m);
      lobby = m; floors.ready(m.map, m.layout);
      if (m.phase === 'lobby' && !session.told) { session.told = true; for (const o of packing(settings)) session.send(o); if (session.isHost && !session.alone) for (const o of orders(settings)) session.send(o); }
      if (session.alone) { if (m.phase === 'lobby') { if (!session.started) startAlone(); else if (result) againScreen(); } } else if (m.phase === 'lobby' && creating !== 'lobby') lobbyScreen();
      if (round) refreshRoster();
      break;
    case 'round': startRound(m); break;
    case 'eyes': turning = m; break; // the snapshot that comes next is what they see
    case 'look': eyes.told(m); break;
    case 'shown': session.shown = m.on ? createTeller((o) => session.send(o)) : null; break;
    case 'watching': if (round) hud.note(`${esc(m.name)} is watching the match`, 'feed', 9000); break;
    case 's':
      if (!round) break;
      if (turning) { const to = turning.id; turning = null; seeAs(to, m); }
      if (m.me) unpackStock(m.me); interp.push(m, performance.now() / 1000);
      if (play.fresh && m.me) { play.fresh = false; stage.view.side = 0; stage.view.yaw = m.me.h; play.thr = m.me.thr; }
      if (!round.watched || eyes.id) noteContacts(m); if (!round.watched && !eyes.id) planFollow(m.now);
      break;
    case 'ev': if (round) onEvent(m.ev); break;
    case 'roundEnd': {
      if (!round) break;
      round.players = [...seated(m.players), ...round.targets.map((t) => { if (!t.score) t.score = 0; if (t.id === m.winner) t.score++; return t; })];
      refreshRoster();
      const w = round.players.find((p) => p.id === m.winner), side = m.winner === 'players' || m.winner === 'bots'; round.botWins = m.botWins;
      play.banner = { title: side ? (m.winner === 'bots' ? `The ${round.watched ? 'computer’s' : 'enemy'} submarines win the round` : round.watched ? 'The players win the round' : round.players.length - round.targets.length > 1 ? 'Your side wins the round' : 'You win the round') : !w ? 'Nobody wins the round' : w.id === selfId ? 'You win the round' : `${w.name} wins the round`, text: m.reason === 'time' ? (m.winner ? 'Time ran out. The strongest hull takes it.' : 'Time ran out.') : m.final ? 'That decides the match.' : 'Next round starts shortly.', until: Infinity };
      if (w?.id === selfId || (m.winner === 'players' && !round.watched)) sound.good();
      break;
    }
    case 'matchEnd':
      const bots = (m.targets ?? []).map((t) => ({ ...t, bot: true })), all = [...seated(m.players), ...(round?.ffa ? bots : [])];
      result = m.broken ? { broken: true, watched: round?.watched } : m.practice ? null : { watched: round?.watched, winner: m.winner, name: all.find((p) => p.id === m.winner)?.name, players: all.sort((a, b) => b.score - a.score || (b.kills ?? 0) - (a.kills ?? 0)) };
      leavePlay();
      break;
    case 'err': { const text = m.m; session?.close(); session = null; sessionStorage.removeItem('seat'); menu(text); break; }
    default:
  }
}

// The match is on another map than the last one
function useMap(map, layout) { if (terrain.use(map, layout)) { stage.newMap(); hud.newMap(); berth(); } }
function startRound(m) {
  guide.close(); closeEyes();
  const first = !round; soon.length = 0; drawn = -1e9;
  rideDrone(false); if (hud.bigMap) hud.toggleMap();
  round = { ...m, players: [...seated(m.players), ...m.targets], watched: m.players.some((p) => p.id === meId && p.watch) };
  if (m.loadout) round.off = [...(m.off ?? []), ...emptyOf(m.loadout), ...(m.loadout.icbm === 0 ? ['surface'] : []), ...(m.loadout.deep === 0 ? ['deep'] : [])]; // what nobody carries is not on the bar either
  hud.bar(round.off ?? []); hud.toggleDeck(topView); hud.plan = freshPlan();
  result = null;
  useMap(m.map, m.layout); interp.reset(); stage.clear();
  Object.assign(play, { lock: null, suggest: null, chase: null, kill: null, scan: null, contacts: new Map(), lines: new Map(), names: new Map(), heardAt: new Map(), sunk: new Set(), dead: 0, watch: 0, sent: '', banner: null, fresh: true, thr: 2, skipped: 0, spy: 0, dthr: null, ready: 9 }); // numbers of torpedoes and drones start again from 1
  if (!round.watched || first) watch.stop(); if (round.watched) watch.start();
  hudEl.hidden = false;
  hud.clearNotes(); hud.resize();
  refreshRoster();
  if (first) { show(''); paused = false; if (!document.pointerLockElement) lockPointer(); }
}
const refreshRoster = () => hud.setRoster(round.practice && !round.watched ? [] : [...((lobby?.players && seated(lobby.players))?.map((p) => ({ ...p, ...round.players.find((q) => q.id === p.id), online: p.online })) ?? round.players.filter((p) => !round.targets.includes(p))), ...round.targets.map((t) => ({ ...t, online: true, ...(!round.ffa && !round.practice && { score: round.botWins ?? 0 }) }))], selfId, round.practice ? 0 : round.wins, play.sunk);
const who = (id) => { if (String(id).startsWith('carrier')) return '<b style="color:#c3ccd2">The aircraft carrier</b>'; if (String(id).startsWith(WARSHIP.id)) return '<b style="color:#c3ccd2">The destroyer</b>'; const p = round.players.find((q) => q.id === id); return p ? `<b style="color:${p.color}">${id === selfId ? 'You' : esc(p.name)}</b>` : 'Someone'; };

// Players on one side against the computer's submarines
const allied = (id) => id !== meId && !round.ffa && round.targets.length > 0 && round.players.some((p) => p.id === id) && !round.targets.some((t) => t.id === id);

// Bearings on a sound, kept for a while so that you can see where lines taken from different places cross. If they
// cross at a good angle, that also gives an estimate of the place, which gets worse as the lines get older.
const LINES = { apart: 90, wait: 12, keep: 75, after: 15, most: 6 };
function plot(c, now) {
  if (!play.names.has(c.k)) play.names.set(c.k, play.names.size + 1);
  if (!play.lines.has(c.k)) play.lines.set(c.k, { live: null, old: [], seen: now });
  const l = play.lines.get(c.k), was = l.live; l.seen = now;
  if (!was || was.b !== c.b || was.ox !== c.ox || was.oz !== c.oz) {
    const last = l.old.at(-1);
    if (was && (!last || Math.hypot(was.ox - last.ox, was.oz - last.oz) > LINES.apart || was.t - last.t > LINES.wait)) l.old.push(was);
    if (l.old.length > LINES.most) l.old.shift();
    l.live = { b: c.b, w: c.w, n: c.n, ox: c.ox, oz: c.oz, t: now };
  }
  l.old = l.old.filter((q) => now - q.t < LINES.keep);
  l.fix = null;
  const a = l.live;
  for (const q of l.old) {
    const turn = Math.sin(q.b - a.b), dx = q.ox - a.ox, dz = q.oz - a.oz;
    if (Math.abs(turn) < 0.12) continue; // nearly the same line: it says nothing about the distance
    const far = (dx * Math.cos(q.b) + dz * Math.sin(q.b)) / -turn, back = (dx * Math.cos(a.b) + dz * Math.sin(a.b)) / -turn;
    if (far < 60 || back < 60 || far > 4000) continue;
    const err = Math.max(60, (far * a.w + back * q.w) * 0.6 / Math.abs(turn) + (a.t - q.t) * 4);
    if (err < Math.min(far * 0.7, l.fix?.err ?? 600)) l.fix = { x: a.ox + Math.sin(a.b) * far, z: a.oz - Math.cos(a.b) * far, err };
  }
  return l.fix;
}

const SORTS = { whale: 'Whale', ship: 'Cargo ship', war: 'Destroyer', carrier: 'Aircraft carrier' }, isNavy = (k) => k === 'war' || k === 'carrier';
// Remember where contacts were last heard, for a while after they fade
function noteContacts(m) {
  const now = m.now, live = new Set(), locked = play.contacts.get(play.lock);
  for (const c of m.c) {
    if (c.l === 2 && !c.alive) continue;
    const old = play.contacts.get(c.k);
    const quietly = c.id || now - (play.heardAt.get(c.k) ?? -99) < 60; play.heardAt.set(c.k, now); // a whale that calls again is not news
    if (!old || old.lost) { if (m.me?.alive && now > 0 && !quietly) sound.contact(); }
    if (c.id) { play.contacts.set(c.k, { ...c, calm: true, war: isNavy(c.id), seen: now, lost: false, name: SORTS[c.id] }); play.lines.delete(c.k); live.add(c.k); if (play.lock === c.k) play.lock = null; continue; }
    const heard = c.l === 1 && !c.sat && m.me?.alive;
    play.contacts.set(c.k, { ...c, seen: now, lost: false, ...(heard ? { fix: plot(c, now), name: `Contact ${play.names.get(c.k)}` } : {}), ...(allied(c.k) && { calm: true, friend: true, name: round.players.find((p) => p.id === c.k).name }) });
    live.add(c.k); if (c.sl && play.lock === c.k) play.lock = null; // it lies in the port, where nobody can aim at it
  }
  // Enemy mines whose exact place you know can be targeted like a submarine
  if (m.me?.alive) for (const q of m.mn) if (q.l === 2 && !q.o) { const k = `m${q.i}`; play.contacts.set(k, { k, mine: true, l: 2, x: q.x, y: q.y, z: q.z, h: 0, v: 0, hull: 100, seen: now, lost: false }); live.add(k); }
  if (m.me?.alive) for (const q of m.by) if (!q.o && q.y > -3) { const k = `b${q.i}`; play.contacts.set(k, { k, mine: true, buoy: true, l: 2, x: q.x, y: q.y, z: q.z, h: 0, v: 0, hull: 100, seen: now, lost: false }); live.add(k); }
  // So can a cargo ship, once you know it for what it is
  const ships = m.me?.alive ? m.tr.filter((q) => q.k && q.n && q.y > -14) : [];
  for (const q of ships) {
    const k = `f${q.i}`; play.contacts.set(k, { k, ship: true, war: !!q.w, cl: q.cl, l: 2, x: q.x, y: q.y - 6, z: q.z, h: q.h, v: q.v, hull: q.hl, seen: now, lost: false }); live.add(k);
    for (const c of m.c) if (c.id === (q.cl ? 'carrier' : q.w ? 'war' : 'ship') && Math.abs(wrapAngle((c.b ?? 0) - bearingTo(m.me.x, m.me.z, q.x, q.z))) < 0.35) { play.contacts.delete(c.k); live.add(c.k); } // the sound of the same ship
  }
  for (const [k, c] of play.contacts) if (!live.has(k)) { if (c.mine || c.ship || c.l === 1 || now - c.seen > (c.dr ? 60 : 25) || play.sunk.has(k)) play.contacts.delete(k); else c.lost = true; }
  for (const [k, l] of play.lines) if (now - l.seen > LINES.after) play.lines.delete(k); else if (now - l.seen > 0.5) l.over = true; else l.over = false;
  if (play.lock && !play.contacts.has(play.lock)) {
    // An unknown contact gets a new name once it is identified, so carry the lock across
    const same = locked && [...play.contacts.values()].find((c) => c.k !== play.lock && !c.lost && !c.mine && !c.ship && !locked.ship && (locked.b !== undefined || c.b !== undefined ? m.me && Math.abs(wrapAngle(bearingTo(m.me.x, m.me.z, c.x, c.z) - bearingTo(m.me.x, m.me.z, locked.x, locked.z))) < 0.2 : Math.hypot(c.x - locked.x, c.z - locked.z) < 350));
    play.lock = same?.k ?? null;
  }
  suggestTarget(m.me);
}

// Suggest the easiest detected target: near, identified, ahead of the bow and already damaged.
// Only contacts the sonar or a satellite has found are ever in this list.
function suggestTarget(me) {
  if (!me?.alive) { play.suggest = null; return; }
  const score = (c) => Math.hypot(c.x - me.x, c.z - me.z) / 1000 + (c.l === 1 ? 3 : 0) + (c.mine ? 6 : 0) + (c.buoy ? 6 : 0) + (c.war ? 1.2 : 0) + Math.abs(wrapAngle(bearingTo(me.x, me.z, c.x, c.z) - me.h)) * 0.2 - (c.l === 2 ? (100 - c.hull) * 0.009 : 0);
  let best = null, low = Infinity;
  for (const c of play.contacts.values()) {
    if (c.lost || c.calm || c.sl || (c.ship && (!c.war || c.hull <= 0))) continue;
    const s = score(c) - (c.k === play.suggest ? 0.25 : 0); // do not flicker between two equal targets
    if (s < low) { low = s; best = c.k; }
  }
  play.suggest = best;
}
const boatName = (e) => (e.cl ? 'aircraft carrier' : e.w ? 'destroyer' : 'cargo ship');
const contactName = (c) => (c.buoy ? 'radio buoy' : c.mine ? 'mine' : c.ship ? (c.cl ? 'aircraft carrier' : c.war ? 'destroyer' : 'cargo ship') : c.l === 1 ? (c.rd ? 'radar contact' : c.sat ? 'satellite contact' : 'unknown sound') : round.players.find((p) => p.id === c.k)?.name ?? 'contact');
function lockSuggested() {
  if (play.lock && (play.lock === play.suggest || !play.suggest)) { play.lock = null; sound.click(); return; } // free aim again
  const me = interp.latest?.me, ship = !play.suggest && me && [...play.contacts.values()].find((c) => c.ship && Math.abs(wrapAngle(bearingTo(me.x, me.z, c.x, c.z) - stage.view.yaw)) < 0.12);
  if (!play.suggest && !ship) { refuse('No target detected'); return; }
  play.lock = play.suggest ?? ship.k; sound.contact();
}

// X takes the target you are looking at. Pressed again without looking elsewhere it steps on through everything whose
// place or direction you know: submarines and destroyers first, then buoys and mines, then merchant ships. Shift steps back
function switchTarget() {
  const me = interp.latest?.me, list = [...play.contacts.values()].filter((c) => !c.calm && !c.sl && !(c.ship && c.hull <= 0));
  if (!me?.alive || !list.length) { refuse('No target detected'); return; }
  const way = (c) => bearingTo(me.x, me.z, c.x, c.z), off = (c) => Math.abs(wrapAngle(way(c) - stage.view.yaw)), kind = (c) => (c.mine ? 1 : c.ship && !c.war ? 2 : 0);
  const v = stage.view, looked = !play.stepped || Math.abs(wrapAngle(v.yaw - play.stepped)) > 0.06; play.stepped = v.yaw;
  const seen = looked && list.filter((c) => off(c) < 0.12).sort((a, b) => off(a) - off(b))[0];
  if (seen && seen.k !== play.lock) { takeTarget(seen); return; }
  list.sort((a, b) => kind(a) - kind(b) || wrapAngle(way(a)) - wrapAngle(way(b)));
  const k = list.findIndex((c) => c.k === play.lock), by = play.keys.has('ShiftLeft') || play.keys.has('ShiftRight') ? -1 : 1;
  if (k >= 0 && list.length === 1) { refuse('No other target detected'); return; }
  takeTarget(list[k < 0 ? (by > 0 ? 0 : list.length - 1) : (k + by + list.length) % list.length]);
}
function takeTarget(c) {
  play.lock = c.k; sound.click();
  const me = interp.latest.me, name = contactName(c); hud.r.ribbons.querySelector('.target')?.remove();
  hud.note(`Target: ${esc(c.l === 1 ? c.name ?? name : name)}<small>${c.b === undefined || c.fix ? `${km(Math.hypot((c.fix ?? c).x - me.x, (c.fix ?? c).z - me.z))}, bearing` : 'Bearing'} ${bearingText(c)}</small>`, 'ribbons', 2200, 'target');
}
// On the large map a click on something you know of locks onto it
function pickOnMap() { const best = knownOnMap(); if (best) takeTarget(best); }
// The target under the pointer on the map whose place is known
function knownOnMap() {
  const me = interp.latest?.me, reach = hud.metres(16), { x, z } = hud.mapAt; let best = null, near = reach;
  if (me?.alive) for (const c of play.contacts.values()) { const p = c.fix ?? c; if (c.calm || (c.b !== undefined && !c.fix)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < near) { near = d; best = c; } }
  return best;
}
const ONE = { torpedo: 'torpedo', tomahawk: 'Tomahawk', needle: 'Needle', nuketorp: 'nuclear torpedo' };
const KINDS = { torpedo: 'torpedoes', tomahawk: 'Tomahawks', needle: 'Needles', nuketorp: 'nuclear torpedoes' };
// Where to aim so that a torpedo and the target meet
function intercept(me, c) {
  const N = torpedoOf(me.ld);
  let x = c.x, z = c.z, time = 0;
  if (N === NUKETORP) { // a boat can be as fast as it is, so this one is worked out exactly: where both arrive together, if there is such a place
    const u = N.speed - 1, vx = Math.sin(c.h) * c.v, vz = -Math.cos(c.h) * c.v, px = c.x - me.x, pz = c.z - me.z, a = u * u - vx * vx - vz * vz, b = px * vx + pz * vz, q = b * b + a * (px * px + pz * pz);
    time = q < 0 ? 1e9 : Math.abs(a) < 1e-6 ? (b < 0 ? -(px * px + pz * pz) / (2 * b) : 1e9) : Math.min(...[(b + Math.sqrt(q)) / a, (b - Math.sqrt(q)) / a].filter((t) => t > 0), 1e9); x += vx * time; z += vz * time;
  } else  for (let i = 0; i < 4; i++) { const d = Math.hypot(x - me.x, z - me.z); time = N === NEEDLE ? needleTime(d, wrapAngle(bearingTo(me.x, me.z, x, z) - me.h)) : d / (N.speed - 3); x = c.x + Math.sin(c.h) * c.v * time; z = c.z - Math.cos(c.h) * c.v * time; }
  return time < N.life ? { x, y: c.y, z, hdg: bearingTo(me.x, me.z, x, z) } : null;
}

// Why a decoy did not work, from what its owner did
const IGNORED = {
  late: 'Decoy ignored: dropped too late<small>The torpedo was already close</small>', loud: 'Decoy ignored: you were too loud<small>Slow down before you drop it</small>',
  straight: 'Decoy ignored: you kept straight on<small>Turn away as you drop it</small>', view: 'Decoy missed: the torpedo was not facing it',
  rock: 'Decoy missed: rock hid it from the torpedo', luck: 'Decoy ignored: just bad luck<small>You used it well</small>',
};
const bearingText = (e) => { const me = interp.latest?.me; return me ? String(Math.round((bearingTo(me.x, me.z, e.x, e.z) * 180) / Math.PI + 360) % 360).padStart(3, '0') : ''; };
const NAMES = { engine: 'engine', sonar: 'sonar', tubes: 'torpedo tubes', rudder: 'steering' };
const CAUSES = { 'command room': 'the flooding of the command room', torpedo: 'a torpedo', missile: 'a missile', icbm: 'an SLBM', deep: 'a deep SLBM', nuketorp: 'a nuclear torpedo', hellfire: 'a Hellfire missile', rocket: 'an explosive canister', podgun: 'a close-in gun', gun: 'a naval gun', tide: 'a tidal wave', shock: 'the shockwave of a nuclear blast', orbital: 'the orbital ship', mine: 'a mine', jetmissile: 'an anti-ship missile', bomb: 'a bomb', sdb: 'a small bomb', cannon: 'a jet\'s gun', doorgun: 'a helicopter\'s door gun', jetnuke: 'a nuclear bomb', flooding: 'flooding', collision: 'a collision', grounding: 'running aground', 'crush depth': 'diving too deep', abandoned: 'leaving the match' };
// White all over for a moment. With several blasts at once a weaker flash never cuts a stronger one short
let dazzled = null;
function dazzle(k) {
  if (dazzled?.playState === 'running' && Number(getComputedStyle(flashEl).opacity) >= k) return;
  dazzled?.cancel(); dazzled = flashEl.animate([{ opacity: k }, { opacity: k * 0.85, offset: 0.08 }, { opacity: 0 }], { duration: 900 + 1500 * k, easing: 'ease-out' });
}
const firedBy = (e) => ({ ...e, own: e.own === meId ? 'me' : `s${e.own}` }); // the name the stage has for that boat
// What happens to aircraft waits here until they are drawn where it happened
let drawn = -1e9; const soon = [];
function ripe() { for (let i = 0; i < soon.length; i++) if (soon[i].due <= drawn) onEvent(soon.splice(i--, 1)[0]); }
// A spectator hears and sees all that happens, but what is written for a captain is not for them: they get news of their own (watch.js)
let hushed = false;
for (const k of ['good', 'denied', 'contact', 'alarm', 'report', 'click', 'blowFar', 'plunge']) { const f = sound[k]; sound[k] = (...a) => { if (!hushed) f.apply(sound, a); }; }
function onEvent(e) {
  if (e.due > drawn && !document.hidden) { soon.push(e); return; }
  if (e.hy && e.due === undefined && (e.e === 'boom' || e.e === 'splash')) { const then = round; setTimeout(() => { if (round === then) onEvent({ ...e, hy: 0 }); }, DELAY * 1000); return; } // everything that flies is drawn a moment late, and in that moment a hypersonic goes more than a hundred metres
  if (!round.watched || eyes.id) { happen(e); return; }
  hushed = hud.hush = true; try { happen(e.e === 'ping' ? { ...e, e: 'pinged' } : e); } finally { hushed = hud.hush = false; }
  watch.tell(e, who);
}
function happen(e) {
  const fx = stage.effects;
  const mine = e.own === meId;
  if (deckEvent(e, { sound, hud })) return; // decknews.js
  if (jetEvent(e, mine, { stage, sound, hud, refuse, who, meId, bearingText, why: JETWHY, latest: interp.latest })) return; // jetnews.js
  if (!(e = stage.aboard(e))) return;
  if (carrierEvent(e, mine, { stage, sound, hud, who })) return; // carriernews.js
  switch (e.e) {
    case 'boom': {
      if (e.k === 'deep') { // the flash and the push at once, the crash of the bubble falling in later
        stage.nuclear(e); const big = e.s ?? 1; // a nuclear torpedo's is smaller
        const c = stage.camera.position, d = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z), jolt = (k) => { stage.shake = Math.max(stage.shake, clamp(1.9 - d / (700 * big), 0.2 * big, 1.8) * k); }, p = sound.at(e.x, e.y, e.z, 4200 * Math.sqrt(big)), then = round;
        sound.nuclear(p, d, big); jolt(1); setTimeout(() => { if (round === then) { sound.implode(sound.at(e.x, e.y, e.z, 2600 * big)); jolt(0.7); } }, (stage.deepNuke.of(e)?.fallen ?? stage.deepNuke.fallen) * 1000 + Math.min(1500, d / 1.5));
        break;
      }
      if (e.k === 'orbital') { // light first, then the shock front goes out over the sea
        stage.orbital.strike(e.x, e.y, e.z);
        const c = stage.camera.position, d = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z), wait = Math.min(5, d / ORBITAL.shock), then = round, k = c.y < 0 ? clamp(1 + c.y / 220, 0.1, 1) * 0.8 : 1;
        flashEl.animate([{ opacity: k, background: '#fff' }, { opacity: k * 0.9, background: '#fff3d0', offset: 0.1 }, { opacity: k * 0.35, background: '#ffc35a', offset: 0.45 }, { opacity: 0, background: '#ff9a30' }], { duration: 3200, easing: 'ease-out' });
        sound.orbitBlast(sound.at(e.x, e.y, e.z, 5200), wait); stage.shake = Math.max(stage.shake, 0.3);
        setTimeout(() => { if (round === then) stage.shake = Math.max(stage.shake, clamp(2.4 - d / 1300, 0.35, 2.3)); }, wait * 1000);
        break;
      }
      if (e.k === 'wreck') { // the orbital ship meets the sea. The picture of it is worked out from the snapshots
        stage.orbital.crash(e.x, e.z); const c = stage.camera.position, d = Math.hypot(c.x - e.x, c.y, c.z - e.z), wait = Math.min(5, d / ORBITAL.shock), then = round, k = c.y < 0 ? clamp(1 + c.y / 220, 0.1, 1) * 0.6 : 0.8;
        flashEl.animate([{ opacity: k, background: '#fff' }, { opacity: k * 0.35, background: '#ffc35a', offset: 0.35 }, { opacity: 0, background: '#ff9a30' }], { duration: 2400, easing: 'ease-out' });
        sound.orbitBlast(sound.at(e.x, 0, e.z, 4400), wait); setTimeout(() => { if (round === then) stage.shake = Math.max(stage.shake, clamp(1.9 - d / 1100, 0.25, 1.8)); }, wait * 1000);
        break;
      }
      if (e.k === 'nuclear') {
        stage.nuclear(e);
        const c = stage.camera.position, d = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z), k = clamp(1.25 - d / 4500, 0.2, 1) * (c.y < 0 ? clamp(1 + c.y / 160, 0, 1) * 0.75 : 1);
        dazzle(k);
        sound.nuclear(sound.at(e.x, e.y, e.z, 4200), d); stage.shake = Math.max(stage.shake, clamp(2 - d / 1100, 0.25, 1.9));
        break;
      }
      fx.explosion(e.x, e.y, e.z, e.k, e); if (e.y < -4) stage.silt.burst(e.x, e.y, e.z, e.k === 'land' ? 0.8 : 1);
      if (e.k === 'intercept' || e.k === 'puff') { if (e.k === 'intercept') stage.shotDown(e); sound.airburst(sound.at(e.x, e.y, e.z, 2200), e.k === 'puff' ? 0.4 : 1); break; }
      const at = sound.at(e.x, e.y, e.z), n = at.near;
      sound.boom(at, e.k === 'missile' || e.k === 'land' ? 1.1 : 1);
      if (n > 0.6) stage.shake = Math.max(stage.shake, (n - 0.6) * 2.2);
      break;
    }
    case 'orbitHunt': sound.orbitLock(true); hud.note(`The orbital ship has seen your missile doors<small>It is coming over you to search. Dive below ${ORBITAL.sees} m once you have launched</small>`, 'ribbons', 7000, 'bad'); break;
    case 'planOn': sound.report(); hud.note(`Strike under way<small>Stay above ${ICBM.abort} m. Going deeper ends it</small>`, 'ribbons', 5000, 'warn'); break;
    case 'planEnd': planOver(e); break;
    case 'orbitHear': hud.note(`The orbital ship can hear you<small>Slow down or go below ${ORBITAL.ear} m. It only knows roughly where you are</small>`, 'ribbons', 5000, 'warn'); break;
    case 'orbitGuard': { const then = round; sound.dart(sound.at(e.x, e.y, e.z, 5000)); setTimeout(() => { if (round === then) sound.airburst(sound.at(e.x, e.y, e.z, 5200), 0.7); }, e.in * 1000); break; }
    case 'orbitSaved': hud.note(`The orbital ship shot down ${e.k === 'hyper' ? (mine ? 'your hypersonic missile' : 'a hypersonic missile') : e.k === 'jet' ? (mine ? 'your jet\'s missile' : 'a jet\'s missile') : mine ? 'your SLBM' : 'an SLBM'}`, mine ? 'ribbons' : 'feed', 6000, mine ? 'bad' : ''); break;
    case 'orbitHit': sound.nuclear(sound.at(e.x, e.y, e.z, 6000), 2600); if (mine) sound.good(); hud.note(`${mine ? 'You hit the orbital ship' : 'The orbital ship has been hit'}<small>It is coming down</small>`, 'ribbons', 7000, 'good'); break;
    case 'orbitBlind': sound.airburst(sound.at(e.x, e.y, e.z, 6500), 1); sound.boom(sound.at(e.x, e.y, e.z, 6000), 1.2); if (mine) sound.good(); hud.note(`${mine ? 'You hit the orbital ship' : `${who(e.own)} hit the orbital ship`}<small>It can't scan for ${ORBITAL.blind} seconds</small>`, 'ribbons', 6000, 'good'); break;
    case 'orbitBack': hud.note('The orbital ship can scan again', 'ribbons', 4000, 'warn'); break;
    case 'orbitLock': sound.orbitLock(e.you); hud.note(e.you ? 'The orbital ship has acquired <b>you</b> as its target' : 'The orbital ship has acquired a target', 'ribbons', 6000, e.you ? 'bad' : 'warn'); break;
    case 'scan': sound.drone(); if (!e.sent && interp.latest?.me?.alive) rideDrone(true); break;
    case 'scanNo': refuse('No room to launch the SeaScan: terrain ahead'); break;
    case 'scanSaw': sound.contact(); hud.note(`SeaScan has found ${who(e.k)}`, 'ribbons', 4500, 'good'); break;
    case 'scanMine': sound.contact(); hud.note('SeaScan has found a mine', 'ribbons', 4000, 'good'); break;
    case 'scanEnd':
      if (e.why === 'wrecked') sound.scrap(sound.at(e.x, e.y, e.z));
      if (e.why !== 'flat') { fx.burst('bubble', 120, e.x, e.y, e.z, 9, 0.7, 3, { up: 3, alpha: 0.7, spread: 2 }); fx.burst('soot', 8, e.x, e.y, e.z, 5, 2, 2, { growth: 1.6, alpha: 0.3 }); }
      if (mine) { rideDrone(false); if (interp.latest?.me?.alive) hud.note({ flat: 'SeaScan battery is flat', wrecked: 'SeaScan destroyed' }[e.why] ?? 'SeaScan lost', 'ribbons', 4000, e.why === 'flat' ? '' : 'bad'); }
      break;
    case 'mine': sound.mine(); if (!play.mined) { play.mined = true; hud.note('Mine away. Press V to look at it', 'feed', 6000); } break;
    case 'minePing': stage.minePing(e); sound.minePing(true); hud.note('A mine has found an enemy', 'ribbons', 3500, 'good'); break;
    case 'minePinged': fx.ping(e.x, e.y, e.z, false, 650); sound.minePing(false, sound.at(e.x, e.y, e.z)); hud.note(e.n === 1 ? 'Pinged by a mine. Its rough position is marked' : e.n === 2 ? 'Pinged again. The mine is located, and you can target it' : 'Pinged by a mine again', 'feed', 7000, 'warn'); break;
    case 'mineEnd': sound.scrap(sound.at(e.x, e.y, e.z)); fx.burst('bubble', 60, e.x, e.y, e.z, 7, 0.5, 3, { up: 3, alpha: 0.7, spread: 1 }); hud.note(mine ? 'One of your mines was destroyed' : 'Mine destroyed', 'ribbons', 4000, mine ? 'bad' : 'good'); break;
    case 'splash': fx.splash(e.x, e.z, e.s ? 0.26 : 0.45); break;
    case 'breach': fx.breach(e.x, e.z, e.s); if (!e.s) sound.breach(sound.at(e.x, 0, e.z)); break;
    case 'launch':
      if (mine) sound.torpedo(e.nk); else if (round.watched) sound.launch(sound.at(e.x, -60, e.z, 2200), e.nk);
      else { const me = interp.latest?.me; if (me?.alive) { sound.launch(sound.at(e.x, me.y, e.z, e.nk ? 4000 : 2200), e.nk); hud.note(`${e.nk ? 'Heavy launch heard. It may be a nuclear torpedo' : 'Torpedo launch heard'}, bearing ${String(Math.round((bearingTo(me.x, me.z, e.x, e.z) * 180) / Math.PI + 360) % 360).padStart(3, '0')}`, 'feed', 6000, 'warn'); } }
      break;
    case 'missile': sound.eject(sound.at(e.x, -20, e.z)); if (!mine) hud.note(`${who(e.own)} launched a ${e.hy ? 'hypersonic missile' : 'missile'}`, 'feed', 7000, 'warn'); break;
    case 'load': sound.reload(); hud.note(e.was !== undefined ? `That was your last ${ONE[LOADS[e.was]]}<small>${e.k < 0 ? (round.practice ? `More in ${RACKS.restock} seconds` : 'Nothing left for the torpedo tubes') : `Loading ${KINDS[LOADS[e.k]]}`}</small>` : `Loading ${KINDS[LOADS[e.k]]}`, 'ribbons', 3500); break;
    case 'known': { const n = play.names.get(e.k); hud.note(n ? `Contact ${n} is ${{ ship: 'a cargo ship', war: 'a destroyer. It hunts you', carrier: 'an aircraft carrier' }[e.id] ?? 'a whale'}` : `${SORTS[e.id]} identified`, 'feed', 6000, isNavy(e.id) ? 'warn' : ''); break; }
    case 'shipHit': stage.shipHit(e); if (mine) { sound.good(); hud.note(`${e.k === 'hellfire' ? 'Hellfire hit' : e.k === 'rocket' ? 'Rocket hit' : e.k === 'missile' ? 'Missile hit' : e.k === 'icbm' ? 'Nuclear hit' : e.k === 'shock' ? 'Shockwave hit' : e.k === 'tide' ? 'Your wave broke' : e.k === 'nuketorp' ? 'Nuclear torpedo hit' : 'Torpedo hit'} on the ${boatName(e)}`, 'ribbons', 3000, 'good'); } break;
    case 'shipBreak': sound.breakup(sound.at(e.x, 0, e.z, 2600), 0.3); if (!play.sankAt || play.sankAt !== e.i) { play.sankAt = e.i; hud.note(`The ${boatName(e)} has broken in two`, 'feed', 6000); } break;
    case 'shipLost': { const q = interp.latest?.tr?.find((o) => o.i === e.i); if (q) { sound.breakup(sound.at(q.x, 0, q.z, 2600), 2.5); if (!e.w) stage.overboard(q.x, q.z, 8, 60, true); } if (e.own) hud.note(`${who(e.own)} sank ${e.cl ? 'the aircraft carrier' : e.w ? 'the destroyer' : 'a cargo ship'}`, 'feed', e.w ? 10000 : 6000); if (mine && e.w) { sound.good(); hud.note(e.cl ? 'Aircraft carrier sunk' : 'Destroyer sunk', 'ribbons', 6000, 'good big'); } break; }
    case 'shipSunk': sound.breakup(sound.at(e.x, -30, e.z, 2600), 0); if (!e.w) stage.overboard(e.x, e.z, 6, 50, true); break;
    case 'shipDown': sound.crunch(0.3 * sound.at(e.x, e.y, e.z, 1500).near); stage.effects.burst('cloud', 60, e.x, e.y + 4, e.z, 26, 11, 8, { growth: 1.4, up: 6, alpha: 0.4, spread: 50 }); break;
    case 'spout': stage.spout(e); sound.spout(sound.at(e.x, 0, e.z, 900)); break;
    case 'slap': stage.slap(e); sound.breach(sound.at(e.x, 0, e.z)); break;
    // The destroyer at work
    case 'warPing': fx.ping(e.x, e.y, e.z, false, 1700); sound.warPing(sound.at(e.x, e.y, e.z, 2600)); hud.note('Destroyer sonar. It is hunting near you', 'feed', 6000, 'warn'); break;
    case 'asroc': stage.warRocket(e); sound.salvo(sound.at(e.x, e.y, e.z, 2800)); hud.note('Destroyer fired a torpedo rocket', 'feed', 6000, 'warn'); break;
    case 'abm': stage.warRocket(e); sound.salvo(sound.at(e.x, e.y, e.z, 3500)); hud.note('Destroyer fired at the SLBM', 'feed', 6000, 'warn'); break;
    case 'abmMiss': hud.note('The destroyer missed the SLBM', 'feed', 6000, 'warn'); break;
    case 'abmHit': if (mine) { sound.denied(); hud.note('The destroyer shot down your SLBM', 'ribbons', 6000, 'bad'); } else sound.good(); hud.note(`The destroyer shot down ${mine ? 'your' : who(e.own) + '’s'} SLBM`, 'feed', 9000); break;
    case 'hawkUp': hud.note('The destroyer is sending up its helicopter', 'feed', 7000, 'warn'); break;
    case 'baits': sound.airburst(sound.at(e.x, 5, e.z, 1400), 0.3); break;
    case 'udav': stage.warSalvo(e); for (let k = 0; k < 5; k++) setTimeout(() => sound.salvo(sound.at(e.x, 8, e.z, 1800)), 750 + k * 150); break;
    case 'warTube': stage.warTube(e); break;
    case 'warDrop': if (!mine) hud.note(`Torpedo in the water, bearing ${bearingText(e)}`, 'feed', 6000, 'warn'); break;
    case 'gun': stage.warGun(e); sound.cannon(sound.at(e.x, e.y, e.z, 3000)); break;
    case 'shell': stage.warShell(e); if (e.h || e.y !== undefined) sound.airburst(sound.at(e.x, 0, e.z, 1600), 0.7); else sound.splash(sound.at(e.x, 0, e.z, 1200)); if (sound.at(e.x, 0, e.z, 260).near > 0.3) stage.shake = Math.max(stage.shake, 0.35); break;
    case 'guard': stage.warGuard(e); sound.gatling(sound.at(e.x, 0, e.z, 2600)); break;
    case 'guarded': hud.note(e.how === 'blast' ? 'An explosion wrecked your nuclear torpedo<small>It did not go off</small>' : e.k === 'missile' ? 'The destroyer shot down your missile' : { tow: 'Your torpedo went for the decoy the destroyer tows', bait: 'The destroyer’s noisemakers fooled your torpedo', rocket: 'The destroyer’s rockets destroyed your torpedo' }[e.how], 'ribbons', 5000, 'bad'); break;
    case 'whalePulse': stage.whalePulse(e); sound.whalePulse(sound.at(e.x, e.y, e.z, 2600)); break;
    case 'lit': stage.effects.burst('bubble', 90, e.x, e.y, e.z, 12, 1.4, 2.5, { up: 4, alpha: 0.8, spread: 2 }); sound.rocket(sound.at(e.x, e.y, e.z, 3500)); if (!mine) hud.note('Rocket torpedo in the water', 'feed', 6000, 'warn'); break;
    case 'wireCut': sound.click(); hud.note(`${e.end ? 'Guidance wire ran out' : 'Guidance wire snapped'}<small>Your torpedo carries on by itself, and decoys can fool it</small>`, 'ribbons', 4000, 'warn'); break;
    case 'arrayCut': sound.click(); hud.note(`Towed array cut loose<small>The next one is ready in ${ARRAY.spare / 60} minutes</small>`, 'ribbons', 4000, 'warn'); break;
    case 'surfaced': {
      const me = interp.latest?.me, own = e.own === meId;
      if (own) hud.note('Your Tomahawk is out of the water', 'ribbons', 3000, 'good'); else if (me?.alive) hud.note(`Tomahawk launched, bearing ${String(Math.round((bearingTo(me.x, me.z, e.x, e.z) * 180) / Math.PI + 360) % 360).padStart(3, '0')}`, 'feed', 7000, 'warn');
      break;
    }
    case 'seekerLock': sound.click(); hud.note(`Your ${e.k === 'm' ? 'cruise missile' : 'Tomahawk'} has locked on`, 'ribbons', 3500, 'good'); break;
    case 'capsuleLost': sound.denied(); hud.note('Your Tomahawk hit the ground on its way up', 'ribbons', 4000, 'bad'); break;
    case 'buoy': sound.mine(); hud.note('Radio buoy on its way up', 'ribbons', 3000, 'good'); break;
    case 'buoyUp': sound.report(); hud.note('Radio buoy working<small>0 calls the radar plane, J the helicopter</small>', 'ribbons', 5000, 'good'); break;
    case 'buoyEnd':
      if (e.why === 'hit') { sound.scrap(sound.at(e.x, e.y, e.z)); hud.note(mine ? 'Your radio buoy was destroyed<small>You have lost touch with your aircraft</small>' : 'Radio buoy destroyed', 'ribbons', 4500, mine ? 'bad' : 'good'); } else if (mine) { if (e.why !== 'flat') sound.denied(); hud.note(e.why === 'flat' ? 'Your radio buoy has run out of power' : `The cable to your radio buoy ${e.why === 'fast' ? 'broke. You went too fast' : e.why === 'drag' ? 'broke. You went too fast to drag it' : 'broke. The buoy caught on land'}<small>You have lost touch with your aircraft</small>`, 'ribbons', 4500, e.why === 'flat' ? '' : 'bad'); }
      break;
    case 'called': {
      const what = e.k === 'heli' ? 'helicopter' : 'radar plane';
      if (mine) { sound.report(); hud.note(e.k === 'heli' ? 'Helicopter on its way' : 'Radar plane on its way', 'ribbons', 3500, 'good'); } else if (interp.latest?.me?.alive) { sound.contact(); hud.note(`Radio signal: ${who(e.own)} called a ${what}. ${e.s ? `They are on the surface, bearing ${bearingText(e)}` : 'Their buoy is marked'}`, 'feed', 8000, 'warn'); }
      break;
    }
    case 'flyOn': sound.report(); hud.note('You have the helicopter<small>Keep your link: stay at periscope depth, or near your radio buoy</small>', 'ribbons', 4500, 'good'); break;
    case 'flyOff': { const w = WHY[e.why]; if (!w) break; if (w[2] === 'bad') sound.denied(); else sound.report(); hud.note(`${w[0]}<small>${w[1]}</small>`, 'ribbons', 5000, w[2]); break; }
    case 'onStation': sound.report(); hud.note(e.k === 'heli' ? 'Helicopter in position, lowering its sonar' : `Radar plane in position for ${AWACS.stay / 60} minutes`, 'ribbons', 3500, 'good'); break;
    case 'leaving': hud.note(e.k === 'heli' ? 'Your helicopter is heading home' : 'Your radar plane is heading home', 'ribbons', 3500); break;
    case 'rotor': sound.alarm(0.4); hud.note(`Helicopter overhead, bearing ${bearingText(e)}<small>Its sonar can find you. Move away, or lie still on the sea floor</small>`, 'ribbons', 5500, 'bad'); break;
    case 'dipPing': fx.ping(e.x, e.y, e.z, mine, HELI.reach); sound.minePing(mine, sound.at(e.x, e.y, e.z)); break;
    case 'dipFound': if (mine) { sound.contact(); hud.note('Your helicopter has found a submarine', 'ribbons', 3500, 'good'); } else { sound.alarm(0.8); hud.note('The helicopter has found you<small>A torpedo comes next. Get ready to dodge it</small>', 'ribbons', 5000, 'bad'); } break;
    case 'heliDrop': hud.note(mine ? 'Your helicopter dropped a torpedo. V follows it' : 'Helicopter dropped a torpedo', 'feed', 5000, mine ? '' : 'warn'); break;
    case 'heliMoved': sound.report(); hud.note('Helicopter moving to the new spot', 'ribbons', 3000, 'good'); break;
    case 'hellfire':
      sound.dart(sound.at(e.x, e.y, e.z, 2200));
      if (e.to === meId) { sound.alarm(0.9); hud.note('Hellfire missile incoming<small>Dive</small>', 'ribbons', 4500, 'bad'); } else if (mine) hud.note(`Your helicopter fired a Hellfire at ${e.to === 'ship' ? 'the cargo ship' : String(e.to).startsWith('destroyer') ? 'the destroyer' : String(e.to).startsWith('carrier') ? 'the aircraft carrier' : who(e.to)}`, 'feed', 5000); break;
    case 'sam': sound.dart(sound.at(e.x, e.y, e.z)); if (!mine) hud.note(`${who(e.own)} fired a surface-to-air missile`, 'feed', 6000, 'warn'); break;
    case 'samNo': refuse('No enemy aircraft in sight'); break;
    case 'flares': stage.flares(e); sound.flares(sound.at(e.x, e.y, e.z, 1800)); break;
    case 'samFooled': hud.note(mine ? `The ${e.k === 'plane' ? 'radar plane' : 'helicopter'}'s flares drew your missile away` : `Flares worked. Your ${e.k === 'plane' ? 'radar plane' : 'helicopter'} dodged the missile`, 'ribbons', 4500, mine ? 'bad' : 'good'); break;
    case 'samMiss': hud.note('Surface-to-air missile missed', 'ribbons', 3500, 'bad'); break;
    case 'airDown': {
      if (e.why === 'fuel' && e.k === 'heli') { hud.note('A helicopter ran out of fuel and came down in the sea', 'feed', 6000); break; }
      const what = e.k === 'heli' ? 'helicopter' : 'radar plane'; if (e.why === 'crash') { if (mine) { sound.denied(); hud.note(`Your ${what} was lost in a collision with a jet`, 'ribbons', 5000, 'bad'); } hud.note(`${mine ? 'Your' : 'A'} ${what} was lost in a collision with a jet`, 'feed', 8000); break; }
      if (mine) { sound.denied(); hud.note(`Your ${what} was shot down`, 'ribbons', 5000, 'bad'); } else if (e.by === meId) { sound.good(); hud.note(`${e.k === 'heli' ? 'Helicopter' : 'Radar plane'} shot down`, 'ribbons', 5000, 'good'); }
      hud.note(e.by ? `${who(e.by)} shot down ${e.own === meId ? 'your' : 'a'} ${what}` : `A ${what} was shot down`, 'feed', 8000); break;
    }
    case 'airFight': sound.report(); hud.note(`Your helicopter is in a gunfight with ${who(e.by)}'s helicopter<small>J moves it away</small>`, 'ribbons', 4500, 'warn'); break;
    case 'doorGun': stage.doorGun(e); sound.gatling(sound.at(e.x, e.y, e.z, 1500)); break;
    case 'crash': stage.crash(e); sound.boom(sound.at(e.x, e.y, e.z, 2400), e.k === 'heli' ? 0.7 : 1); if (e.w) sound.splash(sound.at(e.x, 0, e.z, 1500)); break;
    case 'count': sound.report(); break;
    case 'bay': sound.bay(); break;
    case 'pod': sound.bay(); if (e.w) hud.note('Canister launcher coming up<small>It waits for your aim. Hold 7 again to fold it away</small>', 'ribbons', 4500, 'good'); else if (e.k) hud.note(`${POD[e.k]} coming up<small>It looks round and fires by itself. Stay on the surface. 7 folds it away</small>`, 'ribbons', 4500, 'good'); break;
    case 'podShot': stage.deckShot(firedBy(e)); sound.salvo(sound.at(e.x, e.y, e.z, 2600)); if (!mine && e.f) hud.note(`${who(e.own)} is firing ${e.k === 1 ? 'anti-air' : 'defence'} missiles from the surface`, 'feed', 6000, 'warn'); break;
    case 'podGun': stage.deckGun(firedBy(e)); sound.gatling(sound.at(e.at[0], 0, e.at[1], 2600)); break;
    case 'podDown': if (e.k) { sound.bay(); if (!e.left) hud.note(`${POD[e.k]} has nothing left`, 'ribbons', 4500, 'warn'); } else if (!e.n) { sound.bay(); hud.note('Canister launcher folding away', 'ribbons', 3000); } break;
    case 'rocket': stage.canisterShot(firedBy(e)); sound.thump(sound.at(e.x, e.y, e.z, 2600)); if (!mine && !e.n) hud.note(`${who(e.own)} launched canisters`, 'feed', 6000, 'warn'); break;
    case 'rain': sound.alarm(0.7); hud.note(`Canisters falling around you<small>They sink to ${ROCKETS.deepest} m at most. Move away or go deeper</small>`, 'ribbons', 6000, 'bad'); break;
    case 'bayOff': if (interp.latest?.me?.sp) break; sound.denied(); hud.note('SLBM launch called off', 'ribbons', 4000); break;
    case 'doors': sound.alarm(0.8); play.doors = { who: e.own, until: performance.now() + e.t * 1000 }; hud.note(`Satellite warning: ${who(e.own)} opened SLBM doors`, 'feed', 9000, 'warn'); break;
    case 'icbm':
      play.doors = null; sound.icbm(sound.at(e.x, e.y, e.z, 3500));
      if (mine) { if (!play.watched && performance.now() - (play.told ?? -1e5) > 20000) { play.told = performance.now(); hud.note('Press V to watch your missile', 'feed', 6000); } } else if (e.own) { sound.alarm(0.8); hud.note(`${who(e.own)} launched an SLBM`, 'feed', 10000, 'warn'); }
      break;
    case 'anti': sound.dart(sound.at(e.x, e.y, e.z)); if (mine && play.fly) break; if (mine && !play.watched) hud.note('Press V to watch your anti-missile missile', 'feed', 4000); else if (!mine) hud.note(`${who(e.own)} launched an anti-missile missile`, 'feed', 6000, 'warn'); break;
    case 'antiNo': refuse(e.late ? 'Too late to hit that missile' : 'No missile in range'); break;
    case 'antiHit': if (mine) { hud.note('Missile shot down', 'ribbons', 4000, 'good'); sound.good(); } else hud.note(`${who(e.own)} shot down your missile`, 'ribbons', 5000, 'bad'); break;
    case 'antiMiss': hud.note('Anti-missile missed', 'ribbons', 3000, 'bad'); break;
    case 'ping': fx.ping(e.x, e.y, e.z, true); stage.ping(e.x, e.y, e.z, e.sh); sound.ping(); break;
    case 'pinged': fx.ping(e.x, e.y, e.z, false); sound.pinged(sound.at(e.x, e.y, e.z)); hud.note('Enemy ping. Their position is marked.', 'feed', 6000, 'warn'); break;
    case 'echo': stage.echoes.answer(e.k, e); sound.echoBack(sound.at(e.x, e.y, e.z, 2800)); hud.note('Contact by ping', 'ribbons', 3500, 'good'); break;
    case 'respawn':
      play.sunk.delete(e.id);
      stage.gone.delete(e.id === meId ? 'me' : `s${e.id}`); stage.echoes.drop(e.id);
      if (e.id === meId) { play.fresh = true; play.dead = 0; play.banner = null; play.lock = null; rideDrone(false); play.chase = play.kill = null; play.contacts.clear(); play.lines.clear(); interp.reset(); stage.clearDots(); } else hud.note(`${who(e.id)} is back`, 'feed', 5000);
      break;
    case 'satellite': sound.report(); hud.note(e.n ? 'Satellite report received' : 'Satellite report: no enemies found', 'ribbons', 4000, 'good'); break;
    case 'sweep': sound.sweep(); hud.note('Surveillance sweep: every submarine is revealed', 'feed', 7000, 'warn'); break;
    case 'plunge': sound.plunge(!mine); hud.note(mine ? 'Flooding ballast tanks<small>Shift with C again, or Space, levels off</small>' : 'Ballast tanks flooding nearby', mine ? 'ribbons' : 'feed', 4000); break;
    case 'blow': if (mine) sound.blow(); else sound.blowFar(); if (!mine) hud.note('Ballast tanks blowing nearby', 'feed'); break;
    case 'homing': sound.alarm(); break;
    case 'crewAnti': hud.note(`Missile coming in at your submarine<small>Your crew launched an anti-missile missile${e.n < 0 ? '' : e.n ? `. ${e.n} left` : '. It was the last one'}</small>`, 'ribbons', 5000, 'warn'); break;
    case 'crewDecoy': hud.note(`Torpedo closing in on your submarine<small>Your crew launched a decoy${e.n < 0 ? '' : e.n ? `. ${e.n} left` : '. It was the last one'}</small>`, 'ribbons', 5000, 'warn'); break;
    case 'shook': hud.note('Torpedo has lost you. It will search', 'ribbons', 4000, 'good'); sound.good(); break;
    case 'blind': hud.note('Torpedo can\'t pick out your target<small>It lies on the sea floor with its engine stopped</small>', 'ribbons', 6000, 'bad'); break;
    case 'ignored': hud.note(IGNORED[e.why] ?? IGNORED.luck, 'ribbons', 6000, 'bad'); break;
    case 'fooled': hud.note('Decoy worked', 'ribbons', 4000, 'good'); sound.good(); break;
    case 'repaired': hud.note('Repairs complete', 'ribbons', 3500, 'good'); sound.repaired(); break;
    case 'lost': hud.note(`Destroyed for the rest of the round<small>${lostNames(e.p)}</small>`, 'ribbons', 7000, 'bad'); break;
    case 'refused': hud.note(`Not possible: ${e.why}`, 'ribbons', 4000, 'warn'); break;
    case 'bump': stage.shake = 0.9; sound.crunch(Math.min(1, 0.3 + e.d / 25)); sound.creak(0.3, 0.9); hud.note(`Hull struck: ${Math.round(e.d)}% damage`, 'ribbons', 4000, 'bad'); break;
    case 'hit':
      if (e.to === meId) {
        stage.shake = 1.5; sound.hit(); if (play.chase?.last.fa) play.chase = null; // back from watching an aircraft fall: this comes first
        const parts = [...e.broken.map((k) => NAMES[k]), ...(e.flood ? ['flooding'] : [])];
        hud.note(`Hit by ${CAUSES[e.k]}: ${e.d}% damage${parts.length ? `<small>${parts.join(', ')}</small>` : ''}`, 'ribbons', 5000, 'bad');
      } else { hud.note(`${{ missile: 'Missile', icbm: 'SLBM', deep: 'Deep SLBM', nuketorp: 'Nuclear torpedo', rocket: 'Canister', podgun: 'Gun', tide: 'Tidal wave', orbital: 'Orbital strike', mine: 'Mine', jetmissile: 'Anti-ship missile', bomb: 'Bomb', sdb: 'Small bomb', cannon: 'Jet gun', doorgun: 'Door gun', jetnuke: 'Nuclear bomb' }[e.k] ?? 'Torpedo'} hit: ${e.d}%${e.broken.length ? `<small>${e.broken.map((k) => NAMES[k]).join(', ')} damaged</small>` : ''}`, 'ribbons', 5000, 'good'); sound.good(); }
      break;
    case 'hulk': // a lost boat that was still whole
      if (e.k === 'implode') { const key = `hk${e.i}`; stage.implode(key, { x: e.x, y: e.y, z: e.z, h: e.h, p: e.p, r: e.r, v: 0, sc: e.sc, fz: e.fz }); sound.implode(sound.at(e.x, e.y, e.z)); } else sound.breakup(sound.at(e.x, e.y, e.z, 2200));
      break;
    case 'sunk': {
      play.sunk.add(e.id); stage.echoes.drop(e.id); play.contacts.delete(e.id); planSunk(e.id);
      const mineSunk = e.id === meId, wreck = { x: e.x, y: e.y, z: e.z, h: e.h, p: e.p, r: e.r, v: e.v, sc: e.sc, dt: e.dt, xp: e.xp, k: e.k, wa: e.wa }, key = mineSunk ? 'me' : `s${e.id}`;
      if (e.crushed) {
        stage.implode(key, { ...wreck, fz: e.fz });
        sound.implode(sound.at(e.x, e.y, e.z));
      } else if (e.wh) { stage.gone.add(key); sound.breakup(sound.at(e.x, e.y, e.z, 3600)); // it goes on by itself, as the host says
      } else { stage.wreck(key, wreck); sound.breakup(sound.at(e.x, e.y, e.z)); }
      hud.note(e.by ? `${who(e.by)} sank ${e.id === selfId ? '<b>you</b>' : who(e.id)}` : `${who(e.id)} ${e.id === selfId ? 'were' : 'was'} lost to ${CAUSES[e.k] ?? 'the sea'}`, 'feed', 10000);
      if (e.by === meId) hud.note('Submarine sunk', 'ribbons', 6000, 'good big');
      if (e.id === meId) { rideDrone(false); play.chase = null; play.dead = performance.now(); play.banner = eyes.id ? { title: `${round.players.find((p) => p.id === eyes.id)?.name} was sunk`, text: 'Back to the free camera in a moment.', until: performance.now() + 5000 } : { title: e.crushed ? 'The sea crushed your hull' : e.st === 2 ? 'Command room lost' : 'You were sunk', text: (e.st === 2 && !e.crushed ? 'The hole was too wide to close, and nobody is left to command. ' : e.k === 'flooding' ? 'Too much water aboard to stay up. ' : '') + (round.practice ? 'You get a new submarine in a moment.' : round.roam ? 'You can fly around freely until the round ends.' : 'Watching the rest of the round. Left and right arrows change player.'), until: performance.now() + 6000 }; }
      refreshRoster();
      break;
    }
    default:
  }
}

// ---- the SeaScan drone --------------------------------------------------------
const ownDrone = () => interp.latest?.sd?.find((d) => d.o) ?? null;
// Take or leave the drone's controls. The submarine holds its course and speed meanwhile, and the view of
// each is kept for when you come back to it.
function rideDrone(on) {
  if (on === !!play.scan) return;
  const v = stage.view;
  if (on) { play.scan = { yaw: v.yaw, pitch: v.pitch, dist: v.dist }; const d = ownDrone(); v.yaw = d ? d.h : interp.latest?.me?.h ?? v.yaw; v.pitch = -0.3; play.chase = null; play.keys.clear(); } else { Object.assign(v, play.scan); play.scan = null; }
}
function droneKey() {
  const me = interp.latest?.me;
  if (!me?.alive || interp.latest.now < 0) return;
  if (ownDrone()) { rideDrone(!play.scan); sound.click(); } else if (!stops(noScan(facts(me)), { gone: 'The door of your SeaScan is destroyed', wait: `Next SeaScan ready in ${Math.ceil(me.xcd)} s` })) act('scan');
}

// ---- a player's view, for spectators (eyes.js) ----
let eyes = { id: null }, turning = null; // turning: the host has changed whose view it sends
const see = (id, by) => session?.send({ t: 'view', id, ...(by && { by }) });
// From this snapshot on you see what player `to` sees, or with null everything again from the free camera, where you left it
function seeAs(to, s) {
  const mine = round.watched ? null : selfId, was = eyes.id ?? mine, now = to ?? mine, v = stage.view; if ((eyes.id ?? null) === to) return;
  if (hud.bigMap) hud.toggleMap(); if (!eyes.id) watch.hold();
  soon.length = 0; interp.reset(); stage.asOwn(was, now); stage.fly = null; hud.flyer(null); hud.jetRow(null); v.aim = false; v.zoom = v.side = 0;
  Object.assign(play, { lock: null, suggest: null, chase: null, kill: null, scan: null, fly: null, fell: null, contacts: new Map(), lines: new Map(), names: new Map(), heardAt: new Map(s.c.map((c) => [c.k, s.now])), skipped: 0, spy: 0, ready: 9, dthr: null, doors: null, linked: false, deepest: undefined, banner: null, fresh: !!to });
  hud.clearNotes(); hud.alerts?.clear(); eyes.open(to); meId = now ?? selfId; document.body.classList.toggle('through', !!to);
  if (to) Object.assign(v, { pitch: -0.16, dist: 135 }); else watch.resume();
}
// The match or the round is over, or you are somebody else now
function closeEyes() { turning = null; if (!eyes.id) return; eyes.open(null); meId = selfId; watch.resume(); document.body.classList.remove('through'); play.scan = play.fly = play.chase = play.kill = null; stage.fly = null; hud.flyer(null); hud.jetRow(null); }
const EYEKEYS = {
  Tab: () => { sound.click(); see(null); }, ArrowLeft: () => { sound.click(); see(eyes.id, -1); }, ArrowRight: () => { sound.click(); see(eyes.id, 1); }, KeyM: () => { watch.show(); KEYS.KeyM(); sound.click(); }, KeyH: () => watch.hide(), KeyO: toggleDeck,
  KeyE: () => { if (hud.bigMap) EYEKEYS.KeyM(); else EYEKEYS.Tab(); }, KeyP: () => { if (!eyes.look) switchSide(); },
};
function eyeKey(code) {
  if (EYEKEYS[code]) EYEKEYS[code](); else if (/^(Digit|Key|Space|Shift[SCD]|Arrow)/.test(code) && code !== 'KeyG') { hud.r.ribbons.querySelector('.said')?.remove(); hud.note('You are only watching. <kbd>Tab</kbd> for the free camera', 'ribbons', 2500, 'said'); }
}

// ---- flying the helicopter yourself (fly.js) ----
const takeHeli = () => flight.toggle();
// On the large map, clicks are for the SeaScan only while this is switched on
function scanClicks() { hud.scanOn = !hud.scanOn; sound.click(); }
// Such a click sends the drone there, launching it first if need be. You stay with the submarine.
function sendDrone(add) {
  const s = interp.latest, me = s?.me, { x, z } = hud.mapAt, d = ownDrone();
  if (!me?.alive || s.now < 0) return;
  if (Math.hypot(x, z) > WORLD.battleRadius || terrain.heightAt(x, z) > -20) { refuse('The SeaScan cannot go there'); return; }
  if (add && d?.to && 1 + (d.way?.length ?? 0) >= SCAN.stops) { refuse(`A route can have ${SCAN.stops} stops`); return; }
  if (d) act('scanGo', { x, z, add }); else if (me.xcd > 0) { refuse(`Next SeaScan ready in ${Math.ceil(me.xcd)} s`); return; } else act('scan', { x, z, add });
  rideDrone(false); sound.click();
}
// With the fake noise on, W and S step its throttle as they do the submarine's
function droneSpeed(by) {
  const d = ownDrone(); if (!d?.q) return;
  play.dthr = clamp((play.dthr ?? d.thr) + by, 1, THROTTLES.length - 1); sound.click();
}
function droneNoise() {
  const d = ownDrone();
  if (!d) { refuse('Launch the SeaScan first'); return; }
  if (d.f < 1) { refuse('The SeaScan is still launching'); return; }
  act('lure'); play.dthr = null; sound.click(); hud.note(d.q ? 'SeaScan is quiet and scanning again' : 'SeaScan now sounds and sails like a submarine. It finds nothing meanwhile', 'ribbons', 3500, 'good');
}

// ---- input -----------------------------------------------------------------
// Weapons the host has switched off for this match
const NEEDS = { Digit1: ['torpedo', 'needle', 'tomahawk', 'nuketorp'], Tab: ['torpedo', 'needle', 'tomahawk', 'nuketorp'], Digit2: ['missile'], ShiftDigit2: ['hyper'], Digit3: ['decoy'], Digit4: ['scan'], KeyY: ['scan'], Digit5: ['mine'], Digit6: ['anti'], KeyZ: ['anti'], Digit7: PODS, Digit8: ['icbm'], Digit9: ['icbm'], KeyR: ['plane', 'heli', 'jet'], KeyU: ['jet'], Digit0: ['plane'], KeyJ: ['heli'], KeyB: ['heli'], KeyK: ['sam'] };
function barred(code) {
  const off = round?.off, need = NEEDS[code]; if (!off?.length || !(need?.every((k) => off.includes(k)) || (code === 'Digit8' && off.includes('surface')) || (code === 'Digit9' && off.includes('deep')))) return false;
  refuse(`${code === 'Digit1' || code === 'Tab' ? 'Torpedoes' : code === 'KeyR' ? 'Aircraft' : WEAPONS.find(([k]) => k === need[0])[1]} ${/s$/.test(WEAPONS.find(([k]) => k === need[0])[1]) || code === 'KeyR' ? 'are' : 'is'} switched off in this match`); return true;
}
const HOLDS = ['canisters', 'anti-air missiles', 'missile defence', 'close-in gun'], POD = ['Canister launcher', 'Anti-air launcher', 'Missile defence', 'Close-in gun']; // what the launcher holds, and what it is called then, in the order of PODS
const act = (a, extra) => eyes.id ? undefined : session?.send({ t: 'act', a, ...extra });
const refuse = (text) => { sound.denied(); hud.note(text, 'ribbons', 2500, 'bad'); };
// Whether something may be fired is asked of the same rules as the host uses (sim/orders.js). Here are only the words for each reason
const facts = (me) => factsFrom(me, round.off), stops = (no, words) => { if (no) refuse(words[no] ?? 'Switched off in this match'); return !!no; };

// With no target locked: where to point so that a torpedo fired by hand meets the best detected enemy
function handAim(me) {
  if (play.lock) return null;
  const k = play.suggest, c = interp.latest?.c.find((q) => q.k === k && q.l === 2) ?? null;
  const p = c && intercept(me, c);
  const o = stage.camera.position, tilt = p && Math.atan2(p.y - o.y, Math.hypot(p.x - o.x, p.z - o.z));
  return p && { ...p, good: Math.abs(wrapAngle(p.hdg - stage.view.yaw)) < 0.03 && Math.abs(tilt - stage.view.pitch) < 0.05 };
}

// The point under the cursor: on the sea floor, on a submarine in sight, at the surface, or far out in open water
function cursorPoint(me) {
  if (play.chase || play.kill) return null; // the view is somewhere else
  const v = stage.view, o = stage.camera.position, cp = Math.cos(v.pitch), dx = Math.sin(v.yaw) * cp, dy = Math.sin(v.pitch), dz = -Math.cos(v.yaw) * cp;
  const at = (t) => ({ x: o.x + dx * t, y: o.y + dy * t, z: o.z + dz * t });
  let best = 0.03, far = 0; // in line with a submarine: as far off as it is
  for (const c of interp.latest.c) if (c.l === 2 && c.alive) { const d = Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z), t = (c.x - o.x) * dx + (c.y - o.y) * dy + (c.z - o.z) * dz, off = Math.acos(clamp(t / d, -1, 1)); if (off < best) { best = off; far = t; } }
  const above = o.y > 0, start = Math.hypot(me.x - o.x, me.y - o.y, me.z - o.z);
  for (let t = start; t < 1500; t += 4) {
    const q = at(t);
    if (terrain.heightAt(q.x, q.z) > q.y || (above ? q.y < 0 : q.y > -4) || (far && t >= far)) return q;
  }
  return at(1500);
}

function fireTorpedo() {
  const me = interp.latest?.me;
  if (!me?.alive || interp.latest.now < 0) return;
  if (play.scan) { refuse('Press 4 to go back to your submarine first'); return; }
  const nuke = LOADS[me.ld] === 'nuketorp', none = me.rk ? (round.practice ? 'Torpedoes are being restocked' : 'No torpedoes left') : nuke ? 'No nuclear torpedoes left' : 'No Tomahawks left';
  if (stops(noTorpedo(facts(me)), { gone: 'Your torpedo tubes are destroyed', empty: none, wait: me.qo ? 'Tubes do not reload in silent running. Q ends it' : 'Tubes are reloading', deep: `Rise to ${TOMAHAWK.deepest} m to fire a Tomahawk` })) return;
  if (LOADS[me.ld] === 'tomahawk') {
    if (!stage.view.aim) { fireTomahawk(me); return; }
    const p = seaTarget(me); if (p.bad) refuse(p.land ? 'Land is in the way' : `Too close for a Tomahawk. It needs ${TOMAHAWK.minRange} m`); else fireTomahawk(me, p); return;
  }
  const c = play.contacts.get(play.lock), yaw = stage.view.yaw;
  const fast = LOADS[me.ld] === 'needle'; // a Needle runs straight at a point, so it always needs one
  let hdg = yaw, depth = Math.max(4, -me.y), lock, to = null;
  if (c?.l === 2 && !c.lost) { // identified: run to meet it, and prefer it to anything else on the way
    const p = intercept(me, c);
    if (!p) { refuse(nuke ? 'It would outrun a nuclear torpedo. Press T to aim by hand.' : 'Target is too far for a torpedo. Press T to aim by hand.'); return; }
    hdg = p.hdg; depth = -c.y; lock = c.k; if (fast) to = p;
    // It runs straight for its first 100 m, so close in it only hits something ahead at about the same depth
    const gap = Math.hypot(c.x - me.x, c.y - me.y, c.z - me.z), ahead = Math.abs(wrapAngle(hdg - me.h)) < 0.15 && Math.abs(c.y - me.y) < 15;
    if (gap < torpedoOf(me.ld).tooClose && (nuke || !ahead) && performance.now() - (play.rushed ?? -1e4) > 4000) { play.rushed = performance.now(); refuse(nuke ? `Too close. The warhead wakes after ${NUKETORP.enableRun} m and the blast reaches ${NUKETORP.radius} m. Fire again to do it anyway` : 'Too close for a torpedo to turn in. Back off, or fire again anyway'); return; }
  } else if (c) { hdg = bearingTo(me.x, me.z, c.x, c.z); if (Number.isFinite(c.y) && c.l === 2) depth = -c.y; if (fast) to = { x: c.x, y: -depth, z: c.z }; } // run at where it was last heard
  else { const p = handAim(me); if (p?.good) { depth = -p.y; if (fast) to = p; } else if ((to = cursorPoint(me))) hdg = bearingTo(me.x, me.z, to.x, to.z); } // lined up on the ring: run at that target's depth
  act('torpedo', { hdg, depth, lock, ...(to && { x: to.x, y: to.y, z: to.z }) });
  play.fired = true;
  if (nuke) hud.note(`Nuclear torpedo away<small>Its warhead wakes after ${NUKETORP.enableRun} m. From then on stay more than ${NUKETORP.radius} m from it</small>`, 'feed', 7000, 'warn');
  if (!play.watched) hud.note(LOADS[me.ld] === 'needle' ? 'Press V to ride along with your Needle' : 'Press V to ride along with your torpedo and steer it', 'feed', 6000);
}
// Near the surface with Tomahawks in the tubes, the right button raises the view and puts a ring on the sea where the next one will hit
const seaAiming = (me) => eyes.id ? eyes.look?.a : play.fly ? false : me?.alive && playing() && buttons & 2 && !hud.bigMap && LOADS[me.ld] === 'tomahawk' && !play.scan && !play.chase && !play.kill && (-me.y <= TOMAHAWK.awash || (canSwitchSide(me) && stage.camera.position.y > 0));
function seaTarget(me) {
  const p = stage.seaPoint(me);
  const why = p.land ? 'Land is in the way' : p.d < TOMAHAWK.minRange ? 'Too close' : null; return { ...p, bad: why };
}
// Flies to the locked target or to where your lines of bearing cross. With no target locked, you pick a spot on the map
function fireTomahawk(me, spot) {
  const c = spot ? null : play.contacts.get(play.lock), p = spot ?? (c?.b !== undefined ? c.fix : c);
  if (!p) { if (!hud.bigMap) hud.toggleMap(me); hud.strike = 'tomahawk'; sound.click(); return; }
  let { x, z } = p;
  if (c && !c.fix && !c.lost && c.v) for (let i = 0; i < 3; i++) { // lead it: the climb, the flight and the way down
    const t = -me.y / 14 + 3 + Math.hypot(x - me.x, z - me.z) / TOMAHAWK.speed + Math.min(TOMAHAWK.dives, -c.y) / SINK;
    x = c.x + Math.sin(c.h) * c.v * t; z = c.z - Math.cos(c.h) * c.v * t;
  }
  if (stops(noTorpedo(facts(me), { x, z }), { near: `Too close for a Tomahawk. It needs ${TOMAHAWK.minRange} m`, gone: 'Your torpedo tubes are destroyed', wait: 'Tubes are reloading', empty: 'No Tomahawks left', deep: `Rise to ${TOMAHAWK.deepest} m to fire a Tomahawk` })) return;
  if (c && !c.fix && c.l === 2 && -c.y > TOMAHAWK.dives + 3 && performance.now() - (play.tooDeep ?? -1e4) > 4000) { play.tooDeep = performance.now(); refuse(`Target is at ${Math.round(-c.y)} m. A Tomahawk only dives to ${TOMAHAWK.dives} m. Fire again to launch anyway`); return; }
  act('torpedo', { x, z, depth: c && !c.fix ? Math.max(2, -c.y) : 40, lock: c?.k });
  if (spot && hud.bigMap) hud.toggleMap();
  play.fired = true;
  if (!play.watched) hud.note('Press V to watch your Tomahawk', 'feed', 6000);
}
function changeLoad() {
  const me = helm(); if (!me) return;
  if (me.qo || me.qp > 0) { refuse('Loading is too noisy for silent running. Q ends it'); return; }
  if (me.rk && !me.rk.some((n, i) => n > 0 && i !== me.ld)) { refuse('Nothing else left to load'); return; }
  act('load');
}
// At the locked target. With none, or only a direction to it, you pick a spot on the map. A click on something you know of there aims at that
function fireMissile(spot, hyper = false) { // hyper: a hypersonic, which has its own hatches, reach and speed
  const W = hyper ? HYPER : MISSILE, name = hyper ? 'hypersonic' : 'cruise', key = hyper ? 'Shift with 2' : '2';
  const aimed = Number.isFinite(spot?.x);
  if (hud.strike && !aimed) { hud.toggleMap(); return; }
  const s = interp.latest, me = s?.me;
  if (!me?.alive || s.now < 0) return;
  if (play.scan) { refuse('Press 4 to go back to your submarine first'); return; }
  const none = !(me.ct ?? '').toLowerCase().includes(hyper ? 'h' : 'm') ? `You took no ${name} missiles along` : round.practice ? 'The hatches are empty. Reloading' : `No ${name} missiles left`;
  if (stops(noMissile(facts(me), hyper), { gone: `The hatches of your ${name} missiles are destroyed`, empty: none, wait: 'Missile not ready', deep: `Rise to ${SUB.missileDepth} m to launch missiles` })) return;
  if (hyper && hud.bigMap && hud.overShip()) { act('hyper', { ship: true }); hud.toggleMap(); if (!play.watched) hud.note('Press V to watch your missile', 'feed', 6000); return; } // at the orbital ship, which needs no distance: it is three kilometres up
  const c = aimed ? knownOnMap() : play.contacts.get(play.lock), p = c?.fix ?? (c && c.b === undefined ? c : spot), deep = Number.isFinite(c?.y) ? Math.max(2, -c.y) : PLAN.depth;
  if (!Number.isFinite(p?.x)) { if (!hud.bigMap) hud.toggleMap(me); hud.scanOn = false; hud.strike = hyper ? 'hyper' : 'cruise'; sound.click(); return; }
  if (deep >= W.deepest) { refuse(tooDeep(hyper)); return; } // the page is stricter for hypersonics, which do nothing there either
  let { x, z } = p;
  if (c && !c.fix) for (let i = 0; i < 3; i++) { // aim where the target will be when the warhead gets there
    const t = arrives(hyper, Math.hypot(x - me.x, z - me.z), me.y, deep), v = c.lost ? 0 : c.v ?? 0;
    x = c.x + Math.sin(c.h ?? 0) * v * t; z = c.z - Math.cos(c.h ?? 0) * v * t;
  }
  if (Math.hypot(x - me.x, z - me.z) < W.minRange) { refuse(c ? (hyper ? `Target is too close for a hypersonic missile. It needs ${HYPER.minRange / 1000} km` : 'Target is too close for a missile') : `Too close for a ${name} missile. Pick a spot at least ${W.minRange} m away`); return; }
  if (hyper && Math.hypot(x, z) > WORLD.hardRadius) { const k = WORLD.hardRadius / Math.hypot(x, z); x *= k; z *= k; if (aimed && !c) { refuse('Pick a spot on the battle map'); return; } }
  if (!hyper && aimed && Math.hypot(x - me.x, z - me.z) > MISSILE.maxRange) { refuse(`Too far. Cruise missiles reach ${km(MISSILE.maxRange)}`); return; }
  if (aimed && Math.hypot(x, z) > WORLD.hardRadius) { refuse('Pick a spot on the battle map'); return; }
  const flight = hyper ? planHyper(Math.hypot(x - me.x, z - me.z), deep) : planFlight(me.x, me.z, x, z, deep);
  if (hitsLand(terrain, flight, me.x, me.z, x, z) && performance.now() - (play.risked ?? -1e4) > 4000) { play.risked = performance.now(); refuse(`Land is in the way. ${aimed ? 'Click' : `Press ${key}`} again to launch anyway`); return; }
  act(hyper ? 'hyper' : 'missile', { x, z, depth: deep, lock: c?.k, ...(aimed && !hyper && { seek: true }) });
  if (aimed && hud.bigMap) hud.toggleMap();
  if (!play.watched) hud.note('Press V to watch your missile', 'feed', 6000);
}

// Seconds from the order until a missile is at a target `d` metres away and `deep` metres down, from a boat at height y
const tooDeep = (hyper) => `Target is too deep. ${hyper ? 'Hypersonic' : 'Cruise'} missiles do nothing below ${(hyper ? HYPER : MISSILE).deepest} m`;
const arrives = (hyper, d, y, deep) => 0.7 - y / 24 + (hyper ? hyperTime(d, deep) + deep / HYPER.sink : missileFlightTime(d) + Math.min(deep, MISSILE.full) / SINK);
// The first press opens the map to pick a spot, a click there gives the order, and 8 again calls it off
function aimIcbm(deep) {
  const me = helm();
  if (!me) return;
  const kind = deep ? 'deep' : 'icbm', it = `${deep ? 'deep ' : ''}SLBM`, no = noBallistic(facts(me), deep);
  if (hud.strike === kind || (hud.strike && (no === 'empty' || no === 'gone'))) { hud.toggleMap(); return; }
  if (me.ip) { act('icbm', { off: true }); return; }
  if (no && no !== 'deep') { stops(no, { gone: `The silos of your ${it}s are destroyed`, empty: round.practice ? `Your ${it}s are reloading` : `No ${it}s left` }); return; }
  if (me.iq) { refuse('SLBMs are already being prepared'); return; }
  if (me.bay || me.bays) { refuse('The bay door is still closing'); return; }
  if (stops(no, { deep: `Rise to ${SUB.missileDepth} m to launch the SLBM` })) return;
  rideDrone(false); play.chase = null;
  const c = play.contacts.get(play.lock);
  if (!hud.bigMap) hud.toggleMap((c?.b !== undefined ? c.fix : c) ?? me);
  hud.strike = kind; hud.burst = null; sound.click();
}
// 7 pressed or its button clicked. With canisters a short press fires and holding it raises the launcher or folds it away, so it only acts once it is clear which
const HOLD_FOR = 350; let holding = 0; // milliseconds
function podKey() {
  const me = helm(); if (!me || me.lo || (hud.strike && hud.strike !== 'rockets')) { fireRockets(); return; }
  clearTimeout(holding); holding = setTimeout(() => { podUp(false); raiseRockets(); }, HOLD_FOR); hud.pressing(true);
}
function podUp(fire) { if (!holding) return; clearTimeout(holding); holding = 0; hud.pressing(false); if (fire && playing()) fireRockets(); }
function raiseRockets() {
  const me = helm(); if (!me || !playing() || barred('Digit7')) return;
  if (me.ph === 3) { refuse('The canisters are on their way out'); return; }
  if (!me.ph || me.ph === 4) { if (stops(noPod(facts(me), undefined, false), { gone: 'Your launcher is destroyed', deep: 'Surface to raise the launcher', empty: round.practice ? 'Canisters are being restocked' : 'No canisters left' })) return; }
  if (me.ph === 4 && me.pd?.[4] >= 2 * ROCKETS.count) { refuse('Going down to be filled again'); return; }
  act('rockets', { hold: true });
}
// Twelve canisters at the locked target, or at a spot picked on the map. Pressed again before they fly, it calls them off
function fireRockets(spot) {
  const me = helm(), aimed = Number.isFinite(spot?.x);
  if (!me) return;
  if (hud.strike && !aimed) { hud.toggleMap(); return; }
  const load = me.lo ?? 0; if (me.pd && load) { act('rockets', {}); return; } if (me.ph === 2 && !aimed) { act('rockets', {}); return; } if (me.ph === 2 || me.ph === 3) return;
  const none = load ? `${round.practice ? 'Being restocked' : 'Nothing left'}: ${HOLDS[load]}` : round.practice ? 'Canisters are being restocked' : 'No canisters left', words = { near: `Too close for canisters. They need ${ROCKETS.minRange} m`, far: `Too far for canisters. They reach ${ROCKETS.maxRange} m` };
  if (stops(noPod(facts(me)), { off: `${POD[load]} is switched off in this match`, gone: 'Your launcher is destroyed', empty: none, wait: `Canister launcher reloading, ${Math.ceil(me.pdc)} s`, deep: load ? 'Surface to raise the launcher' : 'Surface to use the canister launcher' })) return;
  if (load) { act('rockets', {}); return; }
  const c = aimed ? null : play.contacts.get(play.lock), p = aimed ? spot : c?.b !== undefined ? c.fix : c;
  if (!p) { rideDrone(false); play.chase = null; if (!hud.bigMap) hud.toggleMap(me); hud.strike = 'rockets'; sound.click(); return; }
  if (stops(noPod(facts(me), p), words)) return;
  act('rockets', { x: p.x, z: p.z, depth: c && !c.fix && c.l === 2 ? -c.y : undefined, lock: c?.k });
  if (aimed) hud.toggleMap();
}
// ---- the radio buoy and what it can call ----
const ownAir = (kind) => interp.latest?.ac.find((q) => q.o && q.ak === kind);
function dropBuoy() {
  const me = helm(); if (!me) return;
  if (me.bw) { refuse(me.bw === 2 ? 'Your radio buoy is already working' : 'Your radio buoy is on its way up'); return; }
  if (stops(noBuoy(facts(me)), { gone: 'The hatch of your radio buoys is destroyed', empty: round.practice ? 'Radio buoys are being restocked' : 'No radio buoys left', wait: 'Radio buoy not ready', deep: `Rise to ${BUOY.deepest} m to release a radio buoy`, fast: `Slow down to ${Math.round(BUOY.fastest / KNOT)} knots to release a radio buoy` })) return;
  act('buoy');
}
// Aircraft only hear you while your own mast is up, or through a buoy that works
function radio(me) { if (me.lk) return true; refuse(me.bw ? 'The radio buoy is still on its way up' : `Rise to ${SUB.periscopeDepth} m, or press R for a radio buoy, to call aircraft`); return false; }
function callPlane() {
  const me = helm(); if (!me) return;
  if (ownAir(0)) { refuse('Your radar plane is already flying'); return; }
  if (me.aw <= 0) { refuse(round.practice ? 'The next radar plane is not ready yet' : 'Your radar plane is used up for this round'); return; }
  if (radio(me)) act('awacs');
}
// The first press opens the map, and a click there sends the helicopter, or moves the one that is flying
function callHeli(spot) {
  const me = helm(), aimed = Number.isFinite(spot?.x); if (!me) return;
  if (hud.strike && !aimed) { hud.toggleMap(); return; }
  const out = ownAir(1); if (out && (out.fa || !out.left)) { refuse('Your helicopter is on its way home'); return; }
  if (!out && me.hc <= 0) { refuse(`The next helicopter is ready in ${Math.floor(me.hcd / 60)}:${String(me.hcd % 60).padStart(2, '0')}`); return; }
  if (!radio(me)) return;
  if (!aimed) { const c = play.contacts.get(play.lock); rideDrone(false); play.chase = null; if (!hud.bigMap) hud.toggleMap((c?.b !== undefined ? c.fix : c) ?? me); hud.strike = 'heli'; sound.click(); return; }
  if (!hud.canHover(spot)) { refuse('The helicopter needs open water inside the battle area'); return; }
  act('heli', { x: spot.x, z: spot.z }); hud.toggleMap();
}
// The first press opens the map, with the loads to pick from, and a click there sends the jet. Once it flies, U takes its stick, and Shift with U moves it
function callJet(spot) {
  const me = helm(), aimed = Number.isFinite(spot?.x); if (!me) return; const out = flight.jet.own();
  if (hud.strike && !aimed) { hud.toggleMap(); return; }
  if (out && !aimed && !(play.keys.has('ShiftLeft') || play.keys.has('ShiftRight'))) { flight.jet.take(); return; }
  if (out && !out.left) { refuse('Your jet is leaving the area'); return; }
  if (!out && !me.jc) { refuse(`The next jet is ready in ${Math.floor(me.jcd / 60)}:${String(me.jcd % 60).padStart(2, '0')}`); return; }
  if (!radio(me)) return;
  if (!aimed) { const c = play.contacts.get(play.lock); if (!JETLOADS.includes(settings.jet) || (settings.jet === 'nuke' && round.off?.includes('jetnuke'))) settings.jet = 'air'; hud.jetLoad = settings.jet; rideDrone(false); play.chase = null; if (!hud.bigMap) hud.toggleMap((c?.b !== undefined ? c.fix : c) ?? me); hud.strike = 'jet'; for (let i = 0; i < 40 && !out && hud.overLoad(); i++) hud.mapAt.z += 60; sound.click(); return; } // the pointer starts clear of the buttons
  const b = !out && hud.overLoad(); if (b) { pickLoad(b.id); return; }
  if (!hud.canFly(spot)) { refuse('Pick a spot inside the battle area'); return; }
  act('jet', { load: settings.jet, x: spot.x, z: spot.z }); hud.toggleMap();
}
function pickLoad(id) { if (id === 'nuke' && round.off?.includes('jetnuke')) { refuse('Nuclear bombs for jets are switched off in this match'); return; } settings.jet = hud.jetLoad = id; save(); sound.click(); }
// At the enemy aircraft nearest to where you look
function fireSam() {
  if (play.keys.has('ShiftLeft') || play.keys.has('ShiftRight')) { toggleSam(); return; }
  const me = helm(); if (!me) return;
  const no = noSam(facts(me)); if (no !== 'deep' && stops(no, { gone: 'All your surface-to-air hatches are destroyed', empty: round.practice ? 'Surface-to-air missiles are being restocked' : 'No surface-to-air missiles left', wait: 'Surface-to-air missile not ready' })) return;
  const off = (q) => Math.abs(wrapAngle(bearingTo(me.x, me.z, q.x, q.z) - stage.view.yaw)), far = (q) => Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z);
  const seen = interp.latest.ac.filter((q) => !q.o && !q.fa);
  if (!seen.length) { refuse('No enemy aircraft in sight'); return; }
  if (stops(no, { deep: `Rise to ${SAM.depth} m to fire a surface-to-air missile` })) return;
  const near = seen.filter((q) => far(q) < SAM.range).sort((a, b) => off(a) - off(b))[0];
  if (!near) { refuse(`Too far. Surface-to-air missiles reach ${SAM.range / 1000} km`); return; }
  act('sam', { lock: `a${near.i}` });
  if (!play.watched) hud.note('Press V to watch your missile', 'feed', 5000);
}
function launchIcbm() {
  const me = helm(), { x, z } = hud.mapAt;
  if (!me) return;
  const deep = hud.strike === 'deep', it = `${deep ? 'deep ' : ''}SLBM`, ship = !deep && hud.overShip();
  if (stops(noBallistic(facts(me), deep, ship ? { ship } : { x, z }, terrain), { gone: `The silos of your ${it}s are destroyed`, empty: `No ${it}s left`, deep: `Rise to ${SUB.missileDepth} m to launch the SLBM`, near: `Pick a spot at least ${(deep ? DEEPNUKE : ICBM).minRange} m away`, outside: 'Pick a spot on the battle map', shallow: 'The sea is too shallow there' })) return;
  if (ship) { act('icbm', { ship: true }); hud.toggleMap(); return; }
  act('icbm', { x, z, ...(deep && { deep, burst: hud.burst }) }); hud.toggleMap();
}

// ---- the strike plan ----
// I opens it on the map. Each click there gives one missile its target, and Enter carries it all out
function planMap() {
  const me = helm(); if (!me) return;
  if (hud.strike === 'plan') { hud.toggleMap(); return; }
  rideDrone(false); play.chase = null; if (!hud.bigMap) hud.toggleMap(me);
  hud.scanOn = false; hud.burst = null; hud.strike = 'plan'; hud.off = round.off ?? []; hud.planNo = planNo; hud.planOn = knownOnMap; hud.planTarget = () => { const c = play.contacts.get(play.lock); return c ? contactName(c) : null; }; hud.nameOf = contactName; if (hud.off.includes('missile') && hud.plan.kind === 'm') hud.plan.kind = hud.off.includes('hyper') ? 'n' : 'h'; sound.click();
}
const freshPlan = () => ({ shots: [], sync: true, kind: 'm' });
const big = (k) => k === 'n' || k === 'd'; // an SLBM of either kind
const planned = (k) => hud.plan.shots.filter((q) => q.k === k).length;
// While a deep SLBM is being placed the wheel sets how deep it goes off, and Shift with the wheel zooms the map instead
function wheelDepth(turn) {
  const D = hud.depthOf(); if (!D) return false; const was = D.set.burst, me = helm();
  D.set.burst = turnDepth(was, turn, -terrain.heightAt(D.x, D.z)); if (D.set.burst === was) return true; sound.click();
  if (D.placed && me?.sp) act('plan', { aim: [shotAt(D.set, me)] }); // not launched yet, so it can still be changed
  return true;
}
// Why a missile of this kind can't be sent there, if it can't
function planNo(k, x, z, ship) {
  const me = helm(); if (!me) return null;
  if ((big(k) ? noBallistic(facts(me), k === 'd') : noMissile(facts(me), k === 'h')) === 'gone') return `The ${big(k) ? 'silos' : 'hatches'} of those missiles are destroyed`;
  const left = { m: me.ms, h: me.hy, n: me.ib, d: me.ud }[k]; if (left <= 0) return k === 'm' ? 'No cruise missiles left' : k === 'h' ? 'No hypersonic missiles left' : 'None of those SLBMs left';
  const most = hud.planMost(k, me); if (planned(k) >= most && !(big(k) && left === 1 && most === 1)) return most < left ? `A plan takes up to ${big(k) ? PLAN.nukes : PLAN.cruise} ${big(k) ? 'SLBMs' : 'missiles from the small hatches'}` : `All ${left} ${{ m: 'cruise missiles', h: 'hypersonic missiles', n: 'SLBMs', d: 'deep SLBMs' }[k]} have a target. Right-click takes one off`;
  return ship ? null : planFar(k, x, z, me);
}
function planFar(k, x, z, me) {
  const d = Math.hypot(x - me.x, z - me.z), least = { m: MISSILE.minRange, h: HYPER.minRange, n: ICBM.minRange, d: DEEPNUKE.minRange }[k];
  if (Math.hypot(x, z) > WORLD.hardRadius) return 'Pick a spot on the battle map';
  if (d < least) return `Too close to you. Pick a spot at least ${least} m away`;
  if (k === 'm' && d > MISSILE.maxRange) return `Too far. Cruise missiles reach ${km(MISSILE.maxRange)}`;
  if (k === 'd' && terrain.heightAt(x, z) > -DEEPNUKE.shallowest) return 'The sea is too shallow there for the deep missile';
  return null;
}
function planClick() {
  const me = helm(), P = hud.plan, over = me && hud.overPlan(me); if (!me) return;
  if (over) { planDo(over); return; }
  const ship = (P.kind === 'n' || P.kind === 'h') && hud.overShip(), c = ship ? null : knownOnMap(); planAdd(c, c ? c.fix ?? c : hud.mapAt, ship);
}
// One more missile on the plan: at a spot, at the orbital ship or at `c`, something you know of, which it follows for as long as it is on board
let shotNo = 0;
function planAdd(c, at, ship) {
  const me = helm(), P = hud.plan, why = planNo(P.kind, at.x, at.z, ship) ?? (c && !big(P.kind) && sighting(c).depth >= (P.kind === 'h' ? HYPER : MISSILE).deepest ? tooDeep(P.kind === 'h') : null); if (why) { refuse(why); return; }
  if (big(P.kind) && me[P.kind === 'n' ? 'ib' : 'ud'] === 1) P.shots = P.shots.filter((q) => q.k !== P.kind); // with only one of them, another click moves it
  P.shots.push({ k: P.kind, i: shotNo++, ...(ship ? { ship: true } : { x: at.x, z: at.z }), ...(P.kind === 'd' && { burst: hud.burst }), ...(c && { on: c.k, name: contactName(c), ...sighting(c) }) }); sound.click();
  if (!big(P.kind) && !ship && hitsLand(terrain, P.kind === 'h' ? planHyper(Math.hypot(at.x - me.x, at.z - me.z), 10) : planFlight(me.x, me.z, at.x, at.z, 10), me.x, me.z, at.x, at.z)) hud.note(`Land is in the way of missile ${planned('m') + planned('h')} from here`, 'ribbons', 3500, 'warn');
}
// The locked target, from anywhere on the plan
function planLocked() {
  const c = play.contacts.get(play.lock), at = c && (c.b === undefined ? c : c.fix);
  if (!c) refuse('No target locked. T or X locks one'); else if (!at) refuse('You only have a direction to that target. Ping, or move and listen until the lines cross'); else planAdd(c, at);
}
// What is known of a target now: how deep it is, and its course while it is in contact
const sighting = (c) => ({ depth: Number.isFinite(c.y) ? Math.max(2, -c.y) : PLAN.depth, h: c.h ?? 0, v: c.lost || c.b !== undefined ? 0 : c.v ?? 0, lost: !!c.lost });
// Missiles still on board keep up with their targets. One that is lost leaves them the place where it was last seen, and if it is found again they go on
function planFollow(now) {
  const P = hud.plan, me = interp.latest?.me, all = play.contacts; if (!P) return;
  for (const q of P.shots) if (q.on) {
    let c = all.get(q.on);
    if (!c) { c = [...all.values()].find((o) => !o.lost && !o.mine && !o.ship && !play.knew?.has(o.k) && o.b === undefined && !q.lost && Math.hypot(o.x - q.x, o.z - q.z) < 350); if (c) q.on = c.k; } // the same one, now that it is known for what it is
    const at = c && (c.b === undefined ? c : c.fix), was = q.lost;
    if (at && !c.lost) Object.assign(q, { x: at.x, z: at.z, name: contactName(c) }, sighting(c)); else Object.assign(q, { lost: true, v: 0 });
    if (q.lost && !was && me?.sp) hud.note('Contact lost<small>Missiles still on board go to where the target was last seen</small>', 'ribbons', 4500, 'warn');
  }
  play.knew = new Set(all.keys());
  const list = me?.alive && me.sp ? P.shots.filter((q) => q.on) : []; if (!list.length || Math.abs(now - (play.aimed ?? -9)) < 0.25) return;
  play.aimed = now; act('plan', { aim: list.map((q) => shotAt(q, me)) });
}
// Where a missile leaving now is to come down: ahead of a target that is in contact, by as far as it will have moved on
function shotAt(q, me) {
  if (q.ship) return { k: q.k, i: q.i, ship: true };
  let { x, z } = q; const depth = q.depth ?? PLAN.depth;
  if (q.v) {
    for (let n = 0; n < 3; n++) { const t = !big(q.k) ? arrives(q.k === 'h', Math.hypot(x - me.x, z - me.z), me.y, depth) : ICBM.flight + (q.k === 'd' ? burstAt(q.burst, -terrain.heightAt(x, z)) / DEEPNUKE.sink : 0); x = q.x + Math.sin(q.h) * q.v * t; z = q.z - Math.cos(q.h) * q.v * t; }
    if (planFar(q.k, x, z, me)) ({ x, z } = q); // it can't be sent there
  }
  return { k: q.k, i: q.i, x: Math.round(x), z: Math.round(z), depth: Math.round(depth), ...(q.k === 'd' && { burst: q.burst }), ...(q.on && !q.lost && { lock: q.on }) };
}
// A target has sunk: what was meant for it stays on board
function planSunk(id) {
  const P = hud.plan, gone = P?.shots.filter((q) => q.on === id) ?? []; if (!gone.length) return;
  P.shots = P.shots.filter((q) => q.on !== id); if (interp.latest?.me?.sp) act('plan', { aim: gone.map((q) => ({ i: q.i, off: true })) });
}
// For the message while a strike is under way: when each SLBM leaves, or how many there are and when the next one does
function nukesDue(me) {
  const list = [me.ip, ...(me.iq ?? [])].filter(Boolean), at = (q) => Math.max(0, Math.ceil(q[0]));
  return list.length > 2 ? ` · ${list.length} SLBMs, the next in ${Math.min(...list.map(at))} s` : list.map((q) => ` · ${q[3] ? 'deep ' : ''}SLBM in ${at(q)} s`).join('');
}
function planUndo() {
  const P = hud.plan, { x, z } = hud.mapAt, near = (q) => { const p = q.ship ? hud.shipAt : q; return p ? Math.hypot(p.x - x, p.z - z) : Infinity; }, best = [...P.shots].reverse().sort((a, b) => near(a) - near(b))[0];
  if (best && near(best) < hud.metres(24)) { P.shots = P.shots.filter((q) => q !== best); sound.click(); }
}
function planDo(what) {
  const me = helm(), P = hud.plan; if (!me) return;
  if (what === 'sync') {
    if (me.sp && !me.sp[3]) { refuse('The first missile has left, so Together stays as it is for this strike'); return; }
    P.sync = !P.sync;
    if (me.sp) { act('plan', { sync: P.sync }); if (me.sp[1] && me.ip) hud.note(P.sync ? 'Together on<small>The cruise missiles wait for the SLBM</small>' : 'Together off<small>The cruise missiles leave now</small>', 'ribbons', 3500, 'good'); }
  } else if (what === 'clear') P.shots = []; else if (what === 'go') { planGo(me); return; } else if (what === 'lock') { planLocked(); return; } else P.kind = what;
  sound.click();
}
function planGo(me) {
  if (me.sp) { act('plan', { off: true }); return; }
  const P = hud.plan, shots = P.shots; if (!shots.length) { refuse('Click on the map to give your missiles targets first'); return; }
  if (-me.y > SUB.missileDepth) { refuse(`Rise to ${SUB.missileDepth} m to start the strike. The plan stays as it is`); return; }
  if (shots.some((q) => big(q.k)) && (me.bay || me.bays || me.ip || me.iq)) { refuse(me.ip || me.iq ? 'An SLBM is already being prepared' : 'The bay door is still closing'); return; }
  const bad = shots.find((q) => big(q.k) && !q.ship && planFar(q.k, q.x, q.z, me)); if (bad) { refuse(`${bad.k === 'd' ? 'Deep SLBM' : 'SLBM'}: ${planFar(bad.k, bad.x, bad.z, me)}`); return; }
  act('plan', { sync: P.sync, shots: shots.map((q) => shotAt(q, me)) }); hud.toggleMap();
}
const PLAN_KEYS = { Digit2: 'm', ShiftDigit2: 'h', Digit8: 'n', Digit9: 'd', KeyY: 'sync', KeyL: 'lock', Backspace: 'clear', Enter: 'go', NumpadEnter: 'go' };
// What has left is taken off the plan, the rest stays on it
function planOver(e) {
  if (hud.plan) hud.plan.shots = hud.plan.shots.filter((q) => !e.i?.includes(q.i));
  const sent = e.m - (e.lost ?? 0), lost = e.lost ? `<small>${e.lost} could not be launched: the target is too close or too deep, or none are left</small>` : '';
  if (e.why === 'done') hud.note(`Strike complete${lost}`, 'ribbons', 4000, 'good'); else if (e.why === 'none') refuse('Nothing on the plan can be launched from here');
  else { sound.denied(); hud.note(`${e.why === 'deep' ? 'Too deep. Strike called off' : 'Strike called off'}<small>${sent ? `${sent} cruise missile${sent > 1 ? 's' : ''} launched. ` : ''}${e.n + e.d ? `${e.n + e.d} SLBM${e.n + e.d > 1 ? 's' : ''} launched. ` : ''}The rest stays on board and on the plan</small>`, 'ribbons', 6000, 'bad'); }
}

function fireAnti() {
  const s = interp.latest, me = s?.me;
  if (!me?.alive || s.now < 0) return;
  if (stops(noAnti(facts(me)), { gone: 'All your anti-missile hatches are destroyed', empty: round.practice ? 'Anti-missile missiles are reloading' : 'No anti-missile missiles left', wait: `Next anti-missile ready in ${Math.ceil(me.acd)} s`, deep: `Rise to ${ANTI.depth} m to launch anti-missile missiles` })) return;
  act('anti');
}
function toggleSam() { settings.autoSam = !settings.autoSam; save(); sound.click(); hud.note(`Surface-to-air auto fire ${settings.autoSam ? `on<small>At enemy aircraft you know of, from ${SAM.depth} m or shallower. Each launch shows where you are</small>` : 'off'}`, 'ribbons', 3500, settings.autoSam ? 'good' : ''); }
function toggleAuto() { settings.auto = !settings.auto; save(); sound.click(); hud.note(`Anti-missile auto fire ${settings.auto ? 'on' : `off${play.fly ? '<small>From when you are back in your submarine. While you fly, your crew goes on firing</small>' : ''}`}`, 'ribbons', 2500, settings.auto ? 'good' : ''); }

// What V steps through: torpedoes and missiles, newest first, then aircraft and mines
const ownWeapons = () => { const s = interp.latest, own = (l) => l.filter((q) => q.o).sort((a, b) => b.i - a.i); return s ? [...own([...s.tp, ...s.ml, ...s.an, ...s.sa]), ...own(s.ac), ...own(s.mn)] : []; };
// Sunk, you watch the others: each click or arrow key goes on to another player who is still alive
const survivors = (s) => { const alive = s?.c.filter((c) => c.l === 2 && c.alive) ?? []; return round.players.map((p) => alive.find((c) => c.k === p.id)).filter(Boolean); };
function watchNext(by) {
  const s = interp.latest, list = survivors(s); if (!s?.me || s.me.alive || !list.length) return;
  const k = list.findIndex((c) => c.k === play.watch);
  play.watch = list[k < 0 ? 0 : (k + by + list.length) % list.length].k; sound.click();
}
// Out for the rest of the round, with the free camera if the host allows it
const mayRoam = () => { const me = interp.latest?.me; return !!round && !round.watched && round.roam && !round.practice && !!me && !me.alive; };
const roam = () => { if (!watch.on && mayRoam()) { rideDrone(false); watch.start(survivors(interp.latest)[0]?.k); hud.clearNotes(); } return watch.on; };
const rank = (q) => (q.l ? 2 : q.ak !== undefined ? 1 : 0);
const rideWith = (q) => { play.chase = { id: q.i, last: q, at: performance.now(), missile: q.f !== undefined, anti: q.w !== undefined, air: q.ak !== undefined, rank: rank(q), mine: !!q.l, look: q.l ? null : q.ak !== undefined ? { yaw: -0.29, pitch: -0.23, dist: 1 } : { yaw: 0, pitch: 0, dist: 1 } }; };
const nextWeapon = () => { const l = ownWeapons(); if (!play.chase) return l[0]; const k = l.findIndex((q) => q.i === play.chase.id); return k < 0 ? l.find((q) => rank(q) > play.chase.rank || (rank(q) === play.chase.rank && q.i < play.chase.id)) : l[k + 1]; };

// At periscope depth the view can be from above the water or below it, whichever side the boat is on
const canSwitchSide = (me) => me?.alive && !play.fly && -me.y <= SUB.periscopeDepth && !play.scan && !play.chase && !play.kill;
function switchSide() {
  const me = interp.latest?.me;
  if (!me?.alive || play.scan || play.chase || play.kill || play.fly) return;
  if (!canSwitchSide(me)) { refuse(`Rise to ${SUB.periscopeDepth} m to look above the water`); return; }
  stage.view.side = stage.side > 0 ? -1 : 1; sound.click();
}

// Your own submarine, while there is one to give orders to
const helm = () => { const s = interp.latest; return s?.me?.alive && s.now >= 0 ? s.me : null; };
const towing = (me) => me?.alive && (me.ao || me.ar > 0);
const KEYS = {
  Digit4: () => (hud.bigMap && !hud.strike && helm() ? scanClicks() : droneKey()), KeyN: droneNoise,
  KeyW: () => { if (play.scan) return droneSpeed(1); if (wired()) return; // it steers the torpedo you ride
    if (interp.latest?.me?.qo && play.thr >= QUIET.throttle) return refuse(`Silent running keeps you at ${THROTTLES[QUIET.throttle].name}. Q ends it`); if (towing(interp.latest?.me) && play.thr >= ARRAY.throttle) return refuse(`The towed array holds you at ${THROTTLES[ARRAY.throttle].name}. H reels it in`); play.thr = Math.min(THROTTLES.length - 1, play.thr + 1); play.moved = true; sound.click(); },
  KeyS: () => { if (play.scan) return droneSpeed(-1); if (wired()) return; play.thr = Math.max(0, play.thr - 1); sound.click(); },
  Digit1: fireTorpedo, Digit2: () => fireMissile(), ShiftDigit2: () => fireMissile(undefined, true),
  Digit3: () => { const m = helm(); if (!m) return; if (!stops(noDecoy(facts(m)), { gone: 'All your decoy tubes are destroyed', empty: round.practice ? 'Decoys are being restocked' : 'No decoys left', wait: m.dq[0] > 0 ? 'The next decoy is not ready yet' : `Decoys are reloading. Ready in ${Math.ceil(m.dcd)} s` })) act('decoy'); },
  Digit5: () => { const m = helm(); if (!m) return; if (!stops(noMine(facts(m)), { gone: 'Both your mine hatches are destroyed', empty: round.practice ? 'All your mines are out' : 'No mines left', wait: 'Mine not ready' })) act('mine'); },
  KeyR: dropBuoy, Digit0: callPlane, KeyJ: () => callHeli(), KeyU: () => callJet(), KeyB: takeHeli, KeyK: fireSam, KeyI: planMap, KeyO: toggleDeck,
  Digit7: podKey, Digit8: () => aimIcbm(), Digit9: () => aimIcbm(true), Digit6: fireAnti, KeyZ: toggleAuto,
  KeyF: () => { const m = helm(); if (!m) return; if (m.sys[1] > 0) refuse('Sonar is damaged'); else if (m.pcd > 0) refuse('Ping is recharging'); else act('ping'); },
  KeyQ: () => {
    const m = helm(); if (!m) return;
    if (!m.qo) play.thr = Math.min(play.thr, QUIET.throttle);
    act('quiet'); sound.click(); hud.note(m.qo ? 'Ending silent running' : 'Rigging for silent running', 'ribbons', 2500, m.qo ? '' : 'good');
  },
  KeyH: () => {
    const m = helm(); if (!m) return;
    if (m.acr > 0) { refuse(`The next towed array is ready in ${Math.ceil(m.acr)} s`); return; }
    if (!towing(m)) play.thr = Math.min(play.thr, ARRAY.throttle);
    act('array'); sound.click();
    if (m.ao) hud.note('Reeling in the towed array<small>H again cuts it loose</small>', 'ribbons', 3000); else if (!m.ar) hud.note('Paying out the towed array', 'ribbons', 2500, 'good');
  },
  ShiftC: () => {
    const m = helm(); if (!m) return; if (m.dvt) { act('plunge'); return; }
    if (-m.y > PLUNGE.depth - PLUNGE.least) refuse(`Already near ${PLUNGE.depth} m`); else if (m.dvc > 0) refuse(`Ballast tanks not ready, ${Math.ceil(m.dvc)} s`); else if (-terrain.heightAt(m.x, m.z) - PLUNGE.clear + m.y < PLUNGE.least) refuse('Sea too shallow to dive here'); else act('plunge');
  },
  ShiftSpace: () => { const m = helm(); if (!m) return; if (m.bcd > 0) refuse('Emergency surface is recharging'); else act('blow'); },
  KeyT: lockSuggested, KeyX: switchTarget, KeyP: switchSide,
  KeyV: () => {
    const seen = interp.latest?.me; if (seen && !seen.alive) { if (survivors(interp.latest).length > 1) refuse('Left and right arrows change who you watch'); return; }
    rideDrone(false);
    if (play.kill) { play.skipped = play.kill.id; play.kill = null; return; }
    // Newest first, then the next older one, then back to the submarine
    const mine = nextWeapon();
    if (!mine) { if (play.chase) play.chase = null; else refuse('You have no weapon to watch'); return; }
    rideWith(mine);
    if (mine.l) stage.view.pitch = -0.12; play.watched = true;
  },
  ArrowLeft: () => watchNext(-1), ArrowRight: () => watchNext(1),
  Tab: changeLoad,
  KeyE: () => { // straight back to the submarine, whatever you are looking at
    if (!looking()) return;
    if (play.kill) { play.skipped = play.kill.id; play.kill = null; }
    rideDrone(false); play.chase = null; if (hud.bigMap) hud.toggleMap(); sound.click();
  },
  KeyM: () => hud.toggleMap(ownDrone() ?? interp.latest?.me),
};
const playing = () => round && !paused, looking = () => !!(hud.bigMap || (!eyes.id && (play.kill || play.chase || play.scan)));
// Escape closes what is open: the map with whatever is being aimed on it, or else the camera you are watching. False when there was nothing
let escaped = -1e9;
function closeView() {
  if (!playing() || !looking()) return false; escaped = performance.now();
  if (hud.bigMap) { hud.toggleMap(); sound.click(); } else KEYS.KeyE(); return true;
}
// Full screen: a button while a menu is up, and G at any time
const full = $('#full');
if (!document.documentElement.requestFullscreen) full.remove();
// Browsers leave full screen on Escape, unless the page asks for that key: Chrome and Edge by navigator.keyboard, Firefox and Safari by an option,
// which only those that know it read. Holding Escape still leaves
let escOurs = false, goBack = false, leftFull = -1e9;
const wholeScreen = () => document.documentElement.requestFullscreen({ navigationUI: 'hide', get keyboardLock() { escOurs = true; return 'browser'; } });
function toggleFull() { goBack = false; (document.fullscreenElement ? document.exitFullscreen() : wholeScreen()).catch(() => hud.note('Your browser did not allow full screen', 'feed')); }
full.onclick = () => { toggleFull(); full.blur(); };
document.addEventListener('fullscreenchange', () => { full.firstChild.data = document.fullscreenElement ? 'Leave full screen ' : 'Full screen '; if (document.fullscreenElement) navigator.keyboard?.lock?.(['KeyW', 'KeyT', 'KeyN', 'Tab', 'Escape']).then(() => { escOurs = true; }, () => {}); else { leftFull = performance.now(); navigator.keyboard?.unlock?.(); } }); // there the browser lets go of Ctrl with W

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|SELECT/.test(e.target.tagName)) toggleFull();
  if (/^Control/.test(e.code) && playing() && !e.repeat) { freeCursor(true); return; }
  if (!round || (e.ctrlKey && !cursorFree) || e.metaKey || e.altKey) return;
  if (cursorFree) e.preventDefault(); // Ctrl with a letter is something else to the browser
  if (e.code === 'Escape' && (e.repeat || justEscaped() || closeView())) return;
  if (e.code === 'Escape' && document.pointerLockElement) { document.exitPointerLock(); return; }
  if (e.code === 'Escape') { if (paused) resume(); else pauseScreen(); return; }
  if (!playing()) return;
  if (['Space', 'KeyC', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.shiftKey && !watch.on && !play.fly?.jet && (e.code === 'Space' || e.code === 'KeyC') && !play.keys.has(e.code)) { if (!e.repeat) press(e.code === 'Space' ? 'ShiftSpace' : 'ShiftC'); return; } // the ballast tanks
  if (e.shiftKey && !watch.on && !play.fly && e.code === 'Digit2') { if (!e.repeat) press('Shift' + e.code); return; }
  play.keys.add(e.code);
  if (PLAN_KEYS[e.code] && hud.strike === 'plan') e.preventDefault();
  if (!e.repeat) press(e.code);
});
// What a key does, or a click on the button that shows it
function press(code) {
  if (eyes.id) { eyeKey(code); return; }
  if (watch.on || (!/^Shift/.test(code) && roam())) { watch.press(code); return; }
  if (flight.key(code)) return;
  if (hud.strike === 'jet' && /^Digit[1-5]$/.test(code) && !flight.jet.own()) { pickLoad(JETLOADS[code[5] - 1]); return; }
  if (hud.strike === 'plan' && helm() && PLAN_KEYS[code]) { if (!['Digit2', 'ShiftDigit2', 'Digit8', 'Digit9'].includes(code) || !barred(code)) planDo(PLAN_KEYS[code]); return; }
  if (!(interp.latest?.me?.alive && barred(code))) KEYS[code]?.();
}
// Holding Ctrl lets go of the mouse, so that the buttons on the screen can be clicked
let cursorFree = false;
function freeCursor(on) {
  if (cursorFree === on) return; cursorFree = on; document.body.classList.toggle('free', on);
  if (on) { if (document.pointerLockElement) document.exitPointerLock(); } else if (playing()) lockPointer();
}
const BUTTONS = { flytorp: 'Digit1', flydart: 'Digit2', flydip: 'KeyF', flygun: 'KeyQ', flyback: 'KeyB', torpedo: 'Digit1', missile: 'Digit2', hyper: 'ShiftDigit2', decoy: 'Digit3', scan: 'Digit4', mine: 'Digit5', anti: 'Digit6', rockets: 'Digit7', icbm: 'Digit8', deep: 'Digit9', ping: 'KeyF', array: 'KeyH', quiet: 'KeyQ', blow: 'ShiftSpace', plunge: 'ShiftC', buoy: 'KeyR', plane: 'Digit0', heli: 'KeyJ', sam: 'KeyK', jet: 'KeyU', jetmain: 'Digit2', jetheat: 'KeyQ', jetflare: 'KeyF', jetjam: 'KeyE', jetback: 'KeyU' };
function clickScreen(e) {
  const card = (watch.on || eyes.id) && e.target.closest?.('.player'); if (card) { if (eyes.id) see(card.dataset.id); else watch.follow(card.dataset.id); return; }
  if (eyes.id && e.target !== hud.r.map) return;
  const slot = e.target.closest?.('.slot'), speed = e.target.closest?.('.telegraph span');
  if (e.target === hud.r.map) { if (hud.bigMap) { hud.placePointer(e.clientX, e.clientY); clickMap(e); } else if (e.button === 0) press('KeyM'); return; }
  if (e.button !== 0) return;
  const port = e.target.closest?.('[data-p]'); if (e.target.closest?.('[data-hide]')) { toggleDeck(); return; } if (port) { clickPort(port.dataset.p, e.shiftKey); return; }
  if (speed) setSpeed(hud.tele.indexOf(speed)); else if (e.target.closest?.('.sidehint')) press('KeyP');
  else if (slot && BUTTONS[slot.dataset.w]) press(BUTTONS[slot.dataset.w]);
}
// Only the silos open by hand. An open one makes its launch a little quicker, and nobody else is told
function clickPort(id, all) {
  const me = helm(); if (!me || id[0] !== 'n') return; const n = Number(id.slice(1)), on = !(me.so & (1 << n));
  if (on && -me.y > SUB.missileDepth) { refuse(`Rise to ${SUB.missileDepth} m to open the silos`); return; }
  act('hatch', { n, on, ...(all && { all }) }); if (on) sound.bay(); else sound.click();
}
let topView = true; // hidden with O it stays so only until the page is opened again, or somebody who pressed it by accident would never see it again
function toggleDeck() { topView = !topView; hud.toggleDeck(topView); sound.click(); }
function setSpeed(k) {
  const me = helm(); if (k < 0) return; if (play.scan) { refuse('Press 4 to go back to your submarine first'); return; }
  const most = !me ? 9 : me.qo ? QUIET.throttle : towing(me) ? ARRAY.throttle : 9;
  if (k > most) { refuse(me.qo ? `Silent running keeps you at ${THROTTLES[most].name}. Q ends it` : `The towed array holds you at ${THROTTLES[most].name}. H reels it in`); return; }
  play.thr = k; play.moved = true; sound.click();
}
window.addEventListener('keyup', (e) => { play.keys.delete(e.code); if (e.code === 'Digit7') podUp(true); if (/^Control/.test(e.code)) freeCursor(false); });
window.addEventListener('blur', () => { play.keys.clear(); podUp(false); if (justEscaped() && playing()) pauseScreen(); /* it was another window, not Escape */ if (cursorFree) { if (playing()) pauseScreen(); freeCursor(false); } });
view.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (round) e.preventDefault(); });
// Outside full screen the browser takes Escape for itself and lets go of the mouse. That closes an open view too, and the next click takes the mouse back
const justEscaped = () => performance.now() - escaped < 250;
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement || !round || paused || cursorFree) return;
  if (!justEscaped() && (!document.hasFocus() || !closeView())) { pauseScreen(); return; }
  goBack = !escOurs && (!!document.fullscreenElement || performance.now() - leftFull < 500); hud.note('Click to take the mouse back', 'ribbons', 4000);
});
let buttons = 0;
// A click on the large map, at the pointer
function clickMap(e) {
  if (eyes.id) return; if (watch.on) { watch.clickMap(e); return; }
  if (!interp.latest?.me?.alive) return;
  if (e.button === 2) { if (helm()) { if (hud.strike === 'plan') planUndo(); else guideTorpedo(); } return; }
  if (e.button !== 0) return;
  if (hud.strike === 'plan') planClick(); else if (hud.strike === 'tomahawk') fireTomahawk(interp.latest.me, { ...hud.mapAt }); else if (hud.strike === 'cruise' || hud.strike === 'hyper') fireMissile({ ...hud.mapAt }, hud.strike === 'hyper'); else if (hud.strike === 'rockets') fireRockets({ ...hud.mapAt }); else if (hud.strike === 'heli') callHeli({ ...hud.mapAt }); else if (hud.strike === 'jet') callJet({ ...hud.mapAt }); else if (hud.strike) launchIcbm(); else if (hud.overPlanButton()) planMap(); else if (hud.overScan()) scanClicks(); else if (hud.scanOn) sendDrone(e.shiftKey); else pickOnMap();
}
window.addEventListener('mousedown', (e) => {
  buttons = e.buttons;
  if (!playing() || screen.contains(e.target)) return;
  sound.start();
  if (cursorFree) { e.preventDefault(); clickScreen(e); return; }
  if (!document.pointerLockElement) { if (goBack) { goBack = false; if (!document.fullscreenElement) wholeScreen().catch(() => {}); } lockPointer(); return; }
  if (hud.bigMap && (watch.on || interp.latest?.me?.alive) && e.button !== 1) { clickMap(e); return; }
  if (e.button === 1) { e.preventDefault(); return; } if (eyes.id) return;
  if (watch.on || roam()) { if (e.button === 0) watch.pick(); return; }
  if (e.button === 0 && play.fly && !play.kill) { flight.drop(); return; }
  if (e.button === 0) { if (interp.latest?.me?.alive) { if (!barred('Digit1')) fireTorpedo(); } else watchNext(1); }
});
window.addEventListener('mouseup', (e) => { buttons = e.buttons; if (e.button === 0 && !play.keys.has('Digit7')) podUp(true); });
window.addEventListener('mousemove', (e) => {
  if (cursorFree && playing()) { if (hud.bigMap && e.target === hud.r.map) { if (e.buttons & 4) hud.dragMap(e.movementX, e.movementY); else hud.placePointer(e.clientX, e.clientY); } return; }
  if (!playing() || !(document.pointerLockElement || e.buttons)) return;
  if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; // some browsers report a jump on lock
  if (hud.bigMap && (watch.on || interp.latest?.me?.alive)) { hud[e.buttons & 4 ? 'dragMap' : 'pointMap'](e.movementX * settings.sensitivity, e.movementY * settings.sensitivity); return; }
  const v = stage.view, k = 0.0021 * settings.sensitivity * (1 - v.zoom * 0.68);
  if (watch.on) { watch.turn(e.movementX * k, e.movementY * k); return; } if (eyes.look) return; // their own mouse turns it
  const l = (play.kill ?? play.chase)?.look; if (l) { l.yaw = wrapAngle(l.yaw + e.movementX * k); l.pitch = clamp(l.pitch - e.movementY * k, -1.45, 1.2); return; } // round whatever you are watching
  v.yaw = wrapAngle(v.yaw + e.movementX * k);
  v.pitch = clamp(v.pitch - e.movementY * k, -1.35, 0.9);
});
window.addEventListener('wheel', (e) => { if (!playing()) return; if (hud.bigMap) { const turn = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : 1); if (e.shiftKey || !wheelDepth(turn)) hud.zoomMap(turn); return; } if (watch.on) { watch.wheel(e.deltaY * (e.deltaMode === 1 ? 33 : 1)); return; } if (eyes.look) return; const l = (play.kill ?? play.chase)?.look; if (l) { l.dist = clamp(l.dist * Math.exp(e.deltaY * 0.0009), 0.6, 4); return; } stage.view.dist = clamp(stage.view.dist * Math.exp(e.deltaY * 0.0009), 75, 330); }, { passive: true });
window.addEventListener('resize', () => { stage?.resize(); hud?.resize(); }); // also comes while the game is still loading
window.addEventListener('beforeunload', (e) => { if (cursorFree || (session?.isHost && !session.alone && lobby?.players.length > 1)) e.preventDefault(); }); // with Ctrl held, W would close the game
window.addEventListener('pagehide', () => { if (session?.isHost) session.close(); });

// The torpedo you are watching, while you can steer it
function wired() {
  if (!play.chase || play.kill || !interp.latest?.me?.alive) return null;
  const t = interp.latest.tp.find((q) => q.i === play.chase.id); return t?.wr ? t : null;
}
// Send the torpedo you are watching, or else the newest one on its wire, to the spot on the map
function guideTorpedo() {
  const t = wired() ?? interp.latest.tp.filter((q) => q.o && q.wr).sort((a, b) => b.i - a.i)[0];
  if (!t) { refuse('You have no torpedo on a wire'); return; }
  act('guide', { i: t.i, x: hud.mapAt.x, z: hud.mapAt.z }); sound.click(); hud.note('Torpedo on its way there', 'ribbons', 2500, 'good');
}

function sendHelm() {
  // While you fly the drone the submarine holds its course. With its fake noise on, the drone takes the submarine's keys.
  const k = play.keys, down = (...c) => c.some((q) => k.has(q)), on = (...c) => !play.scan && !play.fly && down(...c), sail = play.scan && ownDrone()?.q;
  const drud = sail ? (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) : undefined, ddive = sail ? (down('Space', 'ArrowUp') ? 1 : 0) - (down('KeyC', 'ArrowDown') ? 1 : 0) : undefined, dthr = sail ? play.dthr ?? undefined : undefined;
  // While you ride a torpedo on its wire all the steering keys are for the torpedo, and the submarine holds its course, depth and speed
  const fish = wired(), arrow = (c) => !fish && on(c);
  const frud = fish ? (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0) : 0, fdive = fish ? (down('ArrowUp', 'KeyW', 'Space') ? 1 : 0) - (down('ArrowDown', 'KeyS', 'KeyC') ? 1 : 0) : 0;
  const rud = (arrow('KeyD') || arrow('ArrowRight') ? 1 : 0) - (arrow('KeyA') || arrow('ArrowLeft') ? 1 : 0);
  const dive = (arrow('Space') || arrow('ArrowUp') ? 1 : 0) - (arrow('KeyC') || arrow('ArrowDown') ? 1 : 0);
  if (dive) play.dived = true;
  const fly = flight.stick();
  const scan = play.scan ? Math.round(stage.view.yaw * 100) / 100 : undefined, s = `${play.thr},${rud},${dive},${scan},${settings.auto},${settings.autoSam},${drud},${ddive},${dthr},${fish?.i},${frud},${fdive}${fly ? `,${fly.f},${fly.s},${fly.u},${fly.h},${fly.p},${fly.g},${fly.d}` : ''}`;
  // Repeat now and then in case the host just restarted the round
  if (performance.now() - play.sentAt < (s === play.sent ? 500 : (scan !== undefined && !sail) || fly ? 50 : 0)) return;
  play.sent = s; play.sentAt = performance.now();
  session.send({ t: 'in', thr: play.thr, rud, dive, scan, auto: settings.auto, autoSam: settings.autoSam, drud, ddive, dthr, ...(fly && { fly }), ...(frud || fdive ? { fish: fish.i, frud, fdive } : {}) });
}

function hintText(s) {
  if (!s?.me?.alive || s.now < 0) return s?.now < 0 ? 'W and S set your speed · A and D steer · C dives' : '';
  if (!play.moved) return 'Press W to speed up and S to slow down. Faster is louder.';
  if (!play.dived) return 'Hold C to dive or Space to rise.';
  if (!play.contacts.size && s.now > (round.practice ? 12 : 25) && s.now < 60) return 'Nothing heard yet. Slow down to listen, hold ' + SUB.periscopeDepth + ' m for ' + SATELLITE.time + ' seconds for a satellite report, or press F to ping.';
  if (!play.lock && play.suggest && !play.fired) return 'Press T to lock the suggested target, or X to pick another.';
  if (!play.fired && play.contacts.get(play.lock)?.l === 2) return 'Click to fire a torpedo at your locked target, or press 2 near the surface for a missile.';
  return '';
}

// ---- main loop ---------------------------------------------------------------
const target = new THREE.Vector3();
let last = performance.now(), slow = 0, gap = 0, groaned = 0, idleYaw = 0.6;
function frame(t = performance.now()) {
  gap = (t - last) / 1000;
  const dt = Math.min(0.1, Math.max(0.001, gap));
  last = t;
  if (round) gameFrame(dt, t); else idleFrame(dt);
  stage.render();
}
// One picture that fails is left out. When none succeeds any more, that is said, instead of leaving a picture that stands still
let failed = 0;
function draw(t) { try { frame(t); failed = 0; } catch (e) { faults.report(round ? 'Picture in a match' : 'Picture', e); if (++failed >= 90) stopped(); } }
function stopped() {
  stage.renderer.setAnimationLoop(null); if (document.pointerLockElement) document.exitPointerLock(); sound.setVolume(0); hudEl.hidden = true;
  show(`<main class="menu"><h2>Something went wrong</h2><p class="error" role="alert">${STOPPED}</p><button class="primary" id="reload">Reload</button>${COPY}</main>`, 'over'); $('#reload').onclick = () => location.reload();
}
// The driver takes the graphics away after a crash or a long sleep. three.js puts everything back if it comes again
function watchGraphics() {
  let gone = 0; view.addEventListener('webglcontextlost', () => { faults.report('Graphics', new Error('The graphics card was taken away')); gone = setTimeout(stopped, 6000); }); view.addEventListener('webglcontextrestored', () => clearTimeout(gone));
}
// The browser asks for a picture as often as the screen can show one. In a round it always gets one. Behind the menus 60 a second are plenty, and 15 while another
// window is in use. Only the drawing waits: the host of a match counts its own time (net/host-worker.js)
const MENU = 1000 / 60, AWAY = 1000 / 15;
let due = 0;
function tick(t) {
  if (!round) { const every = document.hasFocus() ? MENU : AWAY; if (t < Math.min(due, last + every) - 1) return; due = Math.max(due + every, t); }
  draw(t);
}
function idleFrame(dt) {
  if (shows?.on) { shows.frame(dt); hear({ on: false }); return; }
  // Behind the menus: a submarine lying still on the surface near an island
  idleYaw += dt * 0.025;
  idleState.now += dt;
  Object.assign(stage.view, { yaw: idleYaw, pitch: -0.1, dist: 150, zoom: 0 });
  stage.clock = null; stage.update(dt, idleState, target.set(idleState.me.x, idleState.me.y, idleState.me.z));
  hear({ on: false });
}
const idleState = { now: 0, me: { x: -60, y: -SUB.surfaceDepth, z: 330, h: -0.9, p: 0, r: 0, v: 0, vy: 0, rud: 0, alive: true }, c: [], tp: [], ml: [], dc: [], mn: [] };
// The nearest place to where it usually lies with water all round it: on another map there may be an island there
function berth() {
  const deep = (x, z) => { for (let a = 0; a < 6.28; a += 0.5) if (terrain.heightAt(x + Math.sin(a) * 170, z + Math.cos(a) * 170) > -30) return false; return terrain.heightAt(x, z) < -40; };
  for (let r = 0; r < 900; r += 40) for (let a = 0; a < 6.28; a += 0.4) { const x = -60 + Math.sin(a) * r, z = 330 + Math.cos(a) * r; if (deep(x, z)) { idleState.me.x = x; idleState.me.z = z; return; } }
}

// Tell the sound where you are listening from: the camera, wherever it is looking
const facing = new THREE.Vector3();
// The light of the orbital ship hums, louder the nearer it is, and its missile tears the air on the way down
function hearOrbital(state) {
  const { pass: p, m } = state?.ob ?? {}, now = state?.now ?? 0, c = stage.camera.position; let near = 0, pan = 0;
  for (const q of sheetsAt(p, now)) { const k = clamp(1 - awayFrom(q, c.x, c.z) / 900, 0, 1); if (k > near) { near = k; pan = sound.at((q[0] + q[2]) / 2, 0, (q[1] + q[3]) / 2).pan; } }
  sound.sheets(near, pan * 0.6 * (1 - near));
  if (p && play.scan !== p.at) { play.scan = p.at; if (now - p.at < 2) sound.sheetOn(sound.at(p.x, 0, p.z, 3200)); }
  if (m && play.fall !== m.at && now >= m.at + ORBITAL.lock) { play.fall = m.at; if (now < m.at + ORBITAL.lock + 2) { const f = fallAt(m, lands(m)); sound.orbitFall(sound.at(f.x, 200, f.z, 3000)); } }
  const w = state?.ob?.w, f = w && stage.orbital.wing; if (!w || !f) { play.wreck = null; return; }
  if (play.wreck?.at !== w.at) play.wreck = { at: w.at, was: now, roar: now > w.at + 14 };
  const q = play.wreck, since = now - w.at - FALL.wing, was = q.was - w.at - FALL.wing; q.was = now;
  if (!q.roar && now > w.at + ORBITAL.down - 13) { q.roar = true; sound.orbitFall(sound.at(w.tx, 200, w.tz, 3600)); }
  if (since - was < 1) { // the broken wing: each part of it as it meets the water, and then the sea floor
    f.hits.forEach((h, i) => { if (h && i % 3 === 0 && h.s > was && h.s <= since) sound.splash(sound.at(f.x + f.cx * h.d, 0, f.z + f.cz * h.d, 2600), 1.2); });
    f.lands.forEach((h, i) => { if (h && i % 4 === 0 && h.s > was && h.s <= since) sound.boom(sound.at(f.x + f.cx * h.d, f.y, f.z + f.cz * h.d, 1400), 0.5); });
  }
}
function hear(state) { hearOrbital(state); stage.camera.getWorldDirection(facing); sound.listen(stage.camera.position, Math.atan2(facing.x, -facing.z), stage.under); sound.ambience(state); }
// The roar of the nearest jet and its gun, from the inside while you fly it
function jetSounds(s, pilot) {
  const jets = (s?.ac ?? []).filter((q) => q.ak === 2 && !q.fa && (q.dk === undefined || q.th > 0.5)), own = pilot?.ak === 2, near = own ? { own, of: pilot } : nearest(jets, 2600), gun = own && pilot.gu ? { own } : nearest(jets.filter((q) => q.gu), 2200);
  return { fighter: near && { ...near, burn: near.of.bu ?? 0 }, cannon: gun, gunner: stage.door ? stage.door.fire && { own: true } : nearest((s?.ac ?? []).filter((q) => q.gn?.[3]), 1500) };
}
// The nearest of these to you, and where it is
function nearest(list, range) { let best = null, low = Infinity; const c = stage.camera.position; for (const q of list) { const d = Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z); if (d < low && d < range) { low = d; best = q; } } return best && { ...sound.at(best.x, best.y, best.z, range), of: best }; }

// A frame for whoever only watches
function watchFrame(dt, t, s) {
  const v = stage.view; v.aim = false; v.zoom += ((playing() && buttons & 2 && !hud.bigMap ? 1 : 0) - v.zoom) * Math.min(1, dt * 12);
  watch.look(s); stage.chase = stage.kill = stage.scan = null;
  stage.clock = round.day ? s?.now ?? 0 : null; stage.update(dt, s, null); stage.ringSea(null, []);
  if (status) hud.alert('net', esc(status));
  if (playing() && !document.pointerLockElement && !cursorFree) hud.alert('click', 'Click to look around', 'ok');
  if (play.banner && t < play.banner.until) hud.alert('banner', `<strong>${esc(play.banner.title)}</strong>${esc(play.banner.text)}`, 'banner');
  if (s && s.now < 0) hud.alert('count', `<strong>${Math.ceil(-s.now)}</strong>${round.watched ? 'The match is about to start' : 'Get ready'}`, 'banner');
  if (s?.ob?.m) hud.alert('orbit', `Orbital strike in ${Math.max(0, Math.ceil(lands(s.ob.m) - s.now))} s`);
  const contacts = (s?.c ?? []).filter((c) => c.l === 2 && c.alive);
  hud.update({ me: undefined, now: s?.now ?? -1, round: round.n, practice: round.practice, custom: true, limit: limitOf(round), sweeps: round.sweeps, ffa: round.ffa, terrain, watched: true });
  hud.drawMap({ me: undefined, contacts, state: s && { ...s, me: undefined }, yaw: v.yaw, players: round.players, meId, eye: watch.pos });
  hud.drawOverlay({ stage, me: undefined, contacts: [], state: null, players: round.players, yaw: v.yaw, zoom: v.zoom, spectating: true, bare: watch.bare });
  if (watch.marks && !hud.bigMap && !paused) drawWatch(hud, { stage, watch, W: window.innerWidth, H: window.innerHeight }); watch.words(t);
  const ship = nearest(contacts, 900);
  hear({
    on: false, ship: ship && { ...ship, speed: Math.min(1, Math.abs(ship.of.v ?? 0) / SUB.vmax) }, fish: nearest(s?.tp ?? [], 700), jet: nearest((s?.ml ?? []).filter((m) => m.f === 3 || m.f === 6), 420),
    rotor: nearest((s?.ac ?? []).filter((q) => q.ak === 1 && !q.fa && !(q.rp < 0.4)), 1500), ...jetSounds(s, null), plane: nearest((s?.ac ?? []).filter((q) => !q.ak && !q.fa), 1600),
    whale: nearest((s?.tr ?? []).filter((q) => !q.k && q.s), 1700), warship: nearest((s?.tr ?? []).filter((q) => q.w && q.v > 0.8 && q.y > -8), 1700), freighter: nearest((s?.tr ?? []).filter((q) => q.k && !q.w && q.v > 0.8 && q.y > -8), 1300),
  });
}
function gameFrame(dt, t) {
  const s = interp.sample(t / 1000), me = s?.me; if (s) { drawn = s.now; ripe(); }
  jetBooms(s, stage.camera.position);
  if (eyes.id) { playFrame(dt, t, s, me); keepUp(dt); return; }
  if (watch.on && me?.alive) watch.stop(); else if (!watch.on && t - play.dead > 6000) roam();
  if (watch.on) { watchFrame(dt, t, s); keepUp(dt); return; }
  playFrame(dt, t, s, me); keepUp(dt);
}
function playFrame(dt, t, s, me) {
  const pilot = flight.update(s); // your helicopter, while you are at its stick
  const v = stage.view, seen = !!eyes.id, short = (text) => (seen ? text.replace(/ · (V|E|4|B|W S|N) .*$/, '') : text); // the keys in it are the player's
  if (seen) eyes.follow(s, dt, pilot); else if (playing()) sendHelm();
  v.aim = !!seaAiming(me);
  v.zoom += (((eyes.look ? eyes.zoom : playing() && buttons & 2) && !hud.bigMap ? 1 : 0) - v.zoom) * Math.min(1, dt * 12);

  let watching = null;
  if (me?.alive) play.watch = null;
  else if (me && (play.watch || t - play.dead > 5000)) { // your own wreck first, unless you go on sooner
    const list = survivors(s); watching = list.find((c) => c.k === play.watch) ?? list[0] ?? null; play.watch = watching?.k ?? null;
    if (watching) hud.alert('watch', `Watching ${who(watching.k)}${list.length > 1 ? ' · left and right arrows change player' : ''}`, 'ok');
  }
  const at = watching ?? me;
  if (at) target.set(at.x, at.y, at.z);
  if (pilot) target.set(pilot.x, pilot.y, pilot.z);
  // Kill cam: ride with a torpedo that is about to sink its target, live. A miss or a decoy ends it.
  const shot = me?.alive && (!eyes.look || eyes.look.k) && [...s.tp, ...s.ml].find((q) => q.o && q.ks && q.i !== play.skipped);
  if (shot && (!play.kill || play.kill.id === shot.i || play.kill.over)) play.kill = { look: play.kill?.id === shot.i ? play.kill.look : (play.chase?.id === shot.i && play.chase.look) || { yaw: 0, pitch: 0, dist: 1 }, id: shot.i, target: shot.ks, last: shot, at: t, missile: shot.f !== undefined, prey: play.kill?.id === shot.i ? play.kill.prey : null, preyH: play.kill?.id === shot.i ? play.kill.preyH : undefined };
  else if (play.kill) {
    if (play.sunk.has(play.kill.target)) { if (!play.kill.over) Object.assign(play.kill, { over: true, at: t }); if (t - play.kill.at > 8000) play.kill = null; } else if (t - play.kill.at > 250) play.kill = null;
  }
  if (play.fell && me?.alive && !play.chase && !play.kill) play.chase = { id: play.fell.i, last: play.fell, at: t, air: true, look: { yaw: -0.29, pitch: -0.23, dist: 1 } }; // shot down while you flew it: stay with it to the sea
  play.fell = null;
  if (play.chase) {
    const m = (play.chase.mine ? s?.mn : play.chase.missile ? s?.ml : play.chase.anti ? s && [...s.an, ...s.sa] : play.chase.air ? s?.ac : s?.tp)?.find((q) => q.i === play.chase.id);
    if (m) Object.assign(play.chase, { last: m, at: t }); else if (t - play.chase.at > (play.chase.last.dp ? ((stage.deepNuke.of(play.chase.last)?.surfacing ?? 6) + (stage.deepNuke.of(play.chase.last)?.spent > 0.5 ? 5 : 14)) * 1000 : play.chase.last.b ? 14000 : play.chase.last.nk && stage.deepNuke.of(play.chase.last) ? (stage.deepNuke.of(play.chase.last).surfacing + (stage.deepNuke.of(play.chase.last).spent > 0.5 ? 5 : 11)) * 1000 : play.chase.last.fa ? 5000 : 2600)) play.chase = null; // stay for the impact
  }
  stage.chase = play.chase && { ...play.chase.last, ...(!play.chase.air && { turn: play.chase.look }), ...(play.chase.mine ? { mine: true, over: play.chase.at !== t } : play.chase.air ? { f: 3, p: 0, look: play.chase.look, wide: play.chase.last.ak === 2 ? 1.5 : play.chase.last.ak ? 1.3 : 2.6, over: play.chase.at !== t } : play.chase.missile || play.chase.anti ? (play.chase.at === t ? (play.chase.anti ? { f: play.chase.last.w ? 0 : 3, quick: true } : {}) : play.chase.last.dp ? { f: 4, over: true } : play.chase.last.y > 12 || play.chase.last.b ? { f: 3, over: true } : { f: 4 }) : { over: play.chase.at !== t }) };
  const prey = play.kill && s.c.find((c) => c.k === play.kill.target && c.l === 2);
  if (prey) Object.assign(play.kill, { prey: { x: prey.x, y: prey.y, z: prey.z }, preyH: prey.h });
  stage.kill = play.kill;
  const drone = s?.sd?.find((d) => d.o), riding = play.scan && !play.kill ? drone : null;
  if (play.scan && me && !me.alive) rideDrone(false);
  stage.scan = riding;
  stage.clock = round.day ? s?.now ?? 0 : null; stage.update(dt, s, at ? target : null);
  const sea = v.aim ? seaTarget(me) : null; stage.ringSea(sea, (s?.ml ?? []).filter((m) => m.at).map((m) => m.at));

  const contacts = [...play.contacts.values()].map((c) => { if (c.ship) { const o = s?.tr?.find((e) => `f${e.i}` === c.k); return o ? { ...c, x: o.x, y: o.y - 6, z: o.z } : c; } const q = !c.lost && c.b === undefined && s?.c.find((o) => o.k === c.k); return q && q.b === undefined ? q : c; });
  const aim = me?.alive && s.now >= 0 ? handAim(me) : null;

  if (play.chase?.last.fa && !play.kill) hud.alert('chase', short(`Your ${play.chase.last.ak === 2 ? 'jet' : play.chase.last.ak ? 'helicopter' : 'radar plane'} was shot down · E back to your submarine`), 'bad');
  else if (play.kill) hud.alert('kill', short(play.kill.over ? 'Target destroyed · V to return' : 'Kill shot · V to skip'), 'ok');
  else if (play.chase) hud.alert('chase', short(`Watching your ${play.chase.mine ? 'mine' : play.chase.missile ? (play.chase.last.k ? 'Tomahawk' : play.chase.last.hy ? `hypersonic missile, Mach ${((play.chase.last.v ?? 0) / HYPER.sound).toFixed(1)}` : 'missile') : play.chase.air ? (play.chase.last.ak === 2 ? 'jet' : play.chase.last.ak ? 'helicopter' : 'radar plane') : play.chase.anti ? (s?.sa.some((q) => q.i === play.chase.id) || play.chase.sam ? ((play.chase.sam = true), 'surface-to-air missile') : 'anti-missile missile') : play.chase.last.nd ? 'Needle' : play.chase.last.nk ? 'nuclear torpedo' : 'torpedo'} · V ${nextWeapon() ? 'for the next one · E back to your submarine' : 'to return'}`), 'ok');
  else if (riding?.q) {
    hud.alert('scan', `SeaScan as a submarine · ${THROTTLES[play.dthr ?? riding.thr].name} · ${Math.round(riding.v / KNOT)} kn · ${Math.round(-riding.y)} m deep${Math.abs(riding.oy - riding.y) > 3 ? `, going to ${Math.round(-riding.oy)} m` : ''} · battery ${riding.bat} s`, 'ok');
    if (!seen) hud.alert('sail', `W S speed · A D steer · Space C rise, dive · N noise off · 4 or E leave it`, 'ok');
  } else if (riding) hud.alert('scan', short(riding.f < 1 ? 'SeaScan launching' : `SeaScan · battery ${riding.bat} s · N ${riding.q ? 'stops the fake noise' : 'fake submarine noise'} · 4 or E leave on watch`), 'ok');
  // Aircraft of yours can fly on, but only talk to you through your mast or a buoy
  const flying = me?.alive && s.ac.some((q) => q.o && !q.fa); if (flying && play.linked && !me.lk) hud.note('Lost contact with your aircraft<small>' + (me.bw ? 'Your buoy is still on its way up' : 'Rise to ' + SUB.periscopeDepth + ' m or release a buoy with R') + '</small>', 'ribbons', 5000, 'bad'); play.linked = flying && !!me.lk;
  // An enemy drone comes into view
  const spy = me?.alive && s.sd.find((d) => !d.o); if (spy && spy.i !== play.spy) hud.note('Enemy SeaScan spotted', 'feed', 6000, 'warn'); if (spy) play.spy = spy.i;
  if (status) hud.alert('net', esc(status));
  if (playing() && !document.pointerLockElement && !cursorFree && !eyes.look) hud.alert('click', seen ? 'Click to look around' : 'Click to take the helm', 'ok');
  // The missile that will reach you first
  const incoming = me?.alive && s.now > 0 ? s.ml.filter((q) => q.in !== undefined).sort((a, b) => a.in - b.in)[0] : null;
  if (me?.alive && s.now > 0) {
    const homing = s.tp.filter((q) => !q.o && q.hm);
    if (homing.length) {
      const d = Math.min(...homing.map((q) => Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z)));
      // Turning hard and changing depth works best a few seconds before it hits
      const q = homing.reduce((a, b) => (Math.hypot(b.x - me.x, b.y - me.y, b.z - me.z) < Math.hypot(a.x - me.x, a.y - me.y, a.z - me.z) ? b : a)), left = d / Math.max(20, (q.nd ? 130 : q.nk ? NUKETORP.speed : TORPEDO.speed) - me.v * Math.cos(q.h - me.h));
      if (!q.nk) hud.alert('homing', `${q.nd ? 'Needle coming straight at you' : 'Torpedo homing on you'} · ${Math.round(d / 10) * 10} m${left < (q.nd ? 8 : 5) ? (q.nd ? ' · turn or change depth now' : ' · turn hard and change depth now') : ''}`, 'danger');
    }
    { // a nuclear torpedo near you, whether it has found you or not, and your own once you are where it would reach you
      let near = null, least = 1e9; for (const q of s.tp) if (q.nk && (!q.o || q.nk === 2)) { const d = Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z); if (d < (q.o ? NUKETORP.radius + 30 : NUKETORP.warn) && d < least) { near = q; least = d; } }
      if (near) hud.alert('nuketorp', `${near.o ? 'Your own nuclear torpedo' : near.hm ? 'Nuclear torpedo homing on you' : 'Nuclear torpedo'} · ${Math.round(least / 10) * 10} m · ${near.o ? 'too close, get away from it' : near.nk === 1 ? 'warhead still asleep' : 'turn away and go to full speed'}`, 'danger');
    }
    if (incoming) {
      const left = incoming.in, far = Math.hypot(incoming.x - me.x, incoming.y - me.y, incoming.z - me.z), b = bearingTo(me.x, me.z, incoming.x, incoming.z), side = wrapAngle(b - v.yaw);
      const where = Math.abs(side) < 0.6 ? 'ahead' : Math.abs(side) > 2.5 ? 'behind you' : side > 0 ? 'to your right' : 'to your left';
      const todo = !incoming.hy && !incoming.k && -me.y >= MISSILE.deepest ? ' · you are too deep for it' : me.an <= 0 || incoming.f === 4 ? '' : -me.y > ANTI.depth ? ` · rise to ${ANTI.depth} m to shoot it down` : play.fly ? ' · your crew will shoot at it' : (seen ? eyes.auto : settings.auto) ? ' · auto fire is on' : far > ANTI.range ? ' · not in range yet' : s.an.some((q) => q.o) || me.acd > 0 ? '' : ' · press 6';
      hud.alert('missile', `Incoming ${incoming.hy ? 'hypersonic missile' : 'missile'} ${where}, bearing ${String(Math.round((b * 180) / Math.PI + 360) % 360).padStart(3, '0')} · ${Math.max(0, Math.ceil(left))} s${incoming.hy && incoming.f !== 4 ? ' · turn and dive now' : todo}`, 'danger');
      if (t > (play.pips ?? 0)) { play.pips = t + clamp(left * 170, 640, 1500); sound.incoming(); }
    }
    if (s.ob?.w && s.now < s.ob.w.at + ORBITAL.down) {
      const w = s.ob.w, d = Math.hypot(w.tx - me.x, w.tz - me.z), deep = -me.y >= ORBITAL.under * ORBITAL.crash, left = Math.max(0, Math.ceil(w.at + ORBITAL.down - s.now));
      hud.alert('orbit', `The orbital ship hits the sea in ${left} s, ${Math.round(d / 50) * 50} m from you${d < 700 && !deep ? ` · get away or dive below ${Math.ceil((ORBITAL.under * ORBITAL.crash) / 10) * 10} m` : ''}`, d < 700 && !deep ? 'danger' : '');
    } else if (s.ob?.m) {
      const m = s.ob.m, left = Math.max(0, Math.ceil(lands(m) - s.now)), d = Math.hypot(m.x - me.x, m.z - me.z), deep = -me.y >= ORBITAL.under, b = bearingTo(me.x, me.z, m.x, m.z), way = String(Math.round((b * 180) / Math.PI + 360) % 360).padStart(3, '0');
      hud.alert('orbit', d < 900 && !deep ? `Orbital strike ${d < 150 ? 'on this spot' : `${Math.round(d / 50) * 50} m from you`} in ${left} s · get away or dive below ${ORBITAL.under} m` : `Orbital strike in ${left} s · ${d < 900 ? 'you are deep enough' : `${km(d)} away, bearing ${way}`}`, d < 900 && !deep ? 'danger' : '');
    } else if (s.ob?.pass && -me.y <= ORBITAL.sees + 5) {
      const d = Math.min(...sheetsAt(s.ob.pass, s.now).map((q) => awayFrom(q, me.x, me.z)));
      if (d < 600) hud.alert('orbit', `Orbital scan ${Math.round(d / 50) * 50} m away · dive below ${ORBITAL.sees} m`, 'danger');
    } else if (s.ob?.nx?.at && -me.y <= ORBITAL.sees + 5) { // told by your radar plane
      const d = nearPass(s.ob.nx, me.x, me.z), left = Math.max(0, Math.ceil(s.ob.nx.at - s.now)); if (d < 150) hud.alert('orbit', `Orbital scan here in ${left} s · dive below ${ORBITAL.sees} m or get out of its way`, 'danger');
    }
    const nuke = s.ml.filter((q) => q.b && q.left !== undefined).sort((a, b) => a.left - b.left)[0];
    if (nuke?.sk) hud.alert('nuke', `${nuke.o ? 'Your' : 'An'} SLBM reaches the orbital ship in ${Math.max(0, Math.ceil(nuke.left))} s`, nuke.o ? 'ok' : '');
    else if (nuke && !nuke.o) hud.alert('nuke', `Enemy SLBM comes down in ${Math.max(0, Math.ceil(nuke.left))} s`, 'danger'); // which kind it is, nobody but its owner knows
    else if (nuke) {
      const from = nuke.to?.[2], off = nuke.dp && nuke.to ? Math.hypot(nuke.to[0] - me.x, nuke.to[1] - me.z, from + me.y) : 0, open = nuke.dp && deepShelter(off, DEEPNUKE.calm[0], from) > DEEPNUKE.top + 0.05, safe = nuke.dp ? !open && -me.y <= DEEPNUKE.calm[0] : -me.y >= ICBM.safe, own = nuke.o && nuke.to && Math.hypot(nuke.to[0] - me.x, nuke.to[1] - me.z) > (nuke.dp ? DEEPNUKE.radius : ICBM.radius) + 60;
      hud.alert('nuke', `Your ${nuke.dp ? 'deep ' : ''}SLBM ${nuke.dp ? `goes off ${from ? `${from} m down ` : ''}` : 'hits '}in ${Math.max(0, Math.ceil(nuke.left))} s${own ? '' : nuke.dp ? safe ? ' · you are shallow enough' : open ? ' · get away from it' : ` · come up to ${DEEPNUKE.calm[0]} m or get away` : safe ? ' · you are deep enough' : ` · dive below ${ICBM.safe} m`}`, own || safe ? 'ok' : 'danger');
    } else if (play.doors && t < play.doors.until && -me.y <= SUB.periscopeDepth) hud.alert('nuke', `${who(play.doors.who)} is opening SLBM doors`, 'danger');
    if (me.ph === 2 && me.pd?.[1] < 1) hud.alert('pod', `Canister launcher rising · stay on the surface · 7 puts it away`);
    else if (me.sp) hud.alert('bay', `Strike under way${me.sp[1] ? ` · ${me.sp[0]} of ${me.sp[1]} cruise missiles launched` : ''}${nukesDue(me)} · stay above ${ICBM.abort} m`);
    else if (me.ip) hud.alert('bay', `${me.ip[0] > ICBM.doors ? 'Preparing SLBM' : 'Bay doors opening'} · launch in ${Math.max(0, Math.ceil(me.ip[0]))} s · ${me.ip[4] ? `aimed at the orbital ship · stay above ${ICBM.abort} m` : Math.hypot(me.ip[1] - me.x, me.ip[2] - me.z) < (me.ip[3] ? DEEPNUKE.radius : ICBM.radius) + 60 ? 'you are inside its blast area' : `stay above ${ICBM.abort} m`} · ${me.ip[3] ? '9' : '8'} calls it off`);
    if (me.flr > 0) hud.alert('flare', `Your launch shows you to enemies within ${ANTI.heard / 1000} km`);
    const deepest = me.cr ?? SUB.crushDepth, weak = deepest < SUB.crushDepth - 4;
    if (weak && deepest < (play.deepest ?? SUB.crushDepth) - 12) hud.note(`Hull weakened<small>Stay above ${deepest} m</small>`, 'ribbons', 5000, 'warn');
    if (!weak || Math.abs(deepest - (play.deepest ?? SUB.crushDepth)) > 12) play.deepest = deepest;
    if (-me.y > deepest - 25) { hud.alert('deep', -me.y > deepest ? `Hull is being crushed. Rise${weak ? ` above ${deepest} m` : ''} now.` : weak ? `Close to ${deepest} m, as deep as your damaged hull can go` : 'Close to crush depth', -me.y > deepest ? 'danger' : 'warn'); if (-me.y > deepest && t - groaned > 2600) { groaned = t; sound.creak(0.7); if (Math.random() < 0.4) sound.crunch(0.1); } }
    const f = Math.sign(me.v || 1) * 150, under = me.y - terrain.heightAt(me.x, me.z), ahead = me.y - terrain.heightAt(me.x + Math.sin(me.h) * f, me.z - Math.cos(me.h) * f);
    if (Math.min(under, ahead) < (me.cv & 2 ? 12 : 22) && Math.abs(me.v) > 3) hud.alert('ground', ahead < under ? 'Terrain ahead' : 'Shallow bottom');
    if (Math.hypot(me.x, me.z) > WORLD.battleRadius) hud.alert('edge', 'Edge of the battle area. Turn back.');
    if (me.fl > 0 && me.rt === 0) hud.alert('flood', me.qo || me.qp > 0 ? 'Flooding. Repairs wait until silent running ends · Q' : me.rcd > 0 ? `Flooding. Damage control is ready in ${Math.ceil(me.rcd)} s` : 'Flooding', 'danger');
    if (me.rt > 0) hud.alert('dc', me.qo ? 'Damage control waits until silent running ends' : 'Damage control at work', me.qo ? 'warn' : 'ok');
    if (me.qo) hud.alert('quiet', me.qp < 1 ? 'Going silent' : `Running silent${-me.y > QUIET.unseen ? ' · satellites miss you' : ''} · no reloading or repairs · Q ends it`, 'ok');
    if (wired()) hud.alert('wire', `${seen ? '' : 'W S up, down · A D turn · '}${wired().wr} m of wire left`, 'ok');
    if (me.ws > 0.2) hud.alert('strain', 'Guidance wire about to snap. Slow down and steady up', 'warn');
    if (me.ao || me.ar > 0) hud.alert('array', me.ar >= 1 ? 'Towed array out · H reels it in' : me.ao ? 'Towed array going out' : 'Reeling in · H cuts it loose', 'ok');
    if (me.cav && me.thr >= 4) hud.alert('cav', 'Propeller is cavitating. Very loud. Slow down or go deeper.');
    if (-me.y > SUB.periscopeDepth) stage.view.side = 0;
    if (me.mast) hud.alert('mast', `Mast up · satellite report in ${Math.ceil(SATELLITE.time - me.sat)} s`, 'ok');
    if (me.exp > 0) hud.alert('exp', 'Your position is revealed');
  }
  if (play.banner && t < play.banner.until) hud.alert('banner', `<strong>${esc(play.banner.title)}</strong>${esc(play.banner.text)}`, 'banner');
  if (s && s.now < 0) hud.alert('count', `<strong>${Math.ceil(-s.now)}</strong>Get ready`, 'banner');

  const own = me?.alive && s.by.find((q) => q.o); const knots = (v) => `${Math.round(v / KNOT)} knots`; if (own?.st) hud.alert('cable', `Too fast for the buoy's cable. Slow down to ${knots(own.ta ? BUOY.drag : BUOY.fastest)}`); else if (own?.ta) hud.alert('cable', own.dg ? `Dragging the buoy. Stay below ${knots(BUOY.drag)}` : `The buoy's cable is all out. Go no faster than ${knots(BUOY.drag)}`, 'ok'); else if (own?.cl <= 150 && Math.abs(me.v) > BUOY.drag) hud.alert('cable', `Buoy cable: ${own.cl} m left. Slow down to ${knots(BUOY.drag)} to drag it along`);
  hud.viewHint(!eyes.look && canSwitchSide(me) && s.now > 0 ? `<kbd>P</kbd> View ${stage.side > 0 ? 'below' : 'above'} water` : '');
  const air = s && { buoy: s.by.find((q) => q.o), plane: s.ac.find((q) => q.o && !q.ak && !q.fa), heli: s.ac.find((q) => q.o && q.ak === 1 && !q.fa), jet: s.ac.find((q) => q.o && q.ak === 2 && !q.fa), enemyAir: s.ac.some((q) => !q.o && !q.fa && me && Math.hypot(q.x - me.x, q.z - me.z) < SAM.range) };
  hud.autoSam = seen ? eyes.autoSam : settings.autoSam; { const c = play.contacts.get(play.lock); hud.lockAt = c && (c.b === undefined ? c : c.fix); } hud.update({ me, air: air ?? undefined, drone, now: s?.now ?? -1, round: round.n, practice: round.practice, custom: round.custom && !session?.alone, limit: limitOf(round), sweeps: round.sweeps, ffa: round.ffa, hint: play.fly || seen ? '' : hintText(s), terrain, auto: seen ? eyes.auto : settings.auto, incoming });
  if (seen) { const p = round.players.find((q) => q.id === eyes.id); eyes.words(esc(p?.name ?? ''), p?.color ?? '#fff', me?.alive !== false, round.targets.some((q) => q.id === eyes.id)); } else session?.shown?.(lookOf(v, play, { zoom: playing() && buttons & 2 && !hud.bigMap, map: hud.bigMap, auto: settings.auto, autoSam: settings.autoSam }), t);
  hud.adding = play.keys.has('ShiftLeft') || play.keys.has('ShiftRight');
  hud.drawMap({ lock: play.lock, me, contacts, state: s, yaw: v.yaw, players: round.players, meId, survey: stage.survey.layer, riding: riding ?? pilot, lines: play.lines, names: play.names });
  hud.drawFall({ me, contacts, state: s, yaw: v.yaw });
  hud.drawOverlay({ sea, stage, me, contacts, lock: play.lock, suggest: play.suggest, aim, state: s, players: round.players, yaw: v.yaw, zoom: v.zoom, bare: seen && watch.bare, spectating: !me?.alive || !!play.chase || !!play.kill || !!riding || !!pilot, riding: riding ?? pilot });
  if (pilot && !hud.bigMap && !(seen && watch.bare)) flight.draw(hud.g, s, pilot);
  const ready = me?.alive ? me.tubes.filter((q) => q === 0).length : 0;
  if (me?.alive && ready > (play.ready ?? 9)) sound.reload(); // you can hear a tube being loaded again
  play.ready = me?.alive ? ready : 9;
  const fast = (v) => Math.min(1, Math.abs(v ?? 0) / SUB.vmax), ship = nearest((s?.c ?? []).filter((c) => c.l === 2 && c.alive && c !== watching), 900);
  const chaser = me?.alive ? nearest(s.tp.filter((q) => !q.o && q.hm), 1500) : null;
  if (chaser) chaser.distance = Math.hypot(chaser.of.x - me.x, chaser.of.y - me.y, chaser.of.z - me.z);
  hear({
    on: !!at?.alive, speed: fast(at?.v), cav: at?.cav, flood: me?.alive ? me.fl : 0, depth: me?.alive ? -me.y : 0, chaser,
    ship: ship && { ...ship, speed: fast(ship.of.v) }, fish: nearest((s?.tp ?? []).filter((q) => !q.o), 700), jet: nearest((s?.ml ?? []).filter((m) => m.f === 3 || m.f === 6), 420),
    rotor: nearest((s?.ac ?? []).filter((q) => q.ak === 1 && !q.fa && !(q.rp < 0.4)), 1500), ...jetSounds(s, pilot), plane: nearest((s?.ac ?? []).filter((q) => !q.ak && !q.fa), 1600),
    quiet: me?.alive ? me.qp : 0, whale: nearest((s?.tr ?? []).filter((q) => !q.k && q.s), 1700), warship: nearest((s?.tr ?? []).filter((q) => q.w && q.v > 0.8 && q.y > -8), 1700), freighter: nearest((s?.tr ?? []).filter((q) => q.k && !q.w && q.v > 0.8 && q.y > -8), 1300), lure: drone?.q ? nearest([drone], 500) : null, drone: !!riding && riding.f >= 1, ride: !!(play.chase && !play.chase.missile && !play.chase.anti && !play.chase.air && !play.chase.mine && play.chase.at === t) && (play.chase.last.nk ? 'slow' : true),
  });

}
function keepUp(dt) {
  // Drop the quality once if this computer cannot keep up. One long pause, such as a window that was covered, does not count.
  slow = gap > 0.4 ? slow : dt > 0.04 ? slow + dt : Math.max(0, slow - dt * 0.5);
  if (slow > 6 && !document.hidden && settings.quality !== 'low') { slow = 0; settings.quality = settings.quality === 'high' ? 'medium' : 'low'; stage.setQuality(settings.quality); hud.note(`Graphics set to ${settings.quality} to keep the game smooth`, 'feed'); }
}

try {
  if ((import.meta.env.DEV || import.meta.env.VITE_DEBUG) && /\bnextboat\b/.test(location.href)) { await (await import('./dev/aboard/outer.js')).sail(); idleState.me.y = -SUB.surfaceDepth; } // the next submarine in place of today's, for the developers only
  faults.starting = true; stage = await new Stage(view, terrain).build((part, text) => loading.step(0.2 + part * 0.35, text));
  stage.resize(); // the window may have changed while the ship was still loading
  stage.onBlast = (p, k) => sound.boom(sound.at(p.x, p.y, p.z, 900), k);
  stage.onSplash = (p, k) => sound.splash(sound.at(p.x, 0, p.z, 900), Math.min(1, k));
  stage.onPod = (p) => sound.canister(sound.at(p.x, p.y, p.z, 420));
  stage.onCross = (up) => sound.cross(up);
  // The deep blast at the surface: the plume strikes it from below, then the column goes up
  stage.onDeep = (what, at, size = 1, share = 1) => { const big = size * (0.3 + 0.7 * share); // share: how much of it reaches the surface from so deep
    const c = stage.camera.position, d = Math.hypot(c.x - at.x, c.z - at.z), k = clamp(1.6 - d / (900 * big), 0.1 * big, 1.4); stage.shake = Math.max(stage.shake, what === 'strike' ? k * 0.6 : k);
    if (what === 'strike') sound.boom(sound.at(at.x, 0, at.z, 2600 * big), 0.8); else { sound.nuclear(sound.at(at.x, 0, at.z, 3600 * big), d, big); sound.breach(sound.at(at.x, 0, at.z, 3600)); }
  };
  stage.onTide = (k) => { sound.tide(k); if (interp.latest?.me?.alive && k > 0.25) hud.note('Tidal wave', 'ribbons', 3000); };
  stage.onBang = (m, d, late = d / HYPER.sound, jet = false) => { if (jet) sound.jetBoom(sound.at(m.x, m.y, m.z, 3000), late * HYPER.sound); else sound.sonic(sound.at(m.x, m.y, m.z, 2600), late * HYPER.sound); const then = round; setTimeout(() => { if (round === then) stage.shake = Math.max(stage.shake, clamp(0.9 - d / 900, 0, 0.8)); }, Math.min(jet ? 14 : 6, late) * 1000); }; // the bang of the sound barrier, as late as the distance makes it
  jetBooms = createJetBooms((m, d, late) => stage.onBang(m, d, late, true));
  stage.onIgnite = (m) => { if (!m.b) sound.rocket(sound.at(m.x, 0, m.z)); };
  hud = new Hud(hudEl, $('#overlay'), terrain);
  const stick = { act, refuse, sound, stage, hud, play, interp, helm, leaveOthers() { rideDrone(false); play.chase = null; }, trigger: () => playing() && !cursorFree && !!document.pointerLockElement && !!(buttons & 1) };
  watch = createWatch({ stage, hud, sound, play, settings, save, getRound: () => round, see });
  eyes = createEyes({ stage, hud, play, rideDrone, rideWith, own: ownWeapons });
  shows = createShowcase(stage, terrain); guide = createGuide({ shows, SHOWN, busy: () => !!round });
  flight = eitherFlight(createFlight(stick), createJetFlight(stick));
  stage.setQuality(settings.quality);
  const bench = /^#bench/.test(location.hash);
  if (import.meta.env.DEV || import.meta.env.VITE_DEBUG || bench) window.game = { act, terrain, playing, press, onMessage, playAs(s) { session = s; }, stage, hud, interp, play, frame, sendHelm, THREE, sound, sub: createSubmarine, dart: createDart, tails: { createTorpedo, createMissile, createBooster, createDrone, createMine }, get session() { return session; }, get round() { return round; }, pauseLoop() { stage.renderer.setAnimationLoop(null); }, idleState, onEvent, shows, guide, watch, get eyes() { return eyes; } };
  // The model viewer of the developers (src/dev), in builds made for that only: in the public one this is never true, and nothing of it is in there
  if ((import.meta.env.DEV || import.meta.env.VITE_DEBUG) && location.hash.startsWith('#inspect')) { loading.done(); await (await import('./dev/inspect.js')).start(window.game); } else {
  // Have the graphics card get everything ready before the menu opens, so that nothing stutters there or in play
  await loading.step(0.55, 'Getting your graphics card ready');
  idleFrame(0.01);
  stage.light(false);
  await stage.warm.all((part) => loading.set(0.55 + 0.43 * part));
  // The menu, and a few whole pictures of the sea behind it, still under the loading screen: the first ones take longest
  menu();
  for (let i = 0; i < 3; i++) { idleFrame(0.016); stage.render(); await stage.warm.settled(); }
  last = performance.now(); stage.renderer.setAnimationLoop(tick);
  watchGraphics(); loading.done(); floors.ready(settings.solo.map, settings.solo.layout);
  if ((import.meta.env.DEV || import.meta.env.VITE_DEBUG) && /[?&]perf\b/.test(location.search)) await (await import('./dev/perf.js')).start(window.game); // what each frame costs, for the developers only
  if ((import.meta.env.DEV || import.meta.env.VITE_DEBUG) && /\bnextboat\b/.test(location.href) && !bench) await (await import('./dev/aboard/game.js')).start(window.game); // into the next submarine with Y, for the developers only
  if (bench) import('./bench.js').then((b) => { window.bench = b; if (location.hash === '#bench') b.run(window.game); });
  }
} catch (err) {
  const [where, text] = whyNot(err, hasWebGL); faults.report(where, err, { quiet: true }); window.cannotStart(text, COPY);
}
