import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, save, load, scoop, groundAt, rareType, DEPOT } from './state.js';
import { makeArena, makeActor, step, knock, fire, move } from './combat.js';
import { makeBot, stepBot, BOTS } from './bots.js';

const s0 = newGame(1337);
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const run = (ar, secs, each) => { for (let t = 0; t < secs; t += 0.02) { each?.(); step(ar, 0.02); } };
// a fresh arena on a copy of the lake (state is mutated by every test)
const fresh = () => { const s = load(save(s0)); return [s, makeArena(s)]; };

test('thin-ice zones are seeded, away from the depot, on near-bare ice', () => {
  assert.ok(s0.thin.length >= 6, `zones ${s0.thin.length}`);
  assert.deepEqual(newGame(1337).thin.map(z => z.x), s0.thin.map(z => z.x));
  for (const z of s0.thin) assert.ok(Math.hypot(z.x - DEPOT.x, z.z - DEPOT.z) > 30);
});

test('a hard hit ragdolls you, spills carried pucks as loose pucks, and you get back up', () => {
  const [s, ar] = fresh();
  const a = makeActor('you', 'You', { tool: 2, capLvl: 2, acc: 0, carried: 0, carriedFind: 0 }, v3(0, groundAt(s, 0, 0), 0), v3());
  ar.actors.push(a);
  for (let k = 0; k < 40 && a.bag.carried < 40; k++) scoop(s, 20, -20, 0.1, a.bag);
  a.bag.carried = 40;
  const left = s.left, dyn = s.dyn.length;
  knock(ar, a, 1, 0, 15, 6, 0.4);
  assert.ok(a.rag, 'ragdoll');
  assert.equal(a.bag.carried, 24);
  assert.equal(s.left, left + 16, 'spilled pucks are back on the lake');
  assert.equal(s.dyn.length, dyn + 16);
  for (const q of s.dyn.slice(dyn)) assert.ok(rareType(s, q.p) < 0, 'never resurrects a rare find');
  run(ar, 6);
  assert.ok(!a.rag, 'got up');
  assert.ok(a.p.x > 3, `slid across the ice (${a.p.x.toFixed(1)})`);
  assert.ok(a.events === undefined && ar.events.some(e => e.type === 'getup'));
  const back = load(save(s)); // spilled pucks persist where they landed
  assert.equal(back.left, s.left);
});

test('three snowballs in quick succession knock you down; a slapshot puck does it in one', () => {
  const [s, ar] = fresh();
  const me = makeActor('me', 'Me', { carried: 0 }, v3(0, groundAt(s, 0, 0), 0), v3());
  const foe = makeActor('foe', 'Foe', { carried: 10 }, v3(0, groundAt(s, 0, -10), -10), v3());
  ar.actors.push(me, foe);
  for (let k = 0; k < 3; k++) {
    foe.p.x = 0; foe.p.z = -10; foe.v.x = foe.v.z = 0;
    me.cool[1] = 0;
    assert.ok(fire(ar, me, 1, 0, me.p.y + 1.3, -0.6, 0, 0.03, -1));
    run(ar, 0.5);
  }
  assert.ok(foe.rag, 'snowballs: down on the third');
  const foe2 = makeActor('foe2', 'Foe2', { carried: 0 }, v3(5, groundAt(s, 5, -12), -12), v3());
  ar.actors.push(foe2);
  fire(ar, me, 2, 5, foe2.p.y + 1.1, -0.6, 0, 0, -1);
  run(ar, 0.4);
  assert.ok(foe2.rag, 'puck: one hit');
});

test('snowman trap freezes whoever steps on it; a hit while frozen shatters it', () => {
  const [s, ar] = fresh();
  const me = makeActor('me', 'Me', { carried: 0 }, v3(0, 0, 0), v3());
  const foe = makeActor('foe', 'Foe', { carried: 0 }, v3(30, 0, 0), v3());
  ar.actors.push(me, foe);
  fire(ar, me, 5, 0, 1, 0, 0, 0.3, 1);
  run(ar, 2);
  assert.equal(ar.traps.length, 1);
  const tr = ar.traps[0];
  foe.p.x = tr.x; foe.p.z = tr.z; foe.p.y = groundAt(s, tr.x, tr.z);
  run(ar, 0.1);
  assert.ok(foe.frozen > 2, 'frozen');
  assert.equal(move(ar, foe, 1, 0, 8, false, 0.1), false);
  assert.equal(foe.v.x, 0, 'cannot move while frozen');
  knock(ar, foe, 1, 0, 8, 4, 0);
  assert.ok(foe.rag && !foe.frozen && ar.events.some(e => e.type === 'shatter'));
});

test('thin ice cracks under you, you fall through, lose half your bag and respawn at the depot', () => {
  const [s, ar] = fresh();
  const z = s.thin[0];
  const a = makeActor('a', 'A', { carried: 30 }, v3(z.x, groundAt(s, z.x, z.z), z.z), v3());
  ar.actors.push(a);
  run(ar, 2);
  assert.ok(z.stress > 0.5 && !z.broken, 'cracking');
  run(ar, 1);
  assert.ok(z.broken > 0, 'broke');
  assert.ok(a.sunk > 0 && a.bag.carried === 15, 'fell in, lost half');
  run(ar, 2.5);
  assert.ok(!a.sunk && Math.hypot(a.p.x - DEPOT.x, a.p.z - (DEPOT.z - 9)) < 5, 'respawned by the depot');
});

test('an ice-patch grenade makes the ice super slippery', () => {
  const [s, ar] = fresh();
  const a = makeActor('a', 'A', { carried: 0 }, v3(0, 0, 0), v3());
  ar.actors.push(a);
  fire(ar, a, 4, 0, 1.5, 0, 0, 0.2, -1);
  run(ar, 2);
  assert.equal(ar.patches.length, 1);
  const q = ar.patches[0], b = makeActor('b', 'B', { carried: 0 }, v3(q.x, groundAt(s, q.x, q.z), q.z), v3(8, 0, 0));
  ar.actors.push(b);
  move(ar, b, -1, 0, 8, false, 0.25); // try to stop / turn around
  assert.ok(b.v.x > 6, `still sliding (${b.v.x.toFixed(2)})`);
});

test('bots scoop pucks and haul them to the depot', () => {
  const [s, ar] = fresh();
  const b = makeBot(BOTS[0], 0);
  b.bag.capLvl = 0; // small bag: a quick round trip
  ar.actors.push(b);
  let delivered = false;
  for (let t = 0; t < 90 && !delivered; t += 0.05) { stepBot(ar, b, 0.05); step(ar, 0.05); delivered = b.score > 0; }
  assert.ok(delivered, `bot delivered (mode ${b.brain.mode}, carried ${b.bag.carried})`);
});
