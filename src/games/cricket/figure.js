// Procedural cricketer: model + pose library (batting, bowling, fielding, keeping).
import * as THREE from 'three';

const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}
function joint(parent, x, y, z, order = 'XYZ') {
  const j = new THREE.Object3D();
  j.position.set(x, y, z);
  j.rotation.order = order;
  parent.add(j);
  return j;
}

const SKINS = ['#8d5a3b', '#6e4326', '#c58c62', '#a66e48', '#e2b48f', '#5a3620'];
const matCache = new Map();
function mat(color, rough = 0.8, extra = {}) {
  const key = color + rough + JSON.stringify(extra);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }));
  return matCache.get(key);
}

export function buildPlayer({ kit, trim, pants, capColor, whites = false, role = 'field', skin }) {
  const skinC = skin || SKINS[Math.floor(Math.random() * SKINS.length)];
  const shirt = mat(whites ? '#f3efe2' : kit, 0.75);
  const trimM = mat(trim, 0.7);
  const pantsM = mat(whites ? '#ece7d8' : pants, 0.8);
  const skinM = mat(skinC, 0.6);
  const shoe = mat('#f4f4f4', 0.5);
  const padM = mat('#f6f6f2', 0.6);
  const helmetM = mat(whites ? '#1b2a4a' : capColor, 0.35, { metalness: 0.2 });
  const grillM = mat('#9aa0aa', 0.3, { metalness: 0.9 });

  const root = new THREE.Group();
  const J = {};
  J.hips = joint(root, 0, 0.95, 0, 'YXZ');
  J.hips.add(mesh(cap(0.15, 0.1), pantsM, 0, 0, 0));
  J.spine = joint(J.hips, 0, 0.08, 0, 'YXZ');
  const torso = mesh(cap(0.165, 0.3), shirt, 0, 0.27, 0);
  torso.scale.set(1.18, 1, 0.78);
  J.spine.add(torso);
  J.spine.add(mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 14), trimM, 0, 0.5, 0.015)).children;
  const collar = J.spine.children[J.spine.children.length - 1];
  collar.rotation.x = Math.PI / 2;
  // shoulder stripe in trim colour
  const stripe = mesh(new THREE.BoxGeometry(0.42, 0.04, 0.27), trimM, 0, 0.43, 0);
  J.spine.add(stripe);
  J.neck = joint(J.spine, 0, 0.53, 0, 'YXZ');
  J.neck.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), skinM, 0, 0.03, 0));
  const head = mesh(new THREE.SphereGeometry(0.11, 16, 12), skinM, 0, 0.15, 0.005);
  head.scale.set(0.95, 1.1, 1);
  J.neck.add(head);
  if (role === 'bat' || role === 'keep') {
    const dome = mesh(new THREE.SphereGeometry(0.135, 18, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), helmetM, 0, 0.17, -0.005);
    J.neck.add(dome);
    const peak = mesh(new THREE.BoxGeometry(0.2, 0.012, 0.08), helmetM, 0, 0.2, 0.13);
    peak.rotation.x = 0.25;
    J.neck.add(peak);
    for (let k = 0; k < 3; k++) {
      const bar = mesh(new THREE.TorusGeometry(0.115, 0.006, 4, 16, Math.PI), grillM, 0, 0.11 - k * 0.04, 0.02);
      bar.rotation.x = Math.PI / 2 + 0.1; bar.rotation.z = Math.PI;
      J.neck.add(bar);
    }
  } else {
    const capM = mat(whites ? capColor : capColor, 0.7);
    J.neck.add(mesh(new THREE.SphereGeometry(0.118, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.1), capM, 0, 0.18, -0.005));
    const brim = mesh(new THREE.BoxGeometry(0.17, 0.01, 0.1), capM, 0, 0.19, 0.13);
    brim.rotation.x = 0.12;
    J.neck.add(brim);
  }

  function arm(side) {
    const s = side === 'R' ? -1 : 1;
    const sh = joint(J.spine, s * 0.21, 0.44, 0, 'YXZ');
    sh.add(mesh(cap(0.058, 0.2), shirt, 0, -0.13, 0));
    const el = joint(sh, 0, -0.28, 0, 'XYZ');
    el.add(mesh(cap(0.048, 0.18), whites ? shirt : skinM, 0, -0.12, 0));
    const hand = joint(el, 0, -0.26, 0, 'XYZ');
    const gloveM = role === 'bat' ? padM : role === 'keep' ? mat('#e8c27a', 0.7) : skinM;
    const gsz = role === 'keep' ? 1.6 : role === 'bat' ? 1.25 : 1;
    hand.add(mesh(new THREE.BoxGeometry(0.07 * gsz, 0.09 * gsz, 0.07 * gsz), gloveM, 0, -0.03, 0));
    J['shoulder' + side] = sh; J['elbow' + side] = el; J['hand' + side] = hand;
  }
  arm('R'); arm('L');

  function leg(side) {
    const s = side === 'R' ? -1 : 1;
    const hp = joint(J.hips, s * 0.1, -0.06, 0, 'YXZ');
    hp.add(mesh(cap(0.075, 0.28), pantsM, 0, -0.22, 0));
    const kn = joint(hp, 0, -0.44, 0, 'XYZ');
    kn.add(mesh(cap(0.06, 0.28), pantsM, 0, -0.21, 0));
    if (role === 'bat' || role === 'keep') {
      const pad = mesh(new THREE.BoxGeometry(0.16, 0.5, 0.1), padM, 0, -0.18, 0.06);
      kn.add(pad);
      const kneeRoll = mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), padM, 0, 0.04, 0.06);
      kn.add(kneeRoll);
    }
    const an = joint(kn, 0, -0.44, 0, 'XYZ');
    an.add(mesh(new THREE.BoxGeometry(0.1, 0.07, 0.25), shoe, 0, -0.025, 0.05));
    J['hip' + side] = hp; J['knee' + side] = kn; J['ankle' + side] = an;
  }
  leg('R'); leg('L');

  let bat = null, batTip = null;
  if (role === 'bat') {
    bat = new THREE.Group();
    const willow = mat('#e6cf98', 0.55);
    const blade = mesh(new THREE.BoxGeometry(0.108, 0.56, 0.05), willow, 0, -0.42, 0.01);
    bat.add(blade);
    const spine = mesh(new THREE.BoxGeometry(0.04, 0.5, 0.03), willow, 0, -0.42, -0.025);
    bat.add(spine);
    bat.add(mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 8), mat('#1a1a1a', 0.8), 0, -0.02, 0));
    const sticker = mesh(new THREE.BoxGeometry(0.1, 0.12, 0.002), mat(trim, 0.5), 0, -0.3, 0.036);
    bat.add(sticker);
    batTip = new THREE.Object3D(); batTip.position.y = -0.68; bat.add(batTip);
    J.handR.add(bat);
  }

  const cur = {};
  const ALL = ['hips', 'spine', 'neck', 'shoulderR', 'elbowR', 'handR', 'shoulderL', 'elbowL', 'handL', 'hipR', 'kneeR', 'ankleR', 'hipL', 'kneeL', 'ankleL'];
  for (const j of ALL) cur[j] = [0, 0, 0];
  cur.hipsY = 0;

  return {
    root, J, bat, batTip,
    wrap(name, axis, delta) { cur[name][axis] += delta; },
    // blend towards a target pose; k = 1 snaps
    setPose(p, k = 1) {
      for (const j of ALL) {
        const v = p[j] || ZERO;
        const c = cur[j];
        c[0] += (v[0] - c[0]) * k; c[1] += (v[1] - c[1]) * k; c[2] += (v[2] - c[2]) * k;
        J[j].rotation.set(c[0], c[1], c[2]);
      }
      cur.hipsY += ((p.hipsY || 0) - cur.hipsY) * k;
      J.hips.position.y = 0.95 + cur.hipsY;
    },
  };
}
const ZERO = [0, 0, 0];

// ---------------- pose library ----------------
const L = (a, b, t) => a + (b - a) * t;
export function lerpPose(a, b, t) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 'hipsY') { o.hipsY = L(a.hipsY || 0, b.hipsY || 0, t); continue; }
    const x = a[k] || ZERO, y = b[k] || ZERO;
    o[k] = [L(x[0], y[0], t), L(x[1], y[1], t), L(x[2], y[2], t)];
  }
  return o;
}
const smooth = (u) => u * u * (3 - 2 * u);
export function keyframes(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, p0] = keys[i], [t1, p1] = keys[i + 1];
    if (t <= t1) return lerpPose(p0, p1, smooth((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
}

export const POSE = {
  stand: (t = 0) => ({ spine: [0.02 + Math.sin(t * 2) * 0.01, 0, 0], shoulderR: [0.05, 0, -0.08], shoulderL: [0.05, 0, 0.08], elbowR: [-0.15, 0, 0], elbowL: [-0.15, 0, 0], hipR: [0, 0, -0.03], hipL: [0, 0, 0.03] }),
  ready: (t = 0) => ({ spine: [0.45, 0, 0], neck: [-0.35, 0, 0], shoulderR: [-0.7, 0.1, -0.1], shoulderL: [-0.7, -0.1, 0.1], elbowR: [-0.5, 0, 0], elbowL: [-0.5, 0, 0], hipR: [-0.55, 0, -0.2], hipL: [-0.55, 0, 0.2], kneeR: [0.95, 0, 0], kneeL: [0.95, 0, 0], ankleR: [-0.3, 0, 0], ankleL: [-0.3, 0, 0], hipsY: -0.18 + Math.sin(t * 3) * 0.01 }),
  keeper: () => ({ spine: [0.55, 0, 0], neck: [-0.5, 0, 0], shoulderR: [-0.95, 0.15, -0.15], shoulderL: [-0.95, -0.15, 0.15], elbowR: [-0.5, 0, 0], elbowL: [-0.5, 0, 0], hipR: [-1.5, 0, -0.45], hipL: [-1.5, 0, 0.45], kneeR: [2.1, 0, 0], kneeL: [2.1, 0, 0], ankleR: [-0.6, 0, 0], ankleL: [-0.6, 0, 0], hipsY: -0.52 }),
  run(phase, amt = 1) {
    const s = Math.sin(phase), c = Math.cos(phase);
    return {
      spine: [0.22 * amt, s * 0.12, 0], neck: [-0.15 * amt, -s * 0.1, 0],
      shoulderR: [s * 0.9 * amt, 0, -0.12], shoulderL: [-s * 0.9 * amt, 0, 0.12], elbowR: [-1.3 * amt, 0, 0], elbowL: [-1.3 * amt, 0, 0],
      hipR: [-s * 0.9 * amt - 0.1, 0, 0], hipL: [s * 0.9 * amt - 0.1, 0, 0],
      kneeR: [Math.max(0, Math.sin(phase + 1.4)) * 1.5 * amt + 0.1, 0, 0], kneeL: [Math.max(0, Math.sin(phase + 1.4 + Math.PI)) * 1.5 * amt + 0.1, 0, 0],
      hipsY: -0.04 - Math.abs(c) * 0.05 * amt,
    };
  },
  celebrate: (t) => ({ spine: [-0.2, 0, 0], neck: [-0.3, 0, 0], shoulderR: [-2.9, 0, -0.35 + Math.sin(t * 9) * 0.2], shoulderL: [-2.9, 0, 0.35 - Math.sin(t * 9) * 0.2], elbowR: [-0.2, 0, 0], elbowL: [-0.2, 0, 0], hipsY: Math.max(0, Math.sin(t * 9)) * 0.12 }),
  appeal: (t) => ({ spine: [-0.25, 0, 0], neck: [-0.4, 0, 0], shoulderR: [-2.6, 0.3, -0.2], shoulderL: [-0.4, 0, 0.5], elbowR: [-0.3, 0, 0], kneeL: [0.4, 0, 0], hipL: [-0.4, 0, 0], hipsY: Math.max(0, Math.sin(t * 5)) * 0.05 }),
  dejected: () => ({ spine: [0.35, 0, 0], neck: [0.5, 0, 0], shoulderR: [0.1, 0, -0.05], shoulderL: [0.1, 0, 0.05], elbowR: [-0.1, 0, 0], elbowL: [-0.1, 0, 0] }),
  catchHigh: () => ({ spine: [-0.1, 0, 0], neck: [-0.6, 0, 0], shoulderR: [-2.8, 0.2, -0.1], shoulderL: [-2.8, -0.2, 0.1], elbowR: [-0.4, 0, 0], elbowL: [-0.4, 0, 0] }),
  pickup: () => ({ spine: [1.2, 0, 0], neck: [-0.6, 0, 0], shoulderR: [-1.2, 0, 0], shoulderL: [-1.0, 0, 0.2], hipR: [-0.9, 0, 0], hipL: [-0.4, 0, 0], kneeR: [1.2, 0, 0], kneeL: [0.6, 0, 0], hipsY: -0.3 }),
  throwArm: (u) => keyframes([
    [0, { spine: [0, -0.5, 0], shoulderR: [1.2, -0.6, -0.4], elbowR: [-1.4, 0, 0], shoulderL: [-1.4, 0.4, 0.3] }],
    [0.5, { spine: [0.2, 0.4, 0], shoulderR: [-3.2, 0.3, -0.2], elbowR: [-0.4, 0, 0], shoulderL: [-0.2, 0, 0.3] }],
    [1, { spine: [0.3, 0.6, 0], shoulderR: [-1.0, 0.5, 0], elbowR: [-0.2, 0, 0], shoulderL: [0.2, 0, 0.2] }],
  ], u),
};

// Batter faces the off side; the bowler is towards local +X.
const BAT_STANCE = { spine: [0.38, 0.1, 0], neck: [-0.15, 1.25, 0], shoulderR: [-0.35, 0.45, 0], shoulderL: [-0.45, 0.25, 0.05], elbowR: [-0.45, 0, 0], elbowL: [-0.55, 0, 0], hipR: [-0.2, 0, -0.18], hipL: [-0.2, 0, 0.18], kneeR: [0.4, 0, 0], kneeL: [0.4, 0, 0], ankleR: [-0.2, 0, 0], ankleL: [-0.2, 0, 0], hipsY: -0.07 };
const BACKLIFT = { spine: [0.3, -0.35, 0], neck: [-0.1, 1.35, 0], shoulderR: [-1.7, -0.9, 0], shoulderL: [-1.5, -1.0, 0.1], elbowR: [-0.9, 0, 0], elbowL: [-0.8, 0, 0], hipR: [-0.2, 0, -0.18], hipL: [-0.25, 0, 0.32], kneeR: [0.45, 0, 0], kneeL: [0.3, 0, 0], hipsY: -0.06 };
export function batPose(state, u, opts = {}) {
  const { dir = 0, shot = 'ground' } = opts;
  if (state === 'stance') return BAT_STANCE;
  if (state === 'backlift') return lerpPose(BAT_STANCE, BACKLIFT, smooth(Math.min(1, u)));
  if (state === 'leave') return lerpPose(BAT_STANCE, { ...BACKLIFT, shoulderR: [-2.4, -0.4, 0], shoulderL: [-2.3, -0.5, 0], elbowR: [-1.2, 0, 0], elbowL: [-1.2, 0, 0] }, smooth(Math.min(1, u)));
  // swing: 0 backlift -> 0.45 impact -> 1 follow-through
  const yawImpact = dir === -1 ? 0.15 : dir === 1 ? 1.1 : 0.6;
  const spineEnd = dir === 1 ? 1.0 : dir === -1 ? 0.1 : 0.5;
  const high = shot === 'loft' ? -2.9 : shot === 'defend' ? -0.9 : -2.3;
  const stride = dir === 1 && shot !== 'defend' ? 0.15 : 0.55;
  const impact = {
    spine: [0.45, 0.1, 0], neck: [0.1, 1.2, 0],
    shoulderR: [-0.55, yawImpact, 0], shoulderL: [-0.6, yawImpact - 0.15, 0.05], elbowR: [-0.15, 0, 0], elbowL: [-0.25, 0, 0],
    hipR: [-0.15, 0, -0.15], hipL: [-0.35, 0, stride], kneeR: [0.35, 0, 0], kneeL: [0.6, 0, 0], ankleL: [-0.3, 0, 0], hipsY: -0.12,
  };
  const follow = shot === 'defend' ? { ...impact, shoulderR: [-0.75, yawImpact, 0], shoulderL: [-0.8, yawImpact - 0.15, 0.05], elbowR: [-0.5, 0, 0], elbowL: [-0.6, 0, 0] } : {
    spine: [0.15, spineEnd, 0], neck: [-0.2, 0.9, 0],
    shoulderR: [high, yawImpact + 0.6, 0], shoulderL: [high + 0.1, yawImpact + 0.4, 0.1], elbowR: [-0.7, 0, 0], elbowL: [-0.6, 0, 0],
    hipR: [-0.1, 0.2, -0.15], hipL: [-0.35, 0, stride], kneeR: [0.5, 0, 0], kneeL: [0.4, 0, 0], ankleR: [0.5, 0, 0], hipsY: -0.1,
  };
  return keyframes([[0, BACKLIFT], [0.45, impact], [1, follow]], u);
}

// Bowling action: u 0..1 from the gather to the follow-through (release ~0.55).
export function bowlPose(u, spin = false) {
  const arm = spin ? 0.85 : 1;
  return keyframes([
    [0, { spine: [0.15, 0, 0], shoulderR: [0.6, 0, -0.1], shoulderL: [-0.6, 0, 0.1], elbowR: [-0.8, 0, 0], elbowL: [-0.8, 0, 0], hipR: [-0.6, 0, 0], kneeR: [1.2, 0, 0], hipL: [0.3, 0, 0], kneeL: [0.4, 0, 0], hipsY: 0.12 }],
    [0.3, { spine: [-0.25, -0.9, 0], neck: [0, 0.9, 0], shoulderR: [1.6 * arm, 0, -0.15], shoulderL: [-2.7, 0.3, 0.2], elbowR: [-0.1, 0, 0], elbowL: [-0.1, 0, 0], hipR: [0.3, 0, 0], kneeR: [0.4, 0, 0], hipL: [-0.9, 0, 0], kneeL: [0.3, 0, 0], hipsY: 0.05 }],
    [0.55, { spine: [0.1, -0.2, 0], neck: [0, 0.3, 0], shoulderR: [3.4 * arm, 0, -0.1], shoulderL: [-1.0, 0.5, 0.4], elbowR: [-0.05, 0, 0], elbowL: [-0.4, 0, 0], hipR: [0.5, 0, 0], kneeR: [0.2, 0, 0], hipL: [-0.7, 0, 0], kneeL: [0.1, 0, 0], hipsY: -0.04 }],
    [1, { spine: [0.75, 0.6, 0], neck: [-0.4, -0.3, 0], shoulderR: [5.6 * arm, 0, 0.2], shoulderL: [0.6, 0, 0.3], elbowR: [-0.2, 0, 0], elbowL: [-0.4, 0, 0], hipR: [-0.9, 0, 0], kneeR: [0.6, 0, 0], hipL: [0.3, 0, 0], kneeL: [0.5, 0, 0], hipsY: -0.12 }],
  ], u);
}
