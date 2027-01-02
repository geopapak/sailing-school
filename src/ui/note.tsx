// The one place for app messages, under the title of every screen (prototype app-messages-2026-11).
import { createContext, useContext, useId, type ReactNode } from 'react';
import type { AgeBand } from '../content/types';
import { Buoy } from './art';
import { ui } from './text';

const LINES = {
  warn: 'M28 12L50 52H6ZM28 28V38M28 45V46',
  turn: 'M46 24A20 20 0 1 0 48 40M46 10V24H32',
  up: 'M28 54V16M12 30L28 14L44 30',
  ok: 'M10 34L23 47L46 18',
  net: 'M8 26Q28 8 48 26M16 36Q28 25 40 36M28 46V47M8 10L48 52',
};
export interface NoteData {
  icon: keyof typeof LINES;
  title: string;
  body: string;
  /** Something may be lost: a border, and never the buoy instead of the sign. */
  hot?: boolean;
  actions?: ReactNode;
}

export function Note({ note, band }: { note: NoteData; band: AgeBand | '' }) {
  const title = useId();
  return (
    <section className={note.hot ? 'note hot' : 'note'} aria-labelledby={title}>
      {band === 'kids' && note.icon !== 'warn' ? (
        <Buoy face />
      ) : (
        <svg viewBox="0 0 56 63" aria-hidden="true">
          <path className="line" d={LINES[note.icon]} />
        </svg>
      )}
      <div>
        <h2 id={title}>{note.title}</h2>
        <p>{note.body}</p>
        {note.actions}
      </div>
    </section>
  );
}

const Slot = createContext<ReactNode>(null);
export const NoteSlot = Slot.Provider;

/** Every screen has this, so a message can never end up below the content. */
export function Title({ children }: { children: ReactNode }) {
  return (
    <>
      <h1 tabIndex={-1}>{children}</h1>
      {useContext(Slot)}
    </>
  );
}

/** Ages 8–12: what may lose progress is done together with a grown-up. */
export function Grown({ band, children }: { band: AgeBand | ''; children: ReactNode }) {
  if (band !== 'kids') return children;
  return (
    <details>
      <summary>{ui.withAdult}</summary>
      {children}
    </details>
  );
}
