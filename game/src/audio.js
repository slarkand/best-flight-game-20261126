// Sound, all synthesised with WebAudio — no audio files, no network. The
// engine is a low hum whose pitch follows the throttle; rings chime, warnings
// beep, a crash thuds and a landing plays a short fanfare. Everything is
// guarded: in a headless browser (or before any user gesture) the context
// stays suspended and every call is a silent no-op.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;
  let lastBeep = 0;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 52;
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!context || muted) return;
    try {
      const t0 = context.currentTime + when;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call from any user gesture so the context may start. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Engine hum follows throttle (0..1) and whether the game is running. */
    engine(throttle, running) {
      if (!context || muted) return;
      try {
        if (context.state !== 'running') return;
        const target = running ? 0.035 + throttle * 0.03 : 0;
        engineGain.gain.setTargetAtTime(target, context.currentTime, 0.1);
        engineOsc.frequency.setTargetAtTime(46 + throttle * 42, context.currentTime, 0.1);
        engineFilter.frequency.setTargetAtTime(260 + throttle * 420, context.currentTime, 0.1);
      } catch {
        // Ignore.
      }
    },
    ring() {
      tone(880, 0.28, 'sine', 0.16);
      tone(1318, 0.4, 'sine', 0.12, 0.07);
    },
    beacon() {
      tone(660, 0.2, 'triangle', 0.15);
      tone(990, 0.35, 'triangle', 0.12, 0.06);
    },
    warning() {
      const now = performance.now();
      if (now - lastBeep < 700) return;
      lastBeep = now;
      tone(440, 0.16, 'square', 0.06);
    },
    crash() {
      if (!context || muted) return;
      try {
        const t0 = context.currentTime;
        const buffer = context.createBuffer(1, context.sampleRate * 0.4, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        const src = context.createBufferSource();
        src.buffer = buffer;
        const gain = context.createGain();
        gain.gain.value = 0.3;
        src.connect(gain);
        gain.connect(context.destination);
        src.start(t0);
        tone(90, 0.5, 'sine', 0.25);
      } catch {
        // Ignore.
      }
    },
    land() {
      tone(523, 0.18, 'triangle', 0.15);
      tone(659, 0.18, 'triangle', 0.15, 0.12);
      tone(784, 0.18, 'triangle', 0.15, 0.24);
      tone(1046, 0.45, 'triangle', 0.16, 0.36);
    },
    click() {
      tone(1200, 0.05, 'square', 0.05);
    },
    toggleMute() {
      muted = !muted;
      if (context && engineGain) engineGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
