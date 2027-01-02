// The listener itself: sound in, spell out. Runs inside voice-worker.js (and in the tests).
// The speech model writes down the sounds it hears; spell-match.js decides which spell name they are closest to.
import { createMatcher, sounds } from './spell-match.js?79fd8c93';
const level = (p, pk, mx, dec) => { let m = 0; for (let i = 0; i < p.length; i++) { const x = p[i]; if (x !== x) p[i] = 0; else if (x > m) m = x; else if (-x > m) m = -x; } pk = Math.max(m, pk * dec, .003); const g = Math.min(mx, .5 / pk); for (let i = 0; i < p.length; i++) { const v = p[i] * g; p[i] = v > 1 ? 1 : v < -1 ? -1 : v; } return [pk, m]; };   // quiet talkers up, shouting down
let G0 = [40, .985], G1 = [12, .985]; export const tune = (a, b) => { G0 = a; G1 = b; };   // how far quiet talkers are raised, and how fast that lets go
export function createEar({ recognizer, spells, rate = 48000, emit }) {
  const M = createMatcher(spells), lanes = [0, 1].map(() => ({ st: recognizer.createStream(), pk: .02, n: 0, h: [], calm: 0, out: {} })), e = { rate, live: false, mode: 'hold', bar: 1, feed, start, stop, reset, warm, learn: M.learn, lean: l => { M.lean.label = l; } }; let own = 0, floor = .0006, press = 0, quiet = 0, spoke = 0, before = 1, lead = 1, said = false; const A = {}, B = {};
  function reset() { for (const l of lanes) { recognizer.reset(l.st); l.h.length = l.n = 0; l.calm = 0; } quiet = spoke = own = 0; said = false; }
  function warm() { const z = new Float32Array(4800); for (let i = 0; i < 6; i++) for (const l of lanes) { l.st.acceptWaveform(48000, z); while (recognizer.isReady(l.st)) recognizer.decode(l.st); } reset(); }
  function start(p) { press = p; reset(); lead = before = 1; e.live = true; }
  function stop() { if (e.live && e.mode === 'hold') judge(true); e.live = false; }
  // the best reading of what was said so far: the whole phrase, or its last words when it was a longer sentence
  function read(l, o) { const h = l.h; M.best(h, 0, h.length, o); o.len = h.length; if (h.length > 7) for (let k = 3; k <= 10 && k < h.length; k++) { M.best(h, h.length - k, h.length, l.out); const q = l.out.d + .07; if (q < o.d && l.out.label) { o.d2 = Math.max(l.out.d2 + .07, o.label === l.out.label ? 0 : o.d); o.second = l.out.second; o.d = q; o.label = l.out.label; o.max = l.out.max; o.tail = true; } } return o; }
  function best() { A.tail = B.tail = false; const a = read(lanes[0], A), b = read(lanes[1], B); return b.len && (!a.len || b.d < a.d) ? b : a; }
  function judge(force) {
    if (!lanes[0].h.length && !lanes[1].h.length) { if (spoke > .12 && force && !said) emit({ type: 'said', label: null, sure: 0, ok: false, press }); return false; }
    const r = best(); let max = r.max * e.bar * .95; if (e.mode === 'open') max *= .88; let ok = !!r.label && (r.d < max || (force && e.mode !== 'open' && r.len > 2 && r.len < 10 && !r.tail && r.d < .43 && r.d2 - r.d > .14)) && !(r.d2 - r.d < .035 && r.d > .16);
    if (e.mode === 'open' && (r.tail || spoke > 1.7 || lead < .18)) ok = false;   // when the mic is always open, a spell has to stand on its own
    if (own < (e.mode === 'open' ? .1 : .045)) ok = false;   // the speakers, somebody else or a bump on the desk: not you. Easy to pass while the button is held, because then you mean it
    const close = r.d2 - r.d < .12 ? r.second : null; emit({ type: ok ? 'heard' : 'said', label: r.label, second: close, sure: 1 - Math.min(1, r.d / .8), d: r.d, gap: r.d2 - r.d, ok, press, ways: lanes.map(l => M.spell(l.h)) }); said = true; return ok;
  }
  // a = cleaned microphone, b = untouched microphone, both `rate` samples a second
  function feed(a, b) {
    if (!e.live) return; const dt = a.length / e.rate; let lv;
    // is it really you? The cleaned microphone has the speakers and the room taken out, so your voice must be there too, well above its own silence
    let sa = 0, sb = 0; for (let i = 0; i < a.length; i += 2) { sa += a[i] * a[i]; sb += b[i] * b[i]; } sa = Math.sqrt(sa * 2 / a.length) || 0; sb = Math.sqrt(sb * 2 / b.length) || 0; floor += (Math.min(sa, .02) - floor) * (sa < floor ? .3 : .004); if (e.mode === 'open' ? sa > Math.max(.0012, Math.min(floor, .003) * 2) && sa > sb * .1 : sa > .0006 && sa > sb * .03) own += dt;
    [lanes[0].pk] = level(a, lanes[0].pk, G0[0], G0[1]); [lanes[1].pk, lv] = level(b, lanes[1].pk, G1[0], G1[1]); const loud = lv > lanes[1].pk * .25 && lv > .006;
    if (loud) { if (!spoke) lead = before; spoke += dt; quiet = 0; } else { quiet += dt; before = spoke ? 0 : Math.min(2, before + dt); }
    for (let i = 0; i < 2; i++) { const l = lanes[i]; l.calm += dt; l.st.acceptWaveform(e.rate, i ? b : a); let moved = false; while (recognizer.isReady(l.st)) { recognizer.decode(l.st); moved = true; } if (!moved) continue; const t = recognizer.getResult(l.st).tokens || []; if (t.length !== l.n) { for (let k = l.n; k < t.length; k++) for (const s of sounds(t[k])) l.h.push(s); l.n = t.length; l.calm = 0; } }
    const any = lanes[0].h.length || lanes[1].h.length, calm = Math.min(lanes[0].h.length ? lanes[0].calm : 9, lanes[1].h.length ? lanes[1].calm : 9);
    if (e.mode === 'hold') {
      if (any && calm > .15) { const r = best(); if (r.d < .1 && r.d2 - r.d > .1 && r.len > 2 && !r.tail) { judge(); reset(); before = 0; return; } }   // unmistakable: cast at once
      // a short gap may just be the breath between "fire" and "ball": commit if it already is a spell, otherwise wait a little longer before giving up on it
      if (any && quiet > .2 && calm > .2) { const r = best(); if (quiet > .6 || (r.d < r.max * e.bar && !(r.d2 - r.d < .02 && r.d > .22))) { judge(); reset(); before = .2; } }
    } else if (any && quiet > .3 && calm > .22) { judge(); reset(); before = .3; }
    if (!any && quiet > 2.5 && spoke) { reset(); before = 1; }
  }
  return e;
}
