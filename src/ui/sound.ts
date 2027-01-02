// Two short notes, off unless the player turned the sound on. Nothing is told only by sound.
let audio: AudioContext | undefined;

/** Call from a tap: browsers do not start sound otherwise. */
export async function wakeSound() {
  try {
    // iPhone: without this the silent switch mutes the page.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    audio ??= new AudioContext();
    await audio.resume();
  } catch {
    // No sound here: the game goes on.
  }
}
export function beep(good: boolean) {
  if (audio?.state !== 'running') return;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  const t = audio.currentTime;
  tone.frequency.value = good ? 660 : 260;
  volume.gain.setValueAtTime(0.12, t);
  volume.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(t + 0.25);
}
