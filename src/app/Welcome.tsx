import { useState, type ChangeEvent } from 'react';
import type { LiveStore } from '../progress/store';
import { Boat as BoatArt, Round } from '../ui/art';
import { Title } from '../ui/note';
import { fill, ui } from '../ui/text';
import { readBackup, refusedLine } from './backup';

const READ = 1500; // long enough to see that the boats came

/** First start from the icon: the browser's progress is not here (iPhone), so ask for the backup. */
export function Welcome({ store, onNew, onCame }: { store: LiveStore; onNew: () => void; onCame: () => void }) {
  const [said, setSaid] = useState({ text: '', n: 0 });
  const [busy, setBusy] = useState(false);
  const bring = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    const result = await readBackup(store, file);
    input.value = '';
    const came = result.status === 'ok' ? result.came : 0;
    const text =
      result.status !== 'ok'
        ? refusedLine(ui, result.status)
        : came === 1
          ? ui.welcomeCameOne
          : fill(ui.welcomeCame, { came });
    setSaid((was) => ({ text, n: was.n + 1 }));
    if (came > 0) setTimeout(onCame, READ);
    else setBusy(false);
  };
  return (
    <>
      <Title>{ui.welcome}</Title>
      <div className="isles" data-sail="white">
        <button className="isle open" disabled={busy} onClick={onNew}>
          <Round>
            <BoatArt heading={60} boom={25} />
          </Round>
          <span>
            <strong>{ui.newBoat}</strong> <span className="soft">{ui.welcomeNew}</span>
          </span>
        </button>
        <label className="isle open pick-file">
          <Round>
            <path className="ink" fill="none" strokeWidth="4" strokeLinejoin="round" d="M-16 18V-18H8L16-10V18ZM-8 2H8M-8 10H8" />
          </Round>
          <span>
            <strong>{ui.welcomeBackup}</strong> <span className="soft">{ui.withAdult}</span>
          </span>
          <input type="file" accept=".txt,text/plain" disabled={busy} onChange={(e) => void bring(e)} />
        </label>
      </div>
      <p className="say" aria-live="polite">
        <span key={said.n}>{said.text}</span>
      </p>
    </>
  );
}
