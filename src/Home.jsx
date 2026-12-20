import { Link } from 'react-router-dom';
import { GAMES } from './games/registry.js';
import { ART } from './components/CardArt.jsx';

function Card({ g, i }) {
  const Art = ART[g.slug];
  return (
    <Link
      to={`/play/${g.slug}`}
      className={`card card-${g.group}`}
      style={{ '--accent': g.accent, animationDelay: `${i * 70}ms` }}
    >
      <div className="card-art">
        <Art />
      </div>
      <div className="card-body">
        <div className="card-meta">
          <span className="chip">{g.age}</span>
          <span className="chip chip-ghost">{g.controls}</span>
        </div>
        <h3>{g.title}</h3>
        <p>{g.tagline}</p>
        <span className="card-play">
          Play
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        </span>
      </div>
    </Link>
  );
}

export default function Home() {
  const kids = GAMES.filter((g) => g.group === 'kids');
  const arcade = GAMES.filter((g) => g.group === 'arcade');
  return (
    <div className="home">
      <div className="home-bg" aria-hidden="true">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>

      <header className="hero">
        <div className="logo">
          <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
            <defs>
              <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ff4fd8" />
                <stop offset="1" stopColor="#3ee0ff" />
              </linearGradient>
            </defs>
            <path d="M18 22h28a10 10 0 0 1 10 10v6a9 9 0 0 1-16 5l-3-3H27l-3 3a9 9 0 0 1-16-5v-6a10 10 0 0 1 10-10z" fill="url(#lg)" />
            <circle cx="43" cy="31" r="3" fill="#0b0820" />
            <circle cx="49" cy="36" r="3" fill="#0b0820" />
            <rect x="17" y="31" width="13" height="4" rx="2" fill="#0b0820" />
            <rect x="21.5" y="26.5" width="4" height="13" rx="2" fill="#0b0820" />
          </svg>
          <span>Play Arcade</span>
        </div>
        <h1>
          Seven games. <em>No downloads.</em>
        </h1>
        <p className="hero-sub">
          Play 3D cricket, fight with swords, race a car or a dirt bike, go on a sword quest, or hand the phone to a little one.
          Everything runs in your browser, on a computer or a phone.
        </p>
      </header>

      <section className="shelf">
        <div className="shelf-head">
          <h2>For little players</h2>
          <span className="shelf-note">Big buttons, no reading needed, no losing</span>
        </div>
        <div className="grid grid-kids">
          {kids.map((g, i) => <Card key={g.slug} g={g} i={i} />)}
        </div>
      </section>

      <section className="shelf">
        <div className="shelf-head">
          <h2>Race &amp; adventure</h2>
          <span className="shelf-note">Keyboard on a computer, on-screen controls on a phone</span>
        </div>
        <div className="grid">
          {arcade.map((g, i) => <Card key={g.slug} g={g} i={i + 2} />)}
        </div>
      </section>

      <footer className="foot">Made with React · Best scores are saved on this device</footer>
    </div>
  );
}
