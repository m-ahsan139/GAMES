# Play Arcade

Six browser games built with React + Vite (plus three.js for the 3D game). Every graphic is drawn in code on a canvas and every sound is synthesized with WebAudio, so there are no image or audio files.

| Game | Type | Controls |
|---|---|---|
| Balloon Pop | Ages 3–6: pop the colour you hear | Tap / click |
| Shape Match | Ages 3–6: drag shapes into their holes | Drag |
| Neon Racer | Pseudo-3D car racing, 3 laps, traffic, nitro | Arrows/WASD + Shift, or touch buttons |
| Hill Rider | Physics dirt bike, 3 levels, flips and coins | Arrows/WASD, R to restart, or touch buttons |
| Cricket Legends | 3D cricket (three.js): 8 international teams with current squads, Test / ODI / T20, stadium crowd noise, commentary | Arrow keys + Space/W/S to bat, meter to bowl, or touch buttons |
| Ashen Blade | 3D sword combat (three.js): 5 waves + boss, block, parry, roll, lock-on | Mouse + WASD, or touch joystick and buttons |
| Sword Quest | Top-down open world, 4 quests, boss fight | WASD + Space/J, E talk, Shift/K dash, or joystick |

Best times are saved in the browser (localStorage).

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173

## Deploy to Vercel

**Option A — from GitHub**
1. Push this folder to a GitHub repository.
2. On vercel.com choose **Add New → Project**, import the repo.
3. Vercel detects Vite automatically (build command `npm run build`, output `dist`). Click **Deploy**.

**Option B — Vercel CLI**
```bash
npm i -g vercel
vercel        # preview deploy
vercel --prod # production deploy
```

`vercel.json` rewrites every path to `index.html`, so links like `/play/sword-quest` work when opened directly.

## Project layout

```
src/
  Home.jsx                 game picker
  components/GameShell.jsx top bar (back, sound, full screen) + overlays
  components/TouchControls.jsx  on-screen buttons and joystick
  components/CardArt.jsx   SVG covers for the home page
  lib/engine.js            canvas loop, particles, helpers
  lib/audio.js             synthesized sound effects, engine hum, speech
  lib/input.js             keyboard + touch input
  games/                   one file per game (Sword Quest world gen in swordWorld.js)
  games/cricket/           Cricket Legends: teams, rules engine, stadium, players, crowd audio, 3D match scene
  games/blade/             Ashen Blade 3D: world, knight models + animation, effects, combat
```

To add a game, create a component in `src/games/` and add it to `src/games/registry.js` and `src/components/CardArt.jsx`.
