// The wind over the sea: x and z, metres a second, the way the waves run. Smoke, flames and whatever else hangs in the air go with it
export const WIND = [5.2, 2.0];
// It comes and goes a little, the same for everything at one moment. About 1 on average
export const gust = (t) => 1 + 0.16 * Math.sin(t * 0.31) + 0.10 * Math.sin(t * 0.83 + 1.7) + 0.05 * Math.sin(t * 2.1 + 0.6);
