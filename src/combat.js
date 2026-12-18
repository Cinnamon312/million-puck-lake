// Stage 2 combat: actors (you and the bots), skating movement, weapons, cartoon ragdolls, traps, ice patches and
// thin ice. Pure JS like state.js (no three.js, no DOM) so a multiplayer server can run it as-is.
import { groundAt, dropPucks, sinkPucks, kickAround, LAKE_R, DEPOT } from './state.js';

export const WEAPONS = [
  null, // slot 0 is your scoop tool
  { id: 'snowball', name: 'Snowball Launcher', model: 'vm_snowball_launcher', cd: 0.2, speed: 34, grav: 9, r: 0.22, life: 2.5 },
  { id: 'puck', name: 'Slapshot Puck Gun', model: 'vm_puck_gun', cd: 1.0, speed: 58, grav: 3, r: 0.25, life: 2.2 },
  { id: 'blower', name: 'Snow Cannon', model: 'vm_snow_cannon', cd: 0, range: 10, cone: 0.82, fuel: 3.5 },
  { id: 'grenade', name: 'Ice-Patch Grenade', model: 'vm_ice_grenade', cd: 1.6, speed: 17, grav: 20, r: 0.14, life: 4 },
  { id: 'trap', name: 'Snowman Trap', model: 'vm_snowman_trap', cd: 1.0, speed: 7, grav: 20, r: 0.18, life: 4, max: 3 },
];
const BODY = 0.9;          // standing: feet to body centre
const LIE = 0.25;          // ragdoll: body centre above the ground when lying on the ice
const SPAWN = { x: DEPOT.x, z: DEPOT.z - 9 };

// p and v are {x, y, z} objects (the player passes its three.js vectors). bag holds carried pucks: the player's
// game state, or a bot's own bag.
export function makeActor(id, name, bag, p, v) {
  return {
    id, name, bag, p, v, vy: 0, grounded: true, yaw: 0, rag: null, frozen: 0, sunk: 0, guard: 0, stars: 0, lift: 0,
    tp: 0, tr: 0, daze: [], vehicle: null, cool: WEAPONS.map(() => 0), fuel: WEAPONS[3].fuel, blowing: false, blowT: 0,
    overheat: false, lastHitBy: null, lastHitT: -99, throwT: 0, fireT: -9,
  };
}

export function makeArena(s) {
  return { s, actors: [], shots: [], patches: [], traps: [], events: [], drops: [], t: 0 };
}

const ev = (ar, type, o) => ar.events.push({ type, ...o });
const busy = a => a.rag || a.frozen > 0 || a.sunk > 0;
export const canAct = a => !busy(a);
export const onPatch = (ar, x, z) => ar.patches.some(q => Math.hypot(q.x - x, q.z - z) < q.r);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Skating: momentum on bare ice, grip (and slower) wading through piles, almost no grip on an ice patch.
// Returns true on a hard landing.
export function move(ar, a, mx, mz, spd, jump, dt) {
  const s = ar.s, p = a.p, v = a.v;
  if (busy(a)) return false;
  const ground = groundAt(s, p.x, p.z), onPile = ground > 0.05, slick = !a.vehicle && onPatch(ar, p.x, p.z);
  const max = spd * (onPile ? 0.75 : 1) * (slick ? 1.2 : 1);
  const grip = !a.grounded ? 0.6 : slick ? 0.12 : onPile ? 9 : a.vehicle ? 3.5 : 1.8;
  const k = 1 - Math.exp(-grip * dt);
  v.x += (mx * max - v.x) * k; v.z += (mz * max - v.z) * k;
  p.x += v.x * dt; p.z += v.z * dt;
  const d = Math.hypot(p.x, p.z), maxD = LAKE_R + 16;
  if (d > maxD) { p.x *= maxD / d; p.z *= maxD / d; }
  if (a.grounded && jump && !a.vehicle) { a.vy = 6.5; a.grounded = false; }
  a.vy -= 20 * dt;
  p.y += a.vy * dt;
  const g = groundAt(s, p.x, p.z);
  let hard = false;
  if (p.y <= g) {
    hard = !a.grounded && a.vy < -6;
    p.y += (g - p.y) * Math.min(1, dt * 14);
    a.vy = 0; a.grounded = true;
  } else if (p.y > g + 0.25) a.grounded = false;
  if (Math.hypot(v.x, v.z) > 1.5) kickAround(s, p.x, p.z, p.y, v.x, v.z, a.plow ?? 0.45);
  return hard;
}

// Send someone flying as a ragdoll. They spill a share of their carried pucks for anyone to scoop up.
export function knock(ar, a, dx, dz, power, up, dropFrac, by = null) {
  if (a.remote || a.vehicle || a.sunk > 0) return; // a remote player's own game applies hits to them
  if (ar.noSpill) dropFrac = 0;
  if (a.guard > 0 && !a.frozen) { shove(ar, a, dx, dz, power * 0.3, by); return; }
  if (a.frozen > 0) { a.frozen = 0; power *= 1.4; up += 3; ev(ar, 'shatter', { a }); }
  const d = Math.hypot(dx, dz) || 1, r = a.rag;
  dx /= d; dz /= d;
  if (!r) a.p.y += BODY;            // the ragdoll tracks the body centre
  const side = Math.random() < 0.5 ? -1 : 1;
  a.rag = {
    t: 1.2 + power * 0.045, pitch: r ? r.pitch : 0, roll: r ? r.roll : 0, yaw: r ? r.yaw : a.yaw,
    wp: -(power * 0.55 + 2) * (Math.random() < 0.7 ? 1 : -1), wr: side * (1 + Math.random() * power * 0.3), wy: (Math.random() - 0.5) * power * 0.6,
    impact: 0,
  };
  a.v.x = dx * power + a.v.x * 0.3; a.v.z = dz * power + a.v.z * 0.3; a.vy = up;
  a.grounded = false; a.blowing = false;
  if (by) { a.lastHitBy = by; a.lastHitT = ar.t; }
  const bag = a.bag, n = Math.min(bag.carried, Math.ceil(bag.carried * dropFrac));
  const spill = n > 0 ? dropPucks(ar.s, a.p.x, a.p.y, a.p.z, n, a.v.x * 0.35, a.v.z * 0.35) : [], got = spill.length;
  if (got) { bag.carried -= got; ar.drops.push({ x: a.p.x, z: a.p.z, t: ar.t, n: got }); }
  ev(ar, 'hit', { a, by, power, dropped: got, spill });
}

// A light hit: a push, no ragdoll. Three within 2.5 s and you go down.
export function shove(ar, a, dx, dz, power, by = null) {
  if (a.remote || a.vehicle || busy(a)) return;
  const d = Math.hypot(dx, dz) || 1;
  a.v.x += (dx / d) * power; a.v.z += (dz / d) * power;
  if (a.grounded) { a.vy = 2.2; a.grounded = false; }
  if (by) { a.lastHitBy = by; a.lastHitT = ar.t; }
  a.daze = a.daze.filter(t => ar.t - t < 2.5);
  a.daze.push(ar.t);
  ev(ar, 'shove', { a, by });
  if (a.daze.length >= 3 && a.guard <= 0) { a.daze = []; knock(ar, a, dx, dz, 9, 5, 0.2, by); }
}

// Use a weapon from (ox, oy, oz) along the unit vector (dx, dy, dz). The cannon is handled by blow().
export function fire(ar, a, slot, ox, oy, oz, dx, dy, dz) {
  const w = WEAPONS[slot];
  if (!w || w.id === 'blower' || a.cool[slot] > 0 || busy(a) || a.vehicle) return false;
  a.cool[slot] = w.cd;
  launch(ar, a, slot, ox, oy, oz, dx * w.speed + a.v.x * 0.5, dy * w.speed, dz * w.speed + a.v.z * 0.5);
  return true;
}

// The shot itself, with its starting velocity (online, other players' shots arrive this way).
export function launch(ar, a, slot, ox, oy, oz, vx, vy, vz) {
  const w = WEAPONS[slot];
  if (!w || !w.speed) return;
  if (w.id === 'trap') {
    const mine = ar.traps.filter(t => t.owner === a);
    if (mine.length >= w.max) ar.traps.splice(ar.traps.indexOf(mine[0]), 1);
  }
  ar.shots.push({ kind: w.id, owner: a, x: ox, y: oy, z: oz, vx, vy, vz, t: 0, life: w.life, r: w.r, grav: w.grav, spin: Math.random() * 6 });
  a.fireT = ar.t;
  if (w.id === 'grenade' || w.id === 'trap') a.throwT = 0.35;
  ev(ar, 'fire', { a, kind: w.id, slot, x: ox, y: oy, z: oz, vx, vy, vz });
}

// Snow cannon, held: a cone that shoves everyone in it and blows loose pucks. Runs on a fuel tank.
export function blow(ar, a, ox, oy, oz, dx, dy, dz, dt) {
  const w = WEAPONS[3];
  a.blowing = false;
  if (busy(a) || a.vehicle || a.overheat || a.fuel <= 0) return false;
  a.blowing = true; a.aim = [ox, oy, oz, dx, dy, dz];
  a.fuel = Math.max(0, a.fuel - dt);
  if (a.fuel <= 0) { a.overheat = true; ev(ar, 'overheat', { a }); }
  const h = Math.hypot(dx, dz) || 1;
  for (const b of ar.actors) {
    if (b === a || b.remote || b.sunk > 0 || b.vehicle) continue;
    const cx = b.p.x - ox, cy = b.p.y + (b.rag ? 0 : BODY) - oy, cz = b.p.z - oz, d = Math.hypot(cx, cy, cz);
    if (d > w.range || d < 0.01 || (cx * dx + cy * dy + cz * dz) / d < w.cone) continue;
    const f = 34 * (1 - (d / w.range) * 0.5) * dt;
    if (b.rag) { b.v.x += (dx / h) * f; b.v.z += (dz / h) * f; continue; }
    b.v.x += (dx / h) * f; b.v.z += (dz / h) * f;
    b.blowT += dt * 2;
    if (b.blowT > 1.3) { b.blowT = 0; knock(ar, b, dx, dz, 11, 4, 0.25, a); }
  }
  for (const q of ar.s.dyn) { // loose pucks go skittering
    const o = q.p * 4, cx = ar.s.ip[o] - ox, cz = ar.s.ip[o + 2] - oz, d = Math.hypot(cx, cz);
    if (d < w.range && d > 0.01 && (cx * dx + cz * dz) / (d * h) > w.cone) { q.vx += (dx / h) * 14 * dt; q.vz += (dz / h) * 14 * dt; }
  }
  return true;
}

function actorHit(b, x, y, z, r) { // capsule (standing) or sphere (ragdoll) vs a ball
  if (b.sunk > 0) return false;
  if (b.rag) return Math.hypot(b.p.x - x, b.p.y - y, b.p.z - z) < 0.6 + r;
  const cy = Math.max(b.p.y + 0.35, Math.min(b.p.y + 1.6, y));
  return Math.hypot(b.p.x - x, cy - y, b.p.z - z) < (b.vehicle ? 1.6 : 0.42) + r;
}

function explode(ar, sh) {
  ar.patches.push({ x: sh.x, z: sh.z, r: 4.5, t: 0, life: 12 });
  for (const b of ar.actors) {
    const dx = b.p.x - sh.x, dz = b.p.z - sh.z, d = Math.hypot(dx, dz);
    if (d < 2.4 && b.p.y < 1.5 + groundAt(ar.s, b.p.x, b.p.z)) knock(ar, b, dx || 1, dz, 7, 5, 0.15, sh.owner);
  }
  ev(ar, 'boom', { x: sh.x, z: sh.z });
}

function stepShots(ar, dt) {
  const s = ar.s;
  for (let i = ar.shots.length - 1; i >= 0; i--) {
    const sh = ar.shots[i];
    sh.t += dt; sh.vy -= sh.grav * dt;
    sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt; sh.spin += dt * 12;
    let done = sh.t > sh.life || Math.hypot(sh.x, sh.z) > LAKE_R + 20;
    for (const b of ar.actors) {
      if (done || b === sh.owner || !actorHit(b, sh.x, sh.y, sh.z, sh.r)) continue;
      const hx = sh.vx, hz = sh.vz;
      if (sh.kind === 'snowball') { shove(ar, b, hx, hz, 6, sh.owner); ev(ar, 'splat', { x: sh.x, y: sh.y, z: sh.z }); done = true; }
      else if (sh.kind === 'puck') { knock(ar, b, hx, hz, 15, 6, 0.4, sh.owner); ev(ar, 'slap', { x: sh.x, y: sh.y, z: sh.z }); done = true; }
      else if (sh.kind === 'grenade') { explode(ar, sh); done = true; }
      else if (sh.kind === 'trap') { sh.vx *= -0.3; sh.vz *= -0.3; }
    }
    const g = groundAt(s, sh.x, sh.z) + sh.r * 0.5;
    if (!done && sh.y <= g) {
      sh.y = g;
      if (sh.kind === 'snowball') { ev(ar, 'splat', { x: sh.x, y: g, z: sh.z }); done = true; }
      else if (sh.kind === 'grenade') { explode(ar, sh); done = true; }
      else if (sh.kind === 'trap') { ar.traps.push({ x: sh.x, z: sh.z, owner: sh.owner, arm: 0.7, t: 0 }); ev(ar, 'trapSet', { x: sh.x, z: sh.z }); done = true; }
      else { // a puck skims along the ice and can still take your legs out
        sh.vy = sh.vy < -2 ? -sh.vy * 0.3 : 0;
        const damp = Math.exp(-(g > 0.1 ? 5 : 0.8) * dt);
        sh.vx *= damp; sh.vz *= damp;
        if (Math.hypot(sh.vx, sh.vz) < 3) done = true;
      }
    }
    if (done) ar.shots.splice(i, 1);
  }
}

function stepTraps(ar, dt) {
  for (let i = ar.traps.length - 1; i >= 0; i--) {
    const tr = ar.traps[i];
    tr.t += dt; tr.arm -= dt;
    if (tr.arm > 0) continue;
    for (const b of ar.actors) {
      if (b === tr.owner || busy(b) || Math.hypot(b.p.x - tr.x, b.p.z - tr.z) > (b.vehicle ? 2 : 0.9)) continue;
      ar.traps.splice(i, 1);
      if (b.remote) break; // their game freezes them
      if (b.vehicle) { ev(ar, 'crush', { x: tr.x, z: tr.z }); break; }
      b.frozen = 3.2; b.v.x = b.v.z = 0; b.blowing = false; b.lastHitBy = tr.owner; b.lastHitT = ar.t;
      ev(ar, 'freeze', { a: b, by: tr.owner });
      break;
    }
  }
}

function stepRagdoll(ar, a, dt) {
  const s = ar.s, r = a.rag, p = a.p, v = a.v;
  a.vy -= 20 * dt;
  p.x += v.x * dt; p.y += a.vy * dt; p.z += v.z * dt;
  const d = Math.hypot(p.x, p.z), maxD = LAKE_R + 16;
  if (d > maxD) { p.x *= maxD / d; p.z *= maxD / d; const dot = (v.x * p.x + v.z * p.z) / maxD; v.x -= 1.6 * dot * p.x / maxD; v.z -= 1.6 * dot * p.z / maxD; }
  r.pitch += r.wp * dt; r.roll += r.wr * dt; r.yaw += r.wy * dt;
  const ground = groundAt(s, p.x, p.z), g = ground + LIE;
  r.impact = 0;
  if (p.y <= g) {
    p.y = g;
    if (a.vy < -3) { r.impact = -a.vy; a.vy *= -0.35; r.wp *= 0.6; r.wr += (Math.random() - 0.5) * 5; ev(ar, 'bounce', { a, speed: r.impact }); }
    else a.vy = 0;
    const fr = ground > 0.05 ? 4 : onPatch(ar, p.x, p.z) ? 0.12 : Math.hypot(p.x, p.z) > LAKE_R ? 3 : 0.45; // ice is slick
    const damp = Math.exp(-fr * dt);
    v.x *= damp; v.z *= damp;
    r.wp *= Math.exp(-6 * dt); r.wr *= Math.exp(-6 * dt); r.wy *= Math.exp(-1.2 * dt); // spins like a top as it slides
    r.pitch = wrap(r.pitch); r.roll = wrap(r.roll);
    const k = Math.min(1, dt * 8);
    r.pitch += ((r.pitch >= 0 ? 1 : -1) * Math.PI / 2 - r.pitch) * k;
    r.roll += (0 - r.roll) * k;
  }
  a.tp = r.pitch; a.tr = r.roll;
  r.t -= dt;
  if (r.t <= 0 && p.y <= g + 0.02 && Math.hypot(v.x, v.z) < 2) { // get up, dazed
    a.rag = null;
    a.yaw = r.yaw;
    a.tp = wrap(r.pitch); a.tr = wrap(r.roll);
    a.lift = p.y - (ground + BODY);
    p.y = ground; a.vy = 0; a.grounded = true;
    a.stars = 1.8; a.guard = 1.2;
    ev(ar, 'getup', { a });
  }
}

function fall(ar, a, z) { // through the ice
  if (a.remote) return;
  a.sunk = 2; a.rag = null; a.frozen = 0; a.blowing = false; a.tp = a.tr = 0; a.lift = 0;
  a.v.x = a.v.z = 0; a.vy = 0;
  a.p.x = z.x + (a.p.x - z.x) * 0.6; a.p.z = z.z + (a.p.z - z.z) * 0.6;
  a.bag.carried = Math.floor(a.bag.carried / 2); // the rest sink
  ev(ar, 'splash', { a, x: a.p.x, z: a.p.z });
}

function stepIce(ar, dt) {
  const s = ar.s;
  for (const z of s.thin) {
    if (z.broken > 0) {
      z.broken -= dt;
      if (z.broken <= 0) { z.stress = 0; ev(ar, 'refreeze', { z }); }
      else for (const a of ar.actors)
        if (!a.sunk && Math.hypot(a.p.x - z.x, a.p.z - z.z) < z.r * 0.85 && a.p.y - groundAt(s, a.p.x, a.p.z) < (a.rag ? LIE + 0.1 : 0.15)) fall(ar, a, z);
      continue;
    }
    let load = 0;
    for (const a of ar.actors)
      if (!a.sunk && Math.hypot(a.p.x - z.x, a.p.z - z.z) < z.r && a.p.y - groundAt(s, a.p.x, a.p.z) < (a.rag ? LIE + 0.1 : 0.15)) load += a.vehicle ? 3 : 1;
    const was = z.stress;
    z.stress = load ? z.stress + (load * dt) / 2.4 : Math.max(0, z.stress - dt * 0.12);
    if (Math.floor(z.stress * 3) > Math.floor(was * 3) && z.stress < 1) ev(ar, 'crack', { z, level: z.stress });
    if (z.stress >= 1) {
      z.broken = 22; z.stress = 1;
      ev(ar, 'break', { z, i: s.thin.indexOf(z), sunk: sinkPucks(s, z.x, z.z, z.r) });
      for (const a of ar.actors) if (!a.sunk && Math.hypot(a.p.x - z.x, a.p.z - z.z) < z.r && a.p.y < 1) fall(ar, a, z);
    }
  }
}

function stepVehicles(ar) { // anyone driving plows people out of the way
  for (const a of ar.actors) {
    const sp = Math.hypot(a.v.x, a.v.z);
    if (!a.vehicle || sp < 3 || a.sunk) continue;
    for (const b of ar.actors) {
      if (b === a || b.vehicle || busy(b) || b.guard > 0) continue;
      const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = Math.hypot(dx, dz);
      if (d > 2.3 || (dx * a.v.x + dz * a.v.z) / (d * sp || 1) < -0.2) continue;
      knock(ar, b, a.v.x / sp + dx / (d || 1) * 0.6, a.v.z / sp + dz / (d || 1) * 0.6, 5 + sp * 1.3, 6, 0.5, a);
      b.guard = 0.6;
      ev(ar, 'plow', { a, b });
    }
  }
}

// One simulation step. Events (hits, splashes, cracks...) collect in ar.events for sound and effects.
export function step(ar, dt) {
  ar.t += dt;
  ar.drops = ar.drops.filter(d => ar.t - d.t < 15);
  for (const a of ar.actors) {
    if (a.remote) continue;
    for (let i = 0; i < a.cool.length; i++) a.cool[i] = Math.max(0, a.cool[i] - dt);
    if (!a.blowing) { a.fuel = Math.min(WEAPONS[3].fuel, a.fuel + dt * 0.8); if (a.overheat && a.fuel > 1.5) a.overheat = false; }
    a.blowT = Math.max(0, a.blowT - dt);
    a.guard = Math.max(0, a.guard - dt); a.stars = Math.max(0, a.stars - dt); a.throwT = Math.max(0, a.throwT - dt);
    if (a.frozen > 0) { a.frozen -= dt; a.v.x = a.v.z = 0; if (a.frozen <= 0) { a.frozen = 0; ev(ar, 'thaw', { a }); } }
    if (a.sunk > 0) {
      a.sunk -= dt;
      a.p.y += (-2.4 - a.p.y) * Math.min(1, dt * 3);
      if (a.sunk <= 0) {
        a.sunk = 0; a.p.x = SPAWN.x + (Math.random() - 0.5) * 6; a.p.z = SPAWN.z; a.p.y = 0; a.vy = 0; a.grounded = true; a.guard = 2;
        ev(ar, 'respawn', { a });
      }
    } else if (a.rag) stepRagdoll(ar, a, dt);
    else {
      const k = Math.exp(-dt * 9);
      a.tp *= k; a.tr *= k; a.lift *= Math.exp(-dt * 8);
    }
  }
  stepShots(ar, dt);
  stepTraps(ar, dt);
  for (let i = ar.patches.length - 1; i >= 0; i--) if ((ar.patches[i].t += dt) > ar.patches[i].life) ar.patches.splice(i, 1);
  stepIce(ar, dt);
  stepVehicles(ar);
}

// Where to draw someone: body centre and tilt (the ragdoll tumbles around the body centre).
export function bodyPose(a) {
  return { x: a.p.x, y: a.rag ? a.p.y : a.p.y + BODY + a.lift, z: a.p.z, yaw: a.rag ? a.rag.yaw : a.yaw, pitch: a.tp, roll: a.tr };
}
