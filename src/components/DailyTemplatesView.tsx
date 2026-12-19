import { useState } from 'react';
import {
  Archive,
  BookOpenCheck,
  Briefcase,
  Check,
  Copy,
  Dumbbell,
  FileUser,
  Mail,
  MessageSquareQuote,
  Share2,
  Sparkles,
} from 'lucide-react';
import { RichMarkdown } from './RichMarkdown';
import { getOrCreateClientId } from '../lib/storage';
import type { AstraDropPayload, LiveModelConfig, VaultCategory } from '../lib/types';

interface DailyTemplatesViewProps {
  activeModel: LiveModelConfig;
  isGuest?: boolean;
  authToken?: string | null;
  onSparkConsumed?: (serverRemaining?: number) => void;
  onLimitBlocked?: () => void;
  onSaveToVault: (title: string, category: VaultCategory, content: string, tags: string[]) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

type TemplateId = 'resume' | 'email' | 'exam' | 'fitness' | 'pitch' | 'reply-wingman';

interface TemplateDef {
  id: TemplateId;
  title: string;
  tagline: string;
  placeholder: string;
  extraLabel: string;
  extraPlaceholder: string;
  icon: typeof FileUser;
}

const TEMPLATES: TemplateDef[] = [
  {
    id: 'resume',
    title: 'Resume & CV Builder',
    tagline: 'ATS-ready headline, skills matrix & metric-backed bullets.',
    placeholder: 'Paste your skills, projects, education, or target role (e.g. Full-Stack React Engineer, 2 yrs exp)...',
    extraLabel: 'Target Role / Company',
    extraPlaceholder: 'e.g. Senior Frontend Engineer at Razorpay',
    icon: FileUser,
  },
  {
    id: 'email',
    title: 'Pro Email Writer',
    tagline: 'Sharp subject lines & executive-grade email copy.',
    placeholder: 'What do you need to communicate? (e.g. Follow up on client proposal and confirm Friday call)...',
    extraLabel: 'Recipient & Tone',
    extraPlaceholder: 'e.g. Startup Founder · Polite & Confident',
    icon: Mail,
  },
  {
    id: 'exam',
    title: 'Exam Notes & MCQs',
    tagline: 'High-yield study sheet, key formulas & 5 MCQs with answers.',
    placeholder: 'Enter chapter, topic, or paste syllabus notes (e.g. Thermodynamics Laws & Carnot Cycle)...',
    extraLabel: 'Exam / Level',
    extraPlaceholder: 'e.g. JEE Mains / UPSC / Semester Finals',
    icon: BookOpenCheck,
  },
  {
    id: 'fitness',
    title: 'Diet & Workout Planner',
    tagline: '7-day workout split & macro-balanced Indian meal plan.',
    placeholder: 'Goal, age, height/weight & schedule (e.g. Lean muscle gain, 45 min home/gym, veg high-protein)...',
    extraLabel: 'Diet Preference',
    extraPlaceholder: 'e.g. Indian Vegetarian · 2200 kcal',
    icon: Dumbbell,
  },
  {
    id: 'pitch',
    title: 'Business Pitch',
    tagline: 'Investor narrative, moat, pricing model & 30s elevator pitch.',
    placeholder: 'Describe your startup/product idea, target market, and early traction...',
    extraLabel: 'Audience / Stage',
    extraPlaceholder: 'e.g. Pre-Seed Angels · India SaaS',
    icon: Briefcase,
  },
  {
    id: 'reply-wingman',
    title: 'Instant Reply Wingman',
    tagline: '3 ready-to-send replies: Pro, Friendly Hinglish & Short & Smart.',
    placeholder: 'Paste the WhatsApp, LinkedIn, Slack, or DM message you received...',
    extraLabel: 'Desired Outcome',
    extraPlaceholder: 'e.g. Politely decline without burning bridges',
    icon: MessageSquareQuote,
  },
];

interface WingmanReplies {
  pro: string;
  friendlyHinglish: string;
  shortSmart: string;
}

export function DailyTemplatesView({
  activeModel,
  isGuest = false,
  authToken = null,
  onSparkConsumed,
  onLimitBlocked,
  onSaveToVault,
  onCreateDrop,
}: DailyTemplatesViewProps) {
  const [selectedId, setSelectedId] = useState<TemplateId>('reply-wingman');
  const [input, setInput] = useState('');
  const [extra, setExtra] = useState('');
  const [loading, setLoading] = useState(false);
  const [outputText, setOutputText] = useState('');
  const [wingman, setWingman] = useState<WingmanReplies | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeTemplate = TEMPLATES.find((t) => t.id === selectedId) ?? TEMPLATES[0];

  async function handleRun() {
    if (!input.trim() || loading) return;
    setLoading(true);
    setError(null);
    setOutputText('');
    setWingman(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/ni/template', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          templateId: selectedId,
          input: input.trim(),
          extra: extra.trim(),
          modelId: activeModel.id,
          isGuest,
        }),
      });
      const data = await res.json();
      if (res.status === 429 || data.limitReached) {
        setError(data.error || '6-hour Free Spark Shield reached.');
        onLimitBlocked?.();
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not generate template output.');
        return;
      }
      onSparkConsumed?.(
        typeof data.remainingSparks === 'number' ? data.remainingSparks : undefined,
      );
      if (data.wingman) {
        setWingman(data.wingman as WingmanReplies);
      } else {
        setOutputText(data.text || '');
      }
    } catch {
      setError('Unable to reach Daily Templates engine.');
    } finally {
      setLoading(false);
    }
  }

  async function copyValue(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <span className="badge-live">LIVE</span>
          <span className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
            ALL-ROUNDER PRODUCTIVITY SUITE
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
          Astra Daily Templates
        </h1>
        <p className="mt-1 text-sm astra-text-secondary">
          1-tap flagship workflows for career, study, wellness, pitching, and instant 3-style message replies.
        </p>
      </div>

      {/* 6 Template Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {TEMPLATES.map((tpl) => {
          const Icon = tpl.icon;
          const active = tpl.id === selectedId;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setSelectedId(tpl.id);
                setError(null);
              }}
              className={`p-4 rounded-[18px] border text-left transition-all active:scale-[0.98] cursor-pointer ${
                active
                  ? 'bg-[#D4AF7A]/16 border-[#D4AF7A]/55 shadow-sm'
                  : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/35'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/30 flex items-center justify-center astra-text-gold shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="font-display text-sm font-semibold astra-text-primary">
                  {tpl.title}
                </div>
              </div>
              <p className="mt-2 text-xs astra-text-secondary leading-relaxed">{tpl.tagline}</p>
            </button>
          );
        })}
      </div>

      {/* Template Input Card */}
      <div className="liquid-glass p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold astra-text-primary">
            {activeTemplate.title}
          </h2>
          <span className="font-mono text-[10px] astra-text-gold">{activeModel.name}</span>
        </div>

        <textarea
          rows={4}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={activeTemplate.placeholder}
          aria-label={`${activeTemplate.title} input`}
          className="w-full rounded-2xl astra-input p-3.5 text-sm leading-relaxed"
        />

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <label className="sr-only" htmlFor="tpl-extra">
              {activeTemplate.extraLabel}
            </label>
            <input
              id="tpl-extra"
              type="text"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder={`${activeTemplate.extraLabel}: ${activeTemplate.extraPlaceholder}`}
              className="w-full h-11 rounded-xl astra-input px-3.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleRun}
            disabled={!input.trim() || loading}
            className="btn-metallic-gold h-11 px-6 rounded-xl text-xs font-display tracking-[0.12em] flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? 'GENERATING...' : 'GENERATE NOW'}</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-500/10 border border-red-400/30 px-3.5 py-2 text-xs text-red-600 dark:text-red-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* Instant Reply Wingman 3-Card Output */}
      {wingman && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              { key: 'pro', title: 'Pro', badge: 'EXECUTIVE', text: wingman.pro },
              { key: 'hinglish', title: 'Friendly Hinglish', badge: 'WARM INDIA', text: wingman.friendlyHinglish },
              { key: 'short', title: 'Short & Smart', badge: 'CRISP 1-LINER', text: wingman.shortSmart },
            ] as const
          ).map((card) => (
            <div
              key={card.key}
              className="liquid-glass-subtle p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold astra-text-primary">
                    {card.title}
                  </h3>
                  <span className="font-mono text-[9px] astra-text-gold">{card.badge}</span>
                </div>
                <p className="text-sm astra-text-secondary leading-relaxed whitespace-pre-wrap">
                  {card.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyValue(card.key, card.text)}
                className="btn-metallic-gold h-9 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedKey === card.key ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === card.key ? 'Copied!' : 'Copy Reply'}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Standard Rich Markdown Output */}
      {outputText && (
        <div className="liquid-glass-subtle p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/10 dark:border-white/10">
            <span className="font-display text-sm font-semibold astra-text-primary">
              {activeTemplate.title} Output
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => copyValue('full', outputText)}
                className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'full' ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'full' ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveToVault(activeTemplate.title, 'Docs', outputText, ['template', selectedId])
                }
                className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5 astra-text-gold" />
                <span>Save to Vault</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateDrop({
                    title: activeTemplate.title,
                    badge: 'ASTRA TEMPLATE',
                    subtitle: activeModel.name.toUpperCase(),
                    body: outputText,
                  })
                }
                className="h-8 px-3 rounded-lg bg-[#D4AF7A]/16 border border-[#D4AF7A]/35 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Astra Drop</span>
              </button>
            </div>
          </div>
          <RichMarkdown content={outputText} />
        </div>
      )}
    </section>
  );
}
