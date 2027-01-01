// Phones and tablets: left thumb walks, right thumb looks, one big button to speak. You can keep turning while you hold it.
export const isTouch = () => matchMedia('(hover: none) and (pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
export function createTouch({ player, hold, jump, tab, pause }) {
  const $ = id => document.getElementById(id), pad = $('touch'), nub = $('nub'), ring = $('ring'), t = { on: false, x: 0, y: 0 }; let walk = null, look = null, ox = 0, oy = 0, lx = 0, ly = 0, speak = null;
  const R = 56, move = (x, y) => { let dx = (x - ox) / R, dy = (y - oy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } t.x = Math.abs(dx) < .12 ? 0 : dx; t.y = Math.abs(dy) < .12 ? 0 : -dy; nub.style.transform = `translate(${dx * R}px,${dy * R}px)`; };
  const turn = (e, s = 2.1) => { player.look((e.clientX - lx) * s, (e.clientY - ly) * s); lx = e.clientX; ly = e.clientY; };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('[data-b]')?.dataset.b; pad.setPointerCapture(e.pointerId);
    if (b === 'speak') { speak = e.pointerId; lx = e.clientX; ly = e.clientY; hold(true); $('bSpeak').classList.add('on'); navigator.vibrate?.(8); } else if (b === 'jump') jump(true); else if (b === 'tab') tab(); else if (b === 'pause') pause();
    else if (e.clientX < innerWidth * .45 && walk === null) { walk = e.pointerId; ox = e.clientX; oy = e.clientY; ring.style.left = ox + 'px'; ring.style.top = oy + 'px'; ring.classList.add('on'); move(ox, oy); } else if (look === null) { look = e.pointerId; lx = e.clientX; ly = e.clientY; } });
  pad.addEventListener('pointermove', e => { if (e.pointerId === walk) move(e.clientX, e.clientY); else if (e.pointerId === look && speak === null) turn(e); else if (e.pointerId === speak && look === null) turn(e, 1.7); else if (e.pointerId === look) turn(e); });
  const up = e => { if (e.pointerId === walk) { walk = null; t.x = t.y = 0; ring.classList.remove('on'); } if (e.pointerId === look) look = null; if (e.pointerId === speak) { speak = null; hold(false); $('bSpeak').classList.remove('on'); } jump(false); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  t.show = on => { t.on = on; pad.classList.toggle('on', on); if (!on) { walk = look = null; if (speak !== null) { speak = null; hold(false); } t.x = t.y = 0; } };
  t.fullscreen = async () => { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { } };
  return t;
}
