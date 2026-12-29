// Holds one result against another and against the budgets (tools/perf/budgets.json), and says how serious each difference is.
//
//   critical   a technical limit is broken, or something got much worse and the measurement is sure of it
//   warning    look into it, or say why it is worth it
//   info       worth knowing, nothing to do
//   better     the same the other way round
import { spread } from './stats.mjs';
import { apart, notes as notesOn } from './env.mjs';

export const LEVELS = ['same', 'better', 'info', 'warning', 'critical'], rank = (l) => LEVELS.indexOf(l);
const patterns = new Map();
// * stands for anything within one part of a name, ** for anything at all
export function fits(pattern, name) { let r = patterns.get(pattern); if (!r) patterns.set(pattern, (r = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*')}$`))); return r.test(name); }
export const ruleFor = (budgets, name) => budgets.rules.find((r) => [].concat(r.match).some((m) => fits(m, name))) ?? null; // the first that fits: special ones stand before general ones
const UP = new Set(['fps', 'times']); // of these, more is better
const show = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100).toLocaleString('en');

// How much worse `now` is than `was`. `sure`: every run of one is worse than every run of the other, or it is a count, which does not vary
export function change(now, was) {
  const up = UP.has(now.unit), by = up ? was.v - now.v : now.v - was.v, a = now.runs ?? [now.v], b = was.runs ?? [was.v], counted = now.how !== 'measured';
  const apart = up ? Math.max(...a) < Math.min(...b) : Math.min(...a) > Math.max(...b), better = up ? Math.min(...a) > Math.max(...b) : Math.max(...a) < Math.min(...b), noise = counted ? 0 : 2 * Math.max(spread(a), spread(b));
  return { by, part: was.v ? by / Math.abs(was.v) : by > 0 ? Infinity : by < 0 ? -Infinity : 0, noise, sure: counted || (a.length >= 3 && b.length >= 3 && (by > 0 ? apart : better)), counted };
}
function judge(rule, c, base = {}) {
  rule = { ...base, ...rule };
  if (Math.abs(c.by) <= Math.max(rule.least ?? 0, c.noise)) return 'same'; const { warn = 0.05, critical = 0.25, info = warn / 2 } = rule, p = Math.abs(c.part);
  if (c.by < 0) return p >= info && c.sure ? 'better' : 'same'; if (p >= critical) return c.sure ? 'critical' : 'warning'; if (p >= warn) return c.sure ? 'warning' : 'info'; return p >= info && c.sure ? 'info' : 'same';
}
// An allowance (exceptions.json) holds up to the value it names and until its date, and never for anything else
function excused(list, name, v, unit, today) { const l = list.filter((e) => fits(e.metric, name)).map((e) => { const late = e.until < today, over = !(UP.has(unit) ? v >= e.upTo : v <= e.upTo); return { ...e, late, over, holds: !late && !over }; }); return l.find((e) => e.holds) ?? l.at(-1) ?? null; }
export function checkAllowances(list) { for (const [i, e] of list.entries()) { for (const k of ['metric', 'reason', 'benefit', 'feature', 'cost', 'review', 'until']) if (typeof e[k] !== 'string' || !e[k]) throw new Error(`Allowance ${i + 1} in tools/perf/exceptions.json lacks "${k}"`); if (!Number.isFinite(e.upTo)) throw new Error(`Allowance ${i + 1} (${e.metric}) needs a number as "upTo"`); if (!/^\d{4}-\d\d-\d\d$/.test(e.until)) throw new Error(`Allowance ${i + 1} (${e.metric}): "until" is written like 2027-03-31`); if (/\*$/.test(e.metric)) throw new Error(`Allowance ${i + 1} (${e.metric}) has to name one kind of number, not all of them`); } return list; }

// Limits that depend on more than the name: what kind of model a file is, and which frame rate this computer should reach. They only ever warn
export function special(name, result, budgets) {
  const a = name.match(/^asset\/(.+)\/(triangles|card|draws|bytes)$/); if (a) { const kind = budgets.which?.[a[1]], c = budgets.classes?.[kind]; return c ? { warn: c[a[2]], of: `a file of the kind "${kind}"` } : null; }
  const f = name.match(/^([^/]+)\/(fps\.(?:mean|low1))$/); if (!f) return null; const p = result.env?.page, kind = result.detail?.[f[1]]?.kind, t = budgets.targets?.list.find((q) => p && q.drawn.join() === p.drawn.join() && q.quality === p.quality), v = t?.[kind]?.[f[2]]; return v ? { warn: v, of: t.name } : null;
}
// Some numbers only mean the same under the same conditions
export const conditions = (r) => ({ set: r.set, node: r.env?.machine?.node?.split('.')[0], drawn: r.counted?.join('x') });
const unlike = (rule, a, b, was) => { const x = conditions(a), y = b.conditions?.[was.c] ?? conditions(b); return rule.order && x.set !== y.set ? 'other scenarios were played before it' : (rule.order || rule.size) && x.drawn !== y.drawn ? 'counted at another resolution' : rule.node && x.node !== y.node ? 'counted by another version of Node' : null; };

// refs: [{ name, result, kind: 'previous' | 'main' | 'approved' }]. Returns every metric with what is wrong with it, and what to do as a whole
export function compare(result, refs, budgets, exceptions = [], { today = new Date().toISOString().slice(0, 10) } = {}) {
  const rows = [], left = refs.map((r) => ({ name: r.name, why: apart(result.env ?? {}, r.result.env ?? {}) })), main = refs.find((r) => r.kind === 'main')?.result;
  for (const [name, m] of Object.entries(result.metrics)) {
    const rule = ruleFor(budgets, name); if (!rule || rule.skip) continue; const row = { name, ...m, rule: rule.name, category: rule.category, enforce: !!rule.enforce, level: 'same', against: [], why: [] }, raise = (l, why) => { if (rank(l) > rank(row.level)) row.level = l; if (why) row.why.push(why); };
    if (m.how === 'measured' && rule.real && result.env?.class !== 'hardware') { row.level = 'same'; row.void = 'drawn in software: the time says nothing'; rows.push(row); continue; }
    const own = special(name, result, budgets), L = own ? { ...rule.limit, ...own } : rule.limit; if (L) { const worse = (v) => v !== undefined && (UP.has(m.unit) ? m.v < v : m.v > v) && !(rule.real && result.env?.class !== 'hardware'); const had = main?.metrics[name], old = had && !(change(m, had).by > 0) && !own && m.how !== 'measured'; if (worse(L.critical)) raise(old ? 'warning' : 'critical', `${old ? 'as in main: ' : ''}${show(m.v)} ${m.unit}, ${UP.has(m.unit) ? 'below' : 'beyond'} the limit of ${show(L.critical)}`); else if (worse(L.warn)) raise('warning', `${show(m.v)} ${m.unit}, ${UP.has(m.unit) ? 'below' : 'beyond'} the ${own ? `target of ${show(L.warn)} for ${own.of}` : `budget of ${show(L.warn)}`}`); }
    for (const [i, r] of refs.entries()) {
      const was = r.result.metrics[name]; if (!was) { if (r.kind === 'main' || refs.length === 1) { row.fresh = true; if (rule.fresh !== undefined && m.v > rule.fresh) raise('warning', `new, and larger than ${show(rule.fresh)} ${m.unit}`); else raise('info'); } continue; }
      if (m.how === 'measured' && left[i].why.length) { row.against.push({ name: r.name, was: was.v, void: true }); continue; }
      const why = unlike(rule, result, r.result, was); if (why) { row.against.push({ name: r.name, was: was.v, void: why }); continue; }
      const c = change(m, was); let level = judge(rule, c, budgets.defaults); row.against.push({ name: r.name, kind: r.kind, was: was.v, by: c.by, part: c.part, level, sure: c.sure });
      if (r.kind === 'approved' && main?.metrics[name] && level === 'critical') { const mine = change(m, main.metrics[name]); if (judge(rule, mine, budgets.defaults) === 'same') level = 'warning'; } // it was there before this change: it has to be seen, but this change is not to blame
      if (r.kind === 'previous' && rank(level) > rank('info')) level = 'info'; // the last run may have been anything
      if (level !== 'same') raise(level, level === 'better' ? null : `${c.by > 0 && !UP.has(m.unit) ? '+' : ''}${show(UP.has(m.unit) ? -c.by : c.by)} ${m.unit} ${Number.isFinite(c.part) ? `(${(100 * c.part).toFixed(1)}% worse) ` : ''}than ${r.name}${c.sure ? '' : ', not certain: repeat it'}`);
    }
    if (rank(row.level) >= rank('warning')) { const e = excused(exceptions, name, m.v, m.unit, today); if (e?.holds) { row.excused = e; row.was = row.level; row.level = 'info'; row.why.push(`allowed up to ${show(e.upTo)}${e.until ? ` until ${e.until}` : ''}: ${e.reason}`); } else if (e) row.why.push(e.late ? `its allowance ended on ${e.until}` : `beyond its allowance of ${show(e.upTo)}`); if (rule.hint) row.hint = rule.hint; }
    rows.push(row);
  }
  // A model file that nobody has said the kind of has no budget yet
  if (budgets.which) for (const r of rows) { const f = r.name.match(/^asset\/(.+\.glb)\/card$/); if (f && !budgets.which[f[1]] && rank(r.level) < rank('warning')) { r.level = 'warning'; r.why.push('its kind is not known yet: add it under "which" in tools/perf/budgets.json'); } }
  // What could not be measured in the version it is held against: without this a loss of the comparison would look like a good result
  const missing = [...new Map(refs.flatMap((r) => (r.result.failed ?? []).map((f) => [`${r.name} ${f.id}`, { ref: r.name, ...f }]))).values()], notes = refs.flatMap((r) => notesOn(result.env ?? {}, r.result.env ?? {}).map((t) => `${t} (${r.name})`)), aimless = result.env?.class === 'hardware' && result.env.page && rows.some((r) => /\/fps\.mean$/.test(r.name)) && !budgets.targets?.list.some((q) => q.drawn.join() === result.env.page.drawn.join() && q.quality === result.env.page.quality);
  const gone = main ? Object.keys(main.metrics).filter((k) => !(k in result.metrics) && ruleFor(budgets, k) && !ruleFor(budgets, k).skip) : [], late = exceptions.filter((e) => e.until && e.until < today), count = (l) => rows.filter((r) => r.level === l).length, blocking = rows.filter((r) => r.level === 'critical' && r.enforce);
  rows.sort((a, b) => rank(b.level) - rank(a.level) || Math.max(0, ...b.against.map((q) => q.part ?? 0)) - Math.max(0, ...a.against.map((q) => q.part ?? 0)));
  return { rows, gone, late, missing, notes: rows.some((r) => r.how === 'measured' && !r.void) ? notes : [], aimless, apart: left.filter((q) => q.why.length), counts: Object.fromEntries(LEVELS.map((l) => [l, count(l)])), blocking, status: blocking.length ? 'critical' : count('critical') || count('warning') ? 'warning' : 'good' };
}

// One line for each thing to do: the worst number of each rule, and how many more there are of it
export function grouped(rows) { const g = new Map(); for (const r of rows) { const k = `${r.level} ${r.rule}`; if (g.has(k)) g.get(k).more.push(r); else g.set(k, { ...r, more: [] }); } return [...g.values()]; }
