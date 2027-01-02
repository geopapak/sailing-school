// Questions of a lesson and of the quiz (S-007, criteria 11-16, 29-31). No clock, no score.
import { useEffect, useRef, useState } from 'react';
import { useArrival } from '../app/arrive';
import type { Question as QuestionText } from '../content/types';
import { WIND } from '../content/wind';
import { answer } from '../progress/boat';
import { Title } from '../ui/note';
import { fill } from '../ui/text';
import { Sea } from './controls';
import { Course } from './draw';
import { mixed } from './exercises';
import { Say, toGame, Top, useIsle, Waits, type Result } from './isle';
import { Picture } from './pictures';

interface QuestionsProps {
  title: string;
  list: readonly QuestionText[];
  onEnd: (results: readonly Result[]) => void;
}
function Questions({ title, list, onEnd }: QuestionsProps) {
  const { text, learn, beep } = useIsle();
  const [i, setI] = useState(0);
  const [results, setResults] = useState<readonly Result[]>([]);
  const q = list[i]!;
  const last = i === list.length - 1;
  const right = (firstTry: boolean) => {
    beep(true);
    const all = [...results, [q.conceptId, firstTry] as const];
    setResults(all);
    // Saved at once. One wrong first try in this round is enough to offer the topic again.
    const ok = all.every(([id, good]) => id !== q.conceptId || good);
    learn((boat) => answer(boat, q.conceptId, ok, Date.now()));
  };
  return (
    <>
      <Top>
        <Waits review={q.review} />
      </Top>
      <Title>{title}</Title>
      <Question
        key={i}
        q={q}
        count={fill(text.of, { n: i + 1, all: list.length })}
        next={last ? text['ask.end'] : text['ask.next']}
        onRight={right}
        onNext={() => (last ? onEnd(results) : setI(i + 1))}
      />
    </>
  );
}

interface QuestionProps {
  q: QuestionText;
  count: string;
  next: string;
  onRight: (firstTry: boolean) => void;
  onNext: () => void;
}
function Question({ q, count, next, onRight, onNext }: QuestionProps) {
  const { brief, text, word, beep } = useIsle();
  const [options] = useState(() => mixed([{ text: q.right, why: '' }, ...q.wrong]));
  const [wrong, setWrong] = useState<readonly string[]>([]);
  const [done, setDone] = useState(false);
  const go = useRef<HTMLButtonElement>(null);
  useArrival('question');
  useEffect(() => {
    if (done) go.current!.focus();
  }, [done]);
  const press = (o: (typeof options)[number]) => {
    if (o.text === q.right) {
      setDone(true);
      onRight(wrong.length === 0);
    } else if (!wrong.includes(o.text)) {
      setWrong([...wrong, o.text]);
      beep(false);
    }
  };
  const last = q.wrong.find((w) => w.text === wrong.at(-1));
  const say = done ? q.rightWhy : !last ? '' : brief ? text['ask.look'] : `${last.why} ${text['ask.retry']}`;
  const { image } = q;
  return (
    <div className="two">
      {image && (
        <Sea w={320} h={185}>
          {wrong.length ? <Picture id={image.show} say={image.say} word={word} /> : <Picture id={image.ask} word={word} />}
        </Sea>
      )}
      <div className="card">
        <p className="soft">{count}</p>
        <h2>{q.text}</h2>
        <div className="opts">
          {options.map((o) => {
            const no = wrong.includes(o.text);
            const ok = done && o.text === q.right;
            return (
              <button key={o.text} className={`opt${ok ? ' ok' : no ? ' no' : ''}`} disabled={done} onClick={() => press(o)}>
                {ok ? '✓ ' : no && '✗ '}
                {o.text}
              </button>
            );
          })}
        </div>
        <p className="say" aria-live="polite">
          {say}
        </p>
        {done && (
          <button ref={go} className="btn" onClick={onNext}>
            {next}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- after a lesson ---------- */
export function LessonQuestions({ n }: { n: number }) {
  const { pack, boat, open } = useIsle();
  const lesson = pack.lessons[n]!;
  const [list] = useState(() => {
    const of = (id: string) => pack.questions.filter((q) => q.conceptId === id);
    // One from before, rather a topic that went wrong the last time. Never one that was not taught yet.
    const before = pack.lessons.slice(0, n).map((l) => l.conceptId).filter((id) => Object.hasOwn(boat.concepts, id));
    const again = before.findLast((id) => !boat.concepts[id]!.ok) ?? before.at(-1);
    return [...of(lesson.conceptId), ...(again ? mixed(of(again)).slice(0, 1) : [])];
  });
  const end = (results: readonly Result[]) =>
    open({ at: 'after', n, ok: results.every(([id, ok]) => id !== lesson.conceptId || ok) });
  return <Questions title={`${n + 1}. ${lesson.title}`} list={list} onEnd={end} />;
}

export function AfterLesson({ n, ok }: { n: number; ok: boolean }) {
  const isle = useIsle();
  const { pack, boat, text, open, toIsland } = isle;
  const { lessons } = pack;
  const lesson = lessons[n]!;
  const has = (id: string) => Object.hasOwn(boat.concepts, id);
  const next = lessons.findIndex((l) => !has(l.conceptId));
  useArrival('after');
  return (
    <>
      <Top />
      <Title>{fill(text['after.title'], { n: n + 1 })}</Title>
      <div className="two">
        <Course
          stops={[...lessons.map((l, i) => ({ id: l.conceptId, n: i + 1, done: has(l.conceptId) })), { id: 'game' }, { id: 'quiz' }]}
          next={next < 0 ? lessons.length : next}
        />
        <div className="card">
          <p>
            <strong>{`${ok ? '✓' : '↻'} ${fill(ok ? text['after.can'] : text['after.again'], { can: lesson.can })}`}</strong>
          </p>
          <Say>{text['after.rest']}</Say>
          <div className="row under">
            <button className="btn" onClick={() => open(next < 0 ? toGame(isle) : { at: 'lesson', n: next, k: 0 })}>
              {next < 0 ? text['after.game'] : fill(text['after.next'], { name: lessons[next]!.title })}
            </button>
            <button className="btn alt" onClick={toIsland}>
              {text['after.isle']}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------- the quiz, and «now I can…» ---------- */
/** One question for every topic. Each round brings other ones, as long as there are. */
export function Quiz({ round }: { round: number }) {
  const { pack, text, open } = useIsle();
  const list = pack.lessons.map(({ conceptId }) => {
    const own = pack.questions.filter((q) => q.conceptId === conceptId);
    return own[round % own.length]!;
  });
  return <Questions title={text.quiz} list={list} onEnd={(results) => open({ at: 'can', results })} />;
}

export function NowICan({ results, onMap }: { results: readonly Result[]; onMap: () => void }) {
  const isle = useIsle();
  const { pack, boat, text, word, open } = isle;
  useArrival('can');
  const lines = (good: boolean) =>
    results.filter(([, ok]) => ok === good).map(([id]) => <li key={id}>{`${good ? '✓' : '↻'} ${pack.lessons.find((l) => l.conceptId === id)!.can}`}</li>);
  const [can, again] = [lines(true), lines(false)];
  const shown = WIND.skills.filter((id) => Object.hasOwn(boat.skills, id));
  return (
    <>
      <Top />
      <Title>{text['can.title']}</Title>
      <div className="two">
        <div className="card">
          <ul className="can">{can.length ? can : <li>{text['can.all']}</li>}</ul>
          {again.length > 0 && (
            <>
              <h2>{text['can.again']}</h2>
              <ul className="can">{again}</ul>
            </>
          )}
        </div>
        <div className="card">
          {shown.length > 0 && (
            <>
              <h2>{text.shown}</h2>
              <ul className="can">
                {shown.map((id) => (
                  <li key={id}>{`★ ${word(`skill.${id}`)}`}</li>
                ))}
              </ul>
            </>
          )}
          <Say>{text['can.end']}</Say>
          <div className="row under">
            <button className="btn" onClick={() => open({ at: 'quiz' })}>
              {text['can.other']}
            </button>
            <button className="btn alt" onClick={() => open(toGame(isle))}>
              {text['can.play']}
            </button>
            <button className="btn alt" onClick={onMap}>
              {text.toMap}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
