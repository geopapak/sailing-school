// The exercises of the lessons. Each one keeps its own state and hands the lesson a picture, a line
// and buttons. The lesson puts them on the screen, so that they all look and behave the same.
import { useEffect, useEffectEvent, useState, type ComponentType, type ReactNode } from 'react';
import type { ExerciseId, LessonStep } from '../content/types';
import { NO_GO, norm } from '../games/wind/physics';
import { Speed, TapButton, TurnPad, HoldButton, still, useHolds, useLoop, useTurning, useWhen, type Holds, type Turning } from './controls';
import { Label } from './draw';
import { useIsle } from './isle';
import { ArrowScene, CallsScene, CircleScene, CompareScene, HarboursScene, SailScene, SailsScene, SidesScene, UpwindScene } from './scenes';
import * as T from './tries';

export interface View {
  size: [number, number];
  scene: ReactNode;
  say: string;
  controls: ReactNode;
  turn?: Turning;
  /** «Show me». Missing while it plays, or when there is nothing to show. */
  demo?: (() => void) | undefined;
  pause?: { paused: boolean; toggle: () => void };
}
interface ExerciseProps {
  step: LessonStep;
  found: boolean;
  onFound: () => void;
  children: (view: View) => ReactNode;
}

/** «Show me» for what the player turns by hand: one small move at a time. */
function useDemo(on: boolean, ms: number, move: () => void) {
  const onMove = useEffectEvent(move);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => onMove(), ms);
    return () => clearInterval(timer);
  }, [on, ms]);
}
/** The state of something that turns, with a hand or by itself. The first touch stops the demo. */
function useTurned<S extends { done: boolean }>(
  start: () => S,
  middle: readonly [number, number],
  valueOf: (s: S) => number,
  turnTo: (s: S, to: number, over: boolean) => S,
) {
  const [s, change] = useState(start);
  const [demo, setDemo] = useState(false);
  const turn = useTurning(middle, valueOf(s), (to, over) => {
    setDemo(false);
    change((x) => turnTo(x, to, over));
  });
  return { s, change, turn, playing: demo && !s.done, demo: demo ? undefined : () => setDemo(true) };
}
const SideButtons = ({ holds }: { holds: Holds }) => {
  const { text } = useIsle();
  return (
    <>
      <HoldButton holds={holds} k="left">{text.left}</HoldButton>
      <HoldButton holds={holds} k="right">{text.right}</HoldButton>
    </>
  );
};
const SheetButtons = ({ holds }: { holds: Holds }) => {
  const { text } = useIsle();
  return (
    <>
      <HoldButton holds={holds} k="in" alt>{text.sheetIn}</HoldButton>
      <HoldButton holds={holds} k="out" alt>{text.sheetOut}</HoldButton>
    </>
  );
};
/** The buttons of the game and of the exercises that run in time. */
export const Pad = ({ holds, steer, sheet }: { holds: Holds; steer?: boolean; sheet?: boolean }) => (
  <div className="pad">
    {steer && <SideButtons holds={holds} />}
    {sheet && <SheetButtons holds={holds} />}
  </div>
);
const Turner = ({ turn, label, words }: { turn: Turning; label: string; words: string }) => {
  const { text } = useIsle();
  return <TurnPad turn={turn} label={label} left={text.left.slice(2)} right={text.right.slice(2)} words={words} />;
};

/* ---------- W1 ---------- */
function ArrowExercise({ step, onFound, children }: ExerciseProps) {
  const { band, text, word } = useIsle();
  const { s, change, turn, playing, demo } = useTurned(() => T.arrow(band), [212, 220], (x) => x.at, T.turnArrow);
  useDemo(playing, 220, () => change((x) => T.turnArrow(x, x.at + Math.sign(norm(x.wind + 180 - x.at)) * 15, true)));
  useWhen(s.done, 500, onFound);
  const ok = s.signs.filter((x) => T.agrees(s, x)).map((x) => `✓ ${step.live[x.id] ?? ''}`);
  return children({
    size: [360, 316],
    scene: <ArrowScene s={s} live={step.live} word={word} />,
    say: ok.length ? ok.join(' · ') : (step.live.off ?? ''),
    controls: <Turner turn={turn} label={text.arrow} words={word(`pic.way.${(Math.round(s.at / 45) % 8) as 0}`)} />,
    turn,
    demo,
  });
}

/* ---------- W2, W3 ---------- */
function CircleExercise({ step, onFound, children }: ExerciseProps) {
  const { text, word } = useIsle();
  const { s, change, turn, playing, demo } = useTurned(T.circle, [180, 178], (x) => x.h, T.turnCircle);
  useDemo(playing, 160, () => change((x) => T.turnCircle(x, x.h + T.PIECE)));
  useWhen(s.done, 400, onFound);
  return children({
    size: [360, 312],
    scene: <CircleScene s={s} word={word} />,
    say: step.live[Math.abs(norm(s.h)) < NO_GO ? 'inside' : 'outside'] ?? '',
    controls: <Turner turn={turn} label={text.bow} words={`${Math.round(s.h)}°`} />,
    turn,
    demo,
  });
}
function SidesExercise({ step, onFound, children }: ExerciseProps) {
  const { text, word } = useIsle();
  const { s, change, turn, playing, demo } = useTurned(T.sides, [180, 176], (x) => x.h, T.turnSides);
  useDemo(playing, 160, () => change((x) => T.turnSides(x, x.h + T.PIECE)));
  useWhen(s.done, 400, onFound);
  const p = T.point(Math.abs(norm(s.h)));
  const say = p === 'zone' ? (step.live.zone ?? '') : `${step.live[s.side]} · ${step.live[p]}`;
  return children({
    size: [360, 312],
    scene: <SidesScene s={s} live={step.live} word={word} />,
    say,
    controls: <Turner turn={turn} label={text.bow} words={say} />,
    turn,
    demo,
  });
}
function HarboursExercise({ step, onFound, children }: ExerciseProps) {
  const { band, text, word } = useIsle();
  const { s, change, turn, playing, demo } = useTurned(() => T.harbours(band), [180, 176], (x) => x.h, T.aim);
  useLoop(s.going !== null, (dt) => change((x) => T.sailOn(x, still() ? 9 : dt)));
  useDemo(playing, 700, () =>
    change((x) => {
      const to = x.list.find((y) => !x.seen.includes(y.id));
      return to && !x.going ? (x.h === norm(to.at) && !x.at ? T.leave(x) : T.aim(x, to.at)) : x;
    }),
  );
  useWhen(s.done, 900, onFound);
  return children({
    size: [360, 352],
    scene: <HarboursScene s={s} word={word} />,
    say: (s.say && step.live[s.say]) || '',
    controls: (
      <>
        <Turner turn={turn} label={text.bow} words={`${Math.round((s.h + 360) % 360)}°`} />
        <button className="btn wide" onClick={() => change(T.leave)}>
          {text['set.sail']}
        </button>
      </>
    ),
    turn,
    demo,
  });
}

/* ---------- W4, and W5 first: they run in time ---------- */
function useRun<S extends { done: boolean }>(
  start: () => S,
  move: (s: S, dt: number, hands: T.Hands) => S,
  pilot: (s: S) => T.Hands,
  { found, onFound, rest = 500 }: { found: boolean; onFound: () => void; rest?: number },
) {
  const [s, change] = useState(start);
  const [paused, setPaused] = useState(false);
  const [demo, setDemo] = useState(false);
  const holds = useHolds(() => setDemo(false));
  useLoop(!paused && !found, (dt) => {
    const hands = holds.hands();
    change((x) => move(x, Math.min(dt, 0.05), demo ? pilot(x) : hands));
  });
  useWhen(s.done, rest, onFound);
  const show = () => {
    setDemo(true);
    setPaused(false);
  };
  return { s, change, holds, demo: demo ? undefined : show, pause: { paused, toggle: () => setPaused(!paused) } };
}
function TrimExercise({ step, found, onFound, children }: ExerciseProps) {
  const { band, text, word } = useIsle();
  const { s, holds, demo, pause } = useRun(T.trim, T.stepTrim, T.pilot.trim, { found, onFound });
  const state = T.trimSay(s);
  return children({
    size: [360, 290],
    scene: found ? <SailsScene kids={band === 'kids'} word={word} /> : <SailScene s={s} k={2.5} tight={state === 'tight'} word={word} />,
    say: step.live[state] ?? '',
    controls: (
      <>
        <Pad holds={holds} sheet />
        <Speed value={s.speed} label={text.speed} />
      </>
    ),
    demo,
    pause,
  });
}
function StopExercise({ step, found, onFound, children }: ExerciseProps) {
  const { band, text, word } = useIsle();
  const { s, holds, demo, pause } = useRun(() => T.stop(band), T.stepStop, T.pilot.stop, { found, onFound });
  const state = T.stopSay(s);
  return children({
    size: [360, 300],
    scene: (
      <>
        <SailScene s={s} k={2.2} word={word} />
        <Label x={180} y={286}>{word('pic.boom')}</Label>
      </>
    ),
    say: (state && step.live[state]) || '',
    controls: (
      <>
        <Pad holds={holds} steer sheet />
        <Speed value={s.speed} label={text.speed} />
      </>
    ),
    demo,
    pause,
  });
}
function UpwindExercise({ step, found, onFound, children }: ExerciseProps) {
  const { brief, text, word } = useIsle();
  const { s, change, holds, demo, pause } = useRun(T.upwind, T.stepUpwind, T.pilot.upwind, { found, onFound, rest: 800 });
  const state = T.upwindSay(s);
  const say = state === 'edge' || (state === 'stuck' && brief) ? word(state) : (state && step.live[state]) || '';
  return children({
    size: [T.CHART.w, T.CHART.h],
    scene: <UpwindScene s={s} word={word} />,
    say,
    controls: (
      <>
        <Pad holds={holds} steer />
        {/* Keeps its place while it is not there: nothing may move the buttons under a thumb. */}
        <TapButton
          className="btn wide keep" hidden={state !== 'stuck'}
          onTap={() => change((x) => T.stepUpwind(x, 0, { steer: 0, sheet: 0, unstick: true }))}
        >
          {text.unstick}
        </TapButton>
      </>
    ),
    demo,
    pause,
  });
}

/* ---------- W5, second and third ---------- */
function CompareExercise({ step, onFound, children }: ExerciseProps) {
  const { text, word } = useIsle();
  const [s, change] = useState({ kind: 'tack' as T.Manoeuvre, p: 0, on: false, seen: [] as readonly T.Manoeuvre[] });
  const end = (x: typeof s) => ({ ...x, p: 1, on: false, seen: [...new Set([...x.seen, x.kind])] });
  useLoop(s.on, (dt) => change((x) => (x.p + dt / 3.2 >= 1 ? end(x) : { ...x, p: x.p + dt / 3.2 })));
  const show = (kind: T.Manoeuvre) => change((x) => (still() ? end({ ...x, kind }) : { ...x, kind, p: 0, on: true }));
  const button = (kind: T.Manoeuvre, label: string) => (
    <button className={s.seen.includes(kind) ? 'btn done' : 'btn'} onClick={() => show(kind)}>
      {label}
    </button>
  );
  return children({
    size: [360, 300],
    scene: <CompareScene kind={s.kind} p={s.p} word={word} />,
    say: s.on || s.seen.length ? (step.live[s.kind] ?? '') : '',
    controls: (
      <>
        <div className="pad">
          {button('tack', text.showTack)}
          {button('gybe', text.showGybe)}
        </div>
        {s.seen.length === 2 && (
          <button className="btn" onClick={onFound}>
            {text.more}
          </button>
        )}
      </>
    ),
  });
}
export const mixed = <X,>(list: readonly X[]) =>
  list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
function CallsExercise({ step, onFound, children }: ExerciseProps) {
  const { band, word, beep } = useIsle();
  const [order] = useState(() => mixed<T.Call>(['shout', 'duck', 'sheet'])); // never numbered: the order is the lesson
  const [s, change] = useState(T.calls);
  const [no, setNo] = useState<T.Call | null>(null);
  useLoop(s.said.length === 3 && !s.done, (dt) => change((x) => T.stepCalls(x, still() ? 9 : dt)));
  useWhen(s.done, 500, onFound);
  const press = (k: T.Call) => {
    const next = T.call(s, k);
    change(next);
    setNo(next.first ? k : null);
    if (next.first) beep(false);
  };
  return children({
    size: [360, 290],
    scene: <CallsScene s={s} kids={band === 'kids'} word={word} />,
    say: s.first ? (step.live.first ?? '') : '',
    controls: (
      <div className="pad three">
        {order.map((k) => {
          const done = s.said.includes(k);
          return (
            <button key={k} className={`btn${done ? ' done' : no === k ? ' no' : ''}`} onClick={() => press(k)}>
              {done && '✓ '}
              {step.live[k]}
            </button>
          );
        })}
      </div>
    ),
  });
}

export const EXERCISE: Record<ExerciseId, ComponentType<ExerciseProps>> = {
  arrow: ArrowExercise,
  circle: CircleExercise,
  sides: SidesExercise,
  harbours: HarboursExercise,
  trim: TrimExercise,
  stop: StopExercise,
  upwind: UpwindExercise,
  compare: CompareExercise,
  calls: CallsExercise,
};
