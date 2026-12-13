// Small synthesised sound effects with the Web Audio API: no audio files, so nothing to fetch
// and nothing to break offline. The context is created on the first press (browsers forbid audio
// before a user gesture), every call is wrapped so a blocked or missing audio device can never
// take the game down, and M mutes.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context !== null || muted) return;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.14;
      master.connect(context.destination);
    } catch {
      context = null;
    }
  }

  /** One short enveloped tone, optionally sliding from freq to slideTo over dur seconds. */
  function tone(freq, dur, type, delay = 0, slideTo = null, peak = 1) {
    if (context === null || muted) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    } catch {
      // A glitch in one effect must never interrupt the run.
    }
  }

  const effects = {
    spark() {
      tone(880, 0.09, 'sine', 0, 1760);
      tone(1320, 0.12, 'triangle', 0.05, 1980, 0.6);
    },
    key() {
      tone(523, 0.1, 'triangle', 0);
      tone(784, 0.16, 'triangle', 0.08);
    },
    unlock() {
      tone(196, 0.12, 'square', 0, 98, 0.7);
      tone(660, 0.1, 'sine', 0.1, 880);
    },
    flare() {
      tone(440, 0.35, 'sawtooth', 0, 880, 0.4);
    },
    clear() {
      tone(523, 0.12, 'triangle', 0);
      tone(659, 0.12, 'triangle', 0.1);
      tone(784, 0.22, 'triangle', 0.2);
    },
    win() {
      tone(523, 0.14, 'triangle', 0);
      tone(659, 0.14, 'triangle', 0.12);
      tone(784, 0.14, 'triangle', 0.24);
      tone(1047, 0.4, 'triangle', 0.36);
    },
  };

  for (const name of Object.keys(effects)) {
    const play = effects[name];
    effects[name] = () => {
      ensure();
      play();
    };
  }

  return {
    ...effects,
    toggleMute() {
      muted = !muted;
      if (master !== null) master.gain.value = muted ? 0 : 0.14;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
