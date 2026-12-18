// Dev tool: a fake second player for testing online rooms without a second computer.
// node scripts/fake-player.mjs CODE [host]   - skates in a circle near the first player and shoots the puck gun at them
const [code, host = '127.0.0.1:1999'] = process.argv.slice(2);
if (!code) { console.log('usage: node scripts/fake-player.mjs CODE [host]'); process.exit(1); }
const ws = new WebSocket(`${/^(127\.|localhost|192\.168\.)/.test(host) ? "ws" : "wss"}://${host}/parties/main/${code}?_pk=fake${Date.now()}`);
let target = null, t = 0, me = { x: 0, z: 100 }, score = 0;
const send = m => ws.readyState === 1 && ws.send(JSON.stringify(m));
ws.onopen = () => send({ t: 'hello', name: 'Test Dummy' });
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') console.log('joined', m.code, m.mode, 'players:', m.players.map(p => p.name).join(', '));
  else if (m.t === 'err') { console.log('error:', m.msg); process.exit(1); }
  else if (m.t === 'st') target = m.d.p;
  else if (m.t !== 'st') console.log('<-', m.t, JSON.stringify(m).slice(0, 120));
};
setInterval(() => { // 15 Hz state: circle 7 m from the first player
  t += 1 / 15;
  if (target) { me.x = target[0] + Math.cos(t * 0.6) * 7; me.z = target[2] + Math.sin(t * 0.6) * 7; }
  const vx = -Math.sin(t * 0.6) * 4.2, vz = Math.cos(t * 0.6) * 4.2;
  send({ t: 'st', d: { p: [me.x, 0, me.z], v: [vx, 0, vz], yaw: Math.atan2(-vx, -vz), tp: 0, tr: 0, r: 0, g: 1, fz: 0, sk: 0, sr: 0, th: 0, an: [0, 1, 2, 0], c: 12, car: 0, pb: 0, bl: 0 } });
}, 1000 / 15);
setInterval(() => { // puck gun at the first player
  if (!target) return;
  const dx = target[0] - me.x, dy = target[1] + 1.2 - 1.35, dz = target[2] - me.z, d = Math.hypot(dx, dy, dz);
  send({ t: 'fire', d: [2, me.x, 1.35, me.z, (dx / d) * 58, (dy / d) * 58 + 1, (dz / d) * 58] });
}, 4000);
setInterval(() => { send({ t: 'score', n: 5 + (score++ % 3) }); }, 6000);
