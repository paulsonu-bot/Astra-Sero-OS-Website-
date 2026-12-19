// Zero-dependency synthesized Web Audio API tactile SFX engine for Astra Spark.
// Generates subtle tactile click, laser bounce, lock-crack, chain overload, error thud,
// and level-win chime sounds with zero external audio files.

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => undefined);
  }
  return sharedCtx;
}

export type SparkSoundType =
  | 'tap'
  | 'success'
  | 'error'
  | 'win'
  | 'tick'
  | 'laser'
  | 'lock'
  | 'chain'
  | 'shatter';

export function playSparkSfx(type: SparkSoundType, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    const playTone = (
      freqStart: number,
      startOffset: number,
      duration: number,
      gainPeak: number,
      wave: OscillatorType = 'sine',
      freqEnd?: number,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (typeof freqEnd === 'number') {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, freqEnd),
          now + startOffset + duration,
        );
      }
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.025);
    };

    if (type === 'tap') {
      playTone(620, 0, 0.045, 0.032, 'triangle', 460);
    } else if (type === 'tick') {
      playTone(840, 0, 0.032, 0.024, 'sine', 760);
    } else if (type === 'lock') {
      // Crisp metallic lock-crack double click
      playTone(980, 0, 0.04, 0.04, 'triangle', 1420);
      playTone(1320, 0.045, 0.075, 0.045, 'sine', 1680);
    } else if (type === 'laser') {
      // Optical laser ricochet sweep
      playTone(1180, 0, 0.09, 0.038, 'sawtooth', 520);
      playTone(1760, 0.015, 0.07, 0.026, 'sine', 920);
    } else if (type === 'shatter') {
      // Crystalline shatter chime
      playTone(1560, 0, 0.06, 0.04, 'triangle', 2240);
      playTone(2093, 0.035, 0.09, 0.035, 'sine', 1480);
    } else if (type === 'chain') {
      // Ascending harmonic overload surge
      playTone(440, 0, 0.08, 0.036, 'triangle', 660);
      playTone(660, 0.055, 0.1, 0.04, 'sine', 990);
    } else if (type === 'success') {
      playTone(660, 0, 0.09, 0.045, 'triangle');
      playTone(880, 0.06, 0.12, 0.042, 'sine');
    } else if (type === 'error') {
      // Low tactile error thud
      playTone(185, 0, 0.13, 0.055, 'sawtooth', 96);
      playTone(132, 0.05, 0.16, 0.05, 'triangle', 74);
    } else if (type === 'win') {
      // Luminous Metallic Gold arpeggio chime
      playTone(523.25, 0, 0.11, 0.048, 'triangle');
      playTone(659.25, 0.075, 0.12, 0.048, 'triangle');
      playTone(783.99, 0.15, 0.15, 0.052, 'sine');
      playTone(1046.5, 0.23, 0.26, 0.052, 'sine');
      playTone(1318.5, 0.31, 0.3, 0.034, 'sine');
    }
  } catch {
    // ignore audio errors
  }
}

// Six distinct celestial crystalline chords (root + fifth harmonic) for Echo Chord pads
const ECHO_PAD_CHORDS: Array<[number, number]> = [
  [261.63, 392.0], // C4 + G4 (Gold)
  [293.66, 440.0], // D4 + A4 (Cyan)
  [329.63, 493.88], // E4 + B4 (Emerald)
  [392.0, 587.33], // G4 + D5 (Crimson)
  [440.0, 659.25], // A4 + E5 (Violet)
  [523.25, 783.99], // C5 + G5 (Platinum)
];

export function playMusicalPadChord(padIndex: number, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const [root, fifth] = ECHO_PAD_CHORDS[Math.abs(padIndex) % ECHO_PAD_CHORDS.length];
    const now = ctx.currentTime;
    for (const [freq, peak, wave] of [
      [root, 0.052, 'triangle'],
      [fifth, 0.032, 'sine'],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    }
  } catch {
    // ignore audio errors
  }
}
