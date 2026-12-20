// Cricket rules + match simulation. Pure logic, no rendering.
import { TEAMS } from './teams.js';

export const FORMATS = {
  t20: { key: 't20', name: 'T20', overs: 20, quickOvers: 5, multiInnings: false, powerplayFrac: 0.3, freeHit: true, aggression: 1.0, dotBias: 0, wicketBase: 0.035, light: 'night' },
  odi: { key: 'odi', name: 'ODI', overs: 50, quickOvers: 10, multiInnings: false, powerplayFrac: 0.2, freeHit: true, aggression: 0.35, dotBias: 0, wicketBase: 0.021, light: 'dusk' },
  test: { key: 'test', name: 'Test', overs: null, multiInnings: true, days: 5, oversPerDay: 90, quickDays: 4, quickOversPerDay: 25, quickWicketMult: 1.8, followOn: 200, quickFollowOn: 80, freeHit: false, aggression: 0, dotBias: 0.25, wicketBase: 0.022, light: 'day' },
};

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function createMatch({ user, opp, fmt, quick }) {
  const F = FORMATS[fmt];
  const maxOvers = F.multiInnings ? null : quick ? F.quickOvers : F.overs;
  return {
    F, quick,
    teams: [TEAMS[user], TEAMS[opp]],
    userTeam: 0,
    maxOvers,
    maxBowlerOvers: maxOvers ? Math.max(1, Math.ceil(maxOvers / 5)) : null,
    matchBallLimit: F.multiInnings ? (quick ? F.quickDays * F.quickOversPerDay : F.days * F.oversPerDay) * 6 : null,
    oversPerDay: F.multiInnings ? (quick ? F.quickOversPerDay : F.oversPerDay) : null,
    followOn: F.multiInnings ? (quick ? F.quickFollowOn : F.followOn) : null,
    innings: [],
    cur: -1,
    ballsInMatch: 0,
    result: null,
    followOnEnforced: false,
    toss: null,
  };
}

export function doToss(m, userWon, userChoice) {
  let choice;
  if (userWon) choice = userChoice;
  else choice = m.F.key === 't20' ? (Math.random() < 0.6 ? 'bowl' : 'bat') : Math.random() < 0.65 ? 'bat' : 'bowl';
  const winner = userWon ? 0 : 1;
  const batFirst = choice === 'bat' ? winner : 1 - winner;
  m.toss = { winner, choice, batFirst };
  return m.toss;
}

export function startInnings(m, bat) {
  const team = m.teams[bat];
  const inn = {
    bat, bowl: 1 - bat,
    runs: 0, wkts: 0, balls: 0, extras: 0,
    batters: team.players.map(() => ({ runs: 0, balls: 0, fours: 0, sixes: 0, out: null, batted: false })),
    bowlers: {},
    striker: 0, nonStriker: 1, nextIn: 2,
    bowler: null, lastOverBowler: null,
    thisOver: [], overRuns: 0,
    fow: [],
    freeHit: false,
    done: false, declared: false,
    partnership: { runs: 0, balls: 0 },
    target: null,
    followOn: false,
  };
  inn.batters[0].batted = inn.batters[1].batted = true;
  m.innings.push(inn);
  m.cur = m.innings.length - 1;
  // targets
  if (!m.F.multiInnings && m.cur === 1) inn.target = m.innings[0].runs + 1;
  if (m.F.multiInnings && m.cur === 3) {
    const tot = (t) => m.innings.filter((i) => i.bat === t).reduce((s, i) => s + i.runs, 0);
    inn.target = tot(1 - bat) - tot(bat) + 1;
  }
  return inn;
}

export const curInn = (m) => m.innings[m.cur];
export const oversStr = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
export const teamOf = (m, idx) => m.teams[idx];

export function eligibleBowlers(m, inn = curInn(m)) {
  const team = m.teams[inn.bowl];
  const list = [];
  team.players.forEach((p, i) => {
    if (!p.type || p.wk) return;
    if (i === inn.lastOverBowler) return;
    const bw = inn.bowlers[i];
    if (m.maxBowlerOvers && bw && bw.balls >= m.maxBowlerOvers * 6) return;
    list.push(i);
  });
  if (!list.length) team.players.forEach((p, i) => { if (!p.wk && i !== inn.lastOverBowler) list.push(i); });
  return list;
}

export function aiPickBowler(m, inn = curInn(m)) {
  const team = m.teams[inn.bowl];
  const overNo = Math.floor(inn.balls / 6);
  const phaseEarly = m.maxOvers ? overNo < m.maxOvers * 0.3 : inn.balls < 60;
  let best = null, bestScore = -1e9;
  for (const i of eligibleBowlers(m, inn)) {
    const p = team.players[i];
    const bw = inn.bowlers[i] || { balls: 0 };
    let s = p.bowl + Math.random() * 14;
    if (phaseEarly && p.type === 'pace') s += 10;
    if (!phaseEarly && p.type === 'spin' && m.F.key !== 't20') s += 6;
    if (m.maxBowlerOvers) {
      const left = m.maxBowlerOvers * 6 - bw.balls;
      const oversLeft = m.maxOvers * 6 - inn.balls;
      if (left > oversLeft * 0.35) s += 8; // make sure the frontline bowlers get their quota
    } else {
      s -= (bw.spell || 0) * 6; // tired after a long spell
    }
    if (s > bestScore) { bestScore = s; best = i; }
  }
  return best;
}

export function setBowler(m, idx) {
  const inn = curInn(m);
  inn.bowler = idx;
  if (!inn.bowlers[idx]) inn.bowlers[idx] = { balls: 0, runs: 0, wkts: 0, maidens: 0, spell: 0 };
  for (const [k, b] of Object.entries(inn.bowlers)) if (+k !== idx && +k !== inn.lastOverBowler) b.spell = Math.max(0, (b.spell || 0) - 1);
}

export function phase(m, inn = curInn(m)) {
  if (!m.maxOvers) return inn.balls < 60 ? 'new ball' : 'middle';
  const o = inn.balls / 6;
  if (o < m.maxOvers * m.F.powerplayFrac) return 'powerplay';
  if (o >= m.maxOvers * 0.8) return 'death';
  return 'middle';
}

// ---------------- fielding ----------------
const FIELDS = {
  attack: [['1st slip', -168, 13], ['2nd slip', -160, 14], ['Gully', -135, 16], ['Point', -95, 22], ['Cover', -55, 24], ['Mid-off', -15, 26], ['Mid-on', 15, 26], ['Square leg', 95, 22], ['Fine leg', 160, 55]],
  powerplay: [['Slip', -165, 13], ['Point', -95, 24], ['Cover', -50, 25], ['Mid-off', -15, 26], ['Mid-on', 15, 26], ['Midwicket', 55, 25], ['Square leg', 95, 24], ['Fine leg', 155, 56], ['Third man', -150, 56]],
  middle: [['Slip', -165, 13], ['Point', -95, 24], ['Cover', -50, 25], ['Mid-off', -12, 26], ['Mid-on', 12, 26], ['Midwicket', 55, 25], ['Deep square leg', 95, 58], ['Long on', 25, 62], ['Third man', -150, 58]],
  death: [['Short third', -145, 26], ['Point', -100, 24], ['Deep cover', -55, 60], ['Long off', -20, 62], ['Long on', 20, 62], ['Deep midwicket', 55, 60], ['Deep square leg', 95, 58], ['Fine leg', 155, 58], ['Cover', -45, 24]],
};
export function fieldSetting(m) {
  const ph = phase(m);
  if (m.F.multiInnings) return FIELDS[ph === 'new ball' ? 'attack' : 'middle'].map(([name, a, r]) => ({ name, a, r }));
  return FIELDS[ph === 'powerplay' ? 'powerplay' : ph === 'death' ? 'death' : 'middle'].map(([name, a, r]) => ({ name, a, r }));
}

// ---------------- applying a ball ----------------
function ballSymbol(o) {
  if (o.wicket && !(o.freeHitSaved)) return 'W';
  if (o.extra === 'wd') return o.runs ? `${o.runs + 1}wd` : 'wd';
  if (o.extra === 'nb') return o.runs ? `${o.runs}nb` : 'nb';
  if (o.extra === 'lb' || o.extra === 'b') return `${o.runs}${o.extra}`;
  return o.runs === 0 ? '•' : String(o.runs);
}

export function applyBall(m, o) {
  const inn = curInn(m);
  const ev = { overEnd: false, inningsEnd: false, matchEnd: false, milestone: null, wicketText: null, freeHitNext: false };
  const bw = inn.bowlers[inn.bowler];
  const st = inn.batters[inn.striker];
  const legal = o.extra !== 'wd' && o.extra !== 'nb';

  if (o.wicket && inn.freeHit && o.wicket.type !== 'run out') { o.wicket = null; o.freeHitSaved = true; ev.freeHitSaved = true; }

  const before = st.runs;
  if (o.extra === 'wd') { inn.runs += 1 + o.runs; inn.extras += 1 + o.runs; bw.runs += 1 + o.runs; }
  else if (o.extra === 'nb') { inn.runs += 1 + o.runs; inn.extras += 1; bw.runs += 1 + o.runs; st.runs += o.runs; st.balls++; }
  else if (o.extra === 'lb' || o.extra === 'b') { inn.runs += o.runs; inn.extras += o.runs; st.balls++; }
  else { inn.runs += o.runs; st.runs += o.runs; st.balls++; bw.runs += o.runs; }
  if (!o.extra || o.extra === 'nb') { if (o.runs === 4 && o.boundary) st.fours++; if (o.runs === 6) st.sixes++; }
  inn.overRuns += o.extra === 'lb' || o.extra === 'b' ? 0 : o.runs + (o.extra ? 1 : 0);
  inn.partnership.runs += o.runs + (o.extra === 'wd' || o.extra === 'nb' ? 1 : 0);
  if (legal) { inn.balls++; bw.balls++; inn.partnership.balls++; m.ballsInMatch++; }
  inn.thisOver.push(ballSymbol(o));

  if (before < 50 && st.runs >= 50 && st.runs < 100) ev.milestone = { who: inn.striker, n: 50 };
  if (before < 100 && st.runs >= 100) ev.milestone = { who: inn.striker, n: 100 };

  // strike rotation for completed runs
  if (o.runs % 2 === 1) [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];

  if (o.wicket) {
    const team = m.teams[inn.bat], fteam = m.teams[inn.bowl];
    const outIdx = o.wicket.type === 'run out' && o.wicket.nonStriker ? inn.nonStriker : (o.runs % 2 === 1 ? inn.nonStriker : inn.striker);
    const bName = fteam.players[inn.bowler].name;
    const fName = o.wicket.fielder != null ? fteam.players[o.wicket.fielder].name : '';
    let desc = '';
    switch (o.wicket.type) {
      case 'bowled': desc = `b ${bName}`; break;
      case 'lbw': desc = `lbw b ${bName}`; break;
      case 'caught': desc = fName === bName ? `c & b ${bName}` : `c ${fName} b ${bName}`; break;
      case 'stumped': desc = `st ${fName} b ${bName}`; break;
      case 'run out': desc = `run out (${fName})`; break;
      default: desc = `b ${bName}`;
    }
    inn.batters[outIdx].out = desc;
    inn.wkts++;
    if (o.wicket.type !== 'run out') bw.wkts++;
    inn.fow.push({ runs: inn.runs, wkts: inn.wkts, balls: inn.balls, who: outIdx });
    inn.partnership = { runs: 0, balls: 0 };
    ev.wicketText = `${team.players[outIdx].name} ${desc}`;
    ev.outIdx = outIdx;
    if (inn.wkts < 10 && inn.nextIn < 11) {
      inn.batters[inn.nextIn].batted = true;
      if (outIdx === inn.striker) inn.striker = inn.nextIn; else inn.nonStriker = inn.nextIn;
      inn.nextIn++;
    }
  }

  if (o.extra === 'nb' && m.F.freeHit) { inn.freeHit = true; ev.freeHitNext = true; }
  else if (legal) inn.freeHit = false;

  // over complete
  if (legal && inn.balls % 6 === 0) {
    ev.overEnd = true;
    if (inn.overRuns === 0) bw.maidens++;
    bw.spell = (bw.spell || 0) + 1;
    inn.overRuns = 0;
    [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
    inn.lastOverBowler = inn.bowler;
    inn.bowler = null;
    inn.lastOver = inn.thisOver;
    inn.thisOver = [];
  }

  // innings / match end
  if (inn.wkts >= 10) endInnings(m, ev);
  else if (m.maxOvers && inn.balls >= m.maxOvers * 6) endInnings(m, ev);
  else if (inn.target && inn.runs >= inn.target) endInnings(m, ev);
  else if (m.matchBallLimit && m.ballsInMatch >= m.matchBallLimit) { inn.done = true; ev.inningsEnd = true; finish(m, 'draw'); ev.matchEnd = true; }
  if (m.result) ev.matchEnd = true;
  return ev;
}

function endInnings(m, ev) {
  const inn = curInn(m);
  inn.done = true;
  ev.inningsEnd = true;
  decideNext(m);
  if (m.result) ev.matchEnd = true;
}

export function declare(m) {
  const inn = curInn(m);
  if (!m.F.multiInnings || inn.done) return null;
  inn.declared = true;
  const ev = { inningsEnd: true, matchEnd: false };
  endInnings(m, ev);
  return ev;
}

const total = (m, team) => m.innings.filter((i) => i.bat === team).reduce((s, i) => s + i.runs, 0);

function decideNext(m) {
  const n = m.innings.length;
  const inn = curInn(m);
  if (!m.F.multiInnings) {
    if (n === 1) { m.pendingNext = { bat: inn.bowl }; return; }
    const a = m.innings[0], b = m.innings[1];
    if (b.runs >= b.target) finish(m, 'win', b.bat, `${m.teams[b.bat].name} won by ${10 - b.wkts} wicket${10 - b.wkts === 1 ? '' : 's'}`);
    else if (b.runs === a.runs) finish(m, 'tie', null, 'Match tied');
    else finish(m, 'win', a.bat, `${m.teams[a.bat].name} won by ${a.runs - b.runs} run${a.runs - b.runs === 1 ? '' : 's'}`);
    return;
  }
  // Test match
  if (n === 1) { m.pendingNext = { bat: inn.bowl }; return; }
  if (n === 2) {
    const lead = m.innings[0].runs - m.innings[1].runs;
    if (lead >= m.followOn) {
      m.followOnEnforced = true;
      m.pendingNext = { bat: m.innings[1].bat, followOn: true };
    } else m.pendingNext = { bat: m.innings[0].bat };
    return;
  }
  if (n === 3) {
    const t3 = inn.bat, other = 1 - t3;
    if (total(m, t3) < total(m, other)) {
      const margin = total(m, other) - total(m, t3);
      finish(m, 'win', other, `${m.teams[other].name} won by an innings and ${margin} run${margin === 1 ? '' : 's'}`);
      return;
    }
    m.pendingNext = { bat: other };
    return;
  }
  // 4th innings
  const t4 = inn.bat, other = 1 - t4;
  if (inn.runs >= inn.target) finish(m, 'win', t4, `${m.teams[t4].name} won by ${10 - inn.wkts} wicket${10 - inn.wkts === 1 ? '' : 's'}`);
  else if (inn.wkts >= 10) {
    const margin = inn.target - 1 - inn.runs;
    if (margin === 0) finish(m, 'tie', null, 'Match tied');
    else finish(m, 'win', other, `${m.teams[other].name} won by ${margin} run${margin === 1 ? '' : 's'}`);
  } else finish(m, 'draw');
}

function finish(m, kind, winner = null, text = null) {
  if (m.result) return;
  m.pendingNext = null;
  m.result = { kind, winner, text: text || (kind === 'draw' ? 'Match drawn' : 'Match tied') };
}

export function nextInnings(m) {
  if (!m.pendingNext || m.result) return null;
  const { bat, followOn } = m.pendingNext;
  m.pendingNext = null;
  const inn = startInnings(m, bat);
  inn.followOn = !!followOn;
  return inn;
}

// Test: day / session info
export function dayInfo(m) {
  if (!m.F.multiInnings) return null;
  const perDay = m.oversPerDay * 6;
  const day = Math.min(m.matchBallLimit / perDay, Math.floor(m.ballsInMatch / perDay) + 1);
  const left = m.matchBallLimit - m.ballsInMatch;
  return { day, oversLeftInMatch: Math.floor(left / 6) };
}

// ---------------- AI ball outcome ----------------
// quality: 0..1 how good the delivery was (1 = unplayable)
export function aiOutcome(m, { quality = null } = {}) {
  const inn = curInn(m);
  const bt = m.teams[inn.bat].players[inn.striker];
  const bl = m.teams[inn.bowl].players[inn.bowler];
  const F = m.F;
  const q = quality ?? Math.min(1, Math.max(0, rand(0.2, 0.8) + (bl.bowl - 75) / 120));
  const skill = (bt.bat - bl.bowl * (0.75 + q * 0.4)) / 100;
  let aggr = F.aggression;
  const ph = phase(m, inn);
  if (ph === 'death') aggr += 0.35;
  if (ph === 'powerplay') aggr += 0.15;
  if (inn.target && m.maxOvers) {
    const ballsLeft = m.maxOvers * 6 - inn.balls, need = inn.target - inn.runs;
    const rrr = need / Math.max(1, ballsLeft) * 6;
    const rr = inn.balls ? inn.runs / inn.balls * 6 : 6;
    aggr += Math.max(-0.2, Math.min(0.6, (rrr - rr) * 0.06));
  }
  if (F.multiInnings && inn.target && inn.target - inn.runs < 60) aggr += 0.2;
  if (inn.wkts >= 7) aggr += F.multiInnings ? 0.1 : 0.2;
  if (inn.freeHit) aggr += 0.8;

  // extras
  const wideP = (bl.type === 'spin' ? 0.012 : 0.026) * (1.5 - (quality ?? 0.6)) * (F.multiInnings ? 0.5 : 1);
  const r0 = Math.random();
  if (r0 < wideP) return { runs: Math.random() < 0.08 ? 4 : 0, extra: 'wd', wicket: null, boundary: false, kind: 'wide' };
  if (r0 < wideP + 0.006 * (1.4 - q)) return { runs: weightedRuns(aggr, skill, q, F), extra: 'nb', wicket: null, boundary: false, kind: 'noball' };
  if (r0 < wideP + 0.006 + 0.01) return { runs: Math.random() < 0.8 ? 1 : 4, extra: Math.random() < 0.6 ? 'lb' : 'b', wicket: null, boundary: false, kind: 'byes' };

  const pW = F.wicketBase * (m.quick && F.quickWicketMult ? F.quickWicketMult : 1) * (1 + aggr * 0.4) * (1 - skill * 1.3) * (0.6 + q * 0.9);
  if (!inn.freeHit && Math.random() < pW) {
    const r = Math.random();
    let type = r < 0.55 ? 'caught' : r < 0.75 ? 'bowled' : r < 0.9 ? 'lbw' : r < 0.95 ? 'run out' : (bl.type === 'spin' ? 'stumped' : 'caught');
    return { runs: 0, extra: null, wicket: { type, fielder: pickFielder(m, inn, type) }, boundary: false, kind: 'wicket' };
  }
  const runs = weightedRuns(aggr, skill, q, F);
  return { runs, extra: null, wicket: null, boundary: runs === 4 || runs === 6, kind: 'runs' };
}

function weightedRuns(aggr, skill, q, F) {
  const w = [
    [0, Math.max(0.05, 0.45 - aggr * 0.15 + q * 0.15 - skill * 0.1 + F.dotBias)],
    [1, 0.3],
    [2, 0.07 + aggr * 0.02],
    [3, 0.01],
    [4, Math.max(0.01, 0.09 + aggr * 0.07 + skill * 0.08 - q * 0.05)],
    [6, Math.max(0.003, 0.015 + aggr * 0.06 + skill * 0.05 - q * 0.03)],
  ];
  const sum = w.reduce((s, x) => s + x[1], 0);
  let r = Math.random() * sum;
  for (const [v, p] of w) { r -= p; if (r <= 0) return v; }
  return 0;
}

export function pickFielder(m, inn, type) {
  const team = m.teams[inn.bowl];
  const wk = team.players.findIndex((p) => p.wk);
  if (type === 'stumped') return wk;
  if (type === 'bowled' || type === 'lbw') return null;
  if (type === 'caught' && Math.random() < 0.3) return wk;
  if (type === 'caught' && Math.random() < 0.08) return inn.bowler;
  const others = team.players.map((_, i) => i).filter((i) => i !== inn.bowler && i !== wk);
  return pick(others);
}

// ---------------- the user's shot ----------------
// timing: seconds early (<0) / late (>0); null = no shot
// shot: 'defend' | 'ground' | 'loft'; dir: -1 off side, 0 straight, 1 leg side
// ball: { x (line at the batter, -off / +leg), length: 'yorker'|'full'|'good'|'short', stumps: bool }
export function resolveShot(m, { timing, shot, dir, ball, fielders, skillBonus = 0 }) {
  const inn = curInn(m);
  const bt = m.teams[inn.bat].players[inn.striker];
  const bl = m.teams[inn.bowl].players[inn.bowler];
  const abs = timing == null ? 9 : Math.abs(timing);
  const tq = abs < 0.045 ? 1 : abs < 0.09 ? 0.82 : abs < 0.15 ? 0.58 : abs < 0.22 ? 0.3 : 0;
  const timingLabel = timing == null ? 'leave' : tq === 1 ? 'Perfect' : tq >= 0.8 ? 'Good' : tq >= 0.55 ? (timing < 0 ? 'Early' : 'Late') : tq > 0 ? (timing < 0 ? 'Very early' : 'Very late') : 'Missed';
  const mk = (runs, extra = {}) => ({ runs, extra: null, wicket: null, boundary: false, ...extra });

  // no contact
  if (timing == null || tq === 0) {
    if (ball.stumps) {
      const type = timing == null ? (Math.random() < 0.7 ? 'bowled' : 'lbw') : (Math.random() < 0.6 ? 'bowled' : 'lbw');
      return { out: mk(0, { wicket: { type, fielder: null } }), vis: { kind: type === 'bowled' ? 'bowled' : 'pad' }, timingLabel };
    }
    if (timing != null && Math.abs(ball.x) < 0.5 && abs < 0.3 && Math.random() < 0.3) {
      const wk = m.teams[inn.bowl].players.findIndex((p) => p.wk);
      if (Math.random() < 0.55) return { out: mk(0, { wicket: { type: 'caught', fielder: wk } }), vis: { kind: 'edge-caught' }, timingLabel: 'Edged' };
      const r = Math.random() < 0.4 ? 4 : 1;
      return { out: mk(r, { boundary: r === 4 }), vis: { kind: 'ground', theta: -158 + rand(-8, 8), dist: r === 4 ? 70 : 40 }, timingLabel: 'Edged' };
    }
    if (timing == null && Math.random() < 0.015) return { out: mk(1, { extra: 'b' }), vis: { kind: 'bye' }, timingLabel: 'Left alone' };
    return { out: mk(0), vis: { kind: timing == null ? 'leave' : 'beaten' }, timingLabel };
  }

  // suitability of the shot to the delivery
  let suit = 1;
  if (dir === -1) suit += ball.x < -0.05 ? 0.1 : ball.x > 0.15 ? -0.35 : 0;
  if (dir === 1) suit += ball.x > 0 ? 0.1 : ball.x < -0.3 ? -0.35 : 0;
  if (dir === 0) suit += Math.abs(ball.x) < 0.22 && ball.length !== 'short' ? 0.06 : -0.12;
  if (ball.length === 'short') suit += dir === 1 || (dir === -1 && ball.x < -0.25) ? 0.1 : -0.2;
  if (ball.length === 'yorker') suit += shot === 'loft' ? -0.35 : shot === 'ground' ? -0.12 : 0.05;
  if (ball.length === 'full' && shot === 'loft') suit += 0.08;
  const q = Math.max(0, tq * suit * (0.72 + bt.bat / 100 * 0.38 + skillBonus) * (1.08 - bl.bowl / 100 * 0.18) * rand(0.9, 1.1));

  // angle: off side negative, leg side positive; timing pushes it squarer/finer
  const late = timing > 0 ? Math.min(1, timing / 0.15) : 0, early = timing < 0 ? Math.min(1, -timing / 0.15) : 0;
  let theta = dir === -1 ? -30 - late * 60 - (ball.length === 'short' ? 45 : 0) : dir === 1 ? 35 + late * 55 + (ball.length === 'short' ? 40 : 0) : (early * 30 - late * 25);
  theta += rand(-14, 14);

  const wkIdx = m.teams[inn.bowl].players.findIndex((p) => p.wk);
  const fpos = fielders.map((f, i) => ({ ...f, i, x: Math.sin(f.a * Math.PI / 180) * f.r, z: Math.cos(f.a * Math.PI / 180) * f.r }));
  const nearestTo = (x, z) => {
    let best = null, bd = 1e9;
    for (const f of fpos) { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } }
    return { f: best, d: bd };
  };
  const fielderPlayer = (fi) => {
    // map field slot -> a real player who isn't the bowler or keeper
    const others = m.teams[inn.bowl].players.map((_, i) => i).filter((i) => i !== inn.bowler && i !== wkIdx);
    return others[fi % others.length];
  };

  if (shot === 'defend') {
    if (q > 0.32) {
      if (Math.random() < 0.18 && !ball.stumps) return { out: mk(1), vis: { kind: 'ground', theta: theta * 0.6, dist: 14 }, timingLabel };
      return { out: mk(0), vis: { kind: 'block' }, timingLabel };
    }
    if (ball.x < 0 && Math.random() < 0.4) return { out: mk(0, { wicket: { type: 'caught', fielder: wkIdx } }), vis: { kind: 'edge-caught' }, timingLabel: 'Edged' };
    return { out: mk(0), vis: { kind: 'block' }, timingLabel };
  }

  const rad = theta * Math.PI / 180;
  const boundary = 64;
  if (shot === 'ground') {
    if (q < 0.33 && ball.x < 0.1) {
      if (Math.random() < 0.38) return { out: mk(0, { wicket: { type: 'caught', fielder: Math.random() < 0.6 ? wkIdx : fielderPlayer(0) } }), vis: { kind: 'edge-caught' }, timingLabel: 'Edged' };
      const r = Math.random() < 0.35 ? 4 : Math.random() < 0.5 ? 1 : 0;
      return { out: mk(r, { boundary: r === 4 }), vis: { kind: 'ground', theta: -155 + rand(-10, 10), dist: r === 4 ? 70 : 30 }, timingLabel: 'Edged' };
    }
    const dist = 8 + q * 74 + rand(-10, 10);
    const ex = Math.sin(rad) * dist, ez = Math.cos(rad) * dist;
    // can a fielder cut it off on the way? (well-timed shots beat all but the best-placed fielder)
    let cut = null;
    for (const f of fpos) {
      const along = f.x * Math.sin(rad) + f.z * Math.cos(rad);
      if (along < 4 || along > Math.min(dist, boundary) + 3) continue;
      const perp = Math.abs(f.x * Math.cos(rad) - f.z * Math.sin(rad));
      if (perp < (q > 0.85 ? 2.2 : 3 + along * 0.06)) { cut = { f, along }; break; }
    }
    if (cut) {
      const r = cut.along > 45 ? (Math.random() < 0.5 ? 2 : 1) : cut.along > 30 ? 1 : 0;
      return { out: mk(r), vis: { kind: 'ground', theta, dist: Math.min(dist, cut.along), fielder: cut.f.i }, timingLabel };
    }
    if (dist >= boundary) return { out: mk(4, { boundary: true }), vis: { kind: 'ground', theta, dist: 70 }, timingLabel };
    const { d } = nearestTo(ex, ez);
    const tRun = d / 7 + dist / 28 + 0.6;
    const runs = Math.max(dist > 18 ? 1 : 0, Math.min(3, Math.floor(tRun / 2.7)));
    if (runs >= 1 && Math.random() < 0.012 * runs) {
      return { out: mk(runs - 1, { wicket: { type: 'run out', fielder: fielderPlayer(nearestTo(ex, ez).f.i) } }), vis: { kind: 'ground', theta, dist }, timingLabel };
    }
    return { out: mk(runs), vis: { kind: 'ground', theta, dist }, timingLabel };
  }

  // lofted
  if (q < 0.4) {
    const dist = 12 + q * 50;
    const ex = Math.sin(rad) * dist, ez = Math.cos(rad) * dist;
    const { f, d } = nearestTo(ex, ez);
    if (d < 16 && Math.random() < 0.72) return { out: mk(0, { wicket: { type: 'caught', fielder: fielderPlayer(f.i) } }), vis: { kind: 'air', theta, dist, caught: f.i }, timingLabel: 'Skied' };
    return { out: mk(Math.random() < 0.5 ? 1 : 2), vis: { kind: 'air', theta, dist }, timingLabel };
  }
  const mis = q > 0.8 && Math.random() < 0.07 ? 0.65 : 1;
  const dist = 25 + q * mis * 76 + rand(-12, 12);
  if (dist > 72) return { out: mk(6, { boundary: true }), vis: { kind: 'air', theta, dist: Math.min(dist, 110), six: true }, timingLabel: q > 0.95 ? 'Perfect' : timingLabel };
  const ex = Math.sin(rad) * dist, ez = Math.cos(rad) * dist;
  const { f, d } = nearestTo(ex, ez);
  const reach = f.r > 40 ? 9 : 5;
  if (d < reach && Math.random() < 0.85 - q * 0.4) {
    return { out: mk(0, { wicket: { type: 'caught', fielder: fielderPlayer(f.i) } }), vis: { kind: 'air', theta, dist, caught: f.i }, timingLabel };
  }
  if (dist > 62) return { out: mk(4, { boundary: true }), vis: { kind: 'air', theta, dist: 63, bounceOver: true }, timingLabel };
  return { out: mk(dist > 40 ? 2 : 1), vis: { kind: 'air', theta, dist }, timingLabel };
}

// Build visuals for an AI-decided outcome so the 3D scene can play it.
export function visForOutcome(o, fielders) {
  if (o.extra === 'wd') return { kind: 'wide' };
  if (o.wicket) {
    const t = o.wicket.type;
    if (t === 'bowled') return { kind: 'bowled' };
    if (t === 'lbw') return { kind: 'pad' };
    if (t === 'stumped') return { kind: 'stumped' };
    if (t === 'run out') return { kind: 'ground', theta: rand(-60, 60), dist: rand(18, 30), runout: true };
    if (Math.random() < 0.35) return { kind: 'edge-caught' };
    const fi = Math.floor(Math.random() * fielders.length);
    const f = fielders[fi];
    return { kind: 'air', theta: f.a + rand(-3, 3), dist: f.r + rand(-1, 1), caught: fi };
  }
  const gapTheta = () => {
    for (let k = 0; k < 20; k++) {
      const a = rand(-150, 150);
      if (fielders.every((f) => Math.abs(f.a - a) > 14)) return a;
    }
    return rand(-150, 150);
  };
  if (o.extra === 'lb' || o.extra === 'b') return { kind: 'ground', theta: rand(140, 170) * (Math.random() < 0.5 ? 1 : -1), dist: o.runs === 4 ? 70 : 30 };
  if (o.runs === 6) return { kind: 'air', theta: rand(-70, 70), dist: rand(78, 105), six: true };
  if (o.runs === 4) return { kind: Math.random() < 0.8 ? 'ground' : 'air', theta: gapTheta(), dist: 70, bounceOver: true };
  if (o.runs === 0) return { kind: Math.random() < 0.5 ? 'block' : Math.random() < 0.6 ? 'beaten' : 'leave' };
  return { kind: 'ground', theta: gapTheta(), dist: o.runs === 1 ? rand(15, 30) : o.runs === 2 ? rand(35, 50) : rand(50, 60) };
}

// ---------------- commentary ----------------
const C = {
  dot: ['Solid defence.', 'Played back to the bowler.', 'Good tight line, no run.', 'Left alone outside off.', 'Beaten! Lovely delivery.', 'Dot ball, the pressure builds.'],
  one: ['Worked away for a single.', 'Pushed into the gap, they take one.', 'Quick single, good running.', 'Nudged off the pads for one.'],
  two: ['Placed into the gap, they come back for two.', 'Good running, two runs.', 'Driven well, they hurry back for the second.'],
  three: ['Superb running, three taken!', 'Chased down just inside the rope, three runs.'],
  four: ['FOUR! Cracking shot!', 'FOUR! Raced away to the boundary!', 'FOUR! That was timed to perfection!', 'FOUR! Nobody was stopping that!', 'FOUR! Pierced the gap beautifully!'],
  six: ['SIX! That is huge!', 'SIX! Into the stands!', 'SIX! What a strike, out of the ground!', 'SIX! Sends it soaring into the crowd!', 'SIX! Massive hit!'],
  bowled: ['BOWLED HIM! The stumps are rattled!', 'BOWLED! Straight through the gate!', 'Timber! Clean bowled!'],
  lbw: ['That looks plumb... OUT, LBW!', 'Huge appeal... and the finger goes up! LBW!'],
  caught: ['CAUGHT! Straight to the fielder!', 'Up in the air... and TAKEN!', 'CAUGHT! What a catch!', 'Edged and caught! Big wicket!'],
  stumped: ['STUMPED! Lightning-quick work by the keeper!'],
  runout: ['RUN OUT! Direct hit, he is well short!', 'Mix-up in the middle... RUN OUT!'],
  wide: ['Wide ball, too far down the leg side.', 'Called wide, that one drifted away.'],
  noball: ['No-ball! Overstepped.', 'No-ball, and that means a free hit!'],
  byes: ['Byes taken, the keeper could not collect.', 'Off the pads, they scamper through for leg byes.'],
};
export function commentary(m, o, ev, names) {
  const { bat, bowl } = names;
  let line;
  if (o.wicket) {
    const t = o.wicket.type;
    line = `${pick(t === 'bowled' ? C.bowled : t === 'lbw' ? C.lbw : t === 'stumped' ? C.stumped : t === 'run out' ? C.runout : C.caught)} ${bat} has to go.`;
  } else if (o.extra === 'wd') line = pick(C.wide);
  else if (o.extra === 'nb') line = pick(C.noball);
  else if (o.extra) line = pick(C.byes);
  else if (o.runs === 6) line = `${pick(C.six)} ${bat} clears the rope.`;
  else if (o.runs === 4) line = `${pick(C.four)} ${bat}.`;
  else if (o.runs === 3) line = pick(C.three);
  else if (o.runs === 2) line = pick(C.two);
  else if (o.runs === 1) line = pick(C.one);
  else line = `${bowl} to ${bat}. ${pick(C.dot)}`;
  if (ev.freeHitSaved) line = 'Free hit, so he survives! ' + line;
  if (ev.milestone) line += ` That brings up ${ev.milestone.n === 100 ? 'a magnificent hundred' : 'a fine fifty'} for ${bat}!`;
  return line;
}
export function speakable(o) {
  return !!(o.wicket || o.runs >= 4 || o.extra === 'nb');
}
