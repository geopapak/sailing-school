import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AgeBand } from '../content/types';
import { edit, newBoat } from '../progress/boat';
import { createStore } from '../progress/store';
import type { Boat } from '../progress/types';
import { ui } from '../ui/text';
import { Ages, Boats, Dock, Home, Reading } from './screens';
import { Settings } from './Settings';

const store = createStore();
const RETRY = 5000;
type Screen = 'start' | 'age' | 'reading' | 'dock' | 'home' | 'settings';

export function App() {
  const status = useSyncExternalStore(store.subscribe, store.status);
  const [boats, setBoats] = useState<Boat[] | null>(null); // null: still reading the device
  const [boat, setBoat] = useState<Boat | null>(null); // the one being played or made
  const [screen, setScreen] = useState<Screen>('start');
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  const refresh = () => store.list().then(setBoats);
  // The Back button of the phone moves between screens instead of leaving the app.
  const go = (next: Screen) => {
    history.pushState({ screen: next }, '');
    setScreen(next);
  };
  useEffect(() => {
    history.replaceState({ screen: 'start' }, '');
    const back = (e: PopStateEvent) => {
      setScreen((e.state as { screen?: Screen } | null)?.screen ?? 'start');
      void store.list().then(setBoats);
    };
    addEventListener('popstate', back);
    void store.list().then(setBoats);
    return () => removeEventListener('popstate', back);
  }, []);

  // Keeps trying while the device does not store: boats may appear, and waiting changes get saved.
  const { failing } = status;
  useEffect(() => {
    if (!failing) return;
    const timer = setInterval(() => void store.list().then(setBoats), RETRY);
    return () => clearInterval(timer);
  }, [failing]);

  const known = boats?.some((b) => b.id === boat?.id) ?? false;
  const band: AgeBand | '' = boat?.band ?? '';
  const needsBand = screen === 'reading' || screen === 'dock' || screen === 'home' || screen === 'settings';
  const shown: Screen = needsBand && !band ? 'start' : screen;
  const look = needsBand ? band : '';

  useLayoutEffect(() => {
    if (look) document.documentElement.dataset.band = look;
    else delete document.documentElement.dataset.band;
  }, [look]);
  const loading = boats === null;
  useEffect(() => {
    if (loading) return;
    const title = main.current?.querySelector('h1');
    document.title = title ? `${title.textContent} · ${ui.appName}` : ui.appName;
    if (!first.current) title?.focus({ preventScroll: true });
    first.current = false;
    scrollTo(0, 0);
  }, [shown, loading]);

  /** Shows the change at once. False: the boat could not be kept, and the list is on screen. */
  const keep = async (next: Boat) => {
    setBoat(next);
    const result = await store.save(next);
    await refresh();
    if (result === 'full' || result === 'removed') {
      setBoat(null);
      go('start');
      return false;
    }
    return true;
  };
  const pickBand = (next: AgeBand) => {
    const changed = edit(boat ?? newBoat(crypto.randomUUID(), Date.now()), { band: next }, Date.now());
    if (known) void keep(changed);
    else setBoat(changed);
    go(next === 'kids' ? 'reading' : known ? 'home' : 'dock');
  };
  const pickReading = (brief: boolean) => {
    if (!boat) return;
    const changed = edit(boat, { prefs: { ...boat.prefs, brief } }, Date.now());
    if (known) void keep(changed);
    else setBoat(changed);
    go(known ? 'home' : 'dock');
  };
  const start = () => {
    setBoat(null);
    go('age');
  };

  const leave = () => {
    setBoat(null);
    go('start');
  };
  const deleted = async () => {
    await refresh();
    leave();
  };
  const restored = async () => {
    if (boat) setBoat(await store.load(boat.id));
    await refresh();
  };

  const view = () => {
    if (boats === null) return <h1>{ui.appName}</h1>;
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
    if (shown === 'start' || shown === 'age' || !boat || !band) return <Ages onPick={pickBand} />;
    if (shown === 'reading') return <Reading onPick={pickReading} />;
    if (shown === 'home') return <Home boat={boat} band={band} onSettings={() => go('settings')} />;
    if (shown === 'settings')
      return (
        <Settings
          boat={boat}
          band={band}
          store={store}
          status={status}
          onMap={() => go('home')}
          onLook={() => go('dock')}
          onAge={() => go('age')}
          onOther={leave}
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
          void Promise.race([keep(edit(boat, { name, sail }, Date.now())), patience]).then((ok) => ok && go('home'));
        }}
      />
    );
  };
  return (
    <main ref={main}>
      {view()}
      {status.rescued && shown === 'start' && <p className="warn">{ui.warnRescued}</p>}
      {status.readOnly ? (
        <p className="warn" role="alert">
          {ui.warnNewer}
        </p>
      ) : (
        status.failing &&
        known && (
          <p className="warn" role="alert">
            {ui.warnFailing}
          </p>
        )
      )}
    </main>
  );
}
