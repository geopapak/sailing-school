// What each exercise shows. Pure: the same state gives the same picture.
import { memo } from 'react';
import type { GameWord, LessonStep } from '../content/types';
import { NO_GO, idealBoom, norm } from '../games/wind/physics';
import { around, At, f, Label, Mark, SeaBoat, sector, TopWind, TrimmedBoat, Waves, WindArrow, Zone } from './draw';
import {
  CHART, PIECE, agrees, isDead, manoeuvre, path, point,
  type Arrow, type Calls, type Circle, type HarbourId, type Harbours, type Manoeuvre, type Sides, type SignId, type Stop,
  type Trim, type Upwind,
} from './tries';

export type Word = (key: GameWord) => string;
type Live = LessonStep['live'];
const DASH = { fill: 'none', stroke: 'var(--deep)', strokeWidth: 2.5, strokeDasharray: '2 7', strokeLinecap: 'round' } as const;
const INK = { stroke: 'var(--ink)', strokeWidth: 2.5, strokeLinejoin: 'round' } as const;

/* ---------- W1 ---------- */
const HAIR = { fill: 'none', stroke: '#5a3a1c', strokeWidth: 5, strokeLinecap: 'round' } as const;
const SKIN = '#e8b98e';
const streams: Record<SignId, React.ReactNode> = {
  flag: (
    <>
      <circle cy="14" r="3.5" fill="var(--ink)" />
      <path d="M-1 13C-9 5 6-4-3-14S-4-30 2-33C12-25 4-16 10-6S4 7 1 13Z" fill="var(--hull)" {...INK} />
    </>
  ),
  water: [-22, -6, 10, 26].map((y, i) => (
    <path
      key={y}
      d={i % 2 ? `M-26 ${y}Q-13 ${y - 9} 0 ${y}T26 ${y}` : `M-18 ${y}Q-5 ${y - 9} 8 ${y}T32 ${y}`}
      fill="none" stroke="var(--deep)" strokeWidth="3.5" strokeLinecap="round"
    />
  )),
  feel: (
    <>
      <ellipse cy="6" rx="24" ry="12" fill="#f2811d" {...INK} />
      <path d="M-5-4V18M5-4V18" stroke="var(--ink)" strokeWidth="2" />
      <path d="M-9-3Q-15-16-8-27M-3-6Q-7-20 0-31M4-6Q3-19 9-27M9-2Q12-13 17-20" {...HAIR} />
      <circle cy="4" r="11" fill={SKIN} {...INK} />
      <path d="M-3 14L0 19L3 14" fill={SKIN} {...INK} strokeWidth="2" />
    </>
  ),
  vane: (
    <>
      <path d="M0 6C-7-2 5-9-2-18S-2-30 2-33C10-26 3-18 7-10S3 1 1 6Z" fill="#f2b705" {...INK} />
      <circle cy="7" r="4" fill="var(--ink)" />
    </>
  ),
};
const PLACES = [[60, 62], [300, 62], [60, 222]] as const;
/** A name next to the edge moves inwards: letters do not shrink with the picture. */
const inside = (x: number, text: string) => Math.max(text.length * 4.5, Math.min(360 - text.length * 4.5, x));
/** A long word goes on two lines. */
function lines(text: string) {
  const cut = text.length > 17 ? text.lastIndexOf(' ', 17) : -1;
  return cut > 0 ? [text.slice(0, cut), text.slice(cut + 1)] : [text];
}
export function ArrowScene({ s, live, word }: { s: Arrow; live: Live; word: Word }) {
  const wind = around(s.wind, 52);
  const ways = [[0, -66], [68, 5], [0, 76], [-68, 5]] as const;
  return (
    <>
      {s.signs.map((x, i) => {
        const [cx, cy] = PLACES[i]!;
        const odd = s.done && x.odd;
        const ok = agrees(s, x) && !odd;
        const name = live[x.id] ?? '';
        return (
          <g key={x.id}>
            <At x={cx} y={cy}>
              <circle
                r="46" fill="var(--card)" stroke={odd ? 'var(--hot)' : ok ? 'var(--go)' : 'var(--line)'} strokeWidth={ok ? 5 : 3}
                strokeDasharray={odd ? '7 6' : undefined}
              />
              {x.id === 'vane' ? (
                <SeaBoat h={315} wind={45} boom={45} k={1.5} />
              ) : (
                x.odd && (
                  <>
                    <rect x="-40" y="-2" width="26" height="34" fill="var(--line)" stroke="var(--ink)" strokeWidth="2" />
                    <path d="M-34 6h5M-26 6h5M-34 16h5M-26 16h5" stroke="var(--ink)" strokeWidth="3" />
                  </>
                )
              )}
              <g transform={`rotate(${x.to})`}>{streams[x.id]}</g>
            </At>
            {lines(odd ? `${name}: ${live.odd ?? ''}` : ok ? `✓ ${name}` : name).map((t, n) => (
              <Label key={n} x={inside(cx, t)} y={cy + 64} line={n}>
                {t}
              </Label>
            ))}
          </g>
        );
      })}
      <At x={212} y={220}>
        <circle r="52" fill="var(--card)" stroke="var(--ink)" strokeWidth="2.5" />
        {[...word('pic.compass')].map((t, i) => (
          <Label key={t} x={ways[i]![0]} y={ways[i]![1]}>
            {t}
          </Label>
        ))}
        {s.done && <path d={`M0 0L${f(wind[0])} ${f(wind[1])}`} stroke="var(--go)" strokeWidth="10" opacity=".4" />}
        <g transform={`rotate(${f(s.at)})`}>
          <path d="M0 40V-34M-15-20L0-40 15-20" fill="none" stroke="var(--deep)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </At>
    </>
  );
}

/* ---------- W2, W3 ---------- */
export function CircleScene({ s, word }: { s: Circle; word: Word }) {
  return (
    <>
      <At x={180} y={178}>
        {s.seen.map((i) => (
          <path
            key={i} d={sector(125, i * PIECE, (i + 1) * PIECE)} stroke="var(--bg)" strokeWidth="2"
            fill={isDead(i) ? 'url(#hatch)' : 'var(--go)'} opacity={isDead(i) ? 0.75 : 0.28}
          />
        ))}
        <circle r="128" fill="none" stroke="var(--deep)" strokeWidth="2" strokeDasharray="4 6" />
        <TrimmedBoat h={s.h} k={2} />
      </At>
      <TopWind word={word('pic.wind')} />
    </>
  );
}
const SECTORS = [['close', 45, 67.5], ['beam', 67.5, 112.5], ['broad', 112.5, 157.5], ['run', 157.5, 180]] as const;
export function SidesScene({ s, live, word }: { s: Sides; live: Live; word: Word }) {
  const twa = Math.abs(norm(s.h));
  const boom = Math.min(idealBoom(twa), Math.max(2, twa));
  return (
    <>
      <At x={180} y={176}>
        <Zone r={120} soft={0.55} />
        {SECTORS.flatMap(([id, a, b]) =>
          ([1, -1] as const).map((side) => {
            const seen = s.seen.includes(`${side > 0 ? 'port' : 'starboard'} ${id}`);
            const [x, y] = around(side * (id === 'run' ? 166 : (a + b) / 2), 98);
            return (
              <g key={`${id}${side}`}>
                <path
                  d={side > 0 ? sector(120, a, b) : sector(120, -b, -a)} fill="var(--go)" opacity={seen ? 0.3 : 0.05}
                  stroke="var(--deep)" strokeWidth="1.5"
                />
                {seen && (
                  <text className="lbl" x={f(x)} y={f(y + 5)}>
                    ✓
                  </text>
                )}
              </g>
            );
          }),
        )}
        <SeaBoat h={s.h} k={1.8} rot={(s.side === 'port' ? -1 : 1) * boom} flap={twa < NO_GO} />
      </At>
      <TopWind word={word('pic.wind')} />
      <Label x={66} y={40} look="sm">{live.starboard}</Label>
      <Label x={296} y={62} look="sm">{live.port}</Label>
    </>
  );
}
const harbourArt: Record<HarbourId, React.ReactNode> = {
  lighthouse: (
    <>
      <path d="M-9 20L-5-16H5L9 20Z" fill="#fff" {...INK} />
      <path d="M-7 8H7M-6-4H6" stroke="#c43d16" strokeWidth="5" />
      <path d="M-7-16H7L4-26H-4Z" fill="#f2b705" {...INK} />
    </>
  ),
  rock: <path d="M-24 18L-15-6L-5-14L3-3L12-10L24 18Z" fill="#8b9298" {...INK} />,
  pier: <path d="M-26 4H26V12H-26ZM-19 12V22M0 12V22M19 12V22" fill="#a8713a" {...INK} />,
  mill: (
    <>
      <path d="M-10 20L-7-6H7L10 20Z" fill="#fff" {...INK} />
      <path d="M-8-6L0-16L8-6Z" fill="#a8713a" {...INK} />
      <path d="M-16-22L16 6M16-22L-16 6M0-28V12M-20-8H20" stroke="var(--ink)" strokeWidth="2" />
    </>
  ),
};
const middle = ([x, y]: readonly [number, number]) => [180 + x, 176 + y] as const;
export function HarboursScene({ s, word }: { s: Harbours; word: Word }) {
  const way = (s.going ? s.p * s.p * (3 - 2 * s.p) : s.at ? 1 : 0) * 88;
  const [bx, by] = middle(around(s.h, way));
  return (
    <>
      <Waves rows="60 130 200 270 330" />
      <At x={180} y={176}>
        <Zone r={92} />
      </At>
      <Label x={180} y={108} look="sm">{word('pic.zone')}</Label>
      {s.list.map((x) => {
        const [hx, hy] = middle(around(x.at, 132));
        const seen = s.seen.includes(x.id);
        const low = x.at === 180; // its name goes to the side, or it leaves the picture
        const name = word(`pic.${x.id}`);
        const way = word(`pic.${point(Math.abs(x.at))}`);
        return (
          <g key={x.id}>
            {seen && <path d={`M180 176L${f(hx)} ${f(hy)}`} {...DASH} stroke="var(--go)" strokeWidth="3" />}
            <At x={hx} y={hy}>
              {harbourArt[x.id]}
            </At>
            <Label x={hx - (low ? 66 : 0)} y={hy + (low ? 6 : 38)}>
              {seen && '✓ '}
              {name}
            </Label>
            {seen && (
              <Label x={low ? hx - 66 : inside(hx, way)} y={hy + (low ? 24 : 55)} look="sm">
                {way}
              </Label>
            )}
          </g>
        );
      })}
      <At x={bx} y={by}>
        <TrimmedBoat h={s.h} k={1.35} />
      </At>
      <TopWind word={word('pic.wind')} />
    </>
  );
}

/* ---------- W4 ---------- */
/** The boat stays in the middle and the water runs past it, so speed is seen. */
function RunningWater({ h, way }: { h: number; way: number }) {
  const [x, y] = around(h, way * 90);
  const wrap = (v: number, size: number) => ((v % size) + size) % size;
  const d = Array.from({ length: 26 }, (_, i) => {
    const wx = wrap(i * 0.618 * 760 - x, 760) - 200;
    const wy = wrap((i * 340) / 26 - y, 340) - 10;
    return `M${f(wx)} ${f(wy)}q7-5 14 0t14 0`;
  });
  return <path d={d.join('')} fill="none" stroke="var(--deep)" opacity=".35" strokeWidth="2" />;
}
function Wake({ h, speed }: { h: number; speed: number }) {
  const [a, b] = [f(52 + speed * 30), f(56 + speed * 62)];
  return (
    <g transform={`rotate(${f(h)})`}>
      <path
        d={`M-10 46Q-14 ${a}-22 ${b}M10 46Q14 ${a} 22 ${b}M0 48V${f(50 + speed * 46)}`}
        fill="none" stroke="#fff" opacity={f(Math.min(0.9, speed * 1.6))} strokeWidth="3" strokeLinecap="round"
      />
    </g>
  );
}
export const SailScene = ({ s, k, tight, word }: { s: Trim | Stop; k: number; tight?: boolean; word: Word }) => (
  <>
    <RunningWater h={s.h} way={s.way} />
    <At x={180} y={158}>
      {s.h < 75 && <Zone r={120} soft={0.4} />}
      <Wake h={s.h} speed={s.speed} />
      <SeaBoat h={s.h} boom={s.boom} k={k} sheet tight={!!tight} />
    </At>
    <TopWind word={word('pic.wind')} />
  </>
);
/** What stays after W4: where the sail goes. Kids see three points of sail, the others three trims. */
export function SailsScene({ kids, word }: { kids: boolean; word: Word }) {
  const three = kids ? ([[50, 14], [90, 45], [180, 85]] as const) : ([[90, 80], [90, 45], [90, 14]] as const);
  return (
    <>
      <Waves rows="40 250" />
      <TopWind word={word('pic.wind')} />
      {three.map(([h, boom], i) => (
        <g key={i}>
          <At x={62 + i * 118} y={142}>
            <SeaBoat h={h} boom={boom} k={1.75} sheet tight={!kids && i === 2} />
          </At>
          {word(`pic.sail.${i as 0 | 1 | 2}`).split(' ').map((w, n) => (
            <Label key={w} x={62 + i * 118} y={218} line={n}>
              {w}
            </Label>
          ))}
        </g>
      ))}
    </>
  );
}

/* ---------- W5 ---------- */
export function UpwindScene({ s, word }: { s: Upwind; word: Word }) {
  const [bx, by] = CHART.buoy;
  return (
    <>
      <Waves rows="110 210 310 380" />
      <polyline points={[...s.track, [s.x, s.y] as const].map((p) => p.map(f).join(',')).join(' ')} {...DASH} strokeWidth="3" />
      <circle cx={bx} cy={by} r={CHART.near} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeDasharray="5 4" />
      <Mark x={bx} y={by} text={1} done={s.done} next />
      <At x={s.x} y={s.y}>
        <Zone r={78} />
      </At>
      {s.y > 120 && (
        <Label x={Math.max(58, Math.min(302, s.x))} y={s.y - 84} look="sm">
          {word('pic.zone')}
        </Label>
      )}
      <At x={s.x} y={s.y}>
        <TrimmedBoat h={s.h} k={1.15} />
      </At>
      <WindArrow x={330} y={34} word={word('pic.wind')} />
    </>
  );
}
const PATHS = { tack: path('tack'), gybe: path('gybe') };
const GHOSTS = { tack: [0.06, 0.5, 0.94], gybe: [0.06, 0.44, 0.94] };
export function CompareScene({ kind, p, word }: { kind: Manoeuvre; p: number; word: Word }) {
  const all = PATHS[kind].map(([x, y]) => [180 + x * 1.15, (kind === 'tack' ? 168 : 150) + y * 1.15] as const);
  return (
    <>
      <Waves rows="70 150 230" />
      <path d={`M${all.map((q) => q.map(f).join(' ')).join('L')}`} {...DASH} />
      {(p < 1 ? [p] : GHOSTS[kind]).map((q) => {
        const m = manoeuvre(kind, q);
        const [x, y] = all[Math.round(q * (all.length - 1))]!;
        return (
          <At key={p < 1 ? 'now' : q} x={x} y={y}>
            <SeaBoat h={m.h} k={1.25} rot={m.boom} flap={m.flap} />
          </At>
        );
      })}
      {kind === 'gybe' && p > 0.46 && <Label x={180} y={286}>{word('pic.fast')}</Label>}
      <TopWind word={word('pic.wind')} />
    </>
  );
}
const SEA = `M-180 232q22-10 45 0${'t45 0'.repeat(15)}V900H-180Z`;
/** From behind: the boom is at head height until you duck. */
export const CallsScene = memo(function CallsScene({ s, kids, word }: { s: Calls; kids: boolean; word: Word }) {
  const duck = s.said.includes('duck') && s.swing < 1;
  const bx = f(182 + 96 * (2 * s.swing - 1));
  // Sits on the side away from the sail, ducks while the boom goes over, then sits on the other side.
  const y = duck ? 168 : 138; // head
  const across = f(-102 * s.swing);
  const jacket = duck ? [206, 214, 252, 222, 240, 212] : [212, 222, 244, 226, 238, 218];
  return (
    <>
      <path d="M182 24V196" stroke="var(--ink)" strokeWidth="5" />
      <path d={`M182 30L${bx} 126L182 122Z`} fill="var(--sail)" stroke="var(--ink)" strokeWidth="2.5" />
      <path d={`M182 124L${bx} 128`} stroke="var(--ink)" strokeWidth="7" strokeLinecap="round" />
      {s.said.includes('sheet') && <path d={`M${f(182 + (bx - 182) * 0.6)} 127L196 190`} stroke="var(--hot)" strokeWidth="3" />}
      <g transform={`translate(${across})`}>
        <path d={`M${jacket[0]} 196L${jacket[1]} ${y + 20}H${jacket[2]}L250 196Z`} fill="#f2811d" {...INK} />
        <path d={`M${jacket[3]} ${y + 24}V192M${jacket[4]} ${y + 24}V192M${jacket[5]} ${y + 40}H250`} stroke="var(--ink)" strokeWidth="2" />
        {kids && <path d="M222 196Q231 206 240 196" fill="none" stroke="var(--ink)" strokeWidth="2.5" />}
        <circle cx="233" cy={y} r="16" fill={SKIN} {...INK} />
        <path d={`M218 ${y - 5}Q233 ${y - 24} 248 ${y - 5}`} fill="#5a3a1c" {...INK} />
      </g>
      <path d="M104 192H262L244 236H122Z" fill="var(--hull)" {...INK} strokeWidth="3" />
      <path d={SEA} fill="var(--sea)" stroke="var(--deep)" strokeWidth="3" />
      {s.said.includes('shout') && !s.swing && (
        <g className="bubble">
          <path
            d="M262 62H350Q356 62 356 68V92Q356 98 350 98H284L262 108L266 98Q258 97 258 90V68Q258 62 264 62Z"
            fill="var(--card)" stroke="var(--ink)" strokeWidth="2"
          />
          <Label x={307} y={85} look="flat">{word('pic.shout')}</Label>
        </g>
      )}
      <Label x={182} y={268}>{word('pic.boom')}</Label>
    </>
  );
});
