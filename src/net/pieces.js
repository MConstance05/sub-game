// PeerJS refuses a single message of 16300 bytes or more. The first message to somebody who joins, returns or watches holds the whole match,
// and a full one can be larger than that. So large messages travel in pieces: { t: 'part', id, n, of, len, s }, where `s` is a stretch of the
// message as text, `n` counts from 0 up to `of`, and `len` is how long the whole text is. The channel delivers everything once and in order.
// The other end still checks that, because every snapshot builds on the one before: with one missing, all later ones would be wrong.
export const LIMIT = 15_000; // bytes of a message as it is sent, with everything round the piece. Some room below what is refused
export const MOST = 64; // pieces to a message, near a megabyte. More than any real one needs, so that nobody can fill up the other's memory
const PATIENCE = 10_000; // ms to wait for the next piece
export const BROKEN = Symbol('a message that cannot be put together');
const coder = new TextEncoder(), bytes = (text) => coder.encode(text).length, sizeOf = (m) => bytes(JSON.stringify(m)), whole = (v) => Number.isSafeInteger(v) && v >= 0;

// Gives what to send for each message: itself, or its pieces. One for each connection, since the pieces are numbered. null: too large even for that
export class Cutter {
  constructor() { this.id = 0; }
  cut(m) {
    const text = JSON.stringify(m); if (text.length * 3 <= LIMIT || bytes(text) <= LIMIT) return [m]; // a letter takes three bytes at most
    const id = ++this.id, len = text.length, parts = [];
    for (let at = 0; at < len;) {
      if (parts.length === MOST) return null;
      let n = 12_000, s; do { s = text.slice(at, at + n); n = Math.floor(n * 0.8); } while (sizeOf({ t: 'part', id, n: MOST, of: MOST, len, s }) > LIMIT); // quotes take two bytes inside a piece, some letters up to six
      parts.push(s); at += s.length;
    }
    return parts.map((s, n) => ({ t: 'part', id, n, of: parts.length, len, s }));
  }
}

// Puts pieces back together, also one for each connection. take(m) gives the message once it is whole, undefined until then, and BROKEN once for
// each message that can't be completed any more. It never holds more than one message, and none larger than `most` pieces
export class Joiner {
  constructor(most = MOST) { this.most = most; this.done = 0; this.now = null; }
  take(m, time = performance.now()) {
    if (m?.t !== 'part') return m;
    const { id, n, of, len, s } = m, q = this.now;
    if (!whole(id) || !whole(n) || !whole(of) || !whole(len) || typeof s !== 'string' || n >= of || of > this.most || len > of * LIMIT) return this.give(0);
    if (id <= this.done || (q?.id === id && n < q.parts.length)) return undefined; // had that already
    if (q ? q.id !== id || q.of !== of || q.len !== len || n !== q.parts.length : n) return this.give(id); // one is missing, or they don't belong together
    const at = q ?? (this.now = { id, of, len, parts: [], had: 0 }); at.parts.push(s); at.had += s.length; at.time = time;
    if (at.had > len) return this.give(id);
    if (at.parts.length < of) return undefined;
    this.done = id; this.now = null; if (at.had !== len) return BROKEN;
    try { const all = JSON.parse(at.parts.join('')); return all?.t === 'part' ? BROKEN : all; } catch { return BROKEN; }
  }
  give(id) { this.done = Math.max(this.done, id, this.now?.id ?? 0); this.now = null; return BROKEN; }
  // To be asked now and then: has the rest of a message failed to come?
  late(time = performance.now()) { return !!this.now && time - this.now.time > PATIENCE && this.give(this.now.id) === BROKEN; }
}
