// Sends only the parts of a snapshot that changed since the last one. The channel delivers everything in
// order, so the other end can fill in the rest from what it already has. The first one is always whole.
const same = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));
const idOf = (o) => o?.i ?? o?.k; // things in a list carry one of these

// What is new in `now`. Something that lost a value is sent whole, marked `_`
function changes(was, now) {
  if (!was) return { ...now, _: 1 };
  const out = {};
  for (const k in was) if (now[k] === undefined && was[k] !== undefined) return { ...now, _: 1 };
  for (const k in now) if (!same(was[k], now[k])) out[k] = now[k];
  return out;
}
function apply(was, m) {
  if (!m._) return { ...was, ...m };
  const { _, ...whole } = m;
  return whole;
}
const isList = (v) => Array.isArray(v) && (!v.length || idOf(v[0]) !== undefined);
const index = (list) => new Map(list?.map((o) => [idOf(o), o]));

export class Slimmer {
  constructor() { this.had = null; }
  // `s` must not be changed afterwards
  pack(s) {
    const was = this.had, out = { t: s.t, now: s.now };
    if (!was) out.all = 1;
    for (const k in s) {
      if (k === 't' || k === 'now') continue;
      if (k === 'me' && s.me) out.me = changes(was?.me, s.me);
      else if (was && same(was[k], s[k])) continue;
      else if (k !== 'pr' && isList(s[k])) {
        const before = index(was?.[k]);
        out[k] = s[k].map((o) => { const c = changes(before.get(idOf(o)), o); if (o.i !== undefined) c.i = o.i; else c.k = o.k; return c; });
      } else out[k] = s[k];
    }
    this.had = s;
    return out;
  }
}

export class Filler {
  fill(m) {
    const was = m.all ? {} : this.had ?? {}, s = { ...was, ...m };
    delete s.all;
    for (const k in m) {
      if (k === 'me' && m.me) s.me = apply(was.me, m.me);
      else if (k !== 'pr' && Array.isArray(m[k])) { const before = index(was[k]); s[k] = m[k].map((o) => apply(before.get(idOf(o)), o)); }
    }
    return (this.had = s);
  }
}
