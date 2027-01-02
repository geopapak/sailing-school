// The island itself: five lessons, the game and the quiz. Nothing is locked.
import { useArrival } from '../app/arrive';
import { Title } from '../ui/note';
import { fill } from '../ui/text';
import { Course, Icon } from './draw';
import { Say, STAGES, stageDone, toGame, useIsle } from './isle';

export function Stops({ onMap }: { onMap: () => void }) {
  const isle = useIsle();
  const { band, boat, pack, text, word, open } = isle;
  useArrival('island');
  const { lessons } = pack;
  const answered = (id: string) => (Object.hasOwn(boat.concepts, id) ? boat.concepts[id] : undefined);
  const next = lessons.findIndex((l) => !answered(l.conceptId));
  const stages = STAGES.filter((s) => stageDone(boat, s.mode)).length;
  const gameNext = next < 0 && stages < STAGES.length;
  const row = (id: string, title: string, state: string, go: () => void, look = '') => (
    <li key={id}>
      <button className={`isle stop ${look}`} onClick={go}>
        <Icon id={id} />
        <span>
          <strong>{title}</strong> <span className="soft">{state}</span>
        </span>
        {look.includes('next') && <span className="flag">{text['isle.next']}</span>}
      </button>
    </li>
  );
  return (
    <>
      <div className="row">
        <button className="btn alt" onClick={onMap}>
          {text.toMap}
        </button>
      </div>
      <Title>{text['island.wind']}</Title>
      <div className="two">
        <div>
          <Course
            stops={[
              ...lessons.map((l, i) => ({ id: l.conceptId, n: i + 1, done: !!answered(l.conceptId) })),
              { id: 'game' },
              { id: 'quiz' },
            ]}
            next={next >= 0 ? next : lessons.length + (gameNext ? 0 : 1)}
          />
          <div className="under">
            <Say>{text[next < 0 ? 'isle.done' : next > 0 || lessons.some((l) => answered(l.conceptId)) ? 'isle.some' : 'isle.new']}</Say>
            <button className="btn" onClick={() => open(next < 0 ? toGame(isle) : { at: 'lesson', n: next, k: 0 })}>
              {next < 0 ? text['after.game'] : fill(text['isle.go'], { name: lessons[next]!.title })}
            </button>
          </div>
        </div>
        <ol className="stops">
          {lessons.map((l, i) => {
            const done = answered(l.conceptId);
            const state = done ? text[done.ok ? 'isle.ok' : 'isle.again'] : fill(text['isle.lesson'], { n: i + 1 });
            return row(l.conceptId, `${i + 1}. ${l.title}`, state, () => open({ at: 'lesson', n: i, k: 0 }), i === next ? 'next' : '');
          })}
          {row(
            'game',
            word('title'),
            stages ? fill(text['isle.stages'], { n: stages }) : text['isle.game'],
            () => open(toGame({ band, boat })),
            gameNext ? 'next' : '',
          )}
          {row('quiz', text.quiz, text['isle.quiz'], () => open({ at: 'quiz' }))}
        </ol>
      </div>
    </>
  );
}
