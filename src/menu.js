// Menus and the Tab spellbook. Text from other players only ever goes in as text, never as HTML.
import { SPELL_INFO } from './spell-list.js';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export function createMenu({ store, net, avatars, look, actions }) {
  const menu = $('menu'), m = { screen: 'home', playing: false, tab: false }; let base = 'home', drag = 0;
  m.go = s => { m.screen = menu.dataset.s = s; if (s === 'home' || s === 'pause') base = s; net.watch(s === 'find'); if (s === 'find') lobbies(); actions.screen(s); };
  m.show = on => menu.classList.toggle('off', !on);
  m.note = t => { $('note').textContent = t; $('fnote').textContent = t; };
  m.ready = () => { $('go').hidden = true; $('homeb').hidden = false; };
  const on = (id, f) => $(id).addEventListener('click', f); for (const b of menu.querySelectorAll('[data-back]')) b.addEventListener('click', () => { m.note(''); m.go(base); });
  on('bFind', () => m.go('find')); on('bLook', () => m.go('look')); on('bLook2', () => m.go('look')); on('bOpts', () => m.go('opts')); on('bOpts2', () => m.go('opts')); on('bSolo', actions.solo); on('bResume', actions.resume); on('bLeave', actions.leave);
  on('bQuick', () => m.searching ? actions.cancelQuick() : actions.quick()); m.search = s => { m.searching = s; $('bQuick').textContent = s ? 'Stop looking' : 'Quick join'; if (s) m.note('Looking for a lobby…'); };
  on('bCreate', () => actions.create($('lname').value, $('lpriv').checked)); on('bCode', () => actions.join($('jcode').value)); $('jcode').addEventListener('keydown', e => { if (e.key === 'Enter') actions.join($('jcode').value); }); $('lname').addEventListener('keydown', e => { if (e.key === 'Enter') $('bCreate').click(); });
  // live list: rows are reused so nothing flickers under the mouse
  const rows = new Map(), list = $('list'), empty = el('p', 'soft', 'No open lobbies right now. Create one, or use quick join and the next person lands with you.');
  function lobbies() { if (m.screen !== 'find') return; const L = [...net.lobbies.values()].filter(l => l.host !== net.me).sort((a, b) => (a.n >= a.max) - (b.n >= b.max) || b.n - a.n || (a.id < b.id ? -1 : 1)); for (const [id, r] of rows) if (!net.lobbies.has(id)) { r.remove(); rows.delete(id); } for (const l of L) { let r = rows.get(l.id); if (!r) { r = el('button', 'lob'); r.append(el('span'), el('span'), el('span', '', 'Join')); r.onclick = () => actions.join(l.id, net.lobbies.get(l.id)?.host || l.host); rows.set(l.id, r); } r.children[0].textContent = l.name; r.children[1].textContent = `${l.n} of ${l.max}`; r.disabled = l.n >= l.max; r.children[2].textContent = r.disabled ? 'Full' : 'Join'; if (list.children[L.indexOf(l)] !== r) list.insertBefore(r, list.children[L.indexOf(l)] || null); } if (!L.length) { if (!empty.parentNode) list.append(empty); empty.textContent = net.relay.connected ? 'No open lobbies right now. Create one, or use quick join and the next person lands with you.' : 'Connecting to the lobby list…'; } else empty.remove(); }
  m.lobbies = lobbies;
  // ---- your wizard, built from whatever the avatar offers
  const names = { hat: 'Hat', beard: 'Beard', hair: 'Hair', face: 'Face', robe: 'Robe', trim: 'Trim', skin: 'Skin', hairColor: 'Hair colour' }, G = $('lookg'), O = avatars.OPTIONS;
  for (const k of Object.keys(names)) { const o = O[k]; if (!Array.isArray(o) || o.length < 2) continue; G.append(el('span', '', names[k])); if (o[0][0] === '#') { const w = el('div', 'sw'); for (const c of o) { const b = el('button'); b.style.background = c; b.setAttribute('aria-label', names[k] + ' ' + c); b.setAttribute('aria-pressed', look[k] === c); b.onclick = () => { look[k] = c; for (const x of w.children) x.setAttribute('aria-pressed', x === b); actions.look(); }; w.append(b); } G.append(w); } else { const w = el('div', 'pick'), b = el('b', '', o[look[k]]), step = d => { look[k] = (look[k] + d + o.length) % o.length; b.textContent = o[look[k]]; actions.look(); }, a = el('button', '', '‹'), z = el('button', '', '›'); a.setAttribute('aria-label', 'Previous ' + names[k]); z.setAttribute('aria-label', 'Next ' + names[k]); a.onclick = () => step(-1); z.onclick = () => step(1); w.append(a, b, z); G.append(w); } }
  const pn = $('pname'); pn.value = store.get('name', ''); pn.addEventListener('input', () => actions.name(pn.value));
  menu.addEventListener('pointerdown', e => { if (m.screen === 'look' && e.target === menu) { drag = 1; menu.setPointerCapture(e.pointerId); } }); menu.addEventListener('pointermove', e => { if (drag) actions.turn(e.movementX * .012); }); menu.addEventListener('pointerup', () => { drag = 0; });
  // ---- Tab
  for (const s of SPELL_INFO) { const d = el('div', 'spell'); d.append(el('h3', '', s.name), el('p', '', s.text)); $('spells').append(d); }
  m.setTab = on => { m.tab = on; $('tab').classList.toggle('on', on); if (on) m.people(); };
  m.people = () => { const w = $('who'); w.textContent = ''; const r = el('div', 'who'); r.append(el('span', '', `${net.profile.name || 'Wizard'} (you)`)); w.append(r); for (const p of net.peers.values()) { if (!p.open) continue; const r = el('div', 'who'), b = el('button', 'sm', p.muted ? 'Unmute' : 'Mute'); b.onclick = () => { p.muted = !p.muted; b.textContent = p.muted ? 'Unmute' : 'Mute'; }; r.append(el('span', '', p.name), b); w.append(r); } $('code2').textContent = net.lobby ? `${net.lobby.name}. Friends can join with the code ${net.lobby.id}.` : 'You are playing alone.'; };
  m.pause = () => { const L = net.lobby; $('ptitle').textContent = L ? L.name : 'Paused'; $('pcode').textContent = L ? `Lobby code ${L.id}, ${net.peers.size + 1} of ${L.max} here` : ''; m.go('pause'); };
  return m;
}
