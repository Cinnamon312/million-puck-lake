import * as THREE from 'three';
import { LAKE_R, DEPOT, rng } from './state.js';
import { ARM_MATS } from './character.js';

export const SUN_DIR = new THREE.Vector3(-0.45, 0.16, -1).normalize();

function flake() { // soft round snowflake sprite
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, '#fff'); r.addColorStop(0.5, 'rgba(255,255,255,0.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export function buildWorld(scene, q, models) {
  const horizon = new THREE.Color(0xf3a487);
  scene.fog = new THREE.Fog(horizon, q.view * 0.35, q.view);

  // sky dome: sunset gradient, sun glow, twinkling stars and a slow aurora; it rides along with the camera
  const skyU = { uTime: { value: 0 }, sunDir: { value: SUN_DIR } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform vec3 sunDir; varying vec3 vD;
      float h31(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        float y = vD.y;
        vec3 bot = vec3(0.95, 0.64, 0.53), mid = vec3(1.0, 0.56, 0.42), hi = vec3(0.42, 0.3, 0.55), top = vec3(0.1, 0.12, 0.3);
        vec3 c = y < 0.04 ? mix(bot, mid, smoothstep(-0.06, 0.04, y)) : y < 0.25 ? mix(mid, hi, smoothstep(0.04, 0.25, y)) : mix(hi, top, smoothstep(0.25, 0.7, y));
        float sd = max(dot(vD, sunDir), 0.);
        c += vec3(1., 0.75, 0.45) * (pow(sd, 8.) * 0.35 + pow(sd, 90.) * 0.8);
        vec3 g = floor(vD * 260.);
        float st = step(0.9965, h31(g)) * smoothstep(0.2, 0.6, y) * (0.6 + 0.4 * sin(uTime * 3. + h31(g + 1.) * 40.));
        c += st;
        float band = sin(vD.x * 5. + uTime * 0.12 + sin(vD.z * 3. + uTime * 0.2) * 1.8);
        float aur = smoothstep(0.55, 1., band) * smoothstep(0.18, 0.4, y) * smoothstep(0.85, 0.45, y);
        float ray = 0.6 + 0.4 * sin(vD.x * 90. + uTime * 0.6);
        c += mix(vec3(0.15, 0.95, 0.75), vec3(0.55, 0.35, 1.), smoothstep(0.3, 0.7, y)) * aur * ray * 0.55;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xc4d4ff, 0x8c7c9c, 1.6));
  const sun = new THREE.DirectionalLight(0xffc49a, 2.6);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  scene.add(sun, sun.target);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
  }

  const lam = color => new THREE.MeshLambertMaterial({ color });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), lam(0xeef3ff));
  ground.position.y = -0.05;
  ground.receiveShadow = q.shadows;
  // snowbank ring with an opening in front of the depot (depot sits at angle atan2(z, x))
  const rimR = LAKE_R + 1.6, gap = (DEPOT.r + 2) / rimR, a0 = Math.atan2(DEPOT.z, DEPOT.x) + gap, arc = Math.PI * 2 - gap * 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, 1.4, 6, 160, arc).rotateZ(a0).rotateX(Math.PI / 2), lam(0xf4f8ff));
  rim.scale.y = 0.4;
  for (const a of [a0, a0 + arc]) { // round off the two open ends
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6), rim.material);
    cap.position.set(Math.cos(a) * rimR, 0, Math.sin(a) * rimR);
    rim.add(cap);
  }
  scene.add(ground, rim);

  // pine forest: every mesh of the pine model becomes one InstancedMesh (one draw call per material)
  const r = rng(7), trees = [];
  while (trees.length < q.trees) {
    const a = r() * Math.PI * 2, d = LAKE_R + 10 + r() ** 1.5 * 90, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x - DEPOT.x) < 24 && z > 0 && z < DEPOT.z + 26) continue;
    trees.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3().setScalar(0.8 + r() * 0.9)));
  }
  if (models.pine) models.pine.updateMatrixWorld(true);
  models.pine?.traverse(o => {
    if (!o.isMesh) return;
    const inst = new THREE.InstancedMesh(o.geometry, o.material, trees.length);
    trees.forEach((m, i) => inst.setMatrixAt(i, m.clone().multiply(o.matrixWorld)));
    inst.castShadow = q.shadows;
    scene.add(inst);
  });

  if (models.depot) {
    models.depot.position.set(DEPOT.x, 0, DEPOT.z + 13);
    scene.add(models.depot); // modelled with its front on -Z: it already faces the lake
    const a = models.eyes?.depot_zamboni; // sign-board anchor from Blender
    if (a) {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 96;
      const g = c.getContext('2d');
      g.fillStyle = '#F3E6C4'; g.font = 'bold 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ZAMBONI DEPOT', 256, 52);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.73), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      sign.position.set(a[0], a[1], a[2] - 0.02);
      sign.rotation.y = Math.PI;
      models.depot.add(sign);
    }
  }
  if (q.shadows) scene.traverse(o => { if (o.isMesh && o !== ground) o.castShadow = true; });

  const zone = new THREE.Mesh(new THREE.RingGeometry(DEPOT.r - 0.7, DEPOT.r, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85 }));
  zone.position.set(DEPOT.x, 0.08, DEPOT.z);
  scene.add(zone);

  // snowfall: cheap points in a box that rides along with the camera
  let snow = null;
  if (q.snow) {
    const pos = new Float32Array(q.snow * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = (Math.random() - 0.5) * (i % 3 === 1 ? 30 : 60);
    snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, map: flake(), transparent: true, opacity: 0.9, depthWrite: false }));
    snow.frustumCulled = false;
    scene.add(snow);
  }
  function update(dt, cam, t) {
    sky.position.copy(cam.position);
    skyU.uTime.value = t;
    zone.material.opacity = 0.6 + 0.3 * Math.sin(t * 3);
    if (!snow) return;
    snow.position.copy(cam.position);
    const p = snow.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      p[i + 1] -= (1.5 + (i % 7) * 0.25) * dt;
      p[i] += Math.sin(t + i) * 0.4 * dt;
      if (p[i + 1] < -15) p[i + 1] += 30;
    }
    snow.geometry.attributes.position.needsUpdate = true;
  }
  return { sun, update };
}

// First-person tool or weapon: each viewmodel is built in Blender around a virtual eye (public/models/eyes.json), so
// it sits at -eye inside a pivot at the camera. Sweeping swings the pivot (from the shoulders), vehicles rumble,
// guns kick back when they fire, throwables swing forward and the item reappears in the mitten once it's ready.
export function makeViewmodel(camera, models) {
  const pivot = new THREE.Group();
  camera.add(pivot);
  let cur = null, vehicle = false, weapon = false, swing = 0, recoil = 0, toss = 0, item = [];
  function place(model, eye) {
    if (cur) pivot.remove(cur);
    cur = model?.clone() || new THREE.Group();
    item = [];
    cur.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (!ARM_MATS.includes(o.material.name)) item.push(o); } });
    cur.position.set(-eye[0], -eye[1], -eye[2]);
    pivot.add(cur);
  }
  function setTool(i) { vehicle = i >= 3; weapon = false; place(models.tools[i], models.eyes[models.toolIds[i]] || [0, 1.6, 0]); item = []; }
  function setWeapon(w) {
    vehicle = false; weapon = true;
    place(models.weapons[w.slot], models.eyes[w.model] || [0, 1.6, 0]);
    cur.position.add(new THREE.Vector3(...w.offset)); // further out and lower than the Blender grip, so it doesn't fill the view
    if (!w.throwable) item = [];
    recoil = toss = 0;
  }
  const kick = (k = 1) => { recoil = Math.max(recoil, k); };
  const throwIt = () => { toss = 1; };
  function update(dt, t, sweeping, speed, grounded, ready = true, blowing = false) {
    swing += ((sweeping && !weapon ? 1 : 0) - swing) * Math.min(1, dt * 10);
    const bob = grounded && !vehicle ? Math.sin(t * 9) * 0.02 * Math.min(1, speed / 5) : 0;
    if (vehicle) { pivot.position.set(0, (sweeping ? Math.sin(t * 40) * 0.01 : 0) + Math.sin(t * 13) * 0.004 * Math.min(1, speed), 0); return; }
    if (!weapon) {
      pivot.position.set(Math.cos(t * 4.5) * bob * 0.6, bob, 0);
      pivot.rotation.set(-swing * (0.05 + Math.max(0, Math.sin(t * 11)) * 0.08), swing * Math.sin(t * 11) * 0.22, swing * Math.sin(t * 11) * 0.06);
      return;
    }
    recoil *= Math.exp(-dt * 14); toss = Math.max(0, toss - dt / 0.45);
    const u = Math.sin(toss * Math.PI), sh = blowing ? 0.006 : 0;
    pivot.position.set(Math.cos(t * 4.5) * bob * 0.6 + (Math.random() - 0.5) * sh, bob - u * 0.18 + (Math.random() - 0.5) * sh, recoil * 0.1 - u * 0.15);
    pivot.rotation.set(recoil * 0.16 - u * 0.7, 0, -u * 0.2);
    for (const m of item) m.visible = ready && toss < 0.2;
  }
  return { setTool, setWeapon, kick, throwIt, update };
}
