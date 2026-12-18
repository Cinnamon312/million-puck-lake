import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The winter player rig from Blender (art/characters/player_winter): one mesh per body part, each pivoting at its
// joint. Animation is procedural: a skating stride, arm swing, crouch and lean, a jump tuck, sweeping, sitting, a
// wave, aiming and throwing. Knocked down, the limbs go floppy: each joint becomes a loose spring that flails in
// the air and jolts on every bounce (the body itself tumbles in combat.js).
const JOINTS = ['hips', 'torso', 'head', 'upperArm_R', 'foreArm_R', 'upperArm_L', 'foreArm_L', 'thigh_R', 'shin_R', 'thigh_L', 'shin_L'];
export const ARM_MATS = ['Mitten', 'Cuff', 'Sleeve'];
const BODY = 0.9; // body centre above the feet; body is the group combat.js tumbles

const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });

// Each body part arrives as one mesh per material (~42 draw calls a character). Bake every part into a single
// vertex-coloured mesh (11 draw calls), with this character's jacket colour.
function bakeParts(j, jacketColor) {
  for (const n of JOINTS) {
    const prims = j[n].children.filter(o => o.isMesh);
    if (!prims.length) continue;
    const parts = prims.map(o => {
      const g = o.geometry.clone().applyMatrix4(o.matrix), c = new THREE.Color().copy(o.material.name === 'Jacket' && jacketColor ? new THREE.Color(jacketColor) : o.material.color);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g.index ? g.toNonIndexed() : g;
    });
    const m = new THREE.Mesh(mergeGeometries(parts), skin);
    m.castShadow = true;
    for (const o of prims) j[n].remove(o);
    j[n].add(m);
  }
}

export function makeCharacter(template, jacketColor = null) {
  const root = template.clone(true), j = {}, body = new THREE.Group();
  root.position.y = -BODY;
  body.add(root);
  root.traverse(o => { if (JOINTS.includes(o.name) && !j[o.name]) j[o.name] = o; }); // a joint node comes before its primitives' meshes
  if (JOINTS.some(n => !j[n])) console.warn('character rig is missing joints', JOINTS.filter(n => !j[n]));
  else bakeParts(j, jacketColor);
  const hipY = j.hips.position.y;
  const target = {}, vel = {}; // joint -> [x, y, z] rotation the pose wants this frame / ragdoll joint spin
  for (const n of JOINTS) vel[n] = [0, 0, 0];
  let phase = 0, held = null;

  // Hold a weapon (a viewmodel clone with the arms hidden): put its grip in the right hand, barrel forward.
  function hold(model, grip) {
    if (held) root.remove(held);
    held = null;
    if (!model) return;
    held = model;
    held.position.set(0.17 - grip[0], 1.3 - grip[1], -0.42 - grip[2]);
    root.add(held);
  }

  // pose: { speed, sweeping, waving, airborne, seated, lookYaw, aiming, throwing (0..1), rag, impact }
  function update(dt, t, pose = {}) {
    const { speed = 0, sweeping = false, waving = false, airborne = false, seated = false, lookYaw = 0, aiming = false, throwing = 0, rag = false, impact = 0 } = pose;
    if (held) held.visible = (aiming || throwing > 0) && !rag;
    const T = target;
    for (const n of JOINTS) T[n] = [0, 0, 0];
    if (rag) { // limp spread-eagle that flails while airborne
      const f = airborne ? Math.sin(t * 15) : 0, g = airborne ? Math.cos(t * 13) : 0;
      T.head = [0.25, 0, 0.2 * f];
      T.upperArm_R = [0.4 + 0.9 * f, 0, -1.2 - 0.3 * g]; T.upperArm_L = [0.4 - 0.9 * f, 0, 1.2 + 0.3 * g];
      T.foreArm_R = [0.7, 0, 0]; T.foreArm_L = [0.7, 0, 0];
      T.thigh_R = [0.5 + 0.6 * g, 0, 0.35]; T.thigh_L = [0.5 - 0.6 * g, 0, -0.35];
      T.shin_R = [-0.7, 0, 0]; T.shin_L = [-0.7, 0, 0];
      const kick = impact * 0.9;
      for (const n of JOINTS) {
        const r = j[n].rotation, v = vel[n], g2 = T[n];
        if (kick) for (let i = 0; i < 3; i++) v[i] += (Math.random() - 0.5) * kick;
        v[0] += ((g2[0] - r.x) * 70 - v[0] * 5) * dt; v[1] += ((g2[1] - r.y) * 70 - v[1] * 5) * dt; v[2] += ((g2[2] - r.z) * 70 - v[2] * 5) * dt;
        r.x += v[0] * dt; r.y += v[1] * dt; r.z += v[2] * dt;
      }
      j.hips.position.y += (hipY - j.hips.position.y) * Math.min(1, dt * 10);
      return;
    }
    for (const n of JOINTS) vel[n].fill(0);
    const k = seated ? 0 : Math.min(1, speed / 7);           // how hard we're skating
    phase += dt * (1.6 + speed * 0.55);
    const s = Math.sin(phase), push = Math.max(0, s), back = Math.max(0, -s), breathe = Math.sin(t * 1.7) * 0.025;
    T.torso = [-0.42 * k + breathe, s * 0.1 * k, 0];         // lean into the stride, shoulders counter-rotate
    T.head = [0.3 * k, lookYaw, 0];
    T.hips = [0, -s * 0.14 * k, 0];
    // skating: each leg pushes out and back in turn while the other recovers under the body; knees stay bent
    T.thigh_R = [0.25 * k - 0.5 * k * push + 0.35 * k * back, 0, 0.32 * k * push];
    T.thigh_L = [0.25 * k - 0.5 * k * back + 0.35 * k * push, 0, -0.32 * k * back];
    T.shin_R = [-0.25 * k - 0.45 * k * back, 0, 0];
    T.shin_L = [-0.25 * k - 0.45 * k * push, 0, 0];
    T.upperArm_R = [0.75 * k * s + breathe, 0, -0.1 * k];
    T.upperArm_L = [-0.75 * k * s + breathe, 0, 0.1 * k];
    T.foreArm_R = [0.35 + 0.3 * k, 0, 0];
    T.foreArm_L = [0.35 + 0.3 * k, 0, 0];
    if (airborne) { T.thigh_R[0] = T.thigh_L[0] = 0.7; T.shin_R[0] = T.shin_L[0] = -1.0; T.upperArm_R[2] = 0.6; T.upperArm_L[2] = -0.6; }
    if (sweeping) {                                           // both hands forward, sweeping side to side
      const w = Math.sin(t * 11);
      T.torso = [-0.35, w * 0.35, 0];
      T.upperArm_R = [1.0, 0, -0.45]; T.upperArm_L = [1.0, 0, 0.45];
      T.foreArm_R = [0.5, 0, 0]; T.foreArm_L = [0.5, 0, 0];
    }
    if (aiming) {                                             // weapon up at the shoulder, both hands on it
      T.torso = [-0.12 * k, 0.15, 0]; T.head = [0.05, -0.1, 0];
      T.upperArm_R = [1.25, 0, -0.1]; T.foreArm_R = [0.45, 0, 0];
      T.upperArm_L = [1.35, 0, 0.6]; T.foreArm_L = [0.25, 0, -0.2];
    }
    if (throwing > 0) {                                       // wind up and fling it overarm
      const u = 1 - throwing / 0.35;
      T.upperArm_R = [u < 0.4 ? -1.2 : 2.4 - u * 1.2, 0, -0.3]; T.foreArm_R = [u < 0.4 ? 1.2 : 0.2, 0, 0];
      T.torso = [-0.2, u < 0.4 ? 0.4 : -0.4, 0];
    }
    if (seated) { T.thigh_R[0] = T.thigh_L[0] = 1.45; T.shin_R[0] = T.shin_L[0] = -1.45; T.torso[0] = 0.05; T.upperArm_R = [0.9, 0, -0.2]; T.upperArm_L = [0.9, 0, 0.2]; }
    if (waving) { T.upperArm_R = [0.2, 0, 2.5]; T.foreArm_R = [0, 0, 0.3 + Math.sin(t * 9) * 0.45]; }
    const a = 1 - Math.exp(-dt * 14);
    for (const n of JOINTS) {
      const r = j[n].rotation, g = T[n];
      r.x += (g[0] - r.x) * a; r.y += (g[1] - r.y) * a; r.z += (g[2] - r.z) * a;
    }
    j.hips.position.y += ((seated ? hipY - 0.45 : hipY - 0.1 * k - (airborne ? 0 : Math.abs(s) * 0.03 * k)) - j.hips.position.y) * a;
  }
  return { body, root, joints: j, update, hold };
}
