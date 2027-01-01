// Keeps the frame inside the monitor's budget. Reads real GPU time where the browser allows it.
export function createPerf(gl, { choice, mobile }) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), qs = [], p = { quality: mobile ? 1 : 2, scale: mobile ? .8 : 1, gpuMs: 0, refresh: 1 / 60, onChange: null, card: '', soft: false };
  // how strong is the graphics card? A slow one starts low, so its first seconds are smooth too
  try { const i = gl.getExtension('WEBGL_debug_renderer_info'); p.card = String(gl.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { }
  p.soft = /basic render|swiftshader|llvmpipe|softpipe|software/i.test(p.card); const slowCard = !p.soft && /intel|uhd|radeon\(tm\) (r\d |vega |\d+m )?graphics|vega \d/i.test(p.card) && !/arc/i.test(p.card), q0 = p.soft ? 0 : mobile || slowCard ? 1 : 2, s0 = p.soft ? .5 : mobile ? .8 : slowCard ? .85 : 1, low = p.soft ? .35 : .5;
  p.quality = q0; p.scale = s0; let auto = true, cur = null, acc = 0, n = 0, slow = 0, t = 0, lastUp = -99, ups = 0, raf = [];
  const set = (q, s) => { q = Math.max(0, Math.min(3, q)); if (q === p.quality && s === p.scale) return; p.quality = q; p.scale = s; p.onChange?.(q, s); acc = n = 0; raf.length = 0; t = 0; };
  p.choose = c => { auto = c === 'auto'; set(auto ? q0 : +c, auto ? s0 : mobile ? .8 : 1); ups = 0; }; if (choice !== 'auto') { auto = false; p.quality = +choice; p.scale = mobile ? .8 : 1; }
  p.measureRefresh = () => new Promise(done => { const d = []; let l = 0, n = 0; const f = now => { if (l) d.push(now - l); l = now; ++n < 30 ? requestAnimationFrame(f) : (d.sort((a, b) => a - b), p.refresh = Math.max(.002, d[d.length >> 2] / 1000), done()); }; requestAnimationFrame(f); setTimeout(done, 1500); });
  p.begin = () => { if (ext && qs.length < 4) { cur = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, cur); } };
  p.end = () => { if (cur) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(cur); cur = null; } while (qs.length && gl.getQueryParameter(qs[0], gl.QUERY_RESULT_AVAILABLE)) { const q = qs.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; acc += ms; n++; p.gpuMs = p.gpuMs ? p.gpuMs * .95 + ms * .05 : ms; } gl.deleteQuery(q); } };
  p.tick = dt => {
    if (dt > .9 || document.hidden) return; t += dt; raf.push(dt); if (t < 1.2 || raf.length < 4) return;   // a covered window gets one frame a second: that is not the card's fault
    raf.sort((a, b) => a - b); const med = raf[raf.length >> 1], gpu = n ? acc / n / 1000 : 0; raf.length = 0; acc = n = 0; t = 0; if (med < p.refresh * .9) p.refresh = med; if (!auto) return;
    const B = mobile ? Math.max(p.refresh, 1 / 61) : p.refresh, over = gpu ? gpu > B * .88 && med > B * 1.08 : med > B * 1.15, room = gpu ? gpu < B * .3 : false; slow = over ? slow + 1 : 0;
    if (med > B * 2.2 && med > .024) { slow = 0; ups = 9; if (p.quality > 0) set(med > .05 ? 0 : p.quality - 1, med > .05 ? .6 : .8); else if (p.scale > low) set(0, Math.max(low, +(p.scale * .75).toFixed(2))); return; }   // far too slow: big steps at once
    if (slow >= 2) { slow = 0; if (p.scale > (mobile ? .62 : .8)) set(p.quality, +(p.scale - .15).toFixed(2)); else if (p.quality > 0) set(p.quality - 1, .85); else if (p.scale > low) set(0, low); ups++; }
    else if (room && ups < 2 && p.calm !== false && p.scale < (mobile ? .8 : 1)) set(p.quality, mobile ? .8 : 1);   // sharper again, but never in a fight: changing the level costs a moment
  };
  return p;
}
