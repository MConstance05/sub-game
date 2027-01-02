// The sizes a match can have. The host picks one, it goes out with the match settings (`map` in the lobby and round messages), and terrain.use()
// writes its numbers into WORLD, on the host as well as for every player. So read WORLD.battleRadius and the rest when you need them, and never keep a copy.
// Weapons, sonar and boats are the same on every map. Only the sea is smaller or larger.
import { WORLD } from './constants.js';

export const USUAL = 'medium';
// islands and seamounts: [x, z, radius, peak height above sea level], negative for a peak under water. canyons: winding lines, each a list of points.
// shift: where in the endless pattern of hills this map lies, so that no two are alike
export const MAPS = {
  small: {
    name: '2 × 2 km', note: 'Close quarters, rounds of 8 minutes',
    world: { half: 2250, cells: 225, battleRadius: 1000, hardRadius: 1060, spawnRadius: 730, edge: 1500, far: 0, wide: 0.385, apart: 0.5, whales: 2, drift: 1, light: 1, lull: 2.5, minutes: 8, woods: 4000 },
    land: {
      shift: [5200, -3100],
      islands: [[-290, -240, 388, 88], [340, 210, 350, 62], [-1640, 820, 420, 96], [1500, -1180, 460, 120]],
      seamounts: [[300, -480, 260, -72], [-420, 440, 260, -88], [1450, 1250, 480, -70], [-1300, -1350, 480, -84]],
      canyons: [[[-2200, 500], [-1000, 250], [-250, 120], [120, -150], [700, -420], [2200, -300]]],
    },
  },
  medium: {
    name: '5 × 5 km', note: 'The usual map, rounds of 10 minutes',
    world: { ...WORLD },
    land: {
      shift: [0, 0],
      islands: [[-820, -560, 620, 150], [980, 420, 560, 115], [260, -1500, 430, 62], [-420, 1330, 480, 88], [1750, -900, 330, 34]],
      seamounts: [
        [120, 60, 520, -58], [-1650, 420, 520, -70], [820, -640, 430, -95],
        [-1180, 1560, 420, -90], [1500, 1350, 520, -64], [-1500, -1450, 520, -80],
        [350, 900, 360, -120], [2150, 250, 380, -85], [-250, -2250, 420, -100],
      ],
      canyons: [
        [[-2600, -200], [-1500, -150], [-700, 260], [-150, 560], [500, 480], [900, 1000], [1000, 1900], [1300, 2700]],
        [[-900, -2700], [-700, -1700], [-150, -900], [420, -320], [1250, -260], [2700, -500]],
      ],
    },
  },
  large: {
    name: '8 × 8 km', note: 'A long hunt, rounds of 15 minutes',
    world: { half: 4950, cells: 495, battleRadius: 4000, hardRadius: 4200, spawnRadius: 2900, edge: 4550, far: 3000, wide: 1.54, apart: 1.4, whales: 8, drift: 2.2, light: 1.4, lull: 0.4, minutes: 15, woods: 7800 },
    land: {
      bays: [[2316, 1833, 0], [-2609, 875, 3.665], [1510, -3075, 3.665]],
      shift: [-9400, 7700],
      islands: [
        [-1050, -760, 790, 158], [1180, 560, 620, 120], [420, -1900, 520, 78], [-620, 1500, 560, 96], [2250, -1150, 430, 46],
        [-2550, 620, 700, 135], [2500, 2050, 720, 150], [-2050, -2500, 540, 88], [950, 3150, 460, 58], [1650, -3150, 660, 96], [-1900, 2950, 430, 40],
      ],
      seamounts: [
        [160, 90, 560, -62], [-1900, -350, 480, -76], [1250, -760, 460, -92], [-1500, 900, 420, -88], [2050, 1000, 460, -70],
        [450, 1150, 400, -118], [3300, 300, 520, -80], [-3400, -700, 520, -72], [-300, -3200, 520, -94], [-3000, 2000, 480, -86],
        [2950, -2300, 520, -66], [-650, -1750, 420, -108], [200, 2300, 460, -84], [-1000, 3500, 420, -100], [3300, 1100, 380, -104],
      ],
      canyons: [
        [[-4900, -200], [-3200, -100], [-1900, 200], [-700, 420], [200, 640], [900, 1500], [1500, 2500], [2100, 4900]],
        [[-1300, -4900], [-1100, -3300], [-250, -1300], [600, -450], [1900, -350], [3400, -900], [4900, -700]],
        [[-4900, 3000], [-3300, 2700], [-1500, 2200], [-200, 3000], [300, 4900]],
      ],
    },
  },
};
// Whatever arrives, this gives back the name of a map there is
export const cleanMap = (m) => (typeof m === 'string' && Object.hasOwn(MAPS, m) ? m : USUAL);
