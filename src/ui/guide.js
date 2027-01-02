// The guide: every ship, aircraft and weapon with a live model beside it, what it does or is for, and what to do against it.
// The numbers come from the rules of the game, so they cannot get out of step with it. Something new in the game needs an entry here and one in
// SHOWN (view/showcase.js); a test sees to it that both are there.
import { SKYPOD, ANTI, ARRAY, AWACS, BUOY, CARRIER, DECOY, DEEPNUKE, DEEPWAVE, HELI, HYPER, ICBM, JET, KNOT, MINE, MISSILE, NEEDLE, NUKETORP, ORBITAL, ROCKETS, SAM, SCAN, SUB, TOMAHAWK, TORPEDO, WARSHIP, WIRE, crushDepthOf } from '../sim/constants.js';

const W = WARSHIP, P = SKYPOD, m = (n) => (n >= 1000 ? `${Number((n / 1000).toFixed(1))} km` : `${Math.round(n)} m`), kn = (v) => `${Math.round(v / KNOT)} knots`, pc = (k) => `${Math.round(k * 100)}%`, mins = (s) => `${s / 60} minutes`, span = (a, b) => (b >= 1000 && a < 1000 ? `${m(a)} to ${m(b)}` : a >= 1000 ? `${a / 1000} to ${m(b)}` : `${a} to ${m(b)}`), hull = (n) => `${Math.round(n)}% of a sound hull`;

export const TABS = [['ships', 'Ships and aircraft'], ['weapons', 'Weapons']];
// By group: [id, name, { is: one line on what it is, does: what it does or is for, counter: what to do against it, facts, carries: the weapons on it }]
export const GUIDE = {
  ships: [
    ['Ships', [
      ['sub', 'Submarine', {
        is: 'This is you, and everyone who hunts you.',
        does: `Quiet, deep and armed for every kind of target. Slow, it is hard to hear. At full speed it can be heard for kilometres and its own sonar goes deaf. Torpedoes can leave at any depth, most missiles only near the surface.`,
        counter: `Listen for it, then fix its place with a ping, a SeaScan or a satellite report before you fire. Two good hits usually sink one. A damaged hull can't go as deep: at half strength it is crushed below about ${m(crushDepthOf(50))}.`,
        facts: [['Top speed', kn(SUB.vmax)], ['Deepest', m(SUB.crushDepth)], ['Torpedo tubes', TORPEDO.tubes], ['Towed sonar', `Hears ${pc(ARRAY.hear - 1)} further`]],
        carries: ['torpedo', 'tomahawk', 'needle', 'nuketorp', 'cruise', 'hyper', 'slbm', 'deep', 'rockets', 'mine', 'anti', 'podshield', 'podgun', 'sam', 'podair', 'decoy'],
      }],
      ['destroyer', 'Destroyer', {
        is: 'A warship run by the computer. It hunts every submarine.',
        does: `It listens with a towed sonar and pings once it is on to something. Far off it sends torpedoes over on rockets, close by it drops them over the side, and it shells a submarine on the surface. Its own helicopter takes off to search as well.`,
        counter: `Go slow and silent and keep away, or sink it. About three torpedoes do it, or two that hit close together near the middle. Fire several missiles at once: each close-in gun can only take one at a time. Its crew puts out fires and repairs it, so don't wait long between attacks.`,
        facts: [['Length', m(W.length)], ['Hunting speed', kn(W.hunt)], ['Top speed', kn(W.dash)], ['Sonar pulse reaches', m(W.ping.range)], ['Helicopter', `Back in the air after ${W.hawk.rearm / 60} minutes`]],
        carries: ['asroc', 'light', 'deckgun', 'ciws', 'shipsam', 'shield', 'tow', 'bait', 'salvo'],
      }],
      ['carrier', 'Aircraft carrier', {
        is: 'A nuclear-powered warship with fighter jets and helicopters on board, and destroyers around it.',
        does: `Its aircraft patrol, search for submarines and attack whatever the group has found. The ship itself hardly hears anything under water. It leaves that to its escorts and helicopters, and shoots down missiles and aircraft that come close.`,
        counter: `Get past the escorts, slow and silent. It takes about ${Math.round(100 / CARRIER.damage.torpedo.harm)} torpedoes, or ${CARRIER.damage.breaks} that hit close together. Fires, a wrecked elevator or a hole in the deck keep its aircraft from flying. Fire many missiles at once, or few get through.`,
        facts: [['Length', m(CARRIER.length)], ['On patrol', kn(CARRIER.patrol)], ['Top speed', kn(CARRIER.dash)], ['Elevators', '3'], ['Catapults', '4']],
        carries: ['ciws', 'shipsam'],
      }],
      ['cargo', 'Cargo ship', {
        is: 'Harmless traffic that crosses the map.',
        does: 'It is loud, steady and keeps a straight course. On sonar it can be taken for a submarine until you get close, look at it from periscope depth or ping. Its noise can also cover yours.',
        counter: 'It never shoots, and nothing homes on it. Torpedoes, missiles and bombs can sink it, but that only gives you away.',
        facts: [['Length', '190 m'], ['Speed', kn(6.5)]], carries: [],
      }],
    ]],
    ['Aircraft', [
      ['jet', 'Fighter jet', {
        is: 'The fastest thing you can call. You can fly it yourself.',
        does: `It comes to the spot you pick with one of five loads: radar missiles, anti-ship missiles, heavy bombs, small bombs or nuclear bombs. Heat seekers and the gun are always on board. By itself it attacks aircraft, destroyers and submarines near the surface, sooner if they give themselves away by firing or you have them on sonar.`,
        counter: `Go deep. Only its nuclear bombs reach further down than ${m(JET.bomb.deep)}. Surface-to-air missiles, a destroyer, a helicopter's door guns and other jets can all hit it. ${JET.mach ? 'Guns wear it down: they stop an engine, the gun or the weapon bays and tear off flaps, and only a great many hits destroy it. A missile does far more. ' : ''}It shows on radar only at close range.`,
        facts: [['Stays', mins(JET.stay)], ['Next one after', mins(JET.again)], ['Flies as high as', m(JET.ceiling)], ['Fastest', `${JET.mach ? 'Faster than sound, ' : ''}${JET.fast} m/s`]],
        carries: ['jetgun', 'heat', 'radar', 'ship', 'bomb', 'sdb', 'nukebomb', 'flares'],
      }],
      ['heli', 'Helicopter', {
        is: 'A submarine hunter that lowers a sonar into the sea.',
        does: `It searches round the spot you pick, finds submarines within ${m(HELI.reach)} of its sonar and drops a homing torpedo on them. Hellfires are for what is on the surface. You can move it, or fly it yourself.`,
        counter: `Dodge its torpedo like any other: decoy, turn, change depth. Shoot it down with a surface-to-air missile, though its flares fool about ${pc(HELI.dodge)} of them. You can hear it coming at ${m(HELI.heardTo)} or shallower.`,
        facts: [['Stays', mins(HELI.stay)], ['Next one after', mins(HELI.again)], ['Flares', `${HELI.flares} times`]],
        carries: ['light', 'hellfire', 'doorgun'],
      }],
      ['plane', 'Radar plane', {
        is: 'Your eyes from above. It carries no weapons.',
        does: `It circles your radio buoy and shows you ships, missiles, aircraft and roughly where submarines are, within ${m(AWACS.sees)}. With the orbital ship in the match, it also shows where that will search next.`,
        counter: `Stay deeper than ${m(AWACS.depth)} and it can't see you. A surface-to-air missile or a jet brings it down, but it throws out flares ${AWACS.flares} times. Destroying the buoy cuts its owner off from what it sees.`,
        facts: [['Stays', mins(AWACS.stay)], ['Sees submarines to', `${m(AWACS.depth)} deep`], ['You get', `${AWACS.count} a round`]], carries: [],
      }],
      ['orbital', 'Orbital ship', {
        is: 'An option of a custom match. It hangs far above the map and hunts everyone.',
        does: `Sheets of blue light sweep the sea and find submarines down to ${m(ORBITAL.sees)}, and destroyers. What it finds, it strikes with a missile. It drifts, only searches near itself, and hears very loud submarines.`,
        counter: `Dive below ${m(ORBITAL.under)}. An SLBM can bring it down, but it stops about ${pc(ORBITAL.saved)} of those. A hypersonic missile, or a radar missile from your jet, puts its light out for ${ORBITAL.blind} seconds.`,
        facts: [['Height', m(ORBITAL.high)], ['Finds submarines to', `${m(ORBITAL.sees)} deep`]], carries: ['strike'],
      }],
    ]],
    ['Also at sea', [
      ['drone', 'SeaScan drone', {
        is: 'A small scout that leaves your bow and searches the sea floor.',
        does: `It shows you submarines within ${m(SCAN.sight)}, or ${m(SCAN.creeping)} if they hide on the bottom, and marks mines. It can fly into a mine to clear it, or sound like a submarine to draw attention.`,
        counter: `You can see it from ${m(SCAN.seen)}, or find it with a ping. An explosion within ${m(SCAN.blast)} wrecks it.`,
        facts: [['Battery', mins(SCAN.life)], ['Marks mines within', m(SCAN.mines)]], carries: [],
      }],
      ['buoy', 'Radio buoy', {
        is: 'Your link to your aircraft while you stay hidden.',
        does: `It floats up on a cable from as deep as ${m(BUOY.deepest)}. While it works you can call aircraft and see what they see. Each call shows enemies where the buoy is, but not where you are. At the end of its cable you can drag it along if you go slowly.`,
        counter: `Any explosion close to it destroys it, and then its owner has to come up to periscope depth to reach their aircraft. Your own cable breaks if you go too fast.`,
        facts: [['Works for', mins(BUOY.life)], ['Cable', m(BUOY.cable)], ['Your top speed with it', kn(BUOY.fastest)], ['Dragging it', kn(BUOY.drag)], ['You carry', BUOY.count]], carries: [],
      }],
      ['fish', 'Fish', {
        is: 'They live here too, and now and then some swim by.',
        does: 'Schools of mackerel and jacks, a few tuna, sometimes a swordfish and very rarely a great white shark. They shy away from hulls, torpedoes and explosions.',
        counter: 'Nothing. They make no sound, a ping does not show them, and they stop no weapon.',
        facts: [], carries: [],
      }],
      ['whale', 'Whales', {
        is: 'They live here, and they sound like something worth chasing.',
        does: 'They call for a while and then fall silent. Now and then one sends out a sonar pulse that shows where it is. They come up to breathe, and some throw themselves right out of the water.',
        counter: 'Get close or ping, and the game marks them for what they are. Torpedoes don\'t home on them.',
        facts: [], carries: [],
      }],
    ]],
  ],
  weapons: [
    ['Submarine: torpedo tubes', [
      ['torpedo', 'Torpedo', {
        is: 'Your main weapon against submarines and ships.',
        does: `It runs to where you aim, then homes on what it hears. You can steer it by its wire for the first ${m(WIRE.length)}.`,
        counter: `Drop a decoy at about 300 m while you slow down and turn. If that fails, keep your speed up and turn hard, up or down too, 3 to 4 seconds before it hits. Rock in between breaks its lock.`,
        facts: [['Speed', kn(TORPEDO.speed)], ['Runs for', m(TORPEDO.speed * TORPEDO.life)], ['A hit takes', hull(TORPEDO.damage)], ['Reload', `${TORPEDO.reload} seconds a tube`]],
      }],
      ['needle', 'Needle', {
        is: 'A rocket torpedo inside a bubble of gas.',
        does: `For a quick shot that leaves no time to react. It runs dead straight and can't home. With a target locked, the game aims ahead of it for you.`,
        counter: `Change course or depth as soon as you hear it. Decoys do nothing, because it doesn't listen.`,
        facts: [['Speed', kn(NEEDLE.speed)], ['A hit takes', hull(NEEDLE.damage)], ['Heard from', m(NEEDLE.heard)]],
      }],
      ['nuketorp', 'Nuclear torpedo', {
        is: 'Slow, loud and very dangerous to be near.',
        does: `For a target that hides or can't get away. It needs no hit: it goes off when it passes within ${m(NUKETORP.fuse)}, or runs into something. The blast harms you as well, so keep your distance.`,
        counter: `Turn your stern to it and go to full speed: you are faster. Or put rock in between. Any explosion within ${m(NUKETORP.frail)} wrecks it, and until it has run ${m(NUKETORP.enableRun)} its warhead is asleep.`,
        facts: [['Speed', kn(NUKETORP.speed)], ['Sinks within', `about ${m(NUKETORP.core)}`], ['Harms within', m(NUKETORP.radius)], ['You carry', NUKETORP.count]],
      }],
      ['tomahawk', 'Tomahawk', {
        is: 'A cruise missile that you can fire from the deep.',
        does: `Its capsule climbs to the surface, then the missile flies low to a ship, a shallow submarine or a spot you pick. It gives away where the capsule came up, not where you are.`,
        counter: `Dive below ${m(TOMAHAWK.dives)}. It goes no deeper. Anti-missile missiles and a destroyer's close-in guns can shoot it down, and in the sea a decoy may fool it.`,
        facts: [['Fire from', `${m(TOMAHAWK.deepest)} or shallower`], ['Reach', span(TOMAHAWK.minRange, TOMAHAWK.maxRange)], ['You carry', TOMAHAWK.count]],
      }],
    ]],
    ['Submarine: missiles', [
      ['cruise', 'Cruise missile', {
        is: 'A strong, fast blow at long range.',
        does: `For ships and submarines you have found. Fire it at a locked target or at a spot on the map. It flies over the water and dives on what it is after. It goes no deeper than ${m(MISSILE.full)}, so use torpedoes against deep submarines.`,
        counter: `Shoot it down with an anti-missile missile, early. Otherwise dive: it does less and less harm below ${m(MISSILE.full)} and none below ${m(MISSILE.deepest)}. Moving helps too, because it goes for a place. It explodes if an island is in the way.`,
        facts: [['Fire from', `${m(SUB.missileDepth)} or shallower`], ['Reach', span(MISSILE.minRange, MISSILE.maxRange)], ['Deepest target', m(MISSILE.deepest)], ['A direct hit takes', hull(MISSILE.damage)], ['You carry', `${MISSILE.count - HYPER.count}, or up to ${MISSILE.count}`]],
      }],
      ['hyper', 'Hypersonic missile', {
        is: 'Five times the speed of sound. Almost nothing stops it.',
        does: `For distant targets that are shallow. It flies dead straight to where you aimed and is there in seconds. It can also put out the light of the orbital ship for ${ORBITAL.blind} seconds.`,
        counter: `Turn and dive at once. It does half its harm at ${m(HYPER.half)} and none below ${m(HYPER.deepest)}. An anti-missile missile stops only about one in ${Math.round(1 / HYPER.caught)}.`,
        facts: [['Fire from', `${m(SUB.missileDepth)} or shallower`], ['Nearest target', m(HYPER.minRange)], ['A direct hit takes', hull(HYPER.damage)], ['You carry', `${HYPER.count}, in place of cruise missiles`]],
      }],
      ['slbm', 'SLBM', {
        is: 'A nuclear missile for everything near the surface.',
        does: `It sinks ships and shallow submarines over a wide area, and its wave does more. Everyone hears it leave, and it needs time to get ready. It can also bring down the orbital ship.`,
        counter: `Dive below ${m(ICBM.safe)}, or get more than ${m(ICBM.radius)} away. Near the surface the shockwave still does a little damage out to ${m(ICBM.shock.reach)}. Only a destroyer can shoot it down, and only if it comes down near that destroyer. Anti-missile missiles can't.`,
        facts: [['Fire from', `${m(SUB.missileDepth)} or shallower`], ['Gets ready in', `${ICBM.prepare} seconds`], ['Flight', `${ICBM.flight} seconds`], ['You carry', ICBM.count]],
      }],
      ['deep', 'Deep SLBM', {
        is: 'The same threat for those who hide in the deep.',
        does: `It sinks before it goes off. The mouse wheel sets how deep while you pick its spot, from ${m(DEEPNUKE.highest)} down to just above the sea floor. The shock runs through the water and sinks submarines nearby. Where it breaks the surface, a wave damages ships within ${m(DEEPWAVE.near)}.`,
        counter: `Come up to ${m(DEEPNUKE.calm[0])} or shallower, or get rock between you and it: that takes most of the shock. Set shallow, it spares nobody within ${m(DEEPNUKE.core)}. The deeper it goes off, the smaller the burst and the wave at the surface.`,
        facts: [['Sinks within', `about ${m(DEEPNUKE.core)}`], ['Harms within', m(DEEPNUKE.radius)], ['Needs a sea of', `${m(DEEPNUKE.shallowest)} or deeper`], ['You carry', DEEPNUKE.count]],
      }],
      ['rockets', 'Canister launcher', {
        is: `Throws ${ROCKETS.count} explosive canisters over your target.`,
        does: `For a shallow submarine or a ship close by. The canisters land spread out, sink, and explode beside a hull or at their set depth. Nothing gives a decoy a chance against them. Hold 7 to raise the launcher beforehand, and they leave sooner.`,
        counter: `Go deeper than ${m(ROCKETS.deepest)}, or move away sideways while they are in the air. The submarine that fires them has to be on the surface, so it is an easy target itself.`,
        facts: [['Fire from', 'The surface'], ['Reach', span(ROCKETS.minRange, ROCKETS.maxRange)], ['One canister takes', `up to ${hull(ROCKETS.damage)}`]],
      }],
    ]],
    ['Submarine: defence', [
      ['anti', 'Anti-missile missile', {
        is: 'Shoots down missiles before they reach you.',
        does: `Use it against cruise missiles and Tomahawks, your own trouble or someone else's. Fire early: the chance is ${pc(ANTI.chance)} at best and falls to ${pc(ANTI.least)} as the missile gets close. While you fly a jet or helicopter, your crew fires them for you.`,
        counter: `Fire several missiles at once, or hypersonic ones. It can't touch SLBMs or anything lower than ${m(ANTI.low)}. Using it shows its owner to enemies within ${m(ANTI.heard)} for ${ANTI.exposed} seconds.`,
        facts: [['Fire from', `${m(ANTI.depth)} or shallower`], ['Reach', m(ANTI.range)], ['You carry', ANTI.count]],
      }],
      ['sam', 'Surface-to-air missile', {
        is: 'Your answer to aircraft.',
        does: `It homes on jets, helicopters and radar planes. You have to know where they are: raise your mast, listen, or have your own radar plane up.`,
        counter: `Flares. They fool about half of these missiles from a helicopter and ${pc(JET.flares.chance)} from a jet. The jammer does nothing, because this missile follows heat.`,
        facts: [['Fire from', `${m(SAM.depth)} or shallower`], ['Reach', m(SAM.range)], ['You carry', SAM.count]],
      }],
      ['podair', 'Launcher: anti-air', {
        is: 'Two boxes that rise out of the deck, with twelve missiles against aircraft.',
        does: `Raised, it looks round, turns to any enemy jet, helicopter or radar plane that you can see and fires by itself, at several one after the other. You choose it before the match. 7 raises it and folds it away.`,
        counter: `Stay further away than ${m(P.podair.from)}, or drop flares. Every shot shows where the boat is, and on the surface it is an easy target for missiles and torpedoes.`,
        facts: [['Fire from', 'The surface'], ['Reach', m(P.podair.from)], ['You carry', P.podair.count]],
      }],
      ['podshield', 'Launcher: missile defence', {
        is: 'A launcher with 21 cells that shoots down what comes for you.',
        does: `You choose it before the match. Raised, it fires by itself at cruise missiles, Tomahawks, Hellfires, anti-ship missiles and bombs that are on their way to you or to a friend beside you. The blast of each missile goes out at the back.`,
        counter: `Send many missiles at once, or hypersonic ones: it has ${P.podshield.at} missiles in the air at most. It can't stop torpedoes or SLBMs, and the boat has to stay on the surface.`,
        facts: [['Fire from', 'The surface'], ['Reach', m(P.podshield.from)], ['One missile stops its target', `${pc(P.podshield.chance)} of the time`], ['You carry', P.podshield.count]],
      }],
      ['podgun', 'Launcher: close-in gun', {
        is: 'The fast gun of the warships, on a submarine.',
        does: `You choose it before the match. It comes up out of the deck and fires bullets by itself at missiles and bombs, at aircraft that come close and at enemy submarines on the surface.`,
        counter: `Send several missiles at once: it takes one at a time. Aircraft are safe further than ${m(P.podgun.air)} away. It is weaker than the guns on a warship.`,
        facts: [['Fire from', 'The surface'], ['Reach', m(P.podgun.from)], ['Stops a missile', `${pc(P.podgun.chance)} of the time, each burst`], ['You carry', `${P.podgun.count} bursts`]],
      }],
      ['decoy', 'Decoy', {
        is: 'A burst of noisy capsules that draws torpedoes away.',
        does: `Drop one about 300 m before a torpedo reaches you, slow down and turn. Done well it works up to ${pc(DECOY.best)} of the time. Late, loud or straight on, that falls to as little as ${pc(DECOY.worst)}. While you fly a jet or helicopter, your crew drops them for you.`,
        counter: `Steer your torpedo by its wire: then it ignores decoys. Needles never fall for them.`,
        facts: [['Ready', `${DECOY.ready} at a time`], ['Reload', `${DECOY.reload} seconds`], ['Works for', `${DECOY.life} seconds`]],
      }],
      ['mine', 'Sonar mine', {
        is: 'Waits in the water and listens.',
        does: `Lay them where someone will pass, or in front of a pursuer. A mine explodes close to an enemy. It also pings, and tells you where that enemy is.`,
        counter: `Creep: a slow submarine is only noticed from ${m(MINE.near)}, a fast one from ${m(MINE.far)}. Lock it and clear it with a torpedo from more than ${m(MINE.fuse)} away, or send a SeaScan into it.`,
        facts: [['Explodes within', m(MINE.fuse)], ['A hit takes', hull(MINE.damage)], ['You carry', MINE.count]],
      }],
    ]],
    ['Aircraft', [
      ['light', 'Light torpedo', {
        is: 'Smaller than yours, and it can come from the sky.',
        does: `Helicopters drop it by parachute right by a submarine they have found. Destroyers drop it over the side or send it over on a rocket. It homes like your own torpedo.`,
        counter: `The same as for any torpedo: decoy, turn, change depth. It often enters the sea close by, so be quick.`,
        facts: [['A hit takes', `${HELI.torpedo.harm}% from a helicopter, ${W.torpedo.harm}% from a destroyer`]],
      }],
      ['hellfire', 'Hellfire missile', {
        is: 'The helicopter\'s weapon against anything on the surface.',
        does: `For destroyers, cargo ships and submarines no deeper than ${m(HELI.hellfire.awash)}.`,
        counter: `Dive. A few metres are enough. A destroyer's close-in guns can shoot it down.`,
        facts: [['Reach', m(HELI.hellfire.range)], ['A hit takes', hull(HELI.hellfire.harm)], ['One helicopter has', HELI.hellfire.count]],
      }],
      ['doorgun', 'Door guns', {
        is: 'How helicopters fight each other. You can fire them yourself.',
        does: `They open fire by themselves on an enemy helicopter within ${m(HELI.guns.range)}, and on a jet within ${m(JET.door.range)}. While you fly the helicopter, Q puts you behind the one on your side. Aimed by hand it also hits mines just under the surface, buoys, and ships and submarines on the surface, though it can't sink them. On a warship it slowly wrecks close-in guns, launchers, radars and parked aircraft.`,
        counter: `Keep your aircraft out of reach, or stay in front of the helicopter's nose, where neither gun can point. Under water you are safe.`,
        facts: [['Reach by itself', m(HELI.guns.range)], ['Aimed by hand', m(HELI.manned.range)], ['Too hot after', `${HELI.manned.heat} seconds of fire`]],
      }],
      ['jetgun', 'Jet cannon', {
        is: 'For close fights in the air, and for raking the deck of a warship.',
        does: `Strong against aircraft in front of the nose. On an aircraft carrier or a destroyer it wrecks what stands in the open: close-in guns, missile launchers, radars, masts and parked aircraft. A close-in gun takes about two good passes, a parked jet one. It never sinks a ship, and does little to a submarine on the surface.`,
        counter: `Turn hard and don't fly straight in front of a jet. Under water you are safe.`,
        facts: [['Rounds', JET.gun.rounds], ['Lasts for', `${JET.gun.rounds / JET.gun.rate} seconds of fire`]],
      }],
      ['heat', 'Heat seeker', {
        is: 'A small, nimble missile for aircraft close by.',
        does: `It follows heat and turns tightly. A jet always has ${JET.heat.count}, whatever else it carries.`,
        counter: `Flares: a jet's fool it ${pc(JET.flares.chance)} of the time. The jammer does nothing against it.`,
        facts: [['Reach', m(JET.heat.range)], ['One jet has', JET.heat.count]],
      }],
      ['radar', 'Radar missile', {
        is: 'For aircraft far away.',
        does: `It homes by radar on jets, helicopters and radar planes. Sent up at the orbital ship, it can put its light out for ${ORBITAL.blind} seconds.`,
        counter: `The jammer: it works ${pc(JET.jam.chance)} of the time. Flares don't fool it.`,
        facts: [['Reach', m(JET.radar.range)], ['One jet has', JET.loads.air[1]]],
      }],
      ['ship', 'Anti-ship missile', {
        is: 'Skims the waves towards a ship.',
        does: `For destroyers, cargo ships and submarines on the surface. It flies ${JET.ship.skim} metres above the sea.`,
        counter: `Dive below ${m(JET.ship.awash)} and it can't hit you. A destroyer's close-in guns can shoot it down.`,
        facts: [['Reach', m(JET.ship.range)], ['A hit takes', `${hull(JET.ship.sub)}`], ['One jet has', JET.loads.ship[1]]],
      }],
      ['bomb', 'Heavy bomb', {
        is: 'The hardest hit a jet has without going nuclear.',
        does: `For destroyers and shallow submarines. It steers a little on the way down, towards the spot the pilot picked.`,
        counter: `Go deeper than ${m(JET.bomb.deep)}, and don't stay in one place. A destroyer can't shoot it down.`,
        facts: [['A direct hit takes', `up to ${hull(JET.bomb.sub)}`], ['Harms to', `${m(JET.bomb.deep)} deep`], ['One jet has', JET.loads.bomb[1]]],
      }],
      ['sdb', 'Small bomb', {
        is: 'A gliding bomb. A jet brings eight of them.'.replace('eight', { 8: 'eight' }[JET.loads.sdb[1]] ?? JET.loads.sdb[1]),
        does: `For several attacks in one flight. They glide further than heavy bombs, and enough of them wear a ship down.`,
        counter: `Go deeper than ${m(JET.sdb.deep)}. A destroyer's close-in guns can shoot them down.`,
        facts: [['A direct hit takes', `up to ${hull(JET.sdb.sub)}`], ['Harms to', `${m(JET.sdb.deep)} deep`]],
      }],
      ['nukebomb', 'Nuclear bomb', {
        is: 'Comes down slowly on a parachute, so that the jet can get away.',
        does: `For ships and shallow submarines whose place you only know roughly. The blast is as wide as an SLBM's, but it goes off on the surface.`,
        counter: `Dive below ${m(JET.nuke.deep)}, or be more than ${m(ICBM.radius)} away. The shockwave does a little damage near the surface out to ${m(ICBM.shock.reach)}. Nothing shoots it down, but the parachute gives you time.`,
        facts: [['Harms within', m(ICBM.radius)], ['Harms to', `${m(JET.nuke.deep)} deep`], ['One jet has', JET.loads.nuke[1]]],
      }],
      ['flares', 'Flares and jammer', {
        is: 'How a jet shakes off missiles.',
        does: `Flares draw away missiles that follow heat: heat seekers and a submarine's surface-to-air missiles. The jammer blinds those with radar: radar missiles and a destroyer's air defence. Both work by themselves, also when you fly. In a jet, F or E sets them off sooner.`,
        counter: `Each gives one chance at each missile, so fire a second one. The jammer needs ${JET.jam.every} seconds before it works again.`,
        facts: [['Works', `${pc(JET.flares.chance)} of the time`], ['Flares', `${JET.flares.count} times`], ['Jammer', `${JET.jam.on} seconds at a time`]],
      }],
    ]],
    ['Destroyer', [
      ['asroc', 'Torpedo rocket', {
        is: 'Carries a light torpedo through the air.',
        does: `It lets a destroyer reach submarines far off. The rocket drops its torpedo near the place, and there it starts to search.`,
        counter: `Move on as soon as you see or hear it, so that the torpedo starts in the wrong place. Then dodge it like any other.`,
        facts: [['Reach', span(W.rocket.near, W.rocket.far)], ['One destroyer has', W.rocket.count]],
      }],
      ['deckgun', 'Deck gun', {
        is: 'Shells submarines that come up.',
        does: `For anything no deeper than ${m(W.gun.awash)}.`,
        counter: `Dive. On the surface, keep turning: the shells take a while to arrive.`,
        facts: [['Reach', m(W.gun.far)], ['A hit takes', hull(W.gun.harm)], ['Fires every', `${W.gun.every} seconds`]],
      }],
      ['ciws', 'Close-in guns', {
        is: 'Two fast guns that shoot down missiles.',
        does: `They fire by themselves at cruise missiles, Tomahawks, Hellfires, anti-ship missiles and small bombs, and at jets and helicopters that come close.`,
        counter: `Send several missiles at once: each gun takes one at a time. They can't stop torpedoes, SLBMs or heavy bombs, and hardly ever a hypersonic. A gun that is hit stops working until it is repaired.`,
        facts: [['Reach', m(W.guard.from)], ['Stops a missile', `${pc(W.guard.chance)} of the time, each burst`]],
      }],
      ['shipsam', 'Air defence missile', {
        is: 'The destroyer\'s answer to jets and helicopters.',
        does: `It homes by radar on fighter jets and enemy helicopters that come within reach. It leaves radar planes alone.`,
        counter: `The jammer, which works ${pc(JET.jam.chance)} of the time. Flares do nothing for a jet, but work ${pc(HELI.dodge)} of the time for a helicopter. A helicopter below ${JET.hover.low} m can get as close as ${m(Math.ceil(JET.hover.range * JET.hover.clutter / 50) * 50)} unseen.`,
        facts: [['Reach', `${m(JET.sam.range)}, ${m(JET.hover.range)} for helicopters`], ['One destroyer has', JET.sam.count]],
      }],
      ['shield', 'ABM (anti-ballistic missile)', {
        is: 'The only thing that stops a nuclear missile in flight.',
        does: `It goes up to meet an SLBM that would come down within ${m(W.shield.near)} of the destroyer.`,
        counter: `Aim a little further away, or fire a second SLBM if the host allows more than one.`,
        facts: [['Works', `${pc(W.shield.chance)} of the time`], ['One destroyer has', W.shield.count]],
      }],
      ['tow', 'Towed decoy', {
        is: 'A noisy body on a cable behind the ship.',
        does: `It fools torpedoes that home on sound, but it is lost when one hits it. The next one takes ${W.decoy.again} seconds.`,
        counter: `Fire a second torpedo while it is gone, steer yours by its wire, or use a Needle.`,
        facts: [['Works', `${pc(W.decoy.chance)} of the time`], ['One destroyer has', W.decoy.count]],
      }],
      ['bait', 'Noisemakers', {
        is: 'Cans that hiss and bubble, thrown into the sea.',
        does: `They fly out in pairs and draw torpedoes away from the ship.`,
        counter: `Fire more than one torpedo, from different sides, or steer yours by its wire. Needles don't listen.`,
        facts: [['Work', `${pc(W.bait.chance)} of the time`], ['One destroyer has', `${W.bait.count} pairs`]],
      }],
      ['salvo', 'Anti-torpedo rockets', {
        is: 'Ten rockets into the water in front of a torpedo.',
        does: `The last defence of the ship. It destroys torpedoes of every kind, Needles as well.`,
        counter: `Fire several torpedoes close together. After ${W.salvo.count} salvos it has none left.`,
        facts: [['Works', `${pc(W.salvo.chance)} of the time`], ['One destroyer has', `${W.salvo.count} salvos`]],
      }],
    ]],
    ['Orbital ship', [
      ['strike', 'Orbital missile', {
        is: 'Falls burning out of the sky on what the light has found.',
        does: `Everyone is warned where it will strike. It hits that place, not the submarine itself.`,
        counter: `You have ${ORBITAL.lock + ORBITAL.fall} seconds. Dive below ${m(ORBITAL.under)} or get as far away as you can. Its shock crosses the whole map, but only near the surface.`,
        facts: [['Strikes after', `${ORBITAL.lock + ORBITAL.fall} seconds`], ['Worst within', m(ORBITAL.core)]],
      }],
    ]],
  ],
};
export const ENTRIES = new Map(Object.entries(GUIDE).flatMap(([tab, groups]) => groups.flatMap(([group, list]) => list.map(([id, name, e]) => [id, { id, name, tab, group, ...e }]))));
const CARRIERS = [...ENTRIES.values()].filter((e) => e.carries?.length);

// Work of others that asks to be named where players can read it (src/assets/people/CREDITS.md)
const LINK = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
export const CREDITS = `<h4>Credits</h4><p class="credits">How the crews walk and stand comes from recordings of the ${LINK('https://doi.org/10.1145/3522618', '100STYLE dataset')} by Ian Mason, Sebastian Starke and Taku Komura, ${LINK('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}, adapted.</p>`;

const chips = (ids) => `<div class="chips">${ids.map((id) => `<button type="button" data-go="${id}">${ENTRIES.get(id).name}</button>`).join('')}</div>`;
function pageHtml(e) {
  const from = CARRIERS.filter((c) => c.carries.includes(e.id)).map((c) => c.id), part = (h, body) => `<h4>${h}</h4>${body}`;
  return `<h3 tabindex="-1">${e.name}</h3><p class="is">${e.is}</p>
    ${part(e.tab === 'ships' ? 'What it does' : 'What it is for', `<p>${e.does}</p>`)}${part(e.tab === 'ships' ? 'What to do about it' : 'How to counter it', `<p>${e.counter}</p>`)}
    ${e.facts.length ? `<dl>${e.facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
    ${e.carries?.length ? part('Weapons', chips(e.carries)) : ''}${from.length ? part('Carried by', chips(from)) : ''}`;
}

// `shows` is the showcase, SHOWN what there is to see of each entry: a list of [name of the view, exhibit]. busy(): whether a match is running, when the picture is taken and the guide is only to read
export function createGuide({ shows, SHOWN, busy, onClose }) {
  const el = document.createElement('div'); el.id = 'guide'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Guide');
  el.innerHTML = `<header><h2>Guide</h2><div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" id="tab-${k}" aria-controls="guide-list" data-tab="${k}">${n}</button>`).join('')}</div><button type="button" class="shut">Close <kbd>Esc</kbd></button></header>
    <nav id="guide-list" role="tabpanel"></nav><div class="stand" tabindex="0" aria-label="3D model. Drag or use the arrow keys to turn it, scroll or use plus and minus to zoom"><div class="how" role="group" aria-label="How to show it"><button type="button" data-how="">In action</button><button type="button" data-how="1">Model only</button></div><div class="views"></div><p>Drag to turn, scroll to zoom</p></div><article aria-live="polite"></article>`;
  document.body.append(el); const $ = (q) => el.querySelector(q), stand = $('.stand'), list = $('nav'), page = $('article'); let now = null, back = null, live = false, plain = false, last = { ships: 'sub', weapons: 'torpedo' };

  const views = () => (SHOWN[now] ?? []).filter(([, x]) => !plain || x.alone !== false).map(([n, x]) => [(plain && x.alone) || n, x]); // plain: only the model, on grey
  const view = (i) => { const all = views(); if (live) shows.open(all[i][1], plain); for (const [k, b] of [...$('.views').children].entries()) b.setAttribute('aria-pressed', k === i); };
  function pick(id, focus) {
    const e = ENTRIES.get(id); if (!e) return; const fresh = e.tab !== el.dataset.tab; now = id; last[e.tab] = id;
    if (fresh) {
      el.dataset.tab = e.tab; list.setAttribute('aria-labelledby', `tab-${e.tab}`); for (const b of el.querySelectorAll('[data-tab]')) { const on = b.dataset.tab === e.tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
      list.innerHTML = GUIDE[e.tab].map(([group, items]) => `<h4>${group}</h4>${items.map(([k, name]) => `<button type="button" data-go="${k}">${name}</button>`).join('')}`).join('') + (e.tab === 'ships' ? CREDITS : '');
    }
    for (const b of list.querySelectorAll('button')) { const on = b.dataset.go === id; if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    page.innerHTML = pageHtml(e); page.scrollTop = 0; if (focus) $('h3').focus({ preventScroll: true });
    lay();
  }
  function lay(first = '') { // the buttons under the model, and the model. first: the name of the view to begin with, if there is one
    for (const b of el.querySelectorAll('[data-how]')) b.setAttribute('aria-pressed', !!b.dataset.how === plain);
    const all = views(); $('.views').innerHTML = all.length > 1 ? all.map(([n], i) => `<button type="button" data-view="${i}">${n}</button>`).join('') : ''; if (all.length) view(Math.max(0, all.findIndex(([n]) => n === first)));
  }
  const measure = () => { if (live) shows.fitTo(stand.getBoundingClientRect()); };
  new ResizeObserver(measure).observe(stand);
  function open(id) {
    if (el.hidden) back = document.activeElement; live = !busy(); el.classList.toggle('plain', !live); el.hidden = false; document.body.classList.add('guiding'); delete el.dataset.tab; measure(); pick(id ?? now ?? 'sub'); measure(); list.querySelector('[aria-current]')?.focus({ preventScroll: true });
  }
  function close() { if (el.hidden) return; el.hidden = true; document.body.classList.remove('guiding'); if (live) shows.close(); live = false; onClose?.(); if (back?.isConnected) back.focus({ preventScroll: true }); back = null; }

  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tab) pick(last[b.dataset.tab]); else if (b.dataset.go) pick(b.dataset.go, !list.contains(b)); else if (b.dataset.view) view(Number(b.dataset.view)); else if (b.dataset.how !== undefined) { const was = $('.views [aria-pressed="true"]')?.textContent; plain = !!b.dataset.how; lay(was); } else if (b.classList.contains('shut')) close(); });
  // Turning and zooming, with a mouse, a finger or two, or the keys
  const held = new Map(); let gap = 0;
  stand.addEventListener('pointerdown', (e) => { if (!live || e.target.closest('button')) return; held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; stand.setPointerCapture(e.pointerId); stand.classList.add('held'); });
  stand.addEventListener('pointermove', (e) => {
    const was = held.get(e.pointerId); if (!was) return; const x = e.clientX - was[0], y = e.clientY - was[1]; held.set(e.pointerId, [e.clientX, e.clientY]);
    if (held.size > 1) { const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap && d) shows.zoom(gap / d); gap = d; } else shows.drag(x, y);
  });
  for (const k of ['pointerup', 'pointercancel']) stand.addEventListener(k, (e) => { held.delete(e.pointerId); gap = 0; if (!held.size) stand.classList.remove('held'); });
  stand.addEventListener('dblclick', (e) => { if (live && !e.target.closest('button')) shows.reset(); });
  stand.addEventListener('wheel', (e) => { if (!live) return; e.preventDefault(); shows.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 33 : 1))) * 0.0014)); }, { passive: false });
  // Before the keys of the game, which must not hear any of this
  window.addEventListener('keydown', (e) => {
    if (el.hidden) return; e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.altKey) return; const on = document.activeElement;
    if (e.code === 'Escape') { e.preventDefault(); close(); return; }
    if (e.code === 'Tab') { const all = [...el.querySelectorAll('button, .stand, a')].filter((o) => o.tabIndex >= 0 && o.offsetParent), i = all.indexOf(on), to = e.shiftKey ? i - 1 : i + 1; if (i < 0 || to < 0 || to >= all.length) { e.preventDefault(); all.at(e.shiftKey ? -1 : 0).focus(); } return; }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
    if (on === stand && live) { if (step) { e.preventDefault(); shows.drag(step[0] * 26, step[1] * 26); } else if (/^(Equal|NumpadAdd|Minus|NumpadSubtract)$/.test(e.code)) shows.zoom(/Equal|Add/.test(e.code) ? 0.85 : 1 / 0.85); return; }
    if (step && on?.dataset.tab) { e.preventDefault(); const k = TABS[(TABS.findIndex(([q]) => q === on.dataset.tab) + step[0] + step[1] + TABS.length) % TABS.length][0]; pick(last[k]); $(`#tab-${k}`).focus(); return; }
    if (step && list.contains(on)) { e.preventDefault(); const all = [...list.querySelectorAll('button')], b = all[all.indexOf(on) + step[0] + step[1]]; if (b) { pick(b.dataset.go); b.focus({ preventScroll: true }); } }
  }, true);
  return { open, close, get on() { return !el.hidden; }, get live() { return live; }, get now() { return now; } };
}
