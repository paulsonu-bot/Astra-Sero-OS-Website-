export type MusicMoodId =
  | 'cinematic-epic'
  | 'lofi-study'
  | 'dark-tech'
  | 'calm-focus'
  | 'heroic';

export interface MusicComposition {
  title: string;
  mood: MusicMoodId | string;
  key: string;
  bpm: number;
  chords: number[][];
  melody: number[];
  bass: number[];
  kick: number[];
  snare: number[];
  hat: number[];
  description: string;
}

export const MUSIC_MOOD_PRESETS: Record<
  MusicMoodId,
  { label: string; defaultBpm: number; composition: MusicComposition }
> = {
  'cinematic-epic': {
    label: 'Cinematic Epic',
    defaultBpm: 96,
    composition: {
      title: 'Obsidian Horizon Overture',
      mood: 'cinematic-epic',
      key: 'D Minor',
      bpm: 96,
      chords: [
        [50, 57, 62, 65],
        [46, 53, 58, 62],
        [48, 55, 60, 64],
        [45, 52, 57, 60],
      ],
      melody: [62, 65, 69, 67, 65, 62, 60, 62, 69, 70, 69, 65, 64, 62, 60, 62],
      bass: [38, 38, 34, 34, 36, 36, 33, 33],
      kick: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
      description: 'Sweeping minor chord pads, heroic arpeggiated strings, and thunderous cinematic pulse.',
    },
  },
  'lofi-study': {
    label: 'Lo-Fi Study',
    defaultBpm: 78,
    composition: {
      title: 'Alabaster Midnight Lo-Fi',
      mood: 'lofi-study',
      key: 'F Major 7',
      bpm: 78,
      chords: [
        [53, 57, 60, 64],
        [50, 53, 57, 60],
        [55, 58, 62, 65],
        [48, 52, 55, 58],
      ],
      melody: [69, 67, 65, 64, 65, 67, 69, 72, 70, 69, 67, 65, 64, 65, 62, 60],
      bass: [41, 41, 38, 38, 43, 43, 36, 36],
      kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 0],
      description: 'Warm electric-piano jazz sevenths with dusty relaxed boom-bap study groove.',
    },
  },
  'dark-tech': {
    label: 'Dark Tech',
    defaultBpm: 118,
    composition: {
      title: 'Velvet Silicon Pulse',
      mood: 'dark-tech',
      key: 'E Minor',
      bpm: 118,
      chords: [
        [52, 55, 59, 64],
        [48, 52, 55, 60],
        [50, 54, 57, 62],
        [47, 50, 54, 59],
      ],
      melody: [64, 64, 67, 66, 64, 59, 62, 64, 71, 67, 66, 64, 62, 59, 62, 64],
      bass: [40, 40, 36, 36, 38, 38, 35, 35],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      hat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      description: 'Driving obsidian bassline, razor synth arpeggios, and tight futuristic percussion.',
    },
  },
  'calm-focus': {
    label: 'Calm Focus',
    defaultBpm: 72,
    composition: {
      title: 'Golden Dawn Ambient',
      mood: 'calm-focus',
      key: 'C Major 9',
      bpm: 72,
      chords: [
        [48, 55, 60, 64],
        [53, 57, 60, 64],
        [45, 52, 57, 60],
        [55, 59, 62, 67],
      ],
      melody: [64, 67, 72, 71, 69, 67, 64, 62, 64, 67, 69, 67, 64, 62, 60, 64],
      bass: [36, 36, 41, 41, 33, 33, 43, 43],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      description: 'Airy glass pads and gentle pentatonic bells tuned for deep focus and reading.',
    },
  },
  heroic: {
    label: 'Heroic',
    defaultBpm: 112,
    composition: {
      title: 'Astra Vanguard Anthem',
      mood: 'heroic',
      key: 'G Major',
      bpm: 112,
      chords: [
        [55, 59, 62, 67],
        [50, 54, 57, 62],
        [52, 55, 59, 64],
        [48, 52, 55, 60],
      ],
      melody: [67, 69, 71, 74, 72, 71, 69, 67, 71, 74, 76, 74, 72, 71, 69, 67],
      bass: [43, 43, 38, 38, 40, 40, 36, 36],
      kick: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
      description: 'Uplifting brass-synth progression with soaring melodic motif and bold marching beat.',
    },
  },
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Pure stereo/mono 16-bit PCM WAV encoder producing a valid RIFF/WAVE binary buffer.
 */
export function encodePcm16Wav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const numChannels = Math.max(1, channels.length);
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec = 0.25): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function scheduleSynthStep(
  ctx: BaseAudioContext,
  master: AudioNode,
  noiseBuffer: AudioBuffer,
  comp: MusicComposition,
  step: number,
  time: number,
  stepDur: number,
) {
  const isLofi = comp.mood === 'lofi-study';
  const isCalm = comp.mood === 'calm-focus';
  const isTech = comp.mood === 'dark-tech';

  // 1. Chord Pad every 4 steps (1 bar of 4 quarter-note steps in our 16-step phrase)
  if (step % 4 === 0 && comp.chords.length > 0) {
    const chordIdx = Math.floor(step / 4) % comp.chords.length;
    const chord = comp.chords[chordIdx];
    const padDur = stepDur * 4;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(isLofi ? 1100 : isCalm ? 1400 : 1850, time);
    padFilter.connect(master);

    chord.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isTech ? 'sawtooth' : isCalm ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      osc.detune.setValueAtTime((idx - 1.5) * 4, time);

      const peak = (isCalm ? 0.08 : 0.065) / Math.max(1, chord.length * 0.55);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.18, padDur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, time + padDur);

      osc.connect(gain);
      gain.connect(padFilter);
      osc.start(time);
      osc.stop(time + padDur + 0.05);
    });
  }

  // 2. Melodic Lead / Pluck
  if (comp.melody.length > 0) {
    const note = comp.melody[step % comp.melody.length];
    if (note > 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = isTech ? 'square' : isLofi ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(note), time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isTech ? 2600 : isLofi ? 1500 : 2200, time);
      filter.frequency.exponentialRampToValueAtTime(520, time + stepDur * 1.4);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(isCalm ? 0.09 : 0.11, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 1.5);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(time);
      osc.stop(time + stepDur * 1.6);
    }
  }

  // 3. Sub Bass every 2 steps
  if (step % 2 === 0 && comp.bass.length > 0) {
    const bassNote = comp.bass[Math.floor(step / 2) % comp.bass.length];
    if (bassNote > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isTech ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(midiToFreq(bassNote), time);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isTech ? 420 : 260, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(isCalm ? 0.12 : 0.18, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 1.9);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(time);
      osc.stop(time + stepDur * 2.0);
    }
  }

  // 4. Synthesized Kick
  if (comp.kick[step % comp.kick.length]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(isCalm ? 0.16 : 0.34, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);

    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  // 5. Synthesized Snare
  if (comp.snare[step % comp.snare.length]) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isLofi ? 1200 : 1850, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isLofi ? 0.12 : 0.16, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(time);
    src.stop(time + 0.16);
  }

  // 6. Synthesized Hi-Hat
  if (comp.hat[step % comp.hat.length]) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isCalm ? 0.025 : 0.05, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(time);
    src.stop(time + 0.06);
  }
}

/**
 * Renders the full composition offline via OfflineAudioContext into a real stereo 16-bit PCM `.wav` Blob.
 */
export async function renderCompositionToWavBlob(
  comp: MusicComposition,
  loops = 2,
): Promise<Blob> {
  const sampleRate = 44100;
  const totalSteps = 16 * Math.max(1, loops);
  const stepDur = 60 / Math.max(60, Math.min(160, comp.bpm)) / 2; // 8th-note steps
  const durationSec = totalSteps * stepDur + 1.2;

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  const offline = new OfflineCtx(2, Math.ceil(sampleRate * durationSec), sampleRate);

  const master = offline.createGain();
  master.gain.setValueAtTime(0.82, 0);
  master.connect(offline.destination);

  const noise = createNoiseBuffer(offline, 0.25);

  for (let s = 0; s < totalSteps; s++) {
    scheduleSynthStep(offline, master, noise, comp, s, 0.05 + s * stepDur, stepDur);
  }

  const rendered = await offline.startRendering();
  const left = rendered.getChannelData(0);
  const right = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : left;
  const wavBytes = encodePcm16Wav([left, right], rendered.sampleRate);
  return new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
}

export class LiveMusicPlayer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private isRunning = false;

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  start(comp: MusicComposition, onStep?: (step: number) => void): void {
    this.stop();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.78;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    master.connect(analyser);
    analyser.connect(ctx.destination);

    const noise = createNoiseBuffer(ctx, 0.25);
    const stepDur = 60 / Math.max(60, Math.min(160, comp.bpm)) / 2;

    this.ctx = ctx;
    this.analyser = analyser;
    this.step = 0;
    this.isRunning = true;

    const triggerNext = () => {
      if (!this.isRunning || !this.ctx) return;
      const now = this.ctx.currentTime + 0.02;
      scheduleSynthStep(this.ctx, master, noise, comp, this.step, now, stepDur);
      onStep?.(this.step % 16);
      this.step = (this.step + 1) % 16;
    };

    triggerNext();
    this.timer = window.setInterval(triggerNext, Math.round(stepDur * 1000));
  }

  stop(): void {
    this.isRunning = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.analyser = null;
  }
}
