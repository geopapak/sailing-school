import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { AgeBand } from '../content/types';
import { MAX_BACKUP_BYTES } from '../progress/fleet';
import type { LiveStore } from '../progress/store';
import type { Boat, ImportResult, StoreStatus } from '../progress/types';
import { ui } from '../ui/text';
import { giveBackup } from './backup';

interface Props {
  boat: Boat;
  band: AgeBand;
  store: LiveStore;
  status: StoreStatus;
  onMap: () => void;
  onLook: () => void;
  onAge: () => void;
  onOther: () => void;
  /** Progress on the device changed: read it again. */
  onRestored: () => void;
  onDeleted: () => void;
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));

function savedLine({ savedAt, failing, readOnly }: StoreStatus) {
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

function restoredLine(result: ImportResult) {
  if (result.status === 'newer') return ui.restoreNewer;
  if (result.status !== 'ok') return ui.restoreNotOurs;
  const line = fill(ui.restored, { came: result.came, total: result.total });
  return result.came < result.total ? `${line} ${ui.restoredFull}` : line;
}

export function Settings({ boat, band, store, status, onMap, onLook, onAge, onOther, onRestored, onDeleted }: Props) {
  const [backup, setBackup] = useState('');
  const [said, say] = useState('');
  const [asking, ask] = useState<'one' | 'all' | null>(null);
  const [busy, setBusy] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const one = useRef<HTMLButtonElement>(null);
  const all = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    void store.exportBackup().then(setBackup);
  }, [store]);
  useEffect(() => {
    if (asking) keep.current?.focus();
  }, [asking]);

  const give = async () => {
    const result = await giveBackup(backup);
    say(ui[`export.${result}`]);
  };
  const restore = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    say('');
    try {
      const result: ImportResult =
        file.size > MAX_BACKUP_BYTES ? { status: 'too-large' } : await store.importBackup(await file.text());
      say(restoredLine(result));
      if (result.status === 'ok') {
        setBackup(await store.exportBackup());
        onRestored();
      }
    } catch {
      say(ui['export.failed']); // the file could not be read
    }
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
        <button className="btn" disabled={!backup} onClick={() => void give()}>
          {ui.keepBackup}
        </button>
        <label className="btn alt file">
          {ui.bringBackup}
          <input type="file" accept=".txt,text/plain" onChange={(e) => void restore(e)} />
        </label>
      </div>
      <p className="say" aria-live="polite">
        {said}
      </p>
      <div className="row">
        <button ref={one} className="btn alt" onClick={() => ask('one')}>
          {ui.deleteOne}
        </button>
        <button ref={all} className="btn alt" onClick={() => ask('all')}>
          {ui.deleteAll}
        </button>
      </div>
      {asking && (
        <div className="warn" role="group" aria-labelledby="sure">
          <p id="sure">{asking === 'all' ? ui.sureAll : fill(ui.sureOne, { name: ui[`name.${boat.name}`] })}</p>
          <div className="row">
            <button ref={keep} className="btn" disabled={busy} onClick={cancel}>
              {ui.sureNo}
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
      <h1 tabIndex={-1}>{ui.settings}</h1>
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
        </div>
        <div className="card">
          <h2>{ui.progress}</h2>
          <p className="soft">{savedLine(status)}</p>
          {band === 'kids' ? (
            <details>
              <summary>{ui.withAdult}</summary>
              {data}
            </details>
          ) : (
            data
          )}
        </div>
      </div>
    </>
  );
}
