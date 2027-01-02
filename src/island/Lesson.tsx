// A lesson: try, see what happened, then short screens that explain it (S-007, criteria 6-10).
import { useEffect, useRef, useState } from 'react';
import { useArrival } from '../app/arrive';
import type { Lesson as LessonText, LessonStep } from '../content/types';
import { earnSkill } from '../progress/boat';
import { fill } from '../ui/text';
import { Sea, useWhole } from './controls';
import { Ring } from './draw';
import { EXERCISE, type View } from './exercises';
import { Say, Top, useIsle, Waits } from './isle';

const HELP_AFTER = 30_000; // «show me» is offered, never pushed

const PAUSE = 'M4 3h6v18H4zM14 3h6v18h-6z';
const PLAY = 'M5 2L21 12 5 22Z';

function Why({ lesson }: { lesson: LessonText }) {
  const { text } = useIsle();
  return lesson.why && <p className="soft why">{fill(text.why, { why: lesson.why })}</p>;
}

export function Lesson({ n, k }: { n: number; k: number }) {
  const { brief, pack, text, word, learn, beep } = useIsle();
  const lesson = pack.lessons[n]!;
  const step = lesson.steps[k]!;
  const said = brief && step.brief ? step.brief : step;
  const [found, setFound] = useState(false);
  const [late, setLate] = useState(false);
  useArrival('lesson');
  useWhole('lesson');
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), HELP_AFTER);
    return () => clearTimeout(timer);
  }, []);
  const done = () => {
    beep(true);
    setFound(true);
    if (step.exercise === 'circle') learn((boat) => earnSkill(boat, 'zone', Date.now()));
  };
  const Exercise = EXERCISE[step.exercise];
  const alt = word(`alt.${step.exercise}`);
  const screen = (view: View) => (
    <div className="lesson">
      <Top>
        <span className="row">
          {late && !found && view.demo ? (
            <button className="btn alt" onClick={view.demo}>
              {text.showMe}
            </button>
          ) : (
            <Waits review={lesson.review} />
          )}
          {view.pause && !found && (
            <button className="btn alt icon" aria-label={view.pause.paused ? text.resume : text.pause} onClick={view.pause.toggle}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={view.pause.paused ? PLAY : PAUSE} />
              </svg>
            </button>
          )}
        </span>
      </Top>
      {/* No message of the app here: it would push the buttons off the screen. */}
      <h1 tabIndex={-1}>
        {`${n + 1}. ${lesson.title}`}
        {lesson.steps.length > 1 && (
          <small>
            {' '}
            <span className="sr">{text.exercise}</span> {fill(text.of, { n: k + 1, all: lesson.steps.length })}
          </small>
        )}
      </h1>
      <div className="two try">
        {!found && (
          <div className="task">
            {k === 0 && <Why lesson={lesson} />}
            <Say>{said.task}</Say>
          </div>
        )}
        <div className="pic">
          <Sea w={view.size[0]} h={view.size[1]} alt={alt} turn={found ? undefined : view.turn}>
            {view.scene}
          </Sea>
        </div>
        {found ? (
          <Explain n={n} k={k} step={step} said={said} />
        ) : (
          <div className="card">
            <p className="say" aria-live="polite">
              {view.say}
            </p>
            {view.controls}
          </div>
        )}
      </div>
    </div>
  );
  return (
    <Exercise step={step} found={found} onFound={done}>
      {screen}
    </Exercise>
  );
}

function Explain({ n, k, step, said }: { n: number; k: number; step: LessonStep; said: Pick<LessonStep, 'explain' | 'safety'> }) {
  const { pack, text, open } = useIsle();
  const lesson = pack.lessons[n]!;
  const pages = [...said.explain.map((line) => ({ line, safe: false })), ...(said.safety ?? []).map((line) => ({ line, safe: true }))];
  const [i, turn] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = card.current!;
    e.querySelector('h2')!.focus({ preventScroll: true });
    if (e.getBoundingClientRect().bottom > innerHeight) e.scrollIntoView({ block: e.offsetHeight > innerHeight ? 'start' : 'end' });
  }, [i]);
  const { line, safe } = pages[i]!;
  const more = k + 1 < lesson.steps.length;
  const last = i === pages.length - 1;
  return (
    <div ref={card} className={safe ? 'card safe' : 'card'}>
      {k === 0 && i === 0 && <Why lesson={lesson} />}
      {pages.length > 1 && <p className="soft">{fill(text.of, { n: i + 1, all: pages.length })}</p>}
      <h2 tabIndex={-1}>
        {safe ? (
          <span className="ring">
            <Ring />
            {text.safety}
          </span>
        ) : i === 0 ? (
          `✓ ${step.found ?? text['try.done']}`
        ) : (
          lesson.title
        )}
      </h2>
      <p className="lines">{line}</p>
      <div className="row">
        <button
          className="btn"
          onClick={() => (!last ? turn(i + 1) : open(more ? { at: 'lesson', n, k: k + 1 } : { at: 'questions', n }))}
        >
          {!last ? text.more : more ? text['try.next'] : text.toQuestions}
        </button>
        {i > 0 ? (
          <button className="btn alt" onClick={() => turn(i - 1)}>
            {text.back}
          </button>
        ) : (
          <button className="btn alt" onClick={() => open({ at: 'lesson', n, k })}>
            {text['try.again']}
          </button>
        )}
      </div>
    </div>
  );
}
