// «Catch the buoys»: the screen around src/games/wind (S-007, criteria 17-27).
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useArrival } from '../app/arrive';
import type { AgeBand } from '../content/types';
import { advance } from '../games/clock';
import { wind, type Mode, type WindInput, type WindState } from '../games/wind';
import { NO_GO } from '../games/wind/physics';
import { earnSkill, setBest } from '../progress/boat';
import { Round } from '../ui/art';
import { Title } from '../ui/note';
import { fill } from '../ui/text';
import { Sea, Speed, TapButton, useHolds, useLoop, useWhole } from './controls';
import { At, Mark, SeaBoat, sector, Waves, WindArrow } from './draw';
import { Pad } from './exercises';
import { Say, STAGES, stageDone, Top, useIsle, Waits } from './isle';
import { isStuck, nearGybe, quiet, talk } from './talk';

/** Ages 13–17 and 18+ choose. Ages 8–12 go from one stage to the next. */
export function Stages() {
  const { boat, pack, text, word, open } = useIsle();
  useArrival('stages');
  const looks = { steer: [90, 45], trim: [60, 70], full: [-50, 15] } as const;
  return (
    <>
      <Top>
        <Waits review={pack.game.review} />
      </Top>
      <Title>{word('title')}</Title>
      <p>{text.pickStage}</p>
      <div className="isles">
        {STAGES.map(({ mode }) => (
          <button key={mode} className="isle open" onClick={() => open({ at: 'intro', mode })}>
            <Round>
              <SeaBoat h={looks[mode][0]} boom={looks[mode][1]} />
            </Round>
            <span>
              <strong>
                {stageDone(boat, mode) && '★ '}
                {word(`stage.${mode}`)}
              </strong>{' '}
              <span className="soft">{word(`intro.${mode}`)}</span>
            </span>
          </button>
        ))}
      </div>
      <button className="btn alt" onClick={() => open({ at: 'quiz' })}>
        {text.toQuiz}
      </button>
    </>
  );
}

const useStageName = (mode: Mode) => {
  const { text, word } = useIsle();
  return fill(text.step, { n: STAGES.findIndex((s) => s.mode === mode) + 1, name: word(`stage.${mode}`) });
};

export function Intro({ mode }: { mode: Mode }) {
  const { pack, text, word, open } = useIsle();
  useArrival('intro');
  return (
    <>
      <Top>
        <Waits review={pack.game.review} />
      </Top>
      <Title>{useStageName(mode)}</Title>
      <div className="two intro">
        <svg className="sea" viewBox="0 0 360 300" aria-hidden="true">
          {mode === 'trim' ? (
            <At x={170} y={150}>
              <SeaBoat h={90} boom={45} k={3} sheet />
            </At>
          ) : (
            <>
              <Mark x={280} y={90} text={1} next />
              <Mark x={90} y={60} text={2} />
              <At x={120} y={210}>
                <SeaBoat h={60} boom={20} k={2} />
              </At>
            </>
          )}
          <WindArrow x={330} y={34} word={word('pic.wind')} />
        </svg>
        <div className="card">
          <Say>{word(`intro.${mode}`)}</Say>
          <p className="soft under">{word('simple')}</p>
          <button className="btn" onClick={() => open({ at: 'play', mode })}>
            {text.start}
          </button>
        </div>
      </div>
    </>
  );
}

function Chart({ s, band, windWord }: { s: WindState; band: AgeBand; windWord: string }) {
  const trim = s.config.mode === 'trim';
  const [x, y, k] = trim ? [180, 220, 2.4] : [s.x, s.y, 1.1];
  const zone = band === 'kids' || (band === 'teens' && s.t < 15); // then the player knows where it is
  return (
    <>
      <Waves rows="110 235 355" />
      {!trim &&
        s.course.buoys.map(([bx, by], n) => (
          <g key={n}>
            <circle
              cx={bx} cy={by} r="24" fill="none" stroke="var(--ink)" strokeWidth={n === s.next ? 2.5 : 1} strokeDasharray="5 4"
              opacity={n < s.next ? 0.3 : 1}
            />
            <Mark x={bx} y={by} text={n + 1} done={n < s.next} next={n === s.next} />
          </g>
        ))}
      {zone && (
        <At x={x} y={y}>
          <path d={sector(trim ? 130 : 70, s.wind - NO_GO, s.wind + NO_GO)} fill="url(#hatch)" opacity=".5" />
        </At>
      )}
      <g data-boat={`${s.x.toFixed(0)} ${s.y.toFixed(0)} ${s.heading.toFixed(0)}`}>
        <At x={x} y={y}>
          <SeaBoat h={s.heading} wind={s.wind} boom={s.boom} k={k} sheet />
        </At>
      </g>
      <WindArrow x={326} y={34} wind={s.wind} word={windWord} />
    </>
  );
}

export function Play({ mode }: { mode: Mode }) {
  const { band, boat, text, word, learn, open, toIsland, beep } = useIsle();
  useArrival('play');
  useWhole('play');
  const [s, show] = useState(() => wind.create({ band, mode }, Math.floor(Math.random() * 2 ** 31)));
  const [said, setSaid] = useState(quiet);
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState(''); // ages 13–17, the whole course: against themselves only
  const run = useRef({ state: s, rest: 0 });
  const tapped = useRef<Pick<WindInput, 'call' | 'unstick'>>({});
  const holds = useHolds();
  const again = useRef<HTMLButtonElement>(null);

  useLoop(!paused && !s.done, (dt) => {
    const next = advance(wind, run.current, { ...holds.hands(), ...tapped.current }, dt);
    run.current = { state: next.state, rest: next.rest };
    if (!next.passed.length) return;
    tapped.current = {}; // a tap counts once, and never gets lost between two steps
    const events = next.passed.flatMap((x) => x.events);
    show(next.state);
    setSaid((was) => talk(was, next.state, events, dt, band, word));
    if (!events.length) return;
    beep(!events.includes('crash'));
    const finished = events.includes('done') && mode === 'full' && band === 'teens' ? next.state.t : 0;
    if (finished) {
      const old = boat.best.wind;
      const seconds = (t: number) => t.toFixed(0);
      setTime(
        fill(text.time, { text: word('done'), t: seconds(finished) }) +
          (old ? ` ${fill(text.best, { t: seconds(Math.min(old, finished)) })}` : ''),
      );
    }
    learn((b) => {
      const earned = wind.skills(next.state).reduce((x, id) => earnSkill(x, id, Date.now()), b);
      return finished ? setBest(earned, 'wind', finished) : earned;
    });
  });

  // A call, another app, a locked screen: it waits, also after coming back.
  const stop = useEffectEvent(() => setPaused(true));
  useEffect(() => {
    const hidden = () => document.hidden && stop();
    const blur = () => stop();
    document.addEventListener('visibilitychange', hidden);
    addEventListener('blur', blur);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      removeEventListener('blur', blur);
    };
  }, []);
  useEffect(() => {
    if (s.done) again.current!.focus();
  }, [s.done]);

  const next = () => {
    if (band !== 'kids') return open({ at: 'stages' });
    const after = STAGES[STAGES.findIndex((x) => x.mode === mode) + 1];
    open(after ? { at: 'intro', mode: after.mode } : { at: 'quiz' });
  };
  const waiting = paused && !s.done;
  const alt = word('alt.game');
  return (
    <div className="play">
      <h1 className="sr" tabIndex={-1}>{useStageName(mode)}</h1>
      <Sea w={360} h={440} alt={alt}>
        <Chart s={s} band={band} windWord={word('pic.wind')} />
      </Sea>
      <div className="hand">
        <p className="say" aria-live="polite">
          {time || said.line}
        </p>
        {!waiting && (
          <>
            {nearGybe(s) && (
              <div className="gybe">
                <p>{word('gybeQ')}</p>
                <div className="pad three">
                  {([0, 1, 2] as const).map((n) => (
                    <TapButton key={n} className={s.prep[n] ? 'btn done' : 'btn'} onTap={() => (tapped.current = { call: n })}>
                      {`${n + 1}. ${word(`call.${n}`)}`}
                    </TapButton>
                  ))}
                </div>
              </div>
            )}
            <Pad holds={holds} steer={mode !== 'trim'} sheet={mode !== 'steer'} />
            <Speed value={s.speed} label={text.speed} />
          </>
        )}
        <div className="row tools">
          {s.done ? (
            <button ref={again} className="btn" onClick={next}>
              {text.resume}
            </button>
          ) : (
            <button className="btn alt" onClick={() => setPaused(!paused)}>
              {paused ? text.resume : text.pause}
            </button>
          )}
          {isStuck(s) && !s.done && !paused && <TapButton className="btn" onTap={() => (tapped.current = { unstick: true })}>{text.unstick}</TapButton>}
          {(paused || s.done) && (
            <button className="btn alt" onClick={() => open({ at: 'play', mode })}>
              {text.restart}
            </button>
          )}
          {waiting && (
            <button className="btn alt" onClick={next}>
              {text.skip}
            </button>
          )}
          {(paused || s.done) && (
            <button className="btn alt" onClick={toIsland}>
              {text.toIsland}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
