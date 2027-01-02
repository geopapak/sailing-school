// The fast boat with a keel, "like an RS21": numbers only, for the physics in ../../keelboat-2027-01/src/sim.js.
// From public data: 6.4 m, 650 kg, ballast 330 kg, mainsail 16.2, jib 8.4, asymmetric 40 m2, 3 to 5 people. Everything else is an estimate for the coach,
// fitted to the published speeds in fast.check.mjs: close-hauled in six winds, reaching, and with the kite.
import { BOATS } from '../../keelboat-2027-01/src/sim.js';
const PEOPLE = 4, MASS = 650 + PEOPLE * 75, HULL = 3.15;
const bump = (v, a, b) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Water drag in newtons. A heavy boat meets a wall at its hull speed; this one meets a hump, and past it the hull lifts and planes. */
export const resist = (u) => { const n = u / HULL; return 13.3 * u * u + 200 * Math.min(n, 1.2) ** 6 * (1 - 0.035 * bump(u, 3.9, 5.2)) + 300 * Math.max(0, u - 3.91) ** 2; };
const B = { mass: MASS, gm: 1.0, rollI: 1500, rollD: 3600, yawI: 2100, yawD: 950, keel: 3400, rudder: 1500, hands: PEOPLE * 75 * 9.81 * 0.985, windage: 2, ce: 9.5, skeg: 7, out: 4, turn: 1.9 };
const MAIN = { area: 16.2, arm: 4.2, aft: 0.42, cl: 1.2, opt: 17.5, cdm: 1.3, min: 3, max: 84 };
const SAILS = {
  jib: { area: 8.4, arm: 3.7, fore: 1.15, cl: 1.62, opt: 14.5, cdm: 1.05, min: 10, max: 60, from: [12, 21], hide: [115, 155, 0.3], secs: 3, limit: 99, best: [0, 80] },
  asym: { area: 40, arm: 4.9, fore: 0.75, cl: 1.22, opt: 27, cdm: 1.15, min: 20, max: 98, from: [44, 62], hide: [140, 174, 0.42], secs: 5, limit: 21, best: [95, 155] },
};
const INNER = { ...SAILS.jib, cl: 1, hide: [80, 135, 0.15], steal: [0.12, 0.12], light: -0.03, strong: 0.25, secs: 3, with: ['asym'], same: true }; // the jib left up inside the kite: a little help in light air, in the way from medium wind up (docs/research/2027-01-coach-answers.md)
export const MISSIONS = {
  tack: { wind: 10, start: 45, sail: 'jib', goal: 3, marks: [], station: 'winch' },
  asym: { wind: 10, start: 120, sail: 'jib', goal: 2, marks: [], station: 'winch' },
  plane: { wind: 12, start: 135, sail: 'jib', goal: 30, marks: [], station: 'helm' },
  free: { wind: 10, start: 70, sail: 'jib', goal: 0, marks: [], station: 'helm' },
};
/** zone: true wind angles where it planes in the wind of that mission (12 knots), measured with the angle the boat really has and not the course asked from the crew. */
export const FAST = BOATS.fast = { B, MAIN, SAILS, INNER, MISSIONS, hand: true, ease: 10, vang: 20, up: 38, deep: 138, resist, plane: 9, hot: [116, 128], zone: [102, 122], sailFor: (twa, kn) => twa < 92 || kn > 22 ? 'jib' : 'asym' };
