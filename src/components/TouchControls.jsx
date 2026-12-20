import { useEffect, useRef, useState } from 'react';

export function useIsTouch() {
  const [touch, setTouch] = useState(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window)
  );
  useEffect(() => {
    const on = () => setTouch(true);
    window.addEventListener('touchstart', on, { once: true });
    return () => window.removeEventListener('touchstart', on);
  }, []);
  return touch;
}

export function TouchButton({ input, name, children, className = '', style }) {
  const [active, setActive] = useState(false);
  const set = (on) => { setActive(on); input.setVirtual(name, on); };
  return (
    <button
      className={`tbtn ${active ? 'on' : ''} ${className}`}
      style={style}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); set(true); }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

// Floating thumb-stick that writes into input.axis (-1..1).
export function Joystick({ input, size = 120 }) {
  const baseRef = useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const center = useRef({ x: 0, y: 0 });
  const id = useRef(null);
  const R = size / 2;

  function move(e) {
    let dx = e.clientX - center.current.x;
    let dy = e.clientY - center.current.y;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    setKnob({ x: dx, y: dy });
    const nx = dx / R, ny = dy / R;
    const mag = Math.hypot(nx, ny);
    if (mag < 0.15) { input.axis.x = 0; input.axis.y = 0; }
    else { input.axis.x = nx; input.axis.y = ny; }
  }
  function end() {
    id.current = null;
    setKnob({ x: 0, y: 0 });
    input.axis.x = 0; input.axis.y = 0;
  }

  return (
    <div
      ref={baseRef}
      className="joystick"
      style={{ width: size, height: size }}
      onPointerDown={(e) => {
        e.preventDefault();
        const r = baseRef.current.getBoundingClientRect();
        center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => { if (id.current === e.pointerId) move(e); }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
