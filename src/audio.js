// All sound. Recorded-style effects from assets/sfx, placed in 3D, delayed by real distance.
// a number after a name is how many takes there are; the first list is needed to play, the rest arrives behind it
const FIRST = { wind: 0, day: 0, listen: 0, fire: 0, fly: 0, bolt: 2, boom: 2, cast: 2, arc: 2, fizzle: 0, page: 0, sgrass: 4 };
const LATER = { night: 0, sstone: 4, swood: 4, water: 0, bird: 3, crow: 2, bee: 0, rustle: 2, owl: 2, frog: 2, sheep: 0, leaves: 0,
  meteor_fall: 0, meteor_hit: 0, shield_up: 0, shield_hit: 0, shield_break: 0, wall_up: 0, blink: 0, flyloop: 0, heal: 0, arise: 0, link: 0, silence: 0, copy: 0, cloak: 0, frost_cast: 0, frost_hit: 0, ice_break: 0,
  crack_stone: 2, fall_stone: 2, crack_wood: 2, fall_wood: 0, tree_fall: 0, glass: 0, splash: 0, bell: 0, creak: 0, imp: 0, brute: 0, husk: 0, wisp: 0, mdie: 0, horn: 0, win: 0, lose: 0, level: 0, flag_hit: 0, soul: 0 };
const TAKES = { ...FIRST, ...LATER }, files = o => Object.entries(o).flatMap(([k, n]) => n ? Array.from({ length: n }, (_, i) => k + (i + 1)) : [k]), LOOPS = { wind: 2, listen: .6, fire: .6, fly: .5, day: 1.5, night: 1.5, water: .8, flyloop: .6, soul: .8 };
export function createAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive', sampleRate: 48000 });
  const master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), air = ctx.createConvolver(), airIn = ctx.createGain();
  comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .22;
  const bed = ctx.createGain(); bed.connect(master); master.connect(comp).connect(ctx.destination); master.gain.value = .9;
  // open-air tail: sparse and dark, so blasts roll off over the hills instead of stopping dead
  const len = ctx.sampleRate * 2.6 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.5 * (1 - t) ** 2 + .03); d[i] = lp * (1 - t) ** 3 * (i < 2600 ? i / 2600 : 1); } }
  air.buffer = ir; airIn.gain.value = .5; airIn.connect(air).connect(bed);
  // rooms: a second, denser tail for halls, towers and houses. hallBed follows where you stand, each voice adds its own share
  const hall = ctx.createConvolver(), hallIn = ctx.createGain(), hallBed = ctx.createGain(), hl = ctx.sampleRate * 1.7 | 0, hr = ctx.createBuffer(2, hl, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = hr.getChannelData(c); let lp = 0; for (let i = 0; i < hl; i++) { const t = i / hl, early = i === 743 || i === 1327 || i === 1931 || i === 2677 || i === 3571 ? 3 : 0; lp += ((Math.random() * 2 - 1) - lp) * (.62 * (1 - t) ** 1.4 + .05); d[i] = (lp + early) * (1 - t) ** 3.4 * (i < 500 ? i / 500 : 1); } }
  hall.buffer = hr; hallIn.gain.value = .85; hallBed.gain.value = 0; hallIn.connect(hall).connect(master); bed.connect(hallBed).connect(hallIn);
  const voices = ctx.createGain(); const vlim = ctx.createDynamicsCompressor(); vlim.threshold.value = -8; vlim.ratio.value = 14; vlim.attack.value = .004; vlim.release.value = .15; voices.gain.value = 1.25; voices.connect(vlim).connect(ctx.destination);   // boosted voices get loud, not broken
  const buf = {}, a = { ctx, ready: false, volume: .9 };
  const fetchAll = (list, onP) => { let n = 0; return Promise.all(list.map(async f => { try { const r = await fetch(new URL(`../assets/sfx/${f}.mp3`, import.meta.url)), b = await ctx.decodeAudioData(await r.arrayBuffer()); buf[f] = LOOPS[f] ? seamless(b, LOOPS[f]) : b; } catch (e) { console.warn('sound', f, e.message); } onP?.(++n / list.length); })); };
  a.load = async onP => { await fetchAll(files(FIRST), onP); a.ready = true; (async () => { const L = files(LATER); for (let i = 0; i < L.length; i += 6) await fetchAll(L.slice(i, i + 6)); a.full = true; })(); };
  // trims the silence an mp3 adds, then folds the end into the start
  function seamless(b, fade) {
    const sr = b.sampleRate, cut = .06 * sr | 0, F = fade * sr | 0, n = b.length - cut * 2 - F, o = ctx.createBuffer(b.numberOfChannels, n, sr);
    for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c), d = o.getChannelData(c); for (let i = 0; i < n; i++) { const k = i / F; d[i] = k < 1 ? s[cut + i] * Math.sqrt(k) + s[cut + n + i] * Math.sqrt(1 - k) : s[cut + i]; } }
    return o;
  }
  const lastTake = {}, pick = n => { const k = TAKES[n] || 1; let t = 1 + Math.random() * k | 0; if (k > 1 && t === lastTake[n]) t = t % k + 1; lastTake[n] = t; return n + t; };   // never the same take twice in a row
  const rnd = (x, v) => x * (1 + (Math.random() * 2 - 1) * v);
  a.play = (name, { gain = 1, rate = 1, vary = .05, pos = null, ref = 6, wet = 0, when = 0, low = 0 } = {}) => {
    const b = buf[name] || buf[pick(name)]; if (!b) return null;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rnd(rate, vary); g.gain.value = rnd(gain, .06);
    let n = s, delay = when; if (pos && a.block) { const k = a.block(pos); if (k > .05) { low = Math.min(low || 20000, 9000 * (1 - k) ** 1.6 + 420); g.gain.value *= 1 - .45 * k; } }
    if (low) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; n.connect(f); n = f; }
    n.connect(g); let out = g;
    if (pos) { const p = panner(pos, ref); g.connect(p); out = p; const L = a.ear; delay += Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z) / 343; }
    out.connect(bed); if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(airIn); }
    s.start(ctx.currentTime + delay); return s;
  };
  function panner(pos, ref) { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = .9; p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; return p; }
  a.loop = (name, { pos = null, ref = 4, gain = 0, rate = 1, low = 0 } = {}) => {
    const b = buf[name]; if (!b) return { set() {}, move() {}, stop() {} };
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; g.gain.value = gain; f.type = 'lowpass'; f.frequency.value = low || 20000;
    s.connect(f).connect(g); const p = pos && panner(pos, ref); if (p) g.connect(p).connect(bed); else g.connect(bed);
    s.start(0, Math.random() * b.duration);
    let was = gain, wasR = rate; return { set(v, t = .08) { if (Math.abs(v - was) < .002 && (v !== 0 || was === 0)) return; was = v; g.gain.setTargetAtTime(v, ctx.currentTime, t); }, tone(hz, t = .2) { f.frequency.setTargetAtTime(hz, ctx.currentTime, t); }, rate(r, t = .1) { if (Math.abs(r - wasR) < .004) return; wasR = r; s.playbackRate.setTargetAtTime(r, ctx.currentTime, t); },
      move(q) { p.positionX.value = q.x; p.positionY.value = q.y; p.positionZ.value = q.z; }, stop(t = .1) { g.gain.setTargetAtTime(0, ctx.currentTime, t); s.stop(ctx.currentTime + t * 6); } };
  };
  // Proximity voice: direction from a panner, loudness from distance, silent past 110 m, about the width of the field, duller as it gets far.
  a.voice = stream => {
    const el = new Audio(); el.muted = true; el.srcObject = stream; el.play().catch(() => {});   // Chrome only decodes a remote voice that is also attached to an element
    const s = ctx.createMediaStreamSource(stream), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = panner({ x: 0, y: 0, z: 0 }, 1), an = ctx.createAnalyser(), d = new Float32Array(256); p.rolloffFactor = 0; f.type = 'lowpass'; f.frequency.value = 9000; g.gain.value = 0; an.fftSize = 256; s.connect(an); s.connect(f).connect(g).connect(p).connect(voices); const w = ctx.createGain(); w.gain.value = .12; g.connect(w).connect(airIn); const hs = ctx.createGain(); hs.gain.value = 0; g.connect(hs).connect(hallIn);
    let nextV = 0, nextL = 0; return { level: 0, update(pos, muted, vol = 1, b = null) { const now = performance.now(); if (now >= nextL) { nextL = now + 14; this.hear(); } if (now < nextV) return; nextV = now + 45 + Math.random() * 10; const block = b?.muffle || 0, echo = b?.echo || 0; hs.gain.setTargetAtTime(echo * .55, ctx.currentTime, .15); const D = Math.hypot(pos.x - a.ear.x, pos.y - a.ear.y, pos.z - a.ear.z), v = (muted ? 0 : Math.max(0, 1 - D / 110) ** 1.3 * 1.5 * vol / (1 + Math.max(0, D - 5) * .022)) * (1 - .62 * block); g.gain.setTargetAtTime(v, ctx.currentTime, .06); f.frequency.setTargetAtTime((9000 - Math.min(1, D / 110) * 6600) * (1 - .88 * block) + 120, ctx.currentTime, .1); p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }, hear() { an.getFloatTimeDomainData(d); let q = 0; for (let i = 0; i < 256; i += 2) q += d[i] * d[i]; const l = Math.min(1, Math.sqrt(q / 128) * 8); this.level += (l - this.level) * (l > this.level ? .5 : .12); }, stop() { try { s.disconnect(); g.disconnect(); p.disconnect(); w.disconnect(); hs.disconnect(); } catch { } el.srcObject = null; } };
  };
  // files are all levelled to the same loudness, so these numbers are the whole mix
  a.MIX = { step: .3, land: .42, page: .34, cast: .62, arc: .6, fizzle: .34, boom: .95, bolt: 1, fly: .62, fire: .6, wind: .3, listen: .3, day: .2, night: .22, water: .5, amb: .34,
    meteor_fall: .8, meteor_hit: 1.1, shield_up: .6, shield_hit: .7, shield_break: .75, wall_up: .85, blink: .55, flyloop: .4, heal: .55, arise: .75, link: .6, silence: .7, copy: .6, cloak: .55, frost_cast: .6, frost_hit: .8, ice_break: .7, crack_stone: .7, fall_stone: .95, crack_wood: .7, fall_wood: .85, tree_fall: .9, glass: .6, splash: .5, bell: .7, creak: .35, imp: .45, brute: .7, husk: .5, wisp: .5, mdie: .5, horn: .7, win: .8, lose: .7, level: .6, flag_hit: .7, soul: .4 };
  let duckT = 1; a.duck = on => { const v = on ? .42 : 1; if (v === duckT) return; duckT = v; bed.gain.setTargetAtTime(v, ctx.currentTime, on ? .05 : .25); };   // everything steps back while you speak
  // ---- footsteps: one per step, left and right, soft; the ground decides which recording
  let foot = 1; a.step = (ground = 'grass', force = 1, landing = false) => { const b = buf[pick('s' + ground)] || buf[pick('sgrass')]; if (!b) return; foot = -foot; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), now = ctx.currentTime; s.buffer = b; s.playbackRate.value = (landing ? .84 : 1) * rnd(1, .07); f.type = 'lowpass'; f.frequency.value = 2200 + 1500 * Math.min(1.4, force); g.gain.value = (landing ? a.MIX.land : a.MIX.step) * (.62 + .38 * Math.min(1.5, force)) * rnd(1, .12); p.pan.value = foot * .13; s.connect(f).connect(g).connect(p).connect(bed); s.start(now); };
  // ---- the living field. A very quiet bed is always there; on top of it small things happen around you, sometimes two at once:
  // birds, a bee, something in the grass, leaves, a far flock, a breeze. place = { night 0..1, wood, water, ruin 0..1, indoor 0..1 }
  const HERE = { night: 0, wood: 0, water: 0, ruin: 0, indoor: 0 }; let beds = null, nextGust = 7, lanes = [3, 6.5], lastKind = '';
  const LIFE = [   // name, how often, when it may happen, distance, height, loudness
    ['bird', p => (1 - p.night) * (1 + p.wood * 1.6), 14, 38, 7, .8], ['crow', p => (1 - p.night) * (.1 + p.ruin * 1.1), 26, 60, 14, .7], ['bee', p => (1 - p.night) * .3, 2, 5, 1.1, .5], ['rustle', p => .5 + p.night * .4, 5, 13, .2, .6],
    ['leaves', p => .28 + p.wood * 1.5, 8, 20, 6, .6], ['sheep', p => (1 - p.night) * .22, 70, 120, 2, 1.5], ['owl', p => p.night * (.6 + p.wood), 22, 55, 8, .8], ['frog', p => p.water * (.5 + p.night), 6, 20, .1, .7], ['creak', p => p.ruin * .5, 7, 20, 3, .6]];
  let skyT = -1; a.weather = (t, place = HERE) => {
    if (!a.ready || (t - skyT < .15 && t >= skyT)) return; skyT = t; const now = ctx.currentTime, air = 1 - place.indoor * .8;
    beds ||= { day: a.loop('day', { gain: 0 }), night: null, water: null }; if (a.full) { beds.night ||= a.loop('night', { gain: 0 }); beds.water ||= a.loop('water', { gain: 0 }); }
    beds.day.set(a.MIX.day * (1 - place.night) * air, 1.2); beds.night?.set(a.MIX.night * place.night * air, 1.2); beds.water?.set(a.MIX.water * place.water * place.water * air, .6);
    if (t > nextGust) { const L = 5 + Math.random() * 4; nextGust = t + L + 9 + Math.random() * 14; const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), v = a.MIX.wind * (.55 + Math.random() * .45) * air; s.buffer = buf.wind; s.playbackRate.value = .88 + Math.random() * .2; f.type = 'lowpass'; f.frequency.value = 2600; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(v, now + L * .42); g.gain.linearRampToValueAtTime(0, now + L); s.connect(f).connect(g).connect(bed); s.start(now, Math.random() * Math.max(0, buf.wind.duration - L * 1.2), L * 1.2); s.stop(now + L + .1); }
    if (a.full) for (let i = 0; i < lanes.length; i++) if (t > lanes[i]) {
      let sum = 0; for (const e of LIFE) sum += e[0] === lastKind && e[0] !== 'bird' ? 0 : Math.max(0, e[1](place)); let k = Math.random() * sum, e = LIFE[0]; for (const q of LIFE) { if (q[0] === lastKind && q[0] !== 'bird') continue; k -= Math.max(0, q[1](place)); if (k <= 0) { e = q; break; } } lastKind = e[0];
      const an = Math.random() * 6.283, d = e[2] + Math.random() * (e[3] - e[2]); a.play(e[0], { gain: a.MIX.amb * e[5] * (.7 + Math.random() * .5) * air * 2.2, vary: .06, ref: e[2] * .9, wet: .25, low: 6500, pos: { x: a.ear.x + Math.cos(an) * d, y: a.ear.y - 1.6 + e[4] * (.6 + Math.random() * .7), z: a.ear.z + Math.sin(an) * d } });
      lanes[i] = t + 2.6 + Math.random() * 6.5; if (e[0] === 'bird' && Math.random() < .45) lanes[i] = t + 1.2 + Math.random() * 1.5; }   // birds like to answer
  };
  a.ear = { x: 0, y: 0, z: 0 }; a.room = r => hallBed.gain.setTargetAtTime(r.wet * .6, ctx.currentTime, .2); a.block = null;
  let earT = 0; a.listener = (p, f) => { a.ear.x = p.x; a.ear.y = p.y; a.ear.z = p.z; const n = performance.now(); if (n - earT < 24) return; earT = n; const l = ctx.listener; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } };
  a.setVoices = v => voices.gain.setTargetAtTime(v * 1.5, ctx.currentTime, .03);
  a.setVolume = v => { a.volume = v; master.gain.setTargetAtTime(v, ctx.currentTime, .03); };
  return a;
}
