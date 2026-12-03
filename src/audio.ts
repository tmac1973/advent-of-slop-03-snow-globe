// Procedural Web Audio soundscape for the Chicago Snow Globe:
// - Soft winter lake breeze
// - Magical music-box chime + water swirl when shaking the globe
// - Soft distant firework crackle/pop

export interface SoundSystem {
  isEnabled: () => boolean;
  toggle: () => boolean;
  playShake: () => void;
  playFireworkBurst: () => void;
}

export function createSoundSystem(): SoundSystem {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let enabled = false;

  function ensureContext(): AudioContext | null {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    // Create a gentle, continuous filtered winter breeze (pink-ish noise)
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.25;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.9;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.11;

    noiseSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    noiseSrc.start();

    return ctx;
  }

  function playNote(freq: number, startOffset: number, duration: number, volume: number): void {
    if (!ctx || !masterGain || !enabled) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isEnabled: () => enabled,
    toggle(): boolean {
      const audio = ensureContext();
      if (!audio || !masterGain) return false;
      if (audio.state === 'suspended') {
        void audio.resume();
      }
      enabled = !enabled;
      const now = audio.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(enabled ? 0.55 : 0.0, now, 0.12);
      if (enabled) {
        // Gentle welcoming winter chime
        playNote(523.25, 0.02, 0.7, 0.09); // C5
        playNote(659.25, 0.12, 0.7, 0.08); // E5
        playNote(783.99, 0.22, 0.9, 0.07); // G5
      }
      return enabled;
    },
    playShake(): void {
      if (!enabled || !ctx || !masterGain) return;
      // Sparkling snow-globe music-box arpeggio (C major 9)
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      for (let i = 0; i < notes.length; i++) {
        playNote(notes[i]!, i * 0.055, 0.85, 0.065);
      }
      // Soft glass/snow swirl swoosh
      const now = ctx.currentTime;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(700, now);
      flt.frequency.exponentialRampToValueAtTime(1800, now + 0.25);
      flt.frequency.exponentialRampToValueAtTime(500, now + 0.58);
      const g = ctx.createGain();
      g.gain.value = 0.09;
      src.connect(flt);
      flt.connect(g);
      g.connect(masterGain);
      src.start(now);
    },
    playFireworkBurst(): void {
      if (!enabled || !ctx || !masterGain) return;
      const now = ctx.currentTime;
      // Soft distant low thump + tiny crackle
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.2);

      // Shimmering sparkle noise tail
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.35), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const env = Math.pow(1 - i / d.length, 2);
        d[i] = (Math.random() * 2 - 1) * env * (Math.random() > 0.7 ? 1 : 0.2);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2400;
      const ng = ctx.createGain();
      ng.gain.value = 0.06;
      src.connect(hp);
      hp.connect(ng);
      ng.connect(masterGain);
      src.start(now + 0.02);
    },
  };
}
