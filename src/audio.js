// All sound. Recorded-style effects from assets/sfx, placed in 3D, delayed by real distance.
const FILES = ['wind', 'listen', 'fire', 'fly', 'bolt1', 'bolt2', 'boom1', 'boom2', 'cast1', 'cast2', 'arc1', 'arc2', 'fizzle', 'page', ...Array.from({ length: 14 }, (_, i) => 'step' + (i + 1))];
export function createAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive', sampleRate: 48000 });
  const master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), air = ctx.createConvolver(), airIn = ctx.createGain();
  comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .22;
  const bed = ctx.createGain(); bed.connect(master); master.connect(comp).connect(ctx.destination); master.gain.value = .9;
  // open-air tail: sparse and dark, so blasts roll off over the hills instead of stopping dead
  const len = ctx.sampleRate * 2.6 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.5 * (1 - t) ** 2 + .03); d[i] = lp * (1 - t) ** 3 * (i < 2600 ? i / 2600 : 1); } }
  air.buffer = ir; airIn.gain.value = .5; airIn.connect(air).connect(bed);
  const voices = ctx.createGain(); const vlim = ctx.createDynamicsCompressor(); vlim.threshold.value = -8; vlim.ratio.value = 14; vlim.attack.value = .004; vlim.release.value = .15; voices.gain.value = 1.25; voices.connect(vlim).connect(ctx.destination);   // boosted voices get loud, not broken
  const buf = {}, a = { ctx, ready: false, volume: .9 };
  a.load = async onP => {
    let n = 0;
    await Promise.all(FILES.map(async f => { const r = await fetch(new URL(`../assets/sfx/${f}.mp3`, import.meta.url)); buf[f] = await ctx.decodeAudioData(await r.arrayBuffer()); onP?.(++n / FILES.length); }));
    for (const [f, x] of [['wind', 2], ['listen', .6], ['fire', .6], ['fly', .5]]) buf[f] = seamless(buf[f], x);
    a.ready = true;
  };
  // trims the silence an mp3 adds, then folds the end into the start
  function seamless(b, fade) {
    const sr = b.sampleRate, cut = .06 * sr | 0, F = fade * sr | 0, n = b.length - cut * 2 - F, o = ctx.createBuffer(b.numberOfChannels, n, sr);
    for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c), d = o.getChannelData(c); for (let i = 0; i < n; i++) { const k = i / F; d[i] = k < 1 ? s[cut + i] * Math.sqrt(k) + s[cut + n + i] * Math.sqrt(1 - k) : s[cut + i]; } }
    return o;
  }
  const pick = n => n + (1 + Math.random() * ({ bolt: 2, boom: 2, cast: 2, arc: 2, step: 14 }[n] || 1) | 0);
  const rnd = (x, v) => x * (1 + (Math.random() * 2 - 1) * v);
  a.play = (name, { gain = 1, rate = 1, vary = .05, pos = null, ref = 6, wet = 0, when = 0, low = 0 } = {}) => {
    const b = buf[name] || buf[pick(name)]; if (!b) return null;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rnd(rate, vary); g.gain.value = rnd(gain, .06);
    let n = s, delay = when;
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
    return { set(v, t = .08) { g.gain.setTargetAtTime(v, ctx.currentTime, t); }, tone(hz, t = .2) { f.frequency.setTargetAtTime(hz, ctx.currentTime, t); }, rate(r, t = .1) { s.playbackRate.setTargetAtTime(r, ctx.currentTime, t); },
      move(q) { p.positionX.value = q.x; p.positionY.value = q.y; p.positionZ.value = q.z; }, stop(t = .1) { g.gain.setTargetAtTime(0, ctx.currentTime, t); s.stop(ctx.currentTime + t * 6); } };
  };
  // Proximity voice: direction from a panner, loudness from distance, silent past 48 m, duller as it gets far.
  a.voice = stream => {
    const el = new Audio(); el.muted = true; el.srcObject = stream; el.play().catch(() => {});   // Chrome only decodes a remote voice that is also attached to an element
    const s = ctx.createMediaStreamSource(stream), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = panner({ x: 0, y: 0, z: 0 }, 1), an = ctx.createAnalyser(), d = new Float32Array(256); p.rolloffFactor = 0; f.type = 'lowpass'; f.frequency.value = 9000; g.gain.value = 0; an.fftSize = 256; s.connect(an); s.connect(f).connect(g).connect(p).connect(voices); const w = ctx.createGain(); w.gain.value = .12; g.connect(w).connect(airIn);
    return { level: 0, update(pos, muted, vol = 1) { const D = Math.hypot(pos.x - a.ear.x, pos.y - a.ear.y, pos.z - a.ear.z), v = muted ? 0 : Math.max(0, 1 - D / 48) ** 1.6 * 1.5 * vol / (1 + Math.max(0, D - 3) * .06); g.gain.setTargetAtTime(v, ctx.currentTime, .06); f.frequency.setTargetAtTime(9000 - Math.min(1, D / 48) * 7200, ctx.currentTime, .1); p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; an.getFloatTimeDomainData(d); let q = 0; for (let i = 0; i < 256; i += 2) q += d[i] * d[i]; const l = Math.min(1, Math.sqrt(q / 128) * 8); this.level += (l - this.level) * (l > this.level ? .5 : .12); }, stop() { try { s.disconnect(); g.disconnect(); p.disconnect(); w.disconnect(); } catch { } el.srcObject = null; } };
  };
  // files are all levelled to the same loudness, so these numbers are the whole mix
  a.MIX = { step: .42, land: .5, page: .34, cast: .62, arc: .6, fizzle: .34, boom: .95, bolt: 1, fly: .62, fire: .6, wind: .36, listen: .3 };
  let duckT = 1; a.duck = on => { const v = on ? .42 : 1; if (v === duckT) return; duckT = v; bed.gain.setTargetAtTime(v, ctx.currentTime, on ? .05 : .25); };   // everything steps back while you speak
  // the wind comes and goes: a slow gust now and then, silence in between
  let nextGust = 4, gusts = 0; a.weather = t => { if (!a.ready || t < nextGust) return 0; const L = 5 + Math.random() * 4; nextGust = t + L + 16 + Math.random() * 22; const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), now = ctx.currentTime, v = a.MIX.wind * (.7 + Math.random() * .3); s.buffer = buf.wind; s.playbackRate.value = .88 + Math.random() * .2; f.type = 'lowpass'; f.frequency.value = 3200; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(v, now + L * .42); g.gain.linearRampToValueAtTime(0, now + L); s.connect(f).connect(g).connect(bed); s.start(now, Math.random() * Math.max(0, buf.wind.duration - L * 1.2), L * 1.2); s.stop(now + L + .1); gusts++; return gusts; };
  a.ear = { x: 0, y: 0, z: 0 };
  a.listener = (p, f) => { a.ear.x = p.x; a.ear.y = p.y; a.ear.z = p.z; const l = ctx.listener; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } };
  a.setVoices = v => voices.gain.setTargetAtTime(v * 1.5, ctx.currentTime, .03);
  a.setVolume = v => { a.volume = v; master.gain.setTargetAtTime(v, ctx.currentTime, .03); };
  return a;
}
