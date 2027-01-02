import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AgeBand } from '../content/types';
import { edit, newBoat } from '../progress/boat';
import { createStore } from '../progress/store';
import type { Boat } from '../progress/types';
import { Grown, Note, NoteSlot, type NoteData } from '../ui/note';
import { textFor, ui } from '../ui/text';
import { guardTap, useArrival } from './arrive';
import { useBackup } from './backup';
import { IslandGate } from './IslandGate';
import { begin, current, moveTo, type Screen } from './nav';
import { Ages, Boats, Dock, Home, Reading } from './screens';
import { fromIcon } from './install';
import { Settings } from './Settings';
import { islandReloads, updates } from './updates';
import { Welcome } from './Welcome';

const store = createStore();
const RETRY = 5000;

/** A device that fails for a moment must not look like lost progress: one more try before the screens. */
async function firstList() {
  const start = performance.now();
  const boats = await store.list();
  if (boats.length > 0 || !store.status().failing || performance.now() - start > 1000) return boats;
  await new Promise((done) => setTimeout(done, 1000));
  return store.list();
}

const change = (boat: Boat, to: Parameters<typeof edit>[1]) => edit(boat, to, Date.now());
/** `crypto.randomUUID` is missing without HTTPS, e.g. when trying the app from a phone at home. */
const newId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, '$1-$2-4$3-8$4-$5');

export function App() {
  const status = useSyncExternalStore(store.subscribe, store.status);
  const [boats, setBoats] = useState<Boat[] | null>(null); // null: still reading the device
  const [boat, setBoat] = useState<Boat | null>(null); // the one being played or made
  const [screen, setScreen] = useState<Screen>('start');
  const [gone, setGone] = useState(false); // the boat was deleted in another tab
  const leaving = useRef(false);
  const update = useSyncExternalStore(updates.subscribe, updates.get);
  const [backupLine, setBackupLine] = useState('');
  const [kept, setKept] = useState(false); // a backup was given, so an update may lose nothing

  const refresh = () => store.list().then(setBoats);
  const go = (next: Screen) => {
    setGone(false);
    if (next === 'home') updates.arrive();
    if (moveTo(next)) setScreen(next);
  };
  useEffect(() => {
    const here = begin();
    const back = () => {
      setScreen(current());
      if (current() === 'home') updates.arrive();
      if (leaving.current) setBoat(null);
      leaving.current = false;
      void store.list().then(setBoats);
    };
    addEventListener('popstate', back);
    const resumed = updates.resume();
    const islander = islandReloads.resume();
    void Promise.all([firstList(), here]).then(([list]) => {
      setBoats(list);
      const open = list.find((b) => b.id === (resumed || islander));
      if (!open?.band) return;
      setBoat(open);
      if (moveTo('home')) setScreen('home');
      if (!resumed && moveTo('island')) setScreen('island');
    });
    // Another tab may have changed them meanwhile.
    const seen = () => document.visibilityState === 'visible' && void store.list().then(setBoats);
    document.addEventListener('visibilitychange', seen);
    return () => {
      removeEventListener('popstate', back);
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);

  // Keeps trying while the device does not store: boats may appear, and waiting changes get saved.
  const { failing } = status;
  useEffect(() => {
    if (!failing) return;
    const timer = setInterval(() => void store.list().then(setBoats), RETRY);
    return () => clearInterval(timer);
  }, [failing]);

  const known = boats?.some((b) => b.id === boat?.id) ?? false;
  const unsaved = failing && known;
  const band: AgeBand | '' = boat?.band ?? '';
  const needsBand = screen !== 'start' && screen !== 'age';
  const shown: Screen = needsBand && !band ? 'start' : screen;
  const look = needsBand ? band : '';
  const onIsland = shown === 'island' || shown === 'inside';
  const backup = useBackup(store, boats, unsaved || shown === 'settings' || (onIsland && status.readOnly));

  useLayoutEffect(() => {
    if (look) document.documentElement.dataset.band = look;
    else delete document.documentElement.dataset.band;
  }, [look]);
  const loading = boats === null;
  useArrival(loading || onIsland ? null : shown); // an island has screens of its own

  /** Back to the list, over the same history entry: Back must not walk through the old boat. */
  const leave = () => {
    if (moveTo('start')) {
      setBoat(null);
      setScreen('start');
    } else leaving.current = true;
  };
  /** Shows the change at once. False: the boat could not be kept, and the list is on screen. */
  const keep = async (next: Boat) => {
    setKept(false);
    setBoat(next);
    const result = await store.save(next);
    await refresh();
    if (result === 'full' || result === 'removed') {
      leave();
      setGone(result === 'removed');
      return false;
    }
    return true;
  };
  // An island teaches between two renders: what it learned last must not get lost.
  const latest = useRef(boat);
  useLayoutEffect(() => {
    latest.current = boat;
  }, [boat]);
  const learn = (change: (boat: Boat) => Boat) => {
    const was = latest.current;
    const next = was && change(was);
    if (!next || next === was) return;
    latest.current = next;
    void keep(next);
  };
  const pickBand = (next: AgeBand) => {
    const changed = change(boat ?? newBoat(newId(), 0), { band: next });
    if (known) void keep(changed);
    else setBoat(changed);
    go(next === 'kids' ? 'reading' : known ? 'home' : 'dock');
  };
  const pickReading = (brief: boolean) => {
    if (!boat) return;
    const changed = change(boat, { prefs: { ...boat.prefs, brief } });
    if (known) void keep(changed);
    else setBoat(changed);
    go(known ? 'home' : 'dock');
  };
  const start = () => {
    setBoat(null);
    go('age');
  };
  const deleted = async () => {
    await refresh();
    leave();
  };
  const restored = async () => {
    if (boat) setBoat(await store.load(boat.id));
    await refresh();
  };

  /** Everything is on the device. */
  const flushed = async () => {
    await refresh();
    const now = store.status();
    return !now.failing && !now.readOnly;
  };

  const note = ((): NoteData | null => {
    const text = textFor(band);
    if (status.readOnly) {
      const actions = (
        <button className="btn" onClick={() => void updates.reopen()}>
          {text.reopen}
        </button>
      );
      return { icon: 'warn', hot: true, title: text.newerTitle, body: text.newerBody, actions };
    }
    if (update === 'updating') return { icon: 'turn', title: text.updatingTitle, body: text.updatingBody };
    const offered = update === 'ready' && shown === 'home';
    if (unsaved && offered && kept) {
      const actions = (
        <div className="row">
          <button className="btn" onClick={() => void updates.apply('', () => Promise.resolve(true))}>
            {text.keptYes}
          </button>
          <button className="btn alt" onClick={() => setKept(false)}>
            {text.keptNo}
          </button>
        </div>
      );
      return { icon: 'warn', hot: true, title: text.keptTitle, body: text.keptBody, actions };
    }
    if (unsaved) {
      const give = async () => {
        const result = await backup.give();
        if (result) setBackupLine(text[`export.${result}`]);
        if (result && result !== 'cancelled') setKept(true);
      };
      const actions = (
        <Grown band={band}>
          <div className="row">
            <button className="btn" disabled={!backup.ready} onClick={() => void give()}>
              {text.failKeep}
            </button>
            {offered && (
              <button className="btn alt" onClick={updates.close}>
                {text.updateLater}
              </button>
            )}
          </div>
          {backupLine && <p role="status">{backupLine}</p>}
        </Grown>
      );
      return { icon: 'warn', hot: true, title: text.failTitle, body: offered ? text.failBodyUpdate : text.failBody, actions };
    }
    if (shown === 'home' && boat) {
      const button = (label: string, press: () => void, alt = '') => (
        <button className={`btn ${alt}`} onClick={press}>
          {label}
        </button>
      );
      if (update === 'ready') {
        const actions = (
          <div className="row">
            {button(text.updateNow, () => void updates.apply(boat.id, flushed))}
            {button(text.updateLater, updates.close, 'alt')}
          </div>
        );
        return { icon: 'up', title: text.updateTitle, body: text.updateBody, actions };
      }
      if (update === 'other') {
        const actions = button(text.reopen, () => void flushed().then((ok) => ok && location.reload()));
        return { icon: 'turn', title: text.otherTitle, body: text.otherBody, actions };
      }
      const actions = button(text.ok, updates.close);
      if (update === 'done') return { icon: 'ok', title: text.doneTitle, body: text.doneBody, actions };
      if (update === 'failed') return { icon: 'turn', title: text.failedTitle, body: text.failedBody, actions };
    }
    if (gone && shown === 'start') return { icon: 'turn', title: ui.goneTitle, body: ui.goneBody };
    return null;
  })();

  const view = () => {
    if (boats === null)
      return (
        <>
          <h1>{ui.appName}</h1>
          <p>{ui.loading}</p>
        </>
      );
    if (shown === 'start' && boats.length > 0)
      return (
        <Boats
          boats={boats}
          onNew={start}
          onPick={(b) => {
            setBoat(b);
            go(b.band ? 'home' : 'age');
          }}
        />
      );
    if (shown === 'start' && fromIcon()) return <Welcome store={store} onNew={start} onCame={() => void refresh()} />;
    if (shown === 'start' || shown === 'age' || !boat || !band)
      return (
        <Ages
          now={known && shown === 'age' ? band || undefined : undefined}
          onBack={shown === 'age' ? () => history.back() : undefined}
          onPick={pickBand}
        />
      );
    if (shown === 'reading') return <Reading onPick={pickReading} />;
    if (shown === 'home') return <Home boat={boat} band={band} onSettings={() => go('settings')} onIsland={() => go('island')} />;
    if (onIsland)
      return (
        <IslandGate
          key={band}
          boat={boat}
          band={band}
          saved={!failing && !status.readOnly}
          backup={backup}
          inside={shown === 'inside'}
          onInside={() => go('inside')}
          onIsland={() => go('island')}
          onMap={() => go('home')}
          onLearn={learn}
        />
      );
    if (shown === 'settings')
      return (
        <Settings
          boat={boat}
          band={band}
          store={store}
          status={status}
          backup={backup}
          onMap={() => go('home')}
          onLook={() => go('dock')}
          onAge={() => go('age')}
          onOther={leave}
          onSound={(sound) => void keep(change(boat, { prefs: { ...boat.prefs, sound } }))}
          onRestored={() => void restored()}
          onDeleted={() => void deleted()}
        />
      );
    return (
      <Dock
        boat={boat}
        band={band}
        onDone={(name, sail) => {
          // The map means "saved", but storage that hangs must not stop the player.
          const patience = new Promise<true>((done) => setTimeout(() => done(true), 500));
          void Promise.race([keep(change(boat, { name, sail })), patience]).then((ok) => ok && go('home'));
        }}
      />
    );
  };
  return (
    <main onClickCapture={guardTap}>
      <p className="sr" role="status">
        {note?.title}
      </p>
      <NoteSlot value={note && <Note note={note} band={band} />}>{view()}</NoteSlot>
      {status.rescued && shown === 'start' && <p className="warn">{ui.warnRescued}</p>}
    </main>
  );
}
