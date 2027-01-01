class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1920); this.n = 0; }
  process(inp) {
    const c = inp[0][0]; if (!c) return true;
    for (let i = 0; i < c.length; i++) { this.b[this.n++] = c[i]; if (this.n === this.b.length) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
}
registerProcessor('mic', Mic);
