import * as THREE from 'three';
import { NC, CH, CELL, SIZE, LAKE_R, PUCK_R, PUCK_T } from './state.js';

// Every puck is drawn from its own entry in state.ip. Pucks are stored chunk by chunk, so each chunk is one
// instanced draw call over a slice of that array. Only chunks near the camera are drawn, and close
// chunks use the detailed puck model.
export function createPucks(scene, state, q, models) {
  const near = models.puckNear || new THREE.CylinderGeometry(PUCK_R, PUCK_R, PUCK_T, 12);
  const far = models.puckFar || new THREE.CylinderGeometry(PUCK_R, PUCK_R, PUCK_T, 6);
  const uTime = { value: 0 };
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute vec4 ip; uniform float uTime; varying vec3 vTint; varying vec3 vGlow;
        mat3 puckRot() {
          float yaw = mod(ip.w, 10.0), h = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float amp = ip.y > 0.06 ? 0.75 : 0.06; // on the heap pucks lean on each other; on bare ice they lie flat
          float tx = (h - 0.5) * amp, tz = (fract(h * 7.13) - 0.5) * amp, c = cos(yaw), s = sin(yaw);
          mat3 ry = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
          mat3 rx = mat3(1., 0., 0., 0., cos(tx), sin(tx), 0., -sin(tx), cos(tx));
          mat3 rz = mat3(cos(tz), sin(tz), 0., -sin(tz), cos(tz), 0., 0., 0., 1.);
          return ry * rx * rz;
        }`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
        mat3 pr = puckRot(); vec3 objectNormal = pr * normal;
        float rt = floor(ip.w / 10.0), pulse = 0.6 + 0.4 * sin(uTime * 4.0 + ip.x);
        vTint = rt < 0.5 ? vec3(1.0) : rt < 1.5 ? vec3(1.0, 0.72, 0.12) * 6.0 : rt < 2.5 ? vec3(0.9, 0.95, 1.0) * 6.0 : vec3(1.0, 0.45, 0.15) * 6.0;
        vGlow = rt < 0.5 ? vec3(0.0) : vTint * 0.06 * pulse;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = pr * position + ip.xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec3 vGlow;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse * vTint, opacity );')
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive + vGlow;');
  };
  // vertex colours carry the model's own paint (black rubber, printed logo); fallback cylinders are plain black
  if (near.attributes.color) mat.vertexColors = true; else mat.color.set(0x1d1d22);

  const chunks = [], half = (CH * CELL) / 2;
  for (let c = 0; c < NC * NC; c++) {
    const a = state.chunkStart[c], b = state.chunkStart[c + 1];
    if (a === b) continue;
    const attr = new THREE.InstancedBufferAttribute(state.ip.subarray(a * 4, b * 4), 4);
    attr.setUsage(THREE.DynamicDrawUsage);
    const cx = ((c % NC) + 0.5) * CH * CELL - SIZE / 2, cz = (Math.floor(c / NC) + 0.5) * CH * CELL - SIZE / 2;
    const sphere = new THREE.Sphere(new THREE.Vector3(cx, 1, cz), half * 1.5 + 14); // + room for pucks kicked out of the chunk
    const make = base => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = base.index;
      for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
      g.setAttribute('ip', attr);
      g.instanceCount = b - a;
      g.boundingSphere = sphere;
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.visible = false;
      scene.add(m);
      return m;
    };
    chunks.push({ a, b, attr, cx, cz, near: make(near), far: make(far) });
  }

  // fly-to-bag effect for scooped pucks
  const FLY = q.flyers, fly = new THREE.InstancedMesh(near, new THREE.MeshLambertMaterial({ color: 0x1d1d22 }), FLY);
  fly.frustumCulled = false; fly.count = 0;
  scene.add(fly);
  const flyers = [], dummy = new THREE.Object3D();

  function chunkOf(p) { // binary search in the chunk slices
    let lo = 0, hi = chunks.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (chunks[m].a <= p) lo = m; else hi = m - 1; }
    return chunks[lo];
  }

  // Strays: pucks spilled far from their own chunk (a knocked-over player's bag comes from the nearest removed
  // pucks). Their chunk is drawn whenever the stray is in view, without frustum culling.
  const strays = new Set();
  function checkStray(p) {
    const ch = chunkOf(p), x = state.ip[p * 4], z = state.ip[p * 4 + 2];
    if (!state.removed[p] && (Math.abs(x - ch.cx) > half + 12 || Math.abs(z - ch.cz) > half + 12)) {
      strays.add(p); ch.near.frustumCulled = ch.far.frustumCulled = false;
    } else strays.delete(p);
  }
  for (const p of state.moved) checkStray(p);

  function update(cam, dt, time, bagPos) {
    uTime.value = time;
    for (const p of state.dirty) { chunkOf(p).attr.needsUpdate = true; checkStray(p); }
    state.dirty.clear();
    const v2 = q.view * q.view, l2 = q.lod * q.lod;
    for (const ch of chunks) {
      const dx = ch.cx - cam.x, dz = ch.cz - cam.z, d2 = Math.max(0, Math.hypot(dx, dz) - half * 1.42) ** 2;
      ch.near.visible = d2 < l2;
      ch.far.visible = !ch.near.visible && d2 < v2;
    }
    for (const p of strays) {
      const ch = chunkOf(p), d2 = (state.ip[p * 4] - cam.x) ** 2 + (state.ip[p * 4 + 2] - cam.z) ** 2;
      if (d2 < l2) { ch.near.visible = true; ch.far.visible = false; } else if (d2 < v2 && !ch.near.visible) ch.far.visible = true;
    }
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i];
      f.t += dt / 0.35;
      if (f.t >= 1) { flyers.splice(i, 1); continue; }
      const t = f.t, e = t * t;
      dummy.position.set(f.x + (bagPos.x - f.x) * e, f.y + (bagPos.y - f.y) * e + Math.sin(t * Math.PI) * 1.2, f.z + (bagPos.z - f.z) * e);
      dummy.rotation.set(t * 9 + f.x, t * 7, 0);
      dummy.scale.setScalar(1 - t * 0.6);
      dummy.updateMatrix();
      fly.setMatrixAt(i, dummy.matrix);
    }
    fly.count = flyers.length;
    fly.instanceMatrix.needsUpdate = true;
  }

  function launch(got) { // got = [x, y, z, ...]; show a few of them flying to the bag
    for (let i = 0; i < got.length && flyers.length < FLY; i += 3 * Math.max(1, Math.floor(got.length / 3 / 6)))
      flyers.push({ x: got[i], y: got[i + 1], z: got[i + 2], t: 0 });
  }

  return { update, launch };
}

// Clean ice: streaky blue with a sunset sheen at grazing angles and view-dependent glints.
export function createIce(scene, sunDir) {
  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      sunDir: { value: sunDir.clone() }, iceA: { value: new THREE.Color(0x5d9fd1) }, iceB: { value: new THREE.Color(0xbfe4ff) },
      sheen: { value: new THREE.Color(0xffa27a) }, uTime: { value: 0 },
    }]),
    vertexShader: /* glsl */`
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main() {
        vW = (modelMatrix * vec4(position, 1.)).xyz;
        vec4 mvPosition = viewMatrix * vec4(vW, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunDir, iceA, iceB, sheen;
      varying vec3 vW;
      #include <fog_pars_fragment>
      float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 v = normalize(cameraPosition - vW);
        float d = length(vW.xz);
        float streak = 0.5 + 0.5 * sin(vW.x * 0.09 + sin(vW.z * 0.06) * 2.5) * sin(vW.z * 0.05 + vW.x * 0.02);
        float scratch = smoothstep(0.97, 1.0, sin(vW.x * 1.7 + vW.z * 0.4 + sin(vW.z * 0.3) * 4.0)) * 0.15;
        vec3 col = mix(iceA, iceB, streak * 0.55 + smoothstep(${(LAKE_R - 14).toFixed(1)}, ${LAKE_R.toFixed(1)}, d) * 0.45 + scratch);
        vec3 r = reflect(-v, vec3(0., 1., 0.));
        float fres = pow(1. - max(v.y, 0.), 3.);
        col = mix(col, sheen, fres * 0.55) + vec3(1., 0.8, 0.6) * pow(max(dot(r, sunDir), 0.), 60.) * 0.8;
        vec2 g = floor(vW.xz * 5.);
        float glint = step(0.993, h21(g)) * pow(max(sin(dot(v, vec3(h21(g + 1.) * 50., 31., h21(g + 2.) * 50.))), 0.), 24.);
        gl_FragColor = vec4(col + glint * vec3(1., 0.95, 0.85), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const ice = new THREE.Mesh(new THREE.CircleGeometry(LAKE_R + 0.5, 96).rotateX(-Math.PI / 2), mat);
  scene.add(ice);
  return ice;
}
