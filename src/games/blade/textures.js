// Procedural PBR-ish textures generated on canvases (no image files).
import * as THREE from 'three';

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Tileable value noise.
function makeNoise(seed, period) {
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const p = period;
    const a = hash(((xi % p) + p) % p, ((yi % p) + p) % p, seed);
    const b = hash((((xi + 1) % p) + p) % p, ((yi % p) + p) % p, seed);
    const c = hash(((xi % p) + p) % p, (((yi + 1) % p) + p) % p, seed);
    const d = hash((((xi + 1) % p) + p) % p, (((yi + 1) % p) + p) % p, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fbmField(size, seed, baseFreq, octaves = 5) {
  const out = new Float32Array(size * size);
  const noises = [];
  for (let o = 0; o < octaves; o++) noises.push(makeNoise(seed + o * 31, baseFreq * (1 << o)));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0, amp = 0.5, norm = 0;
      for (let o = 0; o < octaves; o++) {
        const f = baseFreq * (1 << o);
        v += noises[o]((x / size) * f, (y / size) * f) * amp;
        norm += amp; amp *= 0.5;
      }
      out[y * size + x] = v / norm;
    }
  }
  return out;
}

function toCanvas(size, fn) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const [r, gg, b] = fn(i);
    d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function normalFromHeight(h, size, strength) {
  return toCanvas(size, (i) => {
    const x = i % size, y = (i / size) | 0;
    const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
    const u = h[((y - 1 + size) % size) * size + x], d = h[((y + 1) % size) * size + x];
    let nx = (l - r) * strength, ny = (u - d) * strength, nz = 1;
    const len = Math.hypot(nx, ny, nz);
    nx /= len; ny /= len; nz /= len;
    return [(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255];
  });
}

function tex(canvas, repeat, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Cobblestone courtyard floor using Voronoi cells.
export function cobblestone(size = 512, repeat = 8) {
  const cells = 7;
  const pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    pts.push({ x: (i + 0.15 + hash(i, j, 5) * 0.7) / cells, y: (j + 0.15 + hash(i, j, 9) * 0.7) / cells, s: hash(i, j, 13) });
  }
  const detail = fbmField(size, 3, 8, 5);
  const height = new Float32Array(size * size);
  const color = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x / size, py = y / size;
      const ci = Math.floor(px * cells), cj = Math.floor(py * cells);
      let d1 = 9, d2 = 9, best = null;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = ((ci + di) % cells + cells) % cells, jj = ((cj + dj) % cells + cells) % cells;
        const p = pts[jj * cells + ii];
        const ox = Math.floor((ci + di) / cells), oy = Math.floor((cj + dj) / cells);
        const dx = px - (p.x + ox), dy = py - (p.y + oy);
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; best = p; } else if (d < d2) d2 = d;
      }
      const edge = (d2 - d1) * cells;
      const det = detail[y * size + x];
      const stone = Math.min(1, edge * 4.5);
      const hgt = stone * (0.75 + best.s * 0.25) * (0.85 + det * 0.3) - (1 - stone) * 0.2;
      height[y * size + x] = hgt;
      const base = 0.36 + best.s * 0.16 + (det - 0.5) * 0.18;
      const dirt = 1 - stone;
      const i3 = (y * size + x) * 3;
      color[i3] = base * 0.98 * stone + dirt * 0.22;
      color[i3 + 1] = base * 0.93 * stone + dirt * 0.18;
      color[i3 + 2] = base * 0.86 * stone + dirt * 0.13;
    }
  }
  const map = toCanvas(size, (i) => [color[i * 3] * 255, color[i * 3 + 1] * 255, color[i * 3 + 2] * 255]);
  const rough = toCanvas(size, (i) => { const v = (0.75 + (1 - height[i]) * 0.2) * 255; return [v, v, v]; });
  const normal = normalFromHeight(height, size, 6);
  return { map: tex(map, repeat, true), roughnessMap: tex(rough, repeat), normalMap: tex(normal, repeat) };
}

// Mossy stone blocks for walls and pillars.
export function stoneBlocks(size = 512, repeatX = 2, repeatY = 2) {
  const detail = fbmField(size, 11, 6, 5);
  const moss = fbmField(size, 17, 3, 4);
  const rows = 8, cols = 4;
  const height = new Float32Array(size * size);
  const map = toCanvas(size, (i) => {
    const x = i % size, y = (i / size) | 0;
    const row = Math.floor((y / size) * rows);
    const off = row % 2 ? 0.5 : 0;
    const fx = ((x / size) * cols + off) % 1, fy = ((y / size) * rows) % 1;
    const col = Math.floor((x / size) * cols + off);
    const mortar = Math.min(fx, 1 - fx) * 4 < 0.12 || Math.min(fy, 1 - fy) * 2 < 0.06;
    const d = detail[i];
    const rs = hash(col, row, 3);
    height[i] = mortar ? 0 : 0.7 + d * 0.3;
    if (mortar) return [70, 64, 56];
    let r = 120 + rs * 40 + (d - 0.5) * 70, g = 112 + rs * 34 + (d - 0.5) * 66, b = 100 + rs * 26 + (d - 0.5) * 60;
    const m = Math.max(0, moss[i] - 0.55) * 3 * (1 - y / size * 0.6);
    r = r * (1 - m) + 62 * m; g = g * (1 - m) + 84 * m; b = b * (1 - m) + 40 * m;
    return [r, g, b];
  });
  const normal = normalFromHeight(height, size, 5);
  const m = tex(map, 1, true); m.repeat.set(repeatX, repeatY);
  const n = tex(normal, 1); n.repeat.set(repeatX, repeatY);
  return { map: m, normalMap: n };
}

// Grassy dirt for the land outside the arena.
export function groundTex(size = 512, repeat = 30) {
  const f = fbmField(size, 21, 4, 6);
  const g2 = fbmField(size, 29, 16, 3);
  const map = toCanvas(size, (i) => {
    const v = f[i], w = g2[i];
    const grass = Math.min(1, Math.max(0, (v - 0.42) * 4));
    const r = (86 + w * 30) * (1 - grass) + (68 + w * 26) * grass;
    const g = (70 + w * 24) * (1 - grass) + (84 + w * 34) * grass;
    const b = (52 + w * 16) * (1 - grass) + (40 + w * 14) * grass;
    return [r, g, b];
  });
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = f[i] * 0.6 + g2[i] * 0.4;
  return { map: tex(map, repeat, true), normalMap: tex(normalFromHeight(h, size, 4), repeat) };
}

// Brushed metal roughness with scratches, shared by all armour.
export function metalRough(size = 256) {
  const f = fbmField(size, 41, 8, 4);
  const c = toCanvas(size, (i) => { const v = (0.28 + f[i] * 0.3) * 255; return [v, v, v]; });
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(40,40,40,.5)';
  g.lineWidth = 1;
  for (let k = 0; k < 160; k++) {
    const x = hash(k, 1, 7) * size, y = hash(k, 2, 7) * size, a = hash(k, 3, 7) * Math.PI, l = 6 + hash(k, 4, 7) * 30;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return tex(c, 2);
}

// Painted heraldry for shields and tabards.
export function heraldry(main, accent, symbol = 'chevron', size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = main; g.fillRect(0, 0, size, size);
  const noise = fbmField(64, 61, 4, 3);
  g.fillStyle = accent;
  if (symbol === 'chevron') {
    g.beginPath(); g.moveTo(0, size * 0.75); g.lineTo(size / 2, size * 0.35); g.lineTo(size, size * 0.75); g.lineTo(size, size * 0.95); g.lineTo(size / 2, size * 0.55); g.lineTo(0, size * 0.95); g.fill();
  } else if (symbol === 'cross') {
    g.fillRect(size * 0.42, 0, size * 0.16, size); g.fillRect(0, size * 0.35, size, size * 0.16);
  } else if (symbol === 'sun') {
    g.beginPath(); g.arc(size / 2, size * 0.45, size * 0.16, 0, 7); g.fill();
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.save(); g.translate(size / 2, size * 0.45); g.rotate(a); g.fillRect(-4, size * 0.2, 8, size * 0.12); g.restore(); }
  }
  // weathering
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < size * size; i++) {
    const n = noise[((i % size) >> 2) + (((i / size) | 0) >> 2) * 64] - 0.5;
    for (let k = 0; k < 3; k++) img.data[i * 4 + k] = Math.max(0, Math.min(255, img.data[i * 4 + k] * (0.85 + n * 0.5)));
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Soft round glow for particles.
export function glowSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.7)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
