// The microphone. Two ways to cast: 'hold' listens while the button is held, 'open' listens all the time.
// voice.listen(true/false) is the button, or "playing" in open mode. onSpell(label, second) fires when a spell is heard,
// onSaid(m) for everything else that was said, so the practice screen can show it.
export function createVoice({ spells, onSpell, onSaid, onProgress }) {
  let worker = { postMessage() {} };
  const v = { ready: false, mic: 'off', level: 0, listening: false, error: '', press: 0, mode: 'hold', bar: 1, peak: 0 };
  const pre = []; let tail = 0, castFor = -1, rate = 0;
  const hear = ({ data: m }) => {
    if (m.type === 'ready') v.ready = true;
    else if (m.type === 'progress') onProgress?.(m.v);
    else if (m.type === 'error') { v.error = m.message; console.warn('voice:', m.message); }
    else if (m.type === 'heard') { castFor = m.press; onSaid?.(m); onSpell(m.label, m.second); } else if (m.type === 'said') onSaid?.(m);
  };
  // called once the menu is up, so the download never delays it
  v.load = () => { if (v.loading) return; v.loading = true; worker = new Worker(new URL('./voice-worker.js?6b5660ce', import.meta.url), { type: 'module' }); worker.onmessage = hear; worker.onerror = e => { v.error = e.message || 'voice worker failed'; }; worker.postMessage({ type: 'mode', mode: v.mode, bar: v.bar }); worker.postMessage({ type: 'learn', ways: v.ways }); leant = null; worker.postMessage({ type: 'init', spells }); if (rate) worker.postMessage({ type: 'rate', rate }); if (v.listening) worker.postMessage({ type: 'start', press: v.press }); };
  v.said = m => onSaid?.(m); v.ways = []; v.learn = ways => { v.ways = ways; worker.postMessage({ type: 'learn', ways }); };   // the player's own way of saying each spell
  let leant = null; v.lean = label => { if (label !== leant) { leant = label; worker.postMessage({ type: 'lean', label }); } };   // what the player is looking at makes one spell more likely
  v.setMode = (mode, bar) => { v.mode = mode; v.bar = bar; worker.postMessage({ type: 'mode', mode, bar }); };   // bar: how unsure it may be and still cast, 1 is normal

  v.startMic = async ctx => {
    if (v.mic === 'on' || v.mic === 'asking') return;
    v.mic = 'asking';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      // desktop browsers can hand over the untouched microphone as well; iPhones would mute the first one, so they skip this
      let raw = null; if (!/iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))) try { raw = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); } catch { }
      await ctx.audioWorklet.addModule(new URL('./mic-worklet.js?1fe07843', import.meta.url));
      const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'mic', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
      src.connect(node, 0, 0); if (raw) ctx.createMediaStreamSource(raw).connect(node, 0, 1); rate = ctx.sampleRate; worker.postMessage({ type: 'rate', rate });
      node.port.onmessage = ({ data: pcm }) => {
        let s = 0; const n = pcm.length / 2; for (let i = 0; i < n; i += 4) s += pcm[i] * pcm[i];
        const l = Math.min(1, Math.sqrt(s / (n / 4)) * 9); v.level += (l - v.level) * (l > v.level ? .7 : .25);
        if (v.listening || tail > 0) { worker.postMessage({ type: 'audio', pcm, press: v.press }, [pcm.buffer]); if (!v.listening && --tail === 0) worker.postMessage({ type: 'stop' }); }
        else { pre.push(pcm); if (pre.length > 9) pre.shift(); }
      };
      // what other players hear: your voice with the room, keyboard and fan taken out (RNNoise), and nothing at all between sentences (gate)
      v.track = await cleanTrack(ctx, src).catch(e => (console.warn('noise filter', e), stream.getAudioTracks()[0])); v.track.enabled = !v.muted; v.onTrack?.(v.track);
      stream.getAudioTracks()[0].onended = () => { v.mic = 'lost'; };
      v.mic = 'on';
    } catch (e) { v.mic = e.name === 'NotAllowedError' ? 'denied' : 'missing'; v.error = e.message; }
  };
  v.muted = false; v.setMuted = m => { v.muted = m; if (v.track && v.track.enabled === m) v.track.enabled = !m; };   // silences the chat only; spells still hear you
  v.listen = on => {
    if (on === v.listening) return;
    v.listening = on;
    if (on) {
      v.press++; tail = 0; worker.postMessage({ type: 'start', press: v.press });
      // ~0.3 s from just before the click, so a word started a touch early still counts
      for (const pcm of pre.splice(0)) worker.postMessage({ type: 'audio', pcm, press: v.press }, [pcm.buffer]);
    } else if (v.mode === 'open') { tail = 0; worker.postMessage({ type: 'stop' }); } else tail = 22;   // keep hearing for ~0.9 s after release: people let go as they finish the word
  };
  v.heardThisPress = () => castFor === v.press;
  return v;
}

async function cleanTrack(ctx, src) {
  const at = f => new URL('../vendor/noise/' + f, import.meta.url); const [wasmBinary] = await Promise.all([fetch(at('rnnoise.wasm')).then(r => r.arrayBuffer()), ctx.audioWorklet.addModule(at('rnnoise-worklet.js')), ctx.audioWorklet.addModule(at('gate-worklet.js'))]);
  const id = '@sapphi-red/web-noise-suppressor/', rn = new AudioWorkletNode(ctx, id + 'rnnoise', { processorOptions: { maxChannels: 1, wasmBinary } }), gate = new AudioWorkletNode(ctx, id + 'noise-gate', { processorOptions: { openThreshold: -48, closeThreshold: -54, holdMs: 260, maxChannels: 1 } }), low = ctx.createBiquadFilter(), out = ctx.createMediaStreamDestination();
  low.type = 'highpass'; low.frequency.value = 85; out.channelCount = 1; src.connect(low).connect(rn).connect(gate).connect(out); return out.stream.getAudioTracks()[0];
}
