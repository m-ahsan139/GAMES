// Hand-drawn SVG covers for the game cards.

function Balloon({ x, y, color, s = 1, d = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
     <g className="float" style={{ animationDelay: `${d}s` }}>
      <path d="M0 40 C -4 60, 6 70, 0 92" stroke="#fff" strokeOpacity=".8" strokeWidth="1.5" fill="none" />
      <ellipse cx="0" cy="0" rx="26" ry="32" fill={color} />
      <path d="M-5 31 L5 31 L0 39 Z" fill={color} />
      <ellipse cx="-9" cy="-12" rx="6" ry="10" fill="#fff" opacity=".45" transform="rotate(-20 -9 -12)" />
     </g>
    </g>
  );
}

export function BalloonArt() {
  return (
    <svg viewBox="0 0 320 200" className="card-svg" aria-hidden="true">
      <defs>
        <linearGradient id="bp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fd3ff" />
          <stop offset="1" stopColor="#c8f0ff" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill="url(#bp-sky)" />
      <circle cx="270" cy="40" r="24" fill="#ffe066" />
      <g fill="#fff" opacity=".9">
        <ellipse cx="60" cy="40" rx="30" ry="12" />
        <ellipse cx="82" cy="32" rx="20" ry="12" />
        <ellipse cx="200" cy="60" rx="26" ry="9" />
      </g>
      <path d="M0 175 Q80 150 160 172 T320 165 V200 H0Z" fill="#7ed957" />
      <path d="M0 188 Q90 170 180 186 T320 182 V200 H0Z" fill="#5cc23d" />
      <Balloon x={70} y={95} color="#ff4d6d" d={0} />
      <Balloon x={135} y={70} color="#ffd23f" s={1.1} d={0.6} />
      <Balloon x={200} y={100} color="#4d96ff" d={1.2} />
      <Balloon x={258} y={115} color="#9b5de5" s={0.85} d={0.3} />
    </svg>
  );
}

export function ShapeArt() {
  return (
    <svg viewBox="0 0 320 200" className="card-svg" aria-hidden="true">
      <rect width="320" height="200" fill="#ffe8a3" />
      <rect x="20" y="20" width="280" height="80" rx="20" fill="#e2b45e" />
      <rect x="20" y="20" width="280" height="80" rx="20" fill="none" stroke="#c9923a" strokeWidth="4" />
      <circle cx="80" cy="60" r="24" fill="#9c6b22" opacity=".55" />
      <rect x="138" y="38" width="44" height="44" rx="6" fill="#9c6b22" opacity=".55" />
      <path d="M240 34 l9 18 20 3 -14 14 3 20 -18 -9 -18 9 3 -20 -14 -14 20 -3z" fill="#9c6b22" opacity=".55" />
      <g className="float" style={{ animationDelay: '0.2s' }}>
        <circle cx="70" cy="150" r="24" fill="#ff5d8f" stroke="#fff" strokeWidth="4" />
      </g>
      <g className="float" style={{ animationDelay: '0.9s' }}>
        <rect x="140" y="126" width="44" height="44" rx="6" fill="#3fc5ff" stroke="#fff" strokeWidth="4" />
      </g>
      <g className="float" style={{ animationDelay: '0.5s' }}>
        <path d="M250 122 l9 18 20 3 -14 14 3 20 -18 -9 -18 9 3 -20 -14 -14 20 -3z" fill="#ffd23f" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      </g>
      <path d="M100 122 q20 -30 40 -12" stroke="#5a3a10" strokeWidth="3" fill="none" strokeDasharray="5 6" />
    </svg>
  );
}

export function RacerArt() {
  return (
    <svg viewBox="0 0 320 200" className="card-svg" aria-hidden="true">
      <defs>
        <linearGradient id="nr-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a0b3d" />
          <stop offset=".6" stopColor="#7a1c7a" />
          <stop offset="1" stopColor="#ff6a3d" />
        </linearGradient>
        <linearGradient id="nr-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe66d" />
          <stop offset="1" stopColor="#ff3d9a" />
        </linearGradient>
        <clipPath id="nr-sunclip"><circle cx="160" cy="92" r="46" /></clipPath>
      </defs>
      <rect width="320" height="200" fill="url(#nr-sky)" />
      <g clipPath="url(#nr-sunclip)">
        <rect x="100" y="40" width="120" height="100" fill="url(#nr-sun)" />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x="100" y={96 + i * 9} width="120" height={2 + i} fill="#7a1c7a" />
        ))}
      </g>
      <path d="M0 118 L40 96 L70 110 L110 88 L150 118 Z M170 118 L210 92 L245 108 L280 86 L320 104 V118Z" fill="#2a0f4f" />
      <rect y="118" width="320" height="82" fill="#140827" />
      <g stroke="#ff4fd8" strokeOpacity=".5" strokeWidth="1">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <line key={i} x1="0" y1={124 + i * i * 2.6} x2="320" y2={124 + i * i * 2.6} />
        ))}
      </g>
      <path d="M150 118 L170 118 L300 200 L20 200 Z" fill="#241240" />
      <path d="M150 118 L20 200" stroke="#3ee0ff" strokeWidth="3" />
      <path d="M170 118 L300 200" stroke="#3ee0ff" strokeWidth="3" />
      <path d="M160 122 L160 132 M160 145 L160 162 M160 178 L160 200" stroke="#fff" strokeWidth="3" />
      <g transform="translate(160 178)">
        <rect x="-34" y="-16" width="68" height="22" rx="6" fill="#ff2e88" />
        <path d="M-24 -16 L-16 -30 H16 L24 -16Z" fill="#2b1b4d" />
        <rect x="-30" y="-8" width="14" height="5" rx="2" fill="#ffd1e8" />
        <rect x="16" y="-8" width="14" height="5" rx="2" fill="#ffd1e8" />
        <rect x="-34" y="4" width="12" height="8" rx="2" fill="#111" />
        <rect x="22" y="4" width="12" height="8" rx="2" fill="#111" />
      </g>
    </svg>
  );
}

export function RiderArt() {
  return (
    <svg viewBox="0 0 320 200" className="card-svg" aria-hidden="true">
      <defs>
        <linearGradient id="hr-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb85c" />
          <stop offset="1" stopColor="#ffe3a8" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill="url(#hr-sky)" />
      <circle cx="250" cy="60" r="28" fill="#fff3c4" />
      <path d="M0 120 Q60 70 130 110 T260 95 T320 110 V200 H0Z" fill="#e08b4c" opacity=".6" />
      <path d="M0 150 Q70 100 150 150 Q220 190 320 120 V200 H0Z" fill="#7a4a2a" />
      <path d="M0 150 Q70 100 150 150 Q220 190 320 120" stroke="#6bbf3a" strokeWidth="6" fill="none" />
      <g transform="translate(110 112) rotate(-22)">
        <circle cx="-22" cy="12" r="12" fill="#222" stroke="#555" strokeWidth="3" />
        <circle cx="24" cy="12" r="12" fill="#222" stroke="#555" strokeWidth="3" />
        <path d="M-22 12 L-4 -2 L16 -2 L24 12" stroke="#ff7a1a" strokeWidth="5" fill="none" strokeLinejoin="round" />
        <path d="M-10 -4 L14 -4 L18 -10 L-6 -10Z" fill="#ff7a1a" />
        <path d="M0 -8 L-4 -24 L10 -30" stroke="#2d6cdf" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="-4" cy="-34" r="7" fill="#ff3d3d" />
        <path d="M-4 -22 L14 -10" stroke="#2d6cdf" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g fill="#ffd23f" stroke="#b8860b" strokeWidth="2">
        <circle cx="200" cy="110" r="7" className="float" />
        <circle cx="225" cy="100" r="7" className="float" style={{ animationDelay: '.3s' }} />
        <circle cx="250" cy="92" r="7" className="float" style={{ animationDelay: '.6s' }} />
      </g>
    </svg>
  );
}

export function QuestArt() {
  return (
    <svg viewBox="0 0 320 200" className="card-svg" aria-hidden="true">
      <rect width="320" height="200" fill="#4f9d3a" />
      <g opacity=".35" fill="#2f6d22">
        {[...Array(18)].map((_, i) => (
          <circle key={i} cx={(i * 53) % 320} cy={(i * 37) % 200} r={4 + (i % 3) * 2} />
        ))}
      </g>
      <path d="M-10 150 Q80 120 150 160 T330 140" stroke="#d9b779" strokeWidth="26" fill="none" />
      <path d="M200 -10 Q230 60 300 80 T340 130" stroke="#3aa0e6" strokeWidth="22" fill="none" />
      <g>
        <ellipse cx="40" cy="58" rx="24" ry="8" fill="#000" opacity=".2" />
        <circle cx="40" cy="40" r="24" fill="#2d7a2a" />
        <circle cx="32" cy="32" r="10" fill="#3f9e38" />
        <ellipse cx="270" cy="185" rx="22" ry="7" fill="#000" opacity=".2" />
        <circle cx="270" cy="168" r="22" fill="#2d7a2a" />
      </g>
      <g transform="translate(130 100)">
        <ellipse cx="0" cy="26" rx="16" ry="5" fill="#000" opacity=".25" />
        <rect x="-11" y="-2" width="22" height="24" rx="6" fill="#3b6fe0" />
        <circle cx="0" cy="-10" r="12" fill="#ffd9b0" />
        <path d="M-12 -12 Q0 -28 12 -12 Z" fill="#6b3a1e" />
        <g transform="rotate(-35)">
          <rect x="14" y="-3" width="40" height="6" rx="2" fill="#e8f1ff" />
          <rect x="10" y="-7" width="5" height="14" rx="2" fill="#c9a227" />
        </g>
        <path d="M30 -40 A50 50 0 0 1 58 10" stroke="#fff" strokeWidth="4" fill="none" opacity=".8" strokeLinecap="round" />
      </g>
      <g transform="translate(210 112)">
        <ellipse cx="0" cy="16" rx="18" ry="5" fill="#000" opacity=".25" />
        <path d="M-18 14 Q-18 -14 0 -14 Q18 -14 18 14 Z" fill="#7bd34a" />
        <circle cx="-6" cy="0" r="3" fill="#123" />
        <circle cx="6" cy="0" r="3" fill="#123" />
      </g>
      <text x="196" y="88" fill="#fff" fontSize="16" fontWeight="800" fontFamily="Baloo 2, sans-serif">-2</text>
    </svg>
  );
}

export function BladeArt() {
  return (
    <svg viewBox="0 0 320 200" className="card-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ab-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a1630" />
          <stop offset=".55" stopColor="#a8452e" />
          <stop offset="1" stopColor="#f0a35a" />
        </linearGradient>
        <radialGradient id="ab-sun" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#fff2c8" />
          <stop offset=".4" stopColor="#ffb35a" stopOpacity=".9" />
          <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ab-blade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#9aa3b5" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill="url(#ab-sky)" />
      <circle cx="210" cy="128" r="70" fill="url(#ab-sun)" />
      <path d="M0 140 L40 120 L70 132 L110 112 L150 130 L200 116 L250 132 L290 118 L320 126 V200 H0Z" fill="#4a2a32" />
      <g fill="#1d1016">
        <rect x="26" y="70" width="16" height="96" />
        <rect x="22" y="64" width="24" height="8" />
        <rect x="268" y="96" width="16" height="70" />
        <rect x="250" y="150" width="70" height="20" />
        <rect x="0" y="150" width="90" height="20" />
      </g>
      <rect y="160" width="320" height="40" fill="#2a1a18" />
      <g className="float" style={{ animationDelay: '.2s' }}>
        <g transform="translate(150 70)">
          <path d="M-14 22 Q-16 8 -6 4 L6 4 Q16 8 14 22 L18 60 L-18 60 Z" fill="#14090c" />
          <path d="M-8 -6 Q-8 -18 0 -18 Q8 -18 8 -6 L8 6 L-8 6 Z" fill="#14090c" />
          <rect x="-6" y="-6" width="12" height="2" fill="#ff8a3c" />
          <path d="M-10 60 L-12 92 L-4 92 L-2 62 M10 60 L12 92 L4 92 L2 62" fill="#14090c" />
          <path d="M-18 14 Q-30 30 -26 46 L-18 44 Q-22 30 -12 22 Z" fill="#14090c" />
          <path d="M-36 26 L-20 26 L-20 50 Q-28 58 -36 50 Z" fill="#3a1414" stroke="#c9a24a" strokeWidth="2" />
          <path d="M14 16 L34 0" stroke="#14090c" strokeWidth="7" strokeLinecap="round" />
          <path d="M30 4 L88 -52" stroke="url(#ab-blade)" strokeWidth="4" strokeLinecap="round" />
          <path d="M26 -2 L38 10" stroke="#c9a24a" strokeWidth="3" />
        </g>
      </g>
      <path d="M260 40 Q300 60 318 20" stroke="#ffd9a0" strokeOpacity=".7" strokeWidth="2" fill="none" />
      <g fill="#ffb35a">
        <circle cx="90" cy="120" r="1.5" /><circle cx="110" cy="96" r="1" /><circle cx="230" cy="80" r="1.5" /><circle cx="250" cy="60" r="1" /><circle cx="60" cy="90" r="1" />
      </g>
    </svg>
  );
}

export function CricketArt() {
  return (
    <svg viewBox="0 0 320 200" className="card-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ck-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#06122a" /><stop offset="1" stopColor="#1b3a6a" /></linearGradient>
        <radialGradient id="ck-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#ffffff" stopOpacity=".9" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="320" height="200" fill="url(#ck-sky)" />
      {[40, 280].map((x) => (
        <g key={x}>
          <rect x={x - 2} y="20" width="4" height="80" fill="#5a6070" />
          <rect x={x - 14} y="14" width="28" height="12" fill="#e8eef8" />
          <circle cx={x} cy="20" r="34" fill="url(#ck-glow)" />
        </g>
      ))}
      <path d="M0 100 Q160 70 320 100 V125 H0Z" fill="#232838" />
      <g fill="#3a4258">{[...Array(40)].map((_, i) => <circle key={i} cx={8 + i * 8} cy={98 - Math.sin(i / 40 * Math.PI) * 26 + (i % 3)} r="2.6" fill={['#1f5fbf', '#0b8a3e', '#ffd02a', '#d6213b', '#ffffff'][i % 5]} />)}</g>
      <ellipse cx="160" cy="175" rx="190" ry="70" fill="#3f8a2c" />
      <ellipse cx="160" cy="175" rx="190" ry="70" fill="none" stroke="#4b9c34" strokeWidth="14" strokeDasharray="20 20" opacity=".5" />
      <path d="M150 130 L170 130 L186 200 L134 200Z" fill="#d1bf8f" />
      <g stroke="#f2ead8" strokeWidth="2.4"><path d="M156 132 V146 M160 132 V146 M164 132 V146" /></g>
      <g className="float">
        <g transform="translate(118 120)">
          <circle cx="0" cy="-30" r="7" fill="#123a7a" />
          <rect x="-7" y="-23" width="14" height="24" rx="5" fill="#1f5fbf" />
          <rect x="-6" y="1" width="5" height="22" fill="#f6f6f2" /><rect x="1" y="1" width="5" height="22" fill="#f6f6f2" />
          <path d="M6 -14 L36 -40" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round" />
          <path d="M34 -38 L52 -62" stroke="#e6cf98" strokeWidth="8" strokeLinecap="round" />
        </g>
      </g>
      <circle cx="220" cy="70" r="5" fill="#ffffff" />
      <path d="M176 78 Q198 68 216 70" stroke="#ffffff" strokeOpacity=".5" strokeWidth="2" fill="none" />
      <text x="234" y="60" fill="#ffd23f" fontSize="22" fontWeight="900" fontFamily="Baloo 2, sans-serif">SIX!</text>
    </svg>
  );
}

export const ART = {
  'cricket-legends': CricketArt,
  'ashen-blade': BladeArt,
  'balloon-pop': BalloonArt,
  'shape-match': ShapeArt,
  'neon-racer': RacerArt,
  'hill-rider': RiderArt,
  'sword-quest': QuestArt,
};
