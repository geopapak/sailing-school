// Opens the island: its words and its code come when it is asked for. What can go wrong has its own
// message (app-messages-2026-11: 2, 2β, and the one for progress that is not saved).
import { useEffect, useEffectEvent, useState } from 'react';
import { loadPack } from '../content';
import { PATIENCE } from '../content/loader';
import type { AgeBand, Pack } from '../content/types';
import type { IslandProps } from '../island/Island';
import { Grown, Note, Title, type NoteData } from '../ui/note';
import { textFor } from '../ui/text';
import { useArrival } from './arrive';
import type { Backup } from './backup';
import { islandReloads } from './updates';

type Code = typeof import('../island/Island').default;
interface Ready {
  status: 'ok';
  pack: Pack;
  Island: Code;
}
type Result = Ready | { status: 'offline' | 'stale' };
const opened = new Map<AgeBand, Ready>(); // opens at once the next time

async function code(): Promise<Code | 'offline' | 'stale'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'offline'>((done) => {
    timer = setTimeout(() => done('offline'), PATIENCE);
  });
  try {
    return await Promise.race([import('../island/Island').then((m) => m.default), late]);
  } catch {
    return navigator.onLine ? 'stale' : 'offline'; // the file of an older version is gone
  } finally {
    clearTimeout(timer);
  }
}
async function openIsland(band: AgeBand): Promise<Result> {
  const [found, Island] = await Promise.all([loadPack('el', band, 'wind'), code()]);
  if (found.status === 'offline' || Island === 'offline') return { status: 'offline' };
  if (found.status !== 'ok' || Island === 'stale') return { status: 'stale' };
  const ready: Ready = { status: 'ok', pack: found.pack, Island };
  opened.set(band, ready);
  return ready;
}

interface GateProps extends Omit<IslandProps, 'pack'> {
  /** Everything is on the device: a reload loses nothing. */
  saved: boolean;
  backup: Backup;
}
export function IslandGate({ saved, backup, ...island }: GateProps) {
  const { boat, band, onMap } = island;
  const [result, setResult] = useState<Result | null>(() => opened.get(band) ?? null);
  const arrived = useEffectEvent((found: Result) => {
    if (found.status === 'ok') islandReloads.opened();
    // The page goes away: it keeps saying that it loads.
    if (found.status === 'stale' && saved && islandReloads.reload(boat.id, false)) return;
    setResult(found);
  });
  useEffect(() => {
    if (result) return;
    let live = true;
    void openIsland(band).then((found) => live && arrived(found));
    return () => void (live = false);
  }, [result, band]);
  useArrival(result?.status === 'ok' ? null : (result?.status ?? 'loading'));
  if (result?.status === 'ok') return <result.Island {...island} pack={result.pack} />;

  const text = textFor(band);
  const lost = result?.status === 'stale' && !saved;
  const reopen = () => void islandReloads.reload(boat.id, true);
  const note = ((): NoteData | null => {
    if (!result) return null;
    if (result.status === 'offline') {
      const actions = (
        <button className="btn" onClick={() => setResult(null)}>
          {text['off.retry']}
        </button>
      );
      return { icon: 'net', title: text['off.title'], body: text['off.body'], actions };
    }
    if (lost) return { icon: 'warn', hot: true, title: text['lost.title'], body: text['lost.body'], actions: <Lost band={band} backup={backup} onOpen={reopen} /> };
    if (islandReloads.get() > 1) return { icon: 'net', title: text['stale2.title'], body: text['stale2.body'] };
    const actions = (
      <button className="btn" onClick={reopen}>
        {text['stale.open']}
      </button>
    );
    return { icon: 'turn', title: text['stale.title'], body: text['stale.body'], actions };
  })();
  return (
    <>
      <div className="row">
        <button className="btn alt" onClick={onMap}>
          {text.toMap}
        </button>
      </div>
      {/* Two messages about progress that is not saved would be one too many. */}
      {lost ? <h1 tabIndex={-1}>{text['island.wind']}</h1> : <Title>{text['island.wind']}</Title>}
      <p className="sr" role="status">
        {note?.title}
      </p>
      {note ? <Note note={note} band={band} /> : <p>{text.loading}</p>}
    </>
  );
}

function Lost({ band, backup, onOpen }: { band: AgeBand; backup: Backup; onOpen: () => void }) {
  const text = textFor(band);
  const [line, setLine] = useState('');
  const give = async () => {
    const result = await backup.give();
    if (result) setLine(text[`export.${result}`]);
  };
  return (
    <Grown band={band}>
      <div className="row">
        <button className="btn" disabled={!backup.ready} onClick={() => void give()}>
          {text['lost.keep']}
        </button>
        <button className="btn alt" onClick={onOpen}>
          {text['lost.open']}
        </button>
      </div>
      {line && <p role="status">{line}</p>}
    </Grown>
  );
}
