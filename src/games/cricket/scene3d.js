// 3D match controller: renders the stadium and players, plays every ball, and drives the rules engine.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildStadium, BOUNDARY, STUMPS_Z } from './stadium.js';
import { buildPlayer, POSE, batPose, bowlPose } from './figure.js';
import * as E from './engine.js';
import { TEAMS } from './teams.js';
import { createCrowdAudio, sayCommentary, sfxCricket } from './crowdAudio.js';

const BAT_Z = -9.15;          // striker's stance
const CONTACT_Z = -8.75;      // where bat meets ball
const SPEED_SCALE = 0.6;      // slows deliveries down so they're playable
const SWING_LEAD = 0.17;      // seconds from key press to bat impact
const LEG_SPINNERS = ['Kuldeep Yadav', 'Adam Zampa', 'Adil Rashid', 'Abrar Ahmed', 'Shadab Khan', 'Graeme Cremer', 'Wellington Masakadza'];

export const DELIVERIES = {
  pace: [
    { key: 'good', label: 'Good length', z: -4.6, x: -0.18 },
    { key: 'yorker', label: 'Yorker', z: -8.4, x: 0 },
    { key: 'bouncer', label: 'Bouncer', z: 0.2, x: -0.05 },
    { key: 'slower', label: 'Slower ball', z: -5.2, x: -0.1 },
  ],
  spin: [
    { key: 'stock', label: 'Stock ball', z: -4.8, x: -0.2 },
    { key: 'flighted', label: 'Flighted', z: -5.8, x: -0.3 },
    { key: 'quicker', label: 'Quicker one', z: -4.0, x: 0 },
    { key: 'arm', label: 'Arm ball', z: -4.4, x: 0.02 },
  ],
};
const ZONES = {
  good: { z: [-5.6, -3.4], x: [-0.36, -0.04] }, yorker: { z: [-9.0, -8.1], x: [-0.15, 0.15] }, bouncer: { z: [-1.6, 1.4], x: [-0.4, 0.3] }, slower: { z: [-6.0, -3.6], x: [-0.3, 0.1] },
  stock: { z: [-5.6, -3.6], x: [-0.4, 0.05] }, flighted: { z: [-6.6, -4.6], x: [-0.45, 0.05] }, quicker: { z: [-5.0, -3.4], x: [-0.15, 0.15] }, arm: { z: [-5.0, -3.6], x: [-0.12, 0.12] },
};
const rand = (a, b) => a + Math.random() * (b - a);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createCricketScene(host, cb) {
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
  const quality = isTouch ? 'low' : 'high';
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1.2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 4000);
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(new THREE.Scene(), camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.5, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let portrait = false;
  let zoom = null; // telephoto field of view for the batting camera, or null for the normal lens
  function targetFov() { return zoom ?? (portrait ? 66 : 50); }
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h); composer.setSize(w, h);
    camera.aspect = w / h;
    portrait = w / h < 0.9;
    camera.fov = targetFov();
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ---------------- world ----------------
  let S = null;          // stadium
  let scene = null;
  let crowdAudio = null;
  let m = null;          // match
  let userBats = false;
  const figs = { batters: [], fielders: [], bowler: null, keeper: null, umpires: [] };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshStandardMaterial({ color: '#b3121a', roughness: 0.35 }));
  ball.castShadow = true;
  const trailN = 9;
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trailN * 3), 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(trailN * 3), 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 }));
  trail.frustumCulled = false;
  const marker = new THREE.Group();
  {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.36, 32), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.95 }));
    ring.rotation.x = -Math.PI / 2;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), new THREE.MeshBasicMaterial({ color: '#ff5a3a' }));
    dot.rotation.x = -Math.PI / 2;
    marker.add(ring, dot);
    marker.position.y = 0.03;
  }
  const bounceMark = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.13, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 }));
  bounceMark.rotation.x = -Math.PI / 2;

  function buildWorld(light, teamA, teamB) {
    if (scene) scene.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    S = buildStadium(renderer, { light, colorsA: teamA.colors, colorsB: teamB.colors, quality });
    scene = S.scene;
    renderPass.scene = scene;
    renderer.toneMappingExposure = light === 'night' ? 0.85 : light === 'dusk' ? 0.5 : 0.42;
    bloom.strength = light === 'night' ? 0.55 : 0.3;
    scene.add(ball, trail, marker, bounceMark);
    ball.material.color.set(light === 'day' ? '#a3121a' : '#f6f6f6');
    marker.visible = false;
  }

  // ---------------- figures ----------------
  function clearFigs() {
    for (const f of [...figs.batters, ...figs.fielders, figs.bowler, figs.keeper, ...figs.umpires]) if (f) scene.remove(f.root);
    figs.batters = []; figs.fielders = []; figs.bowler = null; figs.keeper = null; figs.umpires = [];
  }
  function kitOf(team) { return { kit: team.colors.kit, trim: team.colors.trim, pants: team.colors.pants, capColor: team.colors.cap, whites: m.F.key === 'test' }; }
  function setupFigures() {
    clearFigs();
    const inn = E.curInn(m);
    const bt = m.teams[inn.bat], bw = m.teams[inn.bowl];
    for (let i = 0; i < 2; i++) {
      const f = buildPlayer({ ...kitOf(bt), role: 'bat' });
      scene.add(f.root);
      figs.batters.push(f);
    }
    figs.bowler = buildPlayer({ ...kitOf(bw), role: 'field' });
    figs.keeper = buildPlayer({ ...kitOf(bw), role: 'keep' });
    scene.add(figs.bowler.root, figs.keeper.root);
    for (let i = 0; i < 9; i++) {
      const f = buildPlayer({ ...kitOf(bw), role: 'field' });
      f.home = new THREE.Vector3();
      scene.add(f.root);
      figs.fielders.push(f);
    }
    for (let i = 0; i < 2; i++) {
      const u = buildPlayer({ kit: '#f2f2f2', trim: '#d8d8d8', pants: '#24262b', capColor: '#24262b', role: 'field' });
      scene.add(u.root);
      figs.umpires.push(u);
    }
    figs.umpires[0].root.position.set(1.25, 0, STUMPS_Z + 1.6);
    figs.umpires[0].root.rotation.y = Math.PI;
    figs.umpires[1].root.position.set(26, 0, BAT_Z);
    figs.umpires[1].root.rotation.y = -Math.PI / 2;
    placeField(true);
    resetBallPositions();
  }

  function fieldWorld(f) { return new THREE.Vector3(Math.sin(f.a * Math.PI / 180) * f.r, 0, BAT_Z + Math.cos(f.a * Math.PI / 180) * f.r); }
  let field = [];
  function placeField(snap) {
    field = E.fieldSetting(m);
    field.forEach((f, i) => {
      const fig = figs.fielders[i];
      fig.home.copy(fieldWorld(f));
      if (snap) fig.root.position.copy(fig.home);
      fig.name = f.name;
    });
  }

  function bowlerInfo() {
    const inn = E.curInn(m);
    if (inn.bowler == null) return null;
    const p = m.teams[inn.bowl].players[inn.bowler];
    return { p, spin: p.type === 'spin', leg: LEG_SPINNERS.includes(p.name) };
  }
  function keeperZ() { const b = bowlerInfo(); return b && b.spin ? BAT_Z - 1.4 : BAT_Z - 15; }

  function resetBallPositions() {
    const [a, b] = figs.batters;
    a.root.position.set(0.28, 0, BAT_Z); a.root.rotation.y = -Math.PI / 2;
    b.root.position.set(-1.3, 0, STUMPS_Z - 1.2); b.root.rotation.y = Math.PI;
    a.state = 'stance'; b.state = 'stand';
    figs.keeper.root.position.set(0, 0, keeperZ()); figs.keeper.root.rotation.y = 0;
    figs.bowler.root.position.set(-0.45, 0, 26); figs.bowler.root.rotation.y = Math.PI;
    figs.bowler.state = 'mark';
    for (const s of [1, -1]) {
      const sg = S.stumpsGroups[s];
      sg.stumps.forEach((st, i) => { st.position.set((i - 1) * 0.114, 0.355, 0); st.rotation.set(0, 0, 0); st.userData.v = null; });
      sg.bails.forEach((b2, i) => { b2.position.set(i ? 0.057 : -0.057, 0.72, 0); b2.rotation.set(0, 0, Math.PI / 2); b2.userData.v = null; });
    }
    ball.visible = false;
    trailHist.length = 0;
  }

  // ---------------- per-ball state ----------------
  let st = 'menu';
  let t = 0, stT = 0, last = performance.now(), raf = 0;
  let delivery = null;     // { R, B, C (contact), end, t1, t2, speed, type, x, len, stumps }
  let shot = null;         // user's input { press, dir, type }
  let result = null;       // { out, vis, timingLabel }
  let post = null;         // ball after contact
  let runAnim = null;
  let camMode = 'wide', camPos = new THREE.Vector3(0, 40, 90), camLook = new THREE.Vector3(0, 0, 0);
  let aim = { type: null, x: -0.18, z: -4.6 };
  let simulating = false;
  let dirHeld = 0;
  const trailHist = [];
  const commentaryLog = [];

  function names() {
    const inn = E.curInn(m);
    return { bat: m.teams[inn.bat].players[inn.striker].name, bowl: inn.bowler != null ? m.teams[inn.bowl].players[inn.bowler].name : '' };
  }

  function snapshot(extra = {}) {
    if (!m) return;
    const inn = E.curInn(m);
    const bt = m.teams[inn.bat], bw = m.teams[inn.bowl];
    const bat = (i) => ({ name: bt.players[i].name, ...inn.batters[i] });
    const bwl = inn.bowler != null ? { name: bw.players[inn.bowler].name, ...inn.bowlers[inn.bowler] } : null;
    const lastB = inn.lastOverBowler != null && inn.bowlers[inn.lastOverBowler] ? { name: bw.players[inn.lastOverBowler].name, ...inn.bowlers[inn.lastOverBowler] } : null;
    let need = null;
    if (inn.target) {
      const runs = inn.target - inn.runs;
      need = m.maxOvers ? { runs, balls: m.maxOvers * 6 - inn.balls } : { runs };
    }
    cb.onState({
      fmt: m.F.key, fmtName: m.F.name, quick: m.quick,
      batTeam: bt.code, bowlTeam: bw.code, batName: bt.name, bowlName: bw.name,
      runs: inn.runs, wkts: inn.wkts, overs: E.oversStr(inn.balls), maxOvers: m.maxOvers,
      rr: inn.balls ? (inn.runs / inn.balls * 6).toFixed(2) : '0.00',
      striker: bat(inn.striker), nonStriker: bat(inn.nonStriker), bowler: bwl || lastB,
      thisOver: inn.thisOver.length ? inn.thisOver : inn.lastOver || [],
      need, target: inn.target, freeHit: inn.freeHit, innNo: m.cur + 1, followOn: inn.followOn,
      phase: E.phase(m), day: E.dayInfo(m),
      userBats, mode: userBats ? 'bat' : 'bowl', st,
      bowlerType: bowlerInfo()?.spin ? 'spin' : 'pace',
      aimType: aim.type,
      log: commentaryLog.slice(-4),
      result: m.result, pendingNext: !!m.pendingNext,
      innings: m.innings.map((i) => ({ team: m.teams[i.bat].code, runs: i.runs, wkts: i.wkts, overs: E.oversStr(i.balls), declared: i.declared, followOn: i.followOn })),
      ...extra,
    });
  }

  function say(line, speak) {
    commentaryLog.push(line);
    if (commentaryLog.length > 30) commentaryLog.shift();
    if (speak) sayCommentary(line);
  }

  function updateScreen(flash) {
    if (!m) return;
    const inn = E.curInn(m);
    const bt = m.teams[inn.bat];
    const lines = [`${bt.code} ${inn.runs}/${inn.wkts}  (${E.oversStr(inn.balls)}${m.maxOvers ? '/' + m.maxOvers : ''} ov)`];
    const b1 = inn.batters[inn.striker], b2 = inn.batters[inn.nonStriker];
    lines.push(`${bt.players[inn.striker].name.split(' ').slice(-1)} ${b1.runs}* (${b1.balls})`);
    lines.push(`${bt.players[inn.nonStriker].name.split(' ').slice(-1)} ${b2.runs} (${b2.balls})`);
    if (inn.target) lines.push(`Target ${inn.target}`);
    else lines.push(`Run rate ${inn.balls ? (inn.runs / inn.balls * 6).toFixed(2) : '0.00'}`);
    S.drawScreen(lines, flash);
  }

  // ---------------- match flow ----------------
  function ensureBowler() {
    const inn = E.curInn(m);
    if (inn.bowler != null) return true;
    if (!userBats && !simulating) {
      // the user is fielding: let them choose
      st = 'pickBowler';
      const team = m.teams[inn.bowl];
      const sug = E.aiPickBowler(m);
      cb.onPickBowler(E.eligibleBowlers(m).map((i) => ({ i, name: team.players[i].name, type: team.players[i].type, fig: inn.bowlers[i] ? `${E.oversStr(inn.bowlers[i].balls)}-${inn.bowlers[i].runs}-${inn.bowlers[i].wkts}` : '0-0-0', suggested: i === sug })));
      snapshot();
      return false;
    }
    E.setBowler(m, E.aiPickBowler(m));
    return true;
  }

  function nextBall() {
    if (m.result) { showResult(); return; }
    const inn = E.curInn(m);
    if (inn.done) { inningsBreak(); return; }
    if (!ensureBowler()) return;
    placeField(false);
    resetBallPositions();
    updateScreen();
    if (userBats) {
      st = 'waitBowl';
      stT = 0;
      camMode = 'bat';
    } else {
      st = 'aim';
      const b = bowlerInfo();
      const list = DELIVERIES[b.spin ? 'spin' : 'pace'];
      if (!aim.type || !list.find((d) => d.key === aim.type)) setAim(list[0].key);
      marker.visible = true;
      camMode = 'bowl';
    }
    snapshot();
  }

  function setAim(type) {
    const b = bowlerInfo();
    const d = DELIVERIES[b?.spin ? 'spin' : 'pace'].find((x) => x.key === type);
    if (!d) return;
    aim = { type, x: d.x, z: d.z };
    marker.position.set(aim.x, 0.03, aim.z);
    snapshot();
  }

  // Build the 3D path of a delivery.
  function makeDelivery({ type, x, z, speedKmh, swing = 0, turn = 0 }) {
    const b = bowlerInfo();
    const R = new THREE.Vector3(-0.18, 2.15, STUMPS_Z - 0.4);
    const B = new THREE.Vector3(x, 0.035, z);
    const len = z < -7.8 ? 'yorker' : z < -5.6 ? 'full' : z < -2.6 ? 'good' : 'short';
    const hAtBat = len === 'yorker' ? 0.08 : len === 'full' ? 0.45 : len === 'good' ? (b.spin ? 0.7 : 0.9) : 1.45 + (z + 2) * 0.12;
    const v = speedKmh / 3.6 * SPEED_SCALE;
    const d1 = R.distanceTo(B), d2 = Math.max(0.1, B.z - CONTACT_Z);
    const t1 = d1 / v, t2 = d2 / (v * (b.spin ? 0.9 : 0.86));
    const xBat = x + turn * Math.min(1, d2 / 4);
    const xStumps = x + turn * Math.min(1, (B.z - (-STUMPS_Z)) / 4);
    const tToStumps = (B.z + STUMPS_Z) / (v * 0.86);
    const g = 9.8 * SPEED_SCALE * SPEED_SCALE;
    // height after bounce follows a parabola that passes hAtBat at the batter
    const vy2 = (hAtBat + 0.5 * g * t2 * t2) / t2;
    const hAtStumps = vy2 * tToStumps - 0.5 * g * tToStumps * tToStumps;
    const stumps = Math.abs(xStumps) < 0.13 && hAtStumps < 0.74 && hAtStumps > -0.2;
    return { type, R, B, t1, t2, v, vy2, g, swing, turn, xBat, len, stumps, x: xBat, speedKmh, hAtBat };
  }
  function ballAt(dl, tt) {
    if (tt <= dl.t1) {
      const u = tt / dl.t1;
      const p = new THREE.Vector3().lerpVectors(dl.R, dl.B, u);
      p.x += dl.swing * Math.sin(u * Math.PI) * 0.5 + dl.swing * u * 0.5;
      const vy0 = (0 - dl.R.y + 0.5 * dl.g * dl.t1 * dl.t1) / dl.t1;
      p.y = dl.R.y + vy0 * tt - 0.5 * dl.g * tt * tt;
      return p;
    }
    const t2 = tt - dl.t1;
    const zSpeed = dl.v * 0.86;
    const z = dl.B.z - zSpeed * t2;
    const prog = Math.min(1, (dl.B.z - z) / 4);
    const x = dl.B.x + dl.swing + dl.turn * prog;
    const y = Math.max(0.035, 0.035 + dl.vy2 * t2 - 0.5 * dl.g * t2 * t2);
    return new THREE.Vector3(x, y, z);
  }

  function aiDelivery() {
    const b = bowlerInfo();
    const skill = b.p.bowl / 100;
    const ph = E.phase(m);
    let types = b.spin ? ['stock', 'stock', 'flighted', 'quicker', 'arm'] : ['good', 'good', 'good', 'yorker', 'bouncer', 'slower'];
    if (!b.spin && ph === 'death') types = ['yorker', 'yorker', 'slower', 'good', 'bouncer'];
    const type = types[Math.floor(Math.random() * types.length)];
    const zone = ZONES[type];
    const err = (1 - skill) * 0.9 + 0.15;
    const x = rand(zone.x[0], zone.x[1]) + rand(-err, err) * 0.35;
    const z = rand(zone.z[0], zone.z[1]) + rand(-err, err) * 0.9;
    const speed = b.spin ? rand(78, 92) : (type === 'slower' ? rand(108, 120) : rand(128, 140) + skill * 10);
    const swing = b.spin ? 0 : rand(-0.25, 0.25) * (m.F.key === 'test' ? 1.4 : 1);
    const turn = b.spin ? (b.leg ? -1 : 1) * rand(0.1, 0.45) * (type === 'arm' ? -0.3 : 1) : rand(-0.06, 0.06);
    const r = Math.random();
    const forcedExtra = r < 0.018 * (m.F.key === 'test' ? 0.4 : 1) ? 'wd' : r < 0.026 ? 'nb' : null;
    const xx = forcedExtra === 'wd' ? (Math.random() < 0.5 ? -1.15 : 0.8) : x;
    return { type, x: xx, z, speedKmh: speed, swing: forcedExtra === 'wd' ? 0 : swing, turn: forcedExtra === 'wd' ? 0 : turn, quality: zoneQuality(type, x, z) * (0.7 + skill * 0.35), forcedExtra };
  }
  function zoneQuality(type, x, z) {
    const zn = ZONES[type];
    const dx = x < zn.x[0] ? zn.x[0] - x : x > zn.x[1] ? x - zn.x[1] : 0;
    const dz = z < zn.z[0] ? zn.z[0] - z : z > zn.z[1] ? z - zn.z[1] : 0;
    return Math.exp(-(dx * dx) / 0.05 - (dz * dz) / 0.8);
  }

  // user (fielding side) has stopped the accuracy meter
  function userBowl(accuracy) {
    if (st !== 'aim' || !m) return;
    const b = bowlerInfo();
    const skill = b.p.bowl / 100;
    const spread = (1 - accuracy) * 0.55 + (1 - skill) * 0.1;
    const x = aim.x + rand(-spread, spread) * 0.8;
    const z = aim.z + rand(-spread, spread) * 1.8;
    const speed = b.spin ? (aim.type === 'quicker' ? rand(90, 96) : aim.type === 'flighted' ? rand(74, 80) : rand(82, 88)) : (aim.type === 'slower' ? rand(105, 115) : rand(130, 140) + skill * 10);
    const swing = b.spin ? 0 : rand(-0.2, 0.2);
    const turn = b.spin ? (b.leg ? -1 : 1) * rand(0.15, 0.45) * (aim.type === 'arm' ? -0.3 : 1) : 0;
    const q = Math.min(1, zoneQuality(aim.type, x, z) * 0.65 + accuracy * 0.35) * (0.72 + skill * 0.4);
    let extra = null;
    if (accuracy < 0.12 && Math.random() < 0.5) extra = 'nb';
    else if ((x < -0.95 || x > 0.62) && m.F.key !== 'test') extra = 'wd';
    else if (x < -1.2 || x > 0.85) extra = 'wd';
    startDelivery({ type: aim.type, x, z, speedKmh: speed, swing, turn, quality: q, forcedExtra: extra });
  }

  function startDelivery(spec) {
    delivery = makeDelivery(spec);
    delivery.quality = spec.quality;
    delivery.forcedExtra = spec.forcedExtra || null;
    shot = null; result = null; post = null; runAnim = null;
    marker.visible = false;
    // AI batting: decide the outcome now so the batter can act it out
    if (!userBats) {
      let o;
      if (delivery.forcedExtra === 'wd') o = { runs: 0, extra: 'wd', wicket: null, boundary: false };
      else {
        o = E.aiOutcome(m, { quality: delivery.quality });
        if (o.extra === 'wd') o = { runs: 0, extra: null, wicket: null, boundary: false };
        if (delivery.forcedExtra === 'nb') o.extra = 'nb';
        if (o.wicket && (o.wicket.type === 'bowled' || o.wicket.type === 'lbw') && !delivery.stumps) o.wicket.type = 'caught';
      }
      if (o.extra === 'nb' && o.wicket && o.wicket.type !== 'run out') o.wicket = null;
      let vis = E.visForOutcome(o, field);
      if (o.extra === 'wd') vis = { kind: 'wide' };
      if (delivery.stumps && (vis.kind === 'leave' || vis.kind === 'beaten')) vis = { kind: 'block' };
      result = { out: o, vis, timingLabel: null, ai: true };
      if (vis.kind === 'wide') { delivery.B.x = delivery.B.x < 0 ? -1.15 : 0.85; delivery.x = delivery.B.x; delivery.turn = 0; }
    }
    st = 'runup';
    stT = 0;
    figs.bowler.root.position.set(-0.45, 0, 24);
    snapshot();
  }

  // user (batting side) plays a shot
  function playShot(type) {
    if (!userBats || !delivery || st !== 'flight' || shot) return;
    shot = { type, dir: dirHeld, press: stT };
    const b = figs.batters[0];
    b.state = 'swing'; b.swingT = 0; b.shot = type; b.dir = dirHeld;
  }

  function resolveUserShot() {
    const contactT = delivery.t1 + delivery.t2;
    const timing = shot ? shot.press + SWING_LEAD - contactT : null;
    const r = E.resolveShot(m, { timing, shot: shot?.type || 'ground', dir: shot?.dir || 0, ball: { x: delivery.x, length: delivery.len, stumps: delivery.stumps }, fielders: field });
    if (delivery.forcedExtra === 'wd') { r.out = { runs: 0, extra: 'wd', wicket: null, boundary: false }; r.vis = { kind: 'wide' }; }
    else if (delivery.forcedExtra === 'nb') { r.out.extra = 'nb'; if (r.out.wicket && r.out.wicket.type !== 'run out') { r.out.wicket = null; if (['bowled', 'pad', 'edge-caught'].includes(r.vis.kind)) r.vis = { kind: 'block' }; else if (r.vis.caught != null) { delete r.vis.caught; } } }
    result = r;
    cb.onTiming(r.timingLabel);
  }

  // ---------------- after contact ----------------
  function startPost() {
    const o = result.out, vis = result.vis;
    const from = ballAt(delivery, delivery.t1 + delivery.t2);
    post = { vis, t: 0, from, dead: false, deadT: 0, fielder: null, phase: 'travel' };
    const crowdOn = (lvl) => { crowdAudio?.cheer(lvl); S.crowdUniforms.uExcite.value = Math.max(S.crowdUniforms.uExcite.value, lvl); };
    const kind = vis.kind;
    if (['ground', 'air', 'block'].includes(kind) || kind === 'edge-caught') sfxCricket.bat();
    if (kind === 'ground' || kind === 'air') {
      const th = vis.theta * Math.PI / 180;
      const dir = new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
      const dist = vis.six ? vis.dist : Math.min(vis.dist, kind === 'ground' && o.boundary ? BOUNDARY + 1 : vis.dist);
      const to = new THREE.Vector3(from.x + dir.x * dist, 0.04, BAT_Z + dir.z * dist);
      post.to = to;
      post.dur = kind === 'air' ? 1.1 + dist / 45 : 0.5 + dist / 24;
      post.peak = kind === 'air' ? Math.min(32, 6 + dist * (vis.six ? 0.33 : 0.25)) : 0.3;
      // fielder chase / catch
      let fi = vis.caught ?? vis.fielder ?? null;
      if (fi == null) {
        let bd = 1e9;
        figs.fielders.forEach((f, i) => { const d = f.root.position.distanceTo(to); if (d < bd) { bd = d; fi = i; } });
      }
      post.fielder = figs.fielders[fi];
      post.catch = vis.caught != null && !!o.wicket;
      camMode = 'follow';
      if (o.runs === 6) setTimeout(() => crowdOn(1), post.dur * 600);
      else if (o.runs === 4) setTimeout(() => crowdOn(0.75), post.dur * 700);
    } else if (kind === 'block') {
      post.to = new THREE.Vector3(from.x + rand(-0.6, 0.6), 0.04, from.z + 2.5);
      post.dur = 0.9; post.peak = 0.15;
    } else if (kind === 'edge-caught') {
      post.to = new THREE.Vector3(rand(-1.2, -0.4), 1.0, keeperZ() + 0.6);
      post.dur = 0.45; post.peak = 0.6; post.keeperCatch = true;
    } else if (kind === 'bowled') {
      post.to = new THREE.Vector3(delivery.x * 0.5, 0.4, -STUMPS_Z);
      post.dur = 0.08; post.peak = 0; post.hitStumps = true;
    } else if (kind === 'pad') {
      post.to = new THREE.Vector3(from.x + rand(-0.4, 0.4), 0.04, from.z + 1.2);
      post.dur = 0.5; post.peak = 0.2; sfxCricket.pad();
    } else if (kind === 'stumped') {
      post.to = new THREE.Vector3(0, 0.6, keeperZ() + 0.4); post.dur = 0.15; post.peak = 0; post.keeperCatch = true; post.stumping = true;
    } else {
      // leave / beaten / wide / bye -> through to the keeper
      const kx = kind === 'wide' ? delivery.x : delivery.x * 0.8;
      post.to = new THREE.Vector3(kx, kind === 'bye' ? 0.04 : 0.8, keeperZ() + 0.5);
      const zSpeed = delivery.v * 0.86;
      post.dur = Math.max(0.15, (from.z - post.to.z) / zSpeed);
      post.peak = 0; post.keeperCatch = kind !== 'bye';
      if (kind === 'beaten') crowdAudio?.ooh();
    }
    // running between the wickets
    const runs = o.extra === 'wd' || o.boundary ? 0 : o.runs;
    if (runs > 0) runAnim = { n: runs, t: 0, each: 1.55 };
    st = 'post';
    stT = 0;
  }

  function bowlerFollowThrough(dt) {
    const f = figs.bowler;
    if (f.state === 'follow') {
      f.followT += dt;
      const p = f.root.position;
      p.z = Math.max(4, p.z - dt * 3 * Math.max(0, 1 - f.followT));
      f.setPose(POSE.run(t * 8, Math.max(0, 0.6 - f.followT * 0.5)), 0.15);
    }
  }

  function finishBall() {
    const o = result.out;
    const nm = names();
    const ev = E.applyBall(m, o);
    const line = E.commentary(m, o, ev, nm);
    const speak = E.speakable(o) || ev.milestone || Math.random() < 0.08;
    say(line, speak);
    if (o.wicket && !ev.freeHitSaved) {
      updateScreen({ text: 'OUT!', bg: '#b3121a', fg: '#ffffff' });
      crowdAudio?.cheer(0.85);
      S.crowdUniforms.uExcite.value = 0.9;
    } else if (o.runs === 6 && !o.extra) updateScreen({ text: 'SIX!', bg: '#ffd23f', fg: '#14161a' });
    else if (o.runs === 4 && o.boundary && !o.extra) updateScreen({ text: 'FOUR', bg: '#1d5fd0', fg: '#ffffff' });
    else if (ev.milestone) { crowdAudio?.applaud(); updateScreen({ text: ev.milestone.n === 100 ? '100!' : '50!', bg: '#0d6b3a', fg: '#ffffff' }); }
    else updateScreen();
    if (ev.freeHitNext) cb.onToast('FREE HIT');
    if (ev.overEnd) {
      const inn = E.curInn(m);
      if (!inn.done) say(`End of the over. ${m.teams[inn.bat].code} ${inn.runs}/${inn.wkts}.`, false);
    }
    snapshot();
    st = 'between';
    stT = 0;
    if (ev.matchEnd) { st = 'between'; betweenNext = 'result'; }
    else if (ev.inningsEnd) betweenNext = 'innings';
    else betweenNext = 'ball';
    if (o.wicket && !ev.freeHitSaved) cb.onToast(o.wicket.type === 'run out' ? 'RUN OUT' : o.wicket.type.toUpperCase() === 'CAUGHT' ? 'CAUGHT!' : o.wicket.type === 'lbw' ? 'LBW!' : o.wicket.type === 'bowled' ? 'BOWLED!' : 'STUMPED!');
    else if (o.runs === 6 && !o.extra) cb.onToast('SIX!');
    else if (o.runs === 4 && o.boundary && !o.extra) cb.onToast('FOUR!');
    else if (o.extra === 'wd') cb.onToast('WIDE');
    else if (o.extra === 'nb') cb.onToast('NO BALL');
  }
  let betweenNext = 'ball';

  function inningsBreak() {
    st = 'break';
    const inn = E.curInn(m);
    cb.onInningsBreak({ text: `${m.teams[inn.bat].name} ${inn.runs}/${inn.wkts} (${E.oversStr(inn.balls)} ov)${inn.declared ? ' declared' : ''}`, next: m.pendingNext, followOn: m.pendingNext?.followOn });
    snapshot();
  }
  function continueInnings() {
    const inn = E.nextInnings(m);
    if (!inn) { showResult(); return; }
    userBats = inn.bat === m.userTeam;
    setupFigures();
    if (inn.target) say(`${m.teams[inn.bat].name} need ${inn.target} to win.`, true);
    else say(`${m.teams[inn.bat].name} are batting${inn.followOn ? ' again, following on' : ''}.`, false);
    crowdAudio?.applaud();
    nextBall();
  }
  function showResult() {
    st = 'result';
    say(`${m.result.text}!`, true);
    crowdAudio?.cheer(1);
    S.crowdUniforms.uExcite.value = 1;
    updateScreen({ text: m.result.kind === 'draw' ? 'DRAW' : m.result.winner != null ? m.teams[m.result.winner].code : 'TIE', bg: '#14161a', fg: '#ffd23f' });
    snapshot();
    cb.onResult(scorecard());
  }

  function scorecard() {
    return {
      result: m.result,
      innings: m.innings.map((inn) => {
        const bt = m.teams[inn.bat], bw = m.teams[inn.bowl];
        return {
          team: bt.name, code: bt.code, runs: inn.runs, wkts: inn.wkts, overs: E.oversStr(inn.balls), extras: inn.extras, declared: inn.declared, followOn: inn.followOn,
          batters: inn.batters.map((b, i) => ({ name: bt.players[i].name, ...b })).filter((b) => b.batted),
          bowlers: Object.entries(inn.bowlers).map(([i, b]) => ({ name: bw.players[i].name, overs: E.oversStr(b.balls), runs: b.runs, wkts: b.wkts, maidens: b.maidens })),
        };
      }),
    };
  }

  // instant simulation
  function simulate(until) {
    if (!m || m.result || !['waitBowl', 'aim', 'pickBowler'].includes(st)) return;
    simulating = true;
    const startInn = m.cur;
    let guard = 0;
    while (guard++ < 5000) {
      const inn = E.curInn(m);
      if (m.result || inn.done) break;
      if (inn.bowler == null) E.setBowler(m, E.aiPickBowler(m));
      const o = E.aiOutcome(m);
      const nm = names();
      const ev = E.applyBall(m, o);
      if (o.wicket || ev.milestone) say(E.commentary(m, o, ev, nm), false);
      if (until === 'over' && ev.overEnd) break;
      if (m.cur !== startInn) break;
    }
    simulating = false;
    cb.onToast(until === 'over' ? 'Over simulated' : 'Innings simulated');
    updateScreen();
    snapshot();
    nextBall();
  }

  // ---------------- frame loop ----------------
  const tmpV = new THREE.Vector3();
  let hold = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (hold) return;
    tick(dt);
    composer.render();
  }
  function tick(dt) {
    t += dt; stT += dt;
    if (!scene) return;
    S.update(t);
    trail.visible = ball.visible;
    S.crowdUniforms.uExcite.value = Math.max(0.12, S.crowdUniforms.uExcite.value - dt * 0.25);
    crowdAudio?.update(dt);
    if (st === 'menu') {
      const a = t * 0.05;
      camera.position.set(Math.sin(a) * 75, 24, Math.cos(a) * 75);
      camera.lookAt(0, 2, 0);
      return;
    }
    if (marker.visible) marker.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
    // occasional Mexican wave during quiet moments
    S.crowdUniforms.uMexican.value = (t * 0.9) % (Math.PI * 2 * 6) < Math.PI * 2 ? (t * 0.9) % (Math.PI * 2) - Math.PI : -10;

    updateBall(dt);
    updateFigures(dt);
    updateCamera(dt);
    // stumps flying
    for (const s of [1, -1]) {
      for (const o of [...S.stumpsGroups[s].stumps, ...S.stumpsGroups[s].bails]) {
        const v = o.userData.v;
        if (!v) continue;
        v.y -= 9.8 * dt;
        o.position.addScaledVector(v, dt);
        o.rotation.x += o.userData.w.x * dt; o.rotation.z += o.userData.w.z * dt;
        if (o.position.y < 0.05) { o.position.y = 0.05; v.set(0, 0, 0); o.userData.w.set(0, 0, 0); }
      }
    }
  }

  function knockStumps() {
    const sg = S.stumpsGroups[-1];
    sfxCricket.stumps();
    for (const o of [...sg.stumps, ...sg.bails]) {
      o.userData.v = new THREE.Vector3(rand(-1.5, 1.5), rand(1.5, 4), rand(-5, -2));
      o.userData.w = new THREE.Vector3(rand(-8, 8), 0, rand(-8, 8));
    }
  }

  function updateBall(dt) {
    if (st === 'waitBowl') {
      if (stT > 1.0) {
        const d = aiDelivery();
        startDelivery(d);
      }
      return;
    }
    if (st === 'runup') {
      const f = figs.bowler;
      const spin = bowlerInfo().spin;
      const runDur = spin ? 1.0 : 1.5;
      if (stT < runDur) {
        const u = stT / runDur;
        f.root.position.z = 24 - (24 - (STUMPS_Z + 1.1)) * u;
        f.setPose(POSE.run(t * (spin ? 9 : 11), spin ? 0.6 : 1), 0.3);
        f.state = 'run';
      } else {
        const u = Math.min(1, (stT - runDur) / 0.5);
        f.setPose(bowlPose(u, spin), 1);
        f.root.position.z = STUMPS_Z + 1.1 - u * 0.9;
        if (u >= 0.55 && st === 'runup') {
          st = 'flight'; stT = 0;
          ball.visible = true;
          f.state = 'follow'; f.followT = 0;
          f.wrap('shoulderR', 0, -Math.PI * 2 * (spin ? 0.85 : 1));
          bounceMark.position.set(delivery.B.x, 0.02, delivery.B.z);
          bounceMark.material.opacity = 0;
          // AI batter prepares
          if (!userBats) prepareAiBatter();
          snapshot();
        }
      }
      return;
    }
    if (st === 'flight') {
      const contactT = delivery.t1 + delivery.t2;
      const p = ballAt(delivery, stT);
      ball.position.copy(p);
      pushTrail(p);
      if (stT >= delivery.t1 && bounceMark.material.opacity === 0) { bounceMark.material.opacity = 0.9; sfxCricket.thud(); }
      // AI batter swing
      if (!userBats && result.vis && aiSwing && stT >= contactT - SWING_LEAD && !aiSwing.started) {
        aiSwing.started = true;
        const b = figs.batters[0];
        b.state = 'swing'; b.swingT = 0; b.shot = aiSwing.shot; b.dir = aiSwing.dir;
      }
      if (stT >= contactT) {
        if (userBats && !result) resolveUserShot();
        startPost();
      }
      return;
    }
    if (st === 'post') {
      bowlerFollowThrough(dt);
      const P = post;
      P.t += dt;
      if (P.phase === 'travel') {
        const u = Math.min(1, P.t / P.dur);
        const kind = P.vis.kind;
        if (kind === 'ground') {
          const e = 1 - Math.pow(1 - u, 2.2);
          ball.position.lerpVectors(P.from, P.to, e);
          ball.position.y = 0.05 + Math.abs(Math.sin(e * 9)) * 0.25 * (1 - e) + (1 - u) * P.from.y * (u < 0.1 ? 1 - u * 10 : 0);
        } else {
          ball.position.lerpVectors(P.from, P.to, u);
          ball.position.y = P.from.y + (P.to.y - P.from.y) * u + Math.sin(u * Math.PI) * P.peak;
        }
        pushTrail(ball.position);
        // catches: stop the ball in the fielder's hands
        if (P.catch && u > 0.97) { P.phase = 'caught'; sfxCricket.gloves(); }
        if (u >= 1 && P.phase === 'travel') {
          if (P.hitStumps) { knockStumps(); P.phase = 'dead'; }
          else if (P.keeperCatch) { sfxCricket.gloves(); P.phase = P.stumping ? 'stumping' : 'dead'; if (P.stumping) knockStumps(); }
          else if (P.vis.kind === 'pad') { P.phase = 'dead'; if (result.out.wicket) { sfxCricket.appeal(); figs.bowler.state = 'appeal'; } }
          else if (P.vis.six) { P.phase = 'dead'; ball.visible = false; }
          else if (result.out.boundary) { P.phase = 'dead'; }
          else if (P.vis.kind === 'block') P.phase = 'dead';
          else P.phase = 'fielding';
        }
      }
      if (P.phase === 'fielding' && P.fielder) {
        const f = P.fielder;
        const d = f.root.position.distanceTo(tmpV.set(ball.position.x, 0, ball.position.z));
        if (d < 1.0) {
          P.phase = 'throw'; P.throwT = 0;
          P.throwFrom = ball.position.clone().setY(1.6);
          const end = runAnim && runAnim.n % 2 === 1 ? STUMPS_Z : -STUMPS_Z;
          P.throwTo = new THREE.Vector3(0, 0.8, end * 0.98);
          P.throwDur = 0.3 + P.throwFrom.distanceTo(P.throwTo) / 35;
          f.state = 'throw'; f.throwT = 0;
        }
      }
      if (P.phase === 'throw') {
        P.throwT += dt;
        const u = Math.min(1, P.throwT / P.throwDur);
        ball.position.lerpVectors(P.throwFrom, P.throwTo, u);
        ball.position.y += Math.sin(u * Math.PI) * 3;
        pushTrail(ball.position);
        if (u >= 1) { P.phase = 'dead'; sfxCricket.gloves(); if (result.out.wicket?.type === 'run out') knockStumps(); }
      }
      if (P.phase === 'caught' && P.fielder) {
        ball.position.copy(P.fielder.root.position).setY(1.9);
        P.phase = 'dead';
        P.fielder.state = 'celebrate';
      }
      if (P.phase === 'stumping') P.phase = 'dead';
      const runsDone = !runAnim || runAnim.t >= runAnim.n * runAnim.each;
      if (P.phase === 'dead') {
        P.deadT += dt;
        if (P.deadT > (result.out.wicket ? 1.6 : result.out.runs >= 4 ? 1.4 : 0.6) && runsDone) finishBall();
      }
      return;
    }
    if (st === 'between') {
      if (stT > (result?.out?.wicket ? 1.4 : 0.7)) {
        if (betweenNext === 'result') showResult();
        else if (betweenNext === 'innings') inningsBreak();
        else nextBall();
      }
    }
  }

  let aiSwing = null;
  function prepareAiBatter() {
    const k = result.vis.kind;
    aiSwing = null;
    if (['leave', 'wide', 'bye'].includes(k)) { figs.batters[0].state = 'leave'; figs.batters[0].swingT = 0; return; }
    if (k === 'bowled' || k === 'pad' || k === 'beaten' || k === 'stumped') { aiSwing = { shot: 'ground', dir: 0 }; return; }
    if (k === 'block' || k === 'edge-caught') { aiSwing = { shot: 'defend', dir: 0 }; return; }
    const th = result.vis.theta ?? 0;
    aiSwing = { shot: k === 'air' ? 'loft' : 'ground', dir: th < -20 ? -1 : th > 20 ? 1 : 0 };
  }

  function pushTrail(p) {
    trailHist.unshift(p.clone());
    if (trailHist.length > trailN) trailHist.length = trailN;
    const pa = trailGeo.attributes.position.array, ca = trailGeo.attributes.color.array;
    for (let i = 0; i < trailN; i++) {
      const q = trailHist[Math.min(i, trailHist.length - 1)];
      pa[i * 3] = q.x; pa[i * 3 + 1] = q.y; pa[i * 3 + 2] = q.z;
      const f = 1 - i / trailN;
      ca[i * 3] = f; ca[i * 3 + 1] = f; ca[i * 3 + 2] = f;
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  function updateFigures(dt) {
    // striker
    const sb = figs.batters[0], ns = figs.batters[1];
    if (sb.state === 'swing') {
      sb.swingT += dt;
      const u = Math.min(1, sb.swingT / 0.4);
      sb.setPose(batPose('swing', u, { dir: sb.dir, shot: sb.shot }), 1);
      if (u >= 1) sb.state = 'hold';
    } else if (sb.state === 'leave') {
      sb.swingT += dt;
      sb.setPose(batPose('leave', sb.swingT / 0.3), 0.4);
    } else if (sb.state === 'stance') {
      const backlift = st === 'flight' ? Math.min(1, stT / 0.35) : st === 'runup' && stT > 0.9 ? (stT - 0.9) / 1.5 : 0;
      sb.setPose(backlift > 0 ? batPose('backlift', backlift) : batPose('stance'), 0.3);
    } else if (sb.state === 'dejected') sb.setPose(POSE.dejected(), 0.1);
    ns.setPose(ns.state === 'stand' ? POSE.stand(t) : ns.pose || POSE.stand(t), 0.2);

    // running between wickets
    if (runAnim && st === 'post') {
      runAnim.t += dt;
      const k = Math.min(runAnim.n, runAnim.t / runAnim.each);
      const leg = Math.floor(k), u = k - leg;
      for (const [i, f] of [[0, sb], [1, ns]]) {
        const startEnd = i === 0 ? -1 : 1;
        const fromEnd = leg % 2 === 0 ? startEnd : -startEnd;
        const toEnd = -fromEnd;
        const z = fromEnd * 8.3 + (toEnd * 8.3 - fromEnd * 8.3) * (k >= runAnim.n ? 1 : u);
        f.root.position.set(i === 0 ? 0.6 : -0.6, 0, k >= runAnim.n ? (runAnim.n % 2 ? -startEnd : startEnd) * 8.3 : z);
        f.root.rotation.y = toEnd > 0 ? 0 : Math.PI;
        if (k < runAnim.n) { f.setPose(POSE.run(t * 12, 1), 0.4); f.state = 'run'; }
        else { f.setPose(POSE.stand(t), 0.15); }
      }
    }

    // bowler
    const bw = figs.bowler;
    if (bw.state === 'mark' || bw.state === 'walk') bw.setPose(POSE.stand(t), 0.2);
    if (bw.state === 'appeal') bw.setPose(POSE.appeal(t), 0.25);
    if (st === 'between' && result?.out?.wicket) { bw.setPose(POSE.celebrate(t), 0.25); sb.state = 'dejected'; }

    // keeper
    figs.keeper.setPose(POSE.keeper(), 0.3);

    // fielders: walk in with the bowler, chase the ball, return home
    figs.fielders.forEach((f, i) => {
      const P = post;
      const chasing = st === 'post' && P && P.fielder === f && (P.phase === 'travel' || P.phase === 'fielding');
      if (chasing) {
        const target = P.catch ? P.to : (P.phase === 'fielding' ? ball.position : P.to);
        tmpV.set(target.x, 0, target.z);
        const d = f.root.position.distanceTo(tmpV);
        const speed = P.catch ? Math.min(11, d / Math.max(0.2, P.dur - P.t) + 0.5) : 7.5;
        if (d > 0.5) {
          const step = Math.min(d, speed * dt * (P.t > 0.15 ? 1 : 0));
          f.root.position.addScaledVector(tmpV.sub(f.root.position).normalize(), step);
          f.root.rotation.y = Math.atan2(target.x - f.root.position.x, target.z - f.root.position.z);
          f.setPose(POSE.run(t * 12, 1), 0.3);
        } else f.setPose(P.catch ? POSE.catchHigh() : POSE.pickup(), 0.3);
      } else if (f.state === 'throw') {
        f.throwT += dt;
        f.setPose(POSE.throwArm(Math.min(1, f.throwT / 0.4)), 1);
        if (f.throwT > 0.6) f.state = 'idle';
      } else if (f.state === 'celebrate' && st !== 'flight') {
        f.setPose(POSE.celebrate(t + i), 0.3);
      } else {
        // walk back home between balls
        const d = f.root.position.distanceTo(f.home);
        if (d > 0.6 && st !== 'flight' && st !== 'runup') {
          tmpV.copy(f.home).sub(f.root.position).normalize();
          f.root.position.addScaledVector(tmpV, Math.min(d, 4 * dt));
          f.root.rotation.y = Math.atan2(tmpV.x, tmpV.z);
          f.setPose(POSE.run(t * 9, 0.5), 0.2);
        } else {
          f.root.rotation.y = damp(f.root.rotation.y, Math.atan2(0 - f.root.position.x, BAT_Z - f.root.position.z), 3, dt);
          f.setPose(st === 'flight' || st === 'runup' ? POSE.ready(t + i) : POSE.stand(t + i), 0.15);
          if (st === 'waitBowl' || st === 'aim') f.state = 'idle';
        }
      }
    });
    figs.umpires.forEach((u, i) => {
      if (i === 0 && st === 'between' && result?.out?.wicket && result.vis.kind === 'pad') u.setPose({ ...POSE.stand(t), shoulderR: [-2.9, 0, -0.2], elbowR: [0, 0, 0] }, 0.2);
      else if (i === 0 && st === 'between' && result?.out?.extra === 'wd') u.setPose({ ...POSE.stand(t), shoulderR: [0, 0, -1.5], shoulderL: [0, 0, 1.5] }, 0.2);
      else if (i === 0 && st === 'between' && result?.out?.runs === 6 && result.out.boundary) u.setPose({ ...POSE.stand(t), shoulderR: [-3.0, 0, -0.1], shoulderL: [-3.0, 0, 0.1] }, 0.2);
      else u.setPose(POSE.stand(t + i * 2), 0.1);
    });
    bounceMark.material.opacity = Math.max(0, bounceMark.material.opacity - dt * 0.6);
  }

  function updateCamera(dt) {
    // Every match camera sits at the bowler's end and looks down the pitch at the batter.
    let pos, look;
    zoom = null;
    if (camMode === 'bat') {
      // broadcast view: high behind the bowler's arm on a long lens, tightening on the batter once the ball is bowled
      const live = st === 'flight' || st === 'post';
      pos = new THREE.Vector3(0.1, 9, 40);
      look = new THREE.Vector3(0, 0.6, portrait ? (live ? -4.5 : -1.5) : (live ? -6.5 : -3));
      zoom = portrait ? (live ? 12.5 : 16) : (live ? 10.5 : 14);
    } else if (camMode === 'bowl') {
      pos = new THREE.Vector3(0.6, 4.8, 23); look = new THREE.Vector3(0, 0.2, -6);
    } else if (camMode === 'follow') {
      // stay on the bowler's side of the ball, backing away (and rising over the stand) when it is hit straight
      const bp = ball.position;
      const far = Math.hypot(bp.x, bp.z - BAT_Z);
      const z = THREE.MathUtils.clamp(bp.z + 30 + far * 0.1, 0, 100);
      pos = new THREE.Vector3(bp.x * 0.35, 13 + far * 0.22 + bp.y * 0.8 + Math.max(0, z - 64) * 0.9, z);
      look = bp.clone();
      if (post?.vis?.six && bp.y < 1 && post.phase === 'dead') look.y = 8;
      look.z = Math.min(look.z, z - 8);
    } else {
      pos = new THREE.Vector3(0, 40, 90); look = new THREE.Vector3(0, 0, 0);
    }
    const k = camMode === 'follow' ? 4 : 3;
    camPos.set(damp(camPos.x, pos.x, k, dt), damp(camPos.y, pos.y, k, dt), damp(camPos.z, pos.z, k, dt));
    camLook.set(damp(camLook.x, look.x, k * 1.6, dt), damp(camLook.y, look.y, k * 1.6, dt), damp(camLook.z, look.z, k * 1.6, dt));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const fov = damp(camera.fov, targetFov(), 4, dt);
    if (Math.abs(fov - camera.fov) > 0.001) { camera.fov = fov; camera.updateProjectionMatrix(); }
    if (st === 'between' && camMode === 'follow' && stT > 0.4) camMode = userBats ? 'bat' : 'bowl';
  }

  // ---------------- keyboard ----------------
  const keys = {};
  function kd(e) {
    if (st === 'menu' || !m) return;
    const c = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(c)) e.preventDefault();
    if (keys[c]) return;
    keys[c] = true;
    if (userBats) {
      dirHeld = keys.ArrowLeft || keys.KeyA ? -1 : keys.ArrowRight || keys.KeyD ? 1 : 0; // seen from the bowler's end: off is left, leg is right
      if (c === 'Space' || c === 'KeyJ') playShot('ground');
      if (c === 'ArrowUp' || c === 'KeyW' || c === 'KeyK') playShot('loft');
      if (c === 'ArrowDown' || c === 'KeyS' || c === 'KeyL') playShot('defend');
    } else if (st === 'aim') {
      if (c === 'Space' || c === 'Enter') cb.onMeterKey();
    }
  }
  function ku(e) {
    keys[e.code] = false;
    if (userBats) dirHeld = keys.ArrowLeft || keys.KeyA ? -1 : keys.ArrowRight || keys.KeyD ? 1 : 0; // seen from the bowler's end: off is left, leg is right
  }
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  // aiming with keys (smooth)
  const aimTimer = setInterval(() => {
    if (st !== 'aim') return;
    const s = 0.04;
    if (keys.ArrowLeft || keys.KeyA) aim.x = Math.max(-1.1, aim.x - s * 0.4);
    if (keys.ArrowRight || keys.KeyD) aim.x = Math.min(0.9, aim.x + s * 0.4);
    if (keys.ArrowUp || keys.KeyW) aim.z = Math.max(-9.2, aim.z - s * 1.5);
    if (keys.ArrowDown || keys.KeyS) aim.z = Math.min(2, aim.z + s * 1.5);
    marker.position.set(aim.x, 0.03, aim.z);
  }, 16);
  // drag the target on the pitch
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let dragging = false;
  function pointerAim(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(ground, p)) {
      aim.x = THREE.MathUtils.clamp(p.x, -1.1, 0.9);
      aim.z = THREE.MathUtils.clamp(p.z, -9.2, 2);
      marker.position.set(aim.x, 0.03, aim.z);
    }
  }
  renderer.domElement.addEventListener('pointerdown', (e) => { if (st === 'aim') { dragging = true; pointerAim(e); } });
  renderer.domElement.addEventListener('pointermove', (e) => { if (dragging && st === 'aim') pointerAim(e); });
  window.addEventListener('pointerup', () => { dragging = false; });

  buildWorld('night', TEAMS.IND, TEAMS.AUS);
  raf = requestAnimationFrame(frame);
  if (typeof location !== 'undefined' && location.search.includes('ckdebug')) {
    window.__ck = {
      hold(v) { hold = v; },
      step(n = 1, d = 1 / 30) { for (let i = 0; i < n; i++) tick(d); composer.render(); },
      info: () => ({ st, userBats, stT, contact: delivery ? delivery.t1 + delivery.t2 : null, inn: m && E.curInn(m) ? { runs: E.curInn(m).runs, wkts: E.curInn(m).wkts, balls: E.curInn(m).balls } : null, result: m?.result }),
      shotAt(type, dir, early = 0) { dirHeld = dir; shot = { type, dir, press: delivery.t1 + delivery.t2 - SWING_LEAD + early }; const b = figs.batters[0]; b.state = 'swing'; b.swingT = 0; b.shot = type; b.dir = dir; },
      cam(mode) { camMode = mode; },
    };
  }

  return {
    isTouch,
    startMatch({ user, opp, fmt, quick, userWon, choice }) {
      m = E.createMatch({ user, opp, fmt, quick });
      const toss = E.doToss(m, userWon, choice);
      buildWorld(m.F.light, m.teams[0], m.teams[1]);
      crowdAudio?.stop();
      crowdAudio = createCrowdAudio(m.F.key);
      crowdAudio.start();
      E.startInnings(m, toss.batFirst);
      userBats = toss.batFirst === m.userTeam;
      commentaryLog.length = 0;
      const tw = m.teams[toss.winner].name;
      say(`${tw} won the toss and chose to ${toss.choice} first.`, true);
      setupFigures();
      camPos.set(0, 30, 60);
      nextBall();
      return toss;
    },
    tossPreview: () => null,
    playShot,
    setDir(d) { dirHeld = d; },
    setAim,
    bowl: userBowl,
    pickBowler(i) { if (st !== 'pickBowler') return; E.setBowler(m, i); nextBall(); },
    simOver() { simulate('over'); },
    simInnings() { simulate('innings'); },
    declare() {
      if (!m || !m.F.multiInnings || !userBats || !['waitBowl', 'aim'].includes(st)) return;
      E.declare(m);
      say(`${m.teams[E.curInn(m).bat].name} have declared.`, true);
      if (m.result) showResult(); else inningsBreak();
    },
    continueInnings,
    skip() { if (st === 'post' && post) { post.phase = 'dead'; post.deadT = 9; if (runAnim) runAnim.t = runAnim.n * runAnim.each; } },
    scorecard: () => (m ? scorecard() : null),
    quit() { m = null; st = 'menu'; clearFigs(); crowdAudio?.stop(); crowdAudio = null; camMode = 'wide'; window.speechSynthesis?.cancel(); },
    destroy() {
      cancelAnimationFrame(raf);
      clearInterval(aimTimer);
      ro.disconnect();
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      crowdAudio?.stop();
      window.speechSynthesis?.cancel();
      composer.dispose?.();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
