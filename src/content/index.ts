import manifest from 'virtual:content';
import { createLoader } from './loader';
import { packKey, type AgeBand, type IslandId } from './types';

export const loadPack = createLoader(manifest);
/** Where the pack of an island lives. Nothing: this version does not open the island. */
export const packUrl = (band: AgeBand, island: IslandId): string | undefined => manifest[packKey('el', band, island)];
