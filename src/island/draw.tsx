// Pieces of every drawing on the island. Everything is seen from above, so a flag, hair and ripples
// stream the same way as the wind arrow. Decorative: the line under a picture says what it shows.
import { memo, type ReactNode } from 'react';
import { idealBoom, norm, sailState } from '../games/wind/physics';
import { islandArt, Round, type IslandArt } from '../ui/art';

/** One decimal is enough, and keeps the page small. */
export const f = (n: number) => Number(n.toFixed(1));
const rad = (deg: number) => (deg * Math.PI) / 180;
/** A point around (0, 0), `deg` clockwise from the top. */
export const around = (deg: number, r: number) => [Math.sin(rad(deg)) * r, -Math.cos(rad(deg)) * r] as const;

export const At = ({ x, y, children }: { x: number; y: number; children: ReactNode }) => (
  <g transform={`translate(${f(x)} ${f(y)})`}>{children}</g>
);
/** `line`: 1 for the second line of a name. Counted in letters, because they stay big when the picture shrinks. */
export const Label = ({ x, y, line = 0, look = '', children }: { x: number; y: number; line?: number; look?: string; children: ReactNode }) => (
  <text className={`lbl halo ${look}`} x={f(x)} y={f(y)} dy={line ? `${line * 1.15}em` : undefined}>
    {children}
  </text>
);
/** The stripes of the no-go zone. Once per page: every picture uses them. */
export const Hatch = () => (
  <svg className="sr" aria-hidden="true">
    <defs>
      <pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 0V9" stroke="var(--hot)" strokeWidth="3" />
      </pattern>
    </defs>
  </svg>
);
const HATCH = 'url(#hatch)';

export function sector(r: number, from: number, to: number) {
  const p = (d: number) => around(d, r).map(f).join(' ');
  return `M0 0L${p(from)}A${r} ${r} 0 0 1 ${p(to)}Z`;
}
export const Zone = ({ r, wind = 0, soft = 0.5 }: { r: number; wind?: number; soft?: number }) => (
  <path d={sector(r, wind - 45, wind + 45)} fill={HATCH} opacity={soft} />
);

/** The one wind arrow of the app: it flies with the wind, its tail is where the wind comes from. */
export const WindArrow = memo(function WindArrow({ x, y, wind = 0, word }: { x: number; y: number; wind?: number; word?: string }) {
  return (
    <At x={x} y={y}>
      <g transform={`rotate(${f(wind)})`}>
        <path d="M0-20V14M-9 4L0 17 9 4" fill="none" stroke="var(--deep)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {word && (x > 300 ? <Label x={352 - x} y={40} look="end">{word}</Label> : <Label x={0} y={38}>{word}</Label>)}
    </At>
  );
});
export const TopWind = ({ word }: { word: string }) => (
  <>
    <WindArrow x={180} y={24} />
    <Label x={197} y={26} look="start">
      {word}
    </Label>
  </>
);

interface SeaBoatProps {
  h: number; // heading on the screen
  wind?: number; // where the wind comes from
  boom?: number;
  k?: number; // scale
  sheet?: boolean; // shows the rope
  tight?: boolean;
  bare?: boolean; // no sail
  rot?: number; // sets the boom by hand, for manoeuvres
  flap?: boolean;
}
export function SeaBoat({ h, wind = 0, boom = 0, k = 1, sheet, tight, bare, rot, flap }: SeaBoatProps) {
  const a = norm(h - wind);
  const side = a < 0 ? -1 : 1;
  const twa = Math.abs(a);
  const state = sailState(twa, boom);
  const luff = flap ?? (rot === undefined && (state === 'dead' || state === 'luff'));
  const turn = rot ?? -side * Math.min(boom, Math.max(twa, 2));
  const q = rot === undefined ? side : -Math.sign(rot) || 1;
  const end = around(turn, -23);
  return (
    <g transform={`rotate(${f(h)}) scale(${k})`} stroke="var(--ink)" strokeWidth="2">
      <path d="M0-22C9-12 10 4 7 18H-7C-10 4-9-12 0-22Z" fill="var(--hull)" />
      {sheet && <path d={`M${f(end[0])} ${f(end[1] - 7)}L0 13`} stroke="var(--hot)" strokeWidth="1.6" fill="none" />}
      {!bare && (
        <g transform={`translate(0 -7) rotate(${f(turn)})`}>
          <g className={luff ? 'flap' : undefined}>
            <path
              d={luff ? `M0 0Q${q * 7} 5 ${-q} 10T0 19T0 27Z` : `M0 0Q${q * (tight ? 4 : 8)} 12 0 27Z`}
              fill="var(--sail)"
            />
          </g>
          {luff && <path className="puff" d={`M${q * 9} 8l${q * 5} 2M${q * 9} 15l${q * 6} 2M${q * 8} 22l${q * 5} 2`} strokeWidth="1.6" fill="none" />}
          <path d="M0 0V27" strokeWidth="2.5" />
        </g>
      )}
    </g>
  );
}
/** A boat whose sail is right for where it points. */
export const TrimmedBoat = (p: Omit<SeaBoatProps, 'boom'>) => <SeaBoat {...p} boom={idealBoom(Math.abs(norm(p.h - (p.wind ?? 0))))} />;

export const Mark = memo(function Mark({ x, y, text, done, next }: { x: number; y: number; text: number; done?: boolean; next?: boolean }) {
  return (
    <At x={x} y={y}>
      <circle r="11" fill={done ? 'var(--go)' : '#f2b705'} stroke="var(--ink)" strokeWidth={next ? 3.5 : 2} />
      <text className={done ? 'lbl num done' : 'lbl num'} y="5">
        {done ? '✓' : text}
      </text>
    </At>
  );
});
/** Longer than the picture on both sides: a wide screen shows more sea. `rows` like "110 235". */
export const Waves = memo(function Waves({ rows }: { rows: string }) {
  const d = rows.split(' ').map((y) => `M-360 ${y}q45-8 90 0${'t90 0'.repeat(11)}`);
  return <path d={d.join('')} fill="none" stroke="var(--deep)" opacity=".22" strokeWidth="2" />;
});

/* ---------- small round pictures for lists ---------- */
const LINE = { fill: 'none', stroke: 'var(--ink)', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const art = {
  'wind.direction': (
    <path d="M0-23V19M-12 7L0 22 12 7" {...LINE} stroke="var(--deep)" strokeWidth="6" />
  ),
  'wind.no-go': (
    <>
      <path d={sector(33, -45, 45)} fill={HATCH} />
      <At x={0} y={8}>
        <SeaBoat h={0} boom={12} k={0.9} />
      </At>
    </>
  ),
  'wind.points-of-sail': (
    <>
      <At x={-15} y={-6}>
        <SeaBoat h={50} boom={14} k={0.72} />
      </At>
      <At x={15} y={8}>
        <SeaBoat h={180} boom={85} k={0.72} />
      </At>
    </>
  ),
  'wind.trim': (
    <At x={0} y={-2}>
      <SeaBoat h={90} boom={45} k={1.15} sheet />
    </At>
  ),
  'wind.manoeuvres': (
    <>
      <path d="M-14 26L14 4L-10-20" {...LINE} strokeDasharray="1 8" />
      <At x={-8} y={-17}>
        <SeaBoat h={-45} boom={12} k={0.62} />
      </At>
    </>
  ),
  game: (
    <>
      <path d="M-12 24V-22M-12-20L16-11L-12-2" {...LINE} fill="#f2b705" />
      <path d="M-26 25Q-13 17 0 25T26 25" fill="none" stroke="var(--deep)" strokeWidth="4" />
    </>
  ),
  quiz: (
    <>
      <path d="M-10-10Q-10-22 1-22T12-10Q12-2 1 2V9" {...LINE} strokeWidth="5" />
      <circle cx="1" cy="20" r="3.6" fill="var(--ink)" />
    </>
  ),
};
export type ArtId = keyof typeof art;
const isArt = (id: string): id is ArtId => Object.hasOwn(art, id);
const artOf = (id: string) => (isArt(id) ? art[id] : islandArt.wind);
export const Icon = ({ id }: { id: ArtId | (string & {}) }) => <Round>{artOf(id)}</Round>;
export const Ring = () => <Round>{islandArt['safety' satisfies IslandArt]}</Round>;

/**
 * The island as a beat to windward: each stop is a tack on a true 45° zigzag towards the wind.
 * `next` is the one to go to, and the boat is on the leg that leads there.
 */
export function Course({ stops, next }: { stops: { id: string; n?: number; done?: boolean }[]; next: number }) {
  const at = (i: number) => [46 + i * 42, i % 2 ? 48 : 90] as const;
  const [x0, y0] = at(0);
  const [x, y] = at(next);
  const up = next % 2 === 1;
  return (
    <svg className="sea" viewBox="0 0 360 144" aria-hidden="true">
      <Waves rows="24 72 120" />
      <path
        d={`M${x0 - 26} ${y0 + 26}L${stops.map((_, i) => at(i).join(' ')).join('L')}`}
        fill="none" stroke="var(--deep)" strokeWidth="2.5" strokeDasharray="2 7" strokeLinecap="round"
      />
      {stops.map((s, i) =>
        s.n ? (
          <Mark key={s.id} x={at(i)[0]} y={at(i)[1]} text={s.n} done={!!s.done} next={i === next} />
        ) : (
          <At key={s.id} x={at(i)[0]} y={at(i)[1]}>
            <circle r="14" fill="var(--card)" stroke="var(--ink)" strokeWidth={i === next ? 3.5 : 2} />
            <g transform="scale(.36)">{artOf(s.id)}</g>
          </At>
        ),
      )}
      <At x={x - 21} y={y + (up || next === 0 ? 21 : -21)}>
        <SeaBoat h={up || next === 0 ? 45 : 135} wind={90} boom={12} k={0.72} />
      </At>
      <WindArrow x={334} y={70} wind={90} />
    </svg>
  );
}
