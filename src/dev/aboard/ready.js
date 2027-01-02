// Rooms that are seen from the sea are made ready as those inside are: one step in each picture, never a whole room at once. The card took 29 to 36 ms for one that came in one go (timed 2027-01-02)
//   made: name -> { room, handed, fresh, panels }; load(id) fetches one. Returns the names of those that can be drawn now; their reflections follow, one side in each picture
export function makeReady(made, ids, load, renderer) {
  const out = new Set(); let one = false;
  for (const id of ids) {
    const o = made.get(id); if (!o) { load(id); continue; } o.age = Infinity;
    if (o.fresh && !o.handed) { if (!one) { one = true; o.handed = o.room.hand(renderer, [o.panels?.texture]); } if (!o.handed) continue; }
    out.add(id); if (!one && (o.fresh || o.room.stale)) { one = true; if (o.room.mirror(renderer, true)) o.fresh = false; }
  }
  return out;
}
