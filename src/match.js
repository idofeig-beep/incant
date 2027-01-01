// The rules. Free field: nothing to win. Soulbound: two teams, fallen wizards leave a soul that a friend can raise.
// Waves: protect the ward from ten waves. The lobby's host keeps the clock and the score and tells everyone.
import * as THREE from 'three';
import { TEAM, banner, nameplate } from './players.js';
const $ = id => document.getElementById(id), R = (a, b) => a + Math.random() * (b - a), put = (e, t) => { if (e.textContent !== t) e.textContent = t; }, WAVES = 10, FLAG = 1000;
export const MODE_INFO = { free: { name: 'Free field', text: 'No score. Walk, talk, try every spell on whoever is there.' }, soul: { name: 'Soulbound', text: 'Break the crystal in their castle and keep yours standing. The fallen leave a soul; say “Arise” to bring a friend back.' }, waves: { name: 'Waves', text: 'Everyone together against ten waves of monsters. Keep the ward standing.' } };
export const OPEN = ['free', 'soul', 'waves'];
export function createMatch(G) {
  const { players, net, player, combat, spells, audio, world, solid, bodies, message, progress } = G, map = G.map, me = players.me, M = audio.MIX, hud = { top: $('top'), a: $('sa'), b: $('sb'), mid: $('smid'), flag: $('flag'), dead: $('dead'), deadN: $('deadN'), deadT: $('deadT'), feed: $('feed'), ret: $('bReturn') };
  const s = { mode: 'free', phase: 'off', t: 0, score: [0, 0], goal: 20, wave: 0, rest: 0, left: 0, flag: FLAG, win: 0, start, stop, update, died, onDeath, onRise, live, home, sync, botDown, setMode: start, give, onRevive, stageCam: new THREE.Vector3(), stageLook: new THREE.Vector3(), staged: false, stats: null, fill: false, joined, left: 0, respawn: () => { }, canRise: false };
  let sendT = 0, seenPhase = '', deaths = 0, wait = 0, hold = 0, wiped = false, queue = [], spawnT = 0, feedT = [], labels = [], lastCount = -1, orderT = 0; const C = () => G.crystals, hpFor = n => 800 + 200 * n; const fresh = () => ({ broke: 0, kills: 0, revives: 0, deaths: 0, t: 0 }); s.stats = fresh();
  const host = () => net.isHost(), crew = () => players.list.filter(b => !b.copy), people = () => crew().filter(b => !b.bot), sideOf = t => crew().filter(b => b.team === t), rootOf = id => { const b = id && players.get(id); return b ? (b.copy ? b.of : b.id) : id; };
  function live() { return s.mode === 'free' || s.phase === 'play' || s.phase === 'wait' || s.phase === 'off'; }
  s.canCast = () => s.phase !== 'end' && !(s.phase === 'count' && s.t < 3.2 && s.mode !== 'free');

  // ---- teams and phases, decided by the host
  function start(mode, o = {}) { stop(); s.mode = mode; s.fill = !!o.fill; s.size = Math.max(1, Math.min(4, o.size | 0 || 2)); s.phase = mode === 'free' ? 'off' : 'wait'; s.t = 0; seenPhase = ''; me.team = 0; if (mode !== 'free' && host()) { balance(); } show(); }
  function stop() { unstage(); G.horde?.clear(); bodies.clearBots(); s.phase = 'off'; s.mode = 'free'; s.score = [0, 0]; s.wave = 0; s.flag = FLAG; s.stats = fresh(); deaths = wait = 0; queue = []; for (const b of players.list) give(b, 0); map?.setFlag(1); C()?.show(false); show(); }
  function give(b, t) { if (b.team === t) return; b.team = t; if (b !== me) players.rename(b); }
  function balance() {
    if (s.mode === 'waves') { for (const b of crew()) give(b, 1); const n = people().length, want = s.fill ? Math.max(0, 4 - n) : 0; trim(want); while (bodies.bots.length < want) { const b = bodies.addBot(1); if (!b) break; startPlace(b); } return; }
    const H = people(), n = [0, 0, 0]; for (const b of H) if (b.team) n[b.team]++; for (const b of H) if (!b.team) { const t = n[1] < n[2] ? 1 : n[2] < n[1] ? 2 : Math.random() < .5 ? 1 : 2; give(b, t); n[t]++; } while (Math.abs(n[1] - n[2]) > 1) { const t = n[1] > n[2] ? 1 : 2, b = H.filter(b => b.team === t).pop(); give(b, 3 - t); n[t]--; n[3 - t]++; }
    const per = s.fill ? Math.max(s.size, n[1], n[2]) : 0; for (const t of [1, 2]) { let bots = bodies.bots.filter(b => b.team === t), want = s.fill ? per - n[t] : Math.max(0, Math.max(n[1], n[2]) - n[t]) && H.length > 1 ? Math.max(n[1], n[2]) - n[t] : 0; while (bots.length > want) kick(bots.pop()); while (bots.length < want) { const b = bodies.addBot(t); if (!b) break; bots.push(b); startPlace(b); } } s.goal = hpFor(Math.max(sideOf(1).length, sideOf(2).length, 1)); for (const t of [1, 2]) bodies.bots.filter(b => b.team === t).forEach((b, i, L) => { b.brain.role = sideOf(t).length > 2 && i === 0 ? 'guard' : 'go'; });
  }
  const kick = b => { const i = bodies.bots.indexOf(b); if (i >= 0) bodies.bots.splice(i, 1); net.send({ k: 'gone', n: +b.id.slice(b.owner.length + 1) }); players.remove(b.id); }, trim = n => { while (bodies.bots.length > n) kick(bodies.bots[bodies.bots.length - 1]); };
  function joined() { if (!host() || s.mode === 'free') return; orderT = .6; }   // somebody came or went: a moment later the teams are evened out
  const teams = () => Object.fromEntries(crew().filter(b => b.team).map(b => [b.id, b.team]));
  function sync(to) { const m = { k: 'ms', m: s.mode, p: s.phase, t: +s.t.toFixed(1), s: s.score, g: s.goal, w: s.wave, r: +s.rest.toFixed(1), l: s.left, f: Math.round(s.flag), v: s.win, c: C()?.on ? C().list.map(c => Math.round(c.hp)) : undefined, b: s.fill ? 1 : 0, z: s.size, T: teams() }; if (to) net.to(to, m); else net.send(m); }
  s.read = m => { // from the host
    if (host()) return; const phases = ['off', 'wait', 'count', 'play', 'end'], n = (x, a, b) => Number.isFinite(+x) ? Math.max(a, Math.min(b, +x)) : a; if (!MODE_INFO[m.m] || !phases.includes(m.p)) return; if (s.mode !== m.m) { s.mode = m.m; seenPhase = ''; } s.phase = m.p; s.t = n(m.t, 0, 9999); s.score = [n(m.s?.[0], 0, 999), n(m.s?.[1], 0, 999)]; s.goal = n(m.g, 1, 9999); if (m.c && s.mode === 'soul' && C()) { if (C().list[0].max !== s.goal) C().reset(s.goal); C().set(1, n(m.c[0], 0, 9999)); C().set(2, n(m.c[1], 0, 9999)); } s.wave = n(m.w, 0, 99); s.rest = n(m.r, 0, 99); s.left = n(m.l, 0, 999); s.win = n(m.v, 0, 2); s.fill = !!m.b; s.size = n(m.z, 1, 4); const f = n(m.f, 0, FLAG); if (f < s.flag - 1) struck(); s.flag = f;
    if (m.T && typeof m.T === 'object') for (const b of players.list) { const t = m.T[b.copy ? b.of : b.id]; if (t === 1 || t === 2) give(b, t); else if (s.mode === 'free') give(b, 0); } };
  const turnTo = (p, t) => { s.phase = p; s.t = t; sync(); };

  // ---- places
  const spotAt = q => { const y = solid.floor(q.x, q.z, q.y + 1); return new THREE.Vector3(q.x, y + .02, q.z); }, SP = map?.spawns || { free: [{ x: 0, y: 0, z: 0, yaw: 0 }], a: [], b: [], monsters: [], flag: { x: 25, z: 17 } };
  function place(b, list, i) { const q = list.length ? list[(i % list.length + list.length) % list.length] : SP.free[0]; b.pos.copy(spotAt(q)); b.vel.set(0, 0, 0); b.onGround = true; b.yaw = q.yaw ?? 0; if (b === me) { player.yaw = b.yaw; player.pitch = -.03; player.onGround = true; } }
  const around = (x, z, r0, r1) => { for (let i = 0; i < 30; i++) { const a = R(0, 6.283), r = R(r0, r1), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, y = solid.floor(X, Z, world.height(X, Z) + .4); if (solid.water(X, Z) < y && solid.fits(X, y + .02, Z)) return { x: X, y, z: Z, yaw: Math.atan2(X - x, Z - z) }; } return { x, y: world.height(x, z), z, yaw: 0 }; };
  const mates = b => s.mode === 'soul' ? sideOf(b.team) : crew();
  function startPlace(b) { const i = mates(b).sort((a, c) => a.id < c.id ? -1 : 1).indexOf(b); if (s.mode === 'soul') place(b, b.team === 2 ? SP.b : SP.a, i); else if (s.mode === 'waves') { const q = around(SP.flag.x, SP.flag.z, 5, 8); place(b, [{ ...q, yaw: Math.atan2(SP.flag.x - q.x, SP.flag.z - q.z) }], 0); } else place(b, SP.free, Math.random() * 64 | 0); }
  // back alone: far from everyone, at full health
  function comeBack(b) { if (s.mode === 'soul') { const L = b.team === 2 ? SP.b : SP.a; place(b, L, Math.random() * L.length | 0); } else startPlace(b); combat.rise(b, b.max, b.pos, 'alone'); if (b === me) { wait = 0; player.enabled = G.playing(); } }
  s.place = startPlace; s.spot = () => place(me, SP.free, Math.random() * 64 | 0);
  function home(b) { return s.mode === 'waves' ? SP.flag : s.mode === 'soul' && b.team && C() ? C().of(b.brain?.role === 'guard' ? b.team : 3 - b.team).pos : null; }
  s.homeSlot = b => s.mode === 'soul' ? ((b.brain?.role === 'guard' ? b.team : 3 - b.team) === 1 ? 0 : 9) : 0;
  // the host's count of a crystal. At nothing it bursts, and a moment later the match is over
  let ending = 0; s.hitCrystal = (t, d) => { const c = C()?.of(t); if (!c || s.mode !== 'soul' || s.phase !== 'play' || ending > 0 || c.hp <= 0) return; C().set(t, Math.max(0, c.hp - Math.max(0, Math.min(90, d)))); if (c.hp <= 0) { s.win = 3 - t; ending = 2.6; sync(); } };

  // ---- falling and rising. Every computer keeps the clock of the wizards it runs
  // somebody without teammates has nobody to wait for: back after 5 seconds
  const lone = s.lone = b => s.mode === 'soul' && sideOf(b.team).length < 2, waitFor = b => lone(b) ? 5 : s.mode === 'soul' && s.phase === 'play' ? 15 : s.mode === 'waves' && s.phase === 'play' ? 5 * Math.min(6, b === me ? deaths : (b.deaths | 0)) : 4;
  function onDeath(b, by, kind) { if (b.copy) return died(b, by, kind); b.deaths = (b.deaths | 0) + 1; if (b === me) { deaths = b.deaths; s.stats.deaths++; player.startGhost(); player.enabled = G.playing(); G.onDead?.(); } b.wait = waitFor(b); b.linger = lone(b) ? 0 : R(2, 7); died(b, by, kind); }
  function died(b, by, kind) { // for everyone, whoever runs the wizard
    if (b.copy) return; const a = by && players.get(rootOf(by)), who = a ? a.name : by && String(by)[0] === 'm' ? 'the monsters' : ''; feed(who && a !== b ? `${who}${a ? ' felled ' : ' took '}${b === me ? (a ? net.profile.name || 'you' : 'you') : b.name}` : `${b === me ? net.profile.name || 'You' : b.name} fell`); if (a === me && a !== b) { s.stats.kills++; }
    if (host() && s.mode === 'soul' && s.phase === 'play') { if (!lone(b) && sideOf(b.team).every(c => c.down || c === b)) { net.send({ k: 'wiped', t: b.team }); wipe(b.team); } sync(); } }
  function wipe(t) { for (const b of sideOf(t)) if (b.own && b.down) b.wait = 15; const mine = me.team === t; message(mine ? 'Your whole team is down. Everyone waits 15 seconds again' : 'Their whole team is down. The crystal is yours to take', 3.5); audio.play('soul', { gain: M.soul }); }
  s.wipe = wipe;
  function onRise(b, how) { if (b === me) { player.ghost = false; player.enabled = G.playing(); if (how === 'arise') message('You rise again', 2.5); } }
  function onRevive(b, t) { if (b === me) s.stats.revives++; if (b.own) spells.W?.gust(t.soul, 7, 1.3); }
  function botDown(b, dt) { tickWait(b, dt); if (b.wait <= 0 && (b.linger -= dt) <= 0 && s.phase !== 'end') comeBack(b); }
  function tickWait(b, dt) { if (b.wait > 0) { let k = 1; if (b.soul && s.mode === 'soul') for (const c of players.list) if (!c.down && !c.copy && players.foes(b, c) && c.pos.distanceTo(b.soul) < 2.4) { k = .35; break; } b.slowed = k < 1; b.wait = Math.max(0, b.wait - dt * k); } }
  s.back = () => { if (me.down && me.wait <= 0 && s.phase !== 'end') comeBack(me); };

  // ---- waves
  function compose(w) { const n = crew().filter(b => b.team).length || 1, k = .42 + .34 * n, l = []; const add = (t, c) => { for (let i = 0; i < Math.round(c * k); i++) l.push(t); }; add('mossling', 4 + w * 1.1); if (w >= 2) add('husk', (w - 1) * 1.05); if (w >= 3) add('wisp', (w - 2) * .7); if (w >= 4) add('brute', (w - 3) * .34); l.sort(() => Math.random() - .5); if (w % 5 === 0) l.splice(l.length * .3 | 0, 0, 'bramble king'); return l; }
  function nextWave() { s.wave++; queue = compose(s.wave); s.rest = 0; spawnT = 0; const S = SP.monsters, n = Math.min(S.length, 1 + Math.ceil(s.wave / 3)), a = Math.random() * S.length | 0; s.gates = Array.from({ length: n }, (_, i) => S[(a + i * Math.ceil(S.length / n)) % S.length]); net.send({ k: 'wave', w: s.wave }); waveStarts(s.wave); sync(); }
  const waveStarts = s.waveStarts = w => { message(w % 5 === 0 ? `Wave ${w}. Something big is coming` : `Wave ${w}`, 3.5); audio.play('horn', { gain: M.horn, rate: w % 5 ? 1 : .8 }); };
  function runWaves(dt) { const H = G.horde; if (!H) return; if (s.rest > 0) { s.rest -= dt; if (s.rest <= 0) nextWave(); return; } if (queue.length && (spawnT -= dt) <= 0 && H.list.length < 42) { const g = s.gates[Math.random() * s.gates.length | 0], t = queue.shift(), n = crew().length; if (g) H.spawn(t, g.x + R(-3, 3), g.z + R(-3, 3), t === 'bramble king' ? .5 + .28 * n + (s.wave > 5 ? .5 : 0) : 1 + s.wave * .03); spawnT = R(.35, 1.1) * (t === 'bramble king' ? 3 : 1); }
    s.left = queue.length + H.list.filter(b => b.hp > 0).length; if (!s.left) { if (s.wave >= WAVES) return finish(1); s.rest = 12; s.flag = Math.min(FLAG, s.flag + 180); flagLook(); message(`Wave ${s.wave} is over. Breathe`, 3); net.send({ k: 'calm', w: s.wave }); sync(); } }
  const flagLook = () => map?.setFlag(Math.max(0, s.flag / FLAG)); let struckT = 0; function struck() { if (struckT > 0) return; struckT = .25; audio.play('flag_hit', { gain: M.flag_hit, pos: { x: SP.flag.x, y: world.height(SP.flag.x, SP.flag.z) + 1.5, z: SP.flag.z }, ref: 14 }); hud.flag.classList.add('hit'); }
  s.hitFlag = d => { if (s.phase !== 'play') return; s.flag = Math.max(0, s.flag - d); struck(); flagLook(); if (s.flag <= 0) finish(2); };

  // ---- the end: everyone in the field together, a title over each team
  function finish(win) { s.win = win; if (s.mode === 'soul') s.score = s.score.slice(); turnTo('end', 15); }
  function ended() {
    const won = s.mode === 'waves' ? s.win === 1 : s.win === me.team, q = s.stats, lines = []; G.horde?.clear(); spells.clear(); for (const b of players.list.filter(b => b.own && b.copy)) bodies.drop(b); for (const b of players.list) if (b.own) { const was = b.down; combat.reset(b); b.wait = 0; if (was && b !== me) net.send({ k: 'rise', o: +b.id.slice(b.owner.length + 1), p: [b.pos.x, b.pos.y, b.pos.z], s: 'end' }); else if (was) net.send({ k: 'rise', p: [b.pos.x, b.pos.y, b.pos.z], s: 'end' }); } player.ghost = false; player.enabled = false; audio.play(won ? 'win' : 'lose', { gain: won ? M.win : M.lose });
    if (s.mode === 'soul') { lines.push(['Played the match', 50]); if (q.broke > 39) lines.push(['Damage to their crystal', Math.min(120, Math.round(q.broke / 8))]); if (q.kills) lines.push([`Felled ${q.kills}`, q.kills * 12]); if (q.revives) lines.push([`Raised ${q.revives} ${q.revives > 1 ? 'friends' : 'friend'}`, q.revives * 20]); if (won) lines.push(['Your team won', 60]); } else { lines.push([`Held ${Math.max(0, s.win === 1 ? s.wave : s.wave - 1)} waves`, 20 + Math.max(0, s.win === 1 ? s.wave : s.wave - 1) * 16]); if (q.revives) lines.push([`Raised ${q.revives} ${q.revives > 1 ? 'friends' : 'friend'}`, q.revives * 20]); if (won) lines.push(['The ward stands', 120]); }
    const res = progress.add(lines.reduce((a, l) => a + l[1], 0)); stage(); G.onEnd?.({ won, lines, res, mode: s.mode });
  }
  function stage() {
    unstage(); C()?.show(false); s.staged = true; const c = { x: 0, z: 2 }, a = Math.atan2(-world.sunDir.x, -world.sunDir.z) + 2.25, nx = Math.sin(a), nz = Math.cos(a), rx = nz, rz = -nx, L = crew(), two = s.mode === 'soul', groups = two ? [sideOf(s.win || 1), sideOf(3 - (s.win || 1))] : [L]; let half = 0; s.stagePos = new Map();
    groups.forEach((g, gi) => { const w = 1.45, n = g.length, off = two ? (gi ? 1 : -1) * (Math.max(groups[0].length, groups[1].length) * w / 2 + .95) : 0; g.sort((x, y) => x.id < y.id ? -1 : 1).forEach((b, i) => { const q = off + (i - (n - 1) / 2) * w, back = Math.abs(i - (n - 1) / 2) * .28, x = c.x + rx * q - nx * back, z = c.z + rz * q - nz * back, win = two ? gi === 0 : s.win === 1; half = Math.max(half, Math.abs(q)); s.stagePos.set(b.id, { x, y: solid.floor(x, z, world.height(x, z) + .3), z, yaw: a + Math.PI + (two ? (gi ? .16 : -.16) : 0), mood: win ? 'cheer' : 'sad' }); });
      const good = two ? gi === 0 : s.win === 1, t = banner(good ? (two ? 'Winners' : 'Victory') : two ? 'Losers' : 'Defeat', good ? '#ffd76e' : '#b9b6c4'), x = c.x + rx * off, z = c.z + rz * off; t.position.set(x, world.height(x, z) + 3.55, z); world.scene.add(t); labels.push(t); }); s.myTag = nameplate(net.profile.name || 'You', '#ffe9b8'); s.myTag.scale.set(1.75, .33, 1); world.scene.add(s.myTag); labels.push(s.myTag);
    const d = Math.max(7.2, half * 1.5 + 5.2); s.stageCam.set(c.x + nx * d, 0, c.z + nz * d); s.stageCam.y = Math.max(world.height(c.x, c.z), world.height(s.stageCam.x, s.stageCam.z)) + 1.9; s.stageLook.set(c.x, world.height(c.x, c.z) + 1.75, c.z);
  }
  function unstage() { s.staged = false; s.stagePos = null; for (const t of labels) { world.scene.remove(t); t.material.map.dispose(); t.material.dispose(); } labels = []; G.onStageEnd?.(); for (const b of players.list) b.av?.emote?.('none'); }

  // ---- a phase begins, on every computer
  function entered(p) {
    if (p === 'count') { unstage(); map?.reset(); walls(); spells.clear(); s.stats = fresh(); deaths = 0; s.flag = FLAG; flagLook(); for (const b of players.list) if (b.own && !b.copy) { b.deaths = 0; b.wait = 0; combat.reset(b); startPlace(b); net.send({ k: 'rise', o: b === me ? undefined : +b.id.slice(b.owner.length + 1), p: [b.pos.x, b.pos.y, b.pos.z], s: 'start' }); } ending = 0; if (C()) { if (s.mode === 'soul') C().reset(s.goal); C().show(s.mode === 'soul'); } player.ghost = false; player.enabled = G.playing(); G.readyAll?.(); message(s.mode === 'soul' ? 'Guard your crystal. Break theirs' : 'Protect the ward in the ring of stones', 6); }
    if (p === 'play') { audio.play('horn', { gain: M.horn * .8, rate: 1.15 }); if (s.mode === 'soul') message('Begin', 1.6); } if (p === 'end') ended(); if (p !== 'end' && s.staged) unstage(); show();
  }
  const walls = () => G.walls?.clear();
  function feed(t) { const d = document.createElement('div'); d.textContent = t; hud.feed.prepend(d); feedT.unshift({ d, t: 5 }); while (feedT.length > 4) feedT.pop().d.remove(); }
  s.feed = feed;
  function show() { const on = s.mode !== 'free'; hud.top.hidden = !on; hud.top.dataset.m = s.mode; hud.flag.hidden = s.mode !== 'waves'; hud.a.hidden = hud.b.hidden = s.mode !== 'soul'; }

  function update(dt) {
    if (s.phase !== seenPhase) { seenPhase = s.phase; entered(s.phase); } if (s.mode !== 'free') s.stats.t += dt; struckT -= dt; if (struckT < 0) hud.flag.classList.remove('hit');
    for (let i = feedT.length; i--;) if ((feedT[i].t -= dt) <= 0) { feedT[i].d.remove(); feedT.splice(i, 1); } else feedT[i].d.style.opacity = Math.min(1, feedT[i].t * 2);
    if (host() && s.mode !== 'free') {
      if (orderT > 0 && (orderT -= dt) <= 0) { if (s.phase !== 'end') balance(); sync(); }
      if (s.phase === 'wait') { const n = crew().filter(b => b.team).length; if (s.mode === 'waves' || (sideOf(1).length && sideOf(2).length)) { s.t += dt; if (s.t > (s.mode === 'waves' ? 1.5 : 2.5) && n) turnTo('count', 7); } else { s.t = 0; } }
      else if (s.phase === 'count') { if ((s.t -= dt) <= 0) { s.score = [0, 0]; s.wave = 0; s.rest = s.mode === 'waves' ? 3 : 0; turnTo('play', s.mode === 'soul' ? 600 : 0); } }
      else if (s.phase === 'play') { if (s.mode === 'soul') { s.t = Math.max(0, s.t - dt); const [a, b] = C().list.map(c => c.hp); if (ending > 0) { if ((ending -= dt) <= 0) finish(s.win); } else if (s.t <= 0 && a !== b) finish(a > b ? 1 : 2); else if (!sideOf(1).length || !sideOf(2).length) { balance(); if (!sideOf(1).length || !sideOf(2).length) turnTo('wait', 0); } } else { s.t += dt; runWaves(dt); } }
      else if (s.phase === 'end' && (s.t -= dt) <= 0) { balance(); turnTo('count', 7); }
      if ((sendT += dt) > .5) { sendT = 0; sync(); }
    } else if (s.mode !== 'free') { if (s.phase === 'play' && s.mode === 'waves') s.t += dt; else if (s.phase !== 'wait') s.t = Math.max(0, s.t - dt); if (s.rest > 0) s.rest = Math.max(0, s.rest - dt); flagLook(); }
    if (s.phase === 'count') { const n = Math.ceil(s.t); if (n !== lastCount && n <= 3 && n > 0) { audio.play('fizzle', { gain: .25, rate: 1.6 }); } lastCount = n; }
    if (me.down) { tickWait(me, dt); s.canRise = me.wait <= 0; if (s.canRise && (s.mode !== 'soul' || s.phase !== 'play' || lone(me)) && s.phase !== 'end') comeBack(me); }
    paint();
  }
  function paint() {
    if (s.mode === 'soul') { C()?.list.forEach((c, i) => { const e = i ? hud.b : hud.a; e.style.setProperty('--k', Math.max(0, c.hp / c.max)); e.classList.toggle('hit', c.flash > .3); }); hud.a.classList.toggle('me', me.team === 1); hud.b.classList.toggle('me', me.team === 2); const t = Math.ceil(s.t); put(hud.mid, s.phase === 'wait' ? (sideOf(1).length && sideOf(2).length ? 'Starting' : 'Waiting for wizards') : s.phase === 'count' ? `Starts in ${t}` : s.phase === 'play' ? (s.t > 0 ? `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}` : 'The next scratch decides') : ''); }
    else if (s.mode === 'waves') { put(hud.mid, s.phase === 'count' ? `Starts in ${Math.ceil(s.t)}` : s.phase === 'play' ? (s.rest > 0 ? `Wave ${s.wave + 1} in ${Math.ceil(s.rest)}` : `Wave ${s.wave} of ${WAVES}, ${s.left} left`) : ''); hud.flag.style.setProperty('--k', Math.max(0, s.flag / FLAG)); }
    const dead = me.down && s.phase !== 'end'; if (hud.dead.hidden === dead) hud.dead.hidden = !dead; if (!dead) return; const n = Math.ceil(me.wait), lift = players.list.some(b => b.channel && b.rising?.t === me) || me.rised; put(hud.deadN, n > 0 ? String(n) : ''); hud.ret.hidden = !(s.mode === 'soul' && s.canRise && !lone(me)); const mate = s.mode === 'soul' ? sideOf(me.team).some(b => b !== me && !b.down) : s.mode === 'waves' ? crew().some(b => b !== me && !b.down) : false;
    put(hud.deadT, lift ? 'A friend is raising you' : lone(me) ? 'You return soon' : s.mode === 'soul' ? (s.canRise ? (mate ? 'Press R to return at your side, or wait for a friend to raise you' : 'Press R to return at your side') : me.slowed ? 'An enemy stands on your soul. Your time runs slower' : mate ? 'A friend can raise you: they look at your soul and say “Arise”' : 'Nobody is left to raise you') : mate ? 'You return soon, or sooner if a friend says “Arise” at your soul' : 'You return soon');
  }
  return s;
}
