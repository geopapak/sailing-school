import adults from '../../content/el/adults/ui.json';
import kids from '../../content/el/kids/ui.json';
import teens from '../../content/el/teens/ui.json';
import ui from '../../content/el/ui.json';
import type { AgeBand } from '../content/types';

export { ui };
type Common = typeof ui;
export type Text = Common & Omit<typeof teens, keyof Common>;

// The band's own words win over the common ones.
const text: Record<AgeBand, Text> = {
  kids: { ...ui, ...kids },
  teens: { ...ui, ...teens },
  adults: { ...ui, ...adults },
};
/** Before an age is chosen: the common words, and the teens' where bands differ. */
export const textFor = (band: AgeBand | ''): Text => text[band || 'teens'];
export const guide = { brief: kids.guideBrief, full: kids.guide };

export const fill = (line: string, values: Record<string, string | number>) =>
  line.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));
