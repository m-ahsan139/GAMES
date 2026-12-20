import { useEffect, useRef, useState } from 'react';
import GameShell, { Overlay } from '../components/GameShell.jsx';
import { TouchButton, useIsTouch } from '../components/TouchControls.jsx';
import { createGame, createParticles, clamp, lerp, mulberry32, loadBest, saveBest } from '../lib/engine.js';
import { createInput } from '../lib/input.js';
import { sfx, createEngine } from '../lib/audio.js';

const STEP = 8; // terrain sample spacing (px)
const DT = 1 / 120;
const WHEEL_R = 17;
const HEAD_R = 11;

const LEVELS = [
  {
    name: 'Green Hills', desc: 'Easy rolling hills', length: 6500, gravity: 1150, seed: 11,
    amps: [46, 22, 6], freqs: [0.0042, 0.011, 0.03], ramps: 4,
    sky: ['#79c8ff', '#e3f6ff'], far: '#a7dd8c', near: '#79c75a', grass: '#4fb328', grassDark: '#3d8f1f', dirt: ['#9a6334', '#5b3818'],
    sun: '#fff6c9', decor: 'tree',
  },
  {
    name: 'Desert Canyon', desc: 'Big jumps and steep climbs', length: 8000, gravity: 1150, seed: 23,
    amps: [95, 40, 10], freqs: [0.0045, 0.012, 0.034], ramps: 9,
    sky: ['#ff9f55', '#ffe0ad'], far: '#e9a868', near: '#cf8445', grass: '#e0b052', grassDark: '#b88a2e', dirt: ['#b8682c', '#6a3212'],
    sun: '#fff1c2', decor: 'cactus',
  },
  {
    name: 'Moon Base', desc: 'Low gravity, huge air', length: 8500, gravity: 520, seed: 37,
    amps: [110, 45, 12], freqs: [0.0032, 0.009, 0.04], ramps: 8,
    sky: ['#05071c', '#272d63'], far: '#353b72', near: '#262b57', grass: '#d9ddf2', grassDark: '#a8aecb', dirt: ['#6a7092', '#2b2e47'],
    sun: '#e8ecff', decor: 'crater', stars: true,
  },
];

function buildTerrain(level) {
  const r = mulberry32(level.seed);
  const n = Math.ceil(level.length / STEP) + 2;
  const h = new Float32Array(n);
  const ph = level.amps.map(() => r() * Math.PI * 2);
  const base = 0;
  const ramps = [];
  for (let i = 0; i < level.ramps; i++) {
    ramps.push({ x: 800 + r() * (level.length - 1600), w: 120 + r() * 80, hgt: 40 + r() * 50 });
  }
  for (let i = 0; i < n; i++) {
    const x = i * STEP;
    const prog = clamp(x / level.length, 0, 1);
    const env = clamp((x - 250) / 500, 0, 1) * clamp((level.length - 450 - x) / 400, 0, 1);
    let y = 0;
    for (let k = 0; k < level.amps.length; k++) {
      y += Math.sin(x * level.freqs[k] + ph[k]) * level.amps[k] * (0.55 + prog * 0.6);
    }
    // kickers: smooth ramps that end in a lip
    for (const rp of ramps) {
      const d = x - rp.x;
      if (d > -rp.w && d < 0) {
        const p = (d + rp.w) / rp.w;
        y -= rp.hgt * p * p * env;
      }
    }
    h[i] = base + y * env;
  }
  // smooth a bit so wheels roll nicely
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n - 1; i++) h[i] = (h[i - 1] + h[i] * 2 + h[i + 1]) / 4;
  }
  return h;
}

export default function HillRider() {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const inputRef = useRef(null);
  const touch = useIsTouch();
  const [phase, setPhase] = useState('menu'); // menu | ride | crashed | won
  const [levelIdx, setLevelIdx] = useState(0);
  const [hud, setHud] = useState({ coins: 0, time: 0, prog: 0, flips: 0 });
  const [toast, setToast] = useState(null);
  const [result, setResult] = useState(null);

  if (!inputRef.current) {
    inputRef.current = createInput({
      gas: ['ArrowUp', 'KeyW'],
      brake: ['ArrowDown', 'KeyS'],
      back: ['ArrowLeft', 'KeyA'],
      fwd: ['ArrowRight', 'KeyD'],
      restart: ['KeyR'],
    });
  }

  useEffect(() => {
    const input = inputRef.current;
    input.attach();
    const canvas = canvasRef.current;
    const engine = createEngine('sawtooth');
    const fx = createParticles();

    let L = LEVELS[0];
    let terrain = buildTerrain(L);
    let coins = [];
    let decor = [];
    let finishX = 0;
    let W = 0, H = 0, t = 0, acc = 0;
    let state = 'menu';
    let cam = { x: 0, y: 0, z: 1 };
    let time = 0, coinCount = 0, flips = 0, hudT = 0;
    let airSpin = 0, airborne = false, lastAngle = 0, airTime = 0;
    let crashT = 0;
    let wheelRot = [0, 0];
    let bike = null;

    const groundAt = (x) => {
      const i = clamp(Math.floor(x / STEP), 0, terrain.length - 2);
      const f = clamp((x - i * STEP) / STEP, 0, 1);
      return terrain[i] + (terrain[i + 1] - terrain[i]) * f;
    };

    function setupLevel(idx) {
      L = LEVELS[idx];
      terrain = buildTerrain(L);
      finishX = L.length - 300;
      const r = mulberry32(L.seed * 7);
      coins = [];
      for (let x = 500; x < finishX - 100; x += 260 + r() * 260) {
        const n = 3 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) {
          const cx = x + k * 34;
          coins.push({ x: cx, y: groundAt(cx) - 55 - Math.sin((k / (n - 1)) * Math.PI) * 30, taken: false });
        }
      }
      decor = [];
      for (let x = 60; x < L.length; x += 70 + r() * 160) decor.push({ x, s: 0.7 + r() * 0.6, v: r() });
    }

    function makeBike(x) {
      const gy = groundAt(x);
      const pt = (px, py, m) => ({ x: px, y: py, px, py, im: 1 / m, contact: false, tx: 1, ty: 0 });
      const R = pt(x - 34, gy - WHEEL_R - 2, 1);
      const F = pt(x + 34, groundAt(x + 34) - WHEEL_R - 2, 1);
      const Hd = pt(x - 4, gy - WHEEL_R - 62, 0.55);
      return {
        pts: [R, F, Hd],
        links: [
          { a: 0, b: 1, d: 68 },
          { a: 0, b: 2, d: Math.hypot(30, 60) },
          { a: 1, b: 2, d: Math.hypot(38, 60) },
        ],
      };
    }

    function reset(idx) {
      setupLevel(idx);
      bike = makeBike(160);
      time = 0; coinCount = 0; flips = 0; airSpin = 0; airborne = false; crashT = 0; airTime = 0;
      wheelRot = [0, 0];
      lastAngle = 0;
      cam.x = 160; cam.y = groundAt(160) - 80;
      state = 'ride';
      engine.start();
    }

    function collideWheel(p) {
      // pull back up if the wheel ended up under the surface
      const gy = groundAt(p.x);
      if (p.y > gy) p.y = gy - WHEEL_R * 0.5;
      let best = Infinity, cx = 0, cy = 0;
      const i0 = Math.max(0, Math.floor((p.x - WHEEL_R - STEP) / STEP));
      const i1 = Math.min(terrain.length - 2, Math.ceil((p.x + WHEEL_R + STEP) / STEP));
      for (let i = i0; i <= i1; i++) {
        const ax = i * STEP, ay = terrain[i], bx = ax + STEP, by = terrain[i + 1];
        const dx = bx - ax, dy = by - ay;
        const u = clamp(((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
        const qx = ax + dx * u, qy = ay + dy * u;
        const d = (p.x - qx) ** 2 + (p.y - qy) ** 2;
        if (d < best) { best = d; cx = qx; cy = qy; }
      }
      const dist = Math.sqrt(best);
      if (dist < WHEEL_R && dist > 0.0001) {
        const nx = (p.x - cx) / dist, ny = (p.y - cy) / dist;
        p.x += nx * (WHEEL_R - dist);
        p.y += ny * (WHEEL_R - dist);
        let vx = p.x - p.px, vy = p.y - p.py;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          const tx = vx - nx * vn, ty = vy - ny * vn;
          vx = tx * 0.995 - nx * vn * 0.12;
          vy = ty * 0.995 - ny * vn * 0.12;
          if (vn < -4) sfx.thud();
        }
        p.px = p.x - vx; p.py = p.y - vy;
        p.contact = true;
        p.tx = -ny; p.ty = nx; // forward tangent (y down)
        if (p.tx < 0) { p.tx = -p.tx; p.ty = -p.ty; }
      }
    }

    function headHitsGround(p) {
      return p.y + HEAD_R > groundAt(p.x) - 1;
    }

    function step() {
      const [R, F, Hd] = bike.pts;
      const g = L.gravity * DT * DT;
      const alive = state === 'ride';
      const gas = alive && input.isDown('gas');
      const brake = alive && input.isDown('brake');
      const lean = alive ? (input.isDown('fwd') ? 1 : 0) - (input.isDown('back') ? 1 : 0) : 0;

      for (const p of bike.pts) {
        const vx = (p.x - p.px) * 0.9993, vy = (p.y - p.py) * 0.9993;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + g;
      }

      // drive the rear wheel along the ground
      if (R.contact) {
        const v = (R.x - R.px) * R.tx + (R.y - R.py) * R.ty;
        if (gas && v < 6.2) { const a = 1700 * DT * DT; R.x += R.tx * a; R.y += R.ty * a; }
      }
      if (brake) {
        for (const p of [R, F]) {
          if (!p.contact) continue;
          const vx = p.x - p.px, vy = p.y - p.py;
          const v = vx * p.tx + vy * p.ty;
          if (v > 0.4) { p.px += p.tx * v * 0.06; p.py += p.ty * v * 0.06; }
          else if (p === R && v > -2.2) { const a = 700 * DT * DT; R.x -= R.tx * a; R.y -= R.ty * a; }
        }
      }
      // lean: rotate the bike around its middle
      if (lean !== 0) {
        const dx = F.x - R.x, dy = F.y - R.y, d = Math.hypot(dx, dy);
        const px = -dy / d, py = dx / d; // perpendicular (points "down" when level)
        const k = (R.contact || F.contact ? 0.014 : 0.03) * lean;
        R.x -= px * k; R.y -= py * k;
        F.x += px * k; F.y += py * k;
        Hd.x += (dx / d) * k * 0.6; Hd.y += (dy / d) * k * 0.6;
      }

      for (let it = 0; it < 8; it++) {
        for (const l of bike.links) {
          const a = bike.pts[l.a], b = bike.pts[l.b];
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.0001;
          const diff = (d - l.d) / d / (a.im + b.im);
          a.x += dx * diff * a.im; a.y += dy * diff * a.im;
          b.x -= dx * diff * b.im; b.y -= dy * diff * b.im;
        }
        R.contact = it === 0 ? false : R.contact;
        F.contact = it === 0 ? false : F.contact;
        collideWheel(R);
        collideWheel(F);
      }
      for (const p of bike.pts) if (p.x < 20) { p.x = 20; p.px = p.x; }
      // the rider's head never sinks into the ground
      const hg = groundAt(Hd.x) - HEAD_R;
      if (state !== 'ride' && Hd.y > hg) {
        Hd.y = hg;
        Hd.px = Hd.x - (Hd.x - Hd.px) * 0.8;
        Hd.py = Hd.y + Math.abs(Hd.y - Hd.py) * 0.3;
      }

      // wheel rotation for drawing
      for (let i = 0; i < 2; i++) {
        const p = bike.pts[i];
        const v = (p.x - p.px) * p.tx + (p.y - p.py) * p.ty;
        if (p.contact) wheelRot[i] += v / WHEEL_R;
        else if (i === 0 && gas) wheelRot[i] += 0.35;
        else wheelRot[i] += (p.x - p.px) / WHEEL_R;
      }

      // flips
      const ang = Math.atan2(F.y - R.y, F.x - R.x);
      let da = ang - lastAngle;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      lastAngle = ang;
      const inAir = !R.contact && !F.contact;
      if (inAir) { airSpin += da; airTime += DT; airborne = true; }
      else if (airborne) {
        airborne = false;
        const n = Math.floor(Math.abs(airSpin) / (Math.PI * 2) + 0.15);
        if (n > 0 && alive) {
          flips += n;
          coinCount += 5 * n;
          sfx.levelUp();
          apiRef.current.onToast(`${airSpin < 0 ? 'Backflip' : 'Front flip'}${n > 1 ? ' x' + n : ''}! +${5 * n}`);
        } else if (airTime > 1.1 && alive) {
          apiRef.current.onToast('Big air!');
        }
        airSpin = 0; airTime = 0;
      }

      if (alive && headHitsGround(Hd)) {
        state = 'crashed';
        crashT = 1.3;
        sfx.crash();
        fx.burst(Hd.x, Hd.y, { count: 30, color: [L.grass, L.dirt[0], '#ffffff'], speed: 300, size: 7, gravity: 600 });
        // let the rider fly off: drop the head links
        bike.links = [bike.links[0]];
      }
      if (alive && R.x > finishX) {
        state = 'won';
        sfx.cheer();
        for (let k = 0; k < 4; k++) fx.burst(finishX + 40, groundAt(finishX) - 120, { count: 40, color: ['#ffd23f', '#ff4d6d', '#4d96ff', '#3ddc84'], speed: 420, size: 9, shape: 'rect', gravity: 300, life: 1.6 });
        const key = `rider-${levelIdxRef.current}`;
        const best = loadBest(key);
        const isBest = best == null || time < best;
        if (isBest) saveBest(key, time);
        setTimeout(() => apiRef.current.onWin({ time, coins: coinCount, flips, isBest, best: isBest ? time : best }), 1200);
      }

      // dust
      if (R.contact && gas && Math.random() < 0.3) {
        fx.burst(R.x - 10, R.y + WHEEL_R - 2, { count: 1, color: [L.dirt[0], L.grassDark], speed: 120, size: 6, gravity: -60, life: 0.7, angle: Math.PI + 0.5, spread: 0.6 });
      }
      if (alive) time += DT;
    }

    const levelIdxRef = { current: 0 };

    function update(dt) {
      t += dt;
      if (state === 'menu') {
        cam.x += 90 * dt;
        if (cam.x > L.length - W) cam.x = 0;
        cam.y = lerp(cam.y, groundAt(cam.x) - 60, 0.05);
        fx.update(dt);
        return;
      }
      if (input.pressed('restart')) { apiRef.current.restart(); }
      acc += dt;
      let n = 0;
      while (acc >= DT && n < 8) { step(); acc -= DT; n++; }
      if (n === 8) acc = 0;
      fx.update(dt);

      const [R, F] = bike.pts;
      const cx = (R.x + F.x) / 2, cy = (R.y + F.y) / 2;
      const vx = (R.x - R.px) * 120;
      cam.x = lerp(cam.x, cx + clamp(vx * 0.35, -60, 220), Math.min(1, dt * 4));
      cam.y = lerp(cam.y, cy - 40, Math.min(1, dt * 4));
      cam.z = lerp(cam.z, 1 - clamp(Math.abs(vx) / 3000, 0, 0.18), dt * 2);

      for (const c of coins) {
        if (!c.taken && Math.hypot(c.x - cx, c.y - (cy - 20)) < 44) {
          c.taken = true; coinCount++;
          sfx.coin();
          fx.burst(c.x, c.y, { count: 10, color: ['#ffd23f', '#fff3a8'], speed: 180, size: 4, gravity: 0, life: 0.5 });
        }
      }

      if (state === 'crashed' && crashT > 0) {
        crashT -= dt;
        if (crashT <= 0) apiRef.current.onCrash({ time, coins: coinCount, prog: clamp(cx / finishX, 0, 1) });
      }

      const speed01 = clamp(Math.abs(vx) / 750, 0, 1);
      engine.set(state === 'ride' ? speed01 * 0.8 + (input.isDown('gas') ? 0.2 : 0) : 0, state === 'ride' && input.isDown('gas') ? 1 : 0.2);

      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.1;
        apiRef.current.onHud({ coins: coinCount, time, prog: clamp(cx / finishX, 0, 1), flips });
      }
    }

    // ---- Drawing ----
    function drawLayer(ctx, w, h, horizonY, par, amp, color, freq, seed) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      const off = cam.x * par;
      for (let x = 0; x <= w + 10; x += 10) {
        const wx = (x + off) * freq;
        const y = horizonY - (Math.sin(wx + seed) * 0.5 + Math.sin(wx * 2.3 + seed * 2) * 0.3 + 0.8) * amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.fill();
    }

    function drawDecor(ctx, d, gy) {
      const s = d.s;
      ctx.save();
      ctx.translate(d.x, gy);
      if (L.decor === 'tree') {
        ctx.fillStyle = '#6b4423';
        ctx.fillRect(-3 * s, -26 * s, 6 * s, 28 * s);
        ctx.fillStyle = d.v > 0.5 ? '#2f8a2a' : '#3b9e32';
        ctx.beginPath(); ctx.arc(0, -36 * s, 18 * s, 0, 7); ctx.arc(-11 * s, -26 * s, 12 * s, 0, 7); ctx.arc(11 * s, -26 * s, 12 * s, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.15)';
        ctx.beginPath(); ctx.arc(-6 * s, -42 * s, 7 * s, 0, 7); ctx.fill();
      } else if (L.decor === 'cactus') {
        ctx.strokeStyle = '#3f8f3a'; ctx.lineCap = 'round'; ctx.lineWidth = 9 * s;
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -40 * s); ctx.stroke();
        ctx.lineWidth = 6 * s;
        ctx.beginPath(); ctx.moveTo(0, -18 * s); ctx.lineTo(-12 * s, -18 * s); ctx.lineTo(-12 * s, -30 * s); ctx.stroke();
        if (d.v > 0.4) { ctx.beginPath(); ctx.moveTo(0, -26 * s); ctx.lineTo(11 * s, -26 * s); ctx.lineTo(11 * s, -36 * s); ctx.stroke(); }
      } else {
        ctx.fillStyle = 'rgba(30,32,60,.45)';
        ctx.beginPath(); ctx.ellipse(0, 3, 22 * s, 5 * s, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 3, 22 * s, 5 * s, 0, Math.PI, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    function drawBike(ctx) {
      const [R, F, Hd] = bike.pts;
      const ang = Math.atan2(F.y - R.y, F.x - R.x);
      const len = Math.hypot(F.x - R.x, F.y - R.y);
      const crashed = state === 'crashed';

      // wheels
      for (let i = 0; i < 2; i++) {
        const p = bike.pts[i];
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(wheelRot[i]);
        ctx.fillStyle = '#16161c';
        ctx.beginPath(); ctx.arc(0, 0, WHEEL_R, 0, 7); ctx.fill();
        ctx.strokeStyle = '#33333d'; ctx.lineWidth = 3;
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * (WHEEL_R - 1), Math.sin(a) * (WHEEL_R - 1)); ctx.lineTo(Math.cos(a) * (WHEEL_R - 4), Math.sin(a) * (WHEEL_R - 4)); ctx.stroke();
        }
        ctx.fillStyle = '#9aa3b5';
        ctx.beginPath(); ctx.arc(0, 0, WHEEL_R - 7, 0, 7); ctx.fill();
        ctx.fillStyle = '#16161c';
        ctx.beginPath(); ctx.arc(0, 0, WHEEL_R - 9, 0, 7); ctx.fill();
        ctx.strokeStyle = '#c9d0dd'; ctx.lineWidth = 1.5;
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * (WHEEL_R - 8), Math.sin(a) * (WHEEL_R - 8)); ctx.stroke(); }
        ctx.fillStyle = '#ff7a1a';
        ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
        ctx.restore();
      }

      // frame in bike space
      ctx.save();
      ctx.translate(R.x, R.y);
      ctx.rotate(ang);
      const k = len / 68;
      ctx.scale(k, k);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26, -14); ctx.stroke(); // swingarm
      ctx.strokeStyle = '#c0c6d4'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(68, 0); ctx.lineTo(56, -34); ctx.stroke(); // fork
      ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(50, -40); ctx.lineTo(62, -42); ctx.stroke(); // bars
      // body / tank
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(14, -22); ctx.lineTo(30, -32); ctx.lineTo(54, -34); ctx.lineTo(58, -26); ctx.lineTo(40, -14); ctx.lineTo(20, -12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffb066';
      ctx.beginPath(); ctx.moveTo(32, -31); ctx.lineTo(52, -33); ctx.lineTo(50, -29); ctx.lineTo(34, -27); ctx.fill();
      ctx.fillStyle = '#1d1d24';
      ctx.beginPath(); ctx.moveTo(4, -24); ctx.lineTo(28, -30); ctx.lineTo(30, -26); ctx.lineTo(8, -20); ctx.fill(); // seat
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(10, -24); ctx.lineTo(8, -18); ctx.fill(); // rear fender
      ctx.beginPath(); ctx.moveTo(60, -22); ctx.lineTo(80, -18); ctx.lineTo(66, -16); ctx.fill(); // front fender
      ctx.fillStyle = '#3a3a44';
      ctx.fillRect(26, -16, 14, 10); // engine
      ctx.fillStyle = '#9aa3b5';
      ctx.beginPath(); ctx.moveTo(22, -8); ctx.lineTo(-4, -10); ctx.lineTo(-4, -6); ctx.lineTo(22, -4); ctx.fill(); // exhaust
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 7px "Space Grotesk", sans-serif';
      ctx.fillText('77', 38, -24);
      ctx.restore();

      if (!crashed) {
        // rider: hip on seat, head is a physics point
        const toWorld = (lx, ly) => [R.x + (Math.cos(ang) * lx - Math.sin(ang) * ly) * k, R.y + (Math.sin(ang) * lx + Math.cos(ang) * ly) * k];
        const hip = toWorld(18, -30);
        const bar = toWorld(56, -42);
        const peg = toWorld(30, -8);
        const knee = toWorld(38, -26);
        const sh = [lerp(hip[0], Hd.x, 0.72), lerp(hip[1], Hd.y, 0.72)];
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#1d3f8f'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(knee[0], knee[1]); ctx.lineTo(peg[0], peg[1]); ctx.stroke();
        ctx.strokeStyle = '#2d6cdf'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(sh[0], sh[1]); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(lerp(hip[0], sh[0], 0.3), lerp(hip[1], sh[1], 0.3)); ctx.lineTo(lerp(hip[0], sh[0], 0.8), lerp(hip[1], sh[1], 0.8)); ctx.stroke();
        ctx.strokeStyle = '#2d6cdf'; ctx.lineWidth = 6;
        const el = [lerp(sh[0], bar[0], 0.5) + 2, lerp(sh[1], bar[1], 0.5) + 6];
        ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.lineTo(el[0], el[1]); ctx.lineTo(bar[0], bar[1]); ctx.stroke();
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(peg[0] + 3, peg[1], 4, 0, 7); ctx.fill();
      }
      // helmet
      ctx.save();
      ctx.translate(Hd.x, Hd.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#ff3d3d';
      ctx.beginPath(); ctx.arc(0, 0, HEAD_R, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-HEAD_R, -2, HEAD_R * 2, 3);
      ctx.fillStyle = '#1a1f33';
      ctx.beginPath(); ctx.moveTo(2, -5); ctx.lineTo(HEAD_R + 1, -3); ctx.lineTo(HEAD_R, 4); ctx.lineTo(3, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath(); ctx.arc(-4, -5, 3, 0, 7); ctx.fill();
      ctx.restore();
    }

    function render(ctx, w, h) {
      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, L.sky[0]); sky.addColorStop(1, L.sky[1]);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      if (L.stars) {
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 90; i++) {
          const sx = ((i * 9301 + 49297) % 233280) / 233280 * w, sy = ((i * 4967 + 1031) % 233280) / 233280 * h * 0.6;
          ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t + i));
          ctx.fillRect((sx - cam.x * 0.02 + w * 10) % w, sy, 1.6, 1.6);
        }
        ctx.globalAlpha = 1;
        // earth
        ctx.fillStyle = '#3f8ae0'; ctx.beginPath(); ctx.arc(w * 0.8, h * 0.2, 34, 0, 7); ctx.fill();
        ctx.fillStyle = '#5fc46a'; ctx.beginPath(); ctx.arc(w * 0.8 - 10, h * 0.2 - 6, 14, 0, 7); ctx.arc(w * 0.8 + 12, h * 0.2 + 10, 9, 0, 7); ctx.fill();
      } else {
        const sg = ctx.createRadialGradient(w * 0.78, h * 0.2, 10, w * 0.78, h * 0.2, 120);
        sg.addColorStop(0, L.sun); sg.addColorStop(0.3, L.sun); sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 380 - cam.x * 0.08 - t * 8) % (w + 300) + w + 300) % (w + 300) - 150;
          const cy = h * (0.12 + i * 0.07);
          ctx.beginPath(); ctx.ellipse(cx, cy, 60, 16, 0, 0, 7); ctx.ellipse(cx + 30, cy - 10, 36, 16, 0, 0, 7); ctx.fill();
        }
      }
      const z = cam.z * clamp(h / 560, 0.75, 1.6);
      const horizon = h * 0.62 - (cam.y - groundAt(cam.x)) * 0.05;
      drawLayer(ctx, w, h, horizon, 0.1, h * 0.22, L.far, 0.004, 1);
      drawLayer(ctx, w, h, horizon + h * 0.12, 0.25, h * 0.16, L.near, 0.007, 4);

      ctx.save();
      ctx.translate(w * 0.4, h * 0.55);
      ctx.scale(z, z);
      ctx.translate(-cam.x, -cam.y);
      const x0 = cam.x - (w * 0.4) / z - 20, x1 = cam.x + (w * 0.6) / z + 20;
      const bottom = cam.y + (h * 0.45) / z + 20;

      for (const d of decor) if (d.x > x0 - 40 && d.x < x1 + 40) drawDecor(ctx, d, groundAt(d.x));

      // ground
      const i0 = Math.max(0, Math.floor(x0 / STEP)), i1 = Math.min(terrain.length - 1, Math.ceil(x1 / STEP));
      const dg = ctx.createLinearGradient(0, cam.y - 100, 0, bottom);
      dg.addColorStop(0, L.dirt[0]); dg.addColorStop(1, L.dirt[1]);
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.moveTo(Math.min(i0 * STEP, x0), bottom + 400);
      if (i0 === 0) ctx.lineTo(x0, terrain[0]);
      for (let i = i0; i <= i1; i++) ctx.lineTo(i * STEP, terrain[i]);
      ctx.lineTo(i1 * STEP, bottom + 400);
      ctx.closePath(); ctx.fill();
      // dirt speckles
      ctx.fillStyle = 'rgba(0,0,0,.12)';
      for (let i = i0; i <= i1; i += 3) {
        const v = (i * 7919) % 97;
        ctx.beginPath(); ctx.arc(i * STEP + (v % 8), terrain[i] + 24 + (v % 60), 2 + (v % 4), 0, 7); ctx.fill();
      }
      // grass
      ctx.lineJoin = 'round';
      ctx.strokeStyle = L.grassDark; ctx.lineWidth = 14;
      ctx.beginPath();
      if (i0 === 0) ctx.moveTo(x0, terrain[0] + 3); for (let i = i0; i <= i1; i++) { if (i === i0 && i0 !== 0) ctx.moveTo(i * STEP, terrain[i] + 3); else ctx.lineTo(i * STEP, terrain[i] + 3); }
      ctx.stroke();
      ctx.strokeStyle = L.grass; ctx.lineWidth = 8;
      ctx.beginPath();
      if (i0 === 0) ctx.moveTo(x0, terrain[0]); for (let i = i0; i <= i1; i++) { if (i === i0 && i0 !== 0) ctx.moveTo(i * STEP, terrain[i]); else ctx.lineTo(i * STEP, terrain[i]); }
      ctx.stroke();

      // start + finish
      const fy = groundAt(finishX);
      ctx.fillStyle = '#333';
      ctx.fillRect(finishX - 3, fy - 130, 6, 130);
      ctx.fillRect(finishX + 117, fy - 130, 6, 130);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 12; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
        ctx.fillRect(finishX + c * 10, fy - 130 + r * 10 + Math.sin(t * 4 + c * 0.6) * 2, 10, 10);
      }
      ctx.fillStyle = '#fff';
      ctx.font = '800 22px "Baloo 2", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FINISH', finishX + 60, fy - 140);

      // coins
      for (const c of coins) {
        if (c.taken || c.x < x0 - 20 || c.x > x1 + 20) continue;
        const sx = Math.abs(Math.cos(t * 3 + c.x * 0.01));
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(Math.max(0.15, sx), 1);
        ctx.fillStyle = '#c98a00'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff3a8'; ctx.fillRect(-1.5, -5, 3, 10);
        ctx.restore();
      }

      if (bike) drawBike(ctx);
      fx.render(ctx);
      ctx.restore();
    }

    setupLevel(0);
    cam.y = groundAt(0) - 60;
    const game = createGame(canvas, { onResize(w, h) { W = w; H = h; }, update, render });

    apiRef.current = {
      start(idx) { levelIdxRef.current = idx; fx.list.length = 0; reset(idx); },
      restart() { apiRef.current.onRestart(); },
      onHud: (v) => setHud(v),
      onToast: (m) => { setToast({ m, k: Math.random() }); },
      onCrash: (r) => { setResult({ ...r, crashed: true }); setPhase('crashed'); engine.set(0, 0); },
      onWin: (r) => { setResult(r); setPhase('won'); engine.stop(); },
      onRestart: () => {},
    };
    return () => { game.stop(); engine.stop(); input.destroy(); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1400);
    return () => clearTimeout(id);
  }, [toast]);

  function start(idx = levelIdx) {
    setLevelIdx(idx);
    setResult(null);
    setPhase('ride');
    apiRef.current.start(idx);
  }
  // keyboard restart (R) calls back into React
  if (apiRef.current) apiRef.current.onRestart = () => start(levelIdx);

  const fmt = (s) => (s == null ? '--' : s.toFixed(1) + 's');
  const input = inputRef.current;

  return (
    <GameShell title="Hill Rider" accent="#ffb23f">
      <canvas ref={canvasRef} />
      {phase !== 'menu' && (
        <div className="hud">
          <div className="hud-box"><span className="coin-ico" /> <b>{hud.coins}</b></div>
          <div className="hud-box rider-prog">
            <div className="rider-bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            <span>{LEVELS[levelIdx].name} · {fmt(hud.time)}</span>
          </div>
          <div className="hud-box">Flips <b>{hud.flips}</b></div>
        </div>
      )}
      {toast && <div className="rider-toast" key={toast.k}>{toast.m}</div>}
      {phase === 'ride' && touch && (
        <div className="touch">
          <div className="touch-side">
            <TouchButton input={input} name="back">⟲</TouchButton>
            <TouchButton input={input} name="fwd">⟳</TouchButton>
          </div>
          <div className="touch-side">
            <TouchButton input={input} name="brake" className="small">BRAKE</TouchButton>
            <TouchButton input={input} name="gas" className="big">GAS</TouchButton>
          </div>
        </div>
      )}
      {phase === 'menu' && (
        <Overlay>
          <h2>Hill Rider</h2>
          <p>Get to the finish flag without landing on your head. A flip in the air gives you 5 coins.</p>
          <div className="keys">
            <kbd>↑ / W</kbd><span>Gas</span>
            <kbd>↓ / S</kbd><span>Brake / reverse</span>
            <kbd>← / A</kbd><span>Lean back (wheelie, backflip)</span>
            <kbd>→ / D</kbd><span>Lean forward</span>
            <kbd>R</kbd><span>Restart</span>
          </div>
          <div className="level-pick">
            {LEVELS.map((l, i) => (
              <button key={l.name} className={i === levelIdx ? 'sel' : ''} onClick={() => setLevelIdx(i)}>
                {l.name}
                <small>{l.desc}{loadBest(`rider-${i}`) != null ? ` · best ${fmt(loadBest(`rider-${i}`))}` : ''}</small>
              </button>
            ))}
          </div>
          <button className="btn" onClick={() => start(levelIdx)}>Ride</button>
        </Overlay>
      )}
      {phase === 'crashed' && result && (
        <Overlay>
          <h2>Ouch!</h2>
          <p>You made it {Math.round(result.prog * 100)}% of the way with {result.coins} coins.</p>
          <button className="btn" onClick={() => start(levelIdx)}>Try again</button>
          <button className="btn btn-ghost" onClick={() => setPhase('menu')}>Levels</button>
        </Overlay>
      )}
      {phase === 'won' && result && (
        <Overlay>
          <h2>{result.isBest ? 'New best time!' : 'Finished!'}</h2>
          <div className="stat-row">
            <div className="stat"><b>{fmt(result.time)}</b><span>Time</span></div>
            <div className="stat"><b>{result.coins}</b><span>Coins</span></div>
            <div className="stat"><b>{result.flips}</b><span>Flips</span></div>
          </div>
          {!result.isBest && <p>Best: {fmt(result.best)}</p>}
          {levelIdx < LEVELS.length - 1 && <button className="btn" onClick={() => start(levelIdx + 1)}>Next: {LEVELS[levelIdx + 1].name}</button>}
          <button className="btn btn-ghost" onClick={() => start(levelIdx)}>Ride again</button>
          <button className="btn btn-ghost" onClick={() => setPhase('menu')}>Levels</button>
        </Overlay>
      )}
    </GameShell>
  );
}
