// Pure game state + actions. No three.js or DOM here, so a multiplayer server can run this file as-is.
// Every puck is its own entity: ip[p*4 .. p*4+3] = x, y, z, w (w = yaw + 10 * (rareType + 1) for rare finds).
export const N = 256;                 // spatial grid: N x N cells
export const CELL = 1;
export const SIZE = N * CELL;
export const LAKE_R = SIZE / 2 - 4;
export const TARGET = 1_000_000;
export const DEPOT = { x: 0, z: LAKE_R + 6, r: 9 };
export const PUCK_R = 0.17, PUCK_T = 0.065;
export const CH = 8, NC = N / CH;     // render chunk = CH x CH cells
export const HIDDEN = -100;           // y of a puck that has been hauled away

export const TOOLS = [
  { name: 'Hockey Stick', cost: 0, radius: 0.9, rate: 8, speed: 1, eye: 1.6, plow: 0.45 },
  { name: 'Shovel', cost: 120, radius: 1.3, rate: 20, speed: 1, eye: 1.6, plow: 0.5 },
  { name: 'Snowblower', cost: 2000, radius: 2, rate: 60, speed: 1, eye: 1.6, plow: 0.7 },
  { name: 'Zamboni', cost: 25000, radius: 3.2, rate: 180, speed: 1.4, eye: 2.02, plow: 1.5 },
  { name: 'Puck-Vacuum Truck', cost: 300000, radius: 5, rate: 700, speed: 1.6, eye: 2.55, plow: 2 },
];
export const MAX_CAP_LVL = 24, MAX_SPD_LVL = 14, MAX_PAY_LVL = 20;
export const capacity = lvl => Math.round(25 * 1.32 ** lvl);
export const capCost = lvl => Math.round(40 * 1.72 ** lvl);
export const speedOf = lvl => 7 + lvl;
export const speedCost = lvl => Math.round(60 * 2.0 ** lvl);
export const payOf = lvl => 1 + 0.3 * lvl; // $ per puck at the depot
export const payCost = lvl => Math.round(120 * 1.85 ** lvl);

export const RARES = [
  { name: 'Golden Puck', value: 500 },
  { name: 'Lost Ring', value: 250 },
  { name: 'Frozen Fish', value: 120 },
];

export function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function rng(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const cellX = i => (i + 0.5) * CELL - SIZE / 2; // world coord of a cell center
export const toCell = x => Math.floor((x + SIZE / 2) / CELL);
export const cellOf = (x, z) => { const i = toCell(x), j = toCell(z); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
export const colTop = (s, k) => { const st = s.stacks[k]; return st && st.length ? s.ip[st[st.length - 1] * 4 + 1] + PUCK_T / 2 : 0; };
export const groundAt = (s, x, z) => colTop(s, cellOf(x, z));
export const rareType = (s, p) => Math.floor(s.ip[p * 4 + 3] / 10) - 1;

function cellsNear(x, z, r) {
  const out = [], cr = Math.ceil(r / CELL) + 1, ci = toCell(x), cj = toCell(z);
  for (let j = cj - cr; j <= cj + cr; j++) for (let i = ci - cr; i <= ci + cr; i++)
    if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot(cellX(i) - x, cellX(j) - z) <= r + CELL * 0.6) out.push(j * N + i);
  return out;
}

// How many pucks each cell starts with: smooth noise scaled so the lake holds ~1M.
function densities(r) {
  const octaves = [[6, 1], [20, 0.5], [60, 0.25]].map(([g, a]) => ({ g, a, v: Float32Array.from({ length: (g + 1) ** 2 }, r) }));
  const sm = t => t * t * (3 - 2 * t), w = new Float32Array(N * N);
  let sum = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = cellX(i), z = cellX(j), d = Math.hypot(x, z);
    if (d > LAKE_R - 1) continue;
    let n = 0;
    for (const o of octaves) {
      const fx = (i / N) * o.g, fz = (j / N) * o.g, xi = Math.floor(fx), zi = Math.floor(fz), tx = sm(fx - xi), tz = sm(fz - zi);
      const at = (a, b) => o.v[b * (o.g + 1) + a];
      n += o.a * ((at(xi, zi) * (1 - tx) + at(xi + 1, zi) * tx) * (1 - tz) + (at(xi, zi + 1) * (1 - tx) + at(xi + 1, zi + 1) * tx) * tz);
    }
    const edge = Math.min(1, (LAKE_R - d) / 6);
    const nearDepot = Math.min(1, Math.max(0, (Math.hypot(x - DEPOT.x, z - DEPOT.z) - 20) / 15)); // clean patch by the depot
    w[j * N + i] = (n / 1.75) ** 5 * edge * nearDepot; // high power = tall heaps with clean channels between
    sum += w[j * N + i];
  }
  const cells = new Uint8Array(N * N);
  let k = TARGET / sum;
  for (let pass = 0; pass < 5; pass++) { // rescale until the 255 clamp still lands on ~1M
    let total = 0;
    for (let q = 0; q < cells.length; q++) total += cells[q] = Math.min(255, Math.round(w[q] * k));
    k *= TARGET / total;
  }
  return cells;
}

const R2 = 0.17 * 0.17 * 64; // puck radius squared, in 1/8-cell units
// Highest point of the 8x8 cell height grid under a puck at (lx, lz) in cell units; if set >= 0, raise it to set.
function heapTop(hm, lx, lz, set) {
  const px = lx * 8, pz = lz * 8, r = 0.17 * 8;
  const x0 = Math.max(0, (px - r) | 0), x1 = Math.min(7, (px + r) | 0), z0 = Math.max(0, (pz - r) | 0), z1 = Math.min(7, (pz + r) | 0);
  let top = 0;
  for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) {
    const dx = a + 0.5 - px, dz = b + 0.5 - pz;
    if (dx * dx + dz * dz <= R2) { if (set >= 0) hm[b * 8 + a] = set; else if (hm[b * 8 + a] > top) top = hm[b * 8 + a]; }
  }
  return top;
}

export function newGame(seed = 1337) {
  const r = rng(seed), cells = densities(r);
  const rare = new Map(); // cell -> [depth index, type]
  while (rare.size < 150) {
    const k = Math.floor(r() * cells.length);
    if (cells[k] >= 30 && !rare.has(k)) { const t = r(); rare.set(k, [Math.floor(r() * cells[k]), t < 0.15 ? 0 : t < 0.45 ? 1 : 2]); }
  }
  const n = cells.reduce((a, b) => a + b, 0), ip = new Float32Array(n * 4), chunkStart = new Int32Array(NC * NC + 1);
  const stacks = Array.from({ length: N * N }, () => []);
  // Each cell's pucks are dropped one by one at random spots onto an 8x8 height grid, so they land on whatever is
  // already there: a messy, overlapping heap, not rows. Then the cell is sorted by height so the stack top is the highest.
  const hm = new Float32Array(64), tmp = new Float32Array(256 * 4), ord = [];
  let p = 0;
  for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++) {
    chunkStart[cz * NC + cx] = p; // pucks are stored chunk by chunk so a chunk is one contiguous slice
    for (let j = cz * CH; j < cz * CH + CH; j++) for (let i = cx * CH; i < cx * CH + CH; i++) {
      const k = j * N + i, rk = rare.get(k), c = cells[k];
      hm.fill(0); ord.length = 0;
      for (let q = 0; q < c; q++) {
        const g = (p + q) * 3, h3 = hash(g + 2);
        let lx = 0, lz = 0, top = 1e9;
        for (let t = 0; t < 2; t++) { // try 2 spots, keep the lower: pucks slide into gaps instead of towering
          const cx2 = 0.03 + hash(g + t * 7) * 0.94, cz2 = 0.03 + hash(g + 1 + t * 7) * 0.94, h = heapTop(hm, cx2, cz2, -1);
          if (h < top) { top = h; lx = cx2; lz = cz2; }
        }
        const y = top + PUCK_T / 2 + (top > 0 ? h3 * 0.02 : 0);
        heapTop(hm, lx, lz, y + PUCK_T / 2);
        const o = q * 4;
        tmp[o] = cellX(i) - CELL / 2 + lx * CELL; tmp[o + 1] = y; tmp[o + 2] = cellX(j) - CELL / 2 + lz * CELL;
        tmp[o + 3] = h3 * 6.28 + (rk && rk[0] === q ? 10 * (rk[1] + 1) : 0);
        ord.push(q);
      }
      ord.sort((u, v) => tmp[u * 4 + 1] - tmp[v * 4 + 1]);
      for (const q of ord) { ip.set(tmp.subarray(q * 4, q * 4 + 4), p * 4); stacks[k].push(p++); }
    }
  }
  chunkStart[NC * NC] = n;
  return {
    seed, n, ip, stacks, chunkStart, left: n, thin: thinIce(seed, stacks), removed: new Uint8Array(n), moved: new Set(), dyn: [], dirty: new Set(),
    found: [], cash: 0, carried: 0, carriedFind: 0, tool: 0, capLvl: 0, spdLvl: 0, payLvl: 0, acc: 0,
  };
}

// Thin-ice zones sit in the bare channels between heaps (few pucks on them), away from the depot.
function thinIce(seed, stacks) {
  const r = rng(seed ^ 0x51ced), zones = [];
  for (let tries = 0; zones.length < 10 && tries < 600; tries++) {
    const a = r() * 6.283, d = 30 + r() * (LAKE_R - 45), x = Math.cos(a) * d, z = Math.sin(a) * d, rad = 2.6 + r() * 1.8;
    if (Math.hypot(x - DEPOT.x, z - DEPOT.z) < 35 || zones.some(o => Math.hypot(o.x - x, o.z - z) < o.r + rad + 14)) continue;
    let n = 0;
    for (const k of cellsNear(x, z, rad)) n += stacks[k].length;
    if (n > 30 + tries * 2) continue;
    zones.push({ x, z, r: rad, stress: 0, broken: 0 });
  }
  return zones;
}

function hide(s, p) {
  s.ip[p * 4 + 1] = HIDDEN; s.removed[p] = 1; s.left--; s.dirty.add(p);
}

// Scoop the top-most pucks around (x, z) into a's bag (the player's state, or a bot's bag: tool, capLvl, acc,
// carried, carriedFind). Returns their old positions (for fly-to-bag effects) and any rare finds.
export function scoop(s, x, z, dt, a = s, tool = a.tool) {
  const t = TOOLS[tool], cap = capacity(a.capLvl), list = cellsNear(x, z, t.radius), got = [], finds = [], ids = [];
  a.acc = Math.min(a.acc + t.rate * dt, t.rate * 0.25 + 1);
  while (a.acc >= 1 && a.carried < cap) {
    let best = -1, by = -1;
    for (const k of list) { const st = s.stacks[k]; if (st.length) { const y = s.ip[st[st.length - 1] * 4 + 1]; if (y > by) { by = y; best = k; } } }
    if (best < 0) break;
    const p = s.stacks[best].pop(), o = p * 4;
    got.push(s.ip[o], s.ip[o + 1], s.ip[o + 2]);
    hide(s, p); ids.push(p); a.carried++; a.acc--;
    const type = rareType(s, p);
    if (type >= 0) { if (a === s) s.found.push(p); a.carriedFind += RARES[type].value; finds.push(RARES[type]); }
  }
  return { got, finds, ids };
}

// Online: someone else took puck p. Pull it out of whatever stack (or flight) it's in.
export function takePuck(s, p) {
  if (s.removed[p]) return false;
  const k = cellOf(s.ip[p * 4], s.ip[p * 4 + 2]), st = k >= 0 ? s.stacks[k] : null, i = st ? st.indexOf(p) : -1;
  if (i >= 0) st.splice(i, 1);
  else { const q = s.dyn.findIndex(d => d.p === p); if (q >= 0) s.dyn.splice(q, 1); }
  hide(s, p);
  return true;
}

// A removed puck comes back as a loose one (a spill, here or from someone else's game).
export function respawnPuck(s, p, x, y, z, vx, vy, vz, spin) {
  if (!s.removed[p]) return false;
  const o = p * 4;
  s.removed[p] = 0; s.left++;
  s.ip[o] = x; s.ip[o + 1] = y; s.ip[o + 2] = z; s.ip[o + 3] = Math.abs(spin * 7) % 6.28;
  s.dyn.push({ p, vx, vy, vz, spin });
  s.moved.add(p); s.dirty.add(p);
  return true;
}

// Knocked-over players spill pucks: removed (non-rare) pucks come back as loose pucks flying out from (x, y, z).
// They are taken from the nearest chunks so most stay close to home (the renderer handles the rest as strays).
export function dropPucks(s, x, y, z, n, vx = 0, vz = 0) {
  const out = [], ci = Math.floor((x + SIZE / 2) / (CH * CELL)), cj = Math.floor((z + SIZE / 2) / (CH * CELL));
  for (let ring = 0; ring < NC && out.length < n; ring++)
    for (let j = cj - ring; j <= cj + ring && out.length < n; j++) for (let i = ci - ring; i <= ci + ring && out.length < n; i++) {
      if (i < 0 || j < 0 || i >= NC || j >= NC || (Math.abs(i - ci) !== ring && Math.abs(j - cj) !== ring)) continue;
      const c = j * NC + i;
      for (let p = s.chunkStart[c]; p < s.chunkStart[c + 1] && out.length < n; p++) if (s.removed[p] && rareType(s, p) < 0) out.push(p);
    }
  const r = Math.max(0, Math.min(LAKE_R - 1, Math.hypot(x, z))), f = r / (Math.hypot(x, z) || 1);
  return out.map(p => { // [p, x, y, z, vx, vy, vz, spin]: enough for other players to spawn the same puck
    const a = Math.random() * 6.283, sp = 1.5 + Math.random() * 3.5;
    const rec = [p, x * f, y, z * f, vx + Math.cos(a) * sp, 2 + Math.random() * 3.5, vz + Math.sin(a) * sp, (Math.random() - 0.5) * 30];
    respawnPuck(s, ...rec);
    return rec;
  });
}

// Thin ice gave way: everything piled on it sinks (it counts as cleaned, nobody gets paid).
export function sinkPucks(s, x, z, r) {
  const n = [];
  for (const k of cellsNear(x, z, r)) {
    const st = s.stacks[k];
    while (st.length) { const p = st.pop(); if (Math.hypot(s.ip[p * 4] - x, s.ip[p * 4 + 2] - z) > r) { st.push(p); break; } hide(s, p); n.push(p); }
  }
  return n;
}

// Pucks above the feet of someone moving at (vx, vz) get knocked loose and go flying/sliding.
export function kickAround(s, x, z, feetY, vx, vz, r) {
  let n = 0;
  const sp = Math.hypot(vx, vz);
  for (const k of cellsNear(x, z, r)) {
    const st = s.stacks[k];
    while (st.length && n < 25 && s.dyn.length < 400) {
      const p = st[st.length - 1], o = p * 4, dx = s.ip[o] - x, dz = s.ip[o + 2] - z, d = Math.hypot(dx, dz) || 1;
      if (s.ip[o + 1] + PUCK_T / 2 < feetY + 0.05 || d > r + PUCK_R) break; // we stand on these ones
      st.pop();
      s.dyn.push({ p, vx: vx * 0.9 + (dx / d) * sp * 0.6 + (hash(p) - 0.5) * 2, vy: 1.5 + hash(p + 1) * 3 * Math.min(1, sp / 6), vz: vz * 0.9 + (dz / d) * sp * 0.6 + (hash(p + 2) - 0.5) * 2, spin: (hash(p + 3) - 0.5) * 30 });
      n++;
    }
  }
  return n;
}

// Loose pucks: gravity, a small bounce, long slides on bare ice. They rejoin a stack when they stop.
export function stepDynamic(s, dt) {
  const ip = s.ip;
  for (let q = s.dyn.length - 1; q >= 0; q--) {
    const d = s.dyn[q], o = d.p * 4;
    d.vy -= 20 * dt;
    ip[o] += d.vx * dt; ip[o + 1] += d.vy * dt; ip[o + 2] += d.vz * dt;
    const w = ip[o + 3], base = Math.floor(w / 10) * 10;
    ip[o + 3] = base + (((w - base + d.spin * dt) % 6.283) + 6.283) % 6.283;
    const r = Math.hypot(ip[o], ip[o + 2]);
    if (r > LAKE_R - 0.3) { // bounce off the snowbank
      const nx = ip[o] / r, nz = ip[o + 2] / r, dot = d.vx * nx + d.vz * nz;
      if (dot > 0) { d.vx -= 1.6 * dot * nx; d.vz -= 1.6 * dot * nz; }
      ip[o] = nx * (LAKE_R - 0.3); ip[o + 2] = nz * (LAKE_R - 0.3);
    }
    const top = groundAt(s, ip[o], ip[o + 2]), g = top + PUCK_T / 2;
    if (ip[o + 1] <= g) {
      ip[o + 1] = g;
      d.vy = d.vy < -3 ? d.vy * -0.3 : 0;
      const damp = Math.exp(-(top > 0 ? 6 : 0.5) * dt); // ice is slick
      d.vx *= damp; d.vz *= damp; d.spin *= damp;
      if (!d.vy && Math.hypot(d.vx, d.vz) < 0.2) {
        s.stacks[cellOf(ip[o], ip[o + 2])].push(d.p);
        s.moved.add(d.p);
        s.dyn.splice(q, 1);
      }
    }
    s.dirty.add(d.p);
  }
}

export const atDepot = (x, z) => Math.hypot(x - DEPOT.x, z - DEPOT.z) < DEPOT.r;

export function deliver(s) {
  const got = s.carried + s.carriedFind;
  const paid = Math.round(s.carried * payOf(s.payLvl)) + s.carriedFind;
  s.cash += paid; s.carried = 0; s.carriedFind = 0;
  return paid;
}

export function upgradeCost(s, what) {
  if (what === 'tool') return s.tool + 1 < TOOLS.length ? TOOLS[s.tool + 1].cost : null;
  if (what === 'cap') return s.capLvl < MAX_CAP_LVL ? capCost(s.capLvl) : null;
  if (what === 'speed') return s.spdLvl < MAX_SPD_LVL ? speedCost(s.spdLvl) : null;
  if (what === 'pay') return s.payLvl < MAX_PAY_LVL ? payCost(s.payLvl) : null;
  return null;
}

export function buy(s, what) {
  const cost = upgradeCost(s, what);
  if (cost == null || s.cash < cost) return false;
  s.cash -= cost;
  if (what === 'tool') s.tool++; else if (what === 'cap') s.capLvl++; else if (what === 'pay') s.payLvl++; else s.spdLvl++;
  return true;
}

const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// Save = seed + which pucks are gone + where moved pucks ended up. Everything else regenerates from the seed.
export function save(s) {
  const bits = new Uint8Array(Math.ceil(s.n / 8));
  for (let p = 0; p < s.n; p++) if (s.removed[p]) bits[p >> 3] |= 1 << (p & 7);
  const mv = [...new Set([...s.moved, ...s.dyn.map(d => d.p)])].filter(p => !s.removed[p]);
  const f = new Float32Array(mv.length * 4);
  mv.forEach((p, q) => { f[q * 4] = p; f[q * 4 + 1] = s.ip[p * 4]; f[q * 4 + 2] = s.ip[p * 4 + 1]; f[q * 4 + 3] = s.ip[p * 4 + 2]; });
  return JSON.stringify({ v: 2, seed: s.seed, removed: b64(bits), moved: b64(new Uint8Array(f.buffer)), cash: s.cash, carried: s.carried, carriedFind: s.carriedFind, tool: s.tool, capLvl: s.capLvl, spdLvl: s.spdLvl, payLvl: s.payLvl, found: s.found });
}

export function load(str) {
  try {
    const d = JSON.parse(str);
    if (d?.v !== 2) return null;
    const s = newGame(d.seed | 0), bits = d.removed ? unb64(d.removed) : new Uint8Array(Math.ceil(s.n / 8)), mvb = d.moved ? unb64(d.moved) : new Uint8Array(0);
    if (bits.length !== Math.ceil(s.n / 8) || mvb.length % 16) return null;
    for (let p = 0; p < s.n; p++) if (bits[p >> 3] & (1 << (p & 7))) { s.removed[p] = 1; s.ip[p * 4 + 1] = HIDDEN; s.left--; }
    const f = new Float32Array(mvb.buffer), moved = [];
    for (let q = 0; q < f.length; q += 4) {
      const p = f[q];
      if (!Number.isInteger(p) || p < 0 || p >= s.n || s.removed[p] || s.moved.has(p) || cellOf(f[q + 1], f[q + 3]) < 0) continue;
      s.moved.add(p); s.ip[p * 4] = f[q + 1]; s.ip[p * 4 + 2] = f[q + 3]; moved.push([f[q + 2], p]);
    }
    for (const st of s.stacks) st.length = 0; // rebuild stacks: unmoved pucks in index order are already bottom-to-top
    for (let p = 0; p < s.n; p++) if (!s.removed[p] && !s.moved.has(p)) s.stacks[cellOf(s.ip[p * 4], s.ip[p * 4 + 2])].push(p);
    for (const [, p] of moved.sort((a, b) => a[0] - b[0])) {
      const k = cellOf(s.ip[p * 4], s.ip[p * 4 + 2]);
      s.ip[p * 4 + 1] = colTop(s, k) + PUCK_T / 2;
      s.stacks[k].push(p);
    }
    applyEcon(s, d);
    s.carried = num(d.carried, 1e9); s.carriedFind = num(d.carriedFind, 1e9);
    s.found = Array.isArray(d.found) ? d.found.filter(n => Number.isInteger(n)) : [];
    return s;
  } catch { return null; }
}

const num = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
const ECON = ['cash', 'tool', 'capLvl', 'spdLvl', 'payLvl'];
// Money and upgrades from a save string (or object) onto a game state.
export function applyEcon(s, d) {
  if (typeof d === 'string') try { d = JSON.parse(d); } catch { return; }
  if (!d) return;
  s.cash = num(d.cash, 1e12);
  s.tool = num(d.tool, TOOLS.length - 1) | 0; s.capLvl = num(d.capLvl, MAX_CAP_LVL) | 0; s.spdLvl = num(d.spdLvl, MAX_SPD_LVL) | 0; s.payLvl = num(d.payLvl, MAX_PAY_LVL) | 0;
}
// Write s's money and upgrades into an existing save string, leaving its lake alone (no save yet = a fresh lake).
export function saveEcon(prev, s) {
  let d = null;
  try { d = JSON.parse(prev); } catch {}
  if (d?.v !== 2) d = { v: 2, seed: 1337 };
  for (const k of ECON) d[k] = s[k];
  return JSON.stringify(d);
}

// Online: the room says these pucks are gone (bit p set). Fresh state only: rebuilds the stacks.
export function applyRemoved(s, bits) {
  for (let p = 0; p < s.n; p++) if (bits[p >> 3] & (1 << (p & 7)) && !s.removed[p]) takePuck(s, p);
}
