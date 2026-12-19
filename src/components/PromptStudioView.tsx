import { useMemo, useState } from 'react';
import { Archive, Check, Copy, Send, Sliders } from 'lucide-react';
import { OUTPUT_LANGUAGE_OPTIONS } from '../lib/constants';
import { assembleLocalPrompt } from '../lib/sparksShield';
import type { VaultCategory } from '../lib/types';

interface PromptStudioViewProps {
  onSendToChat: (prompt: string) => void;
  onSaveToVault: (title: string, category: VaultCategory, content: string, tags: string[]) => void;
}

const GOALS = [
  'High-Retention Script',
  'System Architecture',
  'Marketing Strategy',
  'Exam Study Guide',
  'Sales Cold Outreach',
  'Deep Code Review',
];

const TONES = [
  'Executive & Crisp',
  'Friendly Hinglish',
  'Bold & Persuasive',
  'First-Principles Teacher',
  'Cinematic Storyteller',
  'Ruthless Critic',
];

const AUDIENCES = [
  'Busy Founders',
  'Indian College Students',
  'Senior Engineers',
  'Instagram / YouTube Viewers',
  'Enterprise Clients',
  'Complete Beginners',
];

const FORMATS = [
  'Markdown Blueprint + Table',
  'Step-by-Step Action Checklist',
  '60-Second Spoken Script',
  'Copy-Ready Email / Post',
  'Flashcards & 5 MCQs',
  'Production Code + Trade-offs',
];

export function PromptStudioView({ onSendToChat, onSaveToVault }: PromptStudioViewProps) {
  const [goal, setGoal] = useState(GOALS[0]);
  const [tone, setTone] = useState(TONES[0]);
  const [audience, setAudience] = useState(AUDIENCES[0]);
  const [format, setFormat] = useState(FORMATS[0]);
  const [language, setLanguage] = useState<string>('Mirror User Language');
  const [topic, setTopic] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const builtPrompt = useMemo(
    () => assembleLocalPrompt({ goal, tone, audience, format, topic, language }),
    [goal, tone, audience, format, topic, language],
  );

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(builtPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  function renderChipRow(
    label: string,
    items: string[],
    selected: string,
    onSelect: (val: string) => void,
  ) {
    return (
      <div className="space-y-2">
        <div className="font-mono text-[10px] uppercase tracking-[0.16em] astra-text-gold">
          {label}
        </div>
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onSelect(item)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                selected === item
                  ? 'btn-metallic-gold border-transparent'
                  : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-primary'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <span className="badge-live">0-TOKEN · UNLIMITED</span>
          <span className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
            OFFLINE TAP-TO-BUILD ENGINE
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
          Astra Prompt Studio
        </h1>
        <p className="mt-1 text-sm astra-text-secondary">
          Tap Goal + Tone + Audience + Format chips to assemble pro-grade prompts locally with zero sparks used.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 liquid-glass p-5 space-y-5">
          {renderChipRow('1. Goal', GOALS, goal, setGoal)}
          {renderChipRow('2. Tone', TONES, tone, setTone)}
          {renderChipRow('3. Audience', AUDIENCES, audience, setAudience)}
          {renderChipRow('4. Deliverable Format', FORMATS, format, setFormat)}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-black/10 dark:border-white/10">
            <div>
              <label
                htmlFor="prompt-studio-topic"
                className="block font-mono text-[10px] uppercase tracking-[0.16em] astra-text-gold mb-1.5"
              >
                5. Topic / Context
              </label>
              <input
                id="prompt-studio-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Launching an Indian fintech micro-app"
                className="w-full h-10 rounded-xl astra-input px-3 text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="prompt-studio-lang"
                className="block font-mono text-[10px] uppercase tracking-[0.16em] astra-text-gold mb-1.5"
              >
                6. Output Language
              </label>
              <select
                id="prompt-studio-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 rounded-xl astra-input px-3 text-xs"
              >
                {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live Scoped Obsidian Preview */}
        <div className="lg:col-span-5 liquid-glass p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 astra-text-gold" />
                <h2 className="font-display text-sm font-semibold astra-text-primary">
                  Assembled Master Prompt
                </h2>
              </div>
              <span className="font-mono text-[10px] astra-text-gold">0 SPARKS</span>
            </div>

            <pre className="rounded-2xl bg-[#07090D] border border-white/10 p-4 font-mono text-xs leading-relaxed text-[#E7ECF5] whitespace-pre-wrap select-text max-h-[360px] overflow-y-auto">
              {builtPrompt}
            </pre>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 h-10 px-3 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/12 text-xs font-medium astra-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Prompt'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveToVault(`Prompt: ${goal}`, 'Prompts', `\`\`\`prompt\n${builtPrompt}\n\`\`\``, [
                  'prompt-studio',
                  goal.toLowerCase(),
                ]);
                setSaved(true);
                window.setTimeout(() => setSaved(false), 1800);
              }}
              className="h-10 px-3 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 text-xs astra-text-gold flex items-center gap-1.5 cursor-pointer"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>{saved ? 'Saved ✓' : 'Vault'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSendToChat(builtPrompt)}
              className="btn-metallic-gold w-full h-10 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send to NI Chat</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
