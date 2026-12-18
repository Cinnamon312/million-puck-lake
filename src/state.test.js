import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, scoop, kickAround, stepDynamic, deliver, buy, save, load, capacity, cellOf, colTop, groundAt, rareType, LAKE_R, HIDDEN, NC } from './state.js';

const tallest = s => { let k = 0; for (let q = 0; q < s.stacks.length; q++) if (s.stacks[q].length > s.stacks[k].length) k = q; return k; };
const posOf = (s, p) => [s.ip[p * 4], s.ip[p * 4 + 1], s.ip[p * 4 + 2]];

test('~1M individual pucks, seeded, all on the lake, stacks sorted, chunks contiguous', () => {
  const a = newGame(42), b = newGame(42);
  assert.ok(Math.abs(a.n - 1e6) < 20000, `n ${a.n}`);
  assert.deepEqual(a.ip.subarray(0, 4000), b.ip.subarray(0, 4000));
  for (let p = 0; p < a.n; p += 997) {
    const [x, , z] = posOf(a, p);
    assert.ok(Math.hypot(x, z) < LAKE_R, 'inside lake');
    assert.ok(a.stacks[cellOf(x, z)].includes(p), 'in its cell stack');
  }
  for (const st of a.stacks) for (let q = 1; q < st.length; q++) assert.ok(a.ip[st[q] * 4 + 1] > a.ip[st[q - 1] * 4 + 1] - 0.02); // layer order (same-layer jitter allowed)
  assert.equal(a.chunkStart[NC * NC], a.n);
  let rares = 0;
  for (let p = 0; p < a.n; p++) if (rareType(a, p) >= 0) rares++;
  assert.equal(rares, 150);
});

test('scoop takes the top-most pucks up to capacity; deliver pays; buy upgrades', () => {
  const s = newGame(7), k = tallest(s), top = s.stacks[k].at(-1), [x, y, z] = posOf(s, top);
  for (let t = 0; t < 100; t++) scoop(s, x, z, 0.1);
  assert.equal(s.carried, capacity(0));
  assert.equal(s.ip[top * 4 + 1], HIDDEN);
  assert.ok(colTop(s, k) < y);
  assert.equal(s.left, s.n - 25);
  const finds = s.carriedFind;
  assert.equal(deliver(s), 25 + finds);
  assert.equal(s.cash, 25 + finds);
  s.cash = 150;
  assert.equal(buy(s, 'tool'), true);
  assert.equal(s.tool, 1);
});

test('kicked pucks fly, slide and settle back into a stack', () => {
  const s = newGame(7), k = tallest(s), [x, , z] = posOf(s, s.stacks[k].at(-1));
  const n = kickAround(s, x - 0.3, z, 0, 6, 0, 0.6);
  assert.ok(n > 0);
  for (let t = 0; t < 2000 && s.dyn.length; t++) stepDynamic(s, 1 / 60);
  assert.equal(s.dyn.length, 0);
  for (const p of s.moved) {
    const [px, py, pz] = posOf(s, p);
    assert.ok(s.stacks[cellOf(px, pz)].includes(p));
    assert.ok(py <= groundAt(s, px, pz));
  }
});

test('save/load round trip keeps removed and moved pucks; junk is null', () => {
  const s = newGame(9), k = tallest(s), [x, , z] = posOf(s, s.stacks[k].at(-1));
  s.capLvl = 5;
  scoop(s, x, z, 2);
  kickAround(s, x, z, 0, 5, 5, 1);
  for (let t = 0; t < 2000 && s.dyn.length; t++) stepDynamic(s, 1 / 60);
  s.cash = 77; s.tool = 2;
  const t = load(save(s));
  assert.equal(t.left, s.left);
  assert.equal(t.cash, 77);
  assert.equal(t.tool, 2);
  for (const p of s.moved) assert.deepEqual([t.ip[p * 4], t.ip[p * 4 + 2]], [s.ip[p * 4], s.ip[p * 4 + 2]]);
  for (let q = 0; q < s.stacks.length; q++) assert.equal(t.stacks[q].length, s.stacks[q].length);
  assert.equal(load('not json'), null);
});
