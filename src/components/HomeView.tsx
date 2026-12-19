import { useState } from 'react';
import {
  Archive,
  ArrowUp,
  ArrowUpRight,
  AudioWaveform,
  Camera,
  ClipboardList,
  Cpu,
  FileText,
  Gavel,
  Globe,
  Headphones,
  Kanban,
  Layers,
  MessageSquare,
  Mic,
  Scissors,
  Sliders,
  Sparkles,
  Workflow,
  Wrench,
  Zap,
} from 'lucide-react';
import { getGreetingForRole } from '../lib/storage';
import { Jan2027Countdown } from './Jan2027Countdown';
import type { AstraCore, ChatThread, MainTab, SparkSaveState, UserRole } from '../lib/types';
import type { StudioToolId } from './StudioView';
import type { WaitlistTarget } from './WaitlistModal';

interface HomeViewProps {
  effectiveRole: UserRole;
  displayName: string;
  cores: AstraCore[];
  threads: ChatThread[];
  sparkState: SparkSaveState;
  vaultCount: number;
  polyglotLanguage?: string;
  onOpenPolyglot?: () => void;
  onOpenVoiceOverlay?: () => void;
  onNavigate: (tab: MainTab) => void;
  onOpenStudioTool: (tool: StudioToolId) => void;
  onOpenWaitlist: (target: WaitlistTarget) => void;
  onStartChatWithPrompt: (prompt: string, coreId?: string | null) => void;
  onSelectThread: (threadId: string) => void;
}

export function HomeView({
  effectiveRole,
  displayName,
  cores,
  threads,
  sparkState,
  vaultCount,
  polyglotLanguage = 'Auto-Detect',
  onOpenPolyglot,
  onOpenVoiceOverlay,
  onNavigate,
  onOpenStudioTool,
  onOpenWaitlist,
  onStartChatWithPrompt,
  onSelectThread,
}: HomeViewProps) {
  const [heroInput, setHeroInput] = useState('');
  const { salutation, personaTitle } = getGreetingForRole(effectiveRole);
  const roleThreads = threads
    .filter((t) => t.roleScope === effectiveRole)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 4);

  const quickPrompts =
    effectiveRole === 'ADMIN'
      ? [
          {
            title: 'Executive Strategy Brief',
            prompt: '/blueprint Architect our Q2 flagship Neural Intelligence launch with 3 milestones and risk mitigations.',
            meta: 'Commander · /blueprint',
          },
          {
            title: 'Documentary Cold Open',
            prompt: '/script-engine Write a gripping 45-second documentary opening sequence about precision engineering.',
            meta: 'Director · /script-engine',
          },
          {
            title: 'Red-Team Architecture Review',
            prompt: '/shadow Review a multi-region web workspace for single points of failure and latency bottlenecks.',
            meta: 'Sentinel · /shadow',
          },
        ]
      : [
          {
            title: 'High-Retention Story Hooks',
            prompt: '/hook Create 5 magnetic opening hooks for a creator spotlight video on focused craftsmanship.',
            meta: 'Creator · /hook',
          },
          {
            title: 'Simple First-Principles Breakdown',
            prompt: '/eli5 Explain how modern Neural Intelligence systems process context in one clear analogy.',
            meta: 'Mentor · /eli5',
          },
          {
            title: '3-Format Content Remix',
            prompt: '/remix Turn a short product launch note into an executive brief, spoken script, and bullet guide.',
            meta: 'Polyglot · /remix',
          },
        ];

  const flagshipTools: Array<{
    id: string;
    title: string;
    desc: string;
    badge: 'LIVE' | 'BETA';
    icon: typeof Mic;
    onClick: () => void;
  }> = [
    {
      id: 'agent-mode',
      title: 'Agent Mode (Micro-App Builder)',
      desc: '2-Step Architect -> Build Micro-App & Web Page Builder, YouTube Producer, Photo Editor & Custom Agents.',
      badge: 'LIVE',
      icon: Workflow,
      onClick: () => onNavigate('agent'),
    },
    {
      id: 'micro-tools',
      title: 'Micro-Tools (0 Tokens)',
      desc: '8 local everyday utilities: Image Compressor, Evidence Editor, Script Timer, QR, Palette, Password, Diff & Units.',
      badge: 'LIVE',
      icon: Wrench,
      onClick: () => onOpenStudioTool('micro-tools'),
    },
    {
      id: 'kanban',
      title: 'Astra Kanban Idea Board',
      desc: '3-column Ideas -> In Progress -> Done board with 1-tap save from NI Chat & Agent Forge.',
      badge: 'LIVE',
      icon: Kanban,
      onClick: () => onNavigate('projects'),
    },
    {
      id: 'lens',
      title: 'Astra Lens Vision',
      desc: 'Drop photos, book pages, code errors or IG/YT screenshots for instant NI notes, fixes & audits.',
      badge: 'LIVE',
      icon: Camera,
      onClick: () => onOpenStudioTool('lens'),
    },
    {
      id: 'templates',
      title: 'Daily Templates + Wingman',
      desc: 'Resume/CV, Pro Email, Exam MCQs, Diet Plan, Business Pitch & 3-Reply Wingman.',
      badge: 'LIVE',
      icon: ClipboardList,
      onClick: () => onOpenStudioTool('templates'),
    },
    {
      id: 'prompt-studio',
      title: '0-Token Prompt Studio',
      desc: 'Tap Goal + Tone + Audience + Format chips to craft elite prompts offline with zero Sparks.',
      badge: 'LIVE',
      icon: Sliders,
      onClick: () => onOpenStudioTool('prompt-studio'),
    },
    {
      id: 'snippets',
      title: 'Snippets Quick-Copy Vault',
      desc: 'Save email intros, hashtags, bio links & code blocks for 1-tap offline clipboard copy.',
      badge: 'LIVE',
      icon: Scissors,
      onClick: () => onOpenStudioTool('snippets'),
    },
    {
      id: 'war-room',
      title: 'Astra War Room',
      desc: 'Strategist, Skeptic & Builder debate 1 idea into a decisive Executive Verdict.',
      badge: 'LIVE',
      icon: Gavel,
      onClick: () => onOpenStudioTool('war-room'),
    },
    {
      id: 'multiplier',
      title: '1→10 Creator Multiplier',
      desc: '1 topic → Full Script, 3 Viral Hooks, IG Carousel, LinkedIn Post & 5 SEO Titles.',
      badge: 'LIVE',
      icon: Layers,
      onClick: () => onOpenStudioTool('multiplier'),
    },
    {
      id: 'live-voice',
      title: 'Astra Live Voice',
      desc: 'Full-screen hands-free conversation with Liquid-Metal Titanium Orb & live captions.',
      badge: 'BETA',
      icon: Mic,
      onClick: () => onNavigate('live-voice'),
    },
    {
      id: 'focus-hud',
      title: 'Astra Focus HUD',
      desc: 'Pomodoro timer + offline Rain & Deep Space Hum Web Audio + clean NI bar.',
      badge: 'LIVE',
      icon: Headphones,
      onClick: () => onNavigate('focus-hud'),
    },
  ];

  const hasHeroText = heroInput.trim().length > 0;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-32 lg:pb-12 space-y-8">
      {/* Hero Greeting Banner + Direct NI Composer */}
      <section className="liquid-glass liquid-rim-gold p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
              {effectiveRole === 'MEMBER' ? 'CREATOR STUDIO' : `${effectiveRole} WORKSPACE`} · NEURAL INTELLIGENCE OS
            </div>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold astra-text-primary tracking-tight text-balance">
              {salutation}, {effectiveRole === 'MEMBER' ? displayName || personaTitle : personaTitle}.
            </h1>
            <p className="text-sm sm:text-base astra-text-secondary leading-relaxed">
              Your Neural Intelligence engines, Astra Lens Vision, Daily Templates, 15-language All-India Polyglot suite, and live creation studio are ready.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="btn-metallic-gold h-12 px-5 rounded-[14px] text-sm font-semibold flex items-center gap-2 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
            >
              <Workflow className="h-4 w-4" />
              <span>Agent Mode</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="h-12 px-5 rounded-[14px] bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/12 text-sm font-medium astra-text-primary flex items-center gap-2 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="h-4 w-4 astra-text-gold" />
              <span>NI Chat</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenStudioTool('micro-tools')}
              className="h-12 px-4 rounded-[14px] bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/12 text-sm font-medium astra-text-primary flex items-center gap-2 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
            >
              <Wrench className="h-4 w-4 astra-text-gold" />
              <span>Micro-Tools</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenStudioTool('document-lab')}
              className="h-12 px-4 rounded-[14px] bg-[#D4AF7A]/14 hover:bg-[#D4AF7A]/22 border border-[#D4AF7A]/40 text-sm font-medium astra-text-gold flex items-center gap-2 active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
            >
              <FileText className="h-4 w-4" />
              <span>Doc Forge • Free PDFs</span>
            </button>
          </div>
        </div>

        {/* Direct Home Composer with Voice Waveform -> Send ↑ Morph */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!heroInput.trim()) return;
            const txt = heroInput.trim();
            setHeroInput('');
            onStartChatWithPrompt(txt);
          }}
          className="rounded-2xl bg-white/75 dark:bg-[#0D0F14]/85 border border-black/10 dark:border-white/12 px-3 py-2 flex items-center gap-2 shadow-sm"
        >
          {onOpenPolyglot && (
            <button
              type="button"
              onClick={onOpenPolyglot}
              title={`Output Language: ${polyglotLanguage}`}
              className="h-9 px-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 flex items-center gap-1.5 text-xs font-medium astra-text-secondary hover:astra-text-gold active:scale-[0.97] transition-all shrink-0 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 astra-text-gold" />
              <span className="hidden sm:inline max-w-[82px] truncate">
                {polyglotLanguage === 'Auto-Detect' ? 'Polyglot' : polyglotLanguage.split(' ')[0]}
              </span>
            </button>
          )}
          <input
            type="text"
            value={heroInput}
            onChange={(e) => setHeroInput(e.target.value)}
            placeholder="Ask anything in English, Hindi, Hinglish, or type / for 100+ Hacks..."
            className="flex-1 min-w-0 bg-transparent text-sm astra-text-primary placeholder:astra-text-muted focus:outline-none px-1.5"
          />
          {!hasHeroText && (
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              aria-label="Dictate in NI Chat"
              title="Voice Dictation"
              className="h-9 w-9 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] flex items-center justify-center astra-text-secondary active:scale-[0.97] transition-all shrink-0 cursor-pointer"
            >
              <Mic className="h-4 w-4" />
            </button>
          )}
          {hasHeroText ? (
            <button
              type="submit"
              aria-label="Send prompt to NI Chat"
              className="btn-metallic-gold h-9 w-9 rounded-xl flex items-center justify-center active:scale-[0.95] transition-all shrink-0 cursor-pointer"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (onOpenVoiceOverlay ? onOpenVoiceOverlay() : onNavigate('live-voice'))}
              aria-label="Open Live Voice Mode"
              title="Live Voice Mode"
              className="btn-metallic-gold h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold active:scale-[0.95] transition-all shrink-0 cursor-pointer"
            >
              <AudioWaveform className="h-4 w-4" />
              <span className="hidden sm:inline">Voice</span>
            </button>
          )}
        </form>
      </section>

      {/* Jan 2027 Android App Launch Countdown */}
      <Jan2027Countdown
        onJoinWaitlist={() =>
          onOpenWaitlist({ id: 'jan-2027-android', label: 'Jan 2027 Android Flagship App' })
        }
      />

      {/* Autonomous OS & Flagship Modules Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold astra-text-primary">
            Astra Autonomous Modules &amp; Everyday Superpowers
          </h2>
          <button
            type="button"
            onClick={() => onOpenStudioTool('lens')}
            className="text-xs font-medium astra-text-gold hover:opacity-80 cursor-pointer"
          >
            Open Full Studio →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {flagshipTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={tool.onClick}
                className="liquid-glass-subtle group p-5 text-left hover:border-[#D4AF7A]/45 transition-all active:scale-[0.98] flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="h-9 w-9 rounded-xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/30 flex items-center justify-center astra-text-gold">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className={tool.badge === 'LIVE' ? 'badge-live' : 'badge-beta'}>
                      {tool.badge}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold astra-text-primary group-hover:astra-text-gold transition-colors">
                    {tool.title}
                  </h3>
                  <p className="mt-1 text-xs astra-text-secondary leading-relaxed">{tool.desc}</p>
                </div>
                <div className="flex items-center justify-between text-xs font-medium astra-text-gold pt-1">
                  <span>Launch Module</span>
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Launch Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold astra-text-primary">
            {effectiveRole === 'MEMBER' ? 'Instant Creation Starters' : 'Command Launchpad'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="text-xs font-medium astra-text-gold hover:opacity-80 cursor-pointer"
          >
            Open blank NI Chat
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {quickPrompts.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => onStartChatWithPrompt(item.prompt)}
              className="liquid-glass-subtle group p-5 text-left hover:border-[#D4AF7A]/40 transition-all active:scale-[0.98] flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="font-mono text-[11px] astra-text-gold mb-2">{item.meta}</div>
                <h3 className="font-display text-base font-semibold astra-text-primary group-hover:astra-text-gold transition-colors">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs astra-text-muted line-clamp-2 leading-relaxed">
                  {item.prompt}
                </p>
              </div>
              <div className="flex items-center justify-between text-xs font-medium astra-text-gold">
                <span>Run in NI Chat</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Workspace Modules Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 liquid-glass-subtle p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold astra-text-primary">
                Active Astra Cores
              </h2>
              <p className="text-xs astra-text-muted">One-tap specialized Neural Intelligence personas</p>
            </div>
            {effectiveRole !== 'MEMBER' && (
              <button
                type="button"
                onClick={() => onNavigate('cores')}
                className="text-xs font-medium astra-text-gold hover:opacity-80 cursor-pointer"
              >
                All Cores
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cores.slice(0, 4).map((core) => (
              <button
                key={core.id}
                type="button"
                onClick={() => onStartChatWithPrompt('', core.id)}
                className="p-3.5 rounded-[16px] bg-black/[0.03] dark:bg-white/[0.03] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] border border-black/8 dark:border-white/[0.07] text-left transition-colors active:scale-[0.98] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold astra-text-primary truncate">
                    {core.name}
                  </span>
                  <span className="font-mono text-[10px] astra-text-gold shrink-0">@{core.handle}</span>
                </div>
                <p className="mt-1 text-xs astra-text-muted line-clamp-2">{core.tagline}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="liquid-glass-subtle p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold astra-text-primary">
                Recent Sessions
              </h2>
              <span className="font-mono text-[11px] astra-text-muted tabular-nums">
                {roleThreads.length} active
              </span>
            </div>

            {roleThreads.length === 0 ? (
              <p className="text-xs astra-text-muted py-3">
                Start a conversation in NI Chat and your threads will appear here.
              </p>
            ) : (
              <div className="divide-y divide-black/8 dark:divide-white/[0.06]">
                {roleThreads.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectThread(t.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:astra-text-gold transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-medium astra-text-primary truncate">{t.title}</span>
                    <span className="font-mono text-[10px] astra-text-muted shrink-0 tabular-nums">
                      {t.messages.length} msgs
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('spark')}
              className="liquid-glass-subtle p-4 text-left hover:border-[#D4AF7A]/40 transition-colors active:scale-[0.98] cursor-pointer"
            >
              <Zap className="h-4 w-4 astra-text-gold mb-2" />
              <div className="font-display text-sm font-semibold astra-text-primary">Astra Spark</div>
              <div className="mt-1 font-mono text-[11px] astra-text-muted tabular-nums">
                25 Games · {sparkState.totalSolved} cleared
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('vault')}
              className="liquid-glass-subtle p-4 text-left hover:border-[#D4AF7A]/40 transition-colors active:scale-[0.98] cursor-pointer"
            >
              <Archive className="h-4 w-4 astra-text-gold mb-2" />
              <div className="font-display text-sm font-semibold astra-text-primary">
                {effectiveRole === 'MEMBER' ? 'Library' : 'Vault'}
              </div>
              <div className="mt-1 font-mono text-[11px] astra-text-muted tabular-nums">
                {vaultCount} saved items
              </div>
            </button>

            {effectiveRole !== 'MEMBER' && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('cores')}
                  className="liquid-glass-subtle p-4 text-left hover:border-[#D4AF7A]/40 transition-colors active:scale-[0.98] cursor-pointer"
                >
                  <Cpu className="h-4 w-4 astra-text-secondary mb-2" />
                  <div className="font-display text-sm font-semibold astra-text-primary">Astra Cores</div>
                  <div className="mt-1 font-mono text-[11px] astra-text-muted tabular-nums">
                    {cores.length} personas
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenStudioTool('lab')}
                  className="liquid-glass-subtle p-4 text-left hover:border-[#D4AF7A]/40 transition-colors active:scale-[0.98] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 astra-text-gold mb-2" />
                  <div className="font-display text-sm font-semibold astra-text-primary">Astra Lab</div>
                  <div className="mt-1 font-mono text-[11px] astra-text-muted">
                    Live Web Builder
                  </div>
                </button>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
