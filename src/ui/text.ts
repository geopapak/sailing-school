import adults from '../../content/el/adults/ui.json';
import kids from '../../content/el/kids/ui.json';
import teens from '../../content/el/teens/ui.json';
import ui from '../../content/el/ui.json';
import type { AgeBand } from '../content/types';

export { ui };
export const bandText = { kids, teens, adults } satisfies Record<AgeBand, object>;
