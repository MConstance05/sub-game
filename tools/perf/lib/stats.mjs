// The arithmetic behind every number in a report, in one place, so that all tools mean the same by the same word. test/perf.test.js holds it to that.
export const sum = (q) => q.reduce((a, b) => a + b, 0);
export const mean = (q) => (q.length ? sum(q) / q.length : 0);
export const sorted = (q) => [...q].sort((a, b) => a - b);
// The value that a share k of all lies at or below (nearest rank: always one that was really measured, nothing in between)
export const quantile = (q, k) => { const s = sorted(q); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.ceil(s.length * k) - 1))] : 0; };
export const median = (q) => { const s = sorted(q), n = s.length; return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
export const deviation = (q) => { const m = mean(q); return Math.sqrt(mean(q.map((v) => (v - m) ** 2))); };
// How far repeated runs lie apart: the middle distance from their middle, made comparable to a standard deviation
export const spread = (q) => { const m = median(q); return 1.4826 * median(q.map((v) => Math.abs(v - m))); };
// A straight line through points: how much y grows for each x
export const slope = (xs, ys) => { const a = mean(xs), b = mean(ys), d = sum(xs.map((x) => (x - a) ** 2)); return d ? sum(xs.map((x, i) => (x - a) * (ys[i] - b))) / d : 0; };

export const LIMITS = [6.94, 8.33, 11.11, 16.67, 33.33, 50, 100, 250, 500]; // ms: 144, 120, 90, 60 and 30 frames a second, and stutters
const LOW = { low1: [0.01, 300], low01: [0.001, 5000] }; // share, and how many frames there have to be for it to mean something

// What a list of frame times says. ms: the time from the start of each frame to the start of the next
//   fps          frames divided by the time they took together. Not the mean of the rates, which would flatter
//   low1, low01  the slowest 1 or 0.1 percent of the frames, their mean time as a rate. The same as in src/bench.js
//   p95 to p999  nearest rank
//   pacing       the mean difference between one frame and the next: evenness, which an average hides
//   stutters     frames longer than 25 ms that also took more than twice the median of the 30 before. for each minute, and how long together
export function frameStats(ms) {
  if (!ms.length) return null; const all = sum(ms), slow = sorted(ms).reverse(), out = { frames: ms.length, seconds: all / 1000, fps: 1000 / mean(ms), mean: mean(ms), median: median(ms), medianFps: 1000 / median(ms), p95: quantile(ms, 0.95), p99: quantile(ms, 0.99), worst: slow[0], deviation: deviation(ms) };
  if (ms.length >= 5000) out.p999 = quantile(ms, 0.999);
  for (const [k, [share, least]] of Object.entries(LOW)) if (ms.length >= least) out[k] = 1000 / mean(slow.slice(0, Math.max(1, Math.round(ms.length * share))));
  out.pacing = ms.length > 1 ? mean(ms.slice(1).map((v, i) => Math.abs(v - ms[i]))) : 0;
  const jerks = ms.filter((v, i) => v > 25 && i >= 5 && v > 2 * median(ms.slice(Math.max(0, i - 30), i))); out.stutters = jerks.length; out.stuttersPerMinute = (jerks.length / all) * 60_000; out.stutterMs = sum(jerks);
  let run = 0; out.longestBelow60 = 0; for (const v of ms) { run = v > 1000 / 60 ? run + v : 0; out.longestBelow60 = Math.max(out.longestBelow60, run); } // ms, frames that follow each other and are all too long for 60 a second
  out.over = Object.fromEntries(LIMITS.map((l) => [l, ms.filter((v) => v > l).length])); return out;
}

// What holds a scene back. work: ms of the page's own thread for a frame, gpu: ms of the graphics card, frame: from one frame to the next
export function boundBy({ work, gpu, frame }) {
  if (gpu === null || gpu === undefined) return 'unknown'; const w = work / frame, g = gpu / frame;
  if (w < 0.6 && g < 0.6) return 'neither'; // waiting: for the screen, another process, or the driver
  return w > g * 1.15 ? 'processor' : g > w * 1.15 ? 'graphics card' : 'both';
}
