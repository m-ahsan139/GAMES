import { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Home from './Home.jsx';
import { GAMES } from './games/registry.js';

function Loading() {
  return (
    <div className="loading">
      <div className="loading-dot" />
      <span>Loading game…</span>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Home />} />
        {GAMES.map((g) => (
          <Route key={g.slug} path={`/play/${g.slug}`} element={<g.Component />} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
