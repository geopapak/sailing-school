// Wind and water, made from filtered noise. No files. Silent until the player asks for it.
export function createSound() {
  let a = null;
  const lane = (ctx, noise, type, freq, q) => {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise; n.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    n.connect(f).connect(g).connect(ctx.destination); n.start(); return { f, g };
  };
  // iPhone: the silent switch mutes web audio unless the page says it plays media. Only while the player wants sound.
  const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* stays as it was */ } };
  return {
    /** Call from a click or a key: browsers do not start sound otherwise. */
    play(on) {
      if (!on) { if (a) { a.ctx.suspend(); session('auto'); } return; }
      session('playback');
      if (!a) {
        const ctx = new AudioContext(), noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        a = { ctx, wind: lane(ctx, noise, 'bandpass', 800, 0.7), sea: lane(ctx, noise, 'bandpass', 1500, 0.4) };
      }
      a.ctx.resume().catch(() => {}); // a browser may refuse: the game goes on without sound
    },
    /** Apparent wind and boat speed in m/s: a gust is heard before it is felt. Loud and high enough for a phone speaker. */
    set(wind, speed) {
      if (!a || a.ctx.state !== 'running') return;
      const t = a.ctx.currentTime;
      a.wind.g.gain.setTargetAtTime(Math.min(0.75, wind * 0.07), t, 0.3); a.wind.f.frequency.setTargetAtTime(500 + wind * 70, t, 0.3);
      a.sea.g.gain.setTargetAtTime(Math.min(0.2, 0.02 + Math.max(0, speed) * 0.045), t, 0.3);
    },
    /** Seconds of sound really played: it stands still when the device blocks it. */
    get played() { return a?.ctx.currentTime ?? 0; },
    get state() { return a?.ctx.state ?? 'off'; },
  };
}
