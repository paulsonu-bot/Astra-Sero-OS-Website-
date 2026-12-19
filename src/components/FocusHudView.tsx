import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CloudRain,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RichMarkdown } from './RichMarkdown';
import type { LiveModelConfig } from '../lib/types';

interface FocusHudViewProps {
  activeModel: LiveModelConfig;
  onExit: () => void;
}

type SoundMode = 'off' | 'rain' | 'space';

interface AudioEngineHandle {
  ctx: AudioContext;
  masterGain: GainNode;
  cleanup: () => void;
}

function createAmbientAudio(mode: Exclude<SoundMode, 'off'>, volume: number): AudioEngineHandle | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  const masterGain = ctx.createGain();
  masterGain.gain.value = Math.max(0, Math.min(1, volume)) * 0.35;
  masterGain.connect(ctx.destination);

  const stopCallbacks: Array<() => void> = [];

  if (mode === 'rain') {
    // Filtered pink/brownish noise buffer for realistic steady rain
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.06) * 0.65;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 950;
    bandpass.Q.value = 0.45;

    const highshelf = ctx.createBiquadFilter();
    highshelf.type = 'lowpass';
    highshelf.frequency.value = 3400;

    noise.connect(bandpass);
    bandpass.connect(highshelf);
    highshelf.connect(masterGain);
    noise.start();
    stopCallbacks.push(() => {
      try {
        noise.stop();
      } catch {
        // ignore
      }
    });
  } else {
    // Deep Space Hum: layered sub-harmonic warm oscillators with gentle LFO breathing
    const freqs = [55, 82.41, 110.2];
    const oscs: OscillatorNode[] = [];
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 260;
    lowpass.connect(masterGain);

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = f === 55 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = f === 55 ? 0.45 : 0.22;
      osc.connect(g);
      g.connect(lowpass);
      osc.start();
      oscs.push(osc);
    }

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.12;
    lfoGain.gain.value = 80;
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);
    lfo.start();

    stopCallbacks.push(() => {
      for (const o of oscs) {
        try {
          o.stop();
        } catch {
          // ignore
        }
      }
      try {
        lfo.stop();
      } catch {
        // ignore
      }
    });
  }

  return {
    ctx,
    masterGain,
    cleanup: () => {
      for (const fn of stopCallbacks) fn();
      ctx.close().catch(() => {});
    },
  };
}

const PRESETS = [
  { label: 'Deep Focus 25m', seconds: 25 * 60 },
  { label: 'Flow Block 50m', seconds: 50 * 60 },
  { label: 'Reset 5m', seconds: 5 * 60 },
];

export function FocusHudView({ activeModel, onExit }: FocusHudViewProps) {
  const [presetSec, setPresetSec] = useState(25 * 60);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  const [soundMode, setSoundMode] = useState<SoundMode>('off');
  const [volume, setVolume] = useState(0.55);
  const audioRef = useRef<AudioEngineHandle | null>(null);

  const [command, setCommand] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.cleanup();
      audioRef.current = null;
    }
    if (soundMode !== 'off') {
      audioRef.current = createAmbientAudio(soundMode, volume);
    }
    return () => {
      if (audioRef.current) {
        audioRef.current.cleanup();
        audioRef.current = null;
      }
    };
  }, [soundMode]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.masterGain.gain.value = Math.max(0, Math.min(1, volume)) * 0.35;
    }
  }, [volume]);

  const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
  const secs = String(remaining % 60).padStart(2, '0');
  const progressPct = presetSec > 0 ? Math.round(((presetSec - remaining) / presetSec) * 100) : 0;

  const handleSelectPreset = (seconds: number) => {
    setRunning(false);
    setPresetSec(seconds);
    setRemaining(seconds);
  };

  const handleAsk = async () => {
    const q = command.trim();
    if (!q || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ni/chat', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({
          modelId: activeModel.id,
          messages: [{ role: 'user', content: q }],
          systemInstruction:
            'You are inside Astra Focus HUD (distraction-free deep work mode). Provide crisp, ultra-focused, structured answers that keep the user in deep flow without fluff.',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not retrieve Neural Intelligence response.');
      } else {
        setAnswer(data.text);
        setCommand('');
      }
    } catch {
      setError('Connection paused. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] max-w-4xl mx-auto px-4 sm:px-6 py-5 pb-12 flex flex-col justify-between gap-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit Focus HUD"
            className="h-10 w-10 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center astra-text-secondary hover:astra-text-primary transition active:scale-[0.96]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-live">LIVE</span>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                Astra Focus HUD
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-semibold astra-text-primary">
              Distraction-Free Deep Work
            </h1>
          </div>
        </div>
        <span className="text-[11px] font-mono astra-text-muted hidden sm:inline">
          {activeModel.name}
        </span>
      </div>

      {/* Main Focus Centerpiece */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        {/* Pomodoro Chronograph */}
        <section className="md:col-span-7 liquid-glass-elevated p-6 sm:p-8 flex flex-col items-center justify-between text-center gap-5">
          <div className="flex flex-wrap justify-center gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleSelectPreset(p.seconds)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                  presetSec === p.seconds
                    ? 'gold-cta'
                    : 'border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] astra-text-secondary hover:astra-text-primary'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 w-full">
            <div className="font-mono text-6xl sm:text-7xl font-semibold tracking-tight astra-text-primary">
              {mins}:{secs}
            </div>
            <div className="w-full max-w-xs mx-auto h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#E8B84B] to-[#C6922B] transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-muted">
              {running ? 'DEEP FLOW ACTIVE' : remaining === 0 ? 'SESSION COMPLETE' : 'READY TO ENTER FLOW'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="gold-cta px-6 py-3 rounded-2xl text-xs flex items-center gap-2"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? 'Pause Focus' : 'Start Focus'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setRemaining(presetSec);
              }}
              aria-label="Reset Pomodoro timer"
              className="h-11 w-11 rounded-2xl border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center astra-text-secondary hover:astra-text-primary transition active:scale-[0.96]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Offline Web Audio Soundscape Panel */}
        <section className="md:col-span-5 liquid-glass p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
              Offline Web Audio Synthesizer
            </span>
            <h2 className="font-display text-base font-semibold astra-text-primary mt-1">
              Ambient Focus Acoustics
            </h2>
            <p className="text-xs astra-text-muted mt-1">
              Synthesized locally in real time — zero external streams, works 100% offline.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setSoundMode((m) => (m === 'rain' ? 'off' : 'rain'))}
              className={`w-full p-3.5 rounded-2xl border flex items-center justify-between transition active:scale-[0.98] ${
                soundMode === 'rain'
                  ? 'border-[#D4AF7A]/60 bg-[#D4AF7A]/15 astra-text-primary'
                  : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] astra-text-secondary'
              }`}
            >
              <div className="flex items-center gap-3 text-left">
                <CloudRain className="h-5 w-5 astra-text-gold" />
                <div>
                  <div className="text-sm font-medium astra-text-primary">Obsidian Rain</div>
                  <div className="text-[11px] astra-text-muted">Filtered pink-noise rainfall</div>
                </div>
              </div>
              <span className="text-[10px] font-mono uppercase tracking-[0.16em] astra-text-gold">
                {soundMode === 'rain' ? 'PLAYING' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSoundMode((m) => (m === 'space' ? 'off' : 'space'))}
              className={`w-full p-3.5 rounded-2xl border flex items-center justify-between transition active:scale-[0.98] ${
                soundMode === 'space'
                  ? 'border-[#D4AF7A]/60 bg-[#D4AF7A]/15 astra-text-primary'
                  : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] astra-text-secondary'
              }`}
            >
              <div className="flex items-center gap-3 text-left">
                <Orbit className="h-5 w-5 astra-text-gold" />
                <div>
                  <div className="text-sm font-medium astra-text-primary">Deep Space Hum</div>
                  <div className="text-[11px] astra-text-muted">Warm 55Hz harmonic drift</div>
                </div>
              </div>
              <span className="text-[10px] font-mono uppercase tracking-[0.16em] astra-text-gold">
                {soundMode === 'space' ? 'PLAYING' : 'OFF'}
              </span>
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-black/10 dark:border-white/10">
            <div className="flex items-center justify-between text-xs">
              <span className="astra-text-secondary flex items-center gap-1.5">
                {soundMode === 'off' ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 astra-text-gold" />}
                Ambient Gain
              </span>
              <span className="font-mono astra-text-muted">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Ambient sound volume"
              className="w-full accent-[#D4AF7A]"
            />
          </div>
        </section>
      </div>

      {/* Single Clean NI Command Bar + Answer Drawer */}
      <section className="liquid-glass p-4 sm:p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk();
          }}
          className="flex items-center gap-2.5"
        >
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Single Focus NI Command Bar — ask without breaking flow..."
            className="flex-1 astra-input rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#D4AF7A]/60"
          />
          <button
            type="submit"
            disabled={!command.trim() || loading}
            className="gold-cta px-4 py-3 rounded-2xl text-xs flex items-center gap-1.5 disabled:opacity-50 shrink-0"
          >
            {loading ? <Sparkles className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Ask NI
          </button>
        </form>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        {answer && (
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.03] p-4 max-h-72 overflow-y-auto">
            <RichMarkdown content={answer} />
          </div>
        )}
      </section>
    </div>
  );
}
