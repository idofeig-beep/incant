// input 0: the cleaned-up microphone (echo and noise removed). input 1: the raw microphone, when the browser can give both.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.N = 1920; this.b = new Float32Array(this.N * 2); this.n = 0; }
  process(inp) {
    const a = inp[0][0], r = inp[1]?.[0] || a; if (!a) return true;
    for (let i = 0; i < a.length; i++) { this.b[this.n] = a[i]; this.b[this.N + this.n] = r[i]; if (++this.n === this.N) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
}
registerProcessor('mic', Mic);
