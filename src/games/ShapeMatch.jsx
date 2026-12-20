import { useEffect, useRef, useState } from 'react';
import GameShell, { Overlay } from '../components/GameShell.jsx';
import { createGame, createParticles, rand, pick, shuffle, clamp, lerp, roundRect } from '../lib/engine.js';
import { sfx, speak } from '../lib/audio.js';

const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond'];
const PALETTE = ['#ff4d6d', '#4d96ff', '#3ddc84', '#ffd23f', '#ff8c42', '#9b5de5', '#ff7eb6'];
const PRAISE = ['Great job!', 'Well done!', 'You did it!', 'Super star!', 'Hooray!'];

function shapePath(ctx, type, x, y, s) {
  ctx.beginPath();
  switch (type) {
    case 'circle':
      ctx.arc(x, y, s, 0, Math.PI * 2);
      break;
    case 'square':
      roundRect(ctx, x - s * 0.92, y - s * 0.92, s * 1.84, s * 1.84, s * 0.18);
      break;
    case 'triangle':
      ctx.moveTo(x, y - s * 1.05);
      ctx.lineTo(x + s * 1.12, y + s * 0.85);
      ctx.lineTo(x - s * 1.12, y + s * 0.85);
      ctx.closePath();
      break;
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? s * 1.15 : s * 0.5;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r + s * 0.08;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'heart':
      ctx.moveTo(x, y + s * 0.95);
      ctx.bezierCurveTo(x - s * 1.7, y - s * 0.1, x - s * 0.65, y - s * 1.3, x, y - s * 0.45);
      ctx.bezierCurveTo(x + s * 0.65, y - s * 1.3, x + s * 1.7, y - s * 0.1, x, y + s * 0.95);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(x, y - s * 1.15);
      ctx.lineTo(x + s * 0.88, y);
      ctx.lineTo(x, y + s * 1.15);
      ctx.lineTo(x - s * 0.88, y);
      ctx.closePath();
      break;
    default:
      break;
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

export default function ShapeMatch() {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(1);
  const [party, setParty] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const fx = createParticles();
    let W = 0, H = 0, t = 0;
    let holes = [], pieces = [];
    let drag = null;
    let idle = 0;
    let level = 1;
    let partyT = 0;
    let running = false;
    let size = 50;

    function newRound() {
      const n = Math.min(3 + Math.floor((level - 1) / 2), 6);
      const types = shuffle(SHAPES).slice(0, n);
      const cols = shuffle(PALETTE);
      holes = types.map((type) => ({ type, filled: false, shake: 0, pulse: 0 }));
      const order = shuffle(types.map((_, i) => i));
      pieces = types.map((type, i) => ({
        type,
        color: cols[i % cols.length],
        slot: order[i],
        x: 0, y: 0, hx: 0, hy: 0,
        placed: false,
        scale: 0, wiggle: 0, back: 0,
        ph: rand(0, 6.28),
      }));
      layout(true);
      idle = 0;
    }

    function layout(fresh) {
      const n = holes.length;
      size = clamp(Math.min(W / (n * 2.9), H * 0.1), 26, 64);
      const boardY = H * 0.27;
      holes.forEach((hole, i) => {
        hole.x = W * ((i + 0.5) / n);
        hole.y = boardY;
      });
      const rows = W < 520 && n > 3 ? 2 : 1;
      const perRow = Math.ceil(n / rows);
      pieces.forEach((p) => {
        const r = Math.floor(p.slot / perRow), c = p.slot % perRow;
        const inRow = Math.min(perRow, n - r * perRow);
        p.hx = W * ((c + 0.5) / inRow);
        p.hy = H * (rows === 1 ? 0.68 : 0.6 + r * 0.2);
        if (p.placed) {
          const h = holes.find((hh) => hh.type === p.type);
          p.x = h.x; p.y = h.y;
        } else if (fresh || !drag || drag.p !== p) {
          p.x = p.hx; p.y = p.hy;
        }
      });
    }

    function pointerPos(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function onDown(e) {
      if (!running || partyT > 0) return;
      const { x, y } = pointerPos(e);
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        if (p.placed) continue;
        if (Math.hypot(x - p.x, y - p.y) < size * 1.4) {
          drag = { p, ox: x - p.x, oy: y - p.y };
          pieces.splice(i, 1); pieces.push(p); // bring to front
          canvas.setPointerCapture?.(e.pointerId);
          sfx.click();
          idle = 0;
          return;
        }
      }
    }
    function onMove(e) {
      if (!drag) return;
      const { x, y } = pointerPos(e);
      drag.p.x = x - drag.ox;
      drag.p.y = y - drag.oy;
    }
    function onUp() {
      if (!drag) return;
      const p = drag.p;
      drag = null;
      idle = 0;
      let best = null, bd = Infinity;
      for (const h of holes) {
        const d = Math.hypot(h.x - p.x, h.y - p.y);
        if (d < bd) { bd = d; best = h; }
      }
      if (best && bd < size * 1.5) {
        if (best.type === p.type && !best.filled) {
          best.filled = true;
          p.placed = true;
          p.x = best.x; p.y = best.y;
          p.wiggle = 1;
          fx.burst(best.x, best.y, { count: 26, color: [p.color, '#fff', '#ffe066'], speed: 320, size: 7, gravity: 120 });
          sfx.ding();
          speak(p.type === 'diamond' ? 'Diamond!' : p.type + '!');
          if (pieces.every((q) => q.placed)) {
            partyT = 2.8;
            setParty(true);
            setTimeout(() => { sfx.cheer(); speak(pick(PRAISE)); }, 500);
            for (let k = 0; k < 5; k++) {
              setTimeout(() => fx.burst(rand(W * 0.1, W * 0.9), rand(H * 0.2, H * 0.6), { count: 36, color: PALETTE, speed: 400, size: 12, shape: 'rect', gravity: 260, life: 1.6 }), 300 + k * 200);
            }
          }
          return;
        }
        best.shake = 1;
        sfx.boing();
        speak(`That's a ${p.type}. Try another spot!`);
      }
      p.back = 1; // fly home
    }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    function drawFace(ctx, x, y, s, happy) {
      ctx.fillStyle = '#2b1640';
      ctx.strokeStyle = '#2b1640';
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, s * 0.09);
      const ex = s * 0.3, ey = -s * 0.05;
      if (happy) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + side * ex, y + ey + s * 0.05, s * 0.12, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        }
      } else {
        ctx.beginPath(); ctx.arc(x - ex, y + ey, s * 0.1, 0, 7); ctx.arc(x + ex, y + ey, s * 0.1, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x - ex + s * 0.03, y + ey - s * 0.03, s * 0.035, 0, 7); ctx.arc(x + ex + s * 0.03, y + ey - s * 0.03, s * 0.035, 0, 7); ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y + s * 0.18, s * (happy ? 0.22 : 0.16), 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,120,150,.5)';
      ctx.beginPath(); ctx.arc(x - s * 0.5, y + s * 0.2, s * 0.1, 0, 7); ctx.arc(x + s * 0.5, y + s * 0.2, s * 0.1, 0, 7); ctx.fill();
    }

    const game = createGame(canvas, {
      onResize(w, h) { W = w; H = h; layout(false); },
      update(dt) {
        t += dt;
        if (running && partyT <= 0) idle += dt;
        for (const p of pieces) {
          p.scale = Math.min(1, p.scale + dt * 3);
          p.wiggle = Math.max(0, p.wiggle - dt * 1.5);
          if (p.back > 0 && (!drag || drag.p !== p)) {
            p.x = lerp(p.x, p.hx, Math.min(1, dt * 10));
            p.y = lerp(p.y, p.hy, Math.min(1, dt * 10));
            if (Math.hypot(p.x - p.hx, p.y - p.hy) < 1) p.back = 0;
          }
        }
        for (const h of holes) { h.shake = Math.max(0, h.shake - dt * 2.5); }
        if (partyT > 0) {
          partyT -= dt;
          if (partyT <= 0) {
            level++;
            setRound(level);
            setParty(false);
            newRound();
          }
        }
        fx.update(dt);
      },
      render(ctx, w, h) {
        // wall
        ctx.fillStyle = '#fff3d6';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255, 180, 120, .18)';
        for (let y = 20; y < h * 0.82; y += 46) {
          for (let x = ((y / 46) % 2) * 23 + 10; x < w; x += 46) {
            ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
          }
        }
        // floor
        const fy = h * 0.82;
        ctx.fillStyle = '#e8b878';
        ctx.fillRect(0, fy, w, h - fy);
        ctx.strokeStyle = 'rgba(150, 90, 30, .25)';
        ctx.lineWidth = 2;
        for (let x = -h; x < w; x += 70) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + (h - fy) * 0.6, fy); ctx.stroke(); }
        ctx.fillStyle = '#c98f4f';
        ctx.fillRect(0, fy - 6, w, 8);

        // board
        const bh = size * 3.4, by = holes.length ? holes[0].y - bh / 2 : h * 0.15;
        ctx.fillStyle = 'rgba(0,0,0,.12)';
        roundRect(ctx, 14, by + 8, w - 28, bh, 28); ctx.fill();
        const wood = ctx.createLinearGradient(0, by, 0, by + bh);
        wood.addColorStop(0, '#f0c27a'); wood.addColorStop(1, '#d99a4e');
        ctx.fillStyle = wood;
        roundRect(ctx, 14, by, w - 28, bh, 28); ctx.fill();
        ctx.strokeStyle = 'rgba(140, 80, 20, .25)';
        ctx.lineWidth = 2;
        for (let i = 1; i < 5; i++) {
          ctx.beginPath();
          const yy = by + (bh * i) / 5;
          ctx.moveTo(30, yy);
          for (let x = 30; x < w - 30; x += 30) ctx.lineTo(x, yy + Math.sin(x * 0.03 + i) * 3);
          ctx.stroke();
        }

        // holes
        for (const hole of holes) {
          const sx = Math.sin(t * 40) * 8 * hole.shake;
          const hint = !hole.filled && idle > 6 && drag == null && pieces.find((p) => !p.placed)?.type === hole.type;
          ctx.save();
          ctx.translate(sx, 0);
          shapePath(ctx, hole.type, hole.x, hole.y + 3, size * 1.04);
          ctx.fillStyle = 'rgba(255,255,255,.35)';
          ctx.fill();
          shapePath(ctx, hole.type, hole.x, hole.y, size * 1.04);
          ctx.fillStyle = '#8a5520';
          ctx.fill();
          ctx.setLineDash([7, 7]);
          ctx.lineWidth = 3;
          ctx.strokeStyle = hint ? `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 8)})` : 'rgba(255,240,210,.6)';
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // pieces
        for (const p of pieces) {
          const dragging = drag && drag.p === p;
          const unplaced = pieces.find((q) => !q.placed);
          const hint = !p.placed && !dragging && idle > 6 && unplaced === p;
          const bob = p.placed || dragging ? 0 : Math.sin(t * 2.2 + p.ph) * 4;
          const wig = (hint ? Math.sin(t * 18) * 0.12 : 0) + Math.sin(t * 25) * 0.15 * p.wiggle;
          const sc = p.scale * (dragging ? 1.15 : 1) * (1 + p.wiggle * 0.15);
          const s = size * sc;
          ctx.save();
          ctx.translate(p.x, p.y + bob);
          ctx.rotate(wig);
          if (!p.placed) {
            ctx.fillStyle = 'rgba(0,0,0,.15)';
            ctx.beginPath(); ctx.ellipse(0, s * 1.25 + (dragging ? 16 : 0), s * 0.9, s * 0.2, 0, 0, 7); ctx.fill();
          }
          shapePath(ctx, p.type, 0, 4, s);
          ctx.fillStyle = shade(p.color, -50);
          ctx.fill();
          shapePath(ctx, p.type, 0, 0, s);
          const g = ctx.createLinearGradient(0, -s, 0, s);
          g.addColorStop(0, shade(p.color, 40)); g.addColorStop(1, p.color);
          ctx.fillStyle = g;
          ctx.fill();
          ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round';
          ctx.stroke();
          drawFace(ctx, 0, p.type === 'triangle' ? s * 0.25 : p.type === 'heart' ? -s * 0.05 : 0, s * (p.type === 'triangle' || p.type === 'star' ? 0.75 : 1), p.placed);
          ctx.restore();
        }
        fx.render(ctx);
      },
    });

    apiRef.current = { start() { running = true; newRound(); speak('Put each shape in its home!'); } };
    return () => {
      game.stop();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      window.speechSynthesis?.cancel();
    };
  }, []);

  return (
    <GameShell title="Shape Match" accent="#3fc5ff" kid>
      <canvas ref={canvasRef} />
      {started && <div className="kid-round">Round {round}</div>}
      {party && <div className="kid-party">Hooray!</div>}
      {!started && (
        <Overlay className="kid-overlay">
          <h2>Shape Match</h2>
          <p>Drag each shape friend to the hole it fits in.</p>
          <button className="btn kid-btn" onClick={() => { setStarted(true); apiRef.current?.start(); }}>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            Play
          </button>
        </Overlay>
      )}
    </GameShell>
  );
}
