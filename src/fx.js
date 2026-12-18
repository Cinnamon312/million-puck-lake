import * as THREE from 'three';
import { groundAt } from './state.js';
import { bodyPose } from './combat.js';
import { ARM_MATS } from './character.js';

// Stage 2 visuals: characters driven by combat state, projectiles, ice patches, snowman traps and frozen shells,
// thin ice that cracks and breaks open, snow/water/ice particles, nameplates and dazed stars.

export const GRIP = [0.28, -0.32, -0.55], PALM = [0.3, -0.34, -0.5]; // weapon grip / throwable palm, camera space

// a viewmodel without the knit arms: what a character holds or throws
export function weaponOnly(model) {
  const m = model.clone(true);
  m.traverse(o => { if (o.isMesh && ARM_MATS.includes(o.material.name)) o.visible = false; });
  return m;
}
// a weaponOnly prop recentred on what's visible: base at y = 0 (traps) or centred (grenades)
function prop(model, base) {
  const m = weaponOnly(model), box = new THREE.Box3(), g = new THREE.Group();
  m.updateMatrixWorld(true);
  m.traverse(o => { if (o.isMesh && o.visible) box.expandByObject(o); });
  const c = box.getCenter(new THREE.Vector3());
  m.position.set(-c.x, base ? -box.min.y : -c.y, -c.z);
  g.add(m);
  return g;
}

const fade = /* glsl */`
  float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;

function thinIceMaterial(seed) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uStress: { value: 0 }, uBroken: { value: 0 }, uTime: { value: 0 }, uSeed: { value: seed } }]),
    vertexShader: /* glsl */`varying vec2 vP; varying vec3 vW;
      #include <fog_pars_vertex>
      void main() { vP = position.xy; vW = (modelMatrix * vec4(position, 1.)).xyz; vec4 mvPosition = viewMatrix * vec4(vW, 1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`uniform float uStress, uBroken, uTime, uSeed; varying vec2 vP; varying vec3 vW;
      #include <fog_pars_fragment>
      ${fade}
      void main() {
        float d = length(vP), a = atan(vP.y, vP.x);
        float rim = 1.0 + 0.07 * sin(a * 7. + uSeed) + 0.05 * sin(a * 13. + uSeed * 2.);
        vec3 col; float alpha;
        if (uBroken > 0.5) {
          float hole = rim * 0.88;
          if (d > hole + 0.16) discard;
          if (d > hole) { col = vec3(0.86, 0.94, 1.0) - n21(vP * 18.) * 0.15; alpha = 1. - smoothstep(hole + 0.08, hole + 0.16, d); }
          else {
            float rip = sin(d * 28. - uTime * 2.5 + n21(vP * 3. + uTime * 0.2) * 4.) * 0.5 + 0.5;
            col = mix(vec3(0.02, 0.09, 0.16), vec3(0.1, 0.3, 0.42), rip * 0.35 + (1. - d / hole) * 0.3); alpha = 1.;
          }
        } else {
          if (d > rim) discard;
          float edge = smoothstep(rim, rim - 0.18, d);
          col = mix(vec3(0.42, 0.68, 0.86), vec3(0.16, 0.36, 0.56), edge * (0.75 + 0.25 * n21(vP * 4. + uSeed)));
          col += step(0.986, h21(floor(vP * 26.))) * 0.35 * edge; // trapped air bubbles
          float br = abs(fract(a / 6.2832 * 9. + 0.12 * sin(d * 9. + uSeed) + n21(vP * 5.) * 0.15) - 0.5) * 2.;
          float reach = uStress * 1.15, line = smoothstep(0.93, 0.985, br) * step(d, reach) * step(0.06, d);
          line += smoothstep(0.965, 0.99, br) * step(d, 0.55) * 0.35; // faint hairlines: you can tell it's thin before it goes
          float ring = (1. - smoothstep(0.0, 0.012, abs(d - 0.38 - n21(vP * 6.) * 0.05))) * step(0.45, uStress)
                     + (1. - smoothstep(0.0, 0.012, abs(d - 0.72 - n21(vP * 7.) * 0.05))) * step(0.75, uStress);
          float pulse = uStress > 0.66 ? 0.6 + 0.4 * sin(uTime * 14.) : 1.;
          col = mix(col, vec3(0.95, 0.98, 1.0) * pulse, clamp(line + ring, 0., 1.) * edge);
          alpha = edge * 0.88;
        }
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

const patchMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
  vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`uniform float uTime, uA; varying vec2 vP;
    ${fade}
    void main() {
      float d = length(vP), a = atan(vP.y, vP.x);
      float rim = 1.0 + 0.06 * sin(a * 9.) + 0.04 * n21(vP * 4.);
      if (d > rim) discard;
      float swirl = sin(a * 3. + d * 10. - uTime * 0.6) * 0.5 + 0.5;
      vec3 col = mix(vec3(0.62, 0.88, 1.0), vec3(0.92, 0.99, 1.0), swirl * 0.5 + (1. - d) * 0.3);
      col += step(0.992, h21(floor(vP * 40. + floor(uTime * 3.)))) * 0.8; // glitter
      gl_FragColor = vec4(col, uA * (0.55 + 0.3 * smoothstep(rim, rim - 0.1, d)) * smoothstep(rim, rim - 0.04, d));
      #include <colorspace_fragment>
    }`,
});

function starShape() {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.045 : 0.1, a = (i / 10) * Math.PI * 2; i ? sh.lineTo(Math.sin(a) * r, Math.cos(a) * r) : sh.moveTo(0, r); }
  return new THREE.ShapeGeometry(sh);
}

function nameplate(name, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 72;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.7, 0.48, 1);
  let last = -1;
  sp.set = n => {
    if (n === last) return;
    last = n;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 72);
    g.fillStyle = 'rgba(24,28,66,0.75)'; g.beginPath(); g.roundRect(8, 6, 240, 60, 18); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(34, 36, 12, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 26px system-ui, sans-serif'; g.textBaseline = 'middle';
    g.fillText(name, 54, n > 0 ? 26 : 37);
    if (n > 0) { g.fillStyle = '#ffd24a'; g.font = 'bold 20px system-ui, sans-serif'; g.fillText(`${n} pucks`, 54, 51); }
    tex.needsUpdate = true;
  };
  return sp;
}

export function createFx(scene, q, models, ar) {
  const s = ar.s, tracked = [];
  // --- particles: one pooled point cloud for snow, water and ice ---
  const PN = q.flyers * 12, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pv = new Float32Array(PN * 4);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const dot = document.createElement('canvas'); // soft round flake
  dot.width = dot.height = 32;
  const dg = dot.getContext('2d'), grad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.5, 'rgba(255,255,255,0.85)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = grad; dg.fillRect(0, 0, 32, 32);
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.3, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, depthWrite: false }));
  points.frustumCulled = false;
  scene.add(points);
  let pNext = 0;
  pPos.fill(-999);
  const SNOW = [0.95, 0.97, 1], WATER = [0.35, 0.65, 0.95], ICE = [0.7, 0.9, 1], BLACK = [0.12, 0.12, 0.15];
  function burst(x, y, z, n, sp, up, col, life = 0.9) {
    for (let k = 0; k < n; k++) {
      const i = pNext, a = Math.random() * 6.283, r = Math.random() * sp;
      pNext = (pNext + 1) % PN;
      pPos.set([x, y, z], i * 3); pCol.set(col, i * 3);
      pv.set([Math.cos(a) * r, up * (0.4 + Math.random()), Math.sin(a) * r, life * (0.6 + Math.random() * 0.6)], i * 4);
    }
  }
  function stream(x, y, z, dx, dy, dz, n) { // snow-cannon blast
    for (let k = 0; k < n; k++) {
      const i = pNext, sp = 14 + Math.random() * 8;
      pNext = (pNext + 1) % PN;
      pPos.set([x, y, z], i * 3); pCol.set(SNOW, i * 3);
      pv.set([(dx + (Math.random() - 0.5) * 0.5) * sp, (dy + (Math.random() - 0.3) * 0.4) * sp, (dz + (Math.random() - 0.5) * 0.5) * sp, 0.45 + Math.random() * 0.2], i * 4);
    }
  }

  // --- projectiles ---
  const balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshLambertMaterial({ color: 0xf6f9ff, emissive: 0x334466 }), 64);
  const puckGeo = models.puckNear || new THREE.CylinderGeometry(0.17, 0.17, 0.065, 12);
  const pucksM = new THREE.InstancedMesh(puckGeo, new THREE.MeshLambertMaterial({ color: puckGeo.attributes.color ? 0xffffff : 0x1d1d22, vertexColors: !!puckGeo.attributes.color }), 32);
  for (const m of [balls, pucksM]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  const pool = (src, base, n) => Array.from({ length: n }, () => { const g = src ? prop(src, base) : new THREE.Mesh(new THREE.SphereGeometry(0.15), new THREE.MeshLambertMaterial({ color: 0x9fd3f5 })); g.visible = false; scene.add(g); return g; });
  const grenades = pool(models.weapons[4], false, 8), snowmen = pool(models.weapons[5], true, 20);

  // --- ice patches, thin ice, floating chunks ---
  const patches = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), patchMaterial()); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2; scene.add(m); return m; });
  const zones = s.thin.map((z, i) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.2, 56), thinIceMaterial(i * 1.7 + 0.3));
    m.rotation.x = -Math.PI / 2; m.position.set(z.x, 0.012, z.z); m.scale.setScalar(z.r); m.renderOrder = 1;
    scene.add(m);
    return m;
  });
  const chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.14, 0.5), new THREE.MeshLambertMaterial({ color: 0xd8efff }), 6 * zones.length || 1);
  chunks.frustumCulled = false; chunks.count = 0;
  scene.add(chunks);

  // --- dazed stars ---
  const starGeo = starShape(), starMat = new THREE.MeshBasicMaterial({ color: 0xffd24a, side: THREE.DoubleSide });

  // a character in the world: its pose comes from combat state + a.anim set by main / bots
  function track(a, c, { plate = false, weapons = [] } = {}) {
    const stars = new THREE.Group();
    for (let k = 0; k < 3; k++) stars.add(new THREE.Mesh(starGeo, starMat));
    stars.visible = false;
    scene.add(c.body, stars);
    const t = { a, c, stars, plate: plate ? nameplate(a.name, a.color || '#fff') : null, held: -1, weapons, wasFrozen: false, shell: null };
    if (t.plate) scene.add(t.plate);
    tracked.push(t);
    return t;
  }

  const dummy = new THREE.Object3D();
  function events(list) {
    for (const e of list) {
      const a = e.a;
      if (e.type === 'splat') burst(e.x, e.y, e.z, 10, 3, 2.5, SNOW, 0.6);
      else if (e.type === 'slap') { burst(e.x, e.y, e.z, 8, 4, 3, BLACK, 0.5); burst(e.x, e.y, e.z, 8, 3, 2, SNOW, 0.6); }
      else if (e.type === 'boom') { burst(e.x, 0.3, e.z, 40, 7, 5, ICE, 1.1); burst(e.x, 0.3, e.z, 20, 4, 3, SNOW, 0.9); }
      else if (e.type === 'trapSet' || e.type === 'crush') burst(e.x, 0.2, e.z, 14, 2.5, 3, SNOW, 0.7);
      else if (e.type === 'freeze' || e.type === 'shatter' || e.type === 'thaw') burst(a.p.x, (a.rag ? a.p.y : a.p.y + 1), a.p.z, e.type === 'thaw' ? 30 : 45, 5, 5, SNOW, 1);
      else if (e.type === 'splash') { burst(e.x, 0.1, e.z, 50, 4, 7, WATER, 1.1); burst(e.x, 0.1, e.z, 20, 5, 4, ICE, 0.9); }
      else if (e.type === 'break') burst(e.z.x, 0.1, e.z.z, 50, e.z.r * 1.5, 4, ICE, 1.2);
      else if (e.type === 'bounce') burst(a.p.x, a.p.y - 0.2, a.p.z, Math.min(16, e.speed * 2) | 0, 2.5, 2, SNOW, 0.6);
      else if (e.type === 'fire' && e.kind === 'snowball') burst(e.x, e.y, e.z, 3, 1, 0.5, SNOW, 0.3);
    }
  }

  function update(dt, time, cam) {
    // particles
    for (let i = 0; i < PN; i++) {
      const o = i * 4;
      if (pv[o + 3] <= 0) continue;
      pv[o + 3] -= dt;
      if (pv[o + 3] <= 0) { pPos[i * 3 + 1] = -999; continue; }
      pv[o + 1] -= 9 * dt;
      const k = Math.exp(-dt * 2.5);
      pv[o] *= k; pv[o + 2] *= k;
      pPos[i * 3] += pv[o] * dt; pPos[i * 3 + 1] += pv[o + 1] * dt; pPos[i * 3 + 2] += pv[o + 2] * dt;
      if (pPos[i * 3 + 1] < 0.02) { pPos[i * 3 + 1] = 0.02; pv[o + 1] = 0; }
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    // shots
    let nb = 0, np = 0, ng = 0, ns = 0;
    for (const sh of ar.shots) {
      if (sh.kind === 'snowball' && nb < 64) { dummy.position.set(sh.x, sh.y, sh.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); balls.setMatrixAt(nb++, dummy.matrix); }
      else if (sh.kind === 'puck' && np < 32) { dummy.position.set(sh.x, sh.y, sh.z); dummy.rotation.set(0, sh.spin * 3, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); pucksM.setMatrixAt(np++, dummy.matrix); }
      else if (sh.kind === 'grenade' && ng < grenades.length) { const g = grenades[ng++]; g.visible = true; g.position.set(sh.x, sh.y, sh.z); g.rotation.set(sh.spin, sh.spin * 0.7, 0); }
      else if (sh.kind === 'trap' && ns < snowmen.length) { const g = snowmen[ns++]; g.visible = true; g.position.set(sh.x, sh.y - 0.15, sh.z); g.rotation.set(sh.spin * 0.5, sh.spin, 0); g.scale.setScalar(1); }
    }
    balls.count = nb; pucksM.count = np;
    balls.instanceMatrix.needsUpdate = pucksM.instanceMatrix.needsUpdate = true;
    for (const tr of ar.traps) { // armed traps pop up on the ice and bob, a bit taller once armed
      if (ns >= snowmen.length) break;
      const g = snowmen[ns++], pop = Math.min(1, tr.t / 0.35), ready = tr.arm <= 0;
      g.visible = true; g.rotation.set(0, tr.x * 3, 0);
      g.position.set(tr.x, groundAt(s, tr.x, tr.z), tr.z);
      g.scale.setScalar((0.5 + pop * 1.7 + Math.sin(pop * Math.PI) * 0.5) * (ready ? 1 + Math.sin(time * 3 + tr.x) * 0.03 : 1));
    }
    for (const t of tracked) { // frozen: a giant snowman around them
      const a = t.a;
      if (a.frozen > 0 && ns < snowmen.length) {
        const g = snowmen[ns++], k = Math.min(1, (3.2 - a.frozen) / 0.22);
        g.visible = true; g.rotation.set(0, a.yaw, 0);
        g.position.set(a.p.x, a.p.y, a.p.z);
        g.scale.setScalar(1 + k * 4.8 + Math.sin(k * Math.PI) * 1.2 + (a.frozen < 0.6 ? Math.sin(time * 40) * 0.08 : 0));
      }
    }
    for (let i = ng; i < grenades.length; i++) grenades[i].visible = false;
    for (let i = ns; i < snowmen.length; i++) snowmen[i].visible = false;
    // patches
    patches.forEach((m, i) => {
      const p = ar.patches[i];
      m.visible = !!p;
      if (!p) return;
      m.position.set(p.x, 0.016 + i * 0.001, p.z); m.scale.setScalar(p.r * Math.min(1, p.t / 0.25));
      m.material.uniforms.uTime.value = time; m.material.uniforms.uA.value = Math.min(1, (p.life - p.t) / 1.5);
    });
    // thin ice
    let nc = 0;
    s.thin.forEach((z, i) => {
      const u = zones[i].material.uniforms;
      u.uStress.value = z.stress; u.uBroken.value = z.broken > 0 ? 1 : 0; u.uTime.value = time;
      if (z.broken > 0) for (let k = 0; k < 6; k++) {
        const a = k * 1.05 + i, r = z.r * (0.25 + (k % 3) * 0.2);
        dummy.position.set(z.x + Math.cos(a + time * 0.05) * r, 0.02 + Math.sin(time * 1.6 + k) * 0.03, z.z + Math.sin(a + time * 0.05) * r);
        dummy.rotation.set(Math.sin(time + k) * 0.08, a * 2, Math.cos(time * 1.3 + k) * 0.08);
        dummy.scale.set(0.8 + (k % 2) * 0.6, 1, 0.8 + ((k + 1) % 3) * 0.4);
        dummy.updateMatrix(); chunks.setMatrixAt(nc++, dummy.matrix);
      }
    });
    chunks.count = nc; chunks.instanceMatrix.needsUpdate = true;
    // characters
    for (const t of tracked) {
      const a = t.a, c = t.c, P = bodyPose(a), an = a.anim || {};
      c.body.visible = t.visible !== false && !(a.frozen > 0) && a.p.y > -2.2;
      c.body.position.set(P.x, P.y + (an.seatLift || 0), P.z);
      c.body.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
      const slot = an.aiming || a.throwT > 0 ? an.slot : 0;
      if (slot !== t.held) { t.held = slot; c.hold(slot && t.weapons[slot] ? t.weapons[slot].model : null, t.weapons[slot]?.grip); }
      const sp = Math.hypot(a.v.x, a.v.z), air = a.rag ? a.p.y > groundAt(s, a.p.x, a.p.z) + 0.45 : !a.grounded;
      c.update(dt, time, { speed: sp, sweeping: an.scooping, aiming: an.aiming && slot > 0 && slot < 4, throwing: a.throwT, airborne: air, rag: !!a.rag,
        impact: a.rag ? a.rag.impact : 0, seated: !!a.vehicle, waving: an.waving, lookYaw: an.lookYaw || 0 });
      t.stars.visible = a.stars > 0 && c.body.visible;
      if (t.stars.visible) {
        t.stars.position.set(a.p.x, a.p.y + 1.95, a.p.z);
        t.stars.children.forEach((m, k) => { const ang = time * 5 + k * 2.09; m.position.set(Math.cos(ang) * 0.32, Math.sin(time * 7 + k) * 0.05, Math.sin(ang) * 0.32); m.lookAt(cam.position); m.rotateZ(time * 4); });
      }
      if (t.plate) {
        t.plate.visible = c.body.visible || a.frozen > 0;
        t.plate.position.set(a.p.x, (a.rag ? a.p.y + 0.4 : a.p.y + (a.frozen > 0 ? 2.9 : 2.25)), a.p.z);
        t.plate.set(a.bag.carried);
      }
      if (a.blowing && a.aim) stream(...a.aim, 5);
    }
  }
  function untrack(t) {
    tracked.splice(tracked.indexOf(t), 1);
    scene.remove(t.c.body, t.stars);
    if (t.plate) scene.remove(t.plate);
  }
  return { track, untrack, events, update, burst };
}
