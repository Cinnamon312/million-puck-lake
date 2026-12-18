// Stage 3: online rooms. The title menu (solo / host / join by code), the room connection and everyone else on the lake.
// Each game simulates its own player and is the authority on hits to them; the room server (party/server.js)
// relays state and shots and decides who got which puck.
import PartySocket from 'partysocket';
import { newGame, applyRemoved, applyEcon, takePuck, respawnPuck, rareType, RARES, DEPOT } from './state.js';
import { makeActor, launch, blow } from './combat.js';

const NAME_KEY = 'mpl-name';
export const PARTY_HOST = import.meta.env.VITE_PARTY_HOST || `${location.hostname}:1999`;
const MODES = { coop: 'Co-op cleanup', steal: 'Steal the Pucks' };
const r2 = v => Math.round(v * 100) / 100;
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }

// Title menu. Resolves to { solo: true } or { code, create: mode | null, name }.
function menu(msg = '') {
  const urlCode = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const m = el(`<div class="menu"><div class="menubox panel">
      <h1>Million Puck Lake</h1>
      <label class="nm">Your name <input class="name" maxlength="16" autocomplete="off"></label>
      <button class="solo big">Play solo</button>
      <div class="sec"><b>Host an online room</b>
        <div class="two"><button data-mode="coop">Co-op cleanup<small>Clean the lake together</small></button>
        <button data-mode="steal">Steal the Pucks<small>4-minute rounds, hits spill pucks</small></button></div></div>
      <div class="sec"><b>Join a friend</b>
        <div class="two"><input class="code" maxlength="4" placeholder="CODE" autocomplete="off"><button class="join">Join</button></div></div>
      <small class="msg"></small>
    </div></div>`);
  document.body.append(m);
  const name = m.querySelector('.name'), code = m.querySelector('.code');
  name.value = localStorage.getItem(NAME_KEY) || `Skater${Math.floor(Math.random() * 90 + 10)}`;
  code.value = urlCode;
  m.querySelector('.msg').textContent = msg;
  if (urlCode) m.querySelector('.join').classList.add('big');
  return new Promise(res => {
    const done = v => { localStorage.setItem(NAME_KEY, name.value.trim() || 'Skater'); m.remove(); res(v); };
    m.querySelector('.solo').onclick = () => done({ solo: true });
    for (const b of m.querySelectorAll('[data-mode]'))
      b.onclick = () => done({ code: Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join(''), create: b.dataset.mode, name: name.value });
    const join = () => code.value.trim().length === 4 && done({ code: code.value.trim().toUpperCase(), create: null, name: name.value });
    m.querySelector('.join').onclick = join;
    code.onkeydown = e => { if (e.key === 'Enter') join(); };
    code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); };
  });
}

function connect(code, hello) {
  return new Promise((res, rej) => {
    const ws = new PartySocket({ host: PARTY_HOST, room: code });
    const fail = setTimeout(() => { ws.close(); rej(new Error(`Can't reach the game server (${PARTY_HOST}).`)); }, 8000);
    ws.addEventListener('open', () => ws.send(JSON.stringify(hello)));
    ws.addEventListener('message', function first(e) {
      const m = JSON.parse(e.data);
      if (m.t === 'err') { clearTimeout(fail); ws.close(); rej(new Error(m.msg)); }
      if (m.t !== 'welcome') return;
      clearTimeout(fail);
      ws.removeEventListener('message', first);
      res({ ws, welcome: m });
    });
  });
}

// Menu → solo, or a joined room with its lake built. Returns { state } or { state, room: { ws, welcome, ... } }.
export async function openSession(saveStr, loadSolo) {
  let msg = '';
  for (;;) {
    const pick = await menu(msg);
    if (pick.solo) { history.replaceState(null, '', location.pathname); return { state: loadSolo() }; }
    const loading = el(`<div class="menu"><div class="menubox panel"><h1>${pick.create ? 'Opening room' : 'Joining'} ${pick.code}…</h1></div></div>`);
    document.body.append(loading);
    try {
      let state = null;
      const hello = { t: 'hello', name: pick.name };
      if (pick.create) { const seed = (Math.random() * 2 ** 31) | 0; state = newGame(seed); hello.create = { mode: pick.create, seed, n: state.n }; }
      const { ws, welcome } = await connect(pick.code, hello);
      if (!state || state.seed !== welcome.seed) state = newGame(welcome.seed);
      if (state.n !== welcome.n) { ws.close(); throw new Error('That room runs a different version of the game.'); }
      applyRemoved(state, unb64(welcome.bits));
      state.dirty.clear();
      applyEcon(state, saveStr); // you bring your money and upgrades; the lake is the room's
      history.replaceState(null, '', `${location.pathname}?room=${welcome.code}`);
      loading.remove();
      return { state, room: { ws, welcome, mode: welcome.mode, code: welcome.code } };
    } catch (e) { loading.remove(); msg = e.message; }
  }
}

// Everyone else in the room, plus the scoreboard. ctx: { room, state, ar, you, fx, makeChar, heldSet, vehicleMesh, placeVehicle, pub, ui, sfx, getMe }
export function createRoom(ctx) {
  const { room, state, ar, you, fx, ui } = ctx, ws = room.ws, w = room.welcome;
  const peers = new Map(), roster = new Map(), clockOff = w.now - Date.now();
  let myId = w.id, team = w.team, roundEnd = w.roundEnd, round = w.round, pubHolder = w.pub.id, claims = [], sinks = [], sendT = 0, claimT = 0;
  const send = m => ws.readyState === 1 && ws.send(JSON.stringify(m));

  const board = el(`<div class="board panel"><div class="top"><b class="mode"></b><span class="timer"></span></div><div class="list"></div>
    <button class="invite">Invite: <b></b> (copy link)</button></div>`);
  document.body.append(board);
  board.querySelector('.mode').textContent = MODES[room.mode];
  board.querySelector('.invite b').textContent = room.code;
  board.querySelector('.invite').onclick = () => {
    const link = `${location.origin}${location.pathname}?room=${room.code}`;
    navigator.clipboard?.writeText(link).then(() => ui.toast('Invite link copied'), () => ui.toast(`Room code: ${room.code}`));
  };
  function drawBoard() {
    const list = [...roster.values()].sort((a, b) => b.score - a.score);
    const rows = list.map(p => {
      const r = el(`<div class="pl"><i></i><span></span><b></b></div>`);
      r.querySelector('i').style.background = p.color;
      r.querySelector('span').textContent = p.name + (p.id === myId ? ' (you)' : '');
      r.querySelector('b').textContent = p.score.toLocaleString();
      return r;
    });
    if (room.mode === 'coop') rows.push(Object.assign(el(`<div class="pl team"></div>`), { textContent: `Team: ${team.toLocaleString()} pucks hauled` }));
    board.querySelector('.list').replaceChildren(...rows);
  }

  function addPeer(p) {
    roster.set(p.id, p);
    if (p.id === myId || peers.has(p.id)) return;
    const a = makeActor(p.id, p.name, { carried: 0 }, { x: DEPOT.x, y: -5, z: DEPOT.z - 9 }, { x: 0, y: 0, z: 0 });
    a.remote = true; a.color = p.color; a.anim = {};
    ar.actors.push(a);
    const c = ctx.makeChar(p.color);
    peers.set(p.id, { a, t: c && fx.track(a, c, { plate: true, weapons: ctx.heldSet() }), d: null, at: 0, fresh: false, car: null, pubMesh: null });
  }
  function dropPeer(id) {
    roster.delete(id);
    const pr = peers.get(id);
    if (!pr) return;
    peers.delete(id);
    ar.actors.splice(ar.actors.indexOf(pr.a), 1);
    if (pr.t) fx.untrack(pr.t);
    for (const m of [pr.car?.mesh, pr.pubMesh]) if (m) m.removeFromParent();
  }
  for (const p of w.players) addPeer(p);

  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data), pr = peers.get(m.id);
    if (m.t === 'st' && pr) { pr.d = m.d; pr.at = performance.now(); pr.fresh = true; }
    else if (m.t === 'gone') for (const p of m.p) takePuck(state, p);
    else if (m.t === 'taken') for (const p of m.p) { // someone else got these first
      const k = rareType(state, p);
      if (k >= 0) state.carriedFind = Math.max(0, state.carriedFind - RARES[k].value); else state.carried = Math.max(0, state.carried - 1);
    }
    else if (m.t === 'spill') for (let i = 0; i < m.d.length; i += 8) respawnPuck(state, ...m.d.slice(i, i + 8));
    else if (m.t === 'fire' && pr) launch(ar, pr.a, ...m.d);
    else if (m.t === 'ice') { const z = state.thin[m.z]; if (z && !(z.broken > 0)) z.stress = 1.05; } // breaks on the next step
    else if (m.t === 'score') { const p = roster.get(m.id); if (p) p.score = m.score; team = m.team; drawBoard(); }
    else if (m.t === 'round') {
      const top = m.ranked[0];
      ui.toast(top && top.score ? `${top.name} wins round ${m.round} with ${top.score} pucks!` : `Round ${m.round} over`, 'gold big');
      ctx.sfx.fanfare();
      for (const p of roster.values()) p.score = 0;
      roundEnd = m.next; round = m.round + 1; drawBoard();
    }
    else if (m.t === 'ev' && pr) { // what happened to someone else, told by their game
      const by = m.by === myId ? 'You' : roster.get(m.by)?.name, near = Math.hypot(pr.a.p.x - you.p.x, pr.a.p.z - you.p.z) < 50;
      if (m.k === 'hit') { if (near) ctx.sfx.whoa(); if (by) ui.news(`${by} flattened ${pr.a.name}!${m.n ? ` ${m.n} pucks up for grabs` : ''}`, by === 'You' ? 'good' : ''); }
      else if (m.k === 'freeze') { if (near) ctx.sfx.freeze(); if (by) ui.news(`${by} froze ${pr.a.name}!`, by === 'You' ? 'good' : ''); }
      else if (m.k === 'splash') { if (near) ctx.sfx.splash(); ui.news(`${pr.a.name} fell through the ice!`); }
    }
    else if (m.t === 'join') { addPeer(m.p); drawBoard(); ui.news(`${m.p.name} joined`, 'good'); }
    else if (m.t === 'leave') { const p = roster.get(m.id); dropPeer(m.id); drawBoard(); if (p) ui.news(`${p.name} left`); }
    else if (m.t === 'pub') {
      pubHolder = m.id;
      if (!m.id && m.x != null) Object.assign(ctx.pub, { x: m.x, z: m.z, yaw: m.yaw });
      if (m.id && m.id !== myId && you.vehicle === ctx.pub) ctx.kickOutOfPub(); // lost a race for it
    }
    else if (m.t === 'welcome') { myId = m.id; applyRemoved(state, unb64(m.bits)); for (const p of m.players) addPeer(p); drawBoard(); } // reconnected
  });
  drawBoard();

  function myState() {
    const me = ctx.getMe(), car = me.own;
    return {
      p: [r2(you.p.x), r2(you.p.y), r2(you.p.z)], v: [r2(you.v.x), r2(you.vy), r2(you.v.z)], yaw: r2(you.yaw), tp: r2(you.tp), tr: r2(you.tr),
      r: you.rag ? [r2(you.rag.yaw), r2(you.rag.impact)] : 0, g: you.grounded ? 1 : 0, fz: r2(you.frozen), sk: r2(you.sunk), sr: r2(you.stars), th: r2(you.throwT),
      an: [you.anim?.scooping ? 1 : 0, you.anim?.aiming ? 1 : 0, you.anim?.slot || 0, r2(you.anim?.seatLift || 0)], c: state.carried,
      car: car ? [car.tool, r2(car.x), r2(car.z), r2(car.yaw), you.vehicle === car ? 1 : 0] : 0, pb: you.vehicle === ctx.pub ? 1 : 0,
      bl: you.blowing && you.aim ? you.aim.map(r2) : 0,
    };
  }

  function update(dt) {
    sendT += dt; claimT += dt;
    if (sendT > 1 / 15) { sendT = 0; send({ t: 'st', d: myState() }); }
    if (claimT > 0.1) {
      claimT = 0;
      if (claims.length) { send({ t: 'claim', p: claims }); claims = []; }
      if (sinks.length) { send({ t: 'claim', p: sinks, sink: 1 }); sinks = []; }
    }
    const now = performance.now();
    for (const pr of peers.values()) {
      const d = pr.d, a = pr.a;
      if (!d) continue;
      const age = (now - pr.at) / 1000, e = Math.min(age, 0.2);
      const tx = d.p[0] + d.v[0] * e, ty = d.p[1], tz = d.p[2] + d.v[2] * e, k = 1 - Math.exp(-dt * 14);
      if (Math.hypot(tx - a.p.x, tz - a.p.z) > 6) { a.p.x = tx; a.p.y = ty; a.p.z = tz; }
      else { a.p.x += (tx - a.p.x) * k; a.p.y += (ty - a.p.y) * k; a.p.z += (tz - a.p.z) * k; }
      a.v.x = d.v[0]; a.v.z = d.v[2]; a.vy = d.v[1];
      a.yaw += Math.atan2(Math.sin(d.yaw - a.yaw), Math.cos(d.yaw - a.yaw)) * k;
      a.tp += (d.tp - a.tp) * k; a.tr += (d.tr - a.tr) * k;
      a.rag = d.r ? { yaw: d.r[0], impact: pr.fresh ? d.r[1] : 0, pitch: a.tp, roll: a.tr } : null;
      a.grounded = !!d.g;
      a.frozen = Math.max(0, d.fz - age); a.sunk = Math.max(0, d.sk - age); a.stars = Math.max(0, d.sr - age); a.throwT = Math.max(0, d.th - age);
      a.anim = { scooping: !!d.an[0], aiming: !!d.an[1], slot: d.an[2], seatLift: d.an[3] };
      a.bag.carried = d.c;
      a.vehicle = d.pb ? { tool: 3, pub: true } : d.car && d.car[4] ? { tool: d.car[0] } : null;
      pr.fresh = false;
      // their snow cannon pushes you here (their game can't)
      if (d.bl) { a.fuel = 9; a.overheat = false; blow(ar, a, ...d.bl, dt); } else a.blowing = false;
      // their vehicles
      if (d.car) {
        if (!pr.car || pr.car.tool !== d.car[0]) { pr.car?.mesh.removeFromParent(); pr.car = { tool: d.car[0], mesh: ctx.vehicleMesh(d.car[0]) }; }
        const inside = d.car[4];
        ctx.placeVehicle(pr.car.mesh, d.car[0], inside ? a.p.x : d.car[1], inside ? a.p.y : null, inside ? a.p.z : d.car[2], inside ? a.yaw : d.car[3]);
      } else if (pr.car) { pr.car.mesh.removeFromParent(); pr.car = null; }
      if (d.pb) { pr.pubMesh ||= ctx.vehicleMesh(3); pr.pubMesh.visible = true; ctx.placeVehicle(pr.pubMesh, 3, a.p.x, a.p.y, a.p.z, a.yaw); }
      else if (pr.pubMesh) pr.pubMesh.visible = false;
    }
    const left = Math.max(0, roundEnd - (Date.now() + clockOff)) / 1000;
    board.querySelector('.timer').textContent = room.mode === 'steal' ? `Round ${round} · ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : `${peers.size + 1} on the lake`;
  }

  // things that happened in your game that the room needs to know
  function events(list) {
    for (const e of list) {
      if (e.type === 'fire' && e.a === you) send({ t: 'fire', d: [e.slot, e.x, e.y, e.z, e.vx, e.vy, e.vz].map(r2) });
      else if (e.type === 'hit' && e.a === you && e.spill.length) send({ t: 'spill', d: e.spill.flat().map((v, i) => (i % 8 ? r2(v) : v)) });
      else if (e.type === 'break') { send({ t: 'ice', z: e.i }); sinks.push(...e.sunk); }
      if (e.a === you && (e.type === 'hit' || e.type === 'freeze' || e.type === 'splash')) send({ t: 'ev', k: e.type, by: e.by?.remote ? e.by.id : null, n: e.dropped || 0 });
    }
  }

  return {
    update, events,
    claim: ids => { claims.push(...ids); },
    score: n => n > 0 && send({ t: 'score', n }),
    pubBusy: () => !!pubHolder && pubHolder !== myId,
    pub: (take, v) => send(take ? { t: 'pub', take: 1 } : { t: 'pub', take: 0, x: r2(v.x), z: r2(v.z), yaw: r2(v.yaw) }),
    leave: () => { ws.close(); location.href = location.pathname; },
  };
}
