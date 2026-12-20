// Procedural armoured knight: model, materials, and a keyframe pose animator.
import * as THREE from 'three';
import { metalRough, heraldry } from './textures.js';

let sharedRough = null;

export const STYLES = {
  player: { steel: '#aab1bb', rough: 0.3, cloth: '#8a1717', accent: '#e2c25a', trim: '#c9a24a', symbol: 'sun', eye: null, plume: '#b3121a', scale: 1, sword: 0.95 },
  knight: { steel: '#5d616a', rough: 0.34, cloth: '#22252b', accent: '#5c5f66', trim: '#55585e', symbol: 'cross', eye: '#ff3a1a', plume: null, scale: 1, sword: 0.9 },
  brute: { steel: '#7a6350', rough: 0.45, cloth: '#3a2416', accent: '#7a5a2a', trim: '#6a4d2e', symbol: 'chevron', eye: '#ff6a1a', plume: null, scale: 1.17, sword: 1.35, noShield: true },
  boss: { steel: '#34353c', rough: 0.24, cloth: '#4b0d10', accent: '#d4a83a', trim: '#d4a83a', symbol: 'sun', eye: '#ffb020', plume: null, scale: 1.5, sword: 1.55, crown: true, noShield: true },
};

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function joint(parent, name, x, y, z, order = 'XYZ') {
  const j = new THREE.Object3D();
  j.name = name;
  j.position.set(x, y, z);
  j.rotation.order = order;
  parent.add(j);
  return j;
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 14);

function buildSword(len, mats) {
  const g = new THREE.Group();
  const w = len > 1.2 ? 0.045 : 0.03;
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0);
  shape.lineTo(-w * 0.82, len * 0.86);
  shape.lineTo(0, len);
  shape.lineTo(w * 0.82, len * 0.86);
  shape.lineTo(w, 0);
  shape.closePath();
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.006, bevelSize: w * 0.55, bevelSegments: 1, curveSegments: 1 });
  blade.translate(0, 0, -0.002);
  blade.rotateX(Math.PI / 2); // length along +Z
  blade.rotateZ(Math.PI / 2); // edges up/down in hand space
  const bm = mesh(blade, mats.blade, 0, 0, 0.09);
  g.add(bm);
  const guard = mesh(new THREE.BoxGeometry(0.03, len > 1.2 ? 0.34 : 0.24, 0.035), mats.trim, 0, 0, 0.08);
  g.add(guard);
  const grip = mesh(new THREE.CylinderGeometry(0.017, 0.017, len > 1.2 ? 0.3 : 0.17, 10), mats.leather, 0, 0, len > 1.2 ? -0.06 : -0.005);
  grip.rotation.x = Math.PI / 2;
  g.add(grip);
  g.add(mesh(new THREE.SphereGeometry(0.03, 12, 10), mats.trim, 0, 0, len > 1.2 ? -0.23 : -0.1));
  const base = new THREE.Object3D(); base.position.z = 0.15; g.add(base);
  const tip = new THREE.Object3D(); tip.position.z = 0.09 + len; g.add(tip);
  return { group: g, base, tip };
}

function buildShield(style, mats) {
  const s = new THREE.Shape();
  s.moveTo(-0.3, 0.34);
  s.lineTo(0.3, 0.34);
  s.lineTo(0.3, 0.02);
  s.quadraticCurveTo(0.28, -0.32, 0, -0.5);
  s.quadraticCurveTo(-0.28, -0.32, -0.3, 0.02);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10 });
  const face = heraldry(style.cloth, style.accent, style.symbol);
  face.repeat.set(1 / 0.64, 1 / 0.88);
  face.offset.set(0.5, 0.52 / 0.88);
  const faceMat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.6, metalness: 0.15 });
  const m = new THREE.Mesh(geo, [faceMat, mats.trim]);
  m.castShadow = true;
  m.receiveShadow = true;
  const boss = mesh(new THREE.SphereGeometry(0.06, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.trim, 0, 0.08, 0.05);
  boss.rotation.x = Math.PI / 2;
  const g = new THREE.Group();
  g.add(m, boss);
  return g;
}

export function buildKnight(styleName) {
  const st = STYLES[styleName];
  if (!sharedRough) sharedRough = metalRough();
  const mats = {
    steel: new THREE.MeshStandardMaterial({ color: st.steel, metalness: 1, roughness: st.rough, roughnessMap: sharedRough }),
    dark: new THREE.MeshStandardMaterial({ color: '#1b1c20', metalness: 0.6, roughness: 0.6 }),
    trim: new THREE.MeshStandardMaterial({ color: st.trim, metalness: 1, roughness: 0.3 }),
    leather: new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.85 }),
    mail: new THREE.MeshStandardMaterial({ color: '#6d7078', metalness: 0.9, roughness: 0.65 }),
    cloth: new THREE.MeshStandardMaterial({ map: heraldry(st.cloth, st.accent, st.symbol), roughness: 0.95, side: THREE.DoubleSide }),
    cape: new THREE.MeshStandardMaterial({ color: st.cloth, roughness: 0.95, side: THREE.DoubleSide }),
    blade: new THREE.MeshStandardMaterial({ color: '#e6ebf2', metalness: 1, roughness: 0.12 }),
    eye: new THREE.MeshStandardMaterial({ color: '#000', emissive: st.eye || '#000', emissiveIntensity: st.eye ? 6 : 0 }),
  };

  const root = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(st.scale);
  root.add(model);

  const J = {};
  J.hips = joint(model, 'hips', 0, 0.98, 0, 'YXZ');
  // pelvis + skirt
  J.hips.add(mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.2, 18), mats.mail, 0, 0, 0));
  const skirt = mesh(new THREE.CylinderGeometry(0.21, 0.29, 0.3, 20, 1, true), mats.steel, 0, -0.1, 0);
  skirt.material = mats.steel;
  J.hips.add(skirt);
  const belt = mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 24), mats.leather, 0, 0.08, 0);
  belt.rotation.x = Math.PI / 2;
  J.hips.add(belt);

  J.spine = joint(J.hips, 'spine', 0, 0.1, 0, 'YXZ');
  const abd = mesh(cap(0.155, 0.08), mats.mail, 0, 0.1, 0);
  const chest = mesh(cap(0.19, 0.18), mats.steel, 0, 0.32, 0.01);
  chest.scale.set(1.28, 1, 0.86);
  J.spine.add(abd, chest);
  const ridge = mesh(new THREE.BoxGeometry(0.02, 0.32, 0.03), mats.steel, 0, 0.3, 0.17);
  ridge.rotation.x = -0.12;
  J.spine.add(ridge);
  // tabard (front + back)
  const tab = mesh(new THREE.PlaneGeometry(0.34, 0.66), mats.cloth, 0, 0.0, 0.2);
  tab.rotation.x = 0.06;
  J.spine.add(tab);
  const tabB = mesh(new THREE.PlaneGeometry(0.34, 0.5), mats.cape, 0, 0.05, -0.19);
  J.spine.add(tabB);
  // cape
  const capeGeo = new THREE.PlaneGeometry(0.5, 0.98, 6, 8);
  capeGeo.translate(0, -0.49, 0);
  const cp = capeGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), y = cp.getY(i);
    cp.setZ(i, -Math.cos((x / 0.25) * Math.PI * 0.5) * 0.05 - Math.abs(y) * 0.02 + Math.sin(x * 38) * 0.012 * Math.abs(y));
    cp.setX(i, x * (1 + Math.abs(y) * 0.35));
    if (styleName !== 'player' && y < -0.6) cp.setY(i, y + Math.sin(x * 40) * 0.06);
  }
  capeGeo.computeVertexNormals();
  const capePivot = joint(J.spine, 'cape', 0, 0.52, -0.17);
  capePivot.add(mesh(capeGeo, mats.cape));
  J.cape = capePivot;
  // gorget
  J.spine.add(mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.12, 16), mats.steel, 0, 0.53, 0));

  J.neck = joint(J.spine, 'neck', 0, 0.58, 0, 'YXZ');
  const helm = new THREE.Group();
  helm.position.y = 0.14;
  J.neck.add(helm);
  helm.add(mesh(new THREE.CylinderGeometry(0.128, 0.135, 0.24, 22), mats.steel, 0, 0, 0));
  helm.add(mesh(new THREE.SphereGeometry(0.128, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.steel, 0, 0.12, 0));
  const slit = mesh(new THREE.BoxGeometry(0.17, 0.022, 0.03), mats.eye, 0, 0.03, 0.125);
  helm.add(slit);
  helm.add(mesh(new THREE.BoxGeometry(0.012, 0.2, 0.025), mats.trim, 0, 0.01, 0.13));
  for (let k = 0; k < 6; k++) helm.add(mesh(new THREE.SphereGeometry(0.008, 6, 4), mats.dark, (k % 3 - 1) * 0.03, -0.05 - Math.floor(k / 3) * 0.03, 0.132));
  if (st.plume) {
    const plMat = new THREE.MeshStandardMaterial({ color: st.plume, roughness: 0.9 });
    for (let k = 0; k < 5; k++) {
      const p = mesh(new THREE.SphereGeometry(0.05, 10, 8), plMat, 0, 0.27 - k * 0.02, -0.02 - k * 0.055);
      p.scale.set(0.5, 1.1, 1.6);
      helm.add(p);
    }
  }
  if (st.crown) {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const sp = mesh(new THREE.ConeGeometry(0.025, 0.12, 6), mats.trim, Math.cos(a) * 0.12, 0.22, Math.sin(a) * 0.12);
      helm.add(sp);
    }
    const band = mesh(new THREE.TorusGeometry(0.128, 0.02, 8, 24), mats.trim, 0, 0.16, 0);
    band.rotation.x = Math.PI / 2;
    helm.add(band);
  }

  function arm(side) {
    const s = side === 'R' ? -1 : 1;
    const sh = joint(J.spine, 'shoulder' + side, s * 0.27, 0.47, 0, 'YXZ');
    const paul = mesh(new THREE.SphereGeometry(0.13, 18, 12, 0, Math.PI * 2, 0, Math.PI / 1.45), mats.steel, s * 0.02, 0.0, 0);
    paul.scale.set(1.15, 1.05, 1.1);
    paul.rotation.z = -s * 0.35;
    sh.add(paul);
    sh.add(mesh(cap(0.062, 0.18), mats.steel, 0, -0.15, 0));
    const el = joint(sh, 'elbow' + side, 0, -0.3, 0, 'XYZ');
    el.add(mesh(new THREE.SphereGeometry(0.07, 12, 10), mats.steel, 0, 0, 0));
    el.add(mesh(cap(0.058, 0.15), mats.steel, 0, -0.13, 0));
    const cuff = mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.08, 14), mats.steel, 0, -0.22, 0);
    el.add(cuff);
    const hand = joint(el, 'hand' + side, 0, -0.29, 0, 'XYZ');
    hand.add(mesh(new THREE.BoxGeometry(0.085, 0.11, 0.095), mats.steel, 0, -0.03, 0.01));
    J['shoulder' + side] = sh; J['elbow' + side] = el; J['wrist' + side] = hand;
  }
  arm('R'); arm('L');

  function leg(side) {
    const s = side === 'R' ? -1 : 1;
    const hp = joint(J.hips, 'hip' + side, s * 0.11, -0.05, 0, 'XYZ');
    hp.add(mesh(cap(0.085, 0.26), mats.steel, 0, -0.22, 0));
    const kn = joint(hp, 'knee' + side, 0, -0.45, 0, 'XYZ');
    const poleyn = mesh(new THREE.SphereGeometry(0.075, 12, 10), mats.steel, 0, 0, 0.03);
    poleyn.scale.set(1, 1, 1.2);
    kn.add(poleyn);
    kn.add(mesh(cap(0.068, 0.27), mats.steel, 0, -0.22, 0));
    const an = joint(kn, 'ankle' + side, 0, -0.45, 0, 'XYZ');
    const foot = mesh(new THREE.BoxGeometry(0.11, 0.08, 0.26), mats.steel, 0, -0.04, 0.05);
    an.add(foot);
    J['hip' + side] = hp; J['knee' + side] = kn; J['ankle' + side] = an;
  }
  leg('R'); leg('L');

  const sword = buildSword(st.sword, mats);
  sword.group.position.set(0, -0.05, 0.01);
  J.wristR.add(sword.group);

  let shield = null;
  if (!st.noShield) {
    shield = buildShield(st, mats);
    J.spine.add(shield);
  }

  const flashMats = [mats.steel, mats.mail];
  function setFlash(v, color = '#ffffff') {
    for (const m of flashMats) { m.emissive.set(color); m.emissiveIntensity = v; }
  }

  return { root, model, J, mats, sword, shield, setFlash, style: st };
}

// ---------------- poses ----------------
const UPPER = ['spine', 'neck', 'shoulderR', 'elbowR', 'wristR', 'shoulderL', 'elbowL', 'wristL'];
const LOWER = ['hips', 'hipR', 'kneeR', 'ankleR', 'hipL', 'kneeL', 'ankleL'];
const ALL = [...UPPER, ...LOWER];

export const IDLE = {
  spine: [0.06, 0.18, 0], neck: [0, -0.15, 0],
  shoulderR: [-0.45, -0.2, -0.12], elbowR: [-1.0, 0, 0], wristR: [0.75, 0, 0],
  shoulderL: [-0.35, 0.1, 0.2], elbowL: [-1.2, 0, 0], wristL: [0, 0, 0],
  hips: [0, 0, 0], hipR: [-0.12, 0, -0.06], kneeR: [0.28, 0, 0], ankleR: [-0.16, 0, 0],
  hipL: [0.18, 0, 0.06], kneeL: [0.22, 0, 0], ankleL: [-0.04, 0, 0], hipsY: -0.05,
};

const P = (o) => o;
export const CLIPS = {
  slash1: {
    dur: 0.52, hit: [0.17, 0.3],
    keys: [
      [0, P({})],
      [0.13, P({ spine: [0.05, -0.85, 0], shoulderR: [-1.4, -1.15, -0.25], elbowR: [-0.7, 0, 0], wristR: [1.35, 0, 0.3], shoulderL: [-0.4, 0.3, 0.2] })],
      [0.3, P({ spine: [0.12, 0.85, 0], shoulderR: [-1.45, 0.95, 0.1], elbowR: [-0.25, 0, 0], wristR: [1.45, 0, 0.3], shoulderL: [-0.3, 0.6, 0.4] })],
      [0.52, P({})],
    ],
  },
  slash2: {
    dur: 0.52, hit: [0.17, 0.3],
    keys: [
      [0, P({})],
      [0.13, P({ spine: [0.05, 0.75, 0], shoulderR: [-1.35, 1.05, 0.25], elbowR: [-1.3, 0, 0], wristR: [1.4, 0, -0.3], shoulderL: [-0.3, 0.4, 0.4] })],
      [0.3, P({ spine: [0.1, -0.85, 0], shoulderR: [-1.4, -1.25, -0.1], elbowR: [-0.2, 0, 0], wristR: [1.45, 0, -0.3] })],
      [0.52, P({})],
    ],
  },
  slash3: {
    dur: 0.78, hit: [0.3, 0.42],
    keys: [
      [0, P({})],
      [0.24, P({ spine: [-0.3, -0.15, 0], neck: [0.1, 0, 0], shoulderR: [-2.9, -0.1, -0.1], elbowR: [-1.3, 0, 0], wristR: [0.5, 0, 0], shoulderL: [-0.4, 0.4, 0.4], hipsY: -0.02 })],
      [0.4, P({ spine: [0.5, 0, 0], neck: [-0.3, 0, 0], shoulderR: [-1.15, 0.05, 0], elbowR: [-0.1, 0, 0], wristR: [1.35, 0, 0], shoulderL: [-0.2, 0.5, 0.3], hips: [0.1, 0, 0], hipR: [-0.75, 0, -0.05], kneeR: [0.6, 0, 0], ankleR: [0.1, 0, 0], hipL: [0.45, 0, 0.06], kneeL: [0.7, 0, 0], ankleL: [-0.3, 0, 0], hipsY: -0.18 })],
      [0.55, P({ spine: [0.45, 0, 0], neck: [-0.3, 0, 0], shoulderR: [-1.05, 0.05, 0], elbowR: [-0.1, 0, 0], wristR: [1.4, 0, 0], hips: [0.1, 0, 0], hipR: [-0.75, 0, -0.05], kneeR: [0.6, 0, 0], ankleR: [0.1, 0, 0], hipL: [0.45, 0, 0.06], kneeL: [0.7, 0, 0], ankleL: [-0.3, 0, 0], hipsY: -0.18 })],
      [0.78, P({})],
    ],
  },
  // enemy attacks: long, readable wind-up
  eSlash: {
    dur: 1.15, hit: [0.62, 0.74], telegraph: 0.5,
    keys: [
      [0, P({})],
      [0.55, P({ spine: [0.0, -0.95, 0], shoulderR: [-1.5, -1.2, -0.3], elbowR: [-0.8, 0, 0], wristR: [1.35, 0, 0.3] })],
      [0.74, P({ spine: [0.12, 0.85, 0], shoulderR: [-1.45, 0.95, 0.1], elbowR: [-0.25, 0, 0], wristR: [1.45, 0, 0.3] })],
      [1.15, P({})],
    ],
  },
  eChop: {
    dur: 1.5, hit: [0.92, 1.04], telegraph: 0.75,
    keys: [
      [0, P({})],
      [0.85, P({ spine: [-0.35, -0.1, 0], shoulderR: [-3.0, 0, -0.1], elbowR: [-1.2, 0, 0], wristR: [0.5, 0, 0], hipsY: -0.02 })],
      [1.04, P({ spine: [0.55, 0, 0], shoulderR: [-1.1, 0.05, 0], elbowR: [-0.1, 0, 0], wristR: [1.4, 0, 0], hips: [0.1, 0, 0], hipR: [-0.7, 0, 0], kneeR: [0.6, 0, 0], hipL: [0.45, 0, 0], kneeL: [0.7, 0, 0], hipsY: -0.18 })],
      [1.25, P({ spine: [0.5, 0, 0], shoulderR: [-1.0, 0.05, 0], elbowR: [-0.1, 0, 0], wristR: [1.4, 0, 0], hips: [0.1, 0, 0], hipR: [-0.7, 0, 0], kneeR: [0.6, 0, 0], hipL: [0.45, 0, 0], kneeL: [0.7, 0, 0], hipsY: -0.18 })],
      [1.5, P({})],
    ],
  },
  spin: {
    dur: 1.6, hit: [0.95, 1.3], telegraph: 0.7,
    keys: [
      [0, P({})],
      [0.85, P({ spine: [0.1, -1.1, 0], shoulderR: [-1.5, -1.3, -0.2], elbowR: [-0.3, 0, 0], wristR: [1.45, 0, 0.2], hipsY: -0.12, hipR: [-0.3, 0, -0.3], kneeR: [0.5, 0, 0], hipL: [0.3, 0, 0.3], kneeL: [0.5, 0, 0] })],
      [1.3, P({ spine: [0.1, 0.2, 0], shoulderR: [-1.5, -1.3, -0.2], elbowR: [-0.2, 0, 0], wristR: [1.45, 0, 0.2], hipsY: -0.12, hipR: [-0.3, 0, -0.3], kneeR: [0.5, 0, 0], hipL: [0.3, 0, 0.3], kneeL: [0.5, 0, 0] })],
      [1.6, P({})],
    ],
  },
  block: {
    dur: 0.12, hold: true,
    keys: [
      [0, P({})],
      [0.12, P({ spine: [0.12, 0.3, 0], neck: [0.05, -0.2, 0], shoulderL: [-1.0, -0.35, 0.15], elbowL: [-1.5, 0, 0], shoulderR: [-0.3, -0.45, -0.1], elbowR: [-1.25, 0, 0], wristR: [0.5, 0, 0], hipsY: -0.1, kneeR: [0.45, 0, 0], kneeL: [0.4, 0, 0], hipR: [-0.25, 0, -0.08], hipL: [0.1, 0, 0.08] })],
    ],
  },
  hit: {
    dur: 0.36,
    keys: [
      [0, P({})],
      [0.08, P({ spine: [-0.35, 0.35, 0.12], neck: [-0.35, 0.2, 0], shoulderR: [-0.2, -0.6, -0.4], elbowR: [-0.6, 0, 0], shoulderL: [-0.3, 0.6, 0.4] })],
      [0.36, P({})],
    ],
  },
  stagger: {
    dur: 1.3,
    keys: [
      [0, P({})],
      [0.15, P({ spine: [-0.45, -0.25, 0.2], neck: [-0.4, 0, 0], shoulderR: [-0.3, -0.9, -0.7], elbowR: [-0.3, 0, 0], wristR: [0.2, 0, 0], shoulderL: [-0.4, 0.9, 0.7], elbowL: [-0.4, -0.6, 0], hipsY: -0.12, kneeR: [0.5, 0, 0], kneeL: [0.4, 0, 0] })],
      [1.0, P({ spine: [-0.3, -0.15, 0.15], neck: [-0.3, 0, 0], shoulderR: [-0.3, -0.7, -0.6], elbowR: [-0.3, 0, 0], shoulderL: [-0.4, 0.8, 0.6], elbowL: [-0.4, -0.6, 0], hipsY: -0.1, kneeR: [0.45, 0, 0], kneeL: [0.4, 0, 0] })],
      [1.3, P({})],
    ],
  },
  roll: {
    dur: 0.62, fadeOut: 0,
    keys: [
      [0, P({ hipsY: -0.05 })],
      [0.1, P({ hips: [0.6, 0, 0], spine: [0.9, 0, 0], neck: [0.6, 0, 0], hipsY: -0.32, hipR: [-1.6, 0, 0], kneeR: [2.2, 0, 0], hipL: [-1.6, 0, 0], kneeL: [2.2, 0, 0], shoulderR: [-1.6, 0, 0], elbowR: [-1.4, 0, 0], shoulderL: [-1.4, 0.4, 0.2] })],
      [0.3, P({ hips: [3.1, 0, 0], spine: [0.9, 0, 0], neck: [0.6, 0, 0], hipsY: -0.48, hipR: [-1.7, 0, 0], kneeR: [2.3, 0, 0], hipL: [-1.7, 0, 0], kneeL: [2.3, 0, 0], shoulderR: [-1.6, 0, 0], elbowR: [-1.4, 0, 0], shoulderL: [-1.4, 0.4, 0.2] })],
      [0.48, P({ hips: [5.6, 0, 0], spine: [0.6, 0, 0], neck: [0.3, 0, 0], hipsY: -0.3, hipR: [-1.2, 0, 0], kneeR: [1.8, 0, 0], hipL: [-1.0, 0, 0], kneeL: [1.6, 0, 0], shoulderR: [-1.0, 0, 0], elbowR: [-1.2, 0, 0] })],
      [0.62, P({ hips: [Math.PI * 2, 0, 0], hipsY: -0.08 })],
    ],
  },
  death: {
    dur: 1.1, hold: true,
    keys: [
      [0, P({})],
      [0.25, P({ hips: [-0.3, 0, 0.1], spine: [-0.4, 0.3, 0.2], neck: [-0.5, 0, 0], hipsY: -0.2, kneeR: [0.9, 0, 0], kneeL: [1.0, 0, 0], hipR: [-0.5, 0, 0], hipL: [-0.4, 0, 0], shoulderR: [-0.6, -0.8, -0.8], shoulderL: [-0.5, 0.8, 0.8] })],
      [0.7, P({ hips: [-1.5, 0.2, 0.05], spine: [-0.1, 0.2, 0.1], neck: [-0.2, 0.5, 0], hipsY: -0.8, hipR: [-0.15, 0, -0.15], kneeR: [0.25, 0, 0], hipL: [-0.3, 0, 0.15], kneeL: [0.5, 0, 0], shoulderR: [-0.2, -1.2, -1.3], elbowR: [-0.3, 0, 0], shoulderL: [-0.3, 1.1, 1.2], elbowL: [-0.4, 0, 0] })],
      [1.1, P({ hips: [-1.5, 0.2, 0.05], spine: [-0.05, 0.2, 0.1], neck: [-0.1, 0.6, 0], hipsY: -0.84, hipR: [-0.1, 0, -0.15], kneeR: [0.15, 0, 0], hipL: [-0.25, 0, 0.15], kneeL: [0.4, 0, 0], shoulderR: [-0.1, -1.2, -1.4], elbowR: [-0.2, 0, 0], shoulderL: [-0.2, 1.1, 1.3], elbowL: [-0.3, 0, 0] })],
    ],
  },
};

// Fill in missing joints so every keyframe is complete.
for (const clip of Object.values(CLIPS)) {
  const usesLegs = clip.keys.some(([, p]) => LOWER.some((j) => p[j]) || p.hipsY != null);
  clip.joints = usesLegs ? ALL : UPPER;
  clip.usesLegs = usesLegs;
  for (const [, p] of clip.keys) {
    for (const j of clip.joints) if (!p[j]) p[j] = IDLE[j];
    if (usesLegs && p.hipsY == null) p.hipsY = IDLE.hipsY;
  }
}

const smooth = (u) => u * u * (3 - 2 * u);

export class Animator {
  constructor(knight) {
    this.k = knight;
    this.phase = Math.random() * 6;
    this.t = Math.random() * 10;
    this.speed = 0; this.side = 0;
    this.clip = null; this.name = null; this.ct = 0; this.rate = 1; this.w = 0;
    this.pose = {};
    for (const j of ALL) this.pose[j] = [0, 0, 0];
  }
  play(name, rate = 1) {
    this.clip = CLIPS[name];
    this.name = name;
    this.ct = 0;
    this.rate = rate;
    this.w = Math.max(this.w, 0.35);
  }
  stop() { this.clip = null; this.name = null; }
  get busy() { return !!this.clip && !this.clip.hold; }
  inHit() { return this.clip && this.clip.hit && this.ct >= this.clip.hit[0] && this.ct <= this.clip.hit[1]; }
  locomotion(out) {
    const sp = this.speed, sd = this.side;
    const amp = Math.min(1, Math.hypot(sp, sd));
    const p = this.phase;
    for (const j of ALL) { const v = IDLE[j]; out[j][0] = v[0]; out[j][1] = v[1]; out[j][2] = v[2]; }
    out.hipsY = IDLE.hipsY;
    const breathe = Math.sin(this.t * 2) * 0.02;
    out.spine[0] += breathe;
    out.shoulderR[0] -= breathe; out.shoulderL[0] -= breathe;
    if (amp > 0.02) {
      const fw = sp / (amp || 1), sw = sd / (amp || 1);
      const A = 0.55 * amp, s = Math.sin(p), c = Math.cos(p);
      out.hipR[0] = -s * A * fw - 0.05; out.hipL[0] = s * A * fw - 0.05;
      out.hipR[2] = s * A * 0.6 * sw - 0.04; out.hipL[2] = -s * A * 0.6 * sw + 0.04;
      out.kneeR[0] = 0.15 + Math.max(0, Math.sin(p + 1.3)) * 1.1 * amp;
      out.kneeL[0] = 0.15 + Math.max(0, Math.sin(p + 1.3 + Math.PI)) * 1.1 * amp;
      out.ankleR[0] = -0.1; out.ankleL[0] = -0.1;
      out.hipsY = -0.04 - Math.abs(c) * 0.05 * amp;
      out.spine[0] += 0.1 * amp * fw;
      out.spine[1] = 0.18 + s * 0.12 * amp;
      out.hips[1] = -s * 0.1 * amp;
      out.shoulderL[0] += s * 0.15 * amp;
    }
  }
  update(dt) {
    this.t += dt;
    const amp = Math.min(1.5, Math.hypot(this.speed, this.side));
    this.phase += dt * (amp > 0.02 ? 5.5 + amp * 3.5 : 0);
    const base = this.tmpBase || (this.tmpBase = (() => { const o = {}; for (const j of ALL) o[j] = [0, 0, 0]; return o; })());
    this.locomotion(base);

    let target = 0;
    let A = null;
    if (this.clip) {
      this.ct += dt * this.rate;
      const c = this.clip;
      if (this.ct >= c.dur) {
        if (c.hold) this.ct = c.dur;
        else {
          if (c.fadeOut === 0) this.w = 0;
          this.clip = null; this.name = null;
        }
      }
    }
    if (this.clip) {
      target = 1;
      const c = this.clip, keys = c.keys;
      let i = 0;
      while (i < keys.length - 2 && this.ct > keys[i + 1][0]) i++;
      const [t0, p0] = keys[i], [t1, p1] = keys[i + 1];
      const u = smooth(Math.min(1, Math.max(0, (this.ct - t0) / (t1 - t0 || 1))));
      A = { joints: c.joints, p0, p1, u, legs: c.usesLegs };
    }
    this.w += (target - this.w) * Math.min(1, dt * 18);
    const J = this.k.J;
    for (const j of ALL) {
      const b = base[j];
      let x = b[0], y = b[1], z = b[2];
      if (A && (A.legs || UPPER.includes(j))) {
        const a0 = A.p0[j], a1 = A.p1[j];
        const ax = a0[0] + (a1[0] - a0[0]) * A.u, ay = a0[1] + (a1[1] - a0[1]) * A.u, az = a0[2] + (a1[2] - a0[2]) * A.u;
        x += (ax - x) * this.w; y += (ay - y) * this.w; z += (az - z) * this.w;
      }
      J[j].rotation.set(x, y, z);
    }
    let hy = base.hipsY;
    if (A && A.legs) hy += ((A.p0.hipsY + (A.p1.hipsY - A.p0.hipsY) * A.u) - hy) * this.w;
    J.hips.position.y = 0.98 + hy;
    // shield: rests at the left side, comes up in front of the chest when blocking
    const sh = this.k.shield;
    if (sh) {
      const up = this.name === 'block' ? this.w : 0;
      this.sw = (this.sw || 0) + (up - (this.sw || 0)) * Math.min(1, dt * 20);
      const u = this.sw;
      sh.position.set(0.33 + (0.08 - 0.33) * u, 0.02 + (0.3 - 0.02) * u, 0.16 + (0.42 - 0.16) * u);
      sh.rotation.set(-0.05 * u + 0.08 * (1 - u), 1.05 * (1 - u) + 0.2 * u, 0.12 * (1 - u));
    }
    // cape flutters with movement
    J.cape.rotation.x = 0.12 + Math.min(1, amp) * 0.45 + Math.sin(this.t * 3 + this.phase) * 0.05;
  }
}
