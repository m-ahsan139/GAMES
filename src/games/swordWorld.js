// World generation and art for Sword Quest.
import { mulberry32, clamp } from '../lib/engine.js';

export const T = 32;
export const MW = 90;
export const MH = 70;

export const TILE = { GRASS: 0, PATH: 1, WATER: 2, SAND: 3, STONE: 4, BRIDGE: 5, FLOOR: 6, FOREST: 7, ROCKY: 8 };
export const VILLAGE = { x: 45 * T, y: 35 * T, r: 10 * T };

export const SPOTS = {
  spawn: { x: 45 * T, y: 39.5 * T },
  well: { x: 45 * T + 16, y: 35 * T + 16 },
  elder: { x: 47.5 * T, y: 37.6 * T },
  smith: { x: 56.5 * T, y: 32 * T },
  mira: { x: 35 * T, y: 32 * T },
  clearing: { x: 44 * T, y: 8 * T },
  meadow: { x: 15 * T, y: 37 * T },
  hills: { x: 76 * T, y: 38 * T },
  ruins: { x: 47 * T, y: 61 * T },
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function generateWorld(seed = 7) {
  const r = mulberry32(seed);
  const tiles = new Uint8Array(MW * MH);
  const idx = (x, y) => y * MW + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
  const setT = (x, y, v) => { if (inb(x, y)) tiles[idx(x, y)] = v; };
  const getT = (x, y) => (inb(x, y) ? tiles[idx(x, y)] : TILE.WATER);

  // biomes
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      let t = TILE.GRASS;
      if (y < 20 + Math.sin(x * 0.3) * 1.5) t = TILE.FOREST;
      if (x > 65 + Math.sin(y * 0.4) * 1.5) t = TILE.ROCKY;
      setT(x, y, t);
    }
  }
  // ruins floor
  for (let y = 54; y < 68; y++) for (let x = 35; x < 60; x++) {
    if (r() < 0.9) setT(x, y, TILE.STONE);
  }
  // lake in the meadow
  for (let y = 0; y < MH; y++) for (let x = 0; x < 30; x++) {
    const d = ((x - 13) / 7) ** 2 + ((y - 24) / 4.5) ** 2;
    if (d < 1) setT(x, y, TILE.WATER);
    else if (d < 1.5) setT(x, y, TILE.SAND);
  }
  // river
  for (let y = 0; y < MH; y++) {
    const cx = 62 + Math.sin(y * 0.15) * 2;
    for (let x = Math.floor(cx - 3); x <= Math.ceil(cx + 3); x++) {
      const d = Math.abs(x - cx);
      if (d < 1.6) setT(x, y, TILE.WATER);
      else if (d < 2.4 && getT(x, y) !== TILE.WATER) setT(x, y, TILE.SAND);
    }
  }
  // paths
  function path(ax, ay, bx, by, wdt = 1.4) {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    for (let i = 0; i <= steps; i++) {
      const p = i / steps;
      const px = ax + (bx - ax) * p + Math.sin(p * 9 + ax) * 1.2 * Math.sin(p * Math.PI);
      const py = ay + (by - ay) * p + Math.cos(p * 7 + ay) * 1.2 * Math.sin(p * Math.PI);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dy) <= wdt) {
          const tx = Math.round(px + dx), ty = Math.round(py + dy);
          const cur = getT(tx, ty);
          setT(tx, ty, cur === TILE.WATER ? TILE.BRIDGE : TILE.PATH);
        }
      }
    }
  }
  path(45, 35, 8, 37);
  path(45, 35, 44, 8);
  path(45, 35, 84, 36);
  path(45, 35, 47, 58);
  path(84, 36, 78, 26, 1.1);
  path(84, 36, 76, 50, 1.1);
  // plaza
  for (let y = 29; y < 42; y++) for (let x = 39; x < 52; x++) {
    if (Math.hypot(x - 45, y - 35) < 5.2) setT(x, y, TILE.FLOOR);
  }
  // forest clearing
  for (let y = 3; y < 14; y++) for (let x = 38; x < 51; x++) {
    if (Math.hypot(x - 44, y - 8) < 4.2 && getT(x, y) === TILE.FOREST) setT(x, y, TILE.GRASS);
  }

  // ---- objects ----
  const objects = [];
  const blocked = new Uint8Array(MW * MH); // tiles reserved for objects/houses
  const addObj = (o) => { objects.push(o); return o; };

  const houses = [
    { tx: 32, ty: 26, roof: '#c4473a' },
    { tx: 53, ty: 26, roof: '#3f6fc4' },
    { tx: 32, ty: 40, roof: '#4f9e4a' },
    { tx: 53, ty: 40, roof: '#b0653a' },
  ];
  for (const h of houses) {
    for (let y = h.ty; y < h.ty + 5; y++) for (let x = h.tx; x < h.tx + 6; x++) blocked[idx(x, y)] = 2;
    addObj({ type: 'house', x: h.tx * T, y: (h.ty + 5) * T, w: 6 * T, h: 5 * T, roof: h.roof, solidRect: { x: h.tx * T + 4, y: h.ty * T + 40, w: 6 * T - 8, h: 5 * T - 44 } });
  }
  addObj({ type: 'well', x: SPOTS.well.x, y: SPOTS.well.y + 14, r: 18 });
  addObj({ type: 'anvil', x: SPOTS.smith.x + 30, y: SPOTS.smith.y + 4, r: 10 });
  addObj({ type: 'sign', x: 41.5 * T, y: 22 * T, r: 6, text: 'Forest' });

  const nearPath = (x, y, d = 1) => {
    for (let yy = -d; yy <= d; yy++) for (let xx = -d; xx <= d; xx++) {
      const t = getT(x + xx, y + yy);
      if (t === TILE.PATH || t === TILE.BRIDGE || t === TILE.FLOOR) return true;
    }
    return false;
  };
  const inVillage = (x, y) => Math.hypot(x - 45, y - 35) < 11;

  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const t = getT(x, y);
      if (blocked[idx(x, y)] || t === TILE.WATER || t === TILE.BRIDGE || t === TILE.PATH || t === TILE.FLOOR) continue;
      const edge = x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2;
      const wx = x * T + 16 + (r() - 0.5) * 14, wy = y * T + 24 + (r() - 0.5) * 10;
      if (edge) {
        addObj({ type: 'tree', x: wx, y: wy, r: 14, v: Math.floor(r() * 3), s: 1.1 + r() * 0.3 });
        blocked[idx(x, y)] = 1;
        continue;
      }
      if (nearPath(x, y) || inVillage(x, y)) {
        if (inVillage(x, y) && !nearPath(x, y) && r() < 0.05) addObj({ type: 'bush', x: wx, y: wy, s: 0.8 + r() * 0.4 });
        continue;
      }
      const clearing = Math.hypot(x - 44, y - 8) < 5;
      let p = 0;
      if (t === TILE.FOREST && !clearing) p = 0.42;
      else if (t === TILE.GRASS) p = x < 28 ? 0.03 : 0.06;
      else if (t === TILE.SAND) p = 0;
      if (r() < p) {
        addObj({ type: 'tree', x: wx, y: wy, r: 13, v: Math.floor(r() * 3), s: 0.85 + r() * 0.35, dark: t === TILE.FOREST });
        blocked[idx(x, y)] = 1;
      } else if (t === TILE.ROCKY && r() < 0.07) {
        addObj({ type: 'rock', x: wx, y: wy, r: 12, s: 0.8 + r() * 0.6 });
        blocked[idx(x, y)] = 1;
      } else if ((t === TILE.GRASS || t === TILE.FOREST) && r() < 0.05) {
        addObj({ type: 'bush', x: wx, y: wy, s: 0.7 + r() * 0.5 });
      }
    }
  }
  // ruin pillars around the arena
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (i === 9) continue; // gap facing the path
    const px = SPOTS.ruins.x + Math.cos(a) * 7.5 * T, py = SPOTS.ruins.y + Math.sin(a) * 5 * T;
    addObj({ type: 'pillar', x: px, y: py, r: 13, broken: r() < 0.4 });
  }
  // ore rocks
  const ores = [[72, 28], [81, 42], [73, 51]].map(([tx, ty]) => {
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
      const i = objects.findIndex((o) => (o.type === 'rock' || o.type === 'tree') && Math.floor(o.x / T) === x && Math.floor(o.y / T) === y);
      if (i >= 0) objects.splice(i, 1);
    }
    return addObj({ type: 'ore', x: tx * T + 16, y: ty * T + 24, r: 15, hp: 3, flash: 0 });
  });

  // solid-tile lookup (water and house footprints)
  const solid = new Uint8Array(MW * MH);
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === TILE.WATER) solid[i] = 1;

  return { tiles, objects, ores, solid, getT };
}

// Bake the ground into one big canvas.
export function bakeGround(world) {
  const { tiles } = world;
  const c = makeCanvas(MW * T, MH * T);
  const g = c.getContext('2d');
  const r = mulberry32(99);
  const COL = {
    [TILE.GRASS]: ['#6cbf4a', '#6abd48', '#6ec14c'],
    [TILE.FOREST]: ['#3f8a35', '#3d8733', '#418d37'],
    [TILE.PATH]: ['#d8b77c', '#d6b57a', '#dab97f'],
    [TILE.WATER]: ['#3a9be0', '#3796dc', '#3fa1e4'],
    [TILE.SAND]: ['#ecd59a', '#ead397', '#eed79d'],
    [TILE.STONE]: ['#9a958c', '#948f86', '#a09b92'],
    [TILE.BRIDGE]: ['#a8743f', '#a8743f', '#a8743f'],
    [TILE.FLOOR]: ['#cfc6b2', '#ccc3af', '#d2c9b5'],
    [TILE.ROCKY]: ['#9fae6a', '#9dac68', '#a2b06d'],
  };
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const t = tiles[y * MW + x];
      const cols = COL[t];
      g.fillStyle = cols[Math.floor(r() * 3)];
      g.fillRect(x * T, y * T, T, T);
    }
  }
  // large soft blotches so the ground doesn't look like a grid
  for (let i = 0; i < MW * MH * 0.6; i++) {
    const x = r() * MW * T, y = r() * MH * T;
    const t = tiles[Math.floor(y / T) * MW + Math.floor(x / T)];
    if (t === TILE.WATER || t === TILE.BRIDGE || t === TILE.FLOOR || t === TILE.STONE) continue;
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,220,.035)' : 'rgba(0,40,0,.035)';
    g.beginPath(); g.arc(x, y, 10 + r() * 26, 0, 7); g.fill();
  }
  // soft blend between tiles: scatter circles of neighbour colours along borders
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      const t = tiles[y * MW + x];
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const n = tiles[(y + dy) * MW + x + dx];
        if (n !== t && t !== TILE.WATER && n !== TILE.BRIDGE && t !== TILE.BRIDGE) {
          g.fillStyle = COL[t][0];
          for (let k = 0; k < 3; k++) {
            const px = x * T + 16 + dx * 16 + (dy !== 0 ? (r() - 0.5) * 30 : 0);
            const py = y * T + 16 + dy * 16 + (dx !== 0 ? (r() - 0.5) * 30 : 0);
            g.beginPath(); g.arc(px, py, 5 + r() * 6, 0, 7); g.fill();
          }
        }
      }
    }
  }
  // details
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const t = tiles[y * MW + x];
      const bx = x * T, by = y * T;
      if (t === TILE.GRASS || t === TILE.FOREST || t === TILE.ROCKY) {
        g.strokeStyle = t === TILE.FOREST ? 'rgba(20,60,20,.35)' : 'rgba(40,110,30,.4)';
        g.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) {
          const px = bx + r() * T, py = by + r() * T;
          g.beginPath(); g.moveTo(px, py); g.lineTo(px - 2, py - 5); g.moveTo(px + 2, py); g.lineTo(px + 3, py - 5); g.stroke();
        }
        if (t === TILE.GRASS && r() < 0.08) {
          const fc = ['#fff', '#ffd23f', '#ff7eb6', '#b39dff'][Math.floor(r() * 4)];
          const px = bx + 6 + r() * 20, py = by + 6 + r() * 20;
          g.fillStyle = fc;
          for (let p = 0; p < 5; p++) { const a = p * 1.256; g.beginPath(); g.arc(px + Math.cos(a) * 3, py + Math.sin(a) * 3, 2.2, 0, 7); g.fill(); }
          g.fillStyle = '#ffb300'; g.beginPath(); g.arc(px, py, 1.6, 0, 7); g.fill();
        }
        if (t === TILE.ROCKY && r() < 0.3) {
          g.fillStyle = 'rgba(120,110,90,.5)';
          g.beginPath(); g.ellipse(bx + r() * T, by + r() * T, 3 + r() * 4, 2 + r() * 2, 0, 0, 7); g.fill();
        }
      } else if (t === TILE.PATH) {
        g.fillStyle = 'rgba(150,110,60,.25)';
        for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(bx + r() * T, by + r() * T, 1.5 + r() * 2, 0, 7); g.fill(); }
      } else if (t === TILE.STONE || t === TILE.FLOOR) {
        g.strokeStyle = t === TILE.STONE ? 'rgba(60,55,50,.35)' : 'rgba(120,110,90,.35)';
        g.lineWidth = 1.5;
        g.strokeRect(bx + 1, by + 1, T / 2 - 1, T / 2 - 1);
        g.strokeRect(bx + T / 2, by + 1, T / 2 - 1, T / 2 - 1);
        g.strokeRect(bx + 1, by + T / 2, T - 2, T / 2 - 1);
        if (t === TILE.STONE && r() < 0.2) {
          g.fillStyle = 'rgba(70,120,50,.5)';
          g.beginPath(); g.arc(bx + r() * T, by + r() * T, 3 + r() * 4, 0, 7); g.fill();
        }
      } else if (t === TILE.BRIDGE) {
        g.fillStyle = '#8a5a2c';
        for (let k = 0; k < 4; k++) g.fillRect(bx, by + k * 8, T, 1.5);
        g.fillStyle = '#6b4320';
        g.fillRect(bx, by, 3, T);
      } else if (t === TILE.WATER) {
        g.fillStyle = 'rgba(255,255,255,.12)';
        if (r() < 0.3) g.fillRect(bx + r() * 20, by + r() * 28, 8, 2);
      }
    }
  }
  // dark rim along water edges
  g.strokeStyle = 'rgba(20,60,110,.35)';
  g.lineWidth = 3;
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
    if (tiles[y * MW + x] !== TILE.WATER) continue;
    if (tiles[(y - 1) * MW + x] !== TILE.WATER && tiles[(y - 1) * MW + x] !== TILE.BRIDGE) {
      g.beginPath(); g.moveTo(x * T, y * T + 2); g.lineTo(x * T + T, y * T + 2); g.stroke();
    }
  }
  return c;
}

export function bakeMinimap(world) {
  const c = makeCanvas(MW, MH);
  const g = c.getContext('2d');
  const col = ['#6cbf4a', '#e0c287', '#3a9be0', '#ecd59a', '#9a958c', '#a8743f', '#ddd4c0', '#2f6f2a', '#9fae6a'];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    g.fillStyle = col[world.tiles[y * MW + x]];
    g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = 'rgba(20,70,20,.5)';
  for (const o of world.objects) if (o.type === 'tree') g.fillRect(Math.floor(o.x / T), Math.floor(o.y / T), 1, 1);
  g.fillStyle = '#8a4a3a';
  for (const o of world.objects) if (o.type === 'house') g.fillRect(o.x / T, o.y / T - 5, 6, 5);
  return c;
}

// ---- sprite art ----
export function treeSprite(v, dark) {
  const c = makeCanvas(84, 100);
  const g = c.getContext('2d');
  const palettes = dark
    ? [['#1f5a24', '#2a6e2c', '#38853a'], ['#1d5422', '#276a2a', '#347d36'], ['#24602a', '#2f7532', '#3e8e40']]
    : [['#2f7a2a', '#3e9a35', '#57b84a'], ['#2b7428', '#3a9233', '#4fae44'], ['#357f2f', '#469f3c', '#62c055']];
  const [d, m, l] = palettes[v % 3];
  g.fillStyle = 'rgba(0,0,0,.22)';
  g.beginPath(); g.ellipse(42, 92, 26, 7, 0, 0, 7); g.fill();
  g.fillStyle = '#6b4423';
  g.fillRect(37, 62, 10, 30);
  g.fillStyle = '#583619';
  g.fillRect(37, 62, 4, 30);
  g.fillStyle = d;
  g.beginPath(); g.arc(42, 48, 30, 0, 7); g.arc(24, 58, 18, 0, 7); g.arc(60, 58, 18, 0, 7); g.fill();
  g.fillStyle = m;
  g.beginPath(); g.arc(40, 42, 25, 0, 7); g.arc(26, 52, 14, 0, 7); g.arc(57, 50, 14, 0, 7); g.fill();
  g.fillStyle = l;
  g.beginPath(); g.arc(34, 34, 13, 0, 7); g.arc(50, 30, 8, 0, 7); g.fill();
  if (v === 1) {
    g.fillStyle = '#e8443a';
    for (const [x, y] of [[30, 50], [52, 44], [44, 60], [58, 58]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  }
  return c;
}

export function houseSprite(roof) {
  const w = 6 * T, h = 5 * T;
  const c = makeCanvas(w, h + 10);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.2)';
  g.fillRect(6, h - 6, w - 4, 14);
  // walls
  g.fillStyle = '#f1e3c6';
  g.fillRect(8, 64, w - 16, h - 66);
  g.fillStyle = '#e2cfa8';
  g.fillRect(8, h - 14, w - 16, 12);
  g.strokeStyle = '#b9a079'; g.lineWidth = 2;
  for (let x = 8; x < w - 8; x += 24) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x, h - 2); g.stroke(); }
  // roof
  g.fillStyle = roof;
  g.beginPath(); g.moveTo(0, 70); g.lineTo(24, 6); g.lineTo(w - 24, 6); g.lineTo(w, 70); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,.18)';
  for (let y = 14; y < 70; y += 10) { g.fillRect(4 + (70 - y) * 0.33, y, w - 8 - (70 - y) * 0.66, 3); }
  g.fillStyle = 'rgba(255,255,255,.18)';
  g.beginPath(); g.moveTo(24, 6); g.lineTo(w - 24, 6); g.lineTo(w - 30, 16); g.lineTo(30, 16); g.fill();
  // chimney
  g.fillStyle = '#8e5b3a';
  g.fillRect(w - 56, 0, 16, 24);
  // door + windows
  g.fillStyle = '#7a4a24';
  g.beginPath(); g.moveTo(w / 2 - 14, h - 2); g.lineTo(w / 2 - 14, h - 36); g.arc(w / 2, h - 36, 14, Math.PI, 0); g.lineTo(w / 2 + 14, h - 2); g.fill();
  g.fillStyle = '#ffd36b';
  g.beginPath(); g.arc(w / 2 + 7, h - 20, 2, 0, 7); g.fill();
  for (const wx of [30, w - 62]) {
    g.fillStyle = '#7a4a24'; g.fillRect(wx - 3, 86, 38, 32);
    g.fillStyle = '#9ed8ff'; g.fillRect(wx, 89, 32, 26);
    g.fillStyle = '#7a4a24'; g.fillRect(wx + 15, 89, 2, 26); g.fillRect(wx, 101, 32, 2);
    g.fillStyle = '#e8443a'; g.fillRect(wx - 3, 118, 38, 6);
  }
  return c;
}

export function drawHuman(g, x, y, o) {
  const { dir = 'down', walk = 0, tunic = '#3b6fe0', hair = '#6b3a1e', skin = '#ffd9b0', hat = null, scale = 1, flash = 0, bob = 0 } = o;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = 'rgba(0,0,0,.25)';
  g.beginPath(); g.ellipse(0, 0, 11, 4, 0, 0, 7); g.fill();
  const step = Math.sin(walk) * 3;
  g.fillStyle = '#4a3423';
  g.fillRect(-6, -8 + Math.max(0, step), 5, 8 - Math.max(0, step));
  g.fillRect(1, -8 + Math.max(0, -step), 5, 8 - Math.max(0, -step));
  g.translate(0, bob);
  g.fillStyle = tunic;
  g.beginPath(); g.moveTo(-9, -8); g.lineTo(-7, -22); g.lineTo(7, -22); g.lineTo(9, -8); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.fillRect(-8, -12, 16, 2);
  g.fillStyle = skin;
  if (dir !== 'left') { g.beginPath(); g.arc(8, -15 - step * 0.4, 3, 0, 7); g.fill(); }
  if (dir !== 'right') { g.beginPath(); g.arc(-8, -15 + step * 0.4, 3, 0, 7); g.fill(); }
  // head
  g.fillStyle = skin;
  g.beginPath(); g.arc(0, -30, 9, 0, 7); g.fill();
  g.fillStyle = hair;
  if (dir === 'up') {
    g.beginPath(); g.arc(0, -30, 9.3, 0, 7); g.fill();
  } else {
    g.beginPath(); g.arc(0, -32, 9.3, Math.PI * 1.02, Math.PI * 1.98); g.fill();
    if (dir === 'left') { g.fillRect(2, -36, 7, 10); }
    if (dir === 'right') { g.fillRect(-9, -36, 7, 10); }
  }
  g.fillStyle = '#2b1a10';
  if (dir === 'down') { g.fillRect(-4, -30, 2, 3); g.fillRect(2, -30, 2, 3); }
  if (dir === 'left') g.fillRect(-6, -30, 2, 3);
  if (dir === 'right') g.fillRect(4, -30, 2, 3);
  if (hat === 'elder') {
    g.fillStyle = '#e8e8e8';
    if (dir !== 'up') { g.beginPath(); g.moveTo(-6, -26); g.lineTo(6, -26); g.lineTo(0, -14); g.fill(); }
    g.fillStyle = '#6a4fb0';
    g.beginPath(); g.moveTo(-11, -34); g.lineTo(0, -52); g.lineTo(11, -34); g.fill();
  } else if (hat === 'smith') {
    g.fillStyle = '#5a3a20';
    g.fillRect(-7, -20, 14, 12);
  } else if (hat === 'bow') {
    g.fillStyle = '#ff5d8f';
    g.beginPath(); g.arc(-5, -39, 3.5, 0, 7); g.arc(5, -39, 3.5, 0, 7); g.fill();
  }
  if (flash > 0) {
    g.globalAlpha = flash;
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(0, -30, 10, 0, 7); g.fill();
    g.fillRect(-9, -22, 18, 14);
    g.globalAlpha = 1;
  }
  g.restore();
}

export const dirOf = (a) => {
  const c = Math.cos(a), s = Math.sin(a);
  if (Math.abs(c) > Math.abs(s)) return c > 0 ? 'right' : 'left';
  return s > 0 ? 'down' : 'up';
};

export function isSolidTile(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true;
  return world.solid[ty * MW + tx] === 1;
}

export { clamp };
