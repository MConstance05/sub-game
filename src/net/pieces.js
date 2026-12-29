// PeerJS refuses a single message of 16300 bytes or more, and a player whose message was refused counts as gone. The first message to somebody
// who joins, returns or watches holds the whole match, and a full one can be larger than that. So large messages travel in pieces. The channel
// delivers everything in order, so the other end only has to put them back together.
export const LIMIT = 15_000; // bytes, with some room below what is refused
const MOST = 64; // pieces to a message: more than any real one needs, so that nobody can fill up the other's memory
const coder = new TextEncoder(), bytes = (text) => coder.encode(text).length, sizeOf = (m) => bytes(JSON.stringify(m));

// What to send for the message m: itself, or its pieces
export function cut(m) {
  const text = JSON.stringify(m); if (text.length * 3 <= LIMIT || bytes(text) <= LIMIT) return [m];
  const parts = [];
  for (let at = 0; at < text.length;) { let n = 12_000, part; do { part = text.slice(at, at + n); n = Math.floor(n * 0.8); } while (sizeOf({ t: 'part', n: 999, of: 999, s: part }) > LIMIT); parts.push(part); at += part.length; } // quotes take two bytes inside a piece, some letters up to three
  return parts.map((s, n) => ({ t: 'part', n, of: parts.length, s }));
}

// Puts pieces back together. take(m) gives the message once it is whole, and nothing until then
export class Joiner {
  take(m) {
    if (m?.t !== 'part') return m;
    if (m.n === 0) this.parts = [];
    if (!this.parts || m.n !== this.parts.length || !(m.of <= MOST) || typeof m.s !== 'string') { this.parts = null; return undefined; }
    this.parts.push(m.s); if (this.parts.length < m.of) return undefined;
    const text = this.parts.join(''); this.parts = null;
    try { return JSON.parse(text); } catch { return undefined; }
  }
}
