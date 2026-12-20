// Tiny canvas game loop: handles DPR-aware resizing and a clamped delta time.
export function createGame(canvas, { update, render, onResize }) {
  const ctx = canvas.getContext('2d');
  const host = canvas.parentElement;
  let w = 0, h = 0, dpr = 1, raf = 0, last = performance.now(), running = true;

  function resize() {
    const r = host.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, Math.floor(r.width));
    h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    if (onResize) onResize(w, h);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    if (update) update(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render(ctx, w, h);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    ctx,
    get w() { return w; },
    get h() { return h; },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Deterministic PRNG so worlds look the same every visit.
export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Simple particle system shared by several games.
export function createParticles() {
  const list = [];
  return {
    list,
    burst(x, y, opts = {}) {
      const n = opts.count ?? 16;
      const sp = opts.spread ?? 0.5;
      for (let i = 0; i < n; i++) {
        const a = opts.angle != null ? opts.angle + rand(-sp, sp) : rand(0, Math.PI * 2);
        const s = rand(opts.speedMin ?? 60, opts.speed ?? 260);
        list.push({
          x, y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: rand(0.5, 1) * (opts.life ?? 0.9),
          max: opts.life ?? 0.9,
          size: rand(0.6, 1.2) * (opts.size ?? 6),
          color: Array.isArray(opts.color) ? pick(opts.color) : opts.color ?? '#fff',
          g: opts.gravity ?? 300,
          drag: opts.drag ?? 1.5,
          shape: opts.shape ?? 'circle',
          rot: rand(0, 6.28),
          vr: rand(-8, 8),
        });
      }
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0) { list.splice(i, 1); continue; }
        p.vx *= 1 - Math.min(1, p.drag * dt);
        p.vy *= 1 - Math.min(1, p.drag * dt);
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
      }
    },
    render(ctx) {
      for (const p of list) {
        const t = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = t;
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.4 + 0.6 * t)), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

export function loadBest(key, fallback = null) {
  try {
    const v = localStorage.getItem('arcade:' + key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
export function saveBest(key, value) {
  try { localStorage.setItem('arcade:' + key, JSON.stringify(value)); } catch { /* ignore */ }
}
