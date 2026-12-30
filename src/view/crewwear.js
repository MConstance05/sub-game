// What everybody on the ships wears at work: the pieces (WEAR in crewman.js), their colours and the letters on the vest. After photographs of each job and the Navy's own table of colours and
// markings for flight decks. A new job is one more line here; jobOf() says who gets it. Pieces fit each other as they are listed: a jersey, an overall or a shirt; trousers (cargo, tucked over the
// boots) or slacks (straight); one thing on the head; at most one of vest, kapok and armour. The colours: jersey also dyes overall and shirt, vest whatever is worn over them, helmet every hat, legs the slacks,
// gloves the gloves (left out: as they are painted, olive and leather). Goggles are before the eyes wherever aircraft move; in the hangar and while somebody rests they are pushed up (crewjobs.js)
const GREEN = { jersey: 0x2b5f3c, vest: 0x2a5238, helmet: 0x1f6a38 }, YELLOW = { jersey: 0xbd942c, vest: 0xb58c26, helmet: 0xcb9b1c }, RED = { jersey: 0x82241f, vest: 0x7a221d, helmet: 0x96221d }, PURPLE = { jersey: 0x503c6c, vest: 0x4e3868, helmet: 0x563c7c }, BLUE = { jersey: 0x2b4674, vest: 0x284069, helmet: 0x2c5190 }, BROWN = { jersey: 0x5c4632, vest: 0x5a432e, helmet: 0x66442a }, WHITE = { jersey: 0xc9cac4, vest: 0xc6c7c0, helmet: 0xd6d7d2 };
const KHAKI = 0x8a7a58, NAVY = 0x222a3a, ORANGE = 0xb84a1a, HATWHITE = 0xd4d5d0;
const deck = (colours, letters, more = [], o = {}) => ({ ...colours, letters, wear: ['hair_low', 'jersey', 'trousers', 'vest', 'marks', 'helmet', 'goggles_down', 'belt', 'radio', 'boots', 'gloves', ...more], ...o });
const swap = (o, off, on) => ({ ...o, wear: [...o.wear.filter((w) => !off.includes(w)), ...on] });
const sailor = (hat, more = [], o = {}) => ({ jersey: NAVY, legs: NAVY, helmet: 0x1c2433, wear: ['hair_low', 'overall', 'names', 'slacks', 'belt', 'boots', ...hat, ...more], ...o });
const seaman = (helmet, more = [], o = {}) => ({ jersey: ORANGE, legs: ORANGE, helmet, wear: ['hair_low', 'overall', 'tape', 'slacks', 'boots', 'hardhat', ...more], ...o });

export const OUTFITS = {
  // ---- aircraft carrier, flight deck and hangar
  'flight deck, green': swap(deck(GREEN, 'MAINT'), ['goggles_down'], ['goggles_up']), // the approved crew member: aircraft maintenance
  'catapult crew': deck(GREEN, 'C'), 'arresting gear crew': deck(GREEN, 'A'),
  'catapult officer': swap(deck({ ...YELLOW, helmet: GREEN.helmet }, 'SHOOTER', [], { legs: KHAKI }), ['trousers'], ['slacks']), // officers wear khaki, and a green helmet to the yellow vest
  'aircraft director': deck(YELLOW, 'ASST FLY 1'),
  'ordnance crew': swap(deck(RED, 'ORD', ['pouches']), ['radio'], []), 'crash and salvage crew': swap(deck(RED, 'CRASH SALVAGE', ['silver']), ['trousers', 'belt'], []), // ready for a fire at any moment: aluminised trousers
  'plane captain': swap(deck(BROWN, 'VFA 27 PC', ['chains']), ['radio'], []),
  'fuel crew': swap(deck(PURPLE, 'FUEL'), ['radio'], []),
  'chock crew': swap(deck(BLUE, '37'), ['radio'], []), 'tractor driver': swap(deck(BLUE, 'TRACTOR'), ['goggles_down'], ['goggles_up']), 'elevator operator': deck({ ...BLUE, helmet: WHITE.helmet }, 'E'),
  'safety officer': deck(WHITE, 'SAFETY'),
  'landing signal officer': { ...WHITE, jersey: 0x4b4d3d, legs: 0x4b4d3d, letters: 'LSO', wear: ['hands', 'hair', 'hair_low', 'overall', 'slacks', 'vest', 'marks', 'shades', 'boots'] }, // pilots: flight suit, sunglasses, no helmet
  // ---- destroyer: dark blue overalls
  'line handler': sailor(['hardhat'], ['kapok', 'gloves'], { helmet: 0x2a56a0 }), 'anchor chief': swap(sailor(['hardhat'], ['vest', 'marks', 'gloves'], { helmet: HATWHITE, vest: WHITE.vest, letters: 'DDG 74', gloves: 0x5d4326 }), ['names'], []), // in charge of the line handlers: a white vest with the number of the ship
  'boat crew': sailor(['hardhat'], ['rolled', 'arms', 'gloves'], { helmet: 0x2a56a0 }),
  'sailor': sailor(['cap'], ['hands']), 'armed lookout': sailor(['combat'], ['armour', 'hands'], { helmet: 0x44483a }),
  'landing signalman': swap(sailor([], ['vest', 'marks', 'helmet', 'goggles_down', 'gloves'], { vest: YELLOW.vest, helmet: YELLOW.helmet, letters: 'LSE' }), ['names'], []),
  'helicopter chock crew': swap(sailor([], ['vest', 'marks', 'helmet', 'goggles_down', 'gloves'], { vest: BLUE.vest, helmet: BLUE.helmet, letters: '37' }), ['names'], []),
  // ---- container ship: civilians in orange overalls with reflective bands; the colour of the hard hat tells the rank
  // One company, one overall; what differs is what the work leaves on it and what they carry. Bosun: radio, knife and marlinspike. Fitter, from the engine room: pouches, sleeves rolled up, grease. Painter: spots of paint
  'able seaman': seaman(HATWHITE, ['gloves'], { gloves: 0x8a6a3c }), 'bosun': seaman(0x2a56a0, ['gloves', 'bosun'], { gloves: 0x4a3420 }), 'fitter': seaman(0xd0a01c, ['gloves', 'pouches', 'rolled', 'arms'], { gloves: 0x24262a, soil: 0.6 }), 'ship painter': swap(seaman(HATWHITE, ['gloves', 'shades'], { gloves: 0x9a9c98, soil: -1 }), ['tape'], []),
  'ship officer': { jersey: 0xffffff, legs: 0x1b2130, wear: ['hands', 'arms', 'hair', 'hair_low', 'white', 'slacks', 'shades', 'boots'] },
  // ---- for the viewer
  'uniform only': { jersey: GREEN.jersey, wear: ['hands', 'hair', 'hair_low', 'jersey', 'trousers', 'belt', 'boots'] },
  'shirt and trousers': { wear: ['hands', 'arms', 'hair', 'hair_low', 'shirt', 'trousers', 'boots'] },
};
// The crews of each place, for what is made ready while the game loads
export const CREWS = {
  carrier: ['flight deck, green', 'catapult crew', 'arresting gear crew', 'catapult officer', 'aircraft director', 'ordnance crew', 'crash and salvage crew', 'plane captain', 'fuel crew', 'chock crew', 'tractor driver', 'elevator operator', 'safety officer', 'landing signal officer'],
  destroyer: ['line handler', 'anchor chief', 'boat crew', 'sailor', 'armed lookout', 'landing signalman', 'helicopter chock crew'], cargo: ['able seaman', 'bosun', 'fitter', 'ship painter', 'ship officer'],
};
const SHIP = { anchor: 'line handler', 'anchor chief': 'anchor chief', boat: 'boat crew', painter: 'sailor', lookout: 'armed lookout', 'landing signals': 'landing signalman', 'deck handler': 'helicopter chock crew', messenger: 'sailor', sweeper: 'sailor', seaman: 'able seaman', bosun: 'bosun', 'ship painter': 'ship painter', fitter: 'fitter', 'ordinary seaman': 'able seaman', mate: 'ship officer' };
const COLOUR = { green: ['flight deck, green', 'arresting gear crew', 'catapult crew'], yellow: ['aircraft director'], red: ['ordnance crew'], purple: ['fuel crew'], blue: ['chock crew', 'elevator operator'], brown: ['plane captain'], white: ['safety officer'] };
// p: somebody of a crew as it is placed and led (deckcrew.js, deckops.js, hangar.js, shipcrew.js): role, act, number and wear.job, the work or its colour
export function jobOf(p, i = 0) {
  const job = p.wear?.job; if (SHIP[job]) return SHIP[job]; const n = p.n ?? i; if (p.act === 'sit' && job === 'blue') return 'tractor driver';
  if (p.role === 'shooter') return 'catapult officer'; if (p.role === 'hook') return 'catapult crew'; if (p.role === 'safety') return n % 2 ? 'safety officer' : 'landing signal officer'; if (p.role === 'walk' && job === 'red') return 'crash and salvage crew';
  const l = COLOUR[job] ?? COLOUR.green; if (!p.role) return l[0]; if (p.role === 'walk' && job === 'blue') return p.n === 22 ? l[1] : l[0]; return l[n % l.length];
}
// Whether goggles are pushed up: down in the hangar (nobody there has a place in a launch, so no role), at the wheel and while somebody talks
export const restOf = (p) => (!p.role && !SHIP[p.wear?.job]) || p.act === 'talk' || p.act === 'sit';
