import manifest from 'virtual:content';
import { createLoader } from './loader';

export const loadPack = createLoader(manifest);
