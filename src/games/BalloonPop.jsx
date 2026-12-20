import { useEffect, useRef, useState } from 'react';
import GameShell, { Overlay } from '../components/GameShell.jsx';
import { createGame, createParticles, rand, pick, clamp } from '../lib/engine.js';
import { sfx, speak } from '../lib/audio.js';

const COLORS = [
  { name: 'red', hex: '#ff4d6d', dark: '#c9184a' },
  { name: 'blue', hex: '#4d96ff', dark: '#1e5bd6' },
  { name: 'green', hex: '#3ddc84', dark: '#1a9e55' },
  { name: 'yellow', hex: '#ffd23f', dark: '#d9a400' },
  { name: 'orange', hex: '#ff8c42', dark: '#d65f12' },
  { name: 'purple', hex: '#9b5de5', dark: '#6a2fb8' },
  { name: 'pink', hex: '#ff7eb6', dark: '#e0458a' },
];
const GOAL = 6;
const PRAISE = ['Great job!', 'Super!', 'You did it!', 'Amazing!', 'Wonderful!'];

export default function BalloonPop() {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const [started, setStarted] = useState(false);
  const [target, setTarget] = useState(COLORS[0]);
  const [stars, setStars] = useState(0);
  const [party, setParty] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const balloons = [];
    const fx = createParticles();
    const words = [];
    const clouds = Array.from({ length: 6 }, () => ({ x: rand(0, 1), y: rand(0.05, 0.45), s: rand(0.6, 1.3), v: rand(0.008, 0.02) }));
    let W = 0, H = 0, t = 0, spawnT = 0;
    let tgt = COLORS[0];
    let count = 0;
    let running = false;
    let partyT = 0;

    const radius = () => clamp(Math.min(W, H) * 0.085, 34, 72);

    function spawn() {
      const r = radius() * rand(0.9, 1.1);
      // Make sure the target colour shows up often.
      const c = Math.random() < 0.42 ? tgt : pick(COLORS);
      balloons.push({
        x: rand(r + 8, W - r - 8),
        y: H + r * 2,
        r,
        c,
        vy: rand(55, 85) * (H / 700 + 0.4),
        ph: rand(0, 6.28),
        sway: rand(10, 22),
        bx: 0,
        scale: 1,
      });
    }

    function newTarget() {
      let n;
      do { n = pick(COLORS); } while (n === tgt);
      tgt = n;
      count = 0;
      setTarget(n);
      setStars(0);
      setTimeout(() => speak(`Pop the ${n.name} balloons!`), 300);
    }

    function popAt(px, py) {
      if (!running) return;
      for (let i = balloons.length - 1; i >= 0; i--) {
        const b = balloons[i];
        const dx = (px - (b.x + b.bx)) / b.r;
        const dy = (py - b.y) / (b.r * 1.18);
        if (dx * dx + dy * dy <= 1.25) {
          balloons.splice(i, 1);
          fx.burst(b.x + b.bx, b.y, { count: 22, color: [b.c.hex, b.c.dark, '#fff'], speed: 380, size: 8, gravity: 500 });
          fx.burst(b.x + b.bx, b.y, { count: 10, color: [b.c.hex, b.c.dark], speed: 240, size: 16, shape: 'rect', gravity: 400 });
          sfx.pop();
          const good = b.c === tgt;
          words.push({ x: b.x + b.bx, y: b.y, text: b.c.name[0].toUpperCase() + b.c.name.slice(1) + (good ? '!' : ''), color: b.c.hex, life: 1.2, good });
          if (good && partyT <= 0) {
            count++;
            setStars(count);
            setTimeout(() => sfx.ding(), 60);
            if (count >= GOAL) {
              partyT = 3.2;
              setParty(true);
              sfx.cheer();
              speak(pick(PRAISE));
              for (let k = 0; k < 6; k++) {
                setTimeout(() => fx.burst(rand(W * 0.1, W * 0.9), rand(H * 0.15, H * 0.5), { count: 40, color: COLORS.map((c) => c.hex), speed: 420, size: 12, shape: 'rect', gravity: 260, life: 1.6 }), k * 220);
              }
            } else {
              speak(b.c.name);
            }
          } else {
            speak(b.c.name);
          }
          return;
        }
      }
    }

    function onDown(e) {
      const r = canvas.getBoundingClientRect();
      popAt(e.clientX - r.left, e.clientY - r.top);
    }
    canvas.addEventListener('pointerdown', onDown);

    function drawCloud(ctx, x, y, s) {
      ctx.beginPath();
      ctx.arc(x, y, 26 * s, 0, 7);
      ctx.arc(x + 30 * s, y - 12 * s, 32 * s, 0, 7);
      ctx.arc(x + 64 * s, y, 26 * s, 0, 7);
      ctx.arc(x + 30 * s, y + 8 * s, 28 * s, 0, 7);
      ctx.fill();
    }

    function drawBalloon(ctx, b) {
      const x = b.x + b.bx, y = b.y, r = b.r;
      // string
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + r * 1.2);
      ctx.bezierCurveTo(x - 10 - b.bx * 0.4, y + r * 1.8, x + 10, y + r * 2.2, x - b.bx * 0.6, y + r * 2.8);
      ctx.stroke();
      // knot
      ctx.fillStyle = b.c.dark;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.16, y + r * 1.22);
      ctx.lineTo(x + r * 0.16, y + r * 1.22);
      ctx.lineTo(x, y + r * 1.08);
      ctx.fill();
      // body
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.3);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.18, b.c.hex);
      g.addColorStop(1, b.c.dark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 1.18, 0, 0, Math.PI * 2);
      ctx.fill();
      // shine
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.14, r * 0.28, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // little face on target balloons, so kids can spot friends
      if (b.c === tgt) {
        ctx.fillStyle = 'rgba(20,10,40,.75)';
        ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.05, r * 0.08, 0, 7); ctx.arc(x + r * 0.25, y - r * 0.05, r * 0.08, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(20,10,40,.75)';
        ctx.lineWidth = Math.max(2, r * 0.06);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(x, y + r * 0.12, r * 0.22, 0.2, Math.PI - 0.2); ctx.stroke();
      }
    }

    const game = createGame(canvas, {
      onResize(w, h) { W = w; H = h; },
      update(dt) {
        t += dt;
        for (const c of clouds) { c.x += c.v * dt; if (c.x > 1.2) c.x = -0.3; }
        if (running) {
          spawnT -= dt;
          const maxB = Math.max(5, Math.floor(W / 120));
          if (spawnT <= 0 && balloons.length < maxB) { spawn(); spawnT = rand(0.6, 1.1); }
        }
        for (let i = balloons.length - 1; i >= 0; i--) {
          const b = balloons[i];
          b.y -= b.vy * dt;
          b.bx = Math.sin(t * 1.3 + b.ph) * b.sway;
          if (b.y < -b.r * 3.5) balloons.splice(i, 1);
        }
        for (let i = words.length - 1; i >= 0; i--) {
          words[i].life -= dt; words[i].y -= 40 * dt;
          if (words[i].life <= 0) words.splice(i, 1);
        }
        if (partyT > 0) {
          partyT -= dt;
          if (partyT <= 0) { setParty(false); newTarget(); }
        }
        fx.update(dt);
      },
      render(ctx, w, h) {
        // sky
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#6ccfff');
        sky.addColorStop(1, '#d6f4ff');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // sun
        const sx = w - Math.min(110, w * 0.15), sy = Math.max(170, h * 0.24);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(t * 0.15);
        ctx.fillStyle = 'rgba(255,224,102,.45)';
        for (let i = 0; i < 12; i++) {
          ctx.rotate(Math.PI / 6);
          ctx.beginPath(); ctx.moveTo(-8, 50); ctx.lineTo(8, 50); ctx.lineTo(0, 78); ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath(); ctx.arc(sx, sy, 44, 0, 7); ctx.fill();
        ctx.fillStyle = '#c98a00';
        ctx.beginPath(); ctx.arc(sx - 14, sy - 6, 4, 0, 7); ctx.arc(sx + 14, sy - 6, 4, 0, 7); ctx.fill();
        ctx.strokeStyle = '#c98a00'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(sx, sy + 4, 14, 0.3, Math.PI - 0.3); ctx.stroke();
        // clouds
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        for (const c of clouds) drawCloud(ctx, c.x * w, c.y * h, c.s);
        // hills
        ctx.fillStyle = '#8be06a';
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w + 20; x += 20) ctx.lineTo(x, h * 0.86 - Math.sin(x / w * 5 + 1) * h * 0.04);
        ctx.lineTo(w, h); ctx.fill();
        ctx.fillStyle = '#5cc23d';
        ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w + 20; x += 20) ctx.lineTo(x, h * 0.92 - Math.sin(x / w * 7 + 3) * h * 0.025);
        ctx.lineTo(w, h); ctx.fill();
        // flowers
        for (let i = 0; i < 14; i++) {
          const fx0 = ((i * 137) % 100) / 100 * w, fy = h * 0.95 + ((i * 53) % 10) / 10 * h * 0.03;
          ctx.fillStyle = COLORS[i % COLORS.length].hex;
          for (let p = 0; p < 5; p++) { const a = p * 1.256 + t * 0.4; ctx.beginPath(); ctx.arc(fx0 + Math.cos(a) * 6, fy + Math.sin(a) * 6, 4.5, 0, 7); ctx.fill(); }
          ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(fx0, fy, 3.5, 0, 7); ctx.fill();
        }

        for (const b of balloons) drawBalloon(ctx, b);
        fx.render(ctx);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const wd of words) {
          const a = clamp(wd.life / 0.4, 0, 1);
          ctx.globalAlpha = a;
          ctx.font = `800 ${wd.good ? 40 : 30}px "Baloo 2", sans-serif`;
          ctx.lineWidth = 7; ctx.strokeStyle = '#fff'; ctx.strokeText(wd.text, wd.x, wd.y);
          ctx.fillStyle = wd.color; ctx.fillText(wd.text, wd.x, wd.y);
        }
        ctx.globalAlpha = 1;
      },
    });

    apiRef.current = {
      start() { running = true; newTarget(); },
      say() { speak(`Pop the ${tgt.name} balloons!`); },
    };
    return () => { game.stop(); canvas.removeEventListener('pointerdown', onDown); window.speechSynthesis?.cancel(); };
  }, []);

  return (
    <GameShell title="Balloon Pop" accent="#ff5d8f" kid>
      <canvas ref={canvasRef} />
      {started && (
        <div className="kid-hud">
          <button className="kid-prompt" onClick={() => apiRef.current?.say()} aria-label={`Pop the ${target.name} balloons. Tap to hear again.`}>
            <span className="kid-swatch" style={{ background: target.hex }} />
            <span>Pop <b style={{ color: target.dark }}>{target.name.toUpperCase()}</b></span>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16 8.5a5 5 0 0 1 0 7" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
          </button>
          <div className="kid-stars" aria-label={`${stars} of ${GOAL} stars`}>
            {Array.from({ length: GOAL }, (_, i) => (
              <span key={i} className={i < stars ? 'got' : ''}>★</span>
            ))}
          </div>
        </div>
      )}
      {party && <div className="kid-party">Yay!</div>}
      {!started && (
        <Overlay className="kid-overlay">
          <h2>Balloon Pop</h2>
          <p>Tap the balloons with the colour you hear. The ones to pop have smiley faces.</p>
          <button className="btn kid-btn" onClick={() => { setStarted(true); apiRef.current?.start(); }}>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            Play
          </button>
        </Overlay>
      )}
    </GameShell>
  );
}
