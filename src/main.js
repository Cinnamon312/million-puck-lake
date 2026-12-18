import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import './style.css';
import { newGame, load, save, saveEcon, scoop, stepDynamic, deliver, buy, atDepot, groundAt, capacity, speedOf, TOOLS, DEPOT } from './state.js';
import { makeArena, makeActor, step as stepCombat, move, fire, blow, bodyPose, canAct, WEAPONS } from './combat.js';
import { makeBot, stepBot, BOTS } from './bots.js';
import { buildWorld, makeViewmodel, SUN_DIR } from './scene.js';
import { createPucks, createIce } from './lake.js';
import { createFx, weaponOnly, GRIP, PALM } from './fx.js';
import { createUI } from './ui.js';
import { makeCharacter } from './character.js';
import * as sfx from './audio.js';
import { openSession, createRoom } from './online.js';

const SAVE_KEY = 'mpl-save-v2', Q_KEY = 'mpl-quality', BOTS_KEY = 'mpl-bots';
// view = how far pucks are drawn (fog ends there too), lod = radius of detailed pucks
const QUALITY = {
  low: { scale: 0.6, view: 45, lod: 10, flyers: 16, shadows: false, snow: 0, trees: 70 },
  medium: { scale: 0.85, view: 80, lod: 16, flyers: 32, shadows: false, snow: 1000, trees: 150 },
  high: { scale: 1, view: 120, lod: 26, flyers: 48, shadows: true, snow: 2200, trees: 240 },
};

function detectQuality() {
  const gl = document.createElement('canvas').getContext('webgl2');
  const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
  const weak = /intel|mali|adreno|powervr|swiftshader|llvmpipe|microsoft basic/i.test(gpu) || (navigator.hardwareConcurrency || 4) <= 4;
  return weak ? 'low' : 'medium'; // never auto-pick High
}
const qName = QUALITY[localStorage.getItem(Q_KEY)] ? localStorage.getItem(Q_KEY) : detectQuality();
const Q = QUALITY[qName];

// --- models (Blender-built GLBs in public/models); a missing one falls back to a simple shape ---
const loader = new GLTFLoader(), MODEL_URL = import.meta.env.BASE_URL + 'models/';
const getModel = id => loader.loadAsync(MODEL_URL + id + '.glb').then(g => g.scene, () => (console.warn('missing model', id), null));
// one geometry with the materials' colours baked into vertex colours, for instancing
function bake(root, centerY) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld), c = new THREE.Color().copy(o.material.color), n = g.attributes.position.count;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => c.toArray()[i % 3]), 3));
    parts.push(g.index ? g : g.toNonIndexed());
  });
  const merged = mergeGeometries(parts);
  if (centerY) { merged.computeBoundingBox(); const b = merged.boundingBox; merged.translate(0, -(b.min.y + b.max.y) / 2, 0); } // pucks: ip.y is the centre
  return merged;
}
const ids = ['puck_hockey', 'puck_hockey_lod1', 'pine_snowy', 'depot_zamboni', 'zamboni_classic', 'vm_hockey_stick', 'vm_shovel', 'vm_snowblower', 'zamboni_classic', 'truck_puck_vacuum',
  ...WEAPONS.slice(1).map(w => w.model)];
const modelsReady = Promise.all([Promise.all(ids.map(getModel)), getModel('player_winter')]);
// title menu: solo on your own lake, or an online room (its lake, your money and upgrades)
const session = await openSession(localStorage.getItem(SAVE_KEY), () => load(localStorage.getItem(SAVE_KEY)) || newGame(1337));
const [loaded, playerModel] = await modelsReady;
const eyes = await fetch(MODEL_URL + 'eyes.json').then(r => r.json(), () => ({}));
ids.slice(8, 10).forEach((id, k) => { if (eyes[id]) TOOLS[3 + k].eye = eyes[id][1]; }); // vehicles: camera height = the seat eye built into the model
const models = {
  puckNear: bake(loaded[0], true), puckFar: bake(loaded[1], true), pine: loaded[2], depot: loaded[3], zamboni: loaded[4],
  tools: loaded.slice(5, 10), toolIds: ids.slice(5, 10), weapons: [null, ...loaded.slice(10)], eyes,
};

const state = session.state, online = session.room;

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * Q.scale);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = Q.shadows;
renderer.autoClear = false;
document.body.prepend(renderer.domElement);
document.querySelector('.loading')?.remove();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 1200);
camera.rotation.order = 'YXZ';
const world = buildWorld(scene, Q, models);
createIce(scene, SUN_DIR);
const pucks = createPucks(scene, state, Q, models);

// viewmodel pass: the tool lives in its own scene (same camera) and is drawn after clearing depth, so it never clips
const vmScene = new THREE.Scene();
vmScene.add(camera, new THREE.HemisphereLight(0xc4d4ff, 0x8c7c9c, 1.6));
const vmSun = new THREE.DirectionalLight(0xffc49a, 2.6);
vmSun.position.copy(SUN_DIR);
vmScene.add(vmSun);
const vm = makeViewmodel(camera, models);

// --- the arena: you, the practice bots, weapons, ragdolls, thin ice ---
const pos = new THREE.Vector3(DEPOT.x, 0, DEPOT.z - 9), vel = new THREE.Vector3();
const ar = makeArena(state), you = makeActor('you', 'You', state, pos, vel);
const bots = online || localStorage.getItem(BOTS_KEY) === 'off' ? [] : BOTS.map(makeBot);
ar.noSpill = online?.mode === 'coop'; // co-op: hits are pranks, nobody loses pucks
ar.actors.push(you, ...bots);
const fx = createFx(scene, Q, models, ar);
// what a character holds: the viewmodel with its arms hidden; grip = where the right hand goes, in model space
const heldSet = () => WEAPONS.map((w, i) => {
  if (!w || !models.weapons[i]) return null;
  const e = models.eyes[w.model] || [0, 1.6, 0], h = i >= 4 ? PALM : GRIP;
  return { model: weaponOnly(models.weapons[i]), grip: [e[0] + h[0], e[1] + h[1], e[2] + h[2]] };
});
const me = playerModel && makeCharacter(playerModel);
const meT = me && fx.track(you, me, { weapons: heldSet() });
if (playerModel) for (const b of bots) fx.track(b, makeCharacter(playerModel, b.color), { plate: true, weapons: heldSet() });
const attendant = playerModel && makeCharacter(playerModel, '#C8372D');
if (attendant) { attendant.body.position.set(DEPOT.x - 6.5, 0.9, DEPOT.z + 5); scene.add(attendant.body); }

// vehicles: the depot's public Zamboni (anyone can drive it to plow people; it can't scoop) and your own, once bought
const vehicleMesh = tool => { const m = (tool === 3 && models.zamboni ? models.zamboni : models.tools[tool])?.clone() || new THREE.Group(); scene.add(m); return m; };
function placeVehicle(mesh, tool, x, y, z, yaw) { // x, z = the driver's seat; y = null sits it on the ice
  const e = models.eyes[tool === 3 ? 'zamboni_classic' : models.toolIds[tool]] || [0, 0, 0], c = Math.cos(yaw), s = Math.sin(yaw);
  mesh.position.set(x - (e[0] * c + e[2] * s), y ?? groundAt(state, x, z), z - (-e[0] * s + e[2] * c));
  mesh.rotation.y = yaw;
}
const pub = { tool: 3, pub: true, x: DEPOT.x + 9, z: DEPOT.z + 7, yaw: -0.6, mesh: vehicleMesh(3) };
let own = null;
function buyVehicle() {
  if (state.tool < 3) return;
  if (own) scene.remove(own.mesh);
  own = { tool: state.tool, pub: false, x: pos.x, z: pos.z, yaw: 0, mesh: vehicleMesh(state.tool) };
  you.vehicle = own;
}
buyVehicle(); // owners start the session in their vehicle

let persist = true, slot = 0, third = false;
const VM_OFF = [null, ...[0, 0, 0].map(() => [0.03, -0.06, -0.3]), [0.06, -0.08, -0.34], [0.06, -0.08, -0.34]]; // weapon viewmodel push-out, camera space
const toolIdx = () => (you.vehicle ? you.vehicle.tool : Math.min(state.tool, 2));
function refreshHand() {
  if (you.vehicle) slot = 0;
  if (slot === 0) vm.setTool(toolIdx());
  else vm.setWeapon({ slot, model: WEAPONS[slot].model, throwable: slot >= 4, offset: VM_OFF[slot] });
  ui.setHotbar([TOOLS[toolIdx()].name, ...WEAPONS.slice(1).map(w => w.name)]);
}
function setSlot(i) {
  if (i === 'next') i = (slot + 1) % WEAPONS.length;
  if (you.vehicle && i) { ui.toast('Hop out (E) to use weapons'); return; }
  slot = i; refreshHand();
}
function toggleVehicle() {
  if (!canAct(you)) return;
  if (you.vehicle) { // hop out on the left and leave it parked
    const v = you.vehicle;
    v.x = pos.x; v.z = pos.z; v.yaw = yaw;
    you.vehicle = null;
    if (v.pub) room?.pub(false, v);
    pos.x -= Math.cos(yaw) * 2.6; pos.z += Math.sin(yaw) * 2.6; pos.y = groundAt(state, pos.x, pos.z);
    vel.set(0, 0, 0);
  } else {
    const v = [own, pub].find(v => v && Math.hypot(v.x - pos.x, v.z - pos.z) < 4.5);
    if (!v) return;
    if (v.pub && room?.pubBusy()) { ui.toast('Someone else is driving the depot Zamboni'); return; }
    if (v.pub) room?.pub(true);
    you.vehicle = v; pos.x = v.x; pos.z = v.z; yaw = v.yaw; vel.set(0, 0, 0);
    if (v.pub) ui.toast('Borrowed Zamboni: plow people! (it can\'t scoop)');
  }
  refreshHand();
}

const doSave = () => persist && localStorage.setItem(SAVE_KEY, online ? saveEcon(localStorage.getItem(SAVE_KEY), state) : save(state));
const ui = createUI(state, {
  quality: qName,
  online: !!online,
  onLeave: () => { doSave(); room.leave(); },
  onBuy: id => {
    if (!buy(state, id)) return;
    sfx.buySound();
    if (id === 'tool') { if (state.tool >= 3) buyVehicle(); refreshHand(); ui.toast(`New tool: ${TOOLS[state.tool].name}!`, 'gold big'); }
    doSave();
  },
  onSlot: setSlot,
  bots: bots.length > 0,
  onBots: on => { localStorage.setItem(BOTS_KEY, on ? 'on' : 'off'); doSave(); location.reload(); },
  onQuality: q => { localStorage.setItem(Q_KEY, q); doSave(); location.reload(); }, // renderer settings apply cleanly on reload
  onReset: () => { persist = false; localStorage.removeItem(SAVE_KEY); location.reload(); },
});
refreshHand();
const room = online && createRoom({
  room: online, state, ar, you, fx, ui, sfx, pub, vehicleMesh, placeVehicle, heldSet,
  makeChar: color => playerModel && makeCharacter(playerModel, color), getMe: () => ({ own }),
  kickOutOfPub: () => { if (you.vehicle === pub) { you.vehicle = null; pos.x -= 2.6; vel.set(0, 0, 0); refreshHand(); ui.toast('Someone beat you to the Zamboni'); } },
});

// --- input ---
const keys = new Set(), cv = renderer.domElement;
let yaw = 0, pitch = -0.25, trigger = false;
addEventListener('keydown', e => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyB') ui.toggleShop();
  if (e.code === 'KeyV' && me) third = !third;
  if (e.code === 'KeyE') toggleVehicle();
  if (/^Digit[1-6]$/.test(e.code)) setSlot(+e.code[5] - 1);
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); trigger = false; });
addEventListener('wheel', e => { if (!ui.shopOpen() && !you.vehicle) setSlot((slot + (e.deltaY > 0 ? 1 : WEAPONS.length - 1)) % WEAPONS.length); }, { passive: true });
// Mouse look uses pointer lock. Where the browser refuses it (some embedded browsers), fall back to free look:
// mouse motion over the game turns the camera, and resting the cursor near an edge keeps turning that way.
let lockFailed = false, mouseAt = null;
const looking = () => document.pointerLockElement === cv || lockFailed;
document.addEventListener('pointerlockerror', () => { lockFailed = true; cv.style.cursor = 'crosshair'; });
cv.addEventListener('mousedown', e => {
  sfx.initAudio();
  if (ui.shopOpen()) return;
  if (document.pointerLockElement !== cv && !lockFailed) cv.requestPointerLock?.()?.catch?.(() => {});
  if (e.button === 0) trigger = true; // the click that grabs the mouse also starts using the tool
});
addEventListener('mouseup', e => { if (e.button === 0) trigger = false; });
addEventListener('mousemove', e => {
  if (lockFailed) mouseAt = e.target === cv ? [e.clientX / innerWidth, e.clientY / innerHeight] : null;
  if (!looking() || (lockFailed && e.target !== cv)) return;
  yaw -= e.movementX * 0.0022;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -1.45, 1.3);
});
cv.addEventListener('mouseleave', () => { mouseAt = null; });
function edgeTurn(dt) { // free-look fallback only
  if (!lockFailed || !mouseAt || ui.shopOpen()) return;
  const ex = mouseAt[0] < 0.08 ? 1 : mouseAt[0] > 0.92 ? -1 : 0, ey = mouseAt[1] < 0.08 ? 1 : mouseAt[1] > 0.92 ? -1 : 0;
  yaw += ex * 2.2 * dt;
  pitch = THREE.MathUtils.clamp(pitch + ey * 1.4 * dt, -1.45, 1.3);
}
let lastTouch = null; // touch: drag on the canvas to look around
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { sfx.initAudio(); lastTouch = [e.clientX, e.clientY]; } });
cv.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || !lastTouch) return;
  yaw -= (e.clientX - lastTouch[0]) * 0.006;
  pitch = THREE.MathUtils.clamp(pitch - (e.clientY - lastTouch[1]) * 0.006, -1.45, 1.3);
  lastTouch = [e.clientX, e.clientY];
});
cv.addEventListener('pointerup', () => { lastTouch = null; });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// --- loop ---
const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
scene.add(aimRing);
const aim = new THREE.Vector3(), dir = new THREE.Vector3(), bag = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
let slowTick = 0, mapTick = 0, fullWarned = false, time = 0, streak = 0, streakT = 0, fov = 75, shake = 0;
const clock = new THREE.Clock();
// muzzle / throwing hand in camera space, per weapon slot (from the Blender builds: grip + barrel tip, plus VM_OFF)
const MUZZLE = [null, [0.28, -0.22, -1.17], [0.28, -0.21, -1.24], [0.28, -0.22, -1.3], [0.3, -0.24, -0.55], [0.3, -0.24, -0.55]].map((m, i) => m && m.map((v, k) => v + VM_OFF[i][k]));
const nearYou = (x, z, r = 45) => Math.hypot(x - pos.x, z - pos.z) < r;

// where the crosshair meets the puck piles / ice, clamped to reach
function findAim(eye, reach) {
  camera.getWorldDirection(dir);
  for (let t = 0.3; t <= reach; t += 0.15) {
    const x = eye.x + dir.x * t, y = eye.y + dir.y * t, z = eye.z + dir.z * t;
    if (y <= groundAt(state, x, z) + 0.02) return aim.set(x, 0, z);
  }
  const f = Math.hypot(dir.x, dir.z) || 1;
  return aim.set(eye.x + (dir.x / f) * reach * 0.7, 0, eye.z + (dir.z / f) * reach * 0.7);
}

function useWeapon(view3, dt) { // fire from the muzzle (or your character's chest) toward whatever is under the crosshair
  camera.getWorldDirection(dir);
  to.copy(camera.position).addScaledVector(dir, 45);
  for (let t = 2; t < 45; t += 0.5) { const x = camera.position.x + dir.x * t, y = camera.position.y + dir.y * t, z = camera.position.z + dir.z * t; if (y <= groundAt(state, x, z)) { to.set(x, y, z); break; } }
  if (view3) from.set(pos.x - Math.sin(yaw) * 0.8, pos.y + 1.35, pos.z - Math.cos(yaw) * 0.8);
  else from.set(...MUZZLE[slot]).applyMatrix4(camera.matrixWorld);
  const d = to.sub(from).normalize();
  if (slot >= 4) d.y += 0.28; // lob throwables
  if (slot === 1) d.y += 0.03;
  d.normalize();
  if (slot === 3) return blow(ar, you, from.x, from.y, from.z, d.x, d.y, d.z, dt);
  if (!fire(ar, you, slot, from.x, from.y, from.z, d.x, d.y, d.z)) return false;
  if (slot >= 4) vm.throwIt(); else vm.kick(slot === 2 ? 1.4 : 0.5);
  return true;
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  edgeTurn(dt);
  time += dt;
  const busy = ui.shopOpen(), tool = TOOLS[toolIdx()], vehicle = !!you.vehicle;

  // movement: skating with momentum on bare ice, more grip (and slower) wading through piles
  const f = busy ? 0 : (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - ui.joy.y;
  const r = busy ? 0 : (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + ui.joy.x;
  let mx = -Math.sin(yaw) * f + Math.cos(yaw) * r, mz = -Math.cos(yaw) * f - Math.sin(yaw) * r;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !vehicle ? 1.45 : 1;
  you.plow = tool.plow;
  if (canAct(you)) you.yaw = yaw;
  if (move(ar, you, mx, mz, speedOf(state.spdLvl) * tool.speed * sprint, keys.has('Space') && !busy, dt)) { sfx.thud(); shake = 0.25; }
  if (you.vehicle) { you.vehicle.x = pos.x; you.vehicle.z = pos.z; you.vehicle.yaw = yaw; }
  for (const b of bots) b.anim = stepBot(ar, b, dt);
  const speed = Math.hypot(vel.x, vel.z), grounded = you.grounded;

  // camera: first person, or behind you (V, and always while you're knocked down or under the ice)
  const forced = !!you.rag || you.sunk > 0, view3 = (third && !!me) || forced;
  shake = Math.max(0, shake - dt);
  const eye = tool.eye + (grounded && !vehicle ? Math.abs(Math.sin(time * 9)) * 0.05 * Math.min(1, speed / 5) : 0);
  camera.position.set(pos.x + (Math.random() - 0.5) * shake * 0.2, pos.y + eye + (Math.random() - 0.5) * shake * 0.2, pos.z);
  camera.rotation.set(pitch, yaw, Math.sin(time * 4.5) * 0.006 * Math.min(1, speed / 5) - r * 0.02);
  if (view3) {
    const P = bodyPose(you), back = vehicle ? 8 : forced ? 5.5 : 4, cp = Math.cos(pitch), cy = vehicle ? pos.y + eye + 0.4 : Math.max(P.y, 0) + 0.8;
    camera.position.set(P.x + Math.sin(yaw) * cp * back, cy - Math.sin(pitch) * back, P.z + Math.cos(yaw) * cp * back);
    camera.position.y = Math.max(camera.position.y, groundAt(state, camera.position.x, camera.position.z) + 0.4);
  }
  fov += (75 + Math.min(12, Math.max(0, speed - 6) * 1.5) - fov) * Math.min(1, dt * 4);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // use what's in your hands: scoop with the tool, or fire a weapon
  const pressing = !busy && (trigger || ui.touch.sweep) && canAct(you), scooper = slot === 0 && !you.vehicle?.pub;
  const reach = 2.5 + tool.radius * 1.6;
  findAim(camera.position, reach + (view3 ? (vehicle ? 8 : 4) : 0));
  aimRing.visible = scooper && canAct(you);
  aimRing.position.set(aim.x, groundAt(state, aim.x, aim.z) + 0.04, aim.z);
  aimRing.scale.setScalar(tool.radius);
  const cap = capacity(state.capLvl), sweeping = pressing && scooper;
  aimRing.material.opacity = sweeping ? 0.75 + Math.sin(time * 20) * 0.2 : 0.35;
  you.blowing = false;
  if (pressing && slot > 0) useWeapon(view3, dt);
  if (sweeping) {
    const { got, finds, ids } = scoop(state, aim.x, aim.z, dt, state, toolIdx());
    if (ids.length) room?.claim(ids);
    if (got.length) {
      bag.copy(camera.position).addScaledVector(camera.up, -0.8);
      pucks.launch(got);
      sfx.clack(got.length / 3);
      streak += got.length / 3; streakT = 1.2;
    }
    for (const fnd of finds) { ui.toast(`${fnd.name}! +$${fnd.value} on delivery`, 'gold big'); sfx.fanfare(); }
    if (state.carried >= cap && !fullWarned) { ui.toast('Bag full! Haul it to the Zamboni Depot'); fullWarned = true; }
  }
  if (state.carried < cap) fullWarned = false;
  streakT -= dt;
  if (streakT <= 0) streak = 0;

  // the world steps: combat, loose pucks; then react to what happened
  stepCombat(ar, dt);
  stepDynamic(state, dt);
  for (const e of ar.events) {
    const a = e.a, mine = a === you, x = e.x ?? a?.p.x ?? e.z?.x, z = typeof e.z === 'number' ? e.z : a?.p.z ?? e.z?.z;
    if (e.type === 'fire') { if (nearYou(x, z)) ({ snowball: sfx.pop, puck: sfx.slapshot, grenade: sfx.toss, trap: sfx.toss })[e.kind]?.(); }
    else if (e.type === 'splat' && nearYou(x, z, 30)) sfx.splat();
    else if (e.type === 'slap' && nearYou(x, z)) sfx.bonk(2);
    else if (e.type === 'bounce' && nearYou(x, z, 30)) sfx.bonk(e.speed / 6);
    else if (e.type === 'boom' && nearYou(x, z, 60)) sfx.boom();
    else if (e.type === 'freeze') { sfx.freeze(); if (mine) ui.news(`${e.by?.name || 'Someone'}'s snowman got you!`, 'bad'); else if (e.by === you) ui.news(`You froze ${a.name}!`, 'good'); }
    else if (e.type === 'shatter' && nearYou(x, z)) sfx.shatter();
    else if (e.type === 'trapSet' && nearYou(x, z, 25)) sfx.trapSet();
    else if (e.type === 'crack' && nearYou(e.z.x, e.z.z, 30)) sfx.crack(e.level);
    else if (e.type === 'break' && nearYou(e.z.x, e.z.z, 50)) sfx.crack(1);
    else if (e.type === 'splash') {
      if (nearYou(x, z, 50)) sfx.splash();
      if (mine) ui.news('Thin ice! Half your bag sank.', 'bad'); else ui.news(`${a.name} fell through the ice!`, 'good');
    } else if (e.type === 'hit') {
      if (nearYou(x, z, 50)) sfx.whoa();
      if (mine) { shake = 0.4; ui.news(`${e.by?.name || 'Something'} flattened you!${e.dropped ? ` You spilled ${e.dropped} pucks` : ''}`, 'bad'); }
      else if (e.by === you) ui.news(`You flattened ${a.name}!${e.dropped ? ` ${e.dropped} pucks up for grabs` : ''}`, 'good');
    } else if (e.type === 'plow' && nearYou(x, z)) sfx.bonk(3);
    else if (e.type === 'overheat' && mine) ui.toast('Snow cannon overheated!');
  }
  fx.events(ar.events);
  room?.events(ar.events);
  ar.events.length = 0;

  // views: your viewmodel, your character (third person), the attendant
  bag.copy(camera.position).addScaledVector(camera.up, -0.8);
  vm.update(dt, time, sweeping, speed, grounded, you.cool[slot] <= 0, you.blowing);
  sfx.setBlow(you.blowing || bots.some(b => b.blowing && nearYou(b.p.x, b.p.z, 15)));
  you.anim = { scooping: sweeping && !vehicle, aiming: slot > 0 && slot < 4 && canAct(you), slot, seatLift: vehicle ? eye - 1.23 : 0 };
  if (meT) meT.visible = view3;
  for (const v of [pub, own]) {
    if (!v) continue;
    placeVehicle(v.mesh, v.tool, v.x, you.vehicle === v ? pos.y : null, v.z, v.yaw);
    v.mesh.visible = (you.vehicle !== v || view3) && !(v.pub && room?.pubBusy()); // someone else's game draws it while they drive
  }
  room?.update(dt);
  if (attendant) {
    const ax = pos.x - attendant.body.position.x, az = pos.z - attendant.body.position.z, near = Math.hypot(ax, az) < 20;
    const look = THREE.MathUtils.clamp(Math.atan2(-ax, -az), -0.9, 0.9); // front is -Z
    attendant.update(dt, time, { waving: near && !atDepot(pos.x, pos.z), lookYaw: near ? look : Math.sin(time * 0.4) * 0.5 });
  }
  fx.update(dt, time, camera);

  if (atDepot(pos.x, pos.z) && canAct(you) && (state.carried || state.carriedFind)) {
    room?.score(state.carried);
    const got = deliver(state);
    ui.toast(`+$${got.toLocaleString()}`, 'cash');
    sfx.cash(got > 500);
    doSave();
  }

  // full-screen states
  if (you.frozen > 0) ui.overlay('frozen', 'FROZEN!', `Thawing in ${Math.ceil(you.frozen)}...`);
  else if (you.sunk > 0) ui.overlay('water', 'SPLASH!', 'You fell through thin ice');
  else if (you.rag) ui.overlay('down', 'WHOA!');
  else ui.overlay('');
  ui.hotbar(slot, WEAPONS.map((w, i) => (w && w.cd ? you.cool[i] / w.cd : 0)), you.fuel / WEAPONS[3].fuel, vehicle);

  sfx.setLoops(grounded && groundAt(state, pos.x, pos.z) < 0.05 && !vehicle && canAct(you) ? Math.min(1, speed / 8) : 0, vehicle, speed / 10);
  world.update(dt, camera, time);
  pucks.update(camera.position, dt, time, bag);

  slowTick += dt; mapTick += dt;
  if (slowTick > 0.1) {
    slowTick = 0;
    const nearCar = !vehicle && [own, pub].find(v => v && Math.hypot(v.x - pos.x, v.z - pos.z) < 4.5);
    const hint = atDepot(pos.x, pos.z) ? 'At the depot: press B to shop'
      : nearCar ? `Press E to drive the ${nearCar.pub ? 'depot Zamboni' : TOOLS[nearCar.tool].name}`
      : vehicle && you.vehicle.pub ? 'Plow into people to send them flying · E hop out'
      : !looking() && !ui.touchOn() ? 'Click to play · WASD skate · mouse look · click to scoop / fire · 1-6 weapons · Space jump · Shift sprint · E vehicle · V camera · B shop'
      : '';
    ui.update(hint, streak, you.vehicle?.pub ? 'Depot Zamboni (borrowed)' : TOOLS[toolIdx()].name);
  }
  if (mapTick > 0.5) { mapTick = 0; ui.drawMap(pos.x, pos.z, yaw); }

  renderer.clear();
  renderer.render(scene, camera);
  if (!view3) { renderer.clearDepth(); renderer.render(vmScene, camera); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(doSave, 5000);
addEventListener('visibilitychange', () => document.hidden && doSave());
addEventListener('pagehide', doSave);
window.__mpl = { room, me, attendant, ui, state, pos, keys, ar, you, bots, setSlot, toggleVehicle, setThird: v => { third = v; }, setAim: (y, p) => { yaw = y; pitch = p; }, setTrigger: v => { trigger = v; }, renderer, vm, camera }; // debug handle for testing
