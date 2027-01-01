// Hold to talk. voice.listen(true) while the button is held; onSpell(label) fires when a spell is heard.
// To add a spell, add an entry to SPELLS in spells.js with its sounds (ARPABET), nothing here changes.
export function createVoice({ spells, onSpell, onProgress }) {
  const worker = new Worker(new URL('./voice-worker.js', import.meta.url), { type: 'module' });
  const v = { ready: false, mic: 'off', level: 0, listening: false, error: '', press: 0 };
  const pre = []; let tail = 0, castFor = -1;
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'ready') v.ready = true;
    else if (m.type === 'progress') onProgress?.(m.v);
    else if (m.type === 'error') { v.error = m.message; console.warn('voice:', m.message); }
    else if (m.type === 'heard') { onSpell(m.label, m.press); castFor = m.press; }
  };
  worker.onerror = e => { v.error = e.message || 'voice worker failed'; };
  worker.postMessage({ type: 'init', spells });

  v.startMic = async ctx => {
    if (v.mic === 'on' || v.mic === 'asking') return;
    v.mic = 'asking';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
      const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
      src.connect(node); worker.postMessage({ type: 'rate', rate: ctx.sampleRate });
      node.port.onmessage = ({ data: pcm }) => {
        let s = 0; for (let i = 0; i < pcm.length; i += 4) s += pcm[i] * pcm[i];
        const l = Math.min(1, Math.sqrt(s / (pcm.length / 4)) * 9); v.level += (l - v.level) * (l > v.level ? .7 : .25);
        if (v.listening || tail > 0) { worker.postMessage({ type: 'audio', pcm, press: v.press }, [pcm.buffer]); if (!v.listening && --tail === 0) worker.postMessage({ type: 'stop' }); }
        else { pre.push(pcm); if (pre.length > 7) pre.shift(); }
      };
      v.track = stream.getAudioTracks()[0]; v.onTrack?.(v.track); v.setMuted = m => { v.track.enabled = !m; };
      stream.getAudioTracks()[0].onended = () => { v.mic = 'lost'; };
      v.mic = 'on';
    } catch (e) { v.mic = e.name === 'NotAllowedError' ? 'denied' : 'missing'; v.error = e.message; }
  };
  v.listen = on => {
    if (on === v.listening) return;
    v.listening = on;
    if (on) {
      v.press++; tail = 0; worker.postMessage({ type: 'start' });
      // ~0.3 s from just before the click, so a word started a touch early still counts
      for (const pcm of pre.splice(0)) worker.postMessage({ type: 'audio', pcm, press: v.press }, [pcm.buffer]);
    } else tail = 22;   // keep hearing for ~0.9 s after release: people let go as they finish the word
  };
  v.heardThisPress = () => castFor === v.press;
  return v;
}
