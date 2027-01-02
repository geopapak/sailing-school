// The first island on the map: what was done there, and if it opens without internet.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { loadPack, packUrl } from '../content';
import type { AgeBand, Pack } from '../content/types';
import { WIND } from '../content/wind';
import type { Boat } from '../progress/types';
import { islandArt, Round } from '../ui/art';
import { fill, textFor } from '../ui/text';

const has = (of: object) => (id: string) => Object.hasOwn(of, id);

const onNetwork = (listener: () => void) => {
  addEventListener('online', listener);
  addEventListener('offline', listener);
  return () => {
    removeEventListener('online', listener);
    removeEventListener('offline', listener);
  };
};
/** Only without network: is the island on this device? `undefined`: we did not see, so we say nothing. */
function useKept(url: string | undefined) {
  const online = useSyncExternalStore(onNetwork, () => navigator.onLine);
  const [kept, setKept] = useState<boolean>();
  useEffect(() => {
    if (online || !url || !('caches' in window)) return;
    let live = true;
    // The code of the island comes with the app itself, so its pack decides.
    caches.match(url).then(
      (found) => live && setKept(!!found),
      () => undefined,
    );
    return () => void (live = false);
  }, [online, url]);
  return online ? undefined : kept;
}

export function WindCard({ boat, band, onOpen }: { boat: Boat; band: AgeBand; onOpen: () => void }) {
  const text = textFor(band);
  const kept = useKept(packUrl(band, 'wind'));
  const lessons = WIND.concepts.filter(has(boat.concepts)).length;
  const skills = WIND.skills.filter(has(boat.skills)).length;
  const can = fill(text['card.can'], { n: skills });
  const state =
    lessons === WIND.concepts.length
      ? [text['card.done'], ...(skills ? [can] : [])].join(' · ')
      : skills
        ? can
        : lessons
          ? fill(text['card.lessons'], { n: lessons })
          : text['card.new'];
  return (
    <button className="isle open" onClick={onOpen}>
      <Round>{islandArt.wind}</Round>
      <span>
        <strong>{text['island.wind']}</strong> <span className="soft">{state}</span>{' '}
        {kept !== undefined && <span className="soft">{kept ? text['card.here'] : text['card.net']}</span>}
      </span>
    </button>
  );
}

/** What the player has shown in the game, in the words of the island. */
export function Shown({ boat, band }: { boat: Boat; band: AgeBand }) {
  const [pack, setPack] = useState<Pack>();
  const skills = WIND.skills.filter(has(boat.skills));
  const any = skills.length > 0;
  useEffect(() => {
    if (!any) return;
    let live = true;
    void loadPack('el', band, 'wind').then((result) => live && result.status === 'ok' && setPack(result.pack));
    return () => void (live = false);
  }, [any, band]);
  if (!any || pack?.band !== band) return null;
  return (
    <div className="card">
      <h2>{textFor(band).shown}</h2>
      <ul className="can">
        {skills.map((id) => (
          <li key={id}>{`★ ${pack.game.texts[`skill.${id}`]}`}</li>
        ))}
      </ul>
    </div>
  );
}
