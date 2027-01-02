// Where the shadows of what stands on the islands are wanted in this frame. seabed.js asks, sunshade.js draws. A file of its own, because those two need each other's files otherwise
//   near: how far the camera is from the closest of them. x, y, z: the middle of the place. list(x, z, r): what throws a shadow there. state: another number once other things stand there
export const landWish = { value: null };
export const wantLand = (what) => { landWish.value = what; };
