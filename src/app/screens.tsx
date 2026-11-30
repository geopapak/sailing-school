import { useState } from 'react';
import { BANDS, type AgeBand } from '../content/types';
import { BOAT_NAMES, MAX_BOATS, SAIL_COLORS, type Boat, type BoatName, type SailColor } from '../progress/types';
import { Boat as BoatArt, Buoy, islandArt, Round, type IslandArt } from '../ui/art';
import { bandText, ui } from '../ui/text';

const AGE_HEADING: Record<AgeBand, number> = { kids: 60, teens: 90, adults: 130 };

export function Ages({ onPick }: { onPick: (band: AgeBand) => void }) {
  return (
    <>
      <h1 tabIndex={-1}>{ui.ageTitle}</h1>
      <p>{ui.ageWhy}</p>
      <div className="ages" data-sail="white">
        {BANDS.map((band) => (
          <button key={band} className="age" onClick={() => onPick(band)}>
            <Round>
              <BoatArt heading={AGE_HEADING[band]} boom={36} />
            </Round>
            <span>
              <strong>{ui[`age.${band}`]}</strong> {ui[`ageHint.${band}`]}
            </span>
          </button>
        ))}
      </div>
      <p className="soft">{ui.agePrivacy}</p>
    </>
  );
}

export function Reading({ onPick }: { onPick: (brief: boolean) => void }) {
  const choice = (brief: boolean, title: string, hint: string) => (
    <button className="isle open" onClick={() => onPick(brief)}>
      <Buoy face={brief} />
      <span>
        <strong>{title}</strong> <span className="soft">{hint}</span>
      </span>
    </button>
  );
  return (
    <>
      <h1 tabIndex={-1}>{ui.readTitle}</h1>
      <div className="isles">
        {choice(true, ui.readBrief, ui.readBriefHint)}
        {choice(false, ui.readFull, ui.readFullHint)}
      </div>
    </>
  );
}

export function Dock({ boat, band, onDone }: { boat: Boat; band: AgeBand; onDone: (name: BoatName, sail: SailColor) => void }) {
  const [name, setName] = useState(boat.name);
  const [sail, setSail] = useState(boat.sail);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <h1 tabIndex={-1}>{bandText[band].boatTitle}</h1>
      <div className="two" data-sail={sail}>
        <svg className="sea" viewBox="0 0 320 180" role="img" aria-label={ui.boat}>
          <g transform="translate(150 80)">
            <BoatArt heading={75} boom={30} scale={2.2} />
          </g>
          <text x="160" y="172">
            {ui[`name.${name}`]}
          </text>
        </svg>
        <div className="card">
          <fieldset>
            <legend>{ui.sailColor}</legend>
            <div className="row">
              {SAIL_COLORS.map((color) => (
                <input
                  key={color}
                  type="radio"
                  name="sail"
                  className="sw"
                  data-sail={color}
                  aria-label={ui[`sail.${color}`]}
                  checked={sail === color}
                  onChange={() => setSail(color)}
                />
              ))}
            </div>
          </fieldset>
          <label className="label" htmlFor="boat-name">
            {ui.boatName}
          </label>
          <select id="boat-name" className="pick" value={name} onChange={(e) => setName(e.target.value as BoatName)}>
            {BOAT_NAMES.map((n) => (
              <option key={n} value={n}>
                {ui[`name.${n}`]}
              </option>
            ))}
          </select>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              onDone(name, sail);
            }}
          >
            {ui.ready}
          </button>
        </div>
      </div>
    </>
  );
}

export function Boats({ boats, onPick, onNew }: { boats: Boat[]; onPick: (boat: Boat) => void; onNew: () => void }) {
  return (
    <>
      <h1 tabIndex={-1}>{ui.boatsTitle}</h1>
      <div className="isles">
        {boats.map((boat) => (
          <button key={boat.id} className="isle open" data-sail={boat.sail} onClick={() => onPick(boat)}>
            <Round>
              <BoatArt heading={60} boom={25} />
            </Round>
            <span>
              <strong>{ui[`name.${boat.name}`]}</strong> {boat.band && <span className="soft">{ui[`age.${boat.band}`]}</span>}
            </span>
          </button>
        ))}
      </div>
      {boats.length < MAX_BOATS ? (
        <button className="btn alt" onClick={onNew}>
          {ui.newBoat}
        </button>
      ) : (
        <p className="soft">{ui.boatsFull}</p>
      )}
    </>
  );
}

const ISLANDS = Object.keys(islandArt) as IslandArt[];

/** The map. Islands open one by one, starting with the wind (S-007). */
export function Home({ boat, band, onSettings }: { boat: Boat; band: AgeBand; onSettings: () => void }) {
  return (
    <>
      <div className="row end">
        <button className="btn alt" onClick={onSettings}>
          {ui.settings}
        </button>
      </div>
      <h1 tabIndex={-1}>{bandText[band].home}</h1>
      {band === 'kids' && (
        <div className="guide">
          <Buoy face />
          <p>{boat.prefs.brief ? bandText.kids.guideBrief : bandText.kids.guide}</p>
        </div>
      )}
      <div className="isles" data-sail={boat.sail}>
        {ISLANDS.map((island) => (
          <div key={island} className="isle later">
            <Round>{islandArt[island]}</Round>
            <span>
              <strong>{ui[`island.${island}`]}</strong> <span className="soft">{ui.coming}</span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
