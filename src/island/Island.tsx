// The island «The wind and the sails» (S-007). Loaded when it opens, as its own piece of the app.
import { useState } from 'react';
import type { AgeBand, Pack } from '../content/types';
import type { Boat } from '../progress/types';
import { beep, wakeSound } from '../ui/sound';
import { textFor } from '../ui/text';
import { Hatch } from './draw';
import { Intro, Play, Stages } from './Game';
import { IsleProvider, type Isle, type Place } from './isle';
import './island.css';
import { Lesson } from './Lesson';
import { AfterLesson, LessonQuestions, NowICan, Quiz } from './Questions';
import { Stops } from './Stops';

export interface IslandProps {
  boat: Boat;
  band: AgeBand;
  pack: Pack;
  /** One step deeper than the island: a lesson, the game or the quiz. */
  inside: boolean;
  onInside: () => void;
  onIsland: () => void;
  onMap: () => void;
  onLearn: Isle['learn'];
}
export default function Island({ boat, band, pack, inside, onInside, onIsland, onMap, onLearn }: IslandProps) {
  const [{ place, visit }, go] = useState<{ place: Place | null; visit: number }>({ place: null, visit: 0 });
  const [rounds, setRounds] = useState(0);
  const { brief: short, texts } = pack.game;
  const brief = band === 'kids' && boat.prefs.brief;
  const { sound } = boat.prefs;
  const isle: Isle = {
    band,
    boat,
    pack,
    text: textFor(band),
    brief,
    word: (key) => (brief && short?.[key]) || texts[key],
    learn: onLearn,
    open(next) {
      // A new visit starts afresh, also when it is the same screen again.
      go((was) => ({ place: next, visit: was.visit + 1 }));
      if (next.at === 'quiz') setRounds((n) => n + 1);
      onInside();
    },
    toIsland: onIsland,
    beep: (good) => sound && beep(good),
  };
  const screen = () => {
    if (!inside || !place) return <Stops onMap={onMap} />;
    switch (place.at) {
      case 'lesson':
        return <Lesson key={visit} n={place.n} k={place.k} />;
      case 'questions':
        return <LessonQuestions key={visit} n={place.n} />;
      case 'after':
        return <AfterLesson n={place.n} ok={place.ok} />;
      case 'stages':
        return <Stages />;
      case 'intro':
        return <Intro key={visit} mode={place.mode} />;
      case 'play':
        return <Play key={visit} mode={place.mode} />;
      case 'quiz':
        return <Quiz key={visit} round={rounds - 1} />;
      case 'can':
        return <NowICan results={place.results} onMap={onMap} />;
    }
  };
  return (
    <IsleProvider value={isle}>
      <div data-sail={boat.sail} onClickCapture={sound ? () => void wakeSound() : undefined}>
        <Hatch />
        {screen()}
      </div>
    </IsleProvider>
  );
}
