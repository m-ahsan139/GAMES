// Ashen Blade: third-person sword combat in a ruined courtyard.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { buildWorld, ARENA_R } from './world.js';
import { buildKnight, Animator, CLIPS } from './knight.js';
import { createFx } from './fx.js';
import { tone, noise, sfx } from '../../lib/audio.js';

const ENEMY = {
  knight: { style: 'knight', hp: 70, speed: 2.4, dmg: 14, attacks: ['eSlash'], reach: 2.35, poise: 0, blockChance: 0.28, radius: 0.45 },
  brute: { style: 'brute', hp: 140, speed: 1.9, dmg: 26, attacks: ['eChop', 'eSlash'], reach: 2.8, poise: 1, blockChance: 0, radius: 0.55 },
  boss: { style: 'boss', hp: 900, speed: 2.3, dmg: 24, attacks: ['eSlash', 'eChop', 'spin'], reach: 3.4, poise: 2, blockChance: 0, radius: 0.75 },
};
const WAVES = [
  ['knight', 'knight'],
  ['knight', 'knight', 'knight'],
  ['brute', 'knight', 'knight'],
  ['brute', 'knight', 'brute', 'knight'],
  ['boss'],
];
const PLAYER_ATTACKS = [
  { clip: 'slash1', dmg: 24, reach: 2.5, arc: 1.4, stamina: 12, lunge: 2.2 },
  { clip: 'slash2', dmg: 24, reach: 2.5, arc: 1.4, stamina: 12, lunge: 2.2 },
  { clip: 'slash3', dmg: 44, reach: 2.8, arc: 0.8, stamina: 18, lunge: 3.2, finisher: true },
];

const sound = {
  clang() { tone(1250 + Math.random() * 300, 0.35, { type: 'triangle', vol: 0.18 }); tone(2490, 0.25, { type: 'sine', vol: 0.08 }); noise(0.08, { vol: 0.35, freq: 3500, q: 1 }); },
  parry() { tone(1600, 0.6, { type: 'triangle', vol: 0.22 }); tone(2400, 0.5, { type: 'sine', vol: 0.12, delay: 0.02 }); noise(0.12, { vol: 0.4, freq: 5000, q: 2 }); },
  flesh() { noise(0.14, { vol: 0.5, freq: 500, q: 0.7 }); tone(110, 0.15, { type: 'sine', vol: 0.3, to: 55 }); noise(0.06, { vol: 0.25, freq: 2800, q: 1.5, delay: 0.01 }); },
  swing() { noise(0.22, { vol: 0.32, freq: 700, to: 2800, q: 1.2 }); },
  heavy() { noise(0.35, { vol: 0.4, freq: 300, to: 1600, q: 0.9 }); },
  glint() { tone(3200, 0.18, { type: 'sine', vol: 0.06 }); tone(4100, 0.22, { type: 'sine', vol: 0.04, delay: 0.05 }); },
  slam() { noise(0.6, { vol: 0.7, freq: 160, type: 'lowpass' }); tone(60, 0.5, { type: 'sine', vol: 0.4, to: 30 }); },
  roar() { noise(1.0, { vol: 0.35, freq: 220, to: 120, q: 3 }); tone(80, 0.9, { type: 'sawtooth', vol: 0.12, to: 55 }); },
  step() { noise(0.05, { vol: 0.06, freq: 300, type: 'lowpass' }); },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uHurt: { value: 0 }, uLow: { value: 0 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uHurt; uniform float uLow; uniform float uTime; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(vec3(dot(c, vec3(0.299,0.587,0.114))), c, 1.08 - uLow * 0.6);
      c = (c - 0.5) * 1.06 + 0.5;
      c *= vec3(1.03, 1.0, 0.96);
      float d = distance(vUv, vec2(0.5));
      c *= smoothstep(0.85, 0.32, d);
      c = mix(c, vec3(0.6, 0.02, 0.02), uHurt * smoothstep(0.25, 0.75, d) * 0.85);
      c += (rnd(vUv * 500.0) - 0.5) * 0.025;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createBladeGame(host, overlay, cb) {
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
  const quality = isTouch ? 'low' : 'high';

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.62;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';

  const world = buildWorld(renderer, quality);
  const { scene } = world;
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);

  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 68 : 55;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const fx = createFx(scene);

  // ---------------- input ----------------
  const keys = {};
  const pressed = new Set();
  const touch = { x: 0, y: 0 };
  const virt = {};
  const bind = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyJ: 'attack', Space: 'dodge', ShiftLeft: 'block', ShiftRight: 'block', KeyK: 'block', KeyQ: 'lock', Tab: 'lock', KeyF: 'lock', KeyL: 'dodge',
  };
  const isDown = (n) => !!keys[n] || !!virt[n];
  function kd(e) {
    const n = bind[e.code];
    if (!n) return;
    e.preventDefault();
    if (!keys[n]) pressed.add(n);
    keys[n] = true;
  }
  function ku(e) { const n = bind[e.code]; if (n) keys[n] = false; }
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);

  let yaw = Math.PI, pitch = 0.32;
  const canvas = renderer.domElement;
  function onMouseDown(e) {
    if (state !== 'play') return;
    if (!isTouch && document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
    if (e.button === 0) pressed.add('attack');
    if (e.button === 2) { keys.block = true; pressed.add('block'); }
  }
  function onMouseUp(e) { if (e.button === 2) keys.block = false; }
  function onMouseMove(e) {
    if (document.pointerLockElement === canvas) {
      yaw -= e.movementX * 0.0026;
      pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.0022, -0.15, 0.95);
    }
  }
  function onLockChange() {
    if (document.pointerLockElement !== canvas && state === 'play' && !isTouch) setPaused(true);
  }
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', onLockChange);
  // touch camera drag on the canvas
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointermove', (e) => {
    if (drag && drag.id === e.pointerId) {
      yaw -= (e.clientX - drag.x) * 0.006;
      pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag.y) * 0.004, -0.15, 0.95);
      drag.x = e.clientX; drag.y = e.clientY;
    }
  });
  const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---------------- actors ----------------
  function makeActor(styleName) {
    const k = buildKnight(styleName);
    scene.add(k.root);
    const a = new Animator(k);
    const trail = fx.trail(styleName === 'player' ? '#cfe6ff' : styleName === 'boss' ? '#ff9a3c' : '#ff5a3a');
    return { k, anim: a, trail, pos: k.root.position, rot: 0, vel: new THREE.Vector3() };
  }

  const player = Object.assign(makeActor('player'), {
    hp: 100, max: 100, st: 100, stMax: 100, stDelay: 0, state: 'free', combo: 0, queued: false, atk: null, hitSet: new Set(),
    blockT: 0, inv: 0, dodgeDir: new THREE.Vector3(), radius: 0.42, flash: 0, stepT: 0,
  });

  let enemies = [];
  let lockTarget = null;
  let state = 'menu';
  let wave = 0, queue = [], waveDelay = 0;
  let timeScale = 1, hitStop = 0, slowT = 0, shake = 0, hurt = 0;
  let kills = 0, playTime = 0, parries = 0;
  let t = 0, last = performance.now(), raf = 0, hudT = 0;
  let paused = false;
  let attackers = 0;

  // floating enemy health bars + lock reticle (DOM)
  const reticle = document.createElement('div');
  reticle.className = 'ab-reticle';
  overlay.appendChild(reticle);

  function spawnEnemy(type) {
    const def = ENEMY[type];
    const a = makeActor(def.style);
    const ang = THREE.MathUtils.degToRad(92) + (Math.random() - 0.5) * 0.5;
    a.pos.set(Math.cos(ang) * (ARENA_R - 0.5), 0, Math.sin(ang) * (ARENA_R - 0.5));
    if (type !== 'boss' && Math.random() < 0.5) {
      const a2 = Math.random() * Math.PI * 2;
      a.pos.set(Math.cos(a2) * (ARENA_R - 1), 0, Math.sin(a2) * (ARENA_R - 1));
    }
    a.rot = Math.atan2(-a.pos.x, -a.pos.z);
    const bar = document.createElement('div');
    bar.className = 'ab-ebar' + (type === 'boss' ? ' boss' : '');
    bar.innerHTML = '<i></i>';
    overlay.appendChild(bar);
    const e = Object.assign(a, {
      type, def, hp: def.hp, max: def.hp, state: 'spawn', st: 1.0, cd: 1 + Math.random() * 1.5, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 2,
      hitSet: new Set(), bar, flash: 0, telegraphed: false, dead: false, deadT: 0, radius: def.radius * 1, phase2: false, blockT: 0, attacking: false,
    });
    fx.ashBurst(new THREE.Vector3(a.pos.x, 0.2, a.pos.z), 50, 1);
    if (type === 'boss') { sound.roar(); cb.onBanner('The Ashen King'); }
    enemies.push(e);
    return e;
  }

  function startWave(n) {
    wave = n;
    queue = WAVES[n - 1].slice();
    cb.onBanner(n === WAVES.length ? 'Final Wave' : `Wave ${n}`);
    waveDelay = 1.6;
  }

  function reset() {
    for (const e of enemies) removeEnemy(e);
    enemies = [];
    player.pos.set(0, 0, -6);
    player.rot = 0;
    player.hp = player.max; player.st = player.stMax; player.state = 'free';
    player.anim.stop();
    player.anim.w = 0;
    player.k.root.visible = true;
    lockTarget = null;
    kills = 0; playTime = 0; parries = 0; hurt = 0;
    yaw = Math.PI; pitch = 0.3;
    startWave(1);
  }

  function removeEnemy(e) {
    scene.remove(e.k.root);
    e.bar.remove();
    e.k.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
  }

  // ---------------- combat ----------------
  function chestPos(a, out = new THREE.Vector3()) {
    return out.set(a.pos.x, 1.35 * a.k.style.scale, a.pos.z);
  }

  function damagePlayer(dmg, from, unblockable = false) {
    if (player.state === 'dead') return 'none';
    if (player.state === 'dodge' && player.inv > 0) return 'dodged';
    const toAttacker = Math.atan2(from.pos.x - player.pos.x, from.pos.z - player.pos.z);
    const facing = Math.abs(angDiff(toAttacker, player.rot)) < 1.6;
    const p = chestPos(player);
    if (player.state === 'block' && facing && !unblockable) {
      if (player.blockT < 0.2 && from.type !== undefined) {
        // perfect parry
        parries++;
        sound.parry();
        fx.sparkBurst(p.clone().add(new THREE.Vector3(Math.sin(player.rot) * 0.5, 0.1, Math.cos(player.rot) * 0.5)), 50, [1, 0.85, 0.5], 9);
        slowT = 0.45; shake = Math.max(shake, 0.35);
        staggerEnemy(from, from.type === 'boss' ? 1.3 : 2.0);
        cb.onToast('Parry!');
        return 'parried';
      }
      player.st -= dmg * 1.6;
      player.stDelay = 0.8;
      sound.clang();
      fx.sparkBurst(p.clone().add(new THREE.Vector3(Math.sin(player.rot) * 0.5, 0, Math.cos(player.rot) * 0.5)), 22);
      shake = Math.max(shake, 0.25);
      player.pos.x -= Math.sin(toAttacker) * 0.35; player.pos.z -= Math.cos(toAttacker) * 0.35;
      if (player.st <= 0) {
        player.st = 0;
        player.state = 'stagger'; player.stateT = 1.0;
        player.anim.play('stagger');
        cb.onToast('Guard broken!');
      }
      return 'blocked';
    }
    player.hp -= dmg;
    hurt = 1;
    shake = Math.max(shake, 0.55);
    hitStop = 0.06;
    sound.flesh();
    fx.sparkBurst(p, 16, [1, 0.35, 0.15], 5);
    player.flash = 0.2;
    if (player.hp <= 0) {
      player.hp = 0;
      player.state = 'dead';
      player.anim.play('death');
      slowT = 1.2;
      setTimeout(() => { if (state === 'play') { state = 'over'; document.exitPointerLock?.(); cb.onState('over', { wave, kills, time: playTime }); } }, 2200);
      return 'hit';
    }
    if (dmg >= 20 || player.state !== 'attack') {
      player.state = 'hit'; player.stateT = 0.38;
      player.anim.play('hit');
    }
    player.vel.set(-Math.sin(toAttacker) * 4, 0, -Math.cos(toAttacker) * 4);
    return 'hit';
  }

  function staggerEnemy(e, dur) {
    e.state = 'stagger'; e.st = dur;
    e.anim.play('stagger', 1.3 / dur);
    if (e.attacking) { e.attacking = false; attackers = Math.max(0, attackers - 1); }
  }

  function damageEnemy(e, atk) {
    const toPlayer = Math.atan2(player.pos.x - e.pos.x, player.pos.z - e.pos.z);
    const front = Math.abs(angDiff(toPlayer, e.rot)) < 1.2;
    const p = chestPos(e);
    // knights may raise their shields
    if (e.def.blockChance && front && !e.attacking && e.state !== 'stagger' && (e.state === 'block' || Math.random() < e.def.blockChance + (e.hitsTaken || 0) * 0.12)) {
      e.state = 'block'; e.st = 0.6; e.anim.play('block');
      sound.clang();
      fx.sparkBurst(p.clone().add(new THREE.Vector3(Math.sin(e.rot) * 0.45, 0, Math.cos(e.rot) * 0.45)), 20);
      shake = Math.max(shake, 0.15);
      e.pos.x -= Math.sin(toPlayer) * 0.25; e.pos.z -= Math.cos(toPlayer) * 0.25;
      return;
    }
    let dmg = atk.dmg * (0.9 + Math.random() * 0.2);
    const crit = e.state === 'stagger';
    if (crit) dmg *= 2.2;
    e.hp -= dmg;
    e.flash = 0.12;
    hitStop = atk.finisher || crit ? 0.09 : 0.055;
    shake = Math.max(shake, atk.finisher ? 0.45 : 0.25);
    sound.flesh();
    fx.sparkBurst(p, crit ? 40 : 22, crit ? [1, 0.9, 0.5] : [1, 0.6, 0.25], crit ? 9 : 7);
    if (crit) cb.onToast('Critical!');
    if (e.hp <= 0) { killEnemy(e); return; }
    const kb = e.type === 'boss' ? 0.4 : e.type === 'brute' ? 0.8 : 2.4;
    e.vel.set(-Math.sin(toPlayer) * kb * 2, 0, -Math.cos(toPlayer) * kb * 2);
    e.hitsTaken = (e.hitsTaken || 0) + 1;
    const interrupt = (e.def.poise === 0 && e.hitsTaken <= 2) || (e.def.poise === 1 && atk.finisher);
    if (interrupt && e.state !== 'stagger') {
      const inStrike = e.attacking && e.anim.clip && e.anim.ct >= e.anim.clip.hit[0];
      if (!inStrike) {
        if (e.attacking) { e.attacking = false; attackers = Math.max(0, attackers - 1); }
        e.state = 'hit'; e.st = 0.4; e.anim.play('hit');
        e.cd = Math.min(e.cd, 0.25); // counter-attack quickly
      }
    }
  }

  function killEnemy(e) {
    e.dead = true; e.state = 'dead'; e.deadT = 0;
    if (e.attacking) { e.attacking = false; attackers = Math.max(0, attackers - 1); }
    e.anim.play('death');
    kills++;
    e.bar.style.display = 'none';
    if (lockTarget === e) lockTarget = null;
    slowT = e.type === 'boss' ? 2.0 : 0.35;
    fx.orb(e.pos);
    if (e.type !== 'knight') fx.orb(new THREE.Vector3(e.pos.x + 0.6, 0, e.pos.z));
    if (e.type === 'boss') { sound.roar(); fx.ashBurst(new THREE.Vector3(e.pos.x, 0.5, e.pos.z), 120, 2); }
  }

  function tryAttack() {
    if (player.st < 6) { cb.onToast('Too tired'); return false; }
    const atk = PLAYER_ATTACKS[player.combo % 3];
    player.atk = atk;
    player.state = 'attack';
    player.hitSet.clear();
    player.anim.play(atk.clip, 1.05);
    player.st = Math.max(0, player.st - atk.stamina); player.stDelay = 0.7;
    player.queued = false;
    // soft-lock towards the best target
    const tgt = lockTarget || nearestEnemy(4, player.rot, 1.6);
    if (tgt) player.rot = Math.atan2(tgt.pos.x - player.pos.x, tgt.pos.z - player.pos.z);
    atk.finisher ? sound.heavy() : sound.swing();
    player.combo++;
    return true;
  }

  function nearestEnemy(maxD, dir = null, arc = Math.PI) {
    let best = null, bd = maxD;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
      if (d > bd) continue;
      if (dir != null && Math.abs(angDiff(Math.atan2(e.pos.x - player.pos.x, e.pos.z - player.pos.z), dir)) > arc) continue;
      bd = d; best = e;
    }
    return best;
  }

  // ---------------- update ----------------
  const tmp = new THREE.Vector3();
  function collide(a) {
    for (const c of world.colliders) {
      const dx = a.pos.x - c.x, dz = a.pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + a.radius;
      if (d < m && d > 0.001) { a.pos.x += (dx / d) * (m - d); a.pos.z += (dz / d) * (m - d); }
    }
    const r = Math.hypot(a.pos.x, a.pos.z), lim = ARENA_R - 0.4;
    if (r > lim) { a.pos.x *= lim / r; a.pos.z *= lim / r; }
  }

  function updatePlayer(dt) {
    const P = player;
    P.stDelay -= dt;
    if (P.stDelay <= 0 && P.state !== 'block' && P.state !== 'attack') P.st = Math.min(P.stMax, P.st + 32 * dt);
    else if (P.state === 'block' && P.stDelay <= 0) P.st = Math.min(P.stMax, P.st + 10 * dt);
    P.flash = Math.max(0, P.flash - dt);
    P.k.setFlash(P.flash * 4, '#ff3020');

    // input direction relative to camera
    let ix = (isDown('right') ? 1 : 0) - (isDown('left') ? 1 : 0) + touch.x;
    let iz = (isDown('up') ? 1 : 0) - (isDown('down') ? 1 : 0) - touch.y;
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const move = new THREE.Vector3().addScaledVector(fwd, iz).addScaledVector(right, ix);
    const mlen = Math.min(1, move.length());

    if (pressed.has('lock')) {
      if (lockTarget) lockTarget = null;
      else lockTarget = nearestEnemy(14, yaw + Math.PI, 1.2) || nearestEnemy(14);
    }
    if (lockTarget && (lockTarget.dead || lockTarget.pos.distanceTo(P.pos) > 18)) lockTarget = null;

    const canAct = P.state === 'free' || P.state === 'block';
    if (pressed.has('attack')) {
      if (canAct) tryAttack();
      else if (P.state === 'attack') P.queued = true;
    }
    if (pressed.has('dodge') && (canAct || (P.state === 'attack' && P.anim.ct > P.anim.clip?.hit?.[1]))) {
      if (P.st >= 14) {
        P.state = 'dodge'; P.stateT = CLIPS.roll.dur;
        P.inv = 0.42;
        P.st = Math.max(0, P.st - 20); P.stDelay = 0.6;
        const dir = mlen > 0.2 ? move.clone().normalize() : new THREE.Vector3(-Math.sin(P.rot), 0, -Math.cos(P.rot));
        P.dodgeDir.copy(dir);
        P.rot = Math.atan2(dir.x, dir.z);
        P.anim.play('roll', 1);
        sfx.whoosh();
        fx.dust(P.pos, 8);
      } else cb.onToast('Too tired');
    }

    if (P.state === 'free' || P.state === 'block') {
      const wantBlock = isDown('block');
      if (wantBlock && P.state !== 'block') { P.state = 'block'; P.blockT = 0; P.anim.play('block'); }
      if (!wantBlock && P.state === 'block') { P.state = 'free'; P.anim.stop(); }
      if (P.state === 'block') P.blockT += dt;
      const sp = (P.state === 'block' ? 1.6 : 4.2) * mlen;
      P.vel.x = damp(P.vel.x, move.x / (mlen || 1) * sp, 12, dt);
      P.vel.z = damp(P.vel.z, move.z / (mlen || 1) * sp, 12, dt);
      if (lockTarget) {
        const ta = Math.atan2(lockTarget.pos.x - P.pos.x, lockTarget.pos.z - P.pos.z);
        P.rot += angDiff(ta, P.rot) * Math.min(1, dt * 12);
      } else if (mlen > 0.1) {
        P.rot += angDiff(Math.atan2(move.x, move.z), P.rot) * Math.min(1, dt * 12);
      }
      // locomotion blend in local space
      const lf = Math.cos(P.rot) * P.vel.z + Math.sin(P.rot) * P.vel.x;
      const ls = Math.cos(P.rot) * P.vel.x - Math.sin(P.rot) * P.vel.z;
      P.anim.speed = lf / 4.2; P.anim.side = -ls / 4.2;
      if (Math.hypot(P.vel.x, P.vel.z) > 1) {
        P.stepT -= dt * Math.hypot(P.vel.x, P.vel.z);
        if (P.stepT <= 0) { P.stepT = 1.6; sound.step(); }
      }
    } else if (P.state === 'attack') {
      const c = P.anim.clip;
      const ct = P.anim.ct;
      const lunge = c && ct < c.hit[1] ? P.atk.lunge * (1 - ct / c.hit[1]) : 0;
      P.vel.x = damp(P.vel.x, Math.sin(P.rot) * lunge, 14, dt);
      P.vel.z = damp(P.vel.z, Math.cos(P.rot) * lunge, 14, dt);
      P.anim.speed = 0; P.anim.side = 0;
      if (P.anim.inHit()) {
        for (const e of enemies) {
          if (e.dead || P.hitSet.has(e)) continue;
          const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) - e.radius * 0.6;
          if (d > P.atk.reach) continue;
          if (Math.abs(angDiff(Math.atan2(dx, dz), P.rot)) > P.atk.arc) continue;
          P.hitSet.add(e);
          damageEnemy(e, P.atk);
        }
      }
      // combo chaining
      if (P.queued && c && ct > c.dur * 0.62 && P.combo % 3 !== 0) { tryAttack(); }
      else if (!P.anim.clip) {
        P.state = 'free';
        if (P.queued && P.combo % 3 !== 0) tryAttack();
        else { P.combo = 0; P.queued = false; }
      }
    } else if (P.state === 'dodge') {
      P.stateT -= dt;
      P.inv -= dt;
      const k = Math.max(0, P.stateT / CLIPS.roll.dur);
      const sp = 7.5 * (0.35 + k * 0.9);
      P.vel.set(P.dodgeDir.x * sp, 0, P.dodgeDir.z * sp);
      P.anim.speed = 0; P.anim.side = 0;
      if (P.stateT <= 0) { P.state = 'free'; P.combo = 0; }
    } else if (P.state === 'hit' || P.state === 'stagger') {
      P.stateT -= dt;
      P.vel.x = damp(P.vel.x, 0, 6, dt); P.vel.z = damp(P.vel.z, 0, 6, dt);
      P.anim.speed = 0; P.anim.side = 0;
      if (P.stateT <= 0) { P.state = 'free'; P.combo = 0; }
    } else if (P.state === 'dead') {
      P.vel.set(0, 0, 0);
      P.anim.speed = 0; P.anim.side = 0;
    }

    P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
    collide(P);
    P.k.root.rotation.y = P.rot;
    P.anim.update(dt);
    P.trail.update(P.k.sword.base, P.k.sword.tip, P.state === 'attack' && P.anim.clip && P.anim.ct > P.anim.clip.hit[0] - 0.08 && P.anim.ct < P.anim.clip.hit[1] + 0.04, dt);
  }

  function updateEnemy(e, dt) {
    const P = player;
    e.flash = Math.max(0, e.flash - dt);
    e.k.setFlash(e.flash * 2.6, '#ffd2a0');
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
    const d = Math.hypot(dx, dz);
    const toP = Math.atan2(dx, dz);
    const def = e.def;
    let want = new THREE.Vector3();
    const playerAlive = P.state !== 'dead';

    if (e.state === 'dead') {
      e.deadT += dt;
      e.vel.multiplyScalar(Math.pow(0.02, dt));
      if (e.deadT > 3) e.k.root.position.y = -(e.deadT - 3) * 0.5;
      if (e.deadT > 3 && Math.random() < 0.3) fx.ashBurst(new THREE.Vector3(e.pos.x, 0, e.pos.z), 2, 1.2);
      if (e.deadT > 5.5) { removeEnemy(e); e.removed = true; }
    } else if (e.state === 'spawn') {
      e.st -= dt;
      want.set(-e.pos.x, 0, -e.pos.z).normalize().multiplyScalar(def.speed * 0.8);
      e.rot += angDiff(Math.atan2(want.x, want.z), e.rot) * Math.min(1, dt * 6);
      if (e.st <= 0) e.state = 'idle';
    } else if (e.state === 'hit' || e.state === 'stagger' || e.state === 'block') {
      e.st -= dt;
      if (e.st <= 0) { e.state = 'idle'; if (e.anim.name === 'block') e.anim.stop(); e.cd = Math.max(e.cd, 0.6); }
    } else if (e.attacking) {
      const c = e.anim.clip;
      if (!c) {
        e.attacking = false; attackers = Math.max(0, attackers - 1);
        e.state = 'idle';
        e.cd = (e.type === 'boss' ? 0.7 : 1.0) + Math.random() * (e.phase2 ? 0.6 : 1.2);
      } else {
        const ct = e.anim.ct;
        // track the player until the telegraph, then commit
        if (ct < (c.telegraph ?? 0.4)) e.rot += angDiff(toP, e.rot) * Math.min(1, dt * 5);
        if (!e.telegraphed && ct >= (c.telegraph ?? 0.4)) {
          e.telegraphed = true;
          sound.glint();
          const tip = new THREE.Vector3();
          e.k.sword.tip.getWorldPosition(tip);
          fx.sparkBurst(tip, 6, [1, 0.95, 0.8], 1.5);
          e.k.mats.eye.emissiveIntensity = 18;
        }
        if (ct > c.hit[0] - 0.15 && ct < c.hit[1]) {
          const lunge = e.anim.name === 'spin' ? 0 : (d > def.reach * 0.6 ? 3.2 : 0.5) * (e.type === 'boss' ? 1.3 : 1);
          want.set(Math.sin(e.rot) * lunge, 0, Math.cos(e.rot) * lunge);
        }
        if (e.anim.name === 'spin' && ct > c.hit[0] - 0.1 && ct < c.hit[1]) e.spinRot = (e.spinRot || 0) + dt * 18;
        if (e.anim.inHit() && !e.hitSet.has(P) && playerAlive) {
          const arc = e.anim.name === 'spin' ? Math.PI : 1.0;
          if (d < def.reach && Math.abs(angDiff(toP, e.rot)) < arc) {
            e.hitSet.add(P);
            const dmg = e.anim.name === 'eChop' ? def.dmg * 1.4 : def.dmg;
            const r = damagePlayer(Math.round(dmg * (e.phase2 ? 1.15 : 1)), e);
            if (r === 'blocked' || r === 'parried') { e.vel.set(-Math.sin(toP) * 1.5, 0, -Math.cos(toP) * 1.5); }
          }
        }
        if (e.anim.name === 'eChop' && !e.slammed && ct >= c.hit[1] - 0.02) {
          e.slammed = true;
          const tip = new THREE.Vector3();
          e.k.sword.tip.getWorldPosition(tip);
          fx.dust(tip, 14);
          shake = Math.max(shake, e.type === 'boss' ? 0.8 : 0.4);
          sound.slam();
          if (e.type === 'boss') {
            const ring = fx.shockwave(new THREE.Vector3(tip.x, 0, tip.z), 8);
            ring.owner = e; ring.hit = false;
          }
        }
      }
    } else {
      // idle / approach / circle
      e.cd -= dt;
      e.strafeT -= dt;
      if (e.strafeT <= 0) { e.strafeT = 1.5 + Math.random() * 2.5; e.strafe *= Math.random() < 0.6 ? -1 : 1; }
      e.rot += angDiff(toP, e.rot) * Math.min(1, dt * 6);
      const spd = def.speed * (e.phase2 ? 1.25 : 1);
      const maxAtk = e.type === 'boss' ? 1 : wave >= 4 ? 2 : 1;
      const canAtk = playerAlive && e.cd <= 0 && (attackers < maxAtk || e.type === 'boss');
      const range = def.reach + 0.9;
      if (canAtk && d < range) {
        const list = def.attacks;
        let name = list[Math.floor(Math.random() * list.length)];
        if (e.type === 'boss' && d < 2.2 && Math.random() < 0.5) name = 'spin';
        e.attacking = true; attackers++; e.hitsTaken = 0;
        e.telegraphed = false; e.slammed = false; e.spinRot = 0;
        e.hitSet.clear();
        e.anim.play(name, e.type === 'boss' ? (e.phase2 ? 1.35 : 1.15) : e.type === 'brute' ? 0.95 : 1);
        if (e.anim.name === 'eChop' || name === 'spin') sound.heavy();
      } else if (playerAlive && d > (canAtk ? def.reach * 0.7 : 3.4)) {
        want.set(dx / d, 0, dz / d).multiplyScalar(spd * Math.min(1, (d - 2) / 2 + 0.4));
      } else if (playerAlive) {
        const side = new THREE.Vector3(dz / d, 0, -dx / d).multiplyScalar(e.strafe * spd * 0.45);
        want.copy(side);
        if (d < 2.4) want.add(new THREE.Vector3(-dx / d, 0, -dz / d).multiplyScalar(spd * 0.5));
      }
    }

    // eye glow settles after a telegraph
    e.k.mats.eye.emissiveIntensity = damp(e.k.mats.eye.emissiveIntensity, e.k.style.eye ? 6 : 0, 4, dt);

    // separation
    for (const o of enemies) {
      if (o === e || o.dead) continue;
      const sx = e.pos.x - o.pos.x, sz = e.pos.z - o.pos.z, sd = Math.hypot(sx, sz), m = e.radius + o.radius + 0.3;
      if (sd < m && sd > 0.001) { want.x += (sx / sd) * 2.5; want.z += (sz / sd) * 2.5; }
    }
    e.vel.x = damp(e.vel.x, want.x, 8, dt);
    e.vel.z = damp(e.vel.z, want.z, 8, dt);
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    if (!e.dead) {
      const pd = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z), m = e.radius + P.radius;
      if (pd < m && pd > 0.001 && P.state !== 'dodge') {
        const push = (m - pd) / pd;
        e.pos.x += (e.pos.x - P.pos.x) * push * 0.5; e.pos.z += (e.pos.z - P.pos.z) * push * 0.5;
        P.pos.x -= (e.pos.x - P.pos.x) * push * 0.5; P.pos.z -= (e.pos.z - P.pos.z) * push * 0.5;
      }
      collide(e);
    }
    const lf = Math.cos(e.rot) * e.vel.z + Math.sin(e.rot) * e.vel.x;
    const ls = Math.cos(e.rot) * e.vel.x - Math.sin(e.rot) * e.vel.z;
    e.anim.speed = e.attacking || e.dead ? 0 : lf / 3.6;
    e.anim.side = e.attacking || e.dead ? 0 : -ls / 3.6;
    e.k.root.rotation.y = e.rot + (e.spinRot || 0);
    e.anim.update(dt);
    e.trail.update(e.k.sword.base, e.k.sword.tip, e.attacking && e.anim.clip && e.anim.ct > e.anim.clip.hit[0] - 0.1 && e.anim.ct < e.anim.clip.hit[1], dt);

    if (e.type === 'boss' && !e.phase2 && e.hp < e.max / 2 && !e.dead) {
      e.phase2 = true;
      sound.roar();
      cb.onToast('The King is enraged!');
      shake = 0.8;
      fx.ashBurst(new THREE.Vector3(e.pos.x, 0.5, e.pos.z), 80, 2);
      e.k.mats.trim.emissive.set('#ff5a10'); e.k.mats.trim.emissiveIntensity = 0.6;
      queue.push('knight', 'knight');
    }
  }

  function updateWaves(dt) {
    if (waveDelay > 0) { waveDelay -= dt; return; }
    const alive = enemies.filter((e) => !e.dead).length;
    const maxActive = wave >= 4 ? 3 : 3;
    if (queue.length && alive < maxActive) {
      spawnEnemy(queue.shift());
      waveDelay = 1.2;
      return;
    }
    if (!queue.length && alive === 0 && state === 'play' && player.state !== 'dead') {
      if (wave >= WAVES.length) {
        state = 'won';
        document.exitPointerLock?.();
        setTimeout(() => cb.onState('won', { wave, kills, time: playTime, parries }), 2500);
        cb.onBanner('Victory');
        return;
      }
      player.hp = Math.min(player.max, player.hp + 30);
      startWave(wave + 1);
      waveDelay = 3.5;
    }
  }

  function updateCamera(dt) {
    const P = player;
    if (lockTarget) {
      const ta = Math.atan2(lockTarget.pos.x - P.pos.x, lockTarget.pos.z - P.pos.z);
      // camera sits behind the player, looking towards the target
      const want = ta + Math.PI;
      yaw += angDiff(want, yaw) * Math.min(1, dt * 5);
      pitch = damp(pitch, 0.28, 3, dt);
    }
    if (isDown('camL')) yaw += dt * 2.2;
    if (isDown('camR')) yaw -= dt * 2.2;
    const dist = camera.aspect < 0.8 ? 5.6 : 4.6;
    const focus = new THREE.Vector3(P.pos.x, 1.55, P.pos.z);
    const cx = focus.x + Math.sin(yaw) * Math.cos(pitch) * dist;
    const cz = focus.z + Math.cos(yaw) * Math.cos(pitch) * dist;
    const cy = Math.max(0.4, focus.y + Math.sin(pitch) * dist);
    camera.position.set(
      damp(camera.position.x, cx, 14, dt), damp(camera.position.y, cy, 14, dt), damp(camera.position.z, cz, 14, dt)
    );
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.25;
      camera.position.y += (Math.random() - 0.5) * shake * 0.25;
    }
    const look = focus.clone();
    if (lockTarget) look.lerp(chestPos(lockTarget), 0.3);
    camera.lookAt(look);
  }

  const proj = new THREE.Vector3();
  function updateOverlay() {
    const w = host.clientWidth, h = host.clientHeight;
    for (const e of enemies) {
      if (e.dead || e.removed) continue;
      proj.set(e.pos.x, (e.type === 'boss' ? 3.2 : e.type === 'brute' ? 2.55 : 2.25), e.pos.z).project(camera);
      const vis = proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1;
      e.bar.style.display = vis && e.type !== 'boss' ? 'block' : 'none';
      e.bar.style.transform = `translate(${(proj.x * 0.5 + 0.5) * w}px, ${(-proj.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
      e.bar.firstChild.style.width = `${Math.max(0, e.hp / e.max) * 100}%`;
    }
    if (lockTarget && !lockTarget.dead) {
      chestPos(lockTarget, proj).project(camera);
      reticle.style.display = proj.z < 1 ? 'block' : 'none';
      reticle.style.transform = `translate(${(proj.x * 0.5 + 0.5) * w}px, ${(-proj.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
    } else reticle.style.display = 'none';
  }

  // attract-mode camera for the menu
  const menuEnemy = makeActor('knight');
  menuEnemy.pos.set(1.4, 0, 1.5); menuEnemy.k.root.rotation.y = Math.PI + 0.6;
  player.pos.set(-0.8, 0, -0.6); player.k.root.rotation.y = 0.5;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (paused || debugHold) { composer.render(); return; }
    tick(dt);
    composer.render();
  }

  function tick(dt) {
    t += dt;

    if (hitStop > 0) { hitStop -= dt; dt *= 0.05; }
    if (slowT > 0) { slowT -= dt; timeScale = damp(timeScale, 0.35, 10, dt); } else timeScale = damp(timeScale, 1, 6, dt);
    const gdt = dt * timeScale;

    if (state === 'menu') {
      const a = t * 0.12;
      camera.position.set(Math.sin(a) * 6.5, 2.1 + Math.sin(t * 0.3) * 0.3, Math.cos(a) * 6.5);
      camera.lookAt(0, 1.3, 0.4);
      player.anim.update(dt); menuEnemy.anim.update(dt);
      if (Math.floor(t / 2.4) !== Math.floor((t - dt) / 2.4)) {
        const atk = ['slash1', 'slash2', 'slash3'][Math.floor(t / 2.4) % 3];
        player.anim.play(atk);
        setTimeout(() => menuEnemy.anim.play(Math.random() < 0.6 ? 'block' : 'hit'), 150);
        setTimeout(() => { if (menuEnemy.anim.name === 'block') menuEnemy.anim.stop(); }, 700);
      }
      player.trail.update(player.k.sword.base, player.k.sword.tip, player.anim.inHit(), dt);
    } else {
      if (state === 'play') playTime += gdt;
      updatePlayer(gdt);
      for (const e of enemies) updateEnemy(e, gdt);
      enemies = enemies.filter((e) => !e.removed);
      if (state === 'play') updateWaves(gdt);
      // boss shockwave damage
      for (const r of fx.rings) {
        if (!r.owner || r.hit || r.radius == null) continue;
        const pd = Math.hypot(player.pos.x - r.at.x, player.pos.z - r.at.z);
        if (Math.abs(pd - r.radius) < 0.6) { r.hit = true; damagePlayer(18, r.owner, true); }
      }
      updateCamera(dt);
      updateOverlay();
    }
    pressed.clear();
    shake = Math.max(0, shake - dt * 2.2);
    hurt = Math.max(0, hurt - dt * 1.6);
    world.update(t, gdt, player.pos);
    fx.update(gdt, chestPos(player), () => { player.hp = Math.min(player.max, player.hp + 12); sfx.ding(); });
    grade.uniforms.uHurt.value = Math.max(hurt, player.hp < 30 && state === 'play' ? 0.35 + Math.sin(t * 5) * 0.15 : 0);
    grade.uniforms.uLow.value = player.hp < 30 ? 1 - player.hp / 30 : 0;
    grade.uniforms.uTime.value = t % 10;

    hudT -= dt;
    if (hudT <= 0 && state !== 'menu') {
      hudT = 0.06;
      const boss = enemies.find((e) => e.type === 'boss' && !e.dead);
      cb.onHud({
        hp: player.hp / player.max, st: player.st / player.stMax, wave, waves: WAVES.length,
        left: queue.length + enemies.filter((e) => !e.dead).length,
        boss: boss ? boss.hp / boss.max : null, lock: !!lockTarget, kills,
      });
    }
  }
  let debugHold = false;
  raf = requestAnimationFrame(frame);
  // Test hook (only with ?abdebug in the URL): step the simulation without real time.
  if (typeof location !== 'undefined' && location.search.includes('abdebug')) {
    window.__ab = {
      hold(v) { debugHold = v; },
      step(n = 1, d = 1 / 60) { for (let i = 0; i < n; i++) tick(d); composer.render(); },
      key(name, on) { if (on && !keys[name]) pressed.add(name); keys[name] = on; },
      tap(name) { pressed.add(name); },
      info() {
        return { state, wave, player: { hp: player.hp, st: player.st, state: player.state, x: player.pos.x, z: player.pos.z }, lock: !!lockTarget, kills,
          enemies: enemies.map((e) => ({ type: e.type, hp: Math.round(e.hp), state: e.state, attacking: e.attacking, d: Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z).toFixed(2) })) };
      },
      setYawToTarget() { const e = enemies.find((x) => !x.dead); if (e) yaw = Math.atan2(e.pos.x - player.pos.x, e.pos.z - player.pos.z) + Math.PI; },
      god(v) { player.max = v ? 100000 : 100; player.hp = player.max; },
      skipToWave(n) { for (const e of enemies) removeEnemy(e); enemies = []; attackers = 0; startWave(n); waveDelay = 0; },
    };
  }

  function setPaused(p) {
    paused = p;
    cb.onState(p ? 'paused' : 'play');
  }

  return {
    start() {
      scene.remove(menuEnemy.k.root);
      state = 'play';
      paused = false;
      reset();
      if (!isTouch) canvas.requestPointerLock?.();
      cb.onState('play');
    },
    resume() { setPaused(false); if (!isTouch) canvas.requestPointerLock?.(); },
    setVirtual(name, on) { if (on && !virt[name]) pressed.add(name); virt[name] = on; },
    touch,
    isTouch,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onLockChange);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      reticle.remove();
      for (const e of enemies) e.bar.remove();
      composer.dispose?.();
      renderer.dispose();
      canvas.remove();
    },
  };
}
