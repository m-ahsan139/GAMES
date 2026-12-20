import { useEffect, useRef, useState } from 'react';
import GameShell, { Overlay } from '../components/GameShell.jsx';
import { TouchButton, useIsTouch } from '../components/TouchControls.jsx';
import { createGame, createParticles, rand, pick, clamp, roundRect, mulberry32, loadBest, saveBest } from '../lib/engine.js';
import { createInput } from '../lib/input.js';
import { sfx, createEngine, tone } from '../lib/audio.js';

// ---- Road constants (pseudo-3D projection) ----
const SEG = 200;
const RUMBLE = 3;
const ROAD_W = 2000; // half width in world units
const LANES = 3;
const CAM_H = 1000;
const FOV = 100;
const DRAW = 280;
const FOG_DENSITY = 4;
const CAM_DEPTH = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);
const PLAYER_Z = CAM_H * CAM_DEPTH;
const MAX_SPEED = SEG * 60;
const ACCEL = MAX_SPEED / 5;
const BRAKE = -MAX_SPEED;
const DECEL = -MAX_SPEED / 5;
const OFFROAD_DECEL = -MAX_SPEED / 2;
const OFFROAD_LIMIT = MAX_SPEED / 4;
const CENTRIFUGAL = 0.3;
const CAR_W = 600;
const PLAYER_W = CAR_W / ROAD_W;
const TOTAL_LAPS = 3;
const N_CARS = 46;

const COLORS = {
  LIGHT: { road: '#2c1a4a', grass: '#1d0f38', rumble: '#ff4fd8', lane: '#9feaff' },
  DARK: { road: '#26163f', grass: '#170b2e', rumble: '#3ee0ff', lane: null },
  START: { road: '#f3efff', grass: '#1d0f38', rumble: '#f3efff', lane: null },
};
const FOG_COLOR = '#3b1257';

const LEN = { SHORT: 25, MEDIUM: 50, LONG: 100 };
const CURVE = { EASY: 2, MEDIUM: 4, HARD: 6 };
const HILL = { LOW: 20, MEDIUM: 40, HIGH: 60 };

const easeIn = (a, b, p) => a + (b - a) * p * p;
const easeInOut = (a, b, p) => a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5);
const interp = (a, b, p) => a + (b - a) * p;
const percentRemaining = (n, total) => (n % total) / total;
function increase(start, inc, max) {
  let r = start + inc;
  while (r >= max) r -= max;
  while (r < 0) r += max;
  return r;
}
function overlap(x1, w1, x2, w2, percent = 1) {
  const half = percent / 2;
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half);
}
const fogAt = (d) => 1 / Math.pow(Math.E, d * d * FOG_DENSITY);
const fmt = (s) => {
  if (s == null) return '--:--.-';
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(1)}`;
};

// ---- Procedural sprites ----
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

function palmSprite(seed) {
  const r = mulberry32(seed);
  return makeCanvas(220, 300, (g, w, h) => {
    const lean = (r() - 0.5) * 40;
    g.lineCap = 'round';
    g.strokeStyle = '#0d0420';
    g.lineWidth = 16;
    g.beginPath(); g.moveTo(w / 2, h); g.quadraticCurveTo(w / 2 + lean * 0.2, h * 0.5, w / 2 + lean, 70); g.stroke();
    g.strokeStyle = 'rgba(255,79,216,.55)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(w / 2 + 6, h); g.quadraticCurveTo(w / 2 + lean * 0.2 + 6, h * 0.5, w / 2 + lean + 6, 72); g.stroke();
    const cx = w / 2 + lean, cy = 70;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI + (i / 6) * Math.PI + (r() - 0.5) * 0.3;
      const len = 80 + r() * 25;
      g.strokeStyle = '#0d0420'; g.lineWidth = 12;
      g.beginPath(); g.moveTo(cx, cy);
      const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len * 0.5 + 40;
      g.quadraticCurveTo(cx + Math.cos(a) * len * 0.6, cy + Math.sin(a) * len * 0.6 - 20, ex, ey);
      g.stroke();
      g.strokeStyle = 'rgba(62,224,255,.5)'; g.lineWidth = 2.5; g.stroke();
    }
  });
}

function lampSprite() {
  return makeCanvas(90, 300, (g, w, h) => {
    g.fillStyle = '#120626';
    g.fillRect(w / 2 - 4, 30, 8, h - 30);
    g.fillRect(w / 2 - 14, h - 10, 28, 10);
    g.shadowColor = '#ffd1f5'; g.shadowBlur = 24;
    g.fillStyle = '#ffe9fb';
    roundRect(g, w / 2 - 22, 14, 44, 16, 6); g.fill();
    g.shadowBlur = 0;
    const gl = g.createRadialGradient(w / 2, 26, 2, w / 2, 26, 44);
    gl.addColorStop(0, 'rgba(255,200,240,.6)'); gl.addColorStop(1, 'rgba(255,200,240,0)');
    g.fillStyle = gl; g.fillRect(0, 0, w, 80);
  });
}

function signSprite(text, color) {
  return makeCanvas(320, 240, (g, w, h) => {
    g.fillStyle = '#120626';
    g.fillRect(40, 110, 12, h - 110);
    g.fillRect(w - 52, 110, 12, h - 110);
    g.fillStyle = '#1a0b33';
    roundRect(g, 10, 10, w - 20, 110, 14); g.fill();
    g.shadowColor = color; g.shadowBlur = 18;
    g.strokeStyle = color; g.lineWidth = 5;
    roundRect(g, 18, 18, w - 36, 94, 10); g.stroke();
    g.fillStyle = '#fff';
    g.font = '800 54px "Baloo 2", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, 68);
    g.shadowBlur = 0;
  });
}

function carSprite(color, kind) {
  return makeCanvas(160, kind === 'van' ? 120 : 86, (g, w, h) => {
    const body = kind === 'van' ? h * 0.75 : h * 0.55;
    g.fillStyle = '#0a0a0a';
    roundRect(g, 8, h - 20, 30, 20, 5); g.fill();
    roundRect(g, w - 38, h - 20, 30, 20, 5); g.fill();
    const grd = g.createLinearGradient(0, h - body, 0, h);
    grd.addColorStop(0, color); grd.addColorStop(1, '#14061f');
    g.fillStyle = grd;
    if (kind === 'van') {
      roundRect(g, 4, 6, w - 8, h - 14, 14); g.fill();
      g.fillStyle = 'rgba(20,10,40,.9)';
      roundRect(g, 18, 16, w - 36, 34, 6); g.fill();
    } else {
      g.beginPath();
      g.moveTo(30, h - body); g.lineTo(42, 6); g.lineTo(w - 42, 6); g.lineTo(w - 30, h - body);
      g.closePath(); g.fillStyle = color; g.fill();
      g.fillStyle = 'rgba(20,10,40,.9)';
      g.beginPath(); g.moveTo(38, h - body - 2); g.lineTo(47, 12); g.lineTo(w - 47, 12); g.lineTo(w - 38, h - body - 2); g.fill();
      g.fillStyle = grd;
      roundRect(g, 2, h - body, w - 4, body - 8, 10); g.fill();
    }
    g.shadowColor = '#ff2a4a'; g.shadowBlur = 12;
    g.fillStyle = '#ff3355';
    roundRect(g, 12, h - body * 0.62, 36, 9, 4); g.fill();
    roundRect(g, w - 48, h - body * 0.62, 36, 9, 4); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#e8e2ff';
    roundRect(g, w / 2 - 16, h - body * 0.5, 32, 12, 2); g.fill();
  });
}

function buildMountains(seed, n, amp) {
  const r = mulberry32(seed);
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(0.25 + r() * amp);
  pts[n] = pts[0];
  return pts;
}

export default function NeonRacer() {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const inputRef = useRef(null);
  const touch = useIsTouch();
  const [phase, setPhase] = useState('menu'); // menu | race | done
  const [hud, setHud] = useState({ speed: 0, lap: 1, time: 0, lastLap: null, bestLap: loadBest('racer-lap'), nitro: 1, count: 0 });
  const [banner, setBanner] = useState(null);
  const [result, setResult] = useState(null);

  if (!inputRef.current) {
    inputRef.current = createInput({
      left: ['ArrowLeft', 'KeyA'],
      right: ['ArrowRight', 'KeyD'],
      gas: ['ArrowUp', 'KeyW'],
      brake: ['ArrowDown', 'KeyS'],
      nitro: ['ShiftLeft', 'ShiftRight', 'Space'],
    });
  }

  useEffect(() => {
    const input = inputRef.current;
    input.attach();
    const canvas = canvasRef.current;
    const engine = createEngine();
    const fx = createParticles();

    // ---- Build track ----
    const segments = [];
    const lastY = () => (segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y);
    function addSegment(curve, y) {
      const n = segments.length;
      segments.push({
        index: n,
        p1: { world: { x: 0, y: lastY(), z: n * SEG }, camera: {}, screen: {} },
        p2: { world: { x: 0, y, z: (n + 1) * SEG }, camera: {}, screen: {} },
        curve,
        sprites: [],
        cars: [],
        color: Math.floor(n / RUMBLE) % 2 ? COLORS.DARK : COLORS.LIGHT,
        clip: 0,
        fog: 1,
      });
    }
    function addRoad(enter, hold, leave, curve, y = 0) {
      const startY = lastY();
      const endY = startY + y * SEG;
      const total = enter + hold + leave;
      for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
      for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
      for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
    const straight = (n = LEN.MEDIUM) => addRoad(n, n, n, 0, 0);
    const hill = (n = LEN.MEDIUM, h = HILL.MEDIUM) => addRoad(n, n, n, 0, h);
    const curve = (n = LEN.MEDIUM, c = CURVE.MEDIUM, h = 0) => addRoad(n, n, n, c, h);
    function sCurves() {
      addRoad(LEN.MEDIUM, LEN.MEDIUM, LEN.MEDIUM, -CURVE.EASY, 0);
      addRoad(LEN.MEDIUM, LEN.MEDIUM, LEN.MEDIUM, CURVE.MEDIUM, HILL.MEDIUM);
      addRoad(LEN.MEDIUM, LEN.MEDIUM, LEN.MEDIUM, CURVE.EASY, -HILL.LOW);
      addRoad(LEN.MEDIUM, LEN.MEDIUM, LEN.MEDIUM, -CURVE.EASY, HILL.MEDIUM);
      addRoad(LEN.MEDIUM, LEN.MEDIUM, LEN.MEDIUM, -CURVE.MEDIUM, -HILL.MEDIUM);
    }
    function bumps() {
      addRoad(10, 10, 10, 0, 5); addRoad(10, 10, 10, 0, -2); addRoad(10, 10, 10, 0, -5);
      addRoad(10, 10, 10, 0, 8); addRoad(10, 10, 10, 0, 5); addRoad(10, 10, 10, 0, -7);
      addRoad(10, 10, 10, 0, 5); addRoad(10, 10, 10, 0, -2);
    }
    function rollingHills() {
      const h = HILL.LOW / 2;
      addRoad(LEN.SHORT, LEN.SHORT, LEN.SHORT, 0, h);
      addRoad(LEN.SHORT, LEN.SHORT, LEN.SHORT, 0, -h);
      addRoad(LEN.SHORT, LEN.SHORT, LEN.SHORT, CURVE.EASY, h);
      addRoad(LEN.SHORT, LEN.SHORT, LEN.SHORT, 0, 0);
      addRoad(LEN.SHORT, LEN.SHORT, LEN.SHORT, -CURVE.EASY, h / 2);
      addRoad(LEN.SHORT, LEN.SHORT, LEN.SHORT, 0, 0);
    }

    straight(LEN.SHORT);
    rollingHills();
    sCurves();
    curve(LEN.MEDIUM, CURVE.MEDIUM, HILL.LOW);
    bumps();
    curve(LEN.LONG, -CURVE.MEDIUM, HILL.MEDIUM);
    straight();
    hill(LEN.MEDIUM, HILL.HIGH);
    sCurves();
    curve(LEN.LONG, CURVE.HARD, -HILL.LOW);
    hill(LEN.LONG, -HILL.MEDIUM);
    curve(LEN.LONG, -CURVE.MEDIUM, -HILL.LOW);
    bumps();
    straight();
    sCurves();
    // Return to height 0 so the loop joins up.
    addRoad(200, 200, 200, -CURVE.EASY, -lastY() / SEG);

    for (let i = 0; i < RUMBLE * 2; i++) segments[i + 6].color = COLORS.START;
    const trackLength = segments.length * SEG;
    const findSegment = (z) => segments[Math.floor(z / SEG) % segments.length];

    // ---- Sprites ----
    const SPR = {
      palms: [palmSprite(1), palmSprite(7), palmSprite(13)],
      lamp: lampSprite(),
      signs: [signSprite('NITRO', '#ff4fd8'), signSprite('2087', '#3ee0ff'), signSprite('TURBO', '#ffb23f'), signSprite('ARCADE', '#7dff8a')],
      start: signSprite('START', '#ffffff'),
    };
    const rng = mulberry32(42);
    const addSprite = (n, img, worldW, offset, solid = true) => {
      if (segments[n]) segments[n].sprites.push({ img, w: worldW, offset, solid });
    };
    addSprite(8, SPR.start, 1800, -1.25);
    addSprite(8, SPR.start, 1800, 1.25);
    for (let n = 20; n < segments.length; n += 18) {
      addSprite(n, SPR.lamp, 420, -1.12);
      addSprite(n + 9, SPR.lamp, 420, 1.12);
    }
    for (let n = 30; n < segments.length; n += 3) {
      if (rng() < 0.55) addSprite(n, SPR.palms[Math.floor(rng() * 3)], 1500 + rng() * 500, (rng() < 0.5 ? -1 : 1) * (1.6 + rng() * 2.5));
    }
    for (let n = 120; n < segments.length; n += 160 + Math.floor(rng() * 80)) {
      addSprite(n, SPR.signs[Math.floor(rng() * SPR.signs.length)], 1800, rng() < 0.5 ? -1.3 : 1.3);
    }

    // ---- Traffic ----
    const carColors = ['#ff4fd8', '#3ee0ff', '#ffb23f', '#7dff8a', '#b388ff', '#ff6b6b', '#f3efff'];
    const carImgs = carColors.flatMap((c) => [carSprite(c, 'car'), carSprite(c, 'van')]);
    const lanes = [-0.66, 0, 0.66];
    let cars = [];
    function resetCars() {
      for (const s of segments) s.cars.length = 0;
      cars = [];
      for (let i = 0; i < N_CARS; i++) {
        const offset = pick(lanes);
        const z = (Math.floor(rand(30, segments.length - 10))) * SEG;
        const img = pick(carImgs);
        const car = { offset, target: offset, z, img, w: CAR_W, speed: MAX_SPEED * rand(0.22, 0.6), percent: 0, timer: rand(2, 8) };
        findSegment(z).cars.push(car);
        cars.push(car);
      }
    }

    // ---- Background ----
    const stars = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random() * 0.48, r: Math.random() * 1.4 + 0.3, tw: Math.random() * 6 }));
    const mountainsFar = buildMountains(3, 14, 0.5);
    const mountainsNear = buildMountains(9, 10, 0.7);
    let sunCanvas = null;
    function buildSun(size) {
      sunCanvas = makeCanvas(Math.ceil(size * 2.6), Math.ceil(size * 2.6), (g, cw, ch) => {
        const cx = cw / 2, cy = ch / 2;
        g.shadowColor = '#ff3d9a'; g.shadowBlur = size * 0.4;
        const sg = g.createLinearGradient(0, cy - size, 0, cy + size);
        sg.addColorStop(0, '#ffe66d'); sg.addColorStop(0.55, '#ff8c42'); sg.addColorStop(1, '#ff2e88');
        g.fillStyle = sg;
        g.beginPath(); g.arc(cx, cy, size, 0, Math.PI * 2); g.fill();
        g.shadowBlur = 0;
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 7; i++) {
          const y = cy + size * 0.1 + i * i * size * 0.022 + i * size * 0.07;
          g.fillRect(0, y, cw, 2 + i * size * 0.018);
        }
      });
    }

    // ---- State ----
    let W = 0, H = 0, t = 0;
    let position = 0, speed = 0, playerX = 0, steer = 0;
    let skyOffset = 0, shake = 0, nitro = 1, nitroOn = false;
    let state = 'menu', countdown = 0, lap = 1, lapTime = 0, totalTime = 0;
    let lastLap = null, bestLap = loadBest('racer-lap'), topSpeed = 0, hits = 0;
    let hudT = 0;
    let touchMode = false;
    const speedLines = [];

    function reset() {
      position = 0; speed = 0; playerX = 0; steer = 0; nitro = 1;
      lap = 1; lapTime = 0; totalTime = 0; lastLap = null; topSpeed = 0; hits = 0;
      resetCars();
      state = 'count'; countdown = 3.99;
      engine.start();
      let lastBeep = 4;
      apiRef.current.beep = (c) => { if (c < lastBeep) { lastBeep = c; tone(c === 0 ? 880 : 440, c === 0 ? 0.5 : 0.18, { type: 'square', vol: 0.15 }); } };
    }

    function updateCars(dt) {
      for (const car of cars) {
        const oldSeg = findSegment(car.z);
        car.timer -= dt;
        if (car.timer <= 0) { car.timer = rand(3, 9); car.target = pick(lanes); }
        car.offset += (car.target - car.offset) * Math.min(1, dt * 1.2);
        car.z = increase(car.z, dt * car.speed, trackLength);
        car.percent = percentRemaining(car.z, SEG);
        const newSeg = findSegment(car.z);
        if (oldSeg !== newSeg) {
          const i = oldSeg.cars.indexOf(car);
          if (i >= 0) oldSeg.cars.splice(i, 1);
          newSeg.cars.push(car);
        }
      }
    }

    function update(dt) {
      t += dt;
      shake = Math.max(0, shake - dt * 3);
      fx.update(dt);
      if (state === 'menu') {
        // Attract mode: cruise along the track.
        position = increase(position, dt * MAX_SPEED * 0.45, trackLength);
        const ps = findSegment(position + PLAYER_Z);
        skyOffset = increase(skyOffset, 0.001 * ps.curve * 0.45, 1);
        playerX += (-ps.curve * 0.06 - playerX) * dt;
        speed = MAX_SPEED * 0.45;
        return;
      }

      const playerSeg = findSegment(position + PLAYER_Z);
      const speedPct = speed / MAX_SPEED;
      const dx = dt * 2 * Math.min(1, speedPct + 0.15);
      const startPos = position;
      updateCars(dt);

      if (countdown > 0) {
        countdown -= dt;
        apiRef.current.beep(Math.max(0, Math.ceil(countdown) - 1));
        if (state === 'count' && countdown <= 1) state = 'race';
      }
      const racing = state === 'race';
      const left = racing && (input.isDown('left') || input.axis.x < -0.3);
      const right = racing && (input.isDown('right') || input.axis.x > 0.3);
      const gas = racing && input.isDown('gas');
      const brake = racing && input.isDown('brake');
      nitroOn = racing && input.isDown('nitro') && nitro > 0.02 && speed > MAX_SPEED * 0.2;

      position = increase(position, dt * speed, trackLength);
      if (left) playerX -= dx; else if (right) playerX += dx;
      steer += ((left ? -1 : right ? 1 : 0) - steer) * Math.min(1, dt * 8);
      playerX -= dx * speedPct * playerSeg.curve * CENTRIFUGAL;

      const maxS = nitroOn ? MAX_SPEED * 1.45 : MAX_SPEED;
      if (nitroOn) { speed += ACCEL * 1.9 * dt; nitro = Math.max(0, nitro - dt * 0.3); }
      else { nitro = Math.min(1, nitro + dt * 0.05); }
      if (gas && !nitroOn) speed += ACCEL * dt;
      else if (brake) speed += BRAKE * dt;
      else if (!nitroOn) speed += DECEL * dt;
      if (speed > maxS) speed = Math.max(maxS, speed + DECEL * 2 * dt);

      if (playerX < -1 || playerX > 1) {
        if (speed > OFFROAD_LIMIT) speed += OFFROAD_DECEL * dt;
        if (speed > 1000 && Math.random() < 0.6) {
          fx.burst(W / 2 + (Math.random() - 0.5) * W * 0.12, H - 10, { count: 2, color: ['#8a5bd6', '#5e3a9e'], speed: 140, size: 7, gravity: -40, life: 0.6, angle: -Math.PI / 2, spread: 1 });
        }
        shake = Math.max(shake, 0.15 * speedPct);
        for (const s of playerSeg.sprites) {
          if (!s.solid) continue;
          const sw = s.w / ROAD_W;
          if (overlap(playerX, PLAYER_W, s.offset + (sw / 2) * (s.offset > 0 ? 1 : -1), sw)) {
            if (speed > MAX_SPEED / 5) { sfx.crash(); shake = 1; hits++; }
            speed = MAX_SPEED / 5;
            position = increase(playerSeg.p1.world.z, -PLAYER_Z, trackLength);
            break;
          }
        }
      }

      const checkSegs = [playerSeg, findSegment(position + PLAYER_Z)];
      outer: for (const seg of checkSegs) {
        for (const car of seg.cars) {
          if (speed > car.speed && overlap(playerX, PLAYER_W, car.offset, car.w / ROAD_W, 0.8)) {
            speed = car.speed * (car.speed / speed);
            position = increase(car.z, -PLAYER_Z, trackLength);
            sfx.hit(); shake = 0.8; hits++;
            fx.burst(W / 2, H * 0.78, { count: 18, color: ['#ffe66d', '#ff4fd8', '#fff'], speed: 380, size: 5, gravity: 500 });
            break outer;
          }
        }
      }

      playerX = clamp(playerX, -3, 3);
      speed = clamp(speed, 0, MAX_SPEED * 1.45);
      topSpeed = Math.max(topSpeed, speed);
      skyOffset = increase(skyOffset, (0.001 * playerSeg.curve * (position - startPos)) / SEG, 1);

      if (racing) {
        totalTime += dt;
        if (position > PLAYER_Z && startPos < PLAYER_Z && lapTime > 5) {
          lastLap = lapTime;
          if (bestLap == null || lapTime < bestLap) { bestLap = lapTime; saveBest('racer-lap', bestLap); }
          lapTime = 0;
          if (lap >= TOTAL_LAPS) {
            state = 'done';
            sfx.levelUp();
            const bestTotal = loadBest('racer-total');
            const isBest = bestTotal == null || totalTime < bestTotal;
            if (isBest) saveBest('racer-total', totalTime);
            apiRef.current.onFinish({ total: totalTime, bestLap, top: Math.round((topSpeed / MAX_SPEED) * 240), hits, isBest, bestTotal: isBest ? totalTime : bestTotal });
          } else {
            lap++;
            sfx.coin();
            apiRef.current.onBanner(lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${lap}`);
          }
        } else {
          lapTime += dt;
        }
      }
      if (state === 'done') speed = Math.max(0, speed + DECEL * dt);

      engine.set(clamp(speed / (MAX_SPEED * 1.45), 0, 1), gas || nitroOn ? 1 : 0.3);

      if (nitroOn) {
        for (let i = 0; i < 3; i++) speedLines.push({ a: rand(0, Math.PI * 2), d: rand(0.1, 0.3), v: rand(1.5, 2.5), l: rand(0.05, 0.15) });
      }
      for (let i = speedLines.length - 1; i >= 0; i--) {
        const s = speedLines[i]; s.d += s.v * dt;
        if (s.d > 1.4) speedLines.splice(i, 1);
      }

      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.1;
        apiRef.current.onHud({
          speed: Math.round((speed / MAX_SPEED) * 240),
          lap, time: lapTime, lastLap, bestLap, nitro,
          count: countdown > 0 ? Math.max(0, Math.ceil(countdown) - 1) : -1,
        });
      }
    }

    // ---- Rendering ----
    function project(p, camX, camY, camZ, w, h) {
      p.camera.x = (p.world.x || 0) - camX;
      p.camera.y = (p.world.y || 0) - camY;
      p.camera.z = (p.world.z || 0) - camZ;
      p.screen.scale = CAM_DEPTH / p.camera.z;
      p.screen.x = Math.round(w / 2 + p.screen.scale * p.camera.x * w / 2);
      p.screen.y = Math.round(h / 2 - p.screen.scale * p.camera.y * h / 2);
      p.screen.w = Math.round(p.screen.scale * ROAD_W * w / 2);
    }
    function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
      ctx.closePath(); ctx.fill();
    }
    function drawSegment(ctx, w, x1, y1, w1, x2, y2, w2, fog, color) {
      const r1 = w1 / 6, r2 = w2 / 6;
      const l1 = w1 / 32, l2 = w2 / 32;
      ctx.fillStyle = color.grass;
      ctx.fillRect(0, y2, w, y1 - y2 + 1);
      // neon grid on the ground
      if (color === COLORS.LIGHT) {
        ctx.fillStyle = 'rgba(255,79,216,.16)';
        ctx.fillRect(0, y2, w, Math.max(1, (y1 - y2) * 0.18));
      }
      poly(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, color.rumble);
      poly(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, color.rumble);
      poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, color.road);
      if (color.lane) {
        const lw1 = (w1 * 2) / LANES, lw2 = (w2 * 2) / LANES;
        let lx1 = x1 - w1 + lw1, lx2 = x2 - w2 + lw2;
        for (let lane = 1; lane < LANES; lane++, lx1 += lw1, lx2 += lw2) {
          poly(ctx, lx1 - l1 / 2, y1, lx1 + l1 / 2, y1, lx2 + l2 / 2, y2, lx2 - l2 / 2, y2, color.lane);
        }
      }
      if (fog < 1) {
        ctx.globalAlpha = 1 - fog;
        ctx.fillStyle = FOG_COLOR;
        ctx.fillRect(0, y2, w, y1 - y2 + 1);
        ctx.globalAlpha = 1;
      }
    }
    function drawSprite(ctx, w, img, worldW, scale, x, y, offX, offY, clipY) {
      const dw = worldW * scale * w / 2;
      const dh = dw * (img.height / img.width);
      const dx = x + dw * offX;
      const dy = y + dh * offY;
      const clipH = clipY ? Math.max(0, dy + dh - clipY) : 0;
      if (clipH < dh && dw > 0.5) {
        ctx.drawImage(img, 0, 0, img.width, img.height - (img.height * clipH) / dh, dx, dy, dw, dh - clipH);
      }
    }

    function drawMountains(ctx, w, horizon, pts, height, color, edge, offset) {
      const n = pts.length - 1;
      const span = w * 1.6;
      let start = -((offset * span) % span);
      if (start > 0) start -= span;
      ctx.fillStyle = color;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.5;
      for (let base = start; base < w; base += span) {
        ctx.beginPath();
        ctx.moveTo(base, horizon);
        for (let i = 0; i <= n; i++) ctx.lineTo(base + (i / n) * span, horizon - pts[i] * height);
        ctx.lineTo(base + span, horizon);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const px = base + (i / n) * span, py = horizon - pts[i] * height;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    function drawPlayer(ctx, w, h, bottomY) {
      const cw = clamp(CAR_W * (CAM_DEPTH / PLAYER_Z) * w / 2 * 0.85, 110, 250);
      const ch = cw * 0.5;
      const bounce = (speed / MAX_SPEED) * Math.sin(t * 40) * 1.2 + (playerX < -1 || playerX > 1 ? (Math.random() - 0.5) * 4 : 0);
      ctx.save();
      ctx.translate(w / 2, bottomY - 8 + bounce);
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath(); ctx.ellipse(0, 4, cw * 0.56, ch * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(steer * 0.035);
      // tires
      ctx.fillStyle = '#07040f';
      roundRect(ctx, -cw * 0.5, -ch * 0.24, cw * 0.2, ch * 0.28, 5); ctx.fill();
      roundRect(ctx, cw * 0.3, -ch * 0.24, cw * 0.2, ch * 0.28, 5); ctx.fill();
      // nitro flames
      if (nitroOn) {
        for (const sx of [-0.22, 0.22]) {
          const fl = ch * (0.35 + Math.random() * 0.35);
          const fg = ctx.createLinearGradient(0, -ch * 0.1, 0, -ch * 0.1 + fl);
          fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.3, '#7af0ff'); fg.addColorStop(1, 'rgba(62,100,255,0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(cw * sx - cw * 0.05, -ch * 0.12);
          ctx.lineTo(cw * sx + cw * 0.05, -ch * 0.12);
          ctx.lineTo(cw * sx, -ch * 0.12 + fl);
          ctx.fill();
        }
      }
      // cabin (sheared with steering)
      ctx.save();
      ctx.transform(1, 0, -steer * 0.12, 1, 0, 0);
      const glass = ctx.createLinearGradient(0, -ch * 1.02, 0, -ch * 0.62);
      glass.addColorStop(0, '#3a2a6e'); glass.addColorStop(1, '#0e0820');
      ctx.fillStyle = '#c21d7c';
      ctx.beginPath();
      ctx.moveTo(-cw * 0.4, -ch * 0.6); ctx.lineTo(-cw * 0.28, -ch * 1.04); ctx.lineTo(cw * 0.28, -ch * 1.04); ctx.lineTo(cw * 0.4, -ch * 0.6);
      ctx.fill();
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.moveTo(-cw * 0.34, -ch * 0.62); ctx.lineTo(-cw * 0.25, -ch * 0.98); ctx.lineTo(cw * 0.25, -ch * 0.98); ctx.lineTo(cw * 0.34, -ch * 0.62);
      ctx.fill();
      ctx.strokeStyle = 'rgba(62,224,255,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-cw * 0.18, -ch * 0.92); ctx.lineTo(-cw * 0.26, -ch * 0.68); ctx.stroke();
      ctx.restore();
      // body
      const bg = ctx.createLinearGradient(0, -ch * 0.66, 0, -ch * 0.05);
      bg.addColorStop(0, '#ff5fc8'); bg.addColorStop(0.5, '#e0208f'); bg.addColorStop(1, '#5a0a3e');
      ctx.fillStyle = bg;
      roundRect(ctx, -cw * 0.52, -ch * 0.66, cw * 1.04, ch * 0.56, ch * 0.12); ctx.fill();
      // spoiler
      ctx.fillStyle = '#16081f';
      ctx.fillRect(-cw * 0.34, -ch * 0.82, cw * 0.04, ch * 0.18);
      ctx.fillRect(cw * 0.3, -ch * 0.82, cw * 0.04, ch * 0.18);
      ctx.fillStyle = '#ff4fd8';
      roundRect(ctx, -cw * 0.54, -ch * 0.88, cw * 1.08, ch * 0.09, 4); ctx.fill();
      // taillights
      const braking = input.isDown('brake') && state === 'race';
      ctx.shadowColor = '#ff2a4a'; ctx.shadowBlur = braking ? 30 : 14;
      ctx.fillStyle = braking ? '#ff8a9a' : '#ff2a4a';
      roundRect(ctx, -cw * 0.47, -ch * 0.5, cw * 0.3, ch * 0.1, 4); ctx.fill();
      roundRect(ctx, cw * 0.17, -ch * 0.5, cw * 0.3, ch * 0.1, 4); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fillRect(-cw * 0.5, -ch * 0.62, cw, ch * 0.05);
      // plate + exhaust
      ctx.fillStyle = '#f3efff';
      roundRect(ctx, -cw * 0.1, -ch * 0.34, cw * 0.2, ch * 0.12, 3); ctx.fill();
      ctx.fillStyle = '#1a0b33';
      ctx.font = `800 ${Math.round(ch * 0.09)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('NEON', 0, -ch * 0.28);
      ctx.fillStyle = '#2a2a2a';
      for (const sx of [-0.22, 0.22]) { ctx.beginPath(); ctx.ellipse(cw * sx, -ch * 0.12, cw * 0.035, ch * 0.04, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }

    function render(ctx, w, h) {
      const sx = shake > 0 ? (Math.random() - 0.5) * 10 * shake : 0;
      const sy = shake > 0 ? (Math.random() - 0.5) * 8 * shake : 0;
      ctx.save();
      ctx.translate(sx, sy);
      const horizon = h / 2;

      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, '#07021a'); sky.addColorStop(0.55, '#2a0b4d'); sky.addColorStop(1, '#8f1f78');
      ctx.fillStyle = sky;
      ctx.fillRect(-20, -20, w + 40, horizon + 40);
      for (const s of stars) {
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + s.tw));
        ctx.fillStyle = '#fff';
        ctx.fillRect(((s.x - skyOffset * 0.2 + 1) % 1) * w, s.y * h, s.r, s.r);
      }
      ctx.globalAlpha = 1;
      const sunR = Math.min(w, h) * 0.2;
      if (!sunCanvas || Math.abs(sunCanvas.width - Math.ceil(sunR * 2.6)) > 2) buildSun(sunR);
      const sunX = w / 2 - ((skyOffset * 0.5 + 0.5) % 1 - 0.5) * w * 0.6;
      ctx.drawImage(sunCanvas, sunX - sunCanvas.width / 2, horizon - sunR * 0.55 - sunCanvas.height / 2);
      drawMountains(ctx, w, horizon + 2, mountainsFar, h * 0.16, '#2b0f4f', 'rgba(255,79,216,.55)', skyOffset * 1.2);
      drawMountains(ctx, w, horizon + 2, mountainsNear, h * 0.1, '#1a0833', 'rgba(62,224,255,.6)', skyOffset * 2.2);
      ctx.fillStyle = FOG_COLOR;
      ctx.fillRect(-20, horizon, w + 40, h - horizon + 20);

      // road
      const baseSeg = findSegment(position);
      const basePct = percentRemaining(position, SEG);
      const playerSeg = findSegment(position + PLAYER_Z);
      const playerPct = percentRemaining(position + PLAYER_Z, SEG);
      const playerY = interp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
      let maxy = h;
      let x = 0;
      let dx = -(baseSeg.curve * basePct);
      for (let n = 0; n < DRAW; n++) {
        const seg = segments[(baseSeg.index + n) % segments.length];
        const looped = seg.index < baseSeg.index;
        seg.fog = fogAt(n / DRAW);
        seg.clip = maxy;
        project(seg.p1, playerX * ROAD_W - x, playerY + CAM_H, position - (looped ? trackLength : 0), w, h);
        project(seg.p2, playerX * ROAD_W - x - dx, playerY + CAM_H, position - (looped ? trackLength : 0), w, h);
        x += dx;
        dx += seg.curve;
        if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
        drawSegment(ctx, w, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w, seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.fog, seg.color);
        maxy = seg.p1.screen.y;
      }

      // sprites back to front
      for (let n = DRAW - 1; n > 0; n--) {
        const seg = segments[(baseSeg.index + n) % segments.length];
        if (seg.p1.camera.z <= CAM_DEPTH) continue;
        ctx.globalAlpha = clamp(seg.fog * 1.4, 0, 1);
        for (const car of seg.cars) {
          const sc = interp(seg.p1.screen.scale, seg.p2.screen.scale, car.percent);
          const cx = interp(seg.p1.screen.x, seg.p2.screen.x, car.percent) + (sc * car.offset * ROAD_W * w) / 2;
          const cy = interp(seg.p1.screen.y, seg.p2.screen.y, car.percent);
          drawSprite(ctx, w, car.img, car.w, sc, cx, cy, -0.5, -1, seg.clip);
        }
        for (const s of seg.sprites) {
          const sc = seg.p1.screen.scale;
          const spx = seg.p1.screen.x + (sc * s.offset * ROAD_W * w) / 2;
          drawSprite(ctx, w, s.img, s.w, sc, spx, seg.p1.screen.y, s.offset < 0 ? -1 : 0, -1, seg.clip);
        }
        ctx.globalAlpha = 1;
        if (seg === playerSeg && state !== 'menu') {
          const py = h / 2 - (CAM_DEPTH / PLAYER_Z) * interp(playerSeg.p1.camera.y, playerSeg.p2.camera.y, playerPct) * h / 2;
          drawPlayer(ctx, w, h, Math.min(h, py) - (touchMode ? Math.min(150, h * 0.2) : 0));
        }
      }

      // nitro speed lines
      if (speedLines.length) {
        ctx.strokeStyle = 'rgba(200,240,255,.55)';
        ctx.lineWidth = 2;
        const cx = w / 2, cy = h * 0.5, R = Math.hypot(w, h) / 2;
        ctx.beginPath();
        for (const s of speedLines) {
          const c = Math.cos(s.a), si = Math.sin(s.a);
          ctx.moveTo(cx + c * s.d * R, cy + si * s.d * R);
          ctx.lineTo(cx + c * (s.d + s.l) * R, cy + si * (s.d + s.l) * R);
        }
        ctx.stroke();
      }
      fx.render(ctx);
      ctx.restore();

      // vignette
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, nitroOn ? 'rgba(30,120,255,.35)' : 'rgba(0,0,0,.45)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    resetCars();
    const game = createGame(canvas, {
      onResize(w, h) { W = w; H = h; },
      update,
      render,
    });

    apiRef.current = {
      start() { reset(); },
      quit() { state = 'menu'; engine.stop(); },
      setTouch(v) { touchMode = v; },
      onHud: (v) => setHud(v),
      onBanner: (b) => { setBanner(b); setTimeout(() => setBanner(null), 1600); },
      onFinish: (r) => { setResult(r); setPhase('done'); engine.stop(); },
      beep: () => {},
    };

    return () => { game.stop(); engine.stop(); input.destroy(); };
  }, []);

  useEffect(() => { apiRef.current?.setTouch(touch); }, [touch]);

  function start() {
    setResult(null);
    setPhase('race');
    apiRef.current.start();
  }

  const input = inputRef.current;
  return (
    <GameShell title="Neon Racer" accent="#ff4fd8">
      <canvas ref={canvasRef} />
      {phase === 'race' && (
        <>
          <div className="hud">
            <div className="hud-box">
              LAP <b>{Math.min(hud.lap, TOTAL_LAPS)}</b>/{TOTAL_LAPS}
              <div style={{ fontSize: 12, opacity: 0.8 }}>Time {fmt(hud.time)}</div>
            </div>
            <div className="hud-box" style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, opacity: 0.8 }}>Last {fmt(hud.lastLap)}</div>
              <div style={{ fontSize: 12, opacity: 0.8 }}>Best {fmt(hud.bestLap)}</div>
            </div>
          </div>
          <div className="racer-gauge">
            <div className="racer-speed"><b>{hud.speed}</b><span>km/h</span></div>
            <div className="racer-nitro"><i style={{ width: `${Math.round(hud.nitro * 100)}%` }} /></div>
            <span className="racer-nitro-label">NITRO</span>
          </div>
          {hud.count >= 0 && <div className="racer-count" key={hud.count}>{hud.count === 0 ? 'GO!' : hud.count}</div>}
          {banner && <div className="racer-banner">{banner}</div>}
          {touch && (
            <div className="touch">
              <div className="touch-side">
                <TouchButton input={input} name="left">◀</TouchButton>
                <TouchButton input={input} name="right">▶</TouchButton>
              </div>
              <div className="touch-side">
                <TouchButton input={input} name="brake" className="small">BRAKE</TouchButton>
                <TouchButton input={input} name="nitro" className="small">NITRO</TouchButton>
                <TouchButton input={input} name="gas" className="big">GAS</TouchButton>
              </div>
            </div>
          )}
        </>
      )}
      {phase === 'menu' && (
        <Overlay>
          <h2>Neon Racer</h2>
          <p>Three laps on a synthwave highway. Pass the traffic, stay on the road and use nitro on the straights.</p>
          <div className="keys">
            <kbd>↑ / W</kbd><span>Accelerate</span>
            <kbd>↓ / S</kbd><span>Brake</span>
            <kbd>← → / A D</kbd><span>Steer</span>
            <kbd>Shift / Space</kbd><span>Nitro boost</span>
          </div>
          {loadBest('racer-total') != null && <p>Best race: <b>{fmt(loadBest('racer-total'))}</b></p>}
          <button className="btn" onClick={start}>Start race</button>
        </Overlay>
      )}
      {phase === 'done' && result && (
        <Overlay>
          <h2>{result.isBest ? 'New record!' : 'Finished!'}</h2>
          <div className="stat-row">
            <div className="stat"><b>{fmt(result.total)}</b><span>Race time</span></div>
            <div className="stat"><b>{fmt(result.bestLap)}</b><span>Best lap</span></div>
            <div className="stat"><b>{result.top}</b><span>Top km/h</span></div>
            <div className="stat"><b>{result.hits}</b><span>Bumps</span></div>
          </div>
          {!result.isBest && <p>Your record: {fmt(result.bestTotal)}</p>}
          <button className="btn" onClick={start}>Race again</button>
        </Overlay>
      )}
    </GameShell>
  );
}
