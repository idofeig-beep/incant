// Experience and what it opens. Kept in this browser. Everything you could wear before levels existed stays free.
const ORDER = ['extra.1', 'eyes.5', 'hat.5', 'beard.4', 'pattern.3', 'cloak.3', 'extra.2', 'charm.3', 'hat.6', 'eyes.4', 'book.1', 'beard.5', 'extra.6', 'pattern.2', 'hat.7', 'cloak.4', 'charm.1', 'extra.5', 'beard.6', 'pattern.4', 'hat.8', 'book.2', 'eyes.6', 'charm.4', 'cloak.5', 'extra.4', 'pattern.5', 'charm.2', 'hat.9', 'book.3'];
export const need = l => 90 + 45 * (l - 1);   // points to get from level l to the next
export function createProgress(store) {
  let xp = Math.max(0, +store.get('xp', 0) || 0) | 0; const lock = new Map(ORDER.map((k, i) => [k, 2 + (i >> 1)]));
  const at = x => { let l = 1; while (x >= need(l) && l < 99) { x -= need(l); l++; } return { level: l, into: x, need: need(l) }; };
  const s = { get xp() { return xp; }, get level() { return at(xp).level; }, at, lockOf: (k, i) => lock.get(k + '.' + i) || 0, locked: (k, i) => (lock.get(k + '.' + i) || 0) > s.level,
    opensAt: l => ORDER.filter((_, i) => 2 + (i >> 1) === l).map(k => { const [a, b] = k.split('.'); return [a, +b]; }),
    add(n) { const a = at(xp); xp += Math.max(0, Math.round(n)); store.set('xp', xp); const b = at(xp), opened = []; for (let l = a.level + 1; l <= b.level; l++) opened.push(...s.opensAt(l)); return { from: a, to: b, gained: Math.round(n), opened }; },
    // a look with anything locked swapped for something you have
    allowed: look => { const o = { ...look }; for (const k in o) if (Number.isInteger(o[k]) && s.locked(k, o[k])) o[k] = 0; return o; } };
  return s;
}
