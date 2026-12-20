// Every sound is synthesized with WebAudio, so the site ships no audio files.
let ctx = null;
let master = null;
let muted = false;
try { muted = localStorage.getItem('arcade:muted') === '1'; } catch { /* ignore */ }

const listeners = new Set();

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Browsers only allow audio after a user gesture; unlock on the first one.
if (typeof window !== 'undefined') {
  const unlock = () => { ac(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function isMuted() { return muted; }
// Raw access for modules that build their own audio graphs (e.g. crowd noise).
export function audioCtx() { const c = ac(); return c ? { ctx: c, master } : null; }
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('arcade:muted', m ? '1' : '0'); } catch { /* ignore */ }
  if (master) master.gain.value = m ? 0 : 0.6;
  if (m && window.speechSynthesis) window.speechSynthesis.cancel();
  listeners.forEach((fn) => fn(m));
}
export function onMuteChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function tone(freq, dur = 0.15, { type = 'sine', vol = 0.3, to = null, delay = 0, attack = 0.005 } = {}) {
  const c = ac();
  if (!c || muted) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

let noiseBuf = null;
export function noise(dur = 0.2, { vol = 0.3, freq = 1200, q = 0.8, type = 'bandpass', delay = 0, to = null } = {}) {
  const c = ac();
  if (!c || muted) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = c.currentTime + delay;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t0);
  s.stop(t0 + dur + 0.02);
}

export const sfx = {
  pop() { noise(0.12, { vol: 0.5, freq: 900, to: 300 }); tone(600, 0.1, { type: 'triangle', vol: 0.25, to: 150 }); },
  boing() { tone(220, 0.35, { type: 'sine', vol: 0.3, to: 520 }); tone(330, 0.3, { type: 'sine', vol: 0.15, to: 160, delay: 0.12 }); },
  ding() { tone(880, 0.35, { type: 'triangle', vol: 0.25 }); tone(1320, 0.4, { type: 'sine', vol: 0.15, delay: 0.06 }); },
  cheer() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.22, delay: i * 0.09 })); },
  coin() { tone(988, 0.08, { type: 'square', vol: 0.12 }); tone(1319, 0.25, { type: 'square', vol: 0.12, delay: 0.07 }); },
  swing() { noise(0.18, { vol: 0.35, freq: 2500, to: 600, q: 1.5 }); },
  hit() { noise(0.12, { vol: 0.5, freq: 400, q: 1 }); tone(140, 0.12, { type: 'square', vol: 0.18, to: 60 }); },
  hurt() { tone(300, 0.25, { type: 'sawtooth', vol: 0.18, to: 90 }); },
  crash() { noise(0.6, { vol: 0.6, freq: 300, to: 80, type: 'lowpass' }); tone(90, 0.5, { type: 'sawtooth', vol: 0.2, to: 40 }); },
  thud() { noise(0.15, { vol: 0.4, freq: 180, type: 'lowpass' }); },
  click() { tone(1200, 0.04, { type: 'square', vol: 0.08 }); },
  levelUp() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'square', vol: 0.1, delay: i * 0.08 })); },
  whoosh() { noise(0.4, { vol: 0.3, freq: 400, to: 2400, q: 0.7 }); },
};

// Continuous engine hum for the racing games.
export function createEngine(type = 'sawtooth') {
  let o = null, o2 = null, g = null, f = null;
  return {
    start() {
      const c = ac();
      if (!c || o) return;
      o = c.createOscillator(); o.type = type;
      o2 = c.createOscillator(); o2.type = 'square';
      f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
      g = c.createGain(); g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(master);
      o.frequency.value = 50; o2.frequency.value = 25;
      o.start(); o2.start();
    },
    set(rpm01, load = 1) {
      if (!o) return;
      const c = ac();
      const t = c.currentTime;
      const freq = 45 + rpm01 * 140;
      o.frequency.setTargetAtTime(freq, t, 0.05);
      o2.frequency.setTargetAtTime(freq / 2, t, 0.05);
      f.frequency.setTargetAtTime(400 + rpm01 * 1600, t, 0.05);
      g.gain.setTargetAtTime(muted ? 0 : 0.05 + 0.06 * load, t, 0.08);
    },
    stop() {
      if (!o) return;
      try { o.stop(); o2.stop(); } catch { /* ignore */ }
      o.disconnect(); o2.disconnect(); g.disconnect();
      o = o2 = g = f = null;
    },
  };
}

// Friendly spoken words for the kids games.
export function speak(text, { rate = 0.9, pitch = 1.3 } = {}) {
  if (muted || typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate; u.pitch = pitch; u.lang = 'en-US';
    window.speechSynthesis.speak(u);
  } catch { /* ignore */ }
}
