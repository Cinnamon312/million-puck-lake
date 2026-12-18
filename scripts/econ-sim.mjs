// Economy pacing sim: a greedy player scoops, hauls to the depot, buys the cheapest affordable upgrade. Prints when
// each tool unlocks, how often purchases come, and how long the lake takes. Run: node scripts/econ-sim.mjs
import { TOOLS, capacity, speedOf, payOf, upgradeCost, buy, newGame } from '../src/state.js';
const s = { ...newGame(1), ip: null, stacks: null }, N = 1e6;
let t = 0, cleared = 0, buys = [], lastBuy = 0, gaps = [];
const fmt = x => x < 3600 ? `${(x / 60).toFixed(1)}m` : `${(x / 3600).toFixed(1)}h`;
const marks = [0.1, 0.25, 0.5, 0.9, 1], hit = [];
while (cleared < N && t < 400 * 3600) {
  const tool = TOOLS[s.tool], cap = Math.min(capacity(s.capLvl), N - cleared);
  const d = 12 + 230 * Math.sqrt(cleared / N);             // the nearest uncleared heap drifts away from the depot
  t += cap / (tool.rate * 0.6) + 2 * d / (speedOf(s.spdLvl) * tool.speed * 0.7) + 2;
  cleared += cap; s.cash += cap * payOf(s.payLvl) * 1.02;                    // +2% from rare finds
  for (;;) {                                               // buy the cheapest affordable upgrade
    const opts = ['tool', 'cap', 'speed', 'pay'].map(w => [w, upgradeCost(s, w)]).filter(([, c]) => c != null && c <= s.cash).sort((a, b) => a[1] - b[1]);
    if (!opts.length) break;
    buy(s, opts[0][0]); gaps.push([t - lastBuy, lastBuy, opts[0][0]]); lastBuy = t;
    buys.push([t, opts[0][0]]);
    if (opts[0][0] === 'tool') console.log(`${TOOLS[s.tool].name.padEnd(18)} at ${fmt(t)}`);
  }
  while (hit.length < marks.length && cleared >= marks[hit.length] * N) hit.push(fmt(t));
}
const inWin = (a, b) => buys.filter(([x]) => x >= a && x < b).length;
console.log(`purchases: first at ${fmt(buys[0][0])}; 0-5m ${inWin(0, 300)}, 5-30m ${inWin(300, 1800)}, 30m-2h ${inWin(1800, 7200)}, 2h+ ${inWin(7200, 1e9)}`);
console.log(`longest waits: ${gaps.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([g, at, w]) => fmt(g) + ' after ' + fmt(at) + ' (then ' + w + ')').join(', ')}; final cap ${capacity(s.capLvl)} spd ${speedOf(s.spdLvl)}`);
console.log(`lake cleaned 10/25/50/90/100%: ${hit.join(' / ')}`);
