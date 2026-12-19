import { useEffect, useRef, useState } from 'react';
import { Download, Music, Play, RefreshCw, Sparkles, Square, Volume2 } from 'lucide-react';
import {
  LiveMusicPlayer,
  MUSIC_MOOD_PRESETS,
  renderCompositionToWavBlob,
  type MusicComposition,
  type MusicMoodId,
} from '../lib/musicSynth';
import { getOrCreateClientId } from '../lib/storage';

interface MusicStudioViewProps {
  authToken: string | null;
  isGuest: boolean;
  initialPrompt?: string;
  launchNonce?: number;
}

const MOOD_LIST: Array<{ id: MusicMoodId; label: string; bpm: number }> = [
  { id: 'cinematic-epic', label: 'Cinematic Epic', bpm: 96 },
  { id: 'lofi-study', label: 'Lo-Fi Study', bpm: 78 },
  { id: 'dark-tech', label: 'Dark Tech', bpm: 118 },
  { id: 'calm-focus', label: 'Calm Focus', bpm: 72 },
  { id: 'heroic', label: 'Heroic', bpm: 112 },
];

export function MusicStudioView({
  authToken,
  isGuest,
  initialPrompt,
  launchNonce,
}: MusicStudioViewProps) {
  const [mood, setMood] = useState<MusicMoodId>('cinematic-epic');
  const [bpm, setBpm] = useState<number>(96);
  const [prompt, setPrompt] = useState<string>('');
  const [composition, setComposition] = useState<MusicComposition>(
    MUSIC_MOOD_PRESETS['cinematic-epic'].composition,
  );
  const [composing, setComposing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [activeStep, setActiveStep] = useState<number>(-1);
  const [renderingWav, setRenderingWav] = useState(false);
  const [wavUrl, setWavUrl] = useState<string | null>(null);
  const [neuralAudioUrl, setNeuralAudioUrl] = useState<string | null>(null);
  const [engineBadge, setEngineBadge] = useState<string>('Astra Sonic Synth');
  const [notice, setNotice] = useState<string | null>(null);
  const lastNonceRef = useRef<number | undefined>(undefined);

  const playerRef = useRef<LiveMusicPlayer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    playerRef.current = new LiveMusicPlayer();
    return () => {
      playerRef.current?.stop();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (wavUrl) URL.revokeObjectURL(wavUrl);
    };
  }, [wavUrl]);

  useEffect(() => {
    if (!launchNonce || launchNonce === lastNonceRef.current) return;
    lastNonceRef.current = launchNonce;
    if (initialPrompt?.trim()) {
      setPrompt(initialPrompt.trim());
    }
  }, [launchNonce, initialPrompt]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  // 60fps Velvet Obsidian + Metallic Gold Spectrum Visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#07090E';
      ctx.fillRect(0, 0, w, h);

      const analyser = playerRef.current?.getAnalyser();
      const barCount = 32;
      const gap = 4;
      const barW = (w - gap * (barCount + 1)) / barCount;

      let freqData: Uint8Array<ArrayBuffer> | null = null;
      if (analyser && playing) {
        freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        analyser.getByteFrequencyData(freqData);
      }

      const now = performance.now() / 420;
      for (let i = 0; i < barCount; i++) {
        const amp = freqData
          ? (freqData[i] ?? 0) / 255
          : playing
            ? 0.25 + 0.35 * Math.abs(Math.sin(now + i * 0.4))
            : 0.1 + 0.08 * Math.sin(now * 0.6 + i * 0.35);

        const barH = Math.max(6, amp * (h - 24));
        const x = gap + i * (barW + gap);
        const y = h - barH - 8;

        const grad = ctx.createLinearGradient(x, y, x, h);
        grad.addColorStop(0, '#F5D37E');
        grad.addColorStop(0.55, '#E8B84B');
        grad.addColorStop(1, '#7D5B14');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 4);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing]);

  function handleSelectMood(nextMood: MusicMoodId) {
    setMood(nextMood);
    const preset = MUSIC_MOOD_PRESETS[nextMood];
    setBpm(preset.defaultBpm);
    setComposition({ ...preset.composition, bpm: preset.defaultBpm });
    if (playing) {
      playerRef.current?.start({ ...preset.composition, bpm: preset.defaultBpm }, setActiveStep);
    }
  }

  function handleBpmChange(nextBpm: number) {
    setBpm(nextBpm);
    const updated = { ...composition, bpm: nextBpm };
    setComposition(updated);
    if (playing) {
      playerRef.current?.start(updated, setActiveStep);
    }
  }

  function handleTogglePlay() {
    if (playing) {
      playerRef.current?.stop();
      setPlaying(false);
      setActiveStep(-1);
    } else {
      const activeComp = { ...composition, bpm };
      playerRef.current?.start(activeComp, setActiveStep);
      setPlaying(true);
    }
  }

  async function handleComposeWithNI() {
    if (composing) return;
    setComposing(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 16_000);
      const res = await fetch('/api/studio/music-compose', {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          mood,
          bpm,
          prompt: prompt.trim(),
          isGuest,
        }),
      });
      window.clearTimeout(timer);

      const data = await res.json();
      if (res.ok && data.ok && data.composition) {
        const nextComp = { ...(data.composition as MusicComposition), bpm };
        setComposition(nextComp);
        if (typeof data.audioDataUrl === 'string' && data.audioDataUrl.startsWith('data:audio/')) {
          setNeuralAudioUrl(data.audioDataUrl);
          setEngineBadge('Astra Sonic HD');
          setNotice(`Generated Neural Audio + Synth Arrangement "${nextComp.title}"`);
        } else {
          setNeuralAudioUrl(null);
          setEngineBadge('Astra Sonic Synth');
          setNotice(`Composed "${nextComp.title}" (${nextComp.key} · ${nextComp.bpm} BPM)`);
        }
        if (playing) {
          playerRef.current?.start(nextComp, setActiveStep);
        }
        return;
      }
      // Graceful local variation fallback
      const preset = MUSIC_MOOD_PRESETS[mood].composition;
      const fallbackComp: MusicComposition = {
        ...preset,
        bpm,
        title: prompt.trim() ? `${prompt.trim().slice(0, 32)} (${preset.key})` : preset.title,
      };
      setComposition(fallbackComp);
      setNotice(`Loaded "${fallbackComp.title}" (${fallbackComp.bpm} BPM) — ready to play & export`);
    } catch {
      const preset = MUSIC_MOOD_PRESETS[mood].composition;
      const fallbackComp: MusicComposition = {
        ...preset,
        bpm,
        title: prompt.trim() ? `${prompt.trim().slice(0, 32)} (${preset.key})` : preset.title,
      };
      setComposition(fallbackComp);
      setNotice(`Synthesized "${fallbackComp.title}" offline — ready to play & export`);
    } finally {
      setComposing(false);
    }
  }

  async function handleDownloadWav() {
    if (renderingWav) return;
    setRenderingWav(true);
    try {
      const activeComp = { ...composition, bpm };
      const blob = await renderCompositionToWavBlob(activeComp, 2);
      if (wavUrl) URL.revokeObjectURL(wavUrl);
      const nextUrl = URL.createObjectURL(blob);
      setWavUrl(nextUrl);

      const slug =
        activeComp.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 36) || 'astra-music-track';
      const a = document.createElement('a');
      a.href = nextUrl;
      a.download = `${slug}.wav`;
      a.click();
      setNotice(`Exported real stereo 16-bit PCM WAV (${(blob.size / 1024).toFixed(0)} KB)`);
    } catch {
      setNotice('Could not render WAV audio in this browser.');
    } finally {
      setRenderingWav(false);
    }
  }

  return (
    <div className="space-y-6 pb-32">
      <section className="liquid-glass liquid-rim-gold p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="badge-live">LIVE · ASTRA SONIC AUDIO &amp; WAV</span>
              <span className="font-mono text-[10px] astra-text-muted">
                {engineBadge.toUpperCase()} · MULTI-LAYER SYNTH &amp; STEREO EXPORT
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold astra-text-primary flex items-center gap-2">
              <Music className="h-5 w-5 astra-text-gold" />
              <span>Astra Music &amp; Audio Studio</span>
            </h2>
            <p className="text-xs sm:text-sm astra-text-secondary mt-1">
              Pick a mood, dial in your tempo, and compose original Neural Audio tracks with Astra Sonic — preview live with real-time visualization and export stereo <span className="font-mono astra-text-gold">.wav</span> or audio masters.
            </p>
          </div>
        </div>

        {/* Mood Selector */}
        <div className="space-y-2">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] astra-text-gold">
            Select Musical Mood
          </div>
          <div className="flex flex-wrap gap-2">
            {MOOD_LIST.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMood(m.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  mood === m.id
                    ? 'btn-metallic-gold border-transparent'
                    : 'bg-black/[0.04] dark:bg-white/[0.04] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-primary'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* BPM + Optional Theme Prompt */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4 p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[10px] uppercase astra-text-muted">Tempo (BPM)</span>
              <span className="font-mono font-bold astra-text-gold tabular-nums">{bpm} BPM</span>
            </div>
            <input
              type="range"
              min={60}
              max={160}
              value={bpm}
              onChange={(e) => handleBpmChange(Number(e.target.value))}
              className="w-full accent-[#E8B84B] cursor-pointer"
            />
            <div className="flex justify-between font-mono text-[10px] astra-text-muted">
              <span>60 Slow</span>
              <span>110 Groove</span>
              <span>160 Fast</span>
            </div>
          </div>

          <div className="md:col-span-8 flex flex-col justify-between gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Optional track theme (e.g. 'Midnight Mumbai rain study session' or 'Startup product reveal')..."
              className="w-full h-11 rounded-xl astra-input px-3.5 text-xs sm:text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] astra-text-muted">
                Astra Sonic Neural Audio + Guaranteed Web Audio WAV Synthesis
              </span>
              <button
                type="button"
                onClick={handleComposeWithNI}
                disabled={composing}
                className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-55"
              >
                {composing ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Composing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Compose Track with NI</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/40 text-xs astra-text-gold">
            {notice}
          </div>
        )}
      </section>

      {/* Live Synth Deck + Visualizer + WAV Export */}
      <section className="liquid-glass-subtle p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] astra-text-gold uppercase tracking-[0.14em]">
              ACTIVE ARRANGEMENT · {composition.key} · {bpm} BPM
            </div>
            <h3 className="font-display text-lg font-semibold astra-text-primary">
              {composition.title}
            </h3>
            <p className="text-xs astra-text-secondary">{composition.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`h-10 px-5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
                playing
                  ? 'bg-red-500/18 border border-red-400/45 text-red-500 dark:text-red-200'
                  : 'btn-metallic-gold'
              }`}
            >
              {playing ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop Synth</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play Live Audio</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadWav}
              disabled={renderingWav}
              className="h-10 px-4 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/45 text-xs font-semibold astra-text-gold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{renderingWav ? 'Rendering WAV...' : 'Download Real .WAV'}</span>
            </button>
          </div>
        </div>

        {/* Animated Gold Spectrum Canvas */}
        <div className="rounded-2xl overflow-hidden border border-[#D4AF7A]/35 bg-[#07090E] p-3">
          <canvas
            ref={canvasRef}
            width={760}
            height={140}
            className="w-full h-32 rounded-xl block"
          />
          {/* 16-step live sequencer rail */}
          <div className="mt-3 grid grid-cols-16 gap-1">
            {Array.from({ length: 16 }, (_, idx) => {
              const hasKick = Boolean(composition.kick[idx % composition.kick.length]);
              const isCurrent = activeStep === idx;
              return (
                <div
                  key={idx}
                  className={`h-2.5 rounded-sm transition-all ${
                    isCurrent
                      ? 'bg-[#F5D37E] shadow-[0_0_10px_rgba(245,211,126,0.9)]'
                      : hasKick
                        ? 'bg-[#D4AF7A]/45'
                        : 'bg-white/10'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Neural Audio Master Player */}
        {neuralAudioUrl && (
          <div className="p-3.5 rounded-2xl bg-[#D4AF7A]/10 border border-[#D4AF7A]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium astra-text-gold">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Astra Sonic Neural Audio Master</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <audio controls src={neuralAudioUrl} className="w-full sm:w-72 h-9" />
              <a
                href={neuralAudioUrl}
                download="astra-sonic-master.flac"
                className="h-9 px-3 rounded-xl btn-metallic-gold text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Audio</span>
              </a>
            </div>
          </div>
        )}

        {/* Rendered WAV Audio Player */}
        {wavUrl && (
          <div className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-[#D4AF7A]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium astra-text-gold">
              <Volume2 className="h-4 w-4 shrink-0" />
              <span>Rendered Stereo WAV Master Ready</span>
            </div>
            <audio controls src={wavUrl} className="w-full sm:w-80 h-9" />
          </div>
        )}
      </section>
    </div>
  );
}
