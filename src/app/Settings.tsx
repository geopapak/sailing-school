import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { AgeBand } from '../content/types';
import type { LiveStore } from '../progress/store';
import type { Boat, StoreStatus } from '../progress/types';
import { Grown, Title } from '../ui/note';
import { beep, wakeSound } from '../ui/sound';
import { fill, textFor, type Text } from '../ui/text';
import { readBackup, refusedLine, type Backup, type ReadResult } from './backup';
import { InstallCard } from './InstallCard';

interface Props {
  boat: Boat;
  band: AgeBand;
  store: LiveStore;
  status: StoreStatus;
  backup: Backup;
  onMap: () => void;
  onLook: () => void;
  onAge: () => void;
  onOther: () => void;
  onSound: (on: boolean) => void;
  /** Progress on the device changed: read it again. */
  onRestored: () => void;
  onDeleted: () => void;
}

function savedLine(ui: Text, { savedAt, failing, readOnly }: StoreStatus) {
  if (failing || readOnly || !savedAt) return ui.notSaved;
  const at = new Date(savedAt);
  const today = at.toDateString() === new Date().toDateString();
  const time = at.toLocaleString('el-GR', {
    ...(today ? {} : { day: 'numeric', month: 'long' }),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return fill(ui.saved, { time });
}

function restoredLine(ui: Text, result: ReadResult) {
  if (result.status !== 'ok') return refusedLine(ui, result.status);
  if (result.came === 1 && result.total === 1) return ui.restoredOne;
  const line = fill(ui.restored, { came: result.came, total: result.total });
  return result.came < result.total ? `${line} ${ui.restoredFull}` : line;
}

export function Settings({ boat, band, store, status, backup, onMap, onLook, onAge, onOther, onSound, onRestored, onDeleted }: Props) {
  const ui = textFor(band);
  const { sound } = boat.prefs;
  const [said, setSaid] = useState({ text: '', n: 0 });
  // A new node each time: the same message twice is still announced.
  const say = (text: string) => setSaid((was) => ({ text, n: was.n + 1 }));
  const [asking, ask] = useState<'one' | 'all' | null>(null);
  const [busy, setBusy] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const one = useRef<HTMLButtonElement>(null);
  const all = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) keep.current?.focus();
  }, [asking]);

  const give = async () => {
    const result = await backup.give();
    if (result) say(ui[`export.${result}`]);
  };
  const restore = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    say('');
    const result = await readBackup(store, file);
    say(restoredLine(ui, result));
    if (result.status === 'ok') onRestored();
    input.value = ''; // the same file can be chosen again
  };
  const cancel = () => {
    (asking === 'all' ? all : one).current?.focus();
    ask(null);
  };
  const remove = async () => {
    setBusy(true);
    try {
      await (asking === 'all' ? store.removeAll() : store.remove(boat.id));
      onDeleted();
    } catch {
      setBusy(false);
      cancel();
      say(ui['export.failed']);
    }
  };

  const data = (
    <>
      <p className="soft">{ui.dataWhere}</p>
      <div className="row">
        <button className="btn" disabled={!backup.ready} onClick={() => void give()}>
          {ui.keepBackup}
        </button>
        <label className="btn alt file">
          {ui.bringBackup}
          <input type="file" accept=".txt,text/plain" onChange={(e) => void restore(e)} />
        </label>
      </div>
      <div className="row">
        <button ref={one} className="btn alt" onClick={() => ask('one')}>
          {ui.deleteOne}
        </button>
        <button ref={all} className="btn alt" onClick={() => ask('all')}>
          {ui.deleteAll}
        </button>
      </div>
      {asking && (
        <div className="warn" role="group" aria-labelledby="sure" onKeyDown={(e) => e.key === 'Escape' && !busy && cancel()}>
          <p id="sure">{asking === 'all' ? ui.sureAll : fill(ui.sureOne, { name: ui[`name.${boat.name}`] })}</p>
          <div className="row">
            <button ref={keep} className="btn" disabled={busy} onClick={cancel}>
              {asking === 'all' ? ui.sureNo : ui.sureNoOne}
            </button>
            <button className="btn alt" disabled={busy} onClick={() => void remove()}>
              {ui.sureYes}
            </button>
          </div>
        </div>
      )}
    </>
  );

  return (
    <>
      <div className="row">
        <button className="btn alt" onClick={onMap}>
          {ui.toMap}
        </button>
      </div>
      <Title>{ui.settings}</Title>
      <div className="two">
        <div className="card">
          <div className="row">
            <button className="btn alt" onClick={onLook}>
              {ui.changeLook}
            </button>
            <button className="btn alt" onClick={onAge}>
              {ui.changeAge}
            </button>
            <button className="btn alt" onClick={onOther}>
              {ui.otherBoat}
            </button>
          </div>
          <div className="switch">
            <strong id="sound">{ui.sound}</strong>
            <button
              className="btn alt"
              role="switch"
              aria-checked={sound}
              aria-labelledby="sound"
              aria-describedby="sound-hint"
              onClick={() => {
                onSound(!sound);
                if (!sound) void wakeSound().then(() => beep(true)); // the player hears what it is
              }}
            >
              {sound ? ui.on : ui.off}
            </button>
          </div>
          <p id="sound-hint" className="soft">
            {ui.soundHint}
          </p>
        </div>
        <div className="card">
          <h2>{ui.progress}</h2>
          <p className="soft">{savedLine(ui, status)}</p>
          <Grown band={band}>{data}</Grown>
          <p className="say" aria-live="polite">
            <span key={said.n}>{said.text}</span>
          </p>
        </div>
        <InstallCard band={band} backup={backup} />
      </div>
    </>
  );
}
