// Turns what was heard (a stream of speech sounds) into a spell, by how close it is to each name.
// Sounds are compared by how they are made: "P" is nearly "B", "IY" is nearly "IH", but "S" is far from "O".
const V = {   // vowels: height, backness, roundness, glide height, glide backness
  AA: [0, .7, .2], AE: [.15, .15, 0], AH: [.4, .55, .1], AO: [.25, .95, .8], EH: [.45, .15, 0], ER: [.45, .55, .5], IH: [.85, .15, 0], IY: [1, 0, 0], UH: [.85, .9, .8], UW: [1, 1, 1],
  AW: [.05, .5, .2, .9, 1], AY: [.05, .5, 0, .95, .05], EY: [.55, .1, 0, .95, 0], OW: [.5, .95, .9, .95, 1], OY: [.35, .95, .8, .95, .05] };
const C = {   // consonants: place, manner, voice
  P: [0, 0, 0], B: [0, 0, 1], M: [0, 1, 1], W: [.05, 4, 1], F: [.1, 2, 0], V: [.1, 2, 1], TH: [.25, 2, 0], DH: [.25, 2, 1], T: [.35, 0, 0], D: [.35, 0, 1], N: [.35, 1, 1], L: [.35, 3, 1], S: [.4, 2, 0], Z: [.4, 2, 1], R: [.5, 3.5, 1], SH: [.55, 2, 0], ZH: [.55, 2, 1], CH: [.5, 1.9, 0], JH: [.5, 1.9, 1], Y: [.65, 4, 1], K: [.85, 0, 0], G: [.85, 0, 1], NG: [.85, 1, 1], HH: [1, 2.4, 0] };
const MAN = [[0, .7, .5, .75, .85], [.7, 0, .8, .55, .75], [.5, .8, 0, .7, .75], [.75, .55, .7, 0, .35], [.85, .75, .75, .35, 0]];
const man = (a, b) => { const q = x => { const i = Math.min(3, x | 0); return [i, x - i]; }, [i, f] = q(a), [j, g] = q(b), at = (i, j) => MAN[i][j]; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
function pair(a, b) {
  if (a === b) return 0; const x = V[a], y = V[b];
  if (x && y) { const g = Math.hypot((x[0] - y[0]) * .8, (x[1] - y[1]) * .6, (x[2] - y[2]) * .3), xe = x[3] ?? x[0], ye = y[3] ?? y[0], xb = x[4] ?? x[1], yb = y[4] ?? y[1]; return Math.min(1, .12 + .62 * g + .38 * Math.hypot((xe - ye) * .8, (xb - yb) * .6)); }
  const p = C[a], q = C[b]; if (p && q) return Math.min(1, .1 + .55 * Math.min(1, Math.abs(p[0] - q[0]) * 1.5) + .7 * man(p[1], q[1]) * (Math.abs(p[1] - q[1]) < .01 ? 0 : 1) + (p[2] !== q[2] ? .16 : 0));
  const v = x ? a : b, c = x ? b : a; if (c === 'Y' && (v === 'IY' || v === 'IH')) return .25; if (c === 'W' && (v === 'UW' || v === 'UH' || v === 'OW')) return .25; if (c === 'R' && v === 'ER') return .2; if (c === 'L' && (v === 'OW' || v === 'AO' || v === 'UH' || v === 'UW')) return .5; if (c === 'HH') return .8; return 1;
}
const NAMES = [...Object.keys(V), ...Object.keys(C)], ID = new Map(NAMES.map((n, i) => [n, i])), N = NAMES.length, COST = new Float32Array(N * N);
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) COST[i * N + j] = pair(NAMES[i], NAMES[j]);
const SKIP = new Float32Array(N).map((_, i) => ({ HH: .3, AH: .35, IH: .5, Y: .4, W: .5, R: .55, ER: .5, T: .6, D: .55, N: .6, NG: .6, L: .6 })[NAMES[i]] ?? .8);
// The model also knows Mandarin; when it drifts into it, spell those sounds the English way.
const INI = { b: 'B', p: 'P', m: 'M', f: 'F', d: 'D', t: 'T', n: 'N', l: 'L', g: 'G', k: 'K', h: 'HH', j: 'JH', q: 'CH', x: 'SH', zh: 'JH', ch: 'CH', sh: 'SH', r: 'R', z: 'Z', c: 'T S', s: 'S', y: 'Y', w: 'W' };
const FIN = { a: 'AA', o: 'AO', e: 'AH', i: 'IY', u: 'UW', v: 'UW', ai: 'AY', ei: 'EY', ui: 'W EY', ao: 'AW', ou: 'OW', iu: 'Y OW', ie: 'IY EH', ue: 'W EH', er: 'ER', an: 'AA N', en: 'AH N', in: 'IY N', un: 'UH N', ang: 'AA NG', eng: 'AH NG', ing: 'IY NG', ong: 'UH NG', ia: 'Y AA', ian: 'IY EH N', iang: 'Y AA NG', iao: 'Y AW', iong: 'Y UH NG', ua: 'W AA', uo: 'W AO', uai: 'W AY', uan: 'W AA N', uang: 'W AA NG', uen: 'W AH N', ve: 'W EH', van: 'W EH N', n: 'N', ng: 'NG', m: 'M' };
const plain = t => t.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').replace(/\u00fc|u\u0308/g, 'v').normalize('NFC');
const memo = new Map();
export function sounds(tok) { let r = memo.get(tok); if (r) return r; const e = tok.replace(/[012]$/, ''); if (ID.has(e)) r = [ID.get(e)]; else { const p = plain(tok), x = INI[p] || FIN[p] || ''; r = x ? x.split(' ').map(s => ID.get(s)) : []; } memo.set(tok, r); return r; }
// spell: [label, threshold, ...ways to say it]
export function createMatcher(table) {
  const P = []; for (const [label, max, ...ways] of table) for (const w of ways) { const [s, extra = 0] = w.split('|'); P.push({ label, max, extra: +extra, t: s.trim().split(/ +/).map(x => ID.get(x)) }); }
  const base = P.length, learn = ways => { P.length = base; for (const [label, w] of ways) { const row = table.find(t => t[0] === label), t = String(w).trim().split(/ +/).map(x => ID.get(x)); if (row && t.length > 1 && t.length < 24 && !t.includes(undefined)) P.push({ label, max: row[1], extra: 0, t }); } };   // how this player says it
  let prev = new Float32Array(64), cur = new Float32Array(64);
  // distance of the whole phrase `h` to way `t`, per sound
  function dist(h, a, b, t) {
    const n = t.length; prev[0] = 0; for (let j = 1; j <= n; j++) prev[j] = prev[j - 1] + SKIP[t[j - 1]] * 1.15;
    for (let i = a; i < b; i++) { const q = h[i]; cur[0] = prev[0] + SKIP[q]; for (let j = 1; j <= n; j++) { const c = COST[q * N + t[j - 1]] * 1.35; cur[j] = Math.min(prev[j - 1] + c, prev[j] + SKIP[q], cur[j - 1] + SKIP[t[j - 1]] * 1.15); } const x = prev; prev = cur; cur = x; }
    return prev[n] / (n + .9);
  }
  // best spell for h[a..b); second = the nearest different spell, so close calls can be judged
  const lean = { label: null, by: .15 };   // the spell that fits what the player is looking at is believed sooner
  return { learn, lean, spell: h => h.map(i => NAMES[i]).join(' '), labels: table.map(t => t[0]), best(h, a = 0, b = h.length, out = {}) { let d = 9, d2 = 9, l = null, l2 = null, mx = 0; for (const p of P) { const x = dist(h, a, b, p.t) + p.extra - (p.label === lean.label ? lean.by : 0); if (x < d) { if (p.label !== l) { d2 = d; l2 = l; } d = x; l = p.label; mx = p.max; } else if (x < d2 && p.label !== l) { d2 = x; l2 = p.label; } } out.label = l; out.d = d; out.max = mx; out.second = l2; out.d2 = d2; out.sure = Math.max(0, Math.min(1, 1 - d / .8)); return out; } };
}
