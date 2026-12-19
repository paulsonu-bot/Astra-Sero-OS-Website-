import { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Check,
  Code2,
  Mic,
  MicOff,
  Share2,
  Sparkles,
  Video,
} from 'lucide-react';
import { INDIA_LANGUAGES } from '../lib/constants';
import { RichMarkdown } from './RichMarkdown';
import type { AstraDropPayload, LiveModelConfig } from '../lib/types';

interface PromptArchitectViewProps {
  activeModel: LiveModelConfig;
  onSaveToVault: (title: string, category: 'Prompts', content: string, tags: string[]) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

type PromptCategory = 'Cinematic Photo' | 'Cinema Video' | 'Production Code';

type SimpleSpeechRec = {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function PromptArchitectView({
  activeModel,
  onSaveToVault,
  onCreateDrop,
}: PromptArchitectViewProps) {
  const [category, setCategory] = useState<PromptCategory>('Cinematic Photo');
  const [inputLanguage, setInputLanguage] = useState<string>('Auto-Detect');
  const [rawInput, setRawInput] = useState('');
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const recRef = useRef<SimpleSpeechRec | null>(null);

  const toggleMic = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const w = window as unknown as Record<string, unknown>;
    const Ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as
      | (new () => SimpleSpeechRec)
      | undefined;
    if (!Ctor) {
      setError('Voice dictation is not supported in this browser — type your raw idea directly.');
      return;
    }
    setError(null);
    const rec = new Ctor();
    rec.lang = inputLanguage.includes('Hindi') ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      let transcript = '';
      for (let i = 0; i < ev.results.length; i++) {
        transcript += ev.results[i]?.[0]?.transcript ?? '';
      }
      if (transcript.trim()) {
        setRawInput((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleArchitect = async () => {
    const clean = rawInput.trim();
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    setSaved(false);

    try {
      const res = await fetch('/api/ni/prompt-architect', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({
          rawInput: clean,
          category,
          inputLanguage,
          modelId: activeModel.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Prompt Architect could not synthesize right now.');
      } else {
        setOutput(data.text);
      }
    } catch {
      setError('Connection interrupted while building pro prompt.');
    } finally {
      setLoading(false);
    }
  };

  const categories: Array<{ id: PromptCategory; icon: typeof Camera; hint: string }> = [
    { id: 'Cinematic Photo', icon: Camera, hint: 'Lens, lighting, film stock & composition' },
    { id: 'Cinema Video', icon: Video, hint: 'Camera motion, pacing & audio atmosphere' },
    { id: 'Production Code', icon: Code2, hint: 'Architecture, edge cases & typed spec' },
  ];

  return (
    <div className="space-y-5">
      <div className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-beta">BETA</span>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                All-India Voice / Text → Pro Prompt
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold astra-text-primary mt-1">
              Prompt Architect Studio
            </h2>
            <p className="text-xs astra-text-secondary mt-0.5">
              Speak or type rough thoughts in Hindi, Hinglish, Tamil, Bengali, Marathi, or English — engineered into a copy-ready Master Prompt.
            </p>
          </div>
          <select
            value={inputLanguage}
            onChange={(e) => setInputLanguage(e.target.value)}
            aria-label="Prompt Architect input language"
            className="astra-input rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#D4AF7A]/60"
          >
            {INDIA_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        {/* Domain Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] ${
                  active
                    ? 'border-[#D4AF7A]/60 bg-[#D4AF7A]/14'
                    : 'border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.03] hover:border-[#D4AF7A]/35'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 astra-text-gold" />
                  <span className="text-xs font-semibold astra-text-primary">{cat.id}</span>
                </div>
                <p className="text-[11px] astra-text-muted mt-1">{cat.hint}</p>
              </button>
            );
          })}
        </div>

        {/* Raw Input + Mic */}
        <div className="relative">
          <textarea
            rows={3}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="e.g. 'Ek dark rain wali Mumbai street chahiye jisme neon gold reflections ho aur slow-mo camera bike ko follow kare...'"
            className="w-full astra-input rounded-2xl p-3.5 pr-14 text-sm focus:outline-none focus:border-[#D4AF7A]/60 resize-none"
          />
          <button
            type="button"
            onClick={toggleMic}
            aria-label={listening ? 'Stop voice dictation' : 'Dictate raw idea'}
            className={`absolute right-3 bottom-3 h-9 w-9 rounded-xl flex items-center justify-center transition active:scale-[0.95] ${
              listening
                ? 'bg-rose-600 text-white'
                : 'border border-black/10 dark:border-white/12 bg-black/[0.05] dark:bg-white/[0.06] astra-text-secondary hover:astra-text-gold'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] astra-text-muted">
            {listening ? 'Listening… speak naturally' : 'Outputs scoped Obsidian Prompt Block with 1-tap Copy'}
          </span>
          <button
            type="button"
            onClick={handleArchitect}
            disabled={!rawInput.trim() || loading}
            className="gold-cta px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50"
          >
            <Sparkles className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Architecting...' : 'Architect Master Prompt'}
          </button>
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>

      {output && (
        <div className="liquid-glass p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/10 dark:border-white/10">
            <span className="text-xs font-mono uppercase tracking-[0.18em] astra-text-gold">
              Engineered {category} Blueprint
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onCreateDrop({
                    title: `${category} Prompt`,
                    badge: 'ASTRA PROMPT ARCHITECT',
                    subtitle: inputLanguage.toUpperCase(),
                    body: output,
                  })
                }
                className="px-3 py-1.5 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 active:scale-[0.96]"
              >
                <Share2 className="h-3.5 w-3.5" />
                Astra Drop
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveToVault(
                    `Prompt (${category}): ${rawInput.trim().slice(0, 38)}`,
                    'Prompts',
                    output,
                    ['prompt-architect', category.toLowerCase()],
                  );
                  setSaved(true);
                  setTimeout(() => setSaved(false), 2200);
                }}
                className="px-3 py-1.5 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center gap-1.5 active:scale-[0.96]"
              >
                {saved ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                {saved ? 'Saved to Vault' : 'Save Prompt'}
              </button>
            </div>
          </div>
          <RichMarkdown content={output} />
        </div>
      )}
    </div>
  );
}
