import { useState, useSyncExternalStore } from 'react';
import type { AgeBand } from '../content/types';
import { Grown } from '../ui/note';
import { textFor } from '../ui/text';
import type { Backup } from './backup';
import { install } from './install';

export function InstallCard({ band, backup }: { band: AgeBand; backup: Backup }) {
  const state = useSyncExternalStore(install.subscribe, install.get);
  const ui = textFor(band);
  const [said, setSaid] = useState('');
  const give = async () => {
    const result = await backup.give();
    if (result) setSaid(ui[`export.${result}`]);
  };
  if (state === 'none') return null;
  return (
    <div className="card">
      <h2>{state === 'ios' ? ui.iosTitle : ui.installTitle}</h2>
      {state === 'ios' && (
        <Grown band={band}>
          <p>{ui.iosWhy}</p>
          <ol className="steps">
            <li>
              {ui.ios1}
              <div className="row">
                <button className="btn" disabled={!backup.ready} onClick={() => void give()}>
                  {ui.iosKeep}
                </button>
              </div>
            </li>
            <li>{ui.ios2}</li>
            <li>{ui.ios3}</li>
            <li>{ui.ios4}</li>
            <li>{ui.ios5}</li>
          </ol>
          <p className="soft">{ui.iosLost}</p>
        </Grown>
      )}
      {state === 'ready' && (
        <Grown band={band}>
          <p>{ui.installWhy}</p>
          <button className="btn" onClick={() => void install.ask()}>
            {ui.installNow}
          </button>
        </Grown>
      )}
      <p className="say" aria-live="polite">
        {state === 'ios' && said}
        {state === 'installed' && ui.installed}
        {state === 'refused' && ui.installRefused}
      </p>
    </div>
  );
}
