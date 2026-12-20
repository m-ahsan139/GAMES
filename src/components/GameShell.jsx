import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { isMuted, setMuted, onMuteChange } from '../lib/audio.js';

function IconSound({ off }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
      {off ? (
        <path d="M17 9l5 6M22 9l-5 6" />
      ) : (
        <>
          <path d="M16.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 6a8.5 8.5 0 0 1 0 12" />
        </>
      )}
    </svg>
  );
}

function IconFull() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  );
}

export default function GameShell({ title, accent = '#ff4fd8', kid = false, children }) {
  const [muted, setM] = useState(isMuted());
  const shellRef = useRef(null);

  useEffect(() => onMuteChange(setM), []);
  useEffect(() => {
    document.title = `${title} — Play Arcade`;
    return () => { document.title = 'Play Arcade — Free Browser Games'; };
  }, [title]);

  function toggleFull() {
    const el = shellRef.current;
    if (!document.fullscreenElement) {
      el?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  }

  return (
    <div ref={shellRef} className={`shell ${kid ? 'shell-kid' : ''}`} style={{ '--accent': accent }}>
      <header className="shell-bar">
        <Link to="/" className="shell-back" aria-label="Back to all games">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          <span>Games</span>
        </Link>
        <h1 className="shell-title">{title}</h1>
        <div className="shell-actions">
          <button className="icon-btn" onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
            <IconSound off={muted} />
          </button>
          <button className="icon-btn" onClick={toggleFull} aria-label="Full screen">
            <IconFull />
          </button>
        </div>
      </header>
      <main className="stage">{children}</main>
    </div>
  );
}

export function Overlay({ children, className = '' }) {
  return (
    <div className={`overlay ${className}`}>
      <div className="overlay-card">{children}</div>
    </div>
  );
}
