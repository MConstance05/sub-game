// The proposal: what each thing costs, the least and the most of it, and how many come together. A design, not used by the game. How they were measured: README.md
export const BUDGET = 1000;
//            [price of a lot, things in a lot, most]
export const PRICE = {
  torpedo: [30, 1, 24], needle: [30, 1, 24], nuketorp: [50, 1, 2], tomahawk: [25, 1, 12], missile: [35, 1, 12], hyper: [30, 1, 12], icbm: [90, 1, 2], deep: [90, 1, 2],
  rockets: [60, 1, 6], podair: [60, 12, 48], podshield: [60, 21, 63], podgun: [70, 24, 72], mine: [10, 1, 12], decoy: [15, 1, 20], anti: [20, 1, 6], sam: [10, 1, 8],
  plane: [40, 1, 1], heli: [80, 1, 2], jet: [130, 1, 2],
};
export const LEAST = { torpedo: 4, decoy: 4 };
export const costOf = (kit) => Object.entries(kit).reduce((a, [k, n]) => a + Math.ceil(n / PRICE[k][1]) * PRICE[k][0], 0);
// Against the rules for what fits together: twelve cruise hatches, one load in the launcher
export const fits = (kit) => (kit.missile ?? 0) + (kit.hyper ?? 0) <= 12 && ['rockets', 'podair', 'podshield', 'podgun'].filter((k) => kit[k]).length <= 1 && Object.entries(kit).every(([k, n]) => n <= PRICE[k][2]) && Object.entries(LEAST).every(([k, n]) => (kit[k] ?? 0) >= n);
// The examples, each within the budget
export const EXAMPLES = {
  'All-rounder': { torpedo: 10, needle: 4, missile: 6, decoy: 8, anti: 3, mine: 2, plane: 1, jet: 1 },
  'Torpedo hunter': { torpedo: 18, needle: 8, decoy: 12, plane: 1 },
  'Missile boat': { torpedo: 6, missile: 12, anti: 6, decoy: 6, mine: 1, podshield: 21, heli: 1, plane: 1 },
  'Long arm': { torpedo: 6, missile: 6, hyper: 6, decoy: 6, anti: 3, mine: 3, heli: 1, plane: 1, jet: 1 },
  'Ambusher': { torpedo: 10, needle: 10, mine: 10, decoy: 10, sam: 3, heli: 1, plane: 1 },
  'Air commander': { torpedo: 10, needle: 2, mine: 2, decoy: 8, sam: 4, heli: 2, plane: 1, jet: 2 },
  'Doomsday boat': { torpedo: 6, needle: 4, nuketorp: 2, icbm: 2, deep: 2, decoy: 8, anti: 4, plane: 1 },
  'Surface raider': { torpedo: 10, missile: 6, rockets: 3, mine: 2, decoy: 6, anti: 6, sam: 4, plane: 1 },
  'Fortress': { torpedo: 12, mine: 10, decoy: 16, anti: 6, sam: 8, podshield: 21, plane: 1 },
};
