// This boat alone, as in index.html of this folder. design/boats-2027-01 starts the same game from a choice of boats.
import { launch } from './main.js';
import { CRUISER } from './view.js';
import * as words from './text.js';
import { createSound } from '../../simulator-2026-12/src/sound.js';
launch({ words, rig: CRUISER, sound: createSound() });
