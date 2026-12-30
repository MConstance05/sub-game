// What the browser was doing in the long frames of a scene: cleaning up memory, sending pictures, building programs, work of the page. For `render --trace <folder>`.
// Recording costs a little time itself, so its frame rates are for finding causes only
import fs from 'node:fs'; import path from 'node:path';
const KINDS = ['v8', 'devtools.timeline', 'blink.user_timing', 'gpu', 'disabled-by-default-v8.gc', 'disabled-by-default-v8.compile'];
export async function record(browser) {
  const events = []; let ended; const over = new Promise((ok) => { ended = ok; }); let on = true;
  browser.hear(undefined, (method, p) => { if (!on) return; if (method === 'Tracing.dataCollected') events.push(...p.value); else if (method === 'Tracing.tracingComplete') { on = false; ended(); } });
  await browser.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: KINDS } });
  return async () => { await browser.send('Tracing.end'); await over; return events; };
}
// The frames of the page (marked `frame` by page/scenario.js), and for each long one what overlapped with it, longest first
export function longFrames(events, frames, { above = 16.67, most = 40 } = {}) {
  const marks = events.filter((e) => e.name === 'frame' && /user_timing/.test(e.cat)).sort((a, b) => a.ts - b.ts), main = marks[0]?.tid, pid = marks[0]?.pid, names = new Map(events.filter((e) => e.name === 'thread_name').map((e) => [`${e.pid} ${e.tid}`, e.args.name]));
  const spans = events.filter((e) => e.ph === 'X' && e.dur > 300), rows = [];
  for (let i = 0; i < frames.ms.length && i + 1 < marks.length; i++) {
    if (frames.ms[i] <= above) continue; const a = marks[i].ts, b = marks[i + 1].ts, sum = new Map();
    for (const e of spans) { const both = Math.min(b, e.ts + e.dur) - Math.max(a, e.ts); if (both < 300) continue; const who = e.pid === pid ? (e.tid === main ? 'page' : names.get(`${e.pid} ${e.tid}`) ?? 'worker') : names.get(`${e.pid} ${e.tid}`) ?? 'other', k = `${who}: ${e.name}`; sum.set(k, (sum.get(k) ?? 0) + both / 1000); }
    rows.push({ i, t: +frames.t[i].toFixed(3), ms: +frames.ms[i].toFixed(1), work: +frames.work[i].toFixed(1), gpu: frames.gpu[i] === null ? null : +frames.gpu[i].toFixed(1), calls: frames.calls[i], doing: [...sum].sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => `${k} ${v.toFixed(1)}`) });
  }
  return rows.sort((x, y) => y.ms - x.ms).slice(0, most).sort((x, y) => x.i - y.i);
}
// Cleaning up: how often, how long the page stood still for it, and the longest
export function cleaning(events) {
  const out = {}; for (const e of events) { if (e.ph !== 'X' || !/^(MinorGC|MajorGC|V8\.GCScavenger|V8\.GCFinalizeMC|V8\.GCMarkCompactor|V8\.GCIncrementalMarking|V8\.GC_MC_.*(MARK|EVACUATE|SWEEP)$)/.test(e.name)) continue; const o = (out[e.name] ??= { times: 0, ms: 0, longest: 0 }); o.times++; o.ms += (e.dur ?? 0) / 1000; o.longest = Math.max(o.longest, (e.dur ?? 0) / 1000); }
  for (const o of Object.values(out)) { o.ms = +o.ms.toFixed(1); o.longest = +o.longest.toFixed(1); } return out;
}
// Everything above 0.3 ms on every thread, in milliseconds from the first frame: [thread, what, when, how long]
function all(events) {
  const marks = events.filter((e) => e.name === 'frame' && /user_timing/.test(e.cat)).sort((a, b) => a.ts - b.ts), t0 = marks[0]?.ts ?? 0, main = `${marks[0]?.pid} ${marks[0]?.tid}`, names = new Map(events.filter((e) => e.name === 'thread_name').map((e) => [`${e.pid} ${e.tid}`, e.args.name]));
  return events.filter((e) => e.ph === 'X' && e.dur > 300).sort((a, b) => a.ts - b.ts).map((e) => { const k = `${e.pid} ${e.tid}`; return [k === main ? 'page' : `${names.get(k) ?? '?'} ${k}`, e.name, +((e.ts - t0) / 1000).toFixed(2), +(e.dur / 1000).toFixed(2)]; });
}
export function keep(folder, name, events, run) {
  fs.mkdirSync(folder, { recursive: true }); const long = events && longFrames(events, run.frames), gc = events && cleaning(events);
  fs.writeFileSync(path.join(folder, `${name}.json`), JSON.stringify({ frames: run.frames, before: run.before, after: run.after, long, gc, all: events && all(events) }));
  return { long, gc };
}
