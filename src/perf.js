// Keeps the frame inside the monitor's budget. Reads real GPU time where the browser allows it.
export function createPerf(gl, { choice, mobile }) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), qs = [], p = { quality: mobile ? 1 : 2, scale: mobile ? .8 : 1, gpuMs: 0, refresh: 1 / 60, onChange: null }; let auto = true, cur = null, acc = 0, n = 0, slow = 0, t = 0, lastUp = -99, ups = 0, raf = [];
  const set = (q, s) => { q = Math.max(0, Math.min(3, q)); if (q === p.quality && s === p.scale) return; p.quality = q; p.scale = s; p.onChange?.(q, s); acc = n = 0; raf.length = 0; t = 0; };
  p.choose = c => { auto = c === 'auto'; set(auto ? (mobile ? 1 : 2) : +c, mobile ? .8 : 1); ups = 0; }; if (choice !== 'auto') { auto = false; p.quality = +choice; }
  p.measureRefresh = () => new Promise(done => { const d = []; let l = 0, n = 0; const f = now => { if (l) d.push(now - l); l = now; ++n < 30 ? requestAnimationFrame(f) : (d.sort((a, b) => a - b), p.refresh = Math.max(.002, d[d.length >> 2] / 1000), done()); }; requestAnimationFrame(f); setTimeout(done, 1500); });
  p.begin = () => { if (ext && qs.length < 4) { cur = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, cur); } };
  p.end = () => { if (cur) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(cur); cur = null; } while (qs.length && gl.getQueryParameter(qs[0], gl.QUERY_RESULT_AVAILABLE)) { const q = qs.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; acc += ms; n++; p.gpuMs = p.gpuMs ? p.gpuMs * .95 + ms * .05 : ms; } gl.deleteQuery(q); } };
  p.tick = dt => {
    t += dt; if (dt > .25) return; raf.push(dt); if (t < 1.2 || raf.length < 40) return;
    raf.sort((a, b) => a - b); const med = raf[raf.length >> 1], gpu = n ? acc / n / 1000 : 0; raf.length = 0; acc = n = 0; t = 0; if (med < p.refresh * .9) p.refresh = med; if (!auto) return;
    const B = mobile ? Math.max(p.refresh, 1 / 61) : p.refresh, over = gpu ? gpu > B * .88 && med > B * 1.08 : med > B * 1.15, room = gpu ? gpu < B * .3 : false; slow = over ? slow + 1 : 0;
    if (slow >= 2) { slow = 0; if (p.scale > (mobile ? .62 : .8)) set(p.quality, +(p.scale - .15).toFixed(2)); else if (p.quality > 0) set(p.quality - 1, .85); else if (p.scale > .5) set(0, .5); ups++; }
    else if (room && ups < 2) { if (p.scale < (mobile ? .8 : 1)) set(p.quality, mobile ? .8 : 1); else if (p.quality < 3) { set(p.quality + 1, 1); } }
  };
  return p;
}
