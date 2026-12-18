import { test } from 'node:test';
import assert from 'node:assert/strict';
import Room from './server.js';

function fakeRoom() { // just enough of PartyKit's Room for the server
  const conns = new Map(), store = new Map();
  const room = {
    id: 'TEST', storage: { get: async k => store.get(k), put: async o => { for (const k in o) store.set(k, o[k]); } },
    broadcast: (m, without = []) => { for (const c of conns.values()) if (!without.includes(c.id)) c.got.push(JSON.parse(m)); },
    getConnection: id => conns.get(id),
  };
  const join = id => { const c = { id, got: [], send: m => c.got.push(JSON.parse(m)), close() {} }; conns.set(id, c); return c; };
  return { room, join, store };
}

test('rooms: create, join, first-come pucks, spills, scores', async () => {
  const { room, join, store } = fakeRoom(), srv = new Room(room);
  const a = join('a'), b = join('b'), say = (c, m) => srv.onMessage(JSON.stringify(m), c);
  say(b, { t: 'hello', name: 'Bee' });
  assert.equal(b.got.pop().t, 'err', 'joining a room nobody made fails');
  say(a, { t: 'hello', name: 'Ay<script>', create: { mode: 'steal', seed: 42, n: 1000 } });
  const wa = a.got.find(m => m.t === 'welcome');
  assert.equal(wa.seed, 42); assert.equal(wa.players[0].name, 'Ayscript');
  say(b, { t: 'hello', name: 'Bee' });
  assert.equal(b.got.find(m => m.t === 'welcome').players.length, 2);
  say(a, { t: 'claim', p: [5, 6, 7] });
  say(b, { t: 'claim', p: [7, 8] });
  assert.deepEqual(b.got.find(m => m.t === 'gone').p, [5, 6, 7], 'b hears what a took');
  assert.deepEqual(b.got.find(m => m.t === 'taken').p, [7], 'b loses the puck a already had');
  say(a, { t: 'claim', p: [5000] }); // out of range: ignored
  assert.equal(srv.game.bits[625], undefined);
  say(a, { t: 'spill', d: [6, 1, 1, 1, 0, 2, 0, 3] });
  assert.equal(srv.game.bits[0] & (1 << 6), 0, 'spilled puck is back on the lake');
  say(b, { t: 'score', n: 12 });
  assert.equal(a.got.findLast(m => m.t === 'score').score, 12);
  srv.game.roundEnd = Date.now() - 1; // the round ran out
  say(a, { t: 'st', d: {} });
  const r = a.got.find(m => m.t === 'round');
  assert.equal(r.ranked[0].name, 'Bee'); assert.equal(srv.players.get('b').score, 0);
  await srv.onClose(b); await srv.onClose(a);
  assert.ok(store.get('bits0') && store.get('game').seed === 42, 'the lake is saved when the room empties');
  const again = new Room(room); await again.onStart();
  assert.equal(again.game.bits[0] & (1 << 5), 1 << 5, 'and comes back');
});

test('rooms: a silent player is dropped', () => {
  const { room, join } = fakeRoom(), srv = new Room(room), a = join('a'), b = join('b');
  srv.onMessage(JSON.stringify({ t: 'hello', name: 'A', create: { mode: 'coop', seed: 1, n: 100 } }), a);
  srv.onMessage(JSON.stringify({ t: 'hello', name: 'B' }), b);
  srv.players.get('b').seen = Date.now() - 60000;
  srv.onMessage(JSON.stringify({ t: 'st', d: {} }), a);
  assert.ok(a.got.some(m => m.t === 'leave' && m.id === 'b'));
});
