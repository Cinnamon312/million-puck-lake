// All sound is synthesized with WebAudio, so there are no files to download.
let ctx, out, noise, scrape, wind, motor, gust;

export function initAudio() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  out = ctx.createDynamicsCompressor();
  const vol = ctx.createGain();
  vol.gain.value = 0.6;
  out.connect(vol).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  scrape = loop('bandpass', 2600, 0.8);   // skate blades on ice
  wind = loop('lowpass', 380, 0.5);       // ambient wind
  wind.gain.value = 0.05;
  gust = loop('bandpass', 900, 0.6);      // snow-cannon blast
  motor = ctx.createGain();               // vehicle engine hum
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.value = 52; f.type = 'lowpass'; f.frequency.value = 260;
  motor.gain.value = 0;
  o.connect(f).connect(motor).connect(out); o.start();
  motor.osc = o;
}

function loop(type, freq, q) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
  src.connect(f).connect(g).connect(out); src.start();
  return g;
}

function burst(freq, dur, vol, type = 'bandpass') {
  const t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = 3;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 0.5); src.stop(t + dur);
}

function tone(freq, start, dur, vol, type = 'triangle') {
  const t = ctx.currentTime + start, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}

let lastClack = 0;
export function clack(n = 1) { // rubber pucks knocking together; throttled so a vacuum doesn't roar
  if (!ctx || ctx.currentTime - lastClack < 0.045) return;
  lastClack = ctx.currentTime;
  burst(900 + Math.random() * 900, 0.06, Math.min(0.5, 0.18 + n * 0.02));
  tone(300 + Math.random() * 200, 0, 0.05, 0.08, 'sine');
}
export function thud() { if (ctx) { burst(180, 0.18, 0.5, 'lowpass'); tone(70, 0, 0.2, 0.3, 'sine'); } }
export function cash(big) { if (!ctx) return; [1320, 1760, big ? 2640 : 0].forEach((f, i) => f && tone(f, i * 0.07, 0.35, 0.18)); burst(5000, 0.25, 0.08); }
export function fanfare() { if (ctx) [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.5, 0.16, 'square')); }
export function buySound() { if (ctx) [392, 523, 784].forEach((f, i) => tone(f, i * 0.06, 0.3, 0.15)); }

export function setLoops(skate, vehicle, rpm) {
  if (!ctx) return;
  const t = ctx.currentTime;
  scrape.gain.setTargetAtTime(skate * 0.12, t, 0.08);
  motor.gain.setTargetAtTime(vehicle ? 0.08 : 0, t, 0.2);
  motor.osc.frequency.setTargetAtTime(48 + rpm * 30, t, 0.2);
  wind.gain.setTargetAtTime(0.04 + skate * 0.05, t, 0.3);
}

// --- Stage 2: weapons, ragdolls, thin ice ---
function glide(f0, f1, start, dur, vol, type = 'sine') { // slide whistle
  const t = ctx.currentTime + start, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
let lastPop = 0;
export function pop() { if (!ctx || ctx.currentTime - lastPop < 0.05) return; lastPop = ctx.currentTime; burst(2400, 0.07, 0.25); tone(520, 0, 0.06, 0.12, 'square'); }
export function slapshot() { if (ctx) { burst(3000, 0.09, 0.6); tone(160, 0, 0.12, 0.3, 'triangle'); } }
export function toss() { if (ctx) glide(300, 700, 0, 0.18, 0.08); }
export function splat() { if (ctx) burst(900, 0.14, 0.35, 'lowpass'); }
export function bonk(v = 1) { if (ctx) { tone(110 + Math.random() * 40, 0, 0.18, Math.min(0.35, 0.12 * v), 'sine'); burst(400, 0.1, 0.2, 'lowpass'); } }
export function whoa() { if (ctx) { glide(1500, 260, 0, 0.7, 0.13); glide(1520, 270, 0.02, 0.7, 0.05, 'triangle'); } } // cartoon slide whistle
export function boom() { if (ctx) { burst(5000, 0.5, 0.45); burst(2500, 0.35, 0.35); tone(80, 0, 0.4, 0.35, 'sine'); [2637, 3136, 3951].forEach((f, i) => tone(f, 0.05 + i * 0.05, 0.3, 0.06)); } }
export function freeze() { if (ctx) [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, i * 0.05, 0.45, 0.1, 'sine')); }
export function shatter() { if (ctx) { burst(6000, 0.35, 0.4); burst(3500, 0.25, 0.3); } }
export function trapSet() { if (ctx) { tone(880, 0, 0.08, 0.1, 'square'); tone(1320, 0.07, 0.1, 0.08, 'square'); } }
export function crack(level) { if (ctx) { for (let i = 0; i < 3; i++) burst(3000 + Math.random() * 2000, 0.05, 0.25 + level * 0.2); glide(140, 70, 0, 0.35, 0.15, 'sawtooth'); } }
export function splash() { if (ctx) { burst(500, 0.7, 0.6, 'lowpass'); burst(1800, 0.4, 0.3); glide(600, 120, 0.05, 0.5, 0.1); } }
export function setBlow(on) { if (ctx) gust.gain.setTargetAtTime(on ? 0.22 : 0, ctx.currentTime, 0.05); }
