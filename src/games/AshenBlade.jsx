import { useEffect, useRef, useState } from 'react';
import GameShell, { Overlay } from '../components/GameShell.jsx';
import { TouchButton, Joystick } from '../components/TouchControls.jsx';

function fmt(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export default function AshenBlade() {
  const hostRef = useRef(null);
  const overlayRef = useRef(null);
  const gameRef = useRef(null);
  const [api, setApi] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading | menu | play | paused | over | won | error
  const [hud, setHud] = useState({ hp: 1, st: 1, wave: 1, waves: 5, left: 0, boss: null, lock: false, kills: 0 });
  const [banner, setBanner] = useState(null);
  const [toast, setToast] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let game = null;
    let cancelled = false;
    // Load three.js and build the scene after the first paint so the loading screen shows.
    const id = setTimeout(async () => {
      try {
        const { createBladeGame } = await import('./blade/game.js');
        if (cancelled) return;
        game = createBladeGame(hostRef.current, overlayRef.current, {
          onHud: setHud,
          onBanner: (b) => setBanner({ b, k: Math.random() }),
          onToast: (m) => setToast({ m, k: Math.random() }),
          onState: (s, r) => { setPhase(s); if (r) setResult(r); },
        });
        gameRef.current = game;
        setApi({ setVirtual: game.setVirtual, axis: game.touch, isTouch: game.isTouch });
        setPhase('menu');
      } catch (err) {
        console.error(err);
        setPhase('error');
      }
    }, 50);
    return () => { cancelled = true; clearTimeout(id); game?.destroy(); };
  }, []);

  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 2200);
    return () => clearTimeout(id);
  }, [banner]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1100);
    return () => clearTimeout(id);
  }, [toast]);

  const start = () => { setResult(null); gameRef.current?.start(); };
  const touch = api?.isTouch;

  return (
    <GameShell title="Ashen Blade" accent="#ff8a3c">
      <div ref={hostRef} className="ab-host" />
      <div ref={overlayRef} className="ab-overlay" />

      {(phase === 'play' || phase === 'paused') && (
        <>
          <div className="ab-hud">
            <div className="ab-bars">
              <div className="ab-bar hp"><i style={{ width: `${hud.hp * 100}%` }} /><span>HEALTH</span></div>
              <div className="ab-bar st"><i style={{ width: `${Math.max(0, hud.st) * 100}%` }} /><span>STAMINA</span></div>
            </div>
            <div className="ab-wave">
              <small>WAVE {hud.wave} / {hud.waves}</small>
              <b>{hud.left}</b>
              <small>{hud.left === 1 ? 'enemy left' : 'enemies left'}</small>
            </div>
          </div>
          {hud.boss != null && (
            <div className="ab-boss">
              <span>The Ashen King</span>
              <div><i style={{ width: `${hud.boss * 100}%` }} /></div>
            </div>
          )}
          {!touch && (
            <div className="ab-help">
              <span><kbd>Click</kbd> attack</span>
              <span><kbd>Right-click</kbd>/<kbd>Shift</kbd> block</span>
              <span><kbd>Space</kbd> roll</span>
              <span><kbd>Q</kbd> {hud.lock ? 'unlock' : 'lock on'}</span>
            </div>
          )}
          {touch && api && phase === 'play' && (
            <div className="touch ab-touch">
              <div className="touch-side"><Joystick input={api} size={130} /></div>
              <div className="ab-tbtns">
                <TouchButton input={api} name="lock" className="small ab-lock">{hud.lock ? 'UNLOCK' : 'LOCK'}</TouchButton>
                <TouchButton input={api} name="dodge" className="small ab-dodge">ROLL</TouchButton>
                <TouchButton input={api} name="block" className="ab-block">BLOCK</TouchButton>
                <TouchButton input={api} name="attack" className="big ab-attack">⚔</TouchButton>
              </div>
            </div>
          )}
        </>
      )}
      {banner && <div className="ab-banner" key={banner.k}>{banner.b}</div>}
      {toast && <div className="ab-toast" key={toast.k}>{toast.m}</div>}

      {phase === 'loading' && (
        <div className="ab-loading"><div className="loading-dot" /><span>Forging the arena…</span></div>
      )}
      {phase === 'error' && (
        <Overlay>
          <h2>Can’t start 3D</h2>
          <p>This game needs WebGL 2. Try a recent version of Chrome, Edge, Firefox or Safari.</p>
        </Overlay>
      )}
      {phase === 'menu' && (
        <Overlay className="ab-menu">
          <h2>Ashen Blade</h2>
          <p>Hold the ruined courtyard against five waves of hollow knights, then face the Ashen King.</p>
          {touch ? (
            <div className="keys">
              <kbd>Left stick</kbd><span>Move</span>
              <kbd>Drag screen</kbd><span>Turn camera</span>
              <kbd>⚔</kbd><span>Attack, tap again for a 3-hit combo</span>
              <kbd>BLOCK</kbd><span>Hold to raise your shield</span>
              <kbd>ROLL</kbd><span>Dodge through attacks</span>
            </div>
          ) : (
            <div className="keys">
              <kbd>WASD</kbd><span>Move</span>
              <kbd>Mouse</kbd><span>Turn camera</span>
              <kbd>Left click / J</kbd><span>Attack, keep clicking for a 3-hit combo</span>
              <kbd>Right click / Shift</kbd><span>Block with your shield</span>
              <kbd>Space</kbd><span>Roll (you can’t be hit mid-roll)</span>
              <kbd>Q</kbd><span>Lock on to an enemy</span>
            </div>
          )}
          <p className="ab-tip">Block right as a sword glints to <b>parry</b>. A parried enemy is stunned and takes double damage.</p>
          <button className="btn" onClick={start}>Enter the arena</button>
        </Overlay>
      )}
      {phase === 'paused' && (
        <Overlay>
          <h2>Paused</h2>
          <button className="btn" onClick={() => gameRef.current?.resume()}>Resume</button>
        </Overlay>
      )}
      {phase === 'over' && result && (
        <Overlay>
          <h2>You have fallen</h2>
          <div className="stat-row">
            <div className="stat"><b>{result.wave}</b><span>Wave reached</span></div>
            <div className="stat"><b>{result.kills}</b><span>Knights slain</span></div>
            <div className="stat"><b>{fmt(result.time)}</b><span>Time</span></div>
          </div>
          <button className="btn" onClick={start}>Rise again</button>
        </Overlay>
      )}
      {phase === 'won' && result && (
        <Overlay>
          <h2>The King is slain</h2>
          <p>The courtyard is yours.</p>
          <div className="stat-row">
            <div className="stat"><b>{result.kills}</b><span>Knights slain</span></div>
            <div className="stat"><b>{result.parries}</b><span>Parries</span></div>
            <div className="stat"><b>{fmt(result.time)}</b><span>Time</span></div>
          </div>
          <button className="btn" onClick={start}>Fight again</button>
        </Overlay>
      )}
    </GameShell>
  );
}
