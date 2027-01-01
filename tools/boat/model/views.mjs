// From where the rooms are looked at while they are made: room -> name -> { at, to, fov }. One line for each view; add those of a new room here
const D3 = -2.2, D2 = 0.35, D1 = 2.9; void D2; void D1;
export const VIEWS = {
  'torpedo.3': { fore: { at: [0.25, D3 + 1.66, -43.5], to: [-0.1, D3 + 1.25, -51], fov: 68 }, aft: { at: [-0.3, D3 + 1.66, -49.6], to: [0.1, D3 + 1.3, -40], fov: 68 }, breech: { at: [0.75, D3 + 1.6, -49.9], to: [1.9, D3 + 1.25, -51.3], fov: 62 }, side: { at: [0.7, D3 + 1.6, -46.2], to: [-2.2, D3 + 0.9, -47.6], fov: 62 }, panel: { at: [0.1, D3 + 1.6, -49.9], to: [0, D3 + 1.05, -51.2], fov: 62 }, bench: { at: [0.9, D3 + 1.6, -39.9], to: [-2.4, D3 + 1.0, -38.3], fov: 62 }, lockers: { at: [0.5, D3 + 1.6, -40.0], to: [2.9, D3 + 1.0, -38.2], fov: 66 }, up: { at: [0.1, D3 + 1.5, -42.4], to: [0.2, D3 + 2.35, -46.5], fov: 66 }, saddle: { at: [-0.45, D3 + 1.5, -46.2], to: [-1.5, D3 + 1.25, -46.95], fov: 52 } },
};
