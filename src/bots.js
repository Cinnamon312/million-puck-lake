// Practice bots: they scoop pucks and haul them to the depot like you, take revenge when hit, mug anyone carrying
// a fat bag, race to grab spilled pucks, leave snowman traps around piles and run from cracking ice.
// Pure JS (no three.js), so a multiplayer server can run them too.
import { scoop, atDepot, capacity, cellOf, DEPOT, LAKE_R } from './state.js';
import { makeActor, move, fire, blow, WEAPONS, canAct } from './combat.js';

export const BOTS = [
  { name: 'Frosty Fern', color: '#3FA34D' },
  { name: 'Biscuit', color: '#8E5BD0' },
  { name: 'Captain Slush', color: '#E8B526' },
  { name: 'Mitts McGee', color: '#2BB3A8' },
];
const RANGE = { snowball: [7, 16], puck: [9, 22], blower: [2.5, 7], grenade: [7, 15], trap: [0, 5] };

export function makeBot(def, i) {
  const p = { x: DEPOT.x + (i - 1.5) * 5, y: 0, z: DEPOT.z - 16 };
  const b = makeActor('bot' + i, def.name, { tool: 1, capLvl: 3, acc: 0, carried: 0, carriedFind: 0 }, p, { x: 0, y: 0, z: 0 });
  Object.assign(b, { color: def.color, isBot: true, plow: 0.5, score: 0 });
  b.brain = { mode: 'gather', tx: p.x, tz: p.z - 20, think: i * 0.2, target: null, slot: 1, until: 0, burst: 0, pause: 0, strafe: i % 2 ? 1 : -1,
    aggro: 0.3 + 0.1 * i, stuck: 0, trapT: 8 + i * 5 };
  return b;
}

const dist = (a, b) => Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
const pileAt = (s, x, z) => { const k = cellOf(x, z); return k < 0 ? 0 : s.stacks[k].length; };

function startFight(ar, b, t) {
  const br = b.brain, d = dist(b, t);
  br.mode = 'fight'; br.target = t; br.until = ar.t + 7 + Math.random() * 4; br.burst = 0; br.pause = 0.4;
  br.slot = d < 6 ? (Math.random() < 0.5 ? 3 : 1) : d > 14 ? (Math.random() < 0.5 ? 2 : 4) : [1, 1, 2, 4][Math.floor(Math.random() * 4)];
}

function pickPile(ar, b) {
  const s = ar.s, br = b.brain;
  let best = null, score = -1e9;
  for (let k = 0; k < 16; k++) {
    const a = Math.random() * 6.283, r = 4 + Math.random() * 35;
    const x = b.p.x + Math.cos(a) * r, z = b.p.z + Math.sin(a) * r;
    if (Math.hypot(x, z) > LAKE_R - 3 || s.thin.some(t => Math.hypot(t.x - x, t.z - z) < t.r + 1)) continue;
    const n = pileAt(s, x, z), sc = Math.min(n, 60) - r * 0.4;
    if (n > 2 && sc > score) { score = sc; best = [x, z]; }
  }
  if (!best) { const a = Math.random() * 6.283; best = [Math.cos(a) * LAKE_R * 0.5, Math.sin(a) * LAKE_R * 0.5]; }
  [br.tx, br.tz] = best;
}

function think(ar, b) {
  const br = b.brain, s = ar.s, now = ar.t;
  if (b.bag.carried >= capacity(b.bag.capLvl)) { br.mode = 'deliver'; br.target = null; return; }
  if (br.mode === 'deliver' && b.bag.carried > 0) return;
  const foe = b.lastHitBy;
  if (foe && foe !== b && now - b.lastHitT < 10 && canAct(foe) && !foe.vehicle && dist(b, foe) < 35 && br.target !== foe) { startFight(ar, b, foe); return; }
  if (br.mode === 'fight') {
    const t = br.target;
    if (t && t.rag) { br.mode = 'steal'; br.tx = t.p.x; br.tz = t.p.z; br.until = now + 5; br.target = null; return; } // got 'em: grab the spill
    if (t && now < br.until && canAct(t) && !t.vehicle && dist(b, t) < 40) return;
    br.mode = 'gather'; br.target = null;
  }
  const drop = ar.drops.find(d => Math.hypot(d.x - b.p.x, d.z - b.p.z) < 30 && now - d.t < 8);
  if (drop && br.mode !== 'steal') { br.mode = 'steal'; br.tx = drop.x; br.tz = drop.z; br.until = now + 5; return; }
  if (br.mode === 'steal' && now < br.until) return;
  for (const o of ar.actors)
    if (o !== b && canAct(o) && !o.vehicle && o.bag.carried > 15 && dist(b, o) < 22 && Math.random() < br.aggro * 0.08) { startFight(ar, b, o); return; }
  if (br.mode === 'gather' && pileAt(s, br.tx, br.tz) > 0) return;
  br.mode = 'gather';
  pickPile(ar, b);
}

// aim a ballistic shot at where t will be, with some human-ish error
function aim(b, t, w) {
  const ox = b.p.x, oy = b.p.y + 1.35, oz = b.p.z;
  const d0 = dist(b, t), flight = d0 / w.speed, err = d0 * 0.07;
  const ex = t.p.x + t.v.x * flight + (Math.random() - 0.5) * err, ez = t.p.z + t.v.z * flight + (Math.random() - 0.5) * err;
  const ty = t.rag ? t.p.y : t.p.y + 1.0;
  const dx = ex - ox, dz = ez - oz, h = Math.hypot(dx, dz) || 1, tf = h / w.speed;
  const vy = (ty - oy + 0.5 * w.grav * tf * tf) / tf, len = Math.hypot(w.speed, vy);
  const dir = [(dx / h) * w.speed / len, vy / len, (dz / h) * w.speed / len];
  return [ox + dir[0] * 0.6, oy, oz + dir[2] * 0.6, ...dir];
}

// Returns what the renderer needs: is it scooping / aiming, and with which slot.
export function stepBot(ar, b, dt) {
  const s = ar.s, br = b.brain, p = b.p, out = { scooping: false, aiming: false, slot: 0 };
  b.blowing = false;
  if (!canAct(b)) { br.think = Math.min(br.think, 0.2); return out; }
  if ((br.think -= dt) <= 0) { br.think = 0.45 + Math.random() * 0.3; think(ar, b); }
  let tx = br.tx, tz = br.tz, mx = 0, mz = 0, spd = 7.5;
  if (br.mode === 'deliver') { tx = DEPOT.x; tz = DEPOT.z; }
  if (br.mode === 'fight' && br.target) {
    const t = br.target, w = WEAPONS[br.slot], [lo, hi] = RANGE[w.id];
    const dx = t.p.x - p.x, dz = t.p.z - p.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const radial = d > hi ? 1 : d < lo ? -1 : 0;
    mx = ux * radial - uz * br.strafe * 0.55; mz = uz * radial + ux * br.strafe * 0.55;
    b.yaw = Math.atan2(-dx, -dz);
    out.aiming = true; out.slot = br.slot;
    if (Math.random() < dt * 0.4) br.strafe *= -1;
    br.pause -= dt;
    if (d < hi * 1.15 && br.pause <= 0) {
      const a = aim(b, t, w.speed ? w : { speed: 20, grav: 0 });
      if (w.id === 'blower') {
        if (d < hi) blow(ar, b, a[0], a[1], a[2], ux, 0.05, uz, dt);
        if ((br.burst += dt) > 1.6 || b.overheat) { br.slot = 1; br.burst = 0; br.pause = 0.6; }
      } else if (fire(ar, b, br.slot, ...a)) {
        br.burst++;
        if (w.id === 'snowball' && br.burst >= 5) { br.burst = 0; br.pause = 1.2; }
        if (w.id === 'puck') br.pause = 0.6 + Math.random() * 0.8;
        if (w.id === 'grenade') { br.slot = Math.random() < 0.5 ? 1 : 2; br.pause = 0.8; }
      }
    }
  } else {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    const stop = br.mode === 'gather' || br.mode === 'steal' ? 0.9 : 1;
    if (d > stop) { mx = dx / d; mz = dz / d; }
    if (br.mode !== 'deliver' && d < 2.2) {
      out.scooping = true;
      const { got } = scoop(s, tx, tz, dt, b.bag);
      if (!got.length && b.bag.acc >= 1 && br.mode === 'gather') br.think = 0; // pile's gone: find another
      if (br.mode === 'gather' && (br.trapT -= dt) <= 0 && b.cool[5] <= 0) { // leave a little present by the pile
        br.trapT = 18 + Math.random() * 20;
        fire(ar, b, 5, p.x, p.y + 1, p.z, -mx * 0.3 || 0.2, 0.4, -mz * 0.3 || 0.2);
      }
    }
    if (br.mode === 'deliver' && atDepot(p.x, p.z)) {
      b.score += b.bag.carried; b.bag.carried = 0; b.bag.carriedFind = 0; br.mode = 'gather'; br.think = 0;
      ar.events.push({ type: 'botDeliver', a: b });
    }
  }
  for (const z of s.thin) { // steer clear of open holes and ice that's already cracking
    if (!z.broken && z.stress < 0.3) continue;
    const ax = p.x - z.x, az = p.z - z.z, d = Math.hypot(ax, az) || 1;
    if (d < z.r + 3) { mx += (ax / d) * 1.5; mz += (az / d) * 1.5; }
  }
  const l = Math.hypot(mx, mz);
  if (l > 1) { mx /= l; mz /= l; }
  const sp = Math.hypot(b.v.x, b.v.z);
  br.stuck = l > 0.5 && sp < 0.6 ? br.stuck + dt : 0;
  move(ar, b, mx, mz, spd, br.stuck > 0.8, dt);
  if (!out.aiming && sp > 0.5) b.yaw += Math.atan2(Math.sin(Math.atan2(-b.v.x, -b.v.z) - b.yaw), Math.cos(Math.atan2(-b.v.x, -b.v.z) - b.yaw)) * Math.min(1, dt * 8);
  return out;
}
