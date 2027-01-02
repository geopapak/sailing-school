import { useState } from 'react';
import { packUrl } from '../content';
import { BANDS, type AgeBand } from '../content/types';
import { BOAT_NAMES, MAX_BOATS, SAIL_COLORS, type Boat, type BoatName, type SailColor } from '../progress/types';
import { Boat as BoatArt, Buoy, islandArt, Round, type IslandArt } from '../ui/art';
import { Title } from '../ui/note';
import { fill, guide, textFor, ui } from '../ui/text';
import { Shown, WindCard } from './WindCard';

const AGE_HEADING: Record<AgeBand, number> = { kids: 60, teens: 90, adults: 130 };

interface AgesProps {
  /** Changing the age of a boat: the one it has, and the way back. */
  now?: AgeBand | undefined;
  onBack?: (() => void) | undefined;
  onPick: (band: AgeBand) => void;
}
export function Ages({ now, onBack, onPick }: AgesProps) {
  return (
    <>
      {onBack && (
        <div className="row">
          <button className="btn alt" onClick={onBack}>
            {ui.back}
          </button>
        </div>
      )}
      <Title>{ui.ageTitle}</Title>
      <p>{ui.ageWhy}</p>
      <div className="ages" data-sail="white">
        {BANDS.map((band) => (
          <button key={band} className="age" aria-current={band === now || undefined} onClick={() => onPick(band)}>
            <Round>
              <BoatArt heading={AGE_HEADING[band]} boom={36} />
            </Round>
            <span>
              <strong>{ui[`age.${band}`]}</strong> {ui[`ageHint.${band}`]}
              {band === now && <span className="now">{ui.now}</span>}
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
      <Title>{ui.readTitle}</Title>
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
      <Title>{textFor(band).boatTitle}</Title>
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

/** Two boats may share a name, so the sail is part of it. */
function lookOf({ band, sail: color }: Boat) {
  const sail = ui[`sail.${color}`].toLocaleLowerCase('el');
  return band ? fill(ui.boatLook, { age: ui[`age.${band}`], sail }) : fill(ui.sailOnly, { sail });
}

export function Boats({ boats, onPick, onNew }: { boats: Boat[]; onPick: (boat: Boat) => void; onNew: () => void }) {
  return (
    <>
      <Title>{ui.boatsTitle}</Title>
      <div className="isles">
        {boats.map((boat) => (
          <button key={boat.id} className="isle open" data-sail={boat.sail} onClick={() => onPick(boat)}>
            <Round>
              <BoatArt heading={60} boom={25} />
            </Round>
            <span>
              <strong>{ui[`name.${boat.name}`]}</strong> <span className="soft">{lookOf(boat)}</span>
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
export function Home({ boat, band, onSettings, onIsland }: { boat: Boat; band: AgeBand; onSettings: () => void; onIsland: () => void }) {
  const later = packUrl(band, 'wind') ? ISLANDS.filter((id) => id !== 'wind') : ISLANDS; // nothing to open: nothing to ask for
  return (
    <>
      <div className="row end">
        <button className="btn alt" onClick={onSettings}>
          {ui.settings}
        </button>
      </div>
      <Title>{textFor(band).home}</Title>
      {band === 'kids' && (
        <div className="guide">
          <Buoy face />
          <p>{boat.prefs.brief ? guide.brief : guide.full}</p>
        </div>
      )}
      <div className="isles" data-sail={boat.sail}>
        {later !== ISLANDS && <WindCard boat={boat} band={band} onOpen={onIsland} />}
        {later.map((island) => (
          <div key={island} className="isle later">
            <Round>{islandArt[island]}</Round>
            <span>
              <strong>{ui[`island.${island}`]}</strong> <span className="soft">{ui.coming}</span>
            </span>
          </div>
        ))}
      </div>
      <Shown boat={boat} band={band} />
    </>
  );
}
