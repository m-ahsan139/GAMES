import { useEffect, useRef, useState } from 'react';
import GameShell, { Overlay } from '../components/GameShell.jsx';
import { TEAMS, TEAM_ORDER, GROUNDS } from './cricket/teams.js';

const FORMAT_INFO = {
  t20: { name: 'T20', full: '20 overs a side', quick: '5 overs a side', light: 'Under floodlights' },
  odi: { name: 'ODI', full: '50 overs a side', quick: '10 overs a side', light: 'Day-night, at dusk' },
  test: { name: 'Test', full: '5 days, 2 innings each', quick: '4 short days, 2 innings each', light: 'Day match, red ball, whites' },
};

function Badge({ code, size = 44 }) {
  const t = TEAMS[code];
  return (
    <span className="ck-badge" style={{ width: size, height: size, background: `linear-gradient(135deg, ${t.colors.kit} 55%, ${t.colors.trim} 55%)`, fontSize: size * 0.3 }}>
      {code}
    </span>
  );
}

function Rules() {
  return (
    <div className="ck-rules">
      <h3>Formats</h3>
      <p><b>T20</b>: 20 overs per side; each bowler bowls at most 4 overs. Only 2 fielders may stand outside the 30-yard circle in the first 6 overs (the powerplay). The match is played at night under floodlights with a white ball.</p>
      <p><b>ODI</b>: 50 overs per side; each bowler bowls at most 10 overs. The powerplay covers the first 10 overs. It's a day-night match with a white ball.</p>
      <p><b>Test</b>: each side bats twice and there's no over limit. Players wear whites and use a red ball. A side that trails by 200 or more after the first innings must <b>follow on</b> (bat again straight away). You can <b>declare</b> while batting. If time runs out before a result, the match is a <b>draw</b>. The Quick Test has shorter days and a follow-on margin of 80.</p>
      <h3>Scoring and dismissals</h3>
      <p>Hit the ball along the ground over the rope for <b>4</b>, or over the rope without it bouncing for <b>6</b>. The batters run the other runs automatically when the ball goes into a gap.</p>
      <p>A batter is out <b>bowled</b> if the ball hits the stumps, <b>caught</b> if a fielder catches the ball before it bounces, and <b>LBW</b> if the ball would have hit the stumps but hit the pads. A batter can also be <b>run out</b>, or <b>stumped</b> by the keeper when beaten against spin.</p>
      <p>A <b>wide</b> or <b>no-ball</b> adds 1 run and must be bowled again. In T20 and ODI, the ball after a no-ball is a <b>free hit</b>, which means the batter can only be run out.</p>
      <p>Each over is 6 legal balls. The batters change ends after each over and after any odd number of runs. The innings ends after 10 wickets, when the overs run out, or when the target is reached.</p>
    </div>
  );
}

function Controls({ touch }) {
  return (
    <div className="ck-rules">
      <h3>Batting</h3>
      {touch ? (
        <p>Choose a direction (<b>OFF</b>, <b>STRAIGHT</b> or <b>LEG</b>), then tap <b>DRIVE</b>, <b>LOFT</b> or <b>DEFEND</b> just before the ball reaches you.</p>
      ) : (
        <p>You watch from the bowler’s end. Hold <kbd>←</kbd> for the off side or <kbd>→</kbd> for the leg side, or neither for straight. Then press <kbd>Space</kbd> to drive along the ground, <kbd>↑</kbd> to loft it in the air, or <kbd>↓</kbd> to defend. Press just before the ball reaches the bat.</p>
      )}
      <p>The white ring shows where the ball bounced. A full ball (near your feet) suits drives, a short ball (bouncing early) suits pulls to the leg side, and a ball wide outside off suits off-side shots. Lofted shots score 6s but can be caught, and yorkers are very hard to loft. Leave a ball that's going wide and it's just a dot ball, but leave one that's hitting the stumps and you're out.</p>
      <h3>Bowling</h3>
      <p>Pick a delivery: Good length, Yorker, Bouncer or Slower ball for pace bowlers, or Stock, Flighted, Quicker or Arm ball for spinners. Move the yellow target on the pitch with {touch ? 'your finger' : <><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> or the mouse</>}. Press <b>BOWL</b> {touch ? '' : <>(or <kbd>Space</kbd>)</>} and press again when the needle is in the green. A bad release means less accuracy, or even a no-ball.</p>
      <p>At the start of every over you choose your bowler. Each bowler's over limit (4 in T20s, 10 in ODIs) is enforced.</p>
      <h3>Saving time</h3>
      <p><b>Sim over</b> and <b>Sim innings</b> let the computer play quickly for you. During a long Test you can also <b>Declare</b>.</p>
    </div>
  );
}

function Scorecard({ card }) {
  if (!card) return null;
  return (
    <div className="ck-card">
      {card.innings.map((inn, k) => (
        <div key={k} className="ck-inn">
          <div className="ck-inn-head">
            <Badge code={inn.code} size={28} />
            <b>{inn.team}{inn.followOn ? ' (f/o)' : ''}</b>
            <span>{inn.runs}/{inn.wkts}{inn.declared ? 'd' : ''} ({inn.overs} ov)</span>
          </div>
          <table>
            <tbody>
              {inn.batters.map((b) => (
                <tr key={b.name}>
                  <td>{b.name}</td>
                  <td className="ck-dim">{b.out || 'not out'}</td>
                  <td className="ck-num"><b>{b.runs}</b></td>
                  <td className="ck-num ck-dim">{b.balls}</td>
                </tr>
              ))}
              <tr><td>Extras</td><td /><td className="ck-num">{inn.extras}</td><td /></tr>
            </tbody>
          </table>
          <table className="ck-bowl">
            <tbody>
              {inn.bowlers.map((b) => (
                <tr key={b.name}><td>{b.name}</td><td className="ck-num">{b.overs}</td><td className="ck-num">{b.maidens}</td><td className="ck-num">{b.runs}</td><td className="ck-num"><b>{b.wkts}</b></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export default function Cricket() {
  const hostRef = useRef(null);
  const sceneRef = useRef(null);
  const meterRef = useRef(null);
  const meterState = useRef({ on: false, t0: 0 });
  const [phase, setPhase] = useState('loading'); // loading | menu | setup | toss | match | error
  const [panel, setPanel] = useState(null); // 'rules' | 'controls' | 'card'
  const [cfg, setCfg] = useState({ user: 'PAK', opp: 'IND', fmt: 't20', quick: true });
  const [toss, setToss] = useState(null);
  const [hud, setHud] = useState(null);
  const [pickList, setPickList] = useState(null);
  const [brk, setBrk] = useState(null);
  const [result, setResult] = useState(null);
  const [toast, setToast] = useState(null);
  const [timing, setTiming] = useState(null);
  const [dir, setDir] = useState(0);
  const [meterOn, setMeterOn] = useState(false);
  const [card, setCard] = useState(null);
  const touch = sceneRef.current?.isTouch;

  useEffect(() => {
    let sc = null, cancelled = false;
    const id = setTimeout(async () => {
      try {
        const { createCricketScene } = await import('./cricket/scene3d.js');
        if (cancelled) return;
        sc = createCricketScene(hostRef.current, {
          onState: (s) => setHud(s),
          onPickBowler: (list) => setPickList(list),
          onInningsBreak: (b) => setBrk(b),
          onResult: (r) => setResult(r),
          onToast: (m) => setToast({ m, k: Math.random() }),
          onTiming: (l) => setTiming({ l, k: Math.random() }),
          onMeterKey: () => meterPress(),
        });
        sceneRef.current = sc;
        setPhase('menu');
      } catch (e) {
        console.error(e);
        setPhase('error');
      }
    }, 50);
    return () => { cancelled = true; clearTimeout(id); sc?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (!toast) return; const i = setTimeout(() => setToast(null), 1500); return () => clearTimeout(i); }, [toast]);
  useEffect(() => { if (!timing) return; const i = setTimeout(() => setTiming(null), 1200); return () => clearTimeout(i); }, [timing]);

  // bowling accuracy meter
  useEffect(() => {
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!meterState.current.on || !meterRef.current) return;
      const v = (Math.sin((performance.now() - meterState.current.t0) / 1000 * 4.2 - Math.PI / 2) + 1) / 2;
      meterState.current.v = v;
      meterRef.current.style.left = `${v * 100}%`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  function meterPress() {
    const ms = meterState.current;
    if (!ms.on) { ms.on = true; ms.t0 = performance.now(); setMeterOn(true); return; }
    ms.on = false; setMeterOn(false);
    const acc = Math.max(0, 1 - Math.abs((ms.v ?? 0.5) - 0.5) * 2);
    sceneRef.current?.bowl(acc);
  }

  function startToss() { setToss({ stage: 'call' }); setPhase('toss'); }
  function callToss(call) {
    const coin = Math.random() < 0.5 ? 'heads' : 'tails';
    const won = coin === call;
    setToss({ stage: won ? 'choose' : 'lost', coin, won });
    if (!won) setTimeout(() => beginMatch(false, null), 1800);
  }
  function beginMatch(userWon, choice) {
    setResult(null); setBrk(null); setPickList(null);
    const t = sceneRef.current.startMatch({ ...cfg, userWon, choice });
    setToss((x) => ({ ...x, final: t }));
    setPhase('match');
  }
  function setShotDir(d) { setDir(d); sceneRef.current?.setDir(d); }

  const teamBtn = (code, which) => (
    <button key={code} className={`ck-team ${cfg[which] === code ? 'sel' : ''} ${(which === 'opp' ? cfg.user : cfg.opp) === code ? 'dis' : ''}`}
      onClick={() => { if ((which === 'opp' ? cfg.user : cfg.opp) !== code) setCfg({ ...cfg, [which]: code }); }}>
      <Badge code={code} size={40} />
      <span>{TEAMS[code].name}</span>
    </button>
  );

  const h = hud;
  const batting = h?.userBats;
  const inMatch = phase === 'match' && h && !result;
  const canSim = inMatch && ['waitBowl', 'aim', 'pickBowler'].includes(h.st) && !brk;

  return (
    <GameShell title="Cricket Legends" accent="#3fd07a">
      <div ref={hostRef} className="ab-host" />

      {phase === 'loading' && <div className="ab-loading ck-loading"><div className="loading-dot" /><span>Preparing the stadium…</span></div>}
      {phase === 'error' && <Overlay><h2>Can’t start 3D</h2><p>This game needs WebGL 2. Try a recent browser.</p></Overlay>}

      {phase === 'menu' && (
        <div className="ck-menu">
          <div className="ck-title">
            <small>8 nations · Test · ODI · T20</small>
            <h2>Cricket Legends</h2>
            <p>Real squads, a full stadium, a roaring crowd and live commentary.</p>
          </div>
          <div className="ck-menu-btns">
            <button className="btn" onClick={() => setPhase('setup')}>Play match</button>
            <button className="btn btn-ghost" onClick={() => setPanel('controls')}>Controls</button>
            <button className="btn btn-ghost" onClick={() => setPanel('rules')}>Rules</button>
          </div>
        </div>
      )}

      {phase === 'setup' && (
        <Overlay className="ck-setup">
          <h2>Match setup</h2>
          <div className="ck-label">Your team</div>
          <div className="ck-teams">{TEAM_ORDER.map((c) => teamBtn(c, 'user'))}</div>
          <div className="ck-label">Opponent</div>
          <div className="ck-teams">{TEAM_ORDER.map((c) => teamBtn(c, 'opp'))}</div>
          <div className="ck-label">Format</div>
          <div className="level-pick">
            {['test', 'odi', 't20'].map((f) => (
              <button key={f} className={cfg.fmt === f ? 'sel' : ''} onClick={() => setCfg({ ...cfg, fmt: f })}>
                {FORMAT_INFO[f].name}<small>{FORMAT_INFO[f].light}</small>
              </button>
            ))}
          </div>
          <div className="ck-label">Length</div>
          <div className="level-pick">
            <button className={cfg.quick ? 'sel' : ''} onClick={() => setCfg({ ...cfg, quick: true })}>Quick<small>{FORMAT_INFO[cfg.fmt].quick}</small></button>
            <button className={!cfg.quick ? 'sel' : ''} onClick={() => setCfg({ ...cfg, quick: false })}>Full<small>{FORMAT_INFO[cfg.fmt].full}</small></button>
          </div>
          <p className="ck-venue">Venue: {GROUNDS[cfg.user]}</p>
          <div className="ck-xi">
            <b>{TEAMS[cfg.user].name} XI</b>
            <span>{TEAMS[cfg.user].players.map((p) => p.name + (p.name === TEAMS[cfg.user].captain[cfg.fmt] ? ' (c)' : '') + (p.wk ? ' (wk)' : '')).join(' · ')}</span>
          </div>
          <button className="btn" onClick={startToss}>Go to the toss</button>
          <button className="btn btn-ghost" onClick={() => setPhase('menu')}>Back</button>
        </Overlay>
      )}

      {phase === 'toss' && toss && (
        <Overlay className="ck-toss">
          <h2>The toss</h2>
          <div className={`ck-coin ${toss.coin ? 'flip' : ''}`}>{toss.coin ? (toss.coin === 'heads' ? 'H' : 'T') : '?'}</div>
          {toss.stage === 'call' && (
            <>
              <p>{TEAMS[cfg.user].name}, make your call.</p>
              <button className="btn" onClick={() => callToss('heads')}>Heads</button>
              <button className="btn" onClick={() => callToss('tails')}>Tails</button>
            </>
          )}
          {toss.stage === 'choose' && (
            <>
              <p>It’s {toss.coin}! You won the toss.</p>
              <button className="btn" onClick={() => beginMatch(true, 'bat')}>Bat first</button>
              <button className="btn" onClick={() => beginMatch(true, 'bowl')}>Bowl first</button>
            </>
          )}
          {toss.stage === 'lost' && <p>It’s {toss.coin}. {TEAMS[cfg.opp].name} won the toss…</p>}
        </Overlay>
      )}

      {inMatch && (
        <>
          <div className="ck-score">
            <div className="ck-score-main">
              <Badge code={h.batTeam} size={34} />
              <div>
                <b>{h.batTeam} {h.runs}/{h.wkts}</b>
                <small>{h.overs}{h.maxOvers ? ` / ${h.maxOvers}` : ''} ov · RR {h.rr}</small>
              </div>
            </div>
            <div className="ck-score-info">
              {h.need ? (
                <span className="ck-need">Need {Math.max(0, h.need.runs)}{h.need.balls != null ? ` off ${h.need.balls}` : ''}</span>
              ) : h.innings.length > 1 && h.fmt === 'test' ? (
                <span className="ck-need">{h.innings.filter((i, k) => k < h.innNo - 1).map((i) => `${i.team} ${i.runs}/${i.wkts}${i.declared ? 'd' : ''}`).join(' · ')}</span>
              ) : (
                <span className="ck-dim">{h.fmtName} · {h.phase}</span>
              )}
              {h.day && <span className="ck-dim">Day {h.day.day} · {h.day.oversLeftInMatch} ov left in match</span>}
              {h.freeHit && <span className="ck-free">FREE HIT</span>}
            </div>
            <div className="ck-players">
              <span><b>{h.striker.name}*</b> {h.striker.runs} ({h.striker.balls})</span>
              <span className="ck-dim">{h.nonStriker.name} {h.nonStriker.runs} ({h.nonStriker.balls})</span>
              {h.bowler && <span className="ck-bowler">⚾ {h.bowler.name} {h.bowler.wkts}-{h.bowler.runs} ({Math.floor(h.bowler.balls / 6)}.{h.bowler.balls % 6})</span>}
            </div>
            <div className="ck-over">
              {h.thisOver.map((b, i) => <i key={i} className={b === 'W' ? 'w' : b === '4' ? 'four' : b === '6' ? 'six' : b.includes('wd') || b.includes('nb') ? 'ex' : ''}>{b}</i>)}
            </div>
          </div>

          <div className="ck-side">
            <button onClick={() => { setCard(sceneRef.current.scorecard()); setPanel('card'); }}>Scorecard</button>
            <button disabled={!canSim} onClick={() => sceneRef.current.simOver()}>Sim over</button>
            <button disabled={!canSim} onClick={() => sceneRef.current.simInnings()}>Sim innings</button>
            {h.fmt === 'test' && batting && <button disabled={!canSim} onClick={() => sceneRef.current.declare()}>Declare</button>}
            <button onClick={() => setPanel('controls')}>Help</button>
          </div>

          <div className="ck-comm">{h.log.slice(-2).map((l, i) => <div key={i + l}>{l}</div>)}</div>

          {batting && (
            <div className="ck-batctl">
              {touch ? (
                <>
                  <div className="ck-dirs">
                    <button className={dir === -1 ? 'sel' : ''} onPointerDown={() => setShotDir(-1)}>◀ OFF</button>
                    <button className={dir === 0 ? 'sel' : ''} onPointerDown={() => setShotDir(0)}>STRAIGHT</button>
                    <button className={dir === 1 ? 'sel' : ''} onPointerDown={() => setShotDir(1)}>LEG ▶</button>
                  </div>
                  <div className="ck-shots">
                    <button onPointerDown={(e) => { e.preventDefault(); sceneRef.current.playShot('defend'); }}>DEFEND</button>
                    <button className="main" onPointerDown={(e) => { e.preventDefault(); sceneRef.current.playShot('ground'); }}>DRIVE</button>
                    <button onPointerDown={(e) => { e.preventDefault(); sceneRef.current.playShot('loft'); }}>LOFT</button>
                  </div>
                </>
              ) : (
                <div className="ck-hint"><kbd>←</kbd> off · <kbd>→</kbd> leg · <kbd>Space</kbd> drive · <kbd>↑</kbd> loft · <kbd>↓</kbd> defend</div>
              )}
            </div>
          )}

          {!batting && h.st === 'aim' && (
            <div className="ck-bowlctl">
              <div className="ck-deliv">
                {(h.bowlerType === 'spin'
                  ? [['stock', 'Stock'], ['flighted', 'Flighted'], ['quicker', 'Quicker'], ['arm', 'Arm ball']]
                  : [['good', 'Good length'], ['yorker', 'Yorker'], ['bouncer', 'Bouncer'], ['slower', 'Slower']]
                ).map(([k, l]) => <button key={k} className={h.aimType === k ? 'sel' : ''} onClick={() => sceneRef.current.setAim(k)}>{l}</button>)}
              </div>
              <div className="ck-meter"><div className="ck-meter-zone" /><i ref={meterRef} /></div>
              <button className="btn ck-bowlbtn" onPointerDown={(e) => { e.preventDefault(); meterPress(); }}>{meterOn ? 'RELEASE!' : 'BOWL'}</button>
              <div className="ck-hint">{touch ? 'Drag the target on the pitch' : <>Move target <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> or drag · <kbd>Space</kbd> bowl</>}</div>
            </div>
          )}
          {h.st === 'post' && <button className="ck-skip" onClick={() => sceneRef.current.skip()}>Skip ▸</button>}
        </>
      )}

      {toast && <div className="ck-toast" key={toast.k}>{toast.m}</div>}
      {timing && phase === 'match' && <div className={`ck-timing t-${timing.l.split(' ')[0].toLowerCase()}`} key={timing.k}>{timing.l}</div>}

      {pickList && phase === 'match' && (
        <Overlay className="ck-pick">
          <h2>Choose your bowler</h2>
          <p>{h?.bowlName} are bowling. The figures show overs-runs-wickets.</p>
          <div className="ck-picklist">
            {pickList.map((b) => (
              <button key={b.i} className={b.suggested ? 'sug' : ''} onClick={() => { setPickList(null); sceneRef.current.pickBowler(b.i); }}>
                <b>{b.name}</b><small>{b.type === 'spin' ? 'Spin' : b.type === 'pace' ? 'Pace' : 'Part-time'} · {b.fig}{b.suggested ? ' · suggested' : ''}</small>
              </button>
            ))}
          </div>
        </Overlay>
      )}

      {brk && !result && phase === 'match' && (
        <Overlay>
          <h2>Innings break</h2>
          <p>{brk.text}</p>
          {brk.followOn && <p><b>Follow-on enforced!</b> They have to bat again.</p>}
          <button className="btn" onClick={() => { setBrk(null); sceneRef.current.continueInnings(); }}>Start next innings</button>
          <button className="btn btn-ghost" onClick={() => { setCard(sceneRef.current.scorecard()); setPanel('card'); }}>Scorecard</button>
        </Overlay>
      )}

      {result && phase === 'match' && (
        <Overlay className="ck-result">
          <h2>{result.result.text}</h2>
          <Scorecard card={result} />
          <button className="btn" onClick={() => { setResult(null); sceneRef.current.quit(); setPhase('setup'); }}>New match</button>
          <button className="btn btn-ghost" onClick={() => { setResult(null); sceneRef.current.quit(); setPhase('menu'); }}>Menu</button>
        </Overlay>
      )}

      {panel && (
        <Overlay className="ck-panel">
          <h2>{panel === 'rules' ? 'Rules' : panel === 'controls' ? 'How to play' : 'Scorecard'}</h2>
          {panel === 'rules' && <Rules />}
          {panel === 'controls' && <Controls touch={touch} />}
          {panel === 'card' && <Scorecard card={card} />}
          <button className="btn" onClick={() => setPanel(null)}>Close</button>
          {panel === 'controls' && phase === 'match' && <button className="btn btn-ghost" onClick={() => { sceneRef.current.quit(); setPanel(null); setPhase('menu'); setResult(null); setBrk(null); setPickList(null); }}>Quit match</button>}
        </Overlay>
      )}
    </GameShell>
  );
}
