// Million Puck Lake room server logic. One room per 4-letter code. Runs inside party/worker.js (Cloudflare Durable Object).
// The server doesn't simulate the lake: every game generates it from the room's seed. The server only remembers
// which pucks are gone (a bitset, so two players can't haul the same puck), relays player state and shots, keeps
// scores, runs Steal-the-Pucks rounds and hands out the depot Zamboni.
const MAX_PLAYERS = 8, ROUND_MS = 4 * 60 * 1000, SAVE_MS = 30 * 1000, STALE_MS = 15 * 1000;
const COLORS = ['#E8B526', '#3FA34D', '#8E5BD0', '#2BB3A8', '#E2603A', '#3E7BE0', '#D94C8C', '#7A8B99'];

const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const ints = (a, max, n = 4000) => Array.isArray(a) && a.length <= n && a.every(p => Number.isInteger(p) && p >= 0 && p < max);
const nums = (a, n) => Array.isArray(a) && a.length <= n && a.every(v => typeof v === 'number' && Number.isFinite(v));

export default class Room {
  constructor(room) {
    this.room = room;
    this.game = null;      // { seed, mode, n, bits, team, roundEnd, round }
    this.players = new Map(); // id -> { id, name, color, score }
    this.pub = { id: null, x: null, z: null, yaw: null };
    this.savedAt = 0; this.dirty = false; this.sweptAt = 0;
  }

  async onStart() {
    const g = await this.room.storage.get('game');
    if (!g) return;
    const a = (await this.room.storage.get('bits0')) || new Uint8Array(0), b = (await this.room.storage.get('bits1')) || new Uint8Array(0);
    const bits = new Uint8Array(Math.ceil(g.n / 8));
    bits.set(a); bits.set(b, a.length);
    this.game = { ...g, bits };
  }

  async persist(force = false) { // a value is capped at 128 KiB, so the ~125 KB bitset goes in two halves
    if (!this.game || !this.dirty || (!force && Date.now() - this.savedAt < SAVE_MS)) return;
    this.savedAt = Date.now(); this.dirty = false;
    const { bits, ...g } = this.game, h = bits.length >> 1;
    await this.room.storage.put({ game: g, bits0: bits.slice(0, h), bits1: bits.slice(h) });
  }

  send(conn, m) { conn.send(JSON.stringify(m)); }
  all(m, without = []) { this.room.broadcast(JSON.stringify(m), without); }
  roster() { return [...this.players.values()].map(({ seen, ...p }) => p); }
  sweep() { // a game that vanished without closing its socket (crash, lost wifi) stops sending state: drop it
    const now = Date.now();
    if (now - this.sweptAt < 2000) return;
    this.sweptAt = now;
    for (const p of [...this.players.values()]) if (now - p.seen > STALE_MS) { this.room.getConnection(p.id)?.close(); this.drop(p.id); }
  }

  onMessage(raw, conn) {
    if (typeof raw !== 'string' || raw.length > 200000) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const me = this.players.get(conn.id), g = this.game;
    if (m.t === 'hello') return this.hello(conn, m);
    if (!me || !g) return;
    me.seen = Date.now();
    this.sweep();
    if (g.mode === 'steal' && Date.now() > g.roundEnd) this.endRound();

    if (m.t === 'st' && m.d && typeof m.d === 'object') this.all({ t: 'st', id: conn.id, d: m.d }, [conn.id]);
    else if (m.t === 'claim' && ints(m.p, g.n)) { // first come, first served
      const ok = [], bad = [];
      for (const p of m.p) { const k = 1 << (p & 7); if (g.bits[p >> 3] & k) bad.push(p); else { g.bits[p >> 3] |= k; ok.push(p); } }
      if (ok.length) { this.dirty = true; this.all({ t: 'gone', p: ok }, [conn.id]); }
      if (bad.length && !m.sink) this.send(conn, { t: 'taken', p: bad });
      this.persist();
    } else if (m.t === 'spill' && nums(m.d, 8 * 400) && m.d.length % 8 === 0) {
      for (let i = 0; i < m.d.length; i += 8) { const p = m.d[i]; if (Number.isInteger(p) && p >= 0 && p < g.n) g.bits[p >> 3] &= ~(1 << (p & 7)); }
      this.dirty = true;
      this.all({ t: 'spill', id: conn.id, d: m.d }, [conn.id]);
    } else if (m.t === 'fire' && nums(m.d, 7)) this.all({ t: 'fire', id: conn.id, d: m.d }, [conn.id]);
    else if (m.t === 'ev' && ['hit', 'freeze', 'splash'].includes(m.k)) this.all({ t: 'ev', id: conn.id, k: m.k, by: typeof m.by === 'string' ? m.by.slice(0, 64) : null, n: m.n | 0 }, [conn.id]);
    else if (m.t === 'ice' && Number.isInteger(m.z)) this.all({ t: 'ice', z: m.z }, [conn.id]);
    else if (m.t === 'score' && Number.isInteger(m.n) && m.n > 0 && m.n < 100000) {
      me.score += m.n; g.team += m.n; this.dirty = true;
      this.all({ t: 'score', id: conn.id, score: me.score, team: g.team });
    } else if (m.t === 'pub') {
      if (m.take && !this.pub.id) this.pub = { id: conn.id, x: null, z: null, yaw: null };
      else if (!m.take && this.pub.id === conn.id && nums([m.x, m.z, m.yaw], 3)) this.pub = { id: null, x: m.x, z: m.z, yaw: m.yaw };
      this.all({ t: 'pub', ...this.pub });
    }
  }

  hello(conn, m) {
    const name = String(m.name || 'Skater').replace(/[^\w .'-]/g, '').slice(0, 16) || 'Skater';
    if (!this.game) {
      const c = m.create;
      if (!c || !['coop', 'steal'].includes(c.mode) || !Number.isInteger(c.n) || c.n < 1 || c.n > 2e6 || !Number.isInteger(c.seed))
        return this.send(conn, { t: 'err', msg: 'No room with that code. Check it, or host a new one.' });
      this.game = { seed: c.seed, mode: m.create.mode, n: m.create.n, bits: new Uint8Array(Math.ceil(m.create.n / 8)), team: 0, roundEnd: Date.now() + ROUND_MS, round: 1 };
      this.dirty = true;
    }
    if (!this.players.has(conn.id) && this.players.size >= MAX_PLAYERS) return this.send(conn, { t: 'err', msg: 'That room is full (8 players).' });
    const used = new Set(this.roster().map(p => p.color)), prev = this.players.get(conn.id);
    const p = { id: conn.id, name, color: prev?.color || COLORS.find(c => !used.has(c)) || COLORS[0], score: prev?.score || 0, seen: Date.now() };
    this.players.set(conn.id, p);
    const g = this.game;
    this.send(conn, { t: 'welcome', id: conn.id, code: this.room.id, seed: g.seed, mode: g.mode, n: g.n, bits: b64(g.bits), team: g.team, roundEnd: g.roundEnd, round: g.round, players: this.roster(), pub: this.pub, now: Date.now() });
    this.all({ t: 'join', p: this.roster().find(q => q.id === conn.id) }, [conn.id]);
  }

  endRound() {
    const g = this.game, ranked = this.roster().sort((a, b) => b.score - a.score);
    this.all({ t: 'round', round: g.round, ranked: ranked.map(p => ({ name: p.name, score: p.score })), next: Date.now() + ROUND_MS });
    for (const p of this.players.values()) p.score = 0;
    g.round++; g.roundEnd = Date.now() + ROUND_MS; this.dirty = true;
  }

  drop(id) {
    if (!this.players.delete(id)) return false;
    if (this.pub.id === id) { this.pub = { id: null, x: null, z: null, yaw: null }; this.all({ t: 'pub', ...this.pub }); }
    this.all({ t: 'leave', id });
    return true;
  }

  async onClose(conn) {
    if (this.drop(conn.id) && !this.players.size) await this.persist(true);
  }
}
