// Drawings from the approved prototypes. Decorative unless the caller gives them a name.
import type { ReactNode } from 'react';

const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** Seen from above. `heading` is the angle of the bow to the wind, which blows from the top. */
export function Boat({ heading, boom = 0, scale = 1, sail = true }: { heading: number; boom?: number; scale?: number; sail?: boolean }) {
  const angle = norm(heading);
  const side = angle < 0 ? -1 : 1;
  const turn = -side * Math.min(boom, Math.max(Math.abs(angle), 2));
  return (
    <g transform={`rotate(${heading}) scale(${scale})`} strokeWidth="2" className="ink">
      <path className="hull" d="M0-22C9-12 10 4 7 18H-7C-10 4-9-12 0-22Z" />
      {sail && (
        <g transform={`translate(0 -7) rotate(${turn})`}>
          <path className="sail" d={`M0 0Q${side * 8} 12 0 27Z`} />
          <path d="M0 0V27" strokeWidth="2.5" />
        </g>
      )}
    </g>
  );
}

export const Round = ({ children }: { children: ReactNode }) => (
  <svg viewBox="-36 -36 72 72" aria-hidden="true">
    <circle className="water" r="34" />
    {children}
  </svg>
);

export function Buoy({ face }: { face: boolean }) {
  return (
    <svg viewBox="0 0 64 72" aria-hidden="true" className="ink" fill="none">
      <path d="M32 4V14" strokeWidth="3" />
      <path d="M32 4L46 9 32 14Z" fill="#f2b705" strokeWidth="2" />
      <path d="M32 14C50 18 54 40 52 54H12C10 40 14 18 32 14Z" fill="#e0552b" strokeWidth="3" />
      <path d="M12 44H52" stroke="#fff" strokeWidth="8" className="plain" />
      {face && (
        <g stroke="#000" className="plain">
          <circle cx="25" cy="31" r="3.5" fill="#000" stroke="none" />
          <circle cx="39" cy="31" r="3.5" fill="#000" stroke="none" />
          <path d="M25 37Q32 42 39 37" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      <path className="deep" d="M4 58Q14 52 24 58T44 58T62 58" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

const line = { fill: 'none', strokeWidth: 4, strokeLinecap: 'round' } as const;
export const islandArt = {
  wind: <Boat heading={60} boom={25} />,
  boat: <Boat heading={0} sail={false} />,
  knots: <path className="ink" {...line} d="M-22 10C-22-18 8-18 8 2S-14 20-8 2 24-14 22 12" />,
  anchor: (
    <g className="ink" {...line}>
      <path d="M0-12V20M-9-4H9M-18 6Q-14 20 0 20Q14 20 18 6" />
      <circle cy="-17" r="5" />
    </g>
  ),
  safety: <circle className="buoy-ring" r="17" fill="none" strokeWidth="10" />,
};
export type IslandArt = keyof typeof islandArt;
