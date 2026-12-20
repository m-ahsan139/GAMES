// Stadium atmosphere: a living crowd bed, cheers, groans, drums and horns. All synthesized.
import { audioCtx, tone, noise, isMuted } from '../../lib/audio.js';

export function createCrowdAudio(format) {
  const a = audioCtx();
  if (!a) return { cheer() {}, ooh() {}, update() {}, stop() {}, start() {} };
  const { ctx, master } = a;
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // pinkish noise
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(master);

  function layer(freq, q, gain) {
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(out);
    src.start();
    return { src, f, g };
  }
  const murmur = layer(480, 0.7, 0.55);
  const chatter = layer(1800, 1.2, 0.12);
  const roar = layer(900, 0.5, 0.0);
  let excite = 0, t = 0, drumT = 0, started = false;

  return {
    start() {
      if (started) return;
      started = true;
      out.gain.setTargetAtTime(0.5, ctx.currentTime, 1.2);
    },
    cheer(level = 1) {
      excite = Math.max(excite, level);
      if (isMuted()) return;
      // whistles and horns
      for (let i = 0; i < 3 + level * 4; i++) {
        const f = 1800 + Math.random() * 1400;
        tone(f, 0.25 + Math.random() * 0.3, { type: 'sine', vol: 0.025, to: f * (Math.random() < 0.5 ? 1.25 : 0.8), delay: Math.random() * 1.2 });
      }
      if (format !== 'test' && level > 0.6) {
        for (let i = 0; i < 3; i++) tone(233 + i * 3, 0.5, { type: 'sawtooth', vol: 0.03, delay: 0.3 + i * 0.6 });
      }
      if (level > 0.6) noise(1.6, { vol: 0.18, freq: 1100, q: 0.4, delay: 0.05 });
    },
    ooh() {
      excite = Math.max(excite, 0.35);
      if (!isMuted()) noise(1.0, { vol: 0.12, freq: 420, to: 300, q: 1.2 });
    },
    applaud() {
      excite = Math.max(excite, 0.45);
      if (isMuted()) return;
      for (let i = 0; i < 40; i++) noise(0.03, { vol: 0.05, freq: 2500 + Math.random() * 1500, q: 1, delay: Math.random() * 2 });
    },
    update(dt) {
      t += dt;
      excite = Math.max(0, excite - dt * 0.28);
      const now = ctx.currentTime;
      murmur.g.gain.setTargetAtTime(0.55 + Math.sin(t * 0.4) * 0.1 + excite * 0.5, now, 0.3);
      chatter.g.gain.setTargetAtTime(0.12 + excite * 0.25, now, 0.3);
      roar.g.gain.setTargetAtTime(excite * excite * 1.1, now, 0.15);
      roar.f.frequency.setTargetAtTime(700 + excite * 600, now, 0.2);
      // T20 crowds keep a drum going
      if (format === 't20' && !isMuted()) {
        drumT -= dt;
        if (drumT <= 0) {
          drumT = 0.42;
          tone(70, 0.18, { type: 'sine', vol: 0.09, to: 45 });
          if (Math.random() < 0.5) tone(140, 0.08, { type: 'triangle', vol: 0.03, delay: 0.21 });
        }
      }
    },
    stop() {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      setTimeout(() => { for (const l of [murmur, chatter, roar]) { try { l.src.stop(); } catch { /* ignore */ } } out.disconnect(); }, 600);
    },
  };
}

export function sayCommentary(text) {
  if (isMuted() || typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/!/g, '!').replace(/•/g, ''));
    u.rate = 1.05; u.pitch = 0.95; u.lang = 'en-GB';
    const v = window.speechSynthesis.getVoices().find((x) => /en-(GB|AU|IN)/.test(x.lang));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch { /* ignore */ }
}

export const sfxCricket = {
  bat() { noise(0.06, { vol: 0.6, freq: 2600, q: 0.9 }); tone(1150, 0.09, { type: 'triangle', vol: 0.22, to: 700 }); tone(430, 0.12, { type: 'sine', vol: 0.15 }); },
  thud() { noise(0.05, { vol: 0.25, freq: 300, type: 'lowpass' }); },
  stumps() { for (let i = 0; i < 3; i++) tone(700 + i * 260, 0.18, { type: 'triangle', vol: 0.12, delay: i * 0.03 }); noise(0.15, { vol: 0.3, freq: 1800, q: 1 }); },
  gloves() { noise(0.05, { vol: 0.3, freq: 900, q: 1 }); },
  pad() { noise(0.08, { vol: 0.35, freq: 400, q: 0.8 }); },
  appeal() { noise(0.7, { vol: 0.25, freq: 600, q: 2 }); tone(330, 0.6, { type: 'sawtooth', vol: 0.05, to: 420 }); },
};
