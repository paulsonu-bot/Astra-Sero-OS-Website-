import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Code2,
  Cpu,
  FileText,
  Film,
  Gavel,
  GitMerge,
  Image as ImageIcon,
  Layers,
  Lock,
  Music,
  Radio,
  Scissors,
  Sliders,
  Smartphone,
  Sparkles,
  Wand2,
  Wrench,
} from 'lucide-react';
import { STUDIO_TEASERS } from '../lib/constants';
import { Jan2027Countdown } from './Jan2027Countdown';
import { AstraModuleFallback } from './AstraModuleFallback';
import type { WaitlistTarget } from './WaitlistModal';
import type {
  AstraDropPayload,
  LiveModelConfig,
  SnippetCategory,
  SnippetItem,
  VaultCategory,
} from '../lib/types';

const PhotoStudioView = lazy(() =>
  import('./PhotoStudioView').then((m) => ({ default: m.PhotoStudioView })),
);
const VideoStudioView = lazy(() =>
  import('./VideoStudioView').then((m) => ({ default: m.VideoStudioView })),
);
const MusicStudioView = lazy(() =>
  import('./MusicStudioView').then((m) => ({ default: m.MusicStudioView })),
);
const MicroToolsView = lazy(() =>
  import('./MicroToolsView').then((m) => ({ default: m.MicroToolsView })),
);
const AstraFlowView = lazy(() =>
  import('./AstraFlowView').then((m) => ({ default: m.AstraFlowView })),
);
const AstraLensView = lazy(() =>
  import('./AstraLensView').then((m) => ({ default: m.AstraLensView })),
);
const DocumentLabView = lazy(() =>
  import('./DocumentLabView').then((m) => ({ default: m.DocumentLabView })),
);
const MediaLabView = lazy(() =>
  import('./MediaLabView').then((m) => ({ default: m.MediaLabView })),
);
const DailyTemplatesView = lazy(() =>
  import('./DailyTemplatesView').then((m) => ({ default: m.DailyTemplatesView })),
);
const PromptStudioView = lazy(() =>
  import('./PromptStudioView').then((m) => ({ default: m.PromptStudioView })),
);
const SnippetsVaultView = lazy(() =>
  import('./SnippetsVaultView').then((m) => ({ default: m.SnippetsVaultView })),
);
const AstraLabView = lazy(() =>
  import('./AstraLabView').then((m) => ({ default: m.AstraLabView })),
);
const WarRoomView = lazy(() =>
  import('./WarRoomView').then((m) => ({ default: m.WarRoomView })),
);
const MultiplierView = lazy(() =>
  import('./MultiplierView').then((m) => ({ default: m.MultiplierView })),
);
const XmlBlueprintStudio = lazy(() =>
  import('./XmlBlueprintStudio').then((m) => ({ default: m.XmlBlueprintStudio })),
);
const PromptArchitectView = lazy(() =>
  import('./PromptArchitectView').then((m) => ({ default: m.PromptArchitectView })),
);

export type StudioToolId =
  | 'photo-studio'
  | 'video-studio'
  | 'music-studio'
  | 'micro-tools'
  | 'astra-flow'
  | 'lens'
  | 'document-lab'
  | 'media-lab'
  | 'templates'
  | 'prompt-studio'
  | 'snippets'
  | 'lab'
  | 'war-room'
  | 'multiplier'
  | 'xml'
  | 'prompt-architect';

interface StudioViewProps {
  activeModel: LiveModelConfig;
  isGuest?: boolean;
  guestSparksRemaining?: number;
  authToken?: string | null;
  labHtml: string;
  onChangeLabHtml: (html: string) => void;
  waitlistIds: string[];
  onOpenWaitlist: (target: WaitlistTarget) => void;
  snippets: SnippetItem[];
  onAddSnippet: (title: string, category: SnippetCategory, content: string) => void;
  onDeleteSnippet: (id: string) => void;
  onSendPromptToChat: (prompt: string) => void;
  onSparkConsumed?: (serverRemaining?: number) => void;
  onLimitBlocked?: () => void;
  onSaveToVault: (title: string, category: VaultCategory, content: string, tags: string[]) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
  initialTool?: StudioToolId;
  onInitialToolHandled?: () => void;
  launchPayload?: { subTab?: string; prompt?: string; nonce: number } | null;
  onLaunchPayloadHandled?: () => void;
  onActiveToolChange?: (tool: StudioToolId) => void;
}

export function StudioView({
  activeModel,
  isGuest = false,
  guestSparksRemaining,
  authToken = null,
  labHtml,
  onChangeLabHtml,
  waitlistIds,
  onOpenWaitlist,
  snippets,
  onAddSnippet,
  onDeleteSnippet,
  onSendPromptToChat,
  onSparkConsumed,
  onLimitBlocked,
  onSaveToVault,
  onCreateDrop,
  initialTool,
  onInitialToolHandled,
  launchPayload = null,
  onLaunchPayloadHandled,
  onActiveToolChange,
}: StudioViewProps) {
  const [activeTool, setActiveTool] = useState<StudioToolId>(initialTool || 'photo-studio');
  const [activeLaunch, setActiveLaunch] = useState<{
    subTab?: string;
    prompt?: string;
    nonce: number;
  } | null>(null);
  const [failedTeasers, setFailedTeasers] = useState<Record<string, boolean>>({});
  const subTabRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialTool) {
      setActiveTool(initialTool);
      onActiveToolChange?.(initialTool);
      onInitialToolHandled?.();
    }
  }, [initialTool, onInitialToolHandled, onActiveToolChange]);

  useEffect(() => {
    if (launchPayload) {
      setActiveLaunch(launchPayload);
      onLaunchPayloadHandled?.();
    }
  }, [launchPayload, onLaunchPayloadHandled]);

  function selectTool(tool: StudioToolId) {
    setActiveTool(tool);
    onActiveToolChange?.(tool);
  }

  function scrollSubTabs(delta: number) {
    subTabRailRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }

  const studioTools: Array<{
    id: StudioToolId;
    label: string;
    badge: 'LIVE' | 'BETA' | '0-TOKEN';
    icon: typeof Code2;
  }> = [
    { id: 'photo-studio', label: 'Photo Studio', badge: 'LIVE', icon: ImageIcon },
    { id: 'video-studio', label: 'Video Studio', badge: 'LIVE', icon: Film },
    { id: 'music-studio', label: 'Music Studio', badge: 'LIVE', icon: Music },
    { id: 'micro-tools', label: 'Micro-Tools', badge: '0-TOKEN', icon: Wrench },
    { id: 'astra-flow', label: 'Astra Flow', badge: 'LIVE', icon: GitMerge },
    { id: 'document-lab', label: 'Doc & Deck Forge', badge: 'LIVE', icon: FileText },
    { id: 'lab', label: 'Astra Lab', badge: 'LIVE', icon: Code2 },
    { id: 'lens', label: 'Astra Lens + OCR', badge: 'LIVE', icon: Camera },
    { id: 'media-lab', label: 'Media Lab', badge: 'LIVE', icon: Music },
    { id: 'templates', label: 'Daily Templates', badge: 'LIVE', icon: ClipboardList },
    { id: 'prompt-studio', label: 'Prompt Studio', badge: '0-TOKEN', icon: Sliders },
    { id: 'snippets', label: 'Snippets Vault', badge: '0-TOKEN', icon: Scissors },
    { id: 'war-room', label: 'War Room', badge: 'LIVE', icon: Gavel },
    { id: 'multiplier', label: '1→10 Multiplier', badge: 'LIVE', icon: Layers },
    { id: 'xml', label: 'Alight Motion .XML', badge: 'BETA', icon: Film },
    { id: 'prompt-architect', label: 'Prompt Architect', badge: 'BETA', icon: Wand2 },
  ];

  const activeToolLabel =
    studioTools.find((t) => t.id === activeTool)?.label ?? 'Astra Studio';

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 lg:pb-12 space-y-8">
      {/* Studio Sub-Navigation Switcher with Left/Right Scroll Indicators */}
      <div className="relative flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => scrollSubTabs(-240)}
          aria-label="Scroll studio tools left"
          className="h-9 w-8 shrink-0 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/50 flex items-center justify-center astra-text-secondary hover:astra-text-gold transition-colors cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="relative flex-1 min-w-0">
          <div
            ref={subTabRailRef}
            className="flex items-center gap-2 overflow-x-auto pb-1 pr-10 scroll-smooth"
          >
            {studioTools.map((tool) => {
              const Icon = tool.icon;
              const selected = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => selectTool(tool.id)}
                  className={`px-3.5 py-2.5 rounded-2xl border text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-all active:scale-[0.97] cursor-pointer ${
                    selected
                      ? 'border-[#D4AF7A]/60 bg-[#D4AF7A]/16 astra-text-primary shadow-sm'
                      : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.03] astra-text-secondary hover:astra-text-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 astra-text-gold" />
                  <span>{tool.label}</span>
                  <span className={tool.badge === 'BETA' ? 'badge-beta' : 'badge-live'}>
                    {tool.badge}
                  </span>
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--astra-bg)] via-[var(--astra-bg)]/85 to-transparent"
          />
        </div>

        <button
          type="button"
          onClick={() => scrollSubTabs(240)}
          aria-label="Scroll studio tools right"
          className="h-9 w-8 shrink-0 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/50 flex items-center justify-center astra-text-secondary hover:astra-text-gold transition-colors cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* ACTIVE STUDIO MODULE (Code-Split on Demand) */}
      <Suspense fallback={<AstraModuleFallback compact label={`Loading ${activeToolLabel}`} />}>
        {activeTool === 'photo-studio' && (
          <PhotoStudioView
            authToken={authToken}
            isGuest={isGuest}
            guestSparksRemaining={guestSparksRemaining}
            onCreateDrop={onCreateDrop}
            onSaveToVault={(title, cat, content) =>
              onSaveToVault(title, cat, content, ['photo-studio'])
            }
            onSparkConsumed={onSparkConsumed}
            onLimitBlocked={onLimitBlocked}
            initialPrompt={activeLaunch?.prompt}
            autoStickyNotes={activeLaunch?.subTab === 'notes'}
            launchNonce={activeLaunch?.nonce}
          />
        )}

        {activeTool === 'video-studio' && (
          <VideoStudioView
            authToken={authToken}
            isGuest={isGuest}
            onCreateDrop={onCreateDrop}
            initialSubTab={
              activeLaunch?.subTab === 'vault' ||
              activeLaunch?.subTab === 'youtube' ||
              activeLaunch?.subTab === 'bridges' ||
              activeLaunch?.subTab === 'cinema' ||
              activeLaunch?.subTab === 'reel'
                ? activeLaunch.subTab
                : undefined
            }
            initialQuery={activeLaunch?.prompt}
            launchNonce={activeLaunch?.nonce}
          />
        )}

        {activeTool === 'music-studio' && (
          <MusicStudioView
            authToken={authToken}
            isGuest={isGuest}
            initialPrompt={activeLaunch?.prompt}
            launchNonce={activeLaunch?.nonce}
          />
        )}

        {activeTool === 'micro-tools' && (
          <MicroToolsView authToken={authToken} isGuest={isGuest} />
        )}

        {activeTool === 'astra-flow' && (
          <AstraFlowView authToken={authToken} isGuest={isGuest} />
        )}

        {activeTool === 'lens' && (
          <AstraLensView
            activeModel={activeModel}
            isGuest={isGuest}
            authToken={authToken}
            onSparkConsumed={onSparkConsumed}
            onLimitBlocked={onLimitBlocked}
            onSendToChat={onSendPromptToChat}
            onSaveToVault={onSaveToVault}
            onCreateDrop={onCreateDrop}
          />
        )}

        {activeTool === 'document-lab' && (
          <DocumentLabView
            isGuest={isGuest}
            authToken={authToken}
            onSparkConsumed={onSparkConsumed}
            onLimitBlocked={onLimitBlocked}
            onSendPromptToChat={onSendPromptToChat}
            onSaveToVault={onSaveToVault}
          />
        )}

        {activeTool === 'media-lab' && <MediaLabView isGuest={isGuest} authToken={authToken} />}

        {activeTool === 'templates' && (
          <DailyTemplatesView
            activeModel={activeModel}
            isGuest={isGuest}
            authToken={authToken}
            onSparkConsumed={onSparkConsumed}
            onLimitBlocked={onLimitBlocked}
            onSaveToVault={onSaveToVault}
            onCreateDrop={onCreateDrop}
          />
        )}

        {activeTool === 'prompt-studio' && (
          <PromptStudioView onSendToChat={onSendPromptToChat} onSaveToVault={onSaveToVault} />
        )}

        {activeTool === 'snippets' && (
          <SnippetsVaultView
            snippets={snippets}
            onAddSnippet={onAddSnippet}
            onDeleteSnippet={onDeleteSnippet}
          />
        )}

        {activeTool === 'lab' && (
          <AstraLabView
            activeModel={activeModel}
            isGuest={isGuest}
            authToken={authToken}
            labHtml={labHtml}
            onChangeLabHtml={onChangeLabHtml}
            onSparkConsumed={onSparkConsumed}
            onLimitBlocked={onLimitBlocked}
          />
        )}

        {activeTool === 'war-room' && (
          <WarRoomView
            activeModel={activeModel}
            onSaveToVault={onSaveToVault}
            onCreateDrop={onCreateDrop}
          />
        )}

        {activeTool === 'multiplier' && (
          <MultiplierView
            activeModel={activeModel}
            onSaveToVault={onSaveToVault}
            onCreateDrop={onCreateDrop}
          />
        )}

        {activeTool === 'xml' && <XmlBlueprintStudio activeModel={activeModel} />}

        {activeTool === 'prompt-architect' && (
          <PromptArchitectView
            activeModel={activeModel}
            onSaveToVault={onSaveToVault}
            onCreateDrop={onCreateDrop}
          />
        )}
      </Suspense>

      {/* Jan 2027 Android OS Launch Countdown Strip */}
      <Jan2027Countdown
        onJoinWaitlist={() =>
          onOpenWaitlist({ id: 'jan-2027-android-os', label: 'Astra Sero Android OS (Jan 2027)' })
        }
      />

      {/* UPCOMING • JAN 2027 APP TEASERS */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <span className="badge-upcoming">UPCOMING • JAN 2027 APP</span>
            <h2 className="mt-2 font-display text-xl sm:text-2xl font-semibold astra-text-primary">
              Next-Generation Studio Modules
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {STUDIO_TEASERS.map((teaser) => {
            const notified = waitlistIds.includes(teaser.id);
            return (
              <article
                key={teaser.id}
                className="liquid-glass overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {teaser.image && !failedTeasers[teaser.id] ? (
                    <div className="relative h-40 w-full overflow-hidden bg-[#0A0C12]">
                      <img
                        src={teaser.image}
                        alt={teaser.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedTeasers((prev) => ({ ...prev, [teaser.id]: true }))
                        }
                        className="h-full w-full object-cover opacity-90"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#14161D] via-[#14161D]/45 to-transparent" />
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-md border border-[#D4AF7A]/35 px-2.5 py-1 font-mono text-[10px] text-[#F5D37E]">
                        <Lock className="h-3 w-3" />
                        <span>{teaser.tierLabel}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="relative h-40 w-full overflow-hidden bg-gradient-to-br from-[#0A0C12] via-[#151822] to-[#1D160B] flex items-center justify-center border-b border-[#D4AF7A]/20">
                      <svg
                        viewBox="0 0 320 140"
                        className="absolute inset-0 h-full w-full opacity-55"
                        aria-hidden="true"
                      >
                        <defs>
                          <radialGradient id={`g-${teaser.id}`} cx="50%" cy="50%" r="55%">
                            <stop offset="0%" stopColor="#E8B84B" stopOpacity="0.28" />
                            <stop offset="100%" stopColor="#090B10" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                        <rect width="320" height="140" fill={`url(#g-${teaser.id})`} />
                        <circle cx="160" cy="70" r="46" fill="none" stroke="#E8B84B" strokeOpacity="0.28" strokeWidth="1" />
                        <circle cx="160" cy="70" r="68" fill="none" stroke="#D4AF7A" strokeOpacity="0.14" strokeDasharray="4 4" strokeWidth="1" />
                        <path d="M24 70 H114 M206 70 H296 M160 10 V24 M160 116 V130" stroke="#D4AF7A" strokeOpacity="0.22" strokeWidth="1" />
                      </svg>
                      <div className="relative h-14 w-14 rounded-2xl bg-[#0B0D14]/90 border border-[#E8B84B]/45 shadow-[0_8px_28px_rgba(232,184,75,0.22)] flex items-center justify-center text-[#E8B84B]">
                        {teaser.id === 'teaser-nano' ? (
                          <Cpu className="h-7 w-7" />
                        ) : teaser.id === 'teaser-watchers' ? (
                          <Radio className="h-7 w-7" />
                        ) : teaser.id === 'teaser-stealth-widgets' ? (
                          <Smartphone className="h-7 w-7" />
                        ) : (
                          <Sparkles className="h-7 w-7" />
                        )}
                      </div>
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-md border border-[#D4AF7A]/35 px-2.5 py-1 font-mono text-[10px] text-[#F5D37E]">
                        <Lock className="h-3 w-3" />
                        <span>{teaser.tierLabel}</span>
                      </div>
                    </div>
                  )}

                  <div className="p-5">
                    <h3 className="font-display text-lg font-semibold astra-text-primary">
                      {teaser.name}
                    </h3>
                    <div className="mt-0.5 text-xs font-medium astra-text-gold">
                      {teaser.subtitle}
                    </div>
                    <p className="mt-2.5 text-xs astra-text-secondary leading-relaxed">
                      {teaser.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={() => onOpenWaitlist({ id: teaser.id, label: teaser.name })}
                    className={`w-full h-10 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer ${
                      notified
                        ? 'bg-[#D4AF7A]/20 border border-[#D4AF7A]/45 astra-text-gold'
                        : 'bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/12 astra-text-primary'
                    }`}
                  >
                    {notified ? <Check className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                    <span>{notified ? 'Waitlist Confirmed ✓' : 'Notify Me / Join Waitlist'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
