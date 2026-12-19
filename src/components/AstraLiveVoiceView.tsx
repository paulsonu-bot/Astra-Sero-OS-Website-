import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AstraLogo } from './AstraLogo';
import { getVoiceProfile, speakWithAstraVoice, stopAstraVoice } from '../lib/voiceEngine';
import type { AppSettings, LiveModelConfig } from '../lib/types';

interface TranscriptTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

interface AstraLiveVoiceViewProps {
  activeModel: LiveModelConfig;
  settings: AppSettings;
  isOverlay?: boolean;
  onExit: () => void;
  onSaveTranscript: (turns: Array<{ role: 'user' | 'assistant'; content: string }>) => void;
}

type OrbPhase = 'standby' | 'listening' | 'thinking' | 'speaking';

type BrowserSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as
    | (new () => BrowserSpeechRecognition)
    | null;
}

export function AstraLiveVoiceView({
  activeModel,
  settings,
  isOverlay = false,
  onExit,
  onSaveTranscript,
}: AstraLiveVoiceViewProps) {
  const [phase, setPhase] = useState<OrbPhase>('standby');
  const [autoLoop, setAutoLoop] = useState(true);
  const [mutedVoice, setMutedVoice] = useState(false);
  const [liveCaption, setLiveCaption] = useState('');
  const [fallbackInput, setFallbackInput] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const turnsRef = useRef<TranscriptTurn[]>([]);
  const mountedRef = useRef(true);
  const autoLoopRef = useRef(autoLoop);
  const mutedRef = useRef(mutedVoice);
  const captionEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    turnsRef.current = turns;
    captionEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns]);

  useEffect(() => {
    autoLoopRef.current = autoLoop;
  }, [autoLoop]);

  useEffect(() => {
    mutedRef.current = mutedVoice;
  }, [mutedVoice]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      stopAstraVoice();
    };
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatusNotice(
        'Browser speech recognition is unavailable here — use the voice text bar below to converse live.',
      );
      setPhase('standby');
      return;
    }

    stopAstraVoice();
    stopListening();
    setStatusNotice(null);

    try {
      const rec = new Ctor();
      rec.lang = settings.voiceLang;
      rec.continuous = false;
      rec.interimResults = true;
      let latestFinal = '';

      rec.onresult = (event) => {
        if (!mountedRef.current) return;
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          const r = event.results[i];
          if (r && r[0]) {
            combined += r[0].transcript;
            if (r.isFinal) {
              latestFinal = combined.trim();
            }
          }
        }
        setLiveCaption(combined.trim());
      };

      rec.onerror = (ev) => {
        if (!mountedRef.current) return;
        if (ev?.error === 'not-allowed') {
          setStatusNotice('Microphone permission blocked. Use the quick voice prompt bar below.');
        } else if (ev?.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setStatusNotice(`Mic paused (${ev.error}). Tap the orb to resume.`);
        }
        setPhase('standby');
      };

      rec.onend = () => {
        if (!mountedRef.current) return;
        recognitionRef.current = null;
        const spoken = latestFinal.trim();
        if (spoken) {
          void submitVoiceTurn(spoken);
        } else {
          setPhase((prev) => (prev === 'listening' ? 'standby' : prev));
        }
      };

      recognitionRef.current = rec;
      setPhase('listening');
      setLiveCaption('');
      rec.start();
    } catch {
      setStatusNotice('Could not start microphone stream. Use the prompt bar below.');
      setPhase('standby');
    }
  }, [settings.voiceLang, stopListening]);

  const submitVoiceTurn = useCallback(
    async (utterance: string) => {
      const clean = utterance.trim();
      if (!clean) return;
      stopListening();
      stopAstraVoice();

      const userTurn: TranscriptTurn = {
        id: `lv-u-${Date.now()}`,
        role: 'user',
        text: clean,
        createdAt: Date.now(),
      };
      const nextHistory = [...turnsRef.current, userTurn];
      setTurns(nextHistory);
      setLiveCaption('');
      setPhase('thinking');
      setStatusNotice(null);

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
            messages: nextHistory.slice(-12).map((t) => ({ role: t.role, content: t.text })),
            systemInstruction:
              'You are in Astra Live Voice mode (spoken hands-free conversation). Reply naturally, crisply, and concisely (2-4 spoken sentences max unless asked for more) with zero markdown syntax or bullet symbols so your words sound cinematic when spoken aloud. Mirror the exact language the user spoke.',
          }),
        });
        const data = await res.json();
        if (!mountedRef.current) return;
        if (!res.ok || !data.ok) {
          setStatusNotice(data.error || 'Voice link could not complete this turn.');
          setPhase('standby');
          return;
        }

        const replyText: string = data.text || 'Signal received.';
        const assistantTurn: TranscriptTurn = {
          id: `lv-a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          createdAt: Date.now(),
        };
        setTurns((prev) => [...prev, assistantTurn]);

        if (mutedRef.current) {
          setPhase('standby');
          if (autoLoopRef.current && getSpeechRecognitionCtor()) {
            setTimeout(() => {
              if (mountedRef.current) startListening();
            }, 600);
          }
          return;
        }

        setPhase('speaking');
        const spokenOk = speakWithAstraVoice(replyText, settings.voiceId, settings.voiceLang, {
          onEnd: () => {
            if (!mountedRef.current) return;
            setPhase('standby');
            if (autoLoopRef.current && getSpeechRecognitionCtor()) {
              setTimeout(() => {
                if (mountedRef.current) startListening();
              }, 350);
            }
          },
          onError: () => {
            if (!mountedRef.current) return;
            setPhase('standby');
          },
        });
        if (!spokenOk) {
          setPhase('standby');
        }
      } catch {
        if (!mountedRef.current) return;
        setStatusNotice('Connection interrupted. Tap orb or type to continue.');
        setPhase('standby');
      }
    },
    [activeModel.id, settings.voiceId, settings.voiceLang, startListening, stopListening],
  );

  const handleOrbTap = () => {
    if (phase === 'listening') {
      stopListening();
      setPhase('standby');
      return;
    }
    if (phase === 'speaking') {
      stopAstraVoice();
      setPhase('standby');
      return;
    }
    if (phase === 'standby') {
      startListening();
    }
  };

  const handleEndAndSave = () => {
    stopListening();
    stopAstraVoice();
    if (turns.length > 0) {
      onSaveTranscript(turns.map((t) => ({ role: t.role, content: t.text })));
    } else {
      onExit();
    }
  };

  const profile = getVoiceProfile(settings.voiceId);
  const phaseLabel =
    phase === 'listening'
      ? 'LISTENING · SPEAK NOW'
      : phase === 'thinking'
        ? 'NEURAL SYNTHESIS...'
        : phase === 'speaking'
          ? `SPEAKING · ${profile.name.toUpperCase()}`
          : 'STANDBY · TAP ORB TO SPEAK';

  const orbScaleClass =
    phase === 'listening'
      ? 'scale-105 shadow-[0_0_95px_rgba(232,184,75,0.48)] border-[#E8B84B]/70'
      : phase === 'speaking'
        ? 'scale-105 shadow-[0_0_95px_rgba(200,214,238,0.45)] border-[#CBD6E8]/70'
        : phase === 'thinking'
          ? 'scale-95 shadow-[0_0_75px_rgba(212,175,122,0.35)] border-[#D4AF7A]/60'
          : 'scale-100 shadow-[0_0_55px_rgba(212,175,122,0.18)] border-[#D4AF7A]/35';

  const containerBody = (
    <div className="min-h-[calc(100vh-5rem)] w-full flex flex-col justify-between max-w-4xl mx-auto px-4 sm:px-6 py-5 pb-10">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            aria-label={isOverlay ? 'Close Voice Mode' : 'Back to workspace'}
            className="h-10 w-10 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center astra-text-secondary hover:astra-text-primary transition active:scale-[0.96] cursor-pointer"
          >
            {isOverlay ? <X className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-live">LIVE VOICE</span>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                Liquid Gold Orb
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-semibold astra-text-primary">
              Hands-Free Neural Dialogue
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoLoop((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-medium border transition ${
              autoLoop
                ? 'border-[#D4AF7A]/50 bg-[#D4AF7A]/15 astra-text-gold'
                : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] astra-text-muted'
            }`}
          >
            Auto-Loop: {autoLoop ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!mutedVoice) stopAstraVoice();
              setMutedVoice((v) => !v);
            }}
            aria-label={mutedVoice ? 'Unmute voice output' : 'Mute voice output'}
            className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center astra-text-secondary hover:astra-text-primary transition"
          >
            {mutedVoice ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Center Liquid-Metal Titanium Orb Stage */}
      <div className="flex-1 flex flex-col items-center justify-center py-8 gap-6">
        <button
          type="button"
          onClick={handleOrbTap}
          aria-label="Toggle Astra Live Voice microphone"
          className={`relative h-48 w-48 sm:h-56 sm:w-56 rounded-full border-2 flex items-center justify-center transition-all duration-500 orb-breathe active:scale-[0.96] ${orbScaleClass}`}
          style={{
            background:
              'radial-gradient(circle at 32% 28%, rgba(246, 224, 166, 0.34), rgba(164, 180, 206, 0.22) 38%, rgba(16, 19, 27, 0.92) 76%)',
          }}
        >
          <div className="absolute inset-3 rounded-full border border-white/15 pointer-events-none" />
          <div className="flex flex-col items-center gap-2.5 z-10">
            <AstraLogo size={64} />
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.2em] text-[#F5D37E]">
              {phase === 'listening' ? (
                <Mic className="h-3.5 w-3.5" />
              ) : phase === 'thinking' ? (
                <Sparkles className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MicOff className="h-3.5 w-3.5 opacity-80" />
              )}
              {phase === 'listening' ? 'Live' : phase === 'speaking' ? 'Voice' : 'Tap'}
            </span>
          </div>
        </button>

        <div className="text-center space-y-1.5 max-w-lg">
          <p className="text-xs font-mono uppercase tracking-[0.22em] astra-text-gold">
            {phaseLabel}
          </p>
          <p className="text-xs astra-text-muted">
            {activeModel.name} · {profile.name} ({settings.voiceLang}) · Mirror-Language Active
          </p>
          {liveCaption && (
            <div className="mt-2 px-4 py-2 rounded-2xl liquid-glass text-sm astra-text-primary">
              “{liveCaption}”
            </div>
          )}
          {statusNotice && (
            <p className="text-xs text-amber-600 dark:text-amber-300 mt-2">{statusNotice}</p>
          )}
        </div>

        {/* Live Scrolling Captions Transcript */}
        <div className="w-full max-w-2xl liquid-glass p-4 max-h-56 overflow-y-auto space-y-3">
          {turns.length === 0 ? (
            <p className="text-xs text-center astra-text-muted py-4">
              Tap the Liquid-Metal Orb to begin speaking in English, Hindi, Hinglish, or any regional Indian language — or type a spoken cue below.
            </p>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] astra-text-muted mb-0.5">
                  {turn.role === 'user' ? 'You' : 'Astra NI'}
                </span>
                <div
                  className={`px-3.5 py-2 rounded-2xl text-sm max-w-[85%] ${
                    turn.role === 'user'
                      ? 'bg-[#D4AF7A]/20 border border-[#D4AF7A]/35 astra-text-primary'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 astra-text-primary'
                  }`}
                >
                  {turn.text}
                </div>
              </div>
            ))
          )}
          <div ref={captionEndRef} />
        </div>
      </div>

      {/* Bottom Controls + Quick Voice Prompt Fallback */}
      <div className="w-full max-w-2xl mx-auto space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!fallbackInput.trim() || phase === 'thinking') return;
            const txt = fallbackInput;
            setFallbackInput('');
            void submitVoiceTurn(txt);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={fallbackInput}
            onChange={(e) => setFallbackInput(e.target.value)}
            placeholder="Or type a live voice cue (auto-speaks response)..."
            className="flex-1 astra-input rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#D4AF7A]/60"
          />
          <button
            type="submit"
            disabled={!fallbackInput.trim() || phase === 'thinking'}
            aria-label="Send live voice cue"
            className="gold-cta h-11 px-4 rounded-2xl flex items-center gap-1.5 text-xs disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Speak
          </button>
        </form>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleOrbTap}
            className="px-4 py-2.5 rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center gap-2 active:scale-[0.96]"
          >
            {phase === 'listening' ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {phase === 'listening' ? 'Pause Mic' : 'Start Listening'}
          </button>

          <button
            type="button"
            onClick={handleEndAndSave}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-2 transition active:scale-[0.96] cursor-pointer"
          >
            <PhoneOff className="h-4 w-4" />
            {turns.length > 0 ? 'End & Save to NI Chat' : 'End Voice Session'}
          </button>
        </div>
      </div>
    </div>
  );

  if (isOverlay) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Astra Live Voice Overlay"
        className="fixed inset-0 z-50 overflow-y-auto bg-[var(--astra-bg)]/95 backdrop-blur-2xl"
      >
        <div className="astra-aura-bg" aria-hidden="true" />
        <div className="relative z-10 min-h-screen flex">{containerBody}</div>
      </div>
    );
  }

  return containerBody;
}
