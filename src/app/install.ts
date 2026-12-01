// Adding the app to the home screen. Never offered by itself: only a card in the settings.
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
export type InstallState =
  | 'none' // nothing to offer here
  | 'ios' // steps for a person; the browser has no button
  | 'ready'
  | 'refused'
  | 'installed';

/** Opened from its icon. */
export const fromIcon = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

// An iPad says it is a Mac, but a Mac has no touch screen.
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

let event: InstallEvent | undefined;
let state: InstallState = 'none';
const listeners = new Set<() => void>();
const show = (next: InstallState) => {
  state = next;
  for (const listener of listeners) listener();
};

export function startInstall() {
  if (fromIcon()) return;
  if (isIos()) state = 'ios';
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    event = e as InstallEvent;
    show('ready');
  });
  addEventListener('appinstalled', () => {
    event = undefined;
    show('installed');
  });
}

export const install = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  async ask() {
    const asked = event;
    if (!asked) return;
    event = undefined; // the browser allows one question per event
    try {
      await asked.prompt();
      if ((await asked.userChoice).outcome === 'dismissed') show('refused');
    } catch {
      show('refused');
    }
  },
};
