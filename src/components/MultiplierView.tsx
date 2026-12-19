import { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Film,
  Flame,
  Hash,
  Layers,
  Linkedin,
  Share2,
  Sparkles,
} from 'lucide-react';
import { RichMarkdown } from './RichMarkdown';
import { downloadTextFile } from '../lib/markdown';
import type { AstraDropPayload, LiveModelConfig } from '../lib/types';

interface MultiplierPack {
  fullScript: string;
  viralHooks: string[];
  instagramCarousel: string[];
  linkedinPost: string;
  seoTitles: string[];
  seoTags: string[];
}

interface MultiplierViewProps {
  activeModel: LiveModelConfig;
  onSaveToVault: (title: string, category: 'Scripts', content: string, tags: string[]) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

type PackTab = 'script' | 'hooks' | 'carousel' | 'linkedin' | 'seo';

export function MultiplierView({
  activeModel,
  onSaveToVault,
  onCreateDrop,
}: MultiplierViewProps) {
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pack, setPack] = useState<MultiplierPack | null>(null);
  const [tab, setTab] = useState<PackTab>('script');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleGenerate = async () => {
    const clean = topic.trim();
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    setSaved(false);

    try {
      const res = await fetch('/api/ni/multiplier', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({ topic: clean, modelId: activeModel.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Creator Multiplier failed.');
      } else {
        setPack(data.pack);
        setTab('script');
      }
    } catch {
      setError('Connection error while generating 1→10 content suite.');
    } finally {
      setLoading(false);
    }
  };

  const getCurrentTabMarkdown = (): string => {
    if (!pack) return '';
    if (tab === 'script') return pack.fullScript;
    if (tab === 'hooks') {
      return pack.viralHooks.map((h, i) => `### Hook ${i + 1}\n\n${h}`).join('\n\n');
    }
    if (tab === 'carousel') {
      return pack.instagramCarousel
        .map((slide, i) => `### Slide ${i + 1}\n\n${slide}`)
        .join('\n\n');
    }
    if (tab === 'linkedin') return pack.linkedinPost;
    return [
      '### 5 High-CTR SEO Titles',
      ...pack.seoTitles.map((t, i) => `${i + 1}. **${t}**`),
      '',
      '### Discoverable SEO Tags',
      pack.seoTags.map((tag) => `\`#${tag.replace(/^#/, '')}\``).join(' · '),
    ].join('\n');
  };

  const getFullBundleMarkdown = (): string => {
    if (!pack) return '';
    return [
      `# Astra 1→10 Creator Suite: ${topic.trim()}`,
      `## Full Video Script\n\n${pack.fullScript}`,
      `## 3 Viral Hooks\n\n${pack.viralHooks.map((h, i) => `${i + 1}. ${h}`).join('\n')}`,
      `## Instagram Carousel\n\n${pack.instagramCarousel.map((s, i) => `**Slide ${i + 1}:** ${s}`).join('\n\n')}`,
      `## LinkedIn Authority Post\n\n${pack.linkedinPost}`,
      `## 5 SEO Titles\n\n${pack.seoTitles.map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
      `## SEO Tags\n\n${pack.seoTags.join(', ')}`,
    ].join('\n\n---\n\n');
  };

  const handleCopyCurrent = async () => {
    const content = getCurrentTabMarkdown();
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const tabs: Array<{ id: PackTab; label: string; icon: typeof Film }> = [
    { id: 'script', label: '1 Full Script', icon: Film },
    { id: 'hooks', label: '3 Viral Hooks', icon: Flame },
    { id: 'carousel', label: 'IG Carousel', icon: Layers },
    { id: 'linkedin', label: 'LinkedIn Post', icon: Linkedin },
    { id: 'seo', label: '5 SEO Titles & Tags', icon: Hash },
  ];

  return (
    <div className="space-y-5">
      <div className="liquid-glass p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-live">LIVE</span>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                Multi-Platform Content Engine
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold astra-text-primary mt-1">
              Astra 1→10 Creator Multiplier
            </h2>
            <p className="text-xs astra-text-secondary mt-0.5">
              Turn one topic or YouTube idea into a full script, 3 viral hooks, Instagram carousel, LinkedIn post, and 5 SEO titles + tags.
            </p>
          </div>
          <span className="text-[11px] font-mono astra-text-muted">{activeModel.name}</span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleGenerate();
            }}
            placeholder="e.g. Why Indian creators are switching to 60-second documentary storytelling..."
            className="flex-1 astra-input rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#D4AF7A]/60"
          />
          <button
            type="button"
            onClick={handleGenerate}
            disabled={!topic.trim() || loading}
            className="gold-cta px-5 py-3 rounded-2xl text-xs flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
          >
            <Sparkles className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Multiplying...' : 'Multiply 1→10'}
          </button>
        </div>

        {error && <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>

      {pack && (
        <div className="liquid-glass p-5 sm:p-6 space-y-4">
          {/* Swipeable / Scrollable Deliverable Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition active:scale-[0.96] ${
                    active
                      ? 'gold-cta'
                      : 'border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] astra-text-secondary hover:astra-text-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Active Card Content */}
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.03] p-4 sm:p-5">
            <RichMarkdown content={getCurrentTabMarkdown()} />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCurrent}
                className="px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center gap-1.5 active:scale-[0.96]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied Card' : 'Copy Card'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateDrop({
                    title: topic.trim().slice(0, 64) || '1→10 Creator Drop',
                    badge: `ASTRA 1→10 · ${tabs.find((t) => t.id === tab)?.label.toUpperCase()}`,
                    subtitle: 'CREATOR MULTIPLIER',
                    body: getCurrentTabMarkdown(),
                  })
                }
                className="px-3.5 py-2 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 active:scale-[0.96]"
              >
                <Share2 className="h-3.5 w-3.5" />
                Create Astra Drop
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `astra-1to10-${Date.now()}.md`,
                    getFullBundleMarkdown(),
                    'text/markdown;charset=utf-8',
                  )
                }
                className="px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center gap-1.5 active:scale-[0.96]"
              >
                <Download className="h-3.5 w-3.5" />
                Export All (.md)
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveToVault(
                    `1→10 Suite: ${topic.trim().slice(0, 44)}`,
                    'Scripts',
                    getFullBundleMarkdown(),
                    ['multiplier', 'creator'],
                  );
                  setSaved(true);
                  setTimeout(() => setSaved(false), 2400);
                }}
                className="px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center gap-1.5 active:scale-[0.96]"
              >
                {saved ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                {saved ? 'Saved to Vault' : 'Save Suite'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
