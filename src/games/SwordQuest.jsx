import { useEffect, useRef, useState } from 'react';
import GameShell, { Overlay } from '../components/GameShell.jsx';
import { TouchButton, Joystick, useIsTouch } from '../components/TouchControls.jsx';
import { createGame, createParticles, rand, clamp, lerp, mulberry32 } from '../lib/engine.js';
import { createInput } from '../lib/input.js';
import { sfx } from '../lib/audio.js';
import {
  T, MW, MH, TILE, VILLAGE, SPOTS,
  generateWorld, bakeGround, bakeMinimap, treeSprite, houseSprite, drawHuman, dirOf, isSolidTile,
} from './swordWorld.js';

const ETYPES = {
  slime: { hp: 3, speed: 55, r: 12, dmg: 1, aggro: 150 },
  wolf: { hp: 4, speed: 118, r: 13, dmg: 1, aggro: 190 },
  goblin: { hp: 5, speed: 86, r: 12, dmg: 2, aggro: 185 },
  king: { hp: 40, speed: 72, r: 24, dmg: 3, aggro: 250 },
};

const NPCS = {
  elder: { name: 'Elder Rowan', ...SPOTS.elder, tunic: '#6a4fb0', hair: '#d8d8d8', hat: 'elder' },
  smith: { name: 'Bram the Smith', ...SPOTS.smith, tunic: '#7a5236', hair: '#2b1a10', hat: 'smith', skin: '#e8b98a' },
  mira: { name: 'Mira', ...SPOTS.mira, tunic: '#ff8fb8', hair: '#c4622d', hat: 'bow' },
};

const QUESTS = [
  { id: 'slimes', giver: 'elder', title: 'Slime Trouble', need: 6 },
  { id: 'ore', giver: 'smith', title: 'Iron for the Forge', need: 3 },
  { id: 'cat', giver: 'mira', title: 'Where is Pip?' },
  { id: 'king', giver: 'elder', title: 'The Goblin King' },
];

const ATTACK_TIME = 0.26;

export default function SwordQuest() {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const inputRef = useRef(null);
  const touch = useIsTouch();
  const [phase, setPhase] = useState('menu'); // menu | play | dead | won
  const [hud, setHud] = useState({ hp: 10, max: 10, quest: null, prompt: null, boss: null, boots: false, sword: 1 });
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);
  const [stats, setStats] = useState(null);

  if (!inputRef.current) {
    inputRef.current = createInput({
      up: ['ArrowUp', 'KeyW'],
      down: ['ArrowDown', 'KeyS'],
      left: ['ArrowLeft', 'KeyA'],
      right: ['ArrowRight', 'KeyD'],
      attack: ['Space', 'KeyJ'],
      dash: ['ShiftLeft', 'ShiftRight', 'KeyK'],
      talk: ['KeyE', 'Enter'],
    });
  }

  useEffect(() => {
    const input = inputRef.current;
    input.attach();
    const canvas = canvasRef.current;
    const fx = createParticles();
    const world = generateWorld(7);
    const ground = bakeGround(world);
    const mini = bakeMinimap(world);
    const trees = [0, 1, 2].map((v) => treeSprite(v, false));
    const darkTrees = [0, 1, 2].map((v) => treeSprite(v, true));
    const houseImgs = {};
    for (const o of world.objects) if (o.type === 'house' && !houseImgs[o.roof]) houseImgs[o.roof] = houseSprite(o.roof);
    const rng = mulberry32(1234);

    // ---- obstacle grid ----
    const grid = Array.from({ length: MW * MH }, () => []);
    const SOLID_TYPES = new Set(['tree', 'rock', 'pillar', 'ore', 'well', 'anvil', 'sign', 'house']);
    for (const o of world.objects) {
      if (!SOLID_TYPES.has(o.type)) continue;
      let x0, y0, x1, y1;
      if (o.solidRect) { x0 = o.solidRect.x; y0 = o.solidRect.y; x1 = x0 + o.solidRect.w; y1 = y0 + o.solidRect.h; }
      else { x0 = o.x - o.r; y0 = o.y - o.r; x1 = o.x + o.r; y1 = o.y + o.r; }
      for (let ty = Math.floor(y0 / T); ty <= Math.floor(y1 / T); ty++)
        for (let tx = Math.floor(x0 / T); tx <= Math.floor(x1 / T); tx++)
          if (tx >= 0 && ty >= 0 && tx < MW && ty < MH) grid[ty * MW + tx].push(o);
    }

    let stamp = 0;
    function pushOutBox(e, bx, by, bw, bh) {
      const cx = clamp(e.x, bx, bx + bw), cy = clamp(e.y, by, by + bh);
      let dx = e.x - cx, dy = e.y - cy;
      const d = Math.hypot(dx, dy);
      if (d >= e.r) return;
      if (d > 0.0001) { e.x += (dx / d) * (e.r - d); e.y += (dy / d) * (e.r - d); }
      else {
        const l = e.x - bx, rr = bx + bw - e.x, u = e.y - by, b = by + bh - e.y;
        const m = Math.min(l, rr, u, b);
        if (m === l) e.x = bx - e.r; else if (m === rr) e.x = bx + bw + e.r; else if (m === u) e.y = by - e.r; else e.y = by + bh + e.r;
      }
    }
    function collide(e) {
      stamp++;
      const tx0 = Math.floor((e.x - e.r) / T), tx1 = Math.floor((e.x + e.r) / T);
      const ty0 = Math.floor((e.y - e.r) / T), ty1 = Math.floor((e.y + e.r) / T);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (isSolidTile(world, tx, ty)) pushOutBox(e, tx * T, ty * T, T, T);
          if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
          for (const o of grid[ty * MW + tx]) {
            if (o._s === stamp || o.broken === true && o.type === 'ore') continue;
            o._s = stamp;
            if (o.solidRect) { pushOutBox(e, o.solidRect.x, o.solidRect.y, o.solidRect.w, o.solidRect.h); continue; }
            const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy), m = e.r + o.r;
            if (d < m && d > 0.0001) { e.x += (dx / d) * (m - d); e.y += (dy / d) * (m - d); }
          }
        }
      }
      e.x = clamp(e.x, e.r, MW * T - e.r);
      e.y = clamp(e.y, e.r, MH * T - e.r);
    }
    function moveEnt(e, vx, vy, dt) {
      e.x += vx * dt; e.y += vy * dt;
      collide(e); collide(e);
    }
    function walkable(x, y, r = 14) {
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      if (isSolidTile(world, tx, ty)) return false;
      for (let yy = ty - 1; yy <= ty + 1; yy++) for (let xx = tx - 1; xx <= tx + 1; xx++) {
        if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
        for (const o of grid[yy * MW + xx]) {
          if (o.solidRect) { if (x > o.solidRect.x - r && x < o.solidRect.x + o.solidRect.w + r && y > o.solidRect.y - r && y < o.solidRect.y + o.solidRect.h + r) return false; }
          else if (Math.hypot(x - o.x, y - o.y) < o.r + r) return false;
        }
      }
      return true;
    }

    // ---- entities ----
    const player = { x: SPOTS.spawn.x, y: SPOTS.spawn.y, r: 11, a: Math.PI / 2, hp: 10, max: 10, inv: 0, atkT: 0, atkCd: 0, dashT: 0, dashCd: 0, dashA: 0, walk: 0, moving: false, hit: null, kx: 0, ky: 0, flash: 0 };
    const enemies = [];
    function spawnEnemies(type, n, x0, y0, x1, y1) {
      let tries = 0;
      while (n > 0 && tries++ < 2000) {
        const x = (x0 + rng() * (x1 - x0)) * T, y = (y0 + rng() * (y1 - y0)) * T;
        if (!walkable(x, y, 16)) continue;
        const def = ETYPES[type];
        enemies.push({ type, x, y, hx: x, hy: y, r: def.r, hp: def.hp, max: def.hp, kx: 0, ky: 0, flash: 0, dead: false, respawn: 0, wa: rng() * 6.28, wt: 0, atkCd: 0, t: rng() * 10, state: 'idle', st: 0, ca: 0, summoned: false, face: 1 });
        n--;
      }
    }
    spawnEnemies('slime', 11, 5, 27, 27, 50);
    spawnEnemies('wolf', 6, 6, 3, 58, 18);
    spawnEnemies('goblin', 9, 67, 18, 87, 58);
    spawnEnemies('goblin', 3, 37, 53, 58, 66);
    const king = { type: 'king', x: SPOTS.ruins.x, y: SPOTS.ruins.y, hx: SPOTS.ruins.x, hy: SPOTS.ruins.y, r: 24, hp: 40, max: 40, kx: 0, ky: 0, flash: 0, dead: false, respawn: 0, wa: 0, wt: 0, atkCd: 0, t: 0, state: 'idle', st: 0, ca: 0, summoned: false, face: 1 };
    enemies.push(king);

    const cat = { x: SPOTS.clearing.x, y: SPOTS.clearing.y, r: 8, follow: false, walk: 0, a: 0 };
    const pickups = [];
    const texts = [];

    // ---- game state ----
    let W = 0, H = 0, t = 0;
    let state = 'menu';
    let cam = { x: SPOTS.spawn.x, y: SPOTS.spawn.y };
    let shake = 0, hudT = 0;
    let qi = 0, stage = 'offer', progress = 0, oreCount = 0, kingDead = false;
    let sword = 1, boots = false, kills = 0, deaths = 0, playTime = 0;
    let dlg = null;
    let nearNpc = null;
    let bossSeen = false;

    const quest = () => QUESTS[qi];

    function toast(msg) { apiRef.current.onToast(msg); }

    function objective() {
      const q = quest();
      if (!q) return null;
      if (stage === 'offer' || stage === 'ready') return { x: NPCS[q.giver].x, y: NPCS[q.giver].y };
      if (q.id === 'slimes') {
        let best = null, bd = Infinity;
        for (const e of enemies) if (e.type === 'slime' && !e.dead) { const d = Math.hypot(e.x - player.x, e.y - player.y); if (d < bd) { bd = d; best = e; } }
        return bd < 500 && best ? { x: best.x, y: best.y } : SPOTS.meadow;
      }
      if (q.id === 'ore') {
        const ore = world.ores.find((o) => !o.broken);
        const drop = pickups.find((p) => p.kind === 'ore');
        return drop || ore || SPOTS.hills;
      }
      if (q.id === 'cat') return cat.follow ? NPCS.mira : SPOTS.clearing;
      if (q.id === 'king') return king.dead ? NPCS.elder : SPOTS.ruins;
      return null;
    }

    function questText() {
      const q = quest();
      if (!q) return { title: 'Free roam', text: 'Oakvale is safe. Explore as much as you like!' };
      const giver = NPCS[q.giver].name;
      if (stage === 'offer') return { title: 'New quest', text: `Talk to ${giver}` };
      if (stage === 'ready') return { title: q.title, text: `Return to ${giver}`, done: true };
      if (q.id === 'slimes') return { title: q.title, text: `Defeat slimes in the west meadow (${progress}/${q.need})` };
      if (q.id === 'ore') return { title: q.title, text: `Break ore rocks in the east hills (${Math.min(oreCount, 3)}/3)` };
      if (q.id === 'cat') return { title: q.title, text: cat.follow ? 'Bring Pip back to Mira' : 'Find Pip in the north forest' };
      if (q.id === 'king') return { title: q.title, text: 'Defeat the Goblin King in the southern ruins' };
      return null;
    }

    function completeQuest() {
      const q = quest();
      qi++;
      stage = 'offer';
      progress = 0;
      sfx.levelUp();
      if (q.id === 'king') {
        state = 'won';
        apiRef.current.onWin({ time: playTime, kills, deaths });
      }
      const nq = quest();
      if (nq) toast(`New quest from ${NPCS[nq.giver].name}`);
    }

    function startQuest() {
      stage = 'active';
      const q = quest();
      if (q.id === 'ore' && oreCount >= 3) stage = 'ready';
      if (q.id === 'king' && king.dead) stage = 'ready';
      sfx.ding();
    }

    function dialogFor(id) {
      const q = quest();
      const mine = q && q.giver === id;
      if (mine && stage === 'offer') {
        if (q.id === 'slimes') return { lines: ['Ah, a traveller with a sword! Welcome to Oakvale.', 'Slimes from the west meadow keep eating our cabbages.', 'Could you defeat 6 of them? Follow the path west.'], done: startQuest };
        if (q.id === 'ore') return { lines: ['That sword of yours is getting dull, friend.', 'Bring me 3 iron ores from the rocky hills over the east bridge.', 'Hit the shiny ore rocks with your sword to break them. Watch out for goblins!'], done: startQuest };
        if (q.id === 'cat') return { lines: ['Have you seen my cat Pip? He chased a butterfly into the north forest!', 'Please find him. He is orange and very fluffy.', 'Take the path north from the well.'], done: startQuest };
        if (q.id === 'king') return { lines: ['Scouts say the Goblin King leads the goblins from the southern ruins.', 'He charges like a bull. Step aside when he flashes red, then strike!', 'Oakvale is counting on you.'], done: startQuest };
      }
      if (mine && stage === 'ready') {
        if (q.id === 'slimes') return { lines: ['You did it! The cabbages are safe.', 'Take this Heart Crystal. (Max health +1 heart!)'], done: () => { player.max += 2; player.hp = player.max; completeQuest(); } };
        if (q.id === 'ore') return { lines: ['Fine iron! Give me a moment...', '*CLANG* *CLANG* *CLANG*', 'Here is your Steel Sword. It hits twice as hard!'], done: () => { sword = 2; oreCount -= 3; completeQuest(); } };
        if (q.id === 'cat') return { lines: ['Pip! You found him!', 'My dad made these Swift Boots. Take them!', 'Press Shift or K to dash. Nothing can hurt you mid-dash.'], done: () => { boots = true; cat.follow = false; cat.home = true; completeQuest(); } };
        if (q.id === 'king') return { lines: ['The Goblin King is beaten! The goblins have fled!', 'Oakvale will sing songs about you, hero.'], done: completeQuest };
      }
      if (mine && stage === 'active') {
        if (q.id === 'slimes') return { lines: [`The slimes are in the meadow to the west. ${progress} of 6 so far!`, 'If you get hurt, rest by the village well.'] };
        if (q.id === 'ore') return { lines: [`The ore rocks glow in the east hills. You have ${Math.min(oreCount, 3)} of 3.`] };
        if (q.id === 'cat') return { lines: ['Pip is somewhere in the north forest. Please hurry!'] };
        if (q.id === 'king') return { lines: ['The ruins are south of the village. Be brave!'] };
      }
      const idle = {
        elder: !q ? ['Thank you, hero. Oakvale is peaceful again.'] : ['Rest by the well if you are hurt. The water is magic, they say.'],
        smith: sword > 1 ? ['How is that Steel Sword treating you?'] : ['Need something forged? I am short on iron right now.'],
        mira: boots ? ['Pip loves sunny spots. Thank you again!'] : ['Hello! Do you like cats?'],
      };
      return { lines: idle[id] };
    }

    function openDialog(id) {
      const d = dialogFor(id);
      dlg = { id, lines: d.lines, i: 0, done: d.done };
      state = 'talk';
      sfx.click();
      apiRef.current.onDialog({ name: NPCS[id].name, text: d.lines[0], last: d.lines.length === 1 });
    }
    function advanceDialog() {
      if (!dlg) return;
      dlg.i++;
      sfx.click();
      if (dlg.i >= dlg.lines.length) {
        const done = dlg.done;
        dlg = null;
        state = 'play';
        apiRef.current.onDialog(null);
        if (done) done();
        return;
      }
      apiRef.current.onDialog({ name: NPCS[dlg.id].name, text: dlg.lines[dlg.i], last: dlg.i === dlg.lines.length - 1 });
    }

    function damageEnemy(e, dmg, fromX, fromY) {
      e.hp -= dmg;
      e.flash = 0.15;
      const a = Math.atan2(e.y - fromY, e.x - fromX);
      const kb = e.type === 'king' ? 120 : 300;
      e.kx = Math.cos(a) * kb; e.ky = Math.sin(a) * kb;
      texts.push({ x: e.x, y: e.y - e.r - 14, text: `-${dmg}`, color: '#fff', life: 0.7 });
      fx.burst(e.x, e.y - 8, { count: 10, color: e.type === 'slime' ? ['#8be06a', '#c8ff9e'] : ['#fff', '#ffd23f'], speed: 220, size: 4, gravity: 300, life: 0.4 });
      sfx.hit();
      shake = Math.max(shake, 0.25);
      if (e.hp <= 0) killEnemy(e);
    }

    function killEnemy(e) {
      e.dead = true;
      e.respawn = 28;
      kills++;
      fx.burst(e.x, e.y - 8, { count: 26, color: e.type === 'slime' ? ['#6fd65a', '#b8ff8e', '#fff'] : e.type === 'wolf' ? ['#9aa3b5', '#fff'] : ['#7bd34a', '#c9a227', '#fff'], speed: 300, size: 6, gravity: 200, life: 0.7 });
      if (Math.random() < 0.22 && e.type !== 'king') pickups.push({ kind: 'heart', x: e.x, y: e.y, t: 0 });
      const q = quest();
      if (e.type === 'slime' && q?.id === 'slimes' && stage === 'active') {
        progress++;
        if (progress >= q.need) { stage = 'ready'; toast('Quest done! Go back to Elder Rowan'); sfx.levelUp(); }
      }
      if (e.type === 'king') {
        kingDead = true;
        shake = 1;
        for (let k = 0; k < 4; k++) setTimeout(() => fx.burst(e.x + rand(-30, 30), e.y + rand(-40, 0), { count: 30, color: ['#ffd23f', '#ff4d6d', '#fff'], speed: 380, size: 7, gravity: 200, life: 1 }), k * 150);
        pickups.push({ kind: 'crown', x: e.x, y: e.y, t: 0 });
        if (q?.id === 'king' && stage === 'active') { stage = 'ready'; }
        toast('The Goblin King is defeated!');
        sfx.cheer();
      }
    }

    function hurtPlayer(dmg, fromX, fromY) {
      if (player.inv > 0 || player.dashT > 0 || state !== 'play') return;
      player.hp -= dmg;
      player.inv = 0.9;
      player.flash = 0.2;
      const a = Math.atan2(player.y - fromY, player.x - fromX);
      player.kx = Math.cos(a) * 320; player.ky = Math.sin(a) * 320;
      shake = 0.6;
      sfx.hurt();
      texts.push({ x: player.x, y: player.y - 44, text: `-${dmg}`, color: '#ff5d6d', life: 0.8 });
      if (player.hp <= 0) {
        player.hp = 0;
        state = 'dead';
        deaths++;
        fx.burst(player.x, player.y - 16, { count: 30, color: ['#3b6fe0', '#fff', '#ffd9b0'], speed: 260, size: 6, gravity: 200, life: 0.8 });
        setTimeout(() => apiRef.current.onDead(), 700);
      }
    }

    function respawnPlayer() {
      player.x = SPOTS.spawn.x; player.y = SPOTS.spawn.y;
      player.hp = player.max; player.inv = 1.5; player.kx = player.ky = 0;
      for (const e of enemies) {
        if (e.dead && e.type !== 'king') { e.dead = false; e.hp = e.max; }
        if (!e.dead) { e.x = e.hx; e.y = e.hy; e.state = 'idle'; if (e.type === 'king') e.hp = e.max; }
      }
      cam.x = player.x; cam.y = player.y;
      state = 'play';
    }

    // ---- update ----
    function updatePlayer(dt) {
      let mx = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0) + input.axis.x;
      let my = (input.isDown('down') ? 1 : 0) - (input.isDown('up') ? 1 : 0) + input.axis.y;
      const ml = Math.hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }
      player.moving = ml > 0.1;
      if (player.moving && player.atkT <= 0) player.a = Math.atan2(my, mx);

      player.inv = Math.max(0, player.inv - dt);
      player.flash = Math.max(0, player.flash - dt);
      player.atkCd = Math.max(0, player.atkCd - dt);
      player.dashCd = Math.max(0, player.dashCd - dt);

      if (boots && input.pressed('dash') && player.dashCd <= 0) {
        player.dashT = 0.18; player.dashCd = 0.65;
        player.dashA = player.moving ? Math.atan2(my, mx) : player.a;
        sfx.whoosh();
      }
      if (!boots) input.pressed('dash');

      let vx, vy;
      if (player.dashT > 0) {
        player.dashT -= dt;
        vx = Math.cos(player.dashA) * 430; vy = Math.sin(player.dashA) * 430;
        fx.burst(player.x, player.y - 12, { count: 1, color: ['rgba(180,220,255,.8)'], speed: 20, size: 9, gravity: 0, life: 0.3 });
      } else {
        const sp = 150 * (player.atkT > 0 ? 0.45 : 1);
        vx = mx * sp; vy = my * sp;
      }
      vx += player.kx; vy += player.ky;
      player.kx *= Math.pow(0.0005, dt); player.ky *= Math.pow(0.0005, dt);
      moveEnt(player, vx, vy, dt);
      if (player.moving) player.walk += dt * 12;

      // attack
      if (input.pressed('attack') && player.atkCd <= 0) {
        let best = null, bd = 80;
        for (const e of enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - player.x, e.y - player.y) - e.r;
          if (d < bd) { bd = d; best = e; }
        }
        for (const o of world.ores) {
          if (o.broken) continue;
          const d = Math.hypot(o.x - player.x, o.y - player.y) - o.r;
          if (d < bd) { bd = d; best = o; }
        }
        if (best) player.a = Math.atan2(best.y - player.y, best.x - player.x);
        player.atkT = ATTACK_TIME; player.atkCd = 0.34;
        player.hit = new Set();
        sfx.swing();
      }
      if (player.atkT > 0) {
        player.atkT -= dt;
        const p = 1 - player.atkT / ATTACK_TIME;
        if (p > 0.15 && p < 0.9) {
          const reach = sword > 1 ? 50 : 44;
          const hx = player.x, hy = player.y - 10;
          for (const e of enemies) {
            if (e.dead || player.hit.has(e)) continue;
            const d = Math.hypot(e.x - hx, e.y - 6 - hy);
            if (d > reach + e.r) continue;
            let da = Math.atan2(e.y - 6 - hy, e.x - hx) - player.a;
            da = Math.atan2(Math.sin(da), Math.cos(da));
            if (Math.abs(da) < 1.35 || d < e.r + 8) { player.hit.add(e); damageEnemy(e, sword, player.x, player.y); }
          }
          for (const o of world.ores) {
            if (o.broken || player.hit.has(o)) continue;
            const d = Math.hypot(o.x - hx, o.y - 8 - hy);
            if (d > reach + o.r) continue;
            player.hit.add(o);
            o.hp--; o.flash = 0.15;
            sfx.hit();
            fx.burst(o.x, o.y - 10, { count: 12, color: ['#ffb86b', '#9aa3b5', '#fff'], speed: 220, size: 4, gravity: 400, life: 0.5 });
            if (o.hp <= 0) {
              o.broken = true;
              pickups.push({ kind: 'ore', x: o.x, y: o.y + 6, t: 0 });
              fx.burst(o.x, o.y - 10, { count: 26, color: ['#ff9a3c', '#6d6a75', '#fff'], speed: 300, size: 6, gravity: 400 });
              sfx.crash();
            }
          }
        }
      }
    }

    function updateEnemy(e, dt) {
      if (e.dead) {
        e.respawn -= dt;
        if (e.type !== 'king' && e.respawn <= 0 && Math.hypot(player.x - e.hx, player.y - e.hy) > 450) {
          e.dead = false; e.hp = e.max; e.x = e.hx; e.y = e.hy;
        }
        return;
      }
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.atkCd = Math.max(0, e.atkCd - dt);
      const def = ETYPES[e.type];
      const dxp = player.x - e.x, dyp = player.y - e.y;
      const dp = Math.hypot(dxp, dyp);
      const home = Math.hypot(e.x - e.hx, e.y - e.hy);
      const safe = Math.hypot(player.x - VILLAGE.x, player.y - VILLAGE.y) < VILLAGE.r || state !== 'play';
      let vx = 0, vy = 0;

      if (e.type === 'king') {
        const enraged = e.hp < e.max / 2;
        const spd = def.speed * (enraged ? 1.25 : 1);
        if (e.state === 'idle') {
          if (dp < def.aggro && !safe) { e.state = 'chase'; e.st = 2.2; bossSeen = true; toast('The Goblin King attacks!'); }
          else if (home > 10) { vx = ((e.hx - e.x) / home) * 60; vy = ((e.hy - e.y) / home) * 60; }
        } else if (e.state === 'chase') {
          e.st -= dt;
          vx = (dxp / dp) * spd; vy = (dyp / dp) * spd;
          if (e.st <= 0) { e.state = 'windup'; e.st = enraged ? 0.45 : 0.65; e.ca = Math.atan2(dyp, dxp); }
          if (dp > 520 || safe) e.state = 'idle';
        } else if (e.state === 'windup') {
          e.st -= dt;
          e.ca = Math.atan2(dyp, dxp);
          if (e.st <= 0) { e.state = 'charge'; e.st = 0.55; sfx.whoosh(); }
        } else if (e.state === 'charge') {
          e.st -= dt;
          vx = Math.cos(e.ca) * 380; vy = Math.sin(e.ca) * 380;
          if (Math.random() < 0.5) fx.burst(e.x, e.y, { count: 1, color: ['#c9b28a'], speed: 60, size: 8, gravity: -20, life: 0.5 });
          if (e.st <= 0) { e.state = 'recover'; e.st = 0.9; }
        } else if (e.state === 'recover') {
          e.st -= dt;
          if (e.st <= 0) { e.state = 'chase'; e.st = rand(1.6, 2.6); }
        }
        if (enraged && !e.summoned) {
          e.summoned = true;
          toast('The King calls for help!');
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * Math.PI * 2;
            const gx = e.x + Math.cos(a) * 70, gy = e.y + Math.sin(a) * 70;
            enemies.push({ type: 'goblin', x: gx, y: gy, hx: gx, hy: gy, r: 12, hp: 4, max: 4, kx: 0, ky: 0, flash: 0.3, dead: false, respawn: 0, wa: 0, wt: 0, atkCd: 0.5, t: 0, state: 'idle', st: 0, ca: 0, minion: true, face: 1 });
            fx.burst(gx, gy, { count: 16, color: ['#7bd34a', '#fff'], speed: 200, size: 5, gravity: 0, life: 0.5 });
          }
        }
      } else {
        const aggro = !safe && dp < def.aggro && home < 460;
        if (aggro) {
          vx = (dxp / dp) * def.speed; vy = (dyp / dp) * def.speed;
        } else if (home > 70 || (safe && Math.hypot(e.x - VILLAGE.x, e.y - VILLAGE.y) < VILLAGE.r + 60)) {
          vx = ((e.hx - e.x) / home) * def.speed * 0.6; vy = ((e.hy - e.y) / home) * def.speed * 0.6;
        } else {
          e.wt -= dt;
          if (e.wt <= 0) { e.wt = rand(1.2, 3); e.wa = Math.random() < 0.35 ? null : rand(0, Math.PI * 2); }
          if (e.wa != null) { vx = Math.cos(e.wa) * def.speed * 0.3; vy = Math.sin(e.wa) * def.speed * 0.3; }
        }
        if (e.type === 'slime') { const hop = Math.sin(e.t * 7); vx *= hop > 0 ? 1.5 : 0.1; vy *= hop > 0 ? 1.5 : 0.1; }
      }
      if (Math.abs(vx) > 1) e.face = vx > 0 ? 1 : -1;
      // spread out from other enemies
      for (const o of enemies) {
        if (o === e || o.dead) continue;
        const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy), m = e.r + o.r;
        if (d < m && d > 0.01) { vx += (dx / d) * 60; vy += (dy / d) * 60; }
      }
      vx += e.kx; vy += e.ky;
      e.kx *= Math.pow(0.002, dt); e.ky *= Math.pow(0.002, dt);
      moveEnt(e, vx, vy, dt);

      if (dp < e.r + player.r + (e.type === 'king' ? 4 : -2) && e.atkCd <= 0 && state === 'play') {
        hurtPlayer(e.type === 'king' && e.state === 'charge' ? 4 : def.dmg, e.x, e.y);
        e.atkCd = 0.8;
      }
    }

    function update(dt) {
      t += dt;
      shake = Math.max(0, shake - dt * 2.5);
      fx.update(dt);
      for (let i = texts.length - 1; i >= 0; i--) { texts[i].life -= dt; texts[i].y -= 30 * dt; if (texts[i].life <= 0) texts.splice(i, 1); }

      if (state === 'menu') {
        cam.x = SPOTS.spawn.x + Math.cos(t * 0.15) * 300;
        cam.y = SPOTS.spawn.y + Math.sin(t * 0.15) * 200;
        return;
      }
      if (state === 'talk') {
        if (input.pressed('talk') || input.pressed('attack')) advanceDialog();
        input.pressed('dash');
      }
      if (state === 'play') {
        playTime += dt;
        updatePlayer(dt);
        // talk
        nearNpc = null;
        for (const [id, n] of Object.entries(NPCS)) {
          if (Math.hypot(n.x - player.x, n.y - player.y) < 48) nearNpc = id;
        }
        if (nearNpc && input.pressed('talk')) openDialog(nearNpc);
        else input.pressed('talk');
        // the well heals
        if (Math.hypot(player.x - SPOTS.well.x, player.y - SPOTS.well.y) < 60 && player.hp < player.max) {
          player.wellT = (player.wellT || 0) + dt;
          if (player.wellT > 0.6) { player.wellT = 0; player.hp = Math.min(player.max, player.hp + 1); fx.burst(player.x, player.y - 20, { count: 6, color: ['#7fe0ff', '#fff'], speed: 60, size: 4, gravity: -80, life: 0.6 }); sfx.ding(); }
        }
      }
      if (state === 'play' || state === 'dead' || state === 'won') {
        for (const e of enemies) updateEnemy(e, dt);
        for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].minion && enemies[i].dead) enemies.splice(i, 1);
      }

      // cat
      const q = quest();
      if (!cat.follow && !cat.home && q?.id === 'cat' && stage === 'active' && Math.hypot(cat.x - player.x, cat.y - player.y) < 50) {
        cat.follow = true;
        toast('Pip is following you!');
        sfx.ding();
      }
      if (cat.follow) {
        const d = Math.hypot(player.x - cat.x, player.y - cat.y);
        if (d > 36) {
          const sp = d > 200 ? 300 : 165;
          cat.a = Math.atan2(player.y - cat.y, player.x - cat.x);
          cat.x += Math.cos(cat.a) * sp * dt; cat.y += Math.sin(cat.a) * sp * dt;
          cat.walk += dt * 14;
        }
        if (d > 400) { cat.x = player.x - 20; cat.y = player.y; }
        if (stage === 'active' && Math.hypot(cat.x - NPCS.mira.x, cat.y - NPCS.mira.y) < 80) { stage = 'ready'; toast('Talk to Mira'); }
      } else if (cat.home) {
        cat.x = lerp(cat.x, NPCS.mira.x + 24, dt * 3); cat.y = lerp(cat.y, NPCS.mira.y + 4, dt * 3);
      }

      // pickups
      for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        p.t += dt;
        const d = Math.hypot(p.x - player.x, p.y - player.y);
        if (state === 'play' && d < 60 && p.t > 0.4) { p.x = lerp(p.x, player.x, dt * 8); p.y = lerp(p.y, player.y, dt * 8); }
        if (state === 'play' && d < 18 && p.t > 0.4) {
          pickups.splice(i, 1);
          if (p.kind === 'heart') { player.hp = Math.min(player.max, player.hp + 2); sfx.ding(); }
          if (p.kind === 'ore') {
            oreCount++; sfx.coin();
            toast(`Iron ore ${Math.min(oreCount, 3)}/3`);
            if (quest()?.id === 'ore' && stage === 'active' && oreCount >= 3) { stage = 'ready'; toast('Bring the ore to Bram'); }
          }
          if (p.kind === 'crown') { sfx.cheer(); toast('You found the Goblin Crown!'); }
        }
      }
      for (const o of world.ores) o.flash = Math.max(0, (o.flash || 0) - dt);

      // camera
      const zoom = clamp(Math.min(W, H) / 470, 0.85, 1.8);
      const vw = W / zoom, vh = H / zoom;
      const tx = state === 'menu' ? cam.x : player.x + Math.cos(player.a) * 20;
      const ty = state === 'menu' ? cam.y : player.y - 10 + Math.sin(player.a) * 14;
      cam.x = lerp(cam.x, tx, Math.min(1, dt * 6));
      cam.y = lerp(cam.y, ty, Math.min(1, dt * 6));
      cam.x = clamp(cam.x, vw / 2, MW * T - vw / 2);
      cam.y = clamp(cam.y, vh / 2, MH * T - vh / 2);

      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.1;
        let boss = null;
        if (!king.dead && bossSeen && Math.hypot(player.x - king.x, player.y - king.y) < 520) boss = king.hp / king.max;
        apiRef.current.onHud({ hp: player.hp, max: player.max, quest: questText(), prompt: state === 'play' && nearNpc ? NPCS[nearNpc].name : null, boss, boots, sword });
      }
    }

    // ---- draw ----
    function drawSword(g, hx, hy, ang, len, steel) {
      g.save();
      g.translate(hx, hy);
      g.rotate(ang);
      g.fillStyle = '#6b3a1e';
      g.fillRect(-6, -2, 8, 4);
      g.fillStyle = '#e0b030';
      g.fillRect(1, -6, 3, 12);
      const bl = g.createLinearGradient(0, -3, 0, 3);
      bl.addColorStop(0, steel ? '#ffffff' : '#f0f0f0');
      bl.addColorStop(1, steel ? '#8fd0ff' : '#a8a8b0');
      g.fillStyle = bl;
      g.beginPath(); g.moveTo(4, -3); g.lineTo(len - 5, -3); g.lineTo(len, 0); g.lineTo(len - 5, 3); g.lineTo(4, 3); g.closePath(); g.fill();
      if (steel) { g.fillStyle = 'rgba(140,210,255,.5)'; g.fillRect(6, -1, len - 14, 1.5); }
      g.restore();
    }

    function drawPlayer(g) {
      if (state === 'dead') return;
      const blink = player.inv > 0 && Math.floor(t * 20) % 2 === 0 && player.inv < 0.85;
      if (blink) g.globalAlpha = 0.5;
      const dir = dirOf(player.a);
      const p = player.atkT > 0 ? 1 - player.atkT / ATTACK_TIME : -1;
      const ease = p >= 0 ? 1 - Math.pow(1 - p, 3) : 0;
      const swAng = p >= 0 ? player.a - 1.5 + 3 * ease : player.a + (dir === 'left' ? -0.9 : 0.9) + Math.sin(t * 3) * 0.05;
      const hx = player.x + Math.cos(player.a) * 5, hy = player.y - 15;
      const len = sword > 1 ? 30 : 25;
      const behind = dir === 'up';
      if (behind) drawSword(g, hx, hy, swAng, len, sword > 1);
      drawHuman(g, player.x, player.y, { dir, walk: player.moving ? player.walk : 0, tunic: '#2f6fe0', hair: '#5a2e14', flash: player.flash > 0 ? 0.8 : 0 });
      if (!behind) drawSword(g, hx, hy, swAng, len, sword > 1);
      if (p >= 0 && p < 0.95) {
        g.save();
        g.globalAlpha = 0.55 * (1 - p);
        g.strokeStyle = sword > 1 ? '#bfe6ff' : '#ffffff';
        g.lineCap = 'round';
        g.lineWidth = 9;
        g.beginPath(); g.arc(hx, hy, len * 0.8, player.a - 1.5, swAng); g.stroke();
        g.lineWidth = 3; g.globalAlpha = 0.9 * (1 - p);
        g.beginPath(); g.arc(hx, hy, len + 2, Math.max(player.a - 1.5, swAng - 1), swAng); g.stroke();
        g.restore();
      }
      g.globalAlpha = 1;
    }

    function drawEnemy(g, e) {
      if (e.dead) return;
      const fl = e.flash > 0;
      g.save();
      g.translate(e.x, e.y);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.beginPath(); g.ellipse(0, 2, e.r * 1.05, e.r * 0.35, 0, 0, 7); g.fill();
      if (e.type === 'slime') {
        const hop = Math.max(0, Math.sin(e.t * 7));
        const sq = 1 + Math.sin(e.t * 14) * 0.08;
        g.translate(0, -hop * 10);
        g.scale(sq, 2 - sq);
        g.fillStyle = fl ? '#fff' : '#62cf4f';
        g.beginPath(); g.moveTo(-14, 0); g.quadraticCurveTo(-15, -22, 0, -22); g.quadraticCurveTo(15, -22, 14, 0); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,.45)';
        g.beginPath(); g.ellipse(-6, -15, 4, 3, -0.5, 0, 7); g.fill();
        g.fillStyle = '#1a3311';
        g.fillRect(-6 + e.face * 2, -12, 3, 4); g.fillRect(3 + e.face * 2, -12, 3, 4);
      } else if (e.type === 'wolf') {
        const run = Math.sin(e.t * 16) * 2;
        g.scale(e.face, 1);
        g.fillStyle = fl ? '#fff' : '#7d8596';
        g.beginPath(); g.ellipse(0, -10, 14, 8, 0, 0, 7); g.fill();
        g.fillStyle = fl ? '#fff' : '#6a7282';
        g.beginPath(); g.moveTo(-12, -12); g.quadraticCurveTo(-24, -20 + run, -22, -8); g.lineTo(-12, -9); g.fill();
        g.beginPath(); g.arc(13, -15, 7, 0, 7); g.fill();
        g.beginPath(); g.moveTo(9, -20); g.lineTo(11, -28); g.lineTo(15, -20); g.fill();
        g.beginPath(); g.moveTo(14, -20); g.lineTo(17, -27); g.lineTo(19, -18); g.fill();
        g.fillStyle = '#ddd'; g.beginPath(); g.ellipse(19, -13, 4, 3, 0, 0, 7); g.fill();
        g.fillStyle = '#111'; g.fillRect(22, -14, 2, 2);
        g.fillStyle = '#ffd23f'; g.fillRect(14, -17, 2, 2);
        g.fillStyle = '#5a6170';
        g.fillRect(-9, -4 + run, 3, 5); g.fillRect(6, -4 - run, 3, 5);
      } else {
        const big = e.type === 'king';
        const s = big ? 1.9 : 1;
        g.scale(s * e.face, s);
        const bob = Math.sin(e.t * 10) * 1.2;
        if (big && e.state === 'windup' && Math.floor(t * 16) % 2 === 0) g.filter = 'brightness(1.8) saturate(2)';
        g.fillStyle = '#5a3a20';
        g.fillRect(-5, -7, 4, 7); g.fillRect(1, -7, 4, 7);
        if (big) { g.fillStyle = fl ? '#fff' : '#b0302a'; g.beginPath(); g.moveTo(-9, -20); g.lineTo(-12, -2); g.lineTo(10, -2); g.lineTo(8, -20); g.fill(); }
        g.fillStyle = fl ? '#fff' : '#8a5a30';
        g.beginPath(); g.moveTo(-8, -7); g.lineTo(-7, -18 + bob); g.lineTo(7, -18 + bob); g.lineTo(8, -7); g.fill();
        g.fillStyle = fl ? '#fff' : '#7bc644';
        g.beginPath(); g.arc(0, -24 + bob, 8, 0, 7); g.fill();
        g.beginPath(); g.moveTo(-6, -26 + bob); g.lineTo(-15, -30 + bob); g.lineTo(-6, -22 + bob); g.fill();
        g.beginPath(); g.moveTo(6, -26 + bob); g.lineTo(15, -30 + bob); g.lineTo(6, -22 + bob); g.fill();
        g.fillStyle = big ? '#ff3030' : '#fff6a0';
        g.fillRect(1, -27 + bob, 3, 3); g.fillRect(-4, -27 + bob, 3, 3);
        g.fillStyle = '#2a3a12'; g.fillRect(-3, -20 + bob, 6, 1.5);
        if (big) {
          g.fillStyle = '#ffd23f';
          g.beginPath(); g.moveTo(-7, -31 + bob); g.lineTo(-7, -38 + bob); g.lineTo(-3.5, -34 + bob); g.lineTo(0, -39 + bob); g.lineTo(3.5, -34 + bob); g.lineTo(7, -38 + bob); g.lineTo(7, -31 + bob); g.fill();
        }
        // club
        g.save();
        g.translate(9, -14 + bob);
        g.rotate(-0.6 + Math.sin(e.t * 6) * 0.3);
        g.fillStyle = '#6b4423'; g.fillRect(-1.5, -14, 3, 14);
        g.beginPath(); g.ellipse(0, -16, 4, 6, 0, 0, 7); g.fill();
        g.restore();
        g.filter = 'none';
      }
      g.restore();
      if (e.type !== 'king' && e.hp < e.max) {
        g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(e.x - 14, e.y - e.r * 2.6 - 8, 28, 4);
        g.fillStyle = '#ff4d6d'; g.fillRect(e.x - 14, e.y - e.r * 2.6 - 8, 28 * (e.hp / e.max), 4);
      }
      if (e.type === 'king' && e.state === 'windup') {
        g.strokeStyle = 'rgba(255,60,60,.6)'; g.lineWidth = 4; g.setLineDash([8, 6]);
        g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + Math.cos(e.ca) * 180, e.y + Math.sin(e.ca) * 180); g.stroke();
        g.setLineDash([]);
      }
    }

    function drawCat(g) {
      const run = Math.sin(cat.walk) * 1.5;
      const f = Math.cos(cat.a) >= 0 ? 1 : -1;
      g.save();
      g.translate(cat.x, cat.y);
      g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 1, 10, 3, 0, 0, 7); g.fill();
      g.scale(f, 1);
      g.fillStyle = '#f0923a';
      g.beginPath(); g.ellipse(0, -7, 9, 6, 0, 0, 7); g.fill();
      g.strokeStyle = '#f0923a'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-8, -8); g.quadraticCurveTo(-16, -12, -13, -20 + Math.sin(t * 4) * 2); g.stroke();
      g.beginPath(); g.arc(8, -12, 6, 0, 7); g.fill();
      g.beginPath(); g.moveTo(4, -16); g.lineTo(5, -22); g.lineTo(8, -17); g.fill();
      g.beginPath(); g.moveTo(9, -17); g.lineTo(12, -22); g.lineTo(13, -15); g.fill();
      g.fillStyle = '#c96a1e'; g.fillRect(-3, -12, 2, 5); g.fillRect(1, -12, 2, 5);
      g.fillStyle = '#222'; g.fillRect(9, -13, 1.6, 2); g.fillRect(11.5, -13, 1.6, 2);
      g.fillStyle = '#f0923a'; g.fillRect(-6, -3 + run, 3, 3); g.fillRect(4, -3 - run, 3, 3);
      g.restore();
    }

    function drawObject(g, o) {
      if (o.type === 'tree') {
        const img = (o.dark ? darkTrees : trees)[o.v];
        const dw = 84 * o.s, dh = 100 * o.s;
        const hide = player.y < o.y - 4 && player.y > o.y - dh * 0.9 && Math.abs(player.x - o.x) < dw * 0.4 && state !== 'menu';
        if (hide) g.globalAlpha = 0.55;
        g.drawImage(img, o.x - dw / 2, o.y - dh + 8 * o.s, dw, dh);
        g.globalAlpha = 1;
      } else if (o.type === 'rock') {
        g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s);
        g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 2, 16, 5, 0, 0, 7); g.fill();
        g.fillStyle = '#8a8478'; g.beginPath(); g.moveTo(-15, 0); g.lineTo(-12, -14); g.lineTo(-2, -20); g.lineTo(11, -15); g.lineTo(15, 0); g.closePath(); g.fill();
        g.fillStyle = '#a8a294'; g.beginPath(); g.moveTo(-10, -12); g.lineTo(-2, -18); g.lineTo(8, -14); g.lineTo(0, -9); g.fill();
        g.restore();
      } else if (o.type === 'bush') {
        g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0, 1, 14, 4, 0, 0, 7); g.fill();
        g.fillStyle = '#3e8f34'; g.beginPath(); g.arc(-7, -6, 8, 0, 7); g.arc(7, -6, 8, 0, 7); g.arc(0, -11, 9, 0, 7); g.fill();
        g.fillStyle = '#5cb04e'; g.beginPath(); g.arc(-3, -13, 4, 0, 7); g.fill();
        g.restore();
      } else if (o.type === 'house') {
        const img = houseImgs[o.roof];
        g.drawImage(img, o.x, o.y - img.height + 10);
      } else if (o.type === 'well') {
        g.save(); g.translate(o.x, o.y);
        g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 4, 24, 8, 0, 0, 7); g.fill();
        g.fillStyle = '#8f8a80'; g.beginPath(); g.ellipse(0, -6, 20, 12, 0, 0, 7); g.fill();
        g.fillStyle = '#3a8fd0'; g.beginPath(); g.ellipse(0, -8, 14, 7, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-6 + Math.sin(t * 2) * 3, -9, 6, 1.5);
        g.fillStyle = '#7d7870'; g.fillRect(-20, -8, 40, 8);
        g.fillStyle = '#6b4423'; g.fillRect(-18, -38, 4, 32); g.fillRect(14, -38, 4, 32);
        g.fillStyle = '#b0503a'; g.beginPath(); g.moveTo(-24, -34); g.lineTo(0, -48); g.lineTo(24, -34); g.fill();
        g.restore();
      } else if (o.type === 'anvil') {
        g.save(); g.translate(o.x, o.y);
        g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 1, 14, 4, 0, 0, 7); g.fill();
        g.fillStyle = '#5a5a66'; g.fillRect(-5, -10, 10, 10);
        g.fillStyle = '#3f3f4a'; g.beginPath(); g.moveTo(-14, -16); g.lineTo(12, -16); g.lineTo(18, -12); g.lineTo(-10, -10); g.fill();
        g.restore();
      } else if (o.type === 'sign') {
        g.fillStyle = '#6b4423'; g.fillRect(o.x - 2, o.y - 26, 4, 26);
        g.fillStyle = '#b07a44'; g.fillRect(o.x - 22, o.y - 34, 44, 16);
        g.fillStyle = '#3a2410'; g.font = '700 10px "Space Grotesk", sans-serif'; g.textAlign = 'center'; g.fillText('↑ ' + o.text, o.x, o.y - 22);
      } else if (o.type === 'pillar') {
        g.save(); g.translate(o.x, o.y);
        const hgt = o.broken ? 26 : 56;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 2, 16, 5, 0, 0, 7); g.fill();
        g.fillStyle = '#b9b2a2'; g.fillRect(-11, -hgt, 22, hgt);
        g.fillStyle = '#d6cfbf'; g.fillRect(-11, -hgt, 6, hgt);
        g.fillStyle = '#a39c8c'; g.fillRect(-14, -hgt - 6, 28, 8); g.fillRect(-14, -6, 28, 6);
        g.fillStyle = 'rgba(70,130,50,.7)'; g.beginPath(); g.arc(-8, -hgt * 0.4, 5, 0, 7); g.arc(6, -hgt * 0.15, 4, 0, 7); g.fill();
        g.restore();
      } else if (o.type === 'ore') {
        if (o.broken) {
          g.fillStyle = '#6d6a75'; g.beginPath(); g.ellipse(o.x, o.y, 14, 5, 0, 0, 7); g.fill();
          return;
        }
        g.save();
        g.translate(o.x + (o.flash > 0 ? Math.sin(t * 80) * 2 : 0), o.y);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 2, 20, 6, 0, 0, 7); g.fill();
        g.fillStyle = o.flash > 0 ? '#fff' : '#5c5866';
        g.beginPath(); g.moveTo(-19, 0); g.lineTo(-16, -18); g.lineTo(-4, -28); g.lineTo(12, -22); g.lineTo(19, 0); g.closePath(); g.fill();
        const glow = 0.6 + Math.sin(t * 4) * 0.4;
        g.shadowColor = '#ffa04a'; g.shadowBlur = 10 * glow;
        g.fillStyle = '#ff9a3c';
        for (const [x, y, s] of [[-8, -14, 5], [6, -18, 4], [2, -6, 4], [-12, -4, 3]]) {
          g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.7, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.7, y); g.fill();
        }
        g.shadowBlur = 0;
        g.restore();
      }
    }

    function drawPickup(g, p) {
      const bob = Math.sin(t * 5 + p.x) * 3 - 8;
      g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(p.x, p.y + 2, 7, 2.5, 0, 0, 7); g.fill();
      if (p.kind === 'heart') {
        g.fillStyle = '#ff4d6d';
        const x = p.x, y = p.y + bob, s = 7;
        g.beginPath(); g.moveTo(x, y + s * 0.9); g.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.6, y - s * 1.2, x, y - s * 0.4); g.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.6, y - s * 0.1, x, y + s * 0.9); g.fill();
      } else if (p.kind === 'ore') {
        g.shadowColor = '#ffa04a'; g.shadowBlur = 10;
        g.fillStyle = '#ff9a3c';
        g.beginPath(); g.moveTo(p.x, p.y + bob - 8); g.lineTo(p.x + 6, p.y + bob); g.lineTo(p.x, p.y + bob + 7); g.lineTo(p.x - 6, p.y + bob); g.fill();
        g.shadowBlur = 0;
      } else if (p.kind === 'crown') {
        g.fillStyle = '#ffd23f';
        const x = p.x, y = p.y + bob;
        g.beginPath(); g.moveTo(x - 9, y + 4); g.lineTo(x - 9, y - 6); g.lineTo(x - 4.5, y - 1); g.lineTo(x, y - 8); g.lineTo(x + 4.5, y - 1); g.lineTo(x + 9, y - 6); g.lineTo(x + 9, y + 4); g.fill();
      }
    }

    function drawNpc(g, id, n) {
      const dir = Math.hypot(player.x - n.x, player.y - n.y) < 120 ? dirOf(Math.atan2(player.y - n.y, player.x - n.x)) : 'down';
      drawHuman(g, n.x, n.y, { dir, tunic: n.tunic, hair: n.hair, hat: n.hat, skin: n.skin, bob: Math.sin(t * 2 + n.x) * 0.8 });
      const q = quest();
      if (q && q.giver === id && (stage === 'offer' || stage === 'ready')) {
        const y = n.y - 62 + Math.sin(t * 4) * 3;
        g.fillStyle = stage === 'offer' ? '#ffd23f' : '#7dff8a';
        g.strokeStyle = '#3a2410'; g.lineWidth = 3;
        g.beginPath(); g.arc(n.x, y, 11, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#3a2410';
        g.font = '800 16px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(stage === 'offer' ? '!' : '?', n.x, y + 1);
        g.textBaseline = 'alphabetic';
      }
    }

    function render(g, w, h) {
      const zoom = clamp(Math.min(w, h) / 470, 0.85, 1.8);
      const vw = w / zoom, vh = h / zoom;
      const sx = shake > 0 ? (Math.random() - 0.5) * 8 * shake : 0;
      const sy = shake > 0 ? (Math.random() - 0.5) * 8 * shake : 0;
      const cx = Math.round((cam.x + sx) * zoom) / zoom, cy = Math.round((cam.y + sy) * zoom) / zoom;
      const x0 = cx - vw / 2, y0 = cy - vh / 2;

      g.fillStyle = '#2f6d22';
      g.fillRect(0, 0, w, h);
      g.save();
      g.scale(zoom, zoom);
      g.translate(-x0, -y0);
      g.imageSmoothingEnabled = true;
      const gx = clamp(Math.floor(x0), 0, MW * T), gy = clamp(Math.floor(y0), 0, MH * T);
      const gw = Math.min(MW * T - gx, Math.ceil(vw) + 2), gh = Math.min(MH * T - gy, Math.ceil(vh) + 2);
      if (gw > 0 && gh > 0) g.drawImage(ground, gx, gy, gw, gh, gx, gy, gw, gh);

      // water shimmer
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = 2;
      g.beginPath();
      for (let ty = Math.floor(y0 / T); ty <= Math.ceil((y0 + vh) / T); ty++) {
        for (let tx = Math.floor(x0 / T); tx <= Math.ceil((x0 + vw) / T); tx++) {
          if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || world.tiles[ty * MW + tx] !== TILE.WATER) continue;
          const ph = (tx * 13 + ty * 7) % 10;
          const off = ((t * 12 + ph * 3) % T);
          if ((tx + ty) % 2) { g.moveTo(tx * T + off, ty * T + 10 + ph); g.lineTo(tx * T + off + 8, ty * T + 10 + ph); }
        }
      }
      g.stroke();

      // collect drawables
      const m = 120;
      const list = [];
      for (const o of world.objects) {
        if (o.x < x0 - m - (o.w || 0) || o.x > x0 + vw + m || o.y < y0 - 10 || o.y > y0 + vh + m * 1.6) continue;
        list.push({ y: o.y, d: () => drawObject(g, o) });
      }
      for (const e of enemies) if (!e.dead && e.x > x0 - m && e.x < x0 + vw + m && e.y > y0 - m && e.y < y0 + vh + m) list.push({ y: e.y, d: () => drawEnemy(g, e) });
      for (const [id, n] of Object.entries(NPCS)) list.push({ y: n.y, d: () => drawNpc(g, id, n) });
      if (state !== 'menu') list.push({ y: player.y, d: () => drawPlayer(g) });
      list.push({ y: cat.y, d: () => drawCat(g) });
      for (const p of pickups) list.push({ y: p.y, d: () => drawPickup(g, p) });
      list.sort((a, b) => a.y - b.y);
      for (const it of list) it.d();

      fx.render(g);
      g.textAlign = 'center';
      g.font = '800 18px "Baloo 2", sans-serif';
      for (const tx of texts) {
        g.globalAlpha = clamp(tx.life / 0.3, 0, 1);
        g.lineWidth = 4; g.strokeStyle = '#1a0f2e'; g.strokeText(tx.text, tx.x, tx.y);
        g.fillStyle = tx.color; g.fillText(tx.text, tx.x, tx.y);
      }
      g.globalAlpha = 1;

      // objective arrow (world space, around the player)
      const obj = state === 'play' ? objective() : null;
      if (obj) {
        const dx = obj.x - player.x, dy = obj.y - player.y, d = Math.hypot(dx, dy);
        if (d > 110) {
          const a = Math.atan2(dy, dx);
          const ax = player.x + Math.cos(a) * 46, ay = player.y - 14 + Math.sin(a) * 46;
          g.save(); g.translate(ax, ay); g.rotate(a);
          g.globalAlpha = 0.65 + Math.sin(t * 5) * 0.25;
          g.fillStyle = '#ffd23f'; g.strokeStyle = '#3a2410'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(10, 0); g.lineTo(-6, -7); g.lineTo(-2, 0); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
          g.restore();
        } else {
          const y = obj.y - 44 + Math.sin(t * 5) * 4;
          g.fillStyle = '#ffd23f'; g.strokeStyle = '#3a2410'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(obj.x, y + 8); g.lineTo(obj.x - 7, y - 2); g.lineTo(obj.x + 7, y - 2); g.closePath(); g.fill(); g.stroke();
        }
      }
      g.restore();

      // vignette + low health warning
      const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.75);
      const low = state === 'play' && player.hp <= 2;
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, low ? `rgba(160,0,20,${0.35 + Math.sin(t * 6) * 0.15})` : 'rgba(10,20,10,.35)');
      g.fillStyle = vg; g.fillRect(0, 0, w, h);

      // minimap
      if (state !== 'menu') {
        const ms = Math.min(2, Math.max(1.2, w / 520));
        const mw = MW * ms, mh = MH * ms;
        const mx = w - mw - 12, my = h - mh - 12 - (touchRef.current ? 150 : 0);
        g.globalAlpha = 0.92;
        g.fillStyle = 'rgba(10,8,25,.7)';
        g.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
        g.imageSmoothingEnabled = false;
        g.drawImage(mini, mx, my, mw, mh);
        g.imageSmoothingEnabled = true;
        g.globalAlpha = 1;
        if (obj) {
          g.fillStyle = '#ffd23f'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(mx + (obj.x / T) * ms, my + (obj.y / T) * ms, 3.5 + Math.sin(t * 6), 0, 7); g.fill(); g.stroke();
        }
        g.fillStyle = '#fff'; g.strokeStyle = '#1a4fd0'; g.lineWidth = 2;
        g.beginPath(); g.arc(mx + (player.x / T) * ms, my + (player.y / T) * ms, 3, 0, 7); g.fill(); g.stroke();
      }
    }

    const touchRef = { current: false };
    const game = createGame(canvas, { onResize(w, h) { W = w; H = h; }, update, render });

    apiRef.current = {
      start() { state = 'play'; cam.x = player.x; cam.y = player.y; toast('Talk to Elder Rowan by the well'); },
      respawn() { respawnPlayer(); },
      advance() { advanceDialog(); },
      keepPlaying() { state = 'play'; },
      setTouch(v) { touchRef.current = v; },
      onHud: (v) => setHud(v),
      onToast: (m) => setToast({ m, k: Math.random() }),
      onDialog: (d) => setDialog(d),
      onDead: () => setPhase('dead'),
      onWin: (s) => { setStats(s); setPhase('won'); },
    };
    return () => { game.stop(); input.destroy(); };
  }, []);

  useEffect(() => { apiRef.current?.setTouch(touch); }, [touch]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const input = inputRef.current;
  const hearts = [];
  for (let i = 0; i < hud.max / 2; i++) {
    const v = clamp(hud.hp - i * 2, 0, 2);
    hearts.push(<span key={i} className={`heart h${v}`} />);
  }
  const fmtTime = (s) => `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s`;

  return (
    <GameShell title="Sword Quest" accent="#7dff8a">
      <canvas ref={canvasRef} />
      {phase !== 'menu' && (
        <>
          <div className="sq-top">
            <div className="sq-hearts">{hearts}</div>
            {hud.quest && (
              <div className={`sq-quest ${hud.quest.done ? 'done' : ''}`}>
                <small>{hud.quest.title}</small>
                <span>{hud.quest.text}</span>
              </div>
            )}
          </div>
          {hud.boss != null && (
            <div className="sq-boss">
              <span>Goblin King</span>
              <div><i style={{ width: `${hud.boss * 100}%` }} /></div>
            </div>
          )}
          {toast && <div className="sq-toast" key={toast.k}>{toast.m}</div>}
          {hud.prompt && !dialog && !touch && <div className="sq-prompt">Press <kbd>E</kbd> to talk to {hud.prompt}</div>}
          {dialog && (
            <button className="sq-dialog" onClick={() => apiRef.current.advance()}>
              <b>{dialog.name}</b>
              <span>{dialog.text}</span>
              <em>{dialog.last ? 'Close' : 'Next'} ▸</em>
            </button>
          )}
          {touch && phase === 'play' && !dialog && (
            <div className="touch">
              <div className="touch-side"><Joystick input={input} /></div>
              <div className="touch-side">
                {hud.prompt && <TouchButton input={input} name="talk" className="small">TALK</TouchButton>}
                {hud.boots && <TouchButton input={input} name="dash" className="small">DASH</TouchButton>}
                <TouchButton input={input} name="attack" className="big">⚔</TouchButton>
              </div>
            </div>
          )}
        </>
      )}
      {phase === 'menu' && (
        <Overlay>
          <h2>Sword Quest</h2>
          <p>Oakvale needs a hero. Explore the meadow, forest, hills and ruins, help the villagers, and defeat the Goblin King.</p>
          <div className="keys">
            <kbd>WASD / Arrows</kbd><span>Move</span>
            <kbd>Space / J</kbd><span>Swing sword</span>
            <kbd>E</kbd><span>Talk</span>
            <kbd>Shift / K</kbd><span>Dash (unlocked in a quest)</span>
          </div>
          <p>Follow the yellow arrow to your next goal. The village well heals you.</p>
          <button className="btn" onClick={() => { setPhase('play'); apiRef.current.start(); }}>Begin adventure</button>
        </Overlay>
      )}
      {phase === 'dead' && (
        <Overlay>
          <h2>You fainted…</h2>
          <p>You wake up in the village. You keep all your quest progress.</p>
          <button className="btn" onClick={() => { setPhase('play'); apiRef.current.respawn(); }}>Get up</button>
        </Overlay>
      )}
      {phase === 'won' && stats && (
        <Overlay>
          <h2>Oakvale is saved!</h2>
          <p>You finished all four quests and beat the Goblin King.</p>
          <div className="stat-row">
            <div className="stat"><b>{fmtTime(stats.time)}</b><span>Time</span></div>
            <div className="stat"><b>{stats.kills}</b><span>Monsters</span></div>
            <div className="stat"><b>{stats.deaths}</b><span>Faints</span></div>
          </div>
          <button className="btn" onClick={() => { setPhase('play'); apiRef.current.keepPlaying(); }}>Keep exploring</button>
        </Overlay>
      )}
    </GameShell>
  );
}
