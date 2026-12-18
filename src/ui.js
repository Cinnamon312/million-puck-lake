import { N, TOOLS, DEPOT, SIZE, LAKE_R, cellX, capacity, speedOf, payOf, upgradeCost } from './state.js';

const $ = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const money = n => '$' + Math.floor(n).toLocaleString();

const TOUCH_KEY = 'mpl-touch';

export function createUI(state, { onBuy, onQuality, onReset, onSlot, onBots, onLeave, bots, quality, online }) {
  const hud = $(`<div class="hud panel">
      <div class="cash"></div>
      <div class="bar"><div class="fill"></div><span class="carry"></span></div>
      <div class="tool"></div>
    </div>`);
  const map = $(`<div class="map panel"><canvas width="${N}" height="${N}"></canvas><div class="pct"></div><div class="left"></div></div>`);
  const hint = $(`<div class="hint"></div>`);
  const cross = $(`<div class="cross"><div class="streak"></div></div>`);
  const toasts = $(`<div class="toasts"></div>`);
  const shopBtn = $(`<button class="shopbtn panel">Shop (B)</button>`), setBtn = $(`<button class="setbtn panel">⚙ Settings</button>`);
  const shop = $(`<div class="shop panel hidden">
      <h2>Upgrade Shop</h2>
      <div class="rows"></div>
      <div class="foot"><span></span><button class="close">Close</button></div>
    </div>`);
  const settings = $(`<div class="shop settings panel hidden">
      <h2>Settings</h2>
      <label class="q">Touch controls <select class="touchsel"><option value="auto">Auto (touch screens)</option><option value="on">On</option><option value="off">Off</option></select></label>
      <label class="q">Quality <select class="qsel"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
      ${online ? '' : '<label class="q"><input type="checkbox" class="bots"> Practice bots on the lake (they haul pucks too)</label>'}
      <div class="foot">${online ? '<button class="leave">Leave room</button>' : '<button class="reset">Reset save</button>'}<button class="close">Close</button></div>
    </div>`);
  const bar = $(`<div class="hotbar"></div>`), over = $(`<div class="over"><b></b><small></small></div>`), feed = $(`<div class="feed"></div>`);
  document.body.append(hud, map, hint, cross, toasts, shopBtn, setBtn, shop, settings, bar, over, feed);

  const ctx = map.querySelector('canvas').getContext('2d'), img = ctx.createImageData(N, N);
  const sel = settings.querySelector('.qsel');
  sel.value = quality;
  sel.onchange = () => onQuality(sel.value);
  const botBox = settings.querySelector('.bots');
  if (botBox) { botBox.checked = bots; botBox.onchange = () => onBots(botBox.checked); }
  settings.querySelector('.reset')?.addEventListener('click', () => confirm('Wipe your lake and money and start over?') && onReset());
  settings.querySelector('.leave')?.addEventListener('click', () => onLeave());
  settings.querySelector('.close').onclick = () => toggleSettings(false);
  shop.querySelector('.close').onclick = () => toggleShop(false);
  shopBtn.onclick = () => toggleShop();
  setBtn.onclick = () => toggleSettings();

  function toggleShop(open = shop.classList.contains('hidden')) {
    shop.classList.toggle('hidden', !open);
    if (open) { settings.classList.add('hidden'); document.exitPointerLock?.(); renderShop(); }
  }
  function toggleSettings(open = settings.classList.contains('hidden')) {
    settings.classList.toggle('hidden', !open);
    if (open) { shop.classList.add('hidden'); document.exitPointerLock?.(); }
  }

  function renderShop() {
    const rows = [
      ['tool', 'Tool', TOOLS[state.tool].name, TOOLS[state.tool + 1]?.name],
      ['cap', 'Carry capacity', capacity(state.capLvl), capacity(state.capLvl + 1)],
      ['speed', 'Skate speed', speedOf(state.spdLvl), speedOf(state.spdLvl + 1)],
      ['pay', 'Depot pay', '$' + payOf(state.payLvl).toFixed(2) + '/puck', '$' + payOf(state.payLvl + 1).toFixed(2)],
    ];
    const el = shop.querySelector('.rows');
    el.replaceChildren(...rows.map(([id, label, now, next]) => {
      const cost = upgradeCost(state, id);
      const row = $(`<div class="row"><div><b>${label}</b><small>${now}${cost == null ? ' (max)' : ` &rarr; ${next}`}</small></div><button></button></div>`);
      const b = row.querySelector('button');
      b.textContent = cost == null ? 'Maxed' : money(cost);
      b.disabled = cost == null || state.cash < cost;
      b.onclick = () => { onBuy(id); renderShop(); };
      return row;
    }));
  }

  function toast(text, cls = '') {
    const t = $(`<div class="toast ${cls}"></div>`);
    t.textContent = text;
    toasts.append(t);
    setTimeout(() => t.remove(), 2600);
  }

  let lastStreak = 0;
  function update(hintText, streak = 0, toolName = '') {
    const st = cross.querySelector('.streak');
    if (streak >= 5) {
      st.textContent = `+${Math.floor(streak)}`;
      st.style.fontSize = `${Math.min(46, 18 + Math.sqrt(streak) * 2)}px`;
      if (Math.floor(streak / 25) > Math.floor(lastStreak / 25)) { st.classList.remove('bump'); void st.offsetWidth; st.classList.add('bump'); }
    } else st.textContent = '';
    lastStreak = streak;
    const cap = capacity(state.capLvl);
    hud.querySelector('.cash').textContent = money(state.cash);
    hud.querySelector('.fill').style.width = `${(100 * state.carried) / cap}%`;
    hud.querySelector('.carry').textContent = `${state.carried} / ${cap} pucks${state.carriedFind ? ` + ${money(state.carriedFind)} finds` : ''}`;
    hud.querySelector('.tool').textContent = toolName || TOOLS[state.tool].name;
    map.querySelector('.pct').textContent = `${(100 * (1 - state.left / state.n)).toFixed(3)}% clean`;
    map.querySelector('.left').textContent = `${state.left.toLocaleString()} pucks left`;
    hint.textContent = hintText;
    if (!shop.classList.contains('hidden')) renderShop();
  }

  function drawMap(px, pz, yaw) {
    const d = img.data, stacks = state.stacks;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, o = k * 4;
      if (Math.hypot(cellX(i), cellX(j)) > LAKE_R) { d[o + 3] = 0; continue; }
      const f = Math.min(1, stacks[k].length / 30);
      d[o] = 120 * (1 - f) + 18 * f; d[o + 1] = 190 * (1 - f) + 18 * f; d[o + 2] = 235 * (1 - f) + 24 * f; d[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const toPx = v => (v / SIZE + 0.5) * N;
    ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(toPx(DEPOT.x), toPx(DEPOT.z) - 6, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff4a3a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    const x = toPx(px), y = toPx(pz), s = Math.sin(yaw), c = Math.cos(yaw); // arrow = where you're looking
    ctx.beginPath(); ctx.moveTo(x - s * 11, y - c * 11); ctx.lineTo(x + c * 6, y - s * 6); ctx.lineTo(x - c * 6, y + s * 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // touch: left-half joystick, use/jump/next/E buttons; camera turns by dragging elsewhere (handled in main).
  // Settings picks Auto (phones and tablets), On (e.g. a Surface used as a tablet) or Off.
  const joy = { x: 0, y: 0 }, touch = { sweep: false };
  let touchEls = [];
  const touchSel = settings.querySelector('.touchsel');
  touchSel.value = localStorage.getItem(TOUCH_KEY) || 'auto';
  const touchWanted = () => touchSel.value === 'on' || (touchSel.value === 'auto' && matchMedia('(pointer: coarse)').matches);
  touchSel.onchange = () => { localStorage.setItem(TOUCH_KEY, touchSel.value); setTouch(touchWanted()); };
  function setTouch(on) {
    for (const e of touchEls) e.remove();
    touchEls = [];
    joy.x = joy.y = 0; touch.sweep = false;
    document.body.classList.toggle('touchui', on);
    if (!on) return;
    const pad = $(`<div class="joy"><div class="knob"></div></div>`), btn = $(`<button class="sweepbtn">USE</button>`), jump = $(`<button class="jumpbtn">JUMP</button>`);
    const next = $(`<button class="nextbtn">NEXT</button>`), enter = $(`<button class="enterbtn">E</button>`);
    touchEls = [pad, btn, jump, next, enter];
    document.body.append(...touchEls);
    next.onpointerdown = () => onSlot?.('next');
    enter.onpointerdown = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    enter.onpointerup = () => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    jump.onpointerdown = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    jump.onpointerup = jump.onpointercancel = () => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    const knob = pad.querySelector('.knob');
    let id = null, ox = 0, oy = 0;
    pad.onpointerdown = e => { id = e.pointerId; ox = e.clientX; oy = e.clientY; pad.setPointerCapture(id); };
    pad.onpointermove = e => {
      if (e.pointerId !== id) return;
      let dx = (e.clientX - ox) / 50, dy = (e.clientY - oy) / 50; const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      joy.x = dx; joy.y = dy; knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
    };
    pad.onpointerup = pad.onpointercancel = () => { id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
    btn.onpointerdown = () => { touch.sweep = true; };
    btn.onpointerup = btn.onpointercancel = btn.onpointerleave = () => { touch.sweep = false; };
  }
  setTouch(touchWanted());

  // hotbar: slot 1 is your scoop tool, 2-6 the weapons. cools[i] = 0..1 still cooling, fuel = cannon tank 0..1
  const ICONS = ['🏒', '❄️', '🥏', '🌬️', '💎', '⛄'];
  function setHotbar(names) {
    bar.replaceChildren(...names.map((n, i) => {
      const b = $(`<div class="slot"><i>${i + 1}</i><span>${ICONS[i]}</span><em></em><div class="cd"></div></div>`);
      b.querySelector('em').textContent = n;
      b.onpointerdown = e => { e.stopPropagation(); onSlot?.(i); };
      return b;
    }));
  }
  function hotbar(sel, cools, fuel, locked) {
    bar.classList.toggle('locked', locked);
    [...bar.children].forEach((b, i) => {
      b.classList.toggle('sel', i === sel);
      b.querySelector('.cd').style.height = `${Math.round((cools[i] || 0) * 100)}%`;
      if (i === 3) b.style.setProperty('--fuel', `${Math.round(fuel * 100)}%`);
    });
  }
  // full-screen states: frozen inside a snowman, under the water
  let overKind = '';
  function overlay(kind, title = '', sub = '') {
    if (kind === overKind) return;
    overKind = kind;
    over.className = 'over ' + kind;
    over.querySelector('b').textContent = title;
    over.querySelector('small').textContent = sub;
  }
  function news(text, cls = '') {
    const t = $(`<div class="${cls}"></div>`);
    t.textContent = text;
    feed.prepend(t);
    while (feed.children.length > 5) feed.lastChild.remove();
    setTimeout(() => t.remove(), 6000);
  }

  return { update, drawMap, toast, toggleShop, toggleSettings, joy, touch, setHotbar, hotbar, overlay, news, touchOn: () => touchEls.length > 0,
    shopOpen: () => !shop.classList.contains('hidden') || !settings.classList.contains('hidden') };
}
