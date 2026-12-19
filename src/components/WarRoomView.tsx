import { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Compass,
  Gavel,
  Hammer,
  Share2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { RichMarkdown } from './RichMarkdown';
import type { AstraDropPayload, LiveModelConfig } from '../lib/types';

interface WarRoomRounds {
  strategist: string;
  skeptic: string;
  builder: string;
  verdict: string;
}

interface WarRoomViewProps {
  activeModel: LiveModelConfig;
  onSaveToVault: (title: string, category: 'Docs', content: string, tags: string[]) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const SAMPLE_IDEAS = [
  'Launch a ₹299/month Indian creator toolkit for regional scriptwriting & reels.',
  'Build an offline-first study companion for JEE/NEET students in Tier-2 cities.',
  'Replace SaaS seat pricing with pay-per-outcome milestone billing.',
];

export function WarRoomView({ activeModel, onSaveToVault, onCreateDrop }: WarRoomViewProps) {
  const [idea, setIdea] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rounds, setRounds] = useState<WarRoomRounds | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  const handleDebate = async (customIdea?: string) => {
    const query = (customIdea ?? idea).trim();
    if (!query || loading) return;
    if (customIdea) setIdea(customIdea);
    setLoading(true);
    setError(null);
    setSaved(false);

    try {
      const res = await fetch('/api/ni/war-room', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({ idea: query, modelId: activeModel.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'War Room debate could not complete.');
      } else {
        setRounds(data.rounds);
        setElapsedMs(data.elapsedMs ?? null);
      }
    } catch {
      setError('Network interruption while convening Astra War Room.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAll = () => {
    if (!rounds) return;
    const compiled = [
      `# Astra War Room: ${idea.trim()}`,
      `## 1. Strategist Core\n${rounds.strategist}`,
      `## 2. Skeptic Core\n${rounds.skeptic}`,
      `## 3. Builder Core\n${rounds.builder}`,
      `## Executive Verdict\n${rounds.verdict}`,
    ].join('\n\n---\n\n');
    onSaveToVault(
      `War Room: ${idea.trim().slice(0, 48)}`,
      'Docs',
      compiled,
      ['war-room', 'strategy'],
    );
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  };

  return (
    <div className="space-y-5">
      <div className="liquid-glass p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-live">LIVE</span>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                3-Core Sequential Deliberation
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold astra-text-primary mt-1">
              Astra War Room
            </h2>
            <p className="text-xs astra-text-secondary mt-0.5">
              Drop one idea. Strategist, Skeptic, and Builder debate sequentially, then deliver one decisive Executive Verdict.
            </p>
          </div>
          <span className="text-[11px] font-mono astra-text-muted">{activeModel.name}</span>
        </div>

        <textarea
          rows={3}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder="Pitch an idea, product bet, pricing change, or career move in English, Hindi, or any Indian language..."
          className="w-full astra-input rounded-2xl p-3.5 text-sm focus:outline-none focus:border-[#D4AF7A]/60 resize-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_IDEAS.map((sample, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIdea(sample)}
                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] astra-text-secondary hover:astra-text-primary hover:border-[#D4AF7A]/40 transition"
              >
                Prompt {i + 1}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleDebate()}
            disabled={!idea.trim() || loading}
            className="gold-cta px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50"
          >
            <Sparkles className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Convening 3 Cores...' : 'Convene War Room'}
          </button>
        </div>

        {error && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{error}</p>
        )}
      </div>

      {rounds && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Strategist */}
            <article className="liquid-glass p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#D4AF7A]/15 border border-[#D4AF7A]/35 flex items-center justify-center astra-text-gold">
                  <Compass className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] astra-text-muted">
                    Round 01
                  </span>
                  <h3 className="font-display text-sm font-semibold astra-text-primary">
                    Strategist Core
                  </h3>
                </div>
              </div>
              <RichMarkdown content={rounds.strategist} />
            </article>

            {/* Skeptic */}
            <article className="liquid-glass p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-center justify-center text-rose-500 dark:text-rose-400">
                  <ShieldAlert className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] astra-text-muted">
                    Round 02
                  </span>
                  <h3 className="font-display text-sm font-semibold astra-text-primary">
                    Skeptic Core
                  </h3>
                </div>
              </div>
              <RichMarkdown content={rounds.skeptic} />
            </article>

            {/* Builder */}
            <article className="liquid-glass p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-300">
                  <Hammer className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] astra-text-muted">
                    Round 03
                  </span>
                  <h3 className="font-display text-sm font-semibold astra-text-primary">
                    Builder Core
                  </h3>
                </div>
              </div>
              <RichMarkdown content={rounds.builder} />
            </article>
          </div>

          {/* Executive Verdict */}
          <article className="liquid-glass-elevated p-5 sm:p-6 border border-[#D4AF7A]/40">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl gold-cta flex items-center justify-center">
                  <Gavel className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                    Final Synthesis {elapsedMs ? `· ${(elapsedMs / 1000).toFixed(1)}s` : ''}
                  </span>
                  <h3 className="font-display text-lg font-semibold astra-text-primary">
                    Executive Verdict
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onCreateDrop({
                      title: `War Room Verdict`,
                      badge: 'ASTRA WAR ROOM · VERDICT',
                      subtitle: activeModel.name.toUpperCase(),
                      body: rounds.verdict,
                    })
                  }
                  className="px-3.5 py-2 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 hover:bg-[#D4AF7A]/20 transition active:scale-[0.96]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Create Astra Drop
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center gap-1.5 transition active:scale-[0.96]"
                >
                  {saved ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                  {saved ? 'Saved to Vault' : 'Save to Vault'}
                </button>
              </div>
            </div>

            <RichMarkdown content={rounds.verdict} />
          </article>
        </div>
      )}
    </div>
  );
}
