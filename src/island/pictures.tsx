// Pictures of the questions, ages 8–12, from the approved prototype. Content names them (PICTURES).
import type { ReactNode } from 'react';
import type { PictureId } from '../content/types';
import { At, Label, SeaBoat, WindArrow } from './draw';
import type { Word } from './scenes';

const HOT = { fill: 'none', stroke: 'var(--hot)', strokeWidth: 4, strokeDasharray: '8 6' } as const;
const Boat = ({ x, y, ...boat }: { x: number; y: number } & Parameters<typeof SeaBoat>[0]) => (
  <At x={x} y={y}>
    <SeaBoat k={2.1} {...boat} />
  </At>
);
const Turn = ({ d }: { d: string }) => <path d={d} fill="none" stroke="var(--deep)" strokeWidth="4" />;
const Compass = ({ word }: { word: Word }) => (
  <>
    <circle cx="160" cy="90" r="58" fill="var(--card)" stroke="var(--ink)" strokeWidth="3" />
    {[...word('pic.compass')].map((t, i) => (
      <Label key={t} x={[160, 234, 160, 86][i]!} y={[22, 96, 166, 96][i]!}>
        {t}
      </Label>
    ))}
    <path d="M160 45L172 90 160 135 148 90Z" fill="var(--hull)" stroke="var(--ink)" strokeWidth="2" />
  </>
);
const flag = (
  <>
    <path d="M120 170V24" stroke="var(--ink)" strokeWidth="5" />
    <path d="M122 28Q160 14 190 34T250 34V84Q220 98 190 82T122 78Z" fill="var(--hull)" stroke="var(--ink)" strokeWidth="3" />
  </>
);
const beam = <Boat x={170} y={92} h={90} boom={45} />;
const run = <Boat x={170} y={82} h={180} boom={85} />;
const boomOver = (
  <>
    <Boat x={160} y={84} h={172} boom={70} />
    <path d="M110 60Q160 12 212 60M200 46L213 61 194 64" {...HOT} />
  </>
);

/** Where the wind arrow stands. Nothing: the picture has none, or draws its own. */
const WIND: Partial<Record<PictureId, number>> = {
  'bow-to-wind': 250, luffing: 250, stuck: 250, 'stuck-out': 250,
  beam: 60, 'beam-name': 60, run: 60, 'run-name': 60, 'run-bare': 60, 'run-open': 60, 'beam-eased': 60, 'turn-then-ease': 50, tack: 60,
};
function art(id: PictureId, word: Word): ReactNode {
  switch (id) {
    case 'compass':
      return <Compass word={word} />;
    case 'compass-north':
      return (
        <>
          <Compass word={word} />
          <WindArrow x={160} y={62} />
        </>
      );
    case 'flag':
      return flag;
    case 'flag-wind':
      return (
        <>
          {flag}
          <path d="M20 60H95M80 46L96 60 80 74" fill="none" stroke="var(--deep)" strokeWidth="6" />
        </>
      );
    case 'bow-to-wind':
      return <Boat x={150} y={108} h={0} bare k={2.2} />;
    case 'luffing':
      return <Boat x={150} y={98} h={0} boom={12} k={2.2} />;
    case 'stuck':
      return <Boat x={150} y={100} h={0} boom={20} k={2.2} />;
    case 'stuck-out':
      return <Boat x={150} y={98} h={62} boom={22} k={2.2} />;
    case 'beam':
    case 'beam-name':
      return beam;
    case 'run':
    case 'run-name':
    case 'run-open':
      return run;
    case 'run-bare':
      return <Boat x={170} y={82} h={180} bare />;
    case 'beam-eased':
      return <Boat x={170} y={90} h={90} boom={82} />;
    case 'turn-then-ease':
      return (
        <>
          {/* It turns away from its boom. Toward it would be a gybe. */}
          <Boat x={130} y={86} h={172} boom={82} k={1.5} />
          <Boat x={238} y={90} h={80} boom={78} k={1.5} />
          <Turn d="M165 90H188M180 82L189 90 180 98" />
        </>
      );
    case 'bow-stern':
      return (
        <>
          <Boat x={160} y={95} h={0} bare k={2.4} />
          <Label x={160} y={24}>{word('pic.bow')}</Label>
          <Label x={160} y={170}>{word('pic.stern')}</Label>
        </>
      );
    case 'tack':
      return (
        <>
          <Boat x={110} y={115} h={-50} boom={14} k={1.4} />
          <Boat x={230} y={115} h={50} boom={14} k={1.4} />
          <Turn d="M135 60Q170 25 205 60M192 48L206 61 188 66" />
        </>
      );
    case 'boom-over':
    case 'duck':
      return boomOver;
  }
}
export const Picture = ({ id, say, word }: { id: PictureId; say?: string | undefined; word: Word }) => (
  <>
    {WIND[id] && <WindArrow x={WIND[id]} y={id === 'tack' ? 50 : 60} word={word('pic.wind')} />}
    {art(id, word)}
    {say && (id === 'compass-north' ? <Label x={226} y={24}>{say}</Label> : <Label x={160} y={178}>{say}</Label>)}
  </>
);
