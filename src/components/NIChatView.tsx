import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Archive,
  ArrowUp,
  AudioWaveform,
  Bookmark,
  Camera,
  Check,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Ghost,
  GitBranch,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Kanban,
  Languages,
  Link2,
  Mic,
  MicOff,
  MoreHorizontal,
  Paperclip,
  Play,
  Presentation,
  Printer,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Swords,
  Terminal,
  TextSelect,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  INDIA_LANGUAGES,
  LIVE_MODELS,
  OUTPUT_LANGUAGE_OPTIONS,
  PUBLIC_SLASH_HACKS,
  SECRET_SLASH_HACKS,
  SLASH_CATEGORIES,
  UI_COPY,
  shouldBypassArena,
} from '../lib/constants';
import {
  exportThreadAsCsv,
  exportThreadAsHtml,
  exportThreadAsMarkdown,
  exportThreadAsSlideDeckHtml,
  extractChecklistFromText,
  formatAstraShareText,
} from '../lib/markdown';
import {
  buildPdfQuickPrompt,
  executeAstraExport,
  exportMarkdownToPdf,
  exportMarkdownToPptx,
  exportMarkdownToXlsx,
  extractMarkdownTables,
  fetchConceptPhotosForTopic,
  formatExportFileName,
  parseAstraExportMeta,
  parseSpreadsheetFile,
  type AstraExportSpec,
  type ConceptPhotoItem,
} from '../lib/docTools';
import { getOrCreateClientId } from '../lib/storage';
import { speakWithAstraVoice, stopAstraVoice } from '../lib/voiceEngine';
import { AstraLogo } from './AstraLogo';
import { RichMarkdown } from './RichMarkdown';
import { SmartOutputTransformer } from './SmartOutputTransformer';
import type {
  AppSettings,
  ArenaComparison,
  AstraCore,
  AstraDropPayload,
  ChatAttachment,
  ChatMessage,
  ChatThread,
  LiveModelConfig,
  MediaStripItem,
  PolyglotConfig,
  SlashCategory,
  SlashCommand,
  UserRole,
  VaultCategory,
} from '../lib/types';

interface NIChatViewProps {
  thread: ChatThread;
  activeModel: LiveModelConfig;
  effectiveRole: UserRole;
  cores: AstraCore[];
  settings: AppSettings;
  isGenerating: boolean;
  elapsedLiveMs: number;
  onSendMessage: (
    prompt: string,
    options: {
      attachments: ChatAttachment[];
      clarifyMode: boolean;
      slashDirective?: string;
      outputLanguageOverride?: string;
    },
  ) => Promise<void>;
  onStopGenerating: () => void;
  onToggleGhost: () => void;
  onSetCore: (coreId: string | null) => void;
  onPinFact: (text: string, chatId: string) => void;
  onSaveToVault: (title: string, category: VaultCategory, content: string) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
  onBranchThread: (upToMessageId: string) => void;
  onUpdateMessageChecklist: (messageId: string, checklist: ChatMessage['checklist']) => void;
  onVerifyMessage: (message: ChatMessage) => void;
  isGuest?: boolean;
  guestSparksRemaining?: number;
  freeSparksRemaining?: number;
  freeSparkLimit?: number;
  sparkResetText?: string | null;
  onOpenGuestUpgrade?: () => void;
  onOpenSparkWhileGenerating: () => void;
  authToken?: string | null;
  draftPrompt?: string;
  onClearDraftPrompt?: () => void;
  arenaMode?: boolean;
  onToggleArenaMode?: () => void;
  arenaModelA?: LiveModelConfig['id'];
  arenaModelB?: LiveModelConfig['id'];
  onChangeArenaModels?: (modelA: LiveModelConfig['id'], modelB: LiveModelConfig['id']) => void;
  arenaComparison?: ArenaComparison | null;
  onRunArena?: (
    prompt: string,
    options: {
      attachments: ChatAttachment[];
      clarifyMode: boolean;
      slashDirective?: string;
      outputLanguageOverride?: string;
    },
  ) => Promise<void>;
  onPickArenaWinner?: (side: 'A' | 'B') => void;
  onSaveToKanban?: (title: string, content: string, source?: 'NI Chat' | 'Transformer') => void;
  onOpenStudioTool?: (
    tool: 'photo-studio' | 'video-studio' | 'music-studio',
    options?: { subTab?: string; prompt?: string },
  ) => void;
  onOpenAgentMode?: () => void;
  globalPolyglotLang?: string;
  onOpenGlobalPolyglot?: () => void;
  onOpenVoiceOverlay?: () => void;
  onRunHtmlInLab?: (html: string) => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AstraExportCardProps {
  msgId: string;
  spec: AstraExportSpec;
  companionSpec: AstraExportSpec | null;
  visibleContent: string;
  downloadedExportKey: string | null;
  onRunExport: (
    target: AstraExportSpec,
    key: string,
    preFetchedPhotos?: ConceptPhotoItem[],
  ) => Promise<void>;
}

function AstraExportCard({
  msgId,
  spec,
  companionSpec,
  visibleContent,
  downloadedExportKey,
  onRunExport,
}: AstraExportCardProps) {
  const [photos, setPhotos] = useState<ConceptPhotoItem[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const cardKey = `${msgId}:${spec.type}`;
  const isDownloaded = downloadedExportKey === cardKey;
  const isExcel = spec.type === 'xlsx';
  const isPptx = spec.type === 'pptx';
  const wantsVisualPreview = spec.type === 'pdf' || spec.type === 'pptx';

  useEffect(() => {
    if (!wantsVisualPreview) return;
    let cancelled = false;
    setLoadingPhotos(true);
    void fetchConceptPhotosForTopic(visibleContent, spec.title, 3)
      .then((items) => {
        if (!cancelled) {
          setPhotos(items);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPhotos(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [wantsVisualPreview, msgId, spec.title, visibleContent]);

  const ctaLabel =
    spec.type === 'pdf'
      ? 'Download PDF'
      : spec.type === 'pptx'
        ? 'Download PowerPoint'
        : spec.type === 'xlsx'
          ? 'Download Excel'
          : spec.type === 'html'
            ? 'Download HTML'
            : 'Download .md';
  const formatSubtitle =
    spec.type === 'pdf'
      ? photos.length > 0
        ? `Illustrated A4 PDF (${photos.length} Concept Photos) · Ready`
        : 'Formatted Multi-Page A4 PDF · Ready'
      : spec.type === 'pptx'
        ? 'Styled PowerPoint Deck (.pptx) · Ready'
        : spec.type === 'xlsx'
          ? 'Structured Excel Workbook (.xlsx) · Ready'
          : spec.type === 'html'
            ? 'Standalone Styled Document (.html) · Ready'
            : 'Clean Markdown Document (.md) · Ready';

  return (
    <div className="relative overflow-hidden rounded-[16px] border border-[#B88622]/40 dark:border-[#D4AF7A]/40 bg-gradient-to-br from-[#FBF7EC]/92 via-white/85 to-[#F3E7CA]/75 dark:from-[#1B1F2A]/92 dark:via-[#141721]/90 dark:to-[#1F1A12]/88 backdrop-blur-md px-3.5 py-3 shadow-[0_10px_28px_rgba(184,134,34,0.12)] space-y-2.5">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#E8B84B]/80 to-transparent" />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 shrink-0 rounded-xl bg-[#D4AF7A]/18 dark:bg-[#D4AF7A]/16 border border-[#B88622]/35 dark:border-[#D4AF7A]/35 flex items-center justify-center">
            {isExcel ? (
              <FileSpreadsheet className="h-5 w-5 astra-text-gold" />
            ) : isPptx ? (
              <Presentation className="h-5 w-5 astra-text-gold" />
            ) : (
              <FileText className="h-5 w-5 astra-text-gold" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-semibold astra-text-primary truncate">
              {spec.fileName}
            </div>
            <div className="text-[11px] astra-text-muted truncate">{formatSubtitle}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {companionSpec && (
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={async () => {
                const cKey = `${msgId}:companion:${companionSpec.type}`;
                setBusyKey(cKey);
                try {
                  await onRunExport(companionSpec, cKey, photos);
                } finally {
                  setBusyKey(null);
                }
              }}
              className="h-9 px-3 rounded-xl border border-[#B88622]/35 dark:border-[#D4AF7A]/35 bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[11px] font-medium astra-text-gold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              {companionSpec.type === 'xlsx' ? (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              <span>
                {busyKey === `${msgId}:companion:${companionSpec.type}`
                  ? 'Building...'
                  : downloadedExportKey === `${msgId}:companion:${companionSpec.type}`
                    ? 'Downloaded'
                    : companionSpec.type === 'xlsx'
                      ? 'Excel (.xlsx)'
                      : 'PDF (.pdf)'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={async () => {
              setBusyKey(cardKey);
              try {
                await onRunExport(spec, cardKey, photos);
              } finally {
                setBusyKey(null);
              }
            }}
            className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#C9972E] via-[#E2B755] to-[#C69229] text-[#0A0C10] font-semibold text-xs shadow-[0_6px_18px_rgba(212,175,122,0.32)] hover:brightness-105 active:scale-[0.98] flex items-center gap-1.5 transition cursor-pointer disabled:opacity-65"
          >
            {busyKey === cardKey ? (
              <>
                <Download className="h-3.5 w-3.5 animate-pulse" />
                <span>Building...</span>
              </>
            ) : isDownloaded ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Downloaded</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>{ctaLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Illustrated Concept Photo Preview Strip */}
      {wantsVisualPreview && (loadingPhotos || photos.length > 0) && (
        <div className="pt-1 border-t border-black/8 dark:border-white/[0.08]">
          {loadingPhotos && photos.length === 0 ? (
            <div className="flex items-center gap-2 text-[10px] font-mono astra-text-gold py-1">
              <ImageIcon className="h-3 w-3 animate-pulse shrink-0" />
              <span>Fetching concept illustrations for export...</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {photos.map((photo, idx) => (
                <div
                  key={`${photo.query}-${idx}`}
                  className="group relative rounded-xl overflow-hidden border border-[#B88622]/30 dark:border-[#D4AF7A]/25 bg-black/10 dark:bg-black/40 aspect-video"
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.caption || photo.query}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2 py-1">
                    <div className="text-[9px] text-white/95 truncate font-medium">
                      {photo.caption || photo.query}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function NIChatView({
  thread,
  activeModel,
  effectiveRole,
  cores,
  settings,
  isGenerating,
  elapsedLiveMs,
  onSendMessage,
  onStopGenerating,
  onToggleGhost,
  onSetCore,
  onPinFact,
  onSaveToVault,
  onCreateDrop,
  onBranchThread,
  onUpdateMessageChecklist,
  onVerifyMessage,
  isGuest = false,
  guestSparksRemaining = 3,
  freeSparksRemaining = 30,
  freeSparkLimit = 30,
  sparkResetText = null,
  onOpenGuestUpgrade,
  onOpenSparkWhileGenerating,
  authToken = null,
  draftPrompt,
  onClearDraftPrompt,
  arenaMode = false,
  onToggleArenaMode,
  arenaModelA = 'gemini-4-hydrogen',
  arenaModelB = 'gemini-4-neon',
  onChangeArenaModels,
  arenaComparison = null,
  onRunArena,
  onPickArenaWinner,
  onSaveToKanban,
  onOpenStudioTool,
  onOpenAgentMode,
  globalPolyglotLang = 'Auto-Detect',
  onOpenGlobalPolyglot,
  onOpenVoiceOverlay,
  onRunHtmlInLab,
}: NIChatViewProps) {
  const [input, setInput] = useState('');
  const [clarifyMode, setClarifyMode] = useState(false);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [parsingDoc, setParsingDoc] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [listening, setListening] = useState(false);

  // Full 3-Way Astra Polyglot (Input Language -> Translate-to-Send -> Output Reply Language)
  const [polyglot, setPolyglot] = useState<PolyglotConfig>({
    enabled: false,
    inputLang: 'Auto-Detect',
    sendLang: 'English',
    outputLang: 'Mirror User Language',
    autoSend: false,
  });
  const [polyglotOpen, setPolyglotOpen] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [polyglotPreview, setPolyglotPreview] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [downloadedExportKey, setDownloadedExportKey] = useState<string | null>(null);
  const [selectTextContent, setSelectTextContent] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [slashModalOpen, setSlashModalOpen] = useState(false);
  const [slashSearch, setSlashSearch] = useState('');
  const [slashCategory, setSlashCategory] = useState<'All' | SlashCategory>('All');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [expandedMoreMsgId, setExpandedMoreMsgId] = useState<string | null>(null);
  const [translatedReplies, setTranslatedReplies] = useState<
    Record<string, { lang: string; text: string; active: boolean }>
  >({});
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null);
  const [mediaCache, setMediaCache] = useState<Record<string, MediaStripItem[]>>({});
  const [lightboxMedia, setLightboxMedia] = useState<MediaStripItem | null>(null);
  const [videoModalMedia, setVideoModalMedia] = useState<MediaStripItem | null>(null);
  const fetchedMediaQueriesRef = useRef<Set<string>>(new Set());
  const touchStartYRef = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const copy = UI_COPY[settings.appLanguage];
  const activeCore = useMemo(
    () => cores.find((c) => c.id === thread.coreId) ?? null,
    [cores, thread.coreId],
  );

  useEffect(() => {
    if (draftPrompt) {
      setInput(draftPrompt);
      onClearDraftPrompt?.();
    }
  }, [draftPrompt, onClearDraftPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread.messages.length, isGenerating]);

  useEffect(() => {
    return () => {
      stopAstraVoice();
      recognitionRef.current?.stop();
    };
  }, []);

  // Hydrate Wikimedia / Openverse / YouTube Multimedia Strip items for [ASTRA_MEDIA: q="..."] tags
  useEffect(() => {
    const queries = new Set<string>();
    for (const msg of thread.messages) {
      if (msg.role === 'assistant' && !msg.isError) {
        const meta = parseAstraExportMeta(msg.content, undefined, false);
        for (const q of meta.mediaQueries) {
          if (q && !fetchedMediaQueriesRef.current.has(q)) {
            queries.add(q);
          }
        }
      }
    }
    if (queries.size === 0) return;

    queries.forEach((query) => {
      fetchedMediaQueriesRef.current.add(query);
      fetch(`/api/media/search?q=${encodeURIComponent(query)}&limit=6`, {
        credentials: 'include',
        headers: { 'X-Requested-With': 'AstraSeroOS' },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
            setMediaCache((prev) => ({
              ...prev,
              [query]: data.items as MediaStripItem[],
            }));
          }
        })
        .catch(() => {
          /* silent graceful degradation if offline */
        });
    });
  }, [thread.messages]);

  function flashNotice(msg: string) {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice(null), 2600);
  }

  const atMatch = input.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
  const slashMatch = input.match(/^\/([a-zA-Z0-9_-]*)$/);

  const matchingCores = useMemo(() => {
    if (!atMatch) return [];
    const term = atMatch[1].toLowerCase();
    return cores.filter(
      (c) => c.handle.toLowerCase().includes(term) || c.name.toLowerCase().includes(term),
    );
  }, [atMatch, cores]);

  const availableSlashCommands: SlashCommand[] = useMemo(() => {
    if (effectiveRole === 'ADMIN') {
      return [...PUBLIC_SLASH_HACKS, ...SECRET_SLASH_HACKS];
    }
    return PUBLIC_SLASH_HACKS;
  }, [effectiveRole]);

  const matchingSlashCommands = useMemo(() => {
    if (!slashMatch) return [];
    const term = slashMatch[1].toLowerCase();
    return availableSlashCommands
      .filter(
        (cmd) =>
          cmd.command.slice(1).includes(term) ||
          cmd.label.toLowerCase().includes(term) ||
          (cmd.category ?? '').toLowerCase().includes(term),
      )
      .slice(0, 24);
  }, [slashMatch, availableSlashCommands]);

  const filteredDirectoryCommands = useMemo(() => {
    const q = slashSearch.trim().toLowerCase();
    return availableSlashCommands.filter((cmd) => {
      const catOk = slashCategory === 'All' || cmd.category === slashCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        cmd.command.toLowerCase().includes(q) ||
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        (cmd.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [availableSlashCommands, slashCategory, slashSearch]);

  function applyCoreMention(core: AstraCore) {
    onSetCore(core.id);
    setInput((prev) => prev.replace(/(?:^|\s)@[a-zA-Z0-9_-]*$/, ' ').trimStart());
    flashNotice(`Active Core: @${core.handle}`);
  }

  function applySlashCommand(cmd: SlashCommand) {
    setInput(`${cmd.command} `);
  }

  async function handleCopyText(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setSelectTextContent(text);
    }
  }

  async function handleShareText(text: string, id: string) {
    const formatted = formatAstraShareText(text);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: thread.title || 'Astra Sero OS — Neural Intelligence',
          text: formatted,
        });
        setSharedId(id);
        window.setTimeout(() => setSharedId((curr) => (curr === id ? null : curr)), 2000);
        flashNotice('Response shared via Astra Sero OS');
        return;
      }
    } catch (err) {
      // User dismissed native share sheet cleanly
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    }

    try {
      await navigator.clipboard.writeText(formatted);
      setSharedId(id);
      window.setTimeout(() => setSharedId((curr) => (curr === id ? null : curr)), 2000);
      flashNotice('Formatted response copied to share!');
    } catch {
      setSelectTextContent(formatted);
    }
  }

  async function handleEnhancePrompt() {
    if (!input.trim() || enhancing) return;
    setEnhancing(true);
    try {
      const res = await fetch('/api/ni/enhance', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({ prompt: input.trim(), isGuest }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.enhanced) {
        setInput(data.enhanced);
        flashNotice('Prompt enhanced by Neural Intelligence');
      } else {
        flashNotice(data.error || 'Could not enhance prompt.');
      }
    } catch {
      flashNotice('Enhancer temporarily unavailable.');
    } finally {
      setEnhancing(false);
    }
  }

  function readImageFile(file: File) {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      flashNotice('Please upload a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      flashNotice('Image must be under 4.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setAttachments((prev) => [
        ...prev,
        {
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          type: 'image',
          name: file.name,
          content: '[Astra Lens Image Attached]',
          mimeType: file.type,
          dataUrl,
        },
      ]);
      setAttachMenuOpen(false);
      flashNotice(`Astra Lens attached ${file.name}`);
    };
    reader.readAsDataURL(file);
  }

  function handleImageAttach(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) readImageFile(file);
    e.target.value = '';
  }

  async function processUploadedFile(file: File) {
    const lowerName = file.name.toLowerCase();
    if (file.type.startsWith('image/')) {
      readImageFile(file);
      return;
    }

    // 1. Real PDF Reader via /api/docs/parse-pdf (pdf-parse)
    if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
      if (file.size > 8 * 1024 * 1024) {
        flashNotice('PDF must be under 8 MB.');
        return;
      }
      setParsingDoc(true);
      try {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read error'));
          reader.onerror = () => reject(new Error('Read error'));
          reader.readAsDataURL(file);
        });

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Astra-Client-Id': getOrCreateClientId(),
          'X-Requested-With': 'AstraSeroOS',
        };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;

        const res = await fetch('/api/docs/parse-pdf', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ fileName: file.name, base64Data, isGuest }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          flashNotice(data.error || 'Could not extract text from PDF.');
          return;
        }
        const pages = Number(data.pageCount || 1);
        const pageWord = pages === 1 ? 'page' : 'pages';
        setAttachments((prev) => [
          ...prev,
          {
            id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            type: 'pdf',
            name: file.name,
            pageCount: pages,
            metaLabel: `${file.name} • ${pages} ${pageWord}`,
            content: (data.text || data.warning || '[Empty PDF]').slice(0, 24000),
          },
        ]);
        setAttachMenuOpen(false);
        flashNotice(
          data.warning
            ? `Attached ${file.name} (${pages} ${pageWord}) — scanned PDF detected`
            : `Extracted ${file.name} (${pages} ${pageWord})`,
        );
      } catch {
        flashNotice('Unable to parse PDF right now.');
      } finally {
        setParsingDoc(false);
      }
      return;
    }

    // 2. Real Excel / CSV Spreadsheet Import via xlsx
    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerName.endsWith('.csv')) {
      setParsingDoc(true);
      try {
        const parsed = await parseSpreadsheetFile(file);
        const sheetWord = parsed.sheetNames.length === 1 ? 'sheet' : 'sheets';
        setAttachments((prev) => [
          ...prev,
          {
            id: `xls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            type: 'spreadsheet',
            name: file.name,
            metaLabel: `${file.name} • ${parsed.sheetNames.length} ${sheetWord} • ${parsed.totalRows} rows`,
            content: parsed.previewText,
          },
        ]);
        setAttachMenuOpen(false);
        flashNotice(`Parsed ${file.name} (${parsed.totalRows} rows)`);
      } catch (err) {
        flashNotice(err instanceof Error ? err.message : 'Could not parse spreadsheet.');
      } finally {
        setParsingDoc(false);
      }
      return;
    }

    // 3. Plain text / code files
    try {
      const text = await file.text();
      setAttachments((prev) => [
        ...prev,
        {
          id: `att-${Date.now()}`,
          type: 'file',
          name: file.name,
          content: text.slice(0, 12000),
        },
      ]);
      setAttachMenuOpen(false);
      flashNotice(`Attached ${file.name}`);
    } catch {
      flashNotice('Could not read file.');
    }
  }

  function handleChatDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void processUploadedFile(file);
  }

  async function handleFileAttach(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      await processUploadedFile(file);
    }
    e.target.value = '';
  }

  async function handleUrlAttach() {
    if (!urlInput.trim() || fetchingUrl) return;
    setFetchingUrl(true);
    try {
      const res = await fetch('/api/ni/fetch-url', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({ url: urlInput.trim(), isGuest }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAttachments((prev) => [
          ...prev,
          {
            id: `att-${Date.now()}`,
            type: 'url',
            name: data.title || urlInput.trim(),
            content: data.excerpt || '',
          },
        ]);
        setUrlInput('');
        setAttachMenuOpen(false);
        flashNotice('URL context attached');
      } else {
        flashNotice(data.error || 'Could not load URL.');
      }
    } catch {
      flashNotice('Could not fetch URL.');
    } finally {
      setFetchingUrl(false);
    }
  }

  function handleToggleMic() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      flashNotice('Browser Speech-to-Text is not supported in this browser.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang =
      polyglot.enabled && polyglot.inputLang.includes('Hindi') ? 'hi-IN' : settings.voiceLang;
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      flashNotice('Voice capture ended.');
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function dispatchPrompt(rawPrompt: string) {
    const hasImages = attachments.some((a) => a.type === 'image');
    const hasDocs = attachments.some((a) => a.type === 'pdf' || a.type === 'spreadsheet' || a.type === 'file');
    const fallbackPrompt = hasImages
      ? 'Analyze this image with Astra Lens and give me clear, structured takeaways.'
      : hasDocs
        ? 'Analyze the attached document and give me a crisp executive summary with key takeaways.'
        : '';
    const trimmed = rawPrompt.trim() || fallbackPrompt;
    if (!trimmed || isGenerating) return;

    let slashDirective: string | undefined;
    let effectiveText = trimmed;
    const matchedCmd = availableSlashCommands.find(
      (c) => trimmed === c.command || trimmed.startsWith(`${c.command} `),
    );
    if (matchedCmd) {
      slashDirective = matchedCmd.directive;
      const argText = trimmed.slice(matchedCmd.command.length).trim();

      if (matchedCmd.actionRoute === 'agent' && onOpenAgentMode) {
        setInput('');
        setPolyglotPreview(null);
        onOpenAgentMode();
        return;
      }
      if (matchedCmd.actionRoute === 'photo' && onOpenStudioTool) {
        setInput('');
        setPolyglotPreview(null);
        onOpenStudioTool('photo-studio', {
          subTab: matchedCmd.command === '/stickynotes' ? 'notes' : 'photo',
          prompt: argText,
        });
        return;
      }
      if (matchedCmd.actionRoute === 'video' && onOpenStudioTool) {
        setInput('');
        setPolyglotPreview(null);
        onOpenStudioTool('video-studio', { subTab: 'reel', prompt: argText });
        return;
      }
      if (matchedCmd.actionRoute === 'music' && onOpenStudioTool) {
        setInput('');
        setPolyglotPreview(null);
        onOpenStudioTool('music-studio', { prompt: argText });
        return;
      }
      if (matchedCmd.actionRoute === 'vault' && onOpenStudioTool) {
        setInput('');
        setPolyglotPreview(null);
        onOpenStudioTool('video-studio', { subTab: 'vault', prompt: argText });
        return;
      }
      if (matchedCmd.actionRoute === 'youtube-audit' && onOpenStudioTool) {
        setInput('');
        setPolyglotPreview(null);
        onOpenStudioTool('video-studio', { subTab: 'youtube', prompt: argText });
        return;
      }

      effectiveText = argText || matchedCmd.label;
    }

    const currentAttachments = [...attachments];
    setInput('');
    setAttachments([]);
    setPolyglotPreview(null);

    const effectiveLangOverride =
      polyglot.outputLang !== 'Mirror User Language'
        ? polyglot.outputLang
        : globalPolyglotLang && globalPolyglotLang !== 'Auto-Detect'
          ? globalPolyglotLang
          : undefined;

    const sendOpts = {
      attachments: currentAttachments,
      clarifyMode,
      slashDirective,
      outputLanguageOverride: effectiveLangOverride,
    };

    const bypassArena = shouldBypassArena(trimmed, matchedCmd?.command ?? null);
    if (arenaMode && onRunArena && !bypassArena) {
      await onRunArena(effectiveText, sendOpts);
      return;
    }
    if (arenaMode && bypassArena) {
      flashNotice('Arena auto-bypassed for direct generation / slash hack');
    }

    await onSendMessage(effectiveText, sendOpts);
  }

  async function handleSubmit() {
    const hasAnyAttach = attachments.length > 0;
    if ((!input.trim() && !hasAnyAttach) || isGenerating) return;

    if (polyglot.enabled && !polyglotPreview && input.trim()) {
      setTranslating(true);
      try {
        const res = await fetch('/api/ni/translate', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'AstraSeroOS',
          },
          body: JSON.stringify({
            text: input.trim(),
            sourceLanguage: polyglot.inputLang,
            targetLanguage: polyglot.sendLang,
            isGuest,
          }),
        });
        const data = await res.json();
        setTranslating(false);
        if (res.ok && data.ok && data.translated) {
          if (polyglot.autoSend) {
            await dispatchPrompt(data.translated);
            return;
          }
          setPolyglotPreview(data.translated);
          return;
        }
      } catch {
        setTranslating(false);
      }
    }

    await dispatchPrompt(polyglotPreview ?? input);
  }

  function handleReadAloud(msg: ChatMessage) {
    if (speakingMsgId === msg.id) {
      stopAstraVoice();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msg.id);
    speakWithAstraVoice(msg.content, settings.voiceId, settings.voiceLang, {
      onEnd: () => setSpeakingMsgId(null),
      onError: () => {
        setSpeakingMsgId(null);
        flashNotice('Browser speech synthesis unavailable.');
      },
    });
  }

  async function handleInlineTranslateReply(msgId: string, sourceText: string) {
    const existing = translatedReplies[msgId];
    if (existing) {
      setTranslatedReplies((prev) => ({
        ...prev,
        [msgId]: { ...existing, active: !existing.active },
      }));
      return;
    }
    if (translatingMsgId === msgId) return;
    const targetLang =
      globalPolyglotLang && globalPolyglotLang !== 'Auto-Detect'
        ? globalPolyglotLang
        : polyglot.outputLang !== 'Mirror User Language'
          ? polyglot.outputLang
          : 'Hindi (हिन्दी)';
    setTranslatingMsgId(msgId);
    try {
      const res = await fetch('/api/ni/translate', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({
          text: sourceText.slice(0, 6000),
          sourceLanguage: 'Auto-Detect',
          targetLanguage: targetLang,
          isGuest,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.translated) {
        setTranslatedReplies((prev) => ({
          ...prev,
          [msgId]: { lang: targetLang, text: String(data.translated), active: true },
        }));
        flashNotice(`Translated to ${targetLang}`);
      } else {
        onOpenGlobalPolyglot?.();
      }
    } catch {
      flashNotice('Translation unavailable right now.');
    } finally {
      setTranslatingMsgId(null);
    }
  }

  function triggerDownload(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  }

  const threadSlug = thread.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'astra-session';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={handleChatDrop}
      className="relative flex flex-col flex-1 min-h-0 h-full max-w-5xl mx-auto w-full overflow-hidden"
    >
      {/* Drag-and-Drop Astra Lens Overlay */}
      {dragActive && (
        <div className="absolute inset-3 z-40 rounded-[22px] border-2 border-dashed border-[#E8B84B] bg-[#06070A]/85 backdrop-blur-md flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Camera className="h-9 w-9 astra-text-gold" />
          <div className="font-display text-lg font-semibold text-white">
            Drop Image or Screenshot for Astra Lens
          </div>
          <p className="text-xs text-[#C8CCD8]">
            Instant Neural Intelligence study notes, code error fixes, or creator audits
          </p>
        </div>
      )}

      {/* Guest / 6h Spark Shield Banner when relevant */}
      {(isGuest || freeSparksRemaining <= 5) && (
        <div className="shrink-0 mx-4 sm:mx-6 mt-2 px-3.5 py-2 rounded-xl bg-[#D4AF7A]/12 border border-[#D4AF7A]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          {isGuest ? (
            <>
              <span className="astra-text-primary">
                <strong className="astra-text-gold">Guest Try Mode:</strong> {guestSparksRemaining}/3 Free Sparks left. Your chat saves seamlessly when you join.
              </span>
              {onOpenGuestUpgrade && (
                <button
                  type="button"
                  onClick={onOpenGuestUpgrade}
                  className="btn-metallic-gold h-7 px-3 rounded-lg text-[11px] font-display tracking-[0.1em] cursor-pointer"
                >
                  INITIATE ASTRA
                </button>
              )}
            </>
          ) : (
            <span className="astra-text-primary font-mono text-[11px]">
              6-Hour Spark Shield: {freeSparksRemaining}/{freeSparkLimit} Free Sparks left ·{' '}
              {sparkResetText || 'Rolling 6h window'} · Astra Spark &amp; Prompt Studio stay unlimited
            </span>
          )}
        </div>
      )}

      {/* Clean Sub-Row: Ghost, Clarify, Active @Core, Multi-Format Export */}
      <div className="shrink-0 relative px-4 sm:px-6 py-2.5 border-b border-black/8 dark:border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto pb-0.5">
          {onToggleArenaMode && (
            <button
              type="button"
              onClick={onToggleArenaMode}
              aria-pressed={arenaMode}
              className={`h-8 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                arenaMode
                  ? 'btn-metallic-gold border-transparent'
                  : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-gold'
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              <span>Arena: {arenaMode ? 'ON' : 'OFF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSlashModalOpen(true)}
            className="h-8 px-3 rounded-xl border border-[#D4AF7A]/35 bg-[#D4AF7A]/10 hover:bg-[#D4AF7A]/20 text-xs font-mono astra-text-gold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>/ Hacks ({availableSlashCommands.length})</span>
          </button>

          <button
            type="button"
            onClick={onToggleGhost}
            aria-pressed={thread.ghost}
            className={`h-8 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              thread.ghost
                ? 'bg-[#D4AF7A]/20 border-[#D4AF7A]/50 astra-text-gold'
                : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-primary'
            }`}
          >
            <Ghost className="h-3.5 w-3.5" />
            <span>Ghost</span>
          </button>

          <button
            type="button"
            onClick={() => setClarifyMode((v) => !v)}
            aria-pressed={clarifyMode}
            className={`h-8 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              clarifyMode
                ? 'bg-[#D4AF7A]/20 border-[#D4AF7A]/50 astra-text-gold'
                : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-primary'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Clarify</span>
          </button>

          {activeCore ? (
            <div className="h-8 pl-3 pr-1.5 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/40 text-xs font-mono astra-text-gold flex items-center gap-1.5 whitespace-nowrap">
              <span>@{activeCore.handle}</span>
              <button
                type="button"
                onClick={() => onSetCore(null)}
                aria-label={`Remove active Core ${activeCore.name}`}
                className="h-5 w-5 rounded-md hover:bg-black/15 dark:hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setInput((prev) => `${prev}${prev ? ' ' : ''}@`)}
              className="h-8 px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 text-xs font-mono astra-text-muted hover:astra-text-primary transition-colors cursor-pointer whitespace-nowrap"
            >
              @Core
            </button>
          )}

          {polyglot.outputLang !== 'Mirror User Language' && (
            <span className="h-8 px-2.5 rounded-xl bg-[#D4AF7A]/12 border border-[#D4AF7A]/35 text-[11px] font-mono astra-text-gold inline-flex items-center whitespace-nowrap">
              Reply: {polyglot.outputLang}
            </span>
          )}
        </div>

        {/* Multi-Format Export Menu (Illustrated PDF, .md, Copy Thread, .xlsx, Slides, .html, .csv, Print) */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setExportMenuOpen((v) => !v)}
            aria-expanded={exportMenuOpen}
            aria-label="Export conversation"
            className={`h-8 px-3 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              exportMenuOpen
                ? 'bg-[#E8B84B]/18 border-[#D4AF7A]/50 astra-text-gold'
                : 'bg-black/[0.03] dark:bg-white/[0.03] hover:bg-black/[0.07] dark:hover:bg-white/[0.07] border-black/10 dark:border-white/10 astra-text-secondary'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          {exportMenuOpen && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setExportMenuOpen(false)}
                className="fixed inset-0 z-40"
              />
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#F7F4EC]/96 dark:bg-[#0D1017]/96 backdrop-blur-xl border border-[#D4AF7A]/40 shadow-[0_18px_48px_rgba(0,0,0,0.35)] p-1.5 z-50 space-y-1">
                <button
                  type="button"
                  onClick={async () => {
                    setExportMenuOpen(false);
                    flashNotice('Preparing illustrated PDF with concept photos...');
                    const ok = await exportMarkdownToPdf(exportThreadAsMarkdown(thread), thread.title);
                    flashNotice(ok ? 'Downloaded Illustrated PDF (.pdf)' : 'Could not generate PDF.');
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium astra-text-primary hover:bg-[#E8B84B]/15 flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Export Chat as Illustrated PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerDownload(`${threadSlug}.md`, exportThreadAsMarkdown(thread), 'text/markdown');
                    flashNotice('Downloaded Markdown (.md)');
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs astra-text-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Export Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(exportThreadAsMarkdown(thread));
                      setExportMenuOpen(false);
                      flashNotice('Copied full thread to clipboard');
                    } catch {
                      setExportMenuOpen(false);
                      setSelectTextContent(exportThreadAsMarkdown(thread));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs astra-text-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Copy Full Thread</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await exportMarkdownToXlsx(exportThreadAsMarkdown(thread), thread.title);
                    setExportMenuOpen(false);
                    flashNotice(ok ? 'Downloaded Excel workbook (.xlsx)' : 'Could not export Excel file.');
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs astra-text-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Excel Workbook (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      `${threadSlug}-slides.html`,
                      exportThreadAsSlideDeckHtml(thread),
                      'text/html',
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl text-left text-xs astra-text-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <Presentation className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Presentation Slides (.html)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(`${threadSlug}.html`, exportThreadAsHtml(thread), 'text/html')
                  }
                  className="w-full px-3 py-2 rounded-xl text-left text-xs astra-text-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Export Web Doc (.html)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      `${threadSlug}.csv`,
                      exportThreadAsCsv(thread),
                      'text/csv;charset=utf-8',
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl text-left text-xs astra-text-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Excel Sheet (.csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    window.print();
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs astra-text-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                  <span>Print to PDF (.pdf)</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Astra Arena Dual-Model Selector Bar */}
      {arenaMode && onChangeArenaModels && (
        <div className="shrink-0 px-4 sm:px-6 py-2.5 bg-[#D4AF7A]/10 border-b border-[#D4AF7A]/30 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 font-mono text-[11px] astra-text-gold">
            <Swords className="h-3.5 w-3.5" />
            <span>ASTRA ARENA · DUAL COMPARE</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Astra Arena Model A"
              value={arenaModelA}
              onChange={(e) => onChangeArenaModels(e.target.value as LiveModelConfig['id'], arenaModelB)}
              className="h-8 rounded-xl astra-input px-2.5 text-xs font-medium"
            >
              {LIVE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  Model A: {m.name}
                </option>
              ))}
            </select>
            <span className="font-mono text-[10px] font-bold astra-text-gold">VS</span>
            <select
              aria-label="Astra Arena Model B"
              value={arenaModelB}
              onChange={(e) => onChangeArenaModels(arenaModelA, e.target.value as LiveModelConfig['id'])}
              className="h-8 rounded-xl astra-input px-2.5 text-xs font-medium"
            >
              {LIVE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  Model B: {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
        {thread.messages.length === 0 ? (
          <div className="min-h-full py-6 flex flex-col items-center justify-center text-center max-w-lg mx-auto">
            <div className="mb-4">
              <AstraLogo size={68} />
            </div>
            <div className="font-mono text-[11px] tracking-[0.26em] astra-text-gold mb-2">
              {thread.ghost ? 'GHOST SESSION · VOLATILE MEMORY' : 'NEURAL INTELLIGENCE CHAT'}
            </div>
            <h2 className="font-display text-2xl font-semibold astra-text-primary">
              {activeCore ? `${activeCore.name} Ready` : 'What shall we engineer today?'}
            </h2>
            <p className="mt-2 text-sm astra-text-secondary">
              Speak or type in English, Hindi, Hinglish, or any of 14 Indian languages — Astra mirrors your language automatically. Use{' '}
              <span className="font-mono astra-text-gold">@</span> for Cores or{' '}
              <span className="font-mono astra-text-gold">/</span> for Slash Hacks.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {['/pdf', '/stickynotes', '/blueprint', '/yt-audit', '/vault', '/excel'].map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => setInput(`${cmd} `)}
                  className="px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/10 dark:border-white/10 font-mono text-xs astra-text-gold cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSlashModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#D4AF7A]/14 hover:bg-[#D4AF7A]/22 border border-[#D4AF7A]/40 font-mono text-xs astra-text-gold cursor-pointer"
              >
                Browse All {availableSlashCommands.length} Hacks
              </button>
            </div>
          </div>
        ) : (
          thread.messages.map((msg, msgIdx) => {
            const isUser = msg.role === 'user';
            const prevUserMsg =
              !isUser && msgIdx > 0 && thread.messages[msgIdx - 1]?.role === 'user'
                ? thread.messages[msgIdx - 1]
                : undefined;
            const exportMeta = !isUser
              ? parseAstraExportMeta(msg.content, prevUserMsg?.content, Boolean(msg.isError))
              : null;
            const rawVisibleContent = exportMeta ? exportMeta.cleanContent : msg.content;
            const translatedState = translatedReplies[msg.id];
            const visibleContent =
              translatedState && translatedState.active ? translatedState.text : rawVisibleContent;
            const hasTableInMsg = !isUser && !msg.isError && extractMarkdownTables(visibleContent).length > 0;
            const msgMediaItems = exportMeta
              ? exportMeta.mediaQueries.flatMap((q) => mediaCache[q] || []).slice(0, 8)
              : [];
            const moreOpen = expandedMoreMsgId === msg.id;

            return (
              <article
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[96%] sm:max-w-[88%] ${
                    isUser
                      ? 'rounded-[20px] rounded-tr-[6px] astra-user-pill border border-[#C68B24]/25 dark:border-[#E8B84B]/22 px-4 py-3 text-[15px] text-[var(--astra-text)]'
                      : msg.isError
                        ? 'w-full liquid-glass-subtle p-4 sm:p-5 text-sm astra-text-primary border border-red-400/45 bg-red-500/[0.06]'
                        : 'w-full py-1 text-[15.5px] sm:text-[16px] text-[var(--astra-text)]'
                  }`}
                >
                  {/* Assistant Header Metadata */}
                  {!isUser && (
                    <div className="flex items-center justify-between flex-wrap gap-2 pb-2 mb-2.5 border-b border-black/8 dark:border-white/[0.07]">
                      <div className="flex items-center gap-2 text-xs astra-text-muted">
                        <span className="font-display font-semibold astra-text-primary">
                          {msg.modelName || activeModel.name}
                        </span>
                        {msg.coreHandle && (
                          <>
                            <span>·</span>
                            <span className="font-mono astra-text-gold">@{msg.coreHandle}</span>
                          </>
                        )}
                        {typeof msg.elapsedMs === 'number' && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-[11px] astra-text-gold tabular-nums">
                              ⚡ {(msg.elapsedMs / 1000).toFixed(1)}s
                            </span>
                          </>
                        )}
                        {translatedState?.active && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#E8B84B]/18 astra-text-gold">
                            Translated: {translatedState.lang}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* User message & attachments */}
                  {isUser ? (
                    <div className="space-y-2 select-text">
                      {msg.attachments && msg.attachments.some((a) => a.type === 'image' && a.dataUrl) && (
                        <div className="flex flex-wrap gap-2 pb-1">
                          {msg.attachments
                            .filter((a) => a.type === 'image' && a.dataUrl)
                            .map((img) => (
                              <img
                                key={img.id}
                                src={img.dataUrl}
                                alt={img.name}
                                className="max-h-44 rounded-xl border border-[#D4AF7A]/35 object-contain bg-black/20"
                              />
                            ))}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.attachments.map((att) => (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 text-[11px] font-mono astra-text-gold"
                            >
                              {att.type === 'image' ? (
                                <ImageIcon className="h-3 w-3" />
                              ) : (
                                <Paperclip className="h-3 w-3" />
                              )}
                              {att.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Editorial Rich Markdown Assistant Response + Multimedia Strip */
                    <div className="space-y-3 select-text">
                      <RichMarkdown
                        content={visibleContent}
                        onSelectFallback={(text) => setSelectTextContent(text)}
                        onRunCode={onRunHtmlInLab}
                      />

                      {/* Visual Multimedia Strip (Wikimedia / Openverse / YouTube) */}
                      {msgMediaItems.length > 0 && (
                        <div className="pt-2 space-y-1.5 select-none">
                          <div className="font-mono text-[10px] uppercase tracking-[0.14em] astra-text-gold">
                            Verified Visuals &amp; Video Context
                          </div>
                          <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5">
                            {msgMediaItems.map((item) => {
                              const isVideo = item.type === 'video';
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() =>
                                    isVideo ? setVideoModalMedia(item) : setLightboxMedia(item)
                                  }
                                  className="group shrink-0 w-44 rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-[#11131B] text-left hover:border-[#C68B24]/55 dark:hover:border-[#E8B84B]/55 transition-all active:scale-[0.98] cursor-pointer"
                                >
                                  <div className="relative h-24 w-full bg-black/20 overflow-hidden">
                                    <img
                                      src={item.thumbnailUrl}
                                      alt={item.title}
                                      loading="lazy"
                                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                                    />
                                    {isVideo && (
                                      <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                                        <span className="h-8 w-8 rounded-full bg-[#E8B84B] text-[#090A0D] flex items-center justify-center shadow">
                                          <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="p-2">
                                    <div className="text-[11px] font-medium astra-text-primary truncate">
                                      {item.title}
                                    </div>
                                    <div className="text-[10px] font-mono astra-text-muted truncate">
                                      {item.sourceLabel}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Auto-Rendered 1-Tap Liquid Glass + Metallic Gold File Download Cards */}
                      {exportMeta && exportMeta.exports.length > 0 && (
                        <div className="mt-3 space-y-2.5 select-none">
                          {exportMeta.exports.map((spec) => {
                            const companionSpec: AstraExportSpec | null =
                              spec.type === 'pdf' &&
                              hasTableInMsg &&
                              !exportMeta.exports.some((e) => e.type === 'xlsx')
                                ? {
                                    type: 'xlsx',
                                    title: spec.title,
                                    fileName: formatExportFileName(spec.title, 'xlsx'),
                                    source: 'inferred',
                                  }
                                : (spec.type === 'xlsx' || spec.type === 'pptx') &&
                                    !exportMeta.exports.some((e) => e.type === 'pdf')
                                  ? {
                                      type: 'pdf',
                                      title: spec.title,
                                      fileName: formatExportFileName(spec.title, 'pdf'),
                                      source: 'inferred',
                                    }
                                  : null;

                            const handleRunExport = async (
                              target: AstraExportSpec,
                              key: string,
                              preFetchedPhotos?: ConceptPhotoItem[],
                            ) => {
                              const ok = await executeAstraExport(target, visibleContent, preFetchedPhotos);
                              if (ok) {
                                setDownloadedExportKey(key);
                                window.setTimeout(() => {
                                  setDownloadedExportKey((curr) => (curr === key ? null : curr));
                                }, 2400);
                                flashNotice(`Downloaded ${target.fileName}`);
                              } else {
                                flashNotice(`Could not generate ${target.fileName}`);
                              }
                            };

                            return (
                              <AstraExportCard
                                key={`${msg.id}:${spec.type}`}
                                msgId={msg.id}
                                spec={spec}
                                companionSpec={companionSpec}
                                visibleContent={visibleContent}
                                downloadedExportKey={downloadedExportKey}
                                onRunExport={handleRunExport}
                              />
                            );
                          })}
                        </div>
                      )}

                      {/* Interactive Checklist if converted */}
                      {msg.checklist && msg.checklist.length > 0 && (
                        <div className="mt-3 p-3.5 rounded-[16px] bg-black/[0.03] dark:bg-[#0B0D12] border border-[#D4AF7A]/30 space-y-2">
                          <div className="flex items-center justify-between text-xs font-medium astra-text-gold">
                            <span>Interactive Checklist</span>
                            <span className="font-mono tabular-nums">
                              {msg.checklist.filter((c) => c.done).length}/{msg.checklist.length} done
                            </span>
                          </div>
                          {msg.checklist.map((item) => (
                            <label
                              key={item.id}
                              className="flex items-start gap-2.5 text-xs astra-text-primary cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={item.done}
                                onChange={() => {
                                  const next = msg.checklist!.map((c) =>
                                    c.id === item.id ? { ...c, done: !c.done } : c,
                                  );
                                  onUpdateMessageChecklist(msg.id, next);
                                }}
                                className="mt-0.5 accent-[#E8B84B]"
                              />
                              <span className={item.done ? 'line-through astra-text-muted' : ''}>
                                {item.text}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}

                      {/* Streamlined Primary Action Toolbar: Copy | Export PDF | Translate | Speak | More */}
                      <div className="pt-3 mt-2 border-t border-black/8 dark:border-white/[0.06] space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyText(visibleContent, msg.id)}
                            className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
                          >
                            {copiedId === msg.id ? <Check className="h-3 w-3 astra-text-gold" /> : <Copy className="h-3 w-3" />}
                            <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                          </button>

                          {!msg.isError && (
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await exportMarkdownToPdf(visibleContent, thread.title);
                                flashNotice(ok ? 'Downloaded formatted PDF (.pdf)' : 'Could not export .pdf');
                              }}
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
                            >
                              <FileText className="h-3 w-3 astra-text-gold" />
                              <span>Export PDF</span>
                            </button>
                          )}

                          {!msg.isError && (
                            <button
                              type="button"
                              onClick={() => void handleInlineTranslateReply(msg.id, rawVisibleContent)}
                              disabled={translatingMsgId === msg.id}
                              className={`h-8 px-2.5 rounded-lg text-[11px] flex items-center gap-1.5 active:scale-[0.97] cursor-pointer ${
                                translatedState?.active
                                  ? 'bg-[#E8B84B]/20 astra-text-gold border border-[#E8B84B]/40'
                                  : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] astra-text-secondary'
                              }`}
                            >
                              <Languages className="h-3 w-3 astra-text-gold" />
                              <span>
                                {translatingMsgId === msg.id
                                  ? 'Translating...'
                                  : translatedState?.active
                                    ? 'Original'
                                    : 'Translate'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleReadAloud({ ...msg, content: visibleContent })}
                            className={`h-8 px-2.5 rounded-lg text-[11px] flex items-center gap-1.5 active:scale-[0.97] cursor-pointer ${
                              speakingMsgId === msg.id
                                ? 'bg-[#D4AF7A]/20 astra-text-gold border border-[#D4AF7A]/40'
                                : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] astra-text-secondary'
                            }`}
                          >
                            {speakingMsgId === msg.id ? (
                              <VolumeX className="h-3 w-3" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                            <span>{speakingMsgId === msg.id ? 'Stop' : 'Speak'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setExpandedMoreMsgId(moreOpen ? null : msg.id)}
                            aria-expanded={moreOpen}
                            className={`h-8 px-2.5 rounded-lg text-[11px] flex items-center gap-1.5 active:scale-[0.97] cursor-pointer ${
                              moreOpen
                                ? 'bg-[#E8B84B]/18 astra-text-gold border border-[#E8B84B]/35'
                                : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] astra-text-secondary'
                            }`}
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                            <span>More</span>
                          </button>
                        </div>

                        {moreOpen && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => void handleShareText(visibleContent, msg.id)}
                              aria-label="Share response"
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                            >
                              {sharedId === msg.id ? <Check className="h-3 w-3 astra-text-gold" /> : <Share2 className="h-3 w-3 astra-text-gold" />}
                              <span>{sharedId === msg.id ? 'Shared' : 'Share'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectTextContent(visibleContent)}
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                            >
                              <TextSelect className="h-3 w-3" />
                              <span>Select Text</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onCreateDrop({
                                  title: thread.title,
                                  badge: 'ASTRA NI DROP',
                                  subtitle: (msg.modelName || activeModel.name).toUpperCase(),
                                  body: visibleContent,
                                })
                              }
                              className="h-8 px-2.5 rounded-lg bg-[#D4AF7A]/14 hover:bg-[#D4AF7A]/24 border border-[#D4AF7A]/35 text-[11px] font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>Astra Drop</span>
                            </button>

                            {!msg.isError && (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await exportMarkdownToPptx(visibleContent, thread.title);
                                    flashNotice(
                                      ok ? 'Downloaded PowerPoint deck (.pptx)' : 'Could not export .pptx',
                                    );
                                  }}
                                  className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Presentation className="h-3 w-3 astra-text-gold" />
                                  <span>.pptx</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await exportMarkdownToXlsx(visibleContent, thread.title);
                                    flashNotice(ok ? 'Exported formatted Excel (.xlsx)' : 'Could not export .xlsx');
                                  }}
                                  className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                                >
                                  <FileSpreadsheet className="h-3 w-3 astra-text-gold" />
                                  <span>.xlsx</span>
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => onVerifyMessage(msg)}
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              <span>Verify</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onBranchThread(msg.id);
                                flashNotice('Branched into a new NI Chat thread');
                              }}
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                            >
                              <GitBranch className="h-3 w-3" />
                              <span>Branch</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const snippet = visibleContent.replace(/[#*`]/g, '').trim().slice(0, 140);
                                onPinFact(snippet, thread.id);
                                flashNotice('Pinned to Sidebar Memory & Facts');
                              }}
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                            >
                              <Bookmark className="h-3 w-3" />
                              <span>Pin Fact</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const items = extractChecklistFromText(visibleContent);
                                onUpdateMessageChecklist(msg.id, items);
                              }}
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckSquare className="h-3 w-3" />
                              <span>To Checklist</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const hasCode = visibleContent.includes('```');
                                onSaveToVault(
                                  thread.title,
                                  hasCode ? 'Code' : 'Docs',
                                  visibleContent,
                                );
                                flashNotice('Saved to Vault & Library');
                              }}
                              className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] text-[11px] astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                            >
                              <Archive className="h-3 w-3" />
                              <span>Vault</span>
                            </button>

                            {onSaveToKanban && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSaveToKanban(thread.title, visibleContent, 'NI Chat');
                                  flashNotice('Saved to Astra Kanban Board');
                                }}
                                className="h-8 px-2.5 rounded-lg bg-[#D4AF7A]/14 hover:bg-[#D4AF7A]/24 border border-[#D4AF7A]/35 text-[11px] font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Kanban className="h-3 w-3" />
                                <span>+ Kanban</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Smart Output Transformer (1-Tap Reply Upgrader) */}
                      <SmartOutputTransformer
                        sourceText={visibleContent}
                        sourceTitle={thread.title}
                        authToken={authToken}
                        isGuest={isGuest}
                        onSaveToKanban={onSaveToKanban}
                        onNotice={flashNotice}
                      />
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}

        {/* Astra Arena Side-by-Side Comparison Cards */}
        {arenaComparison && !arenaComparison.winner && (
          <section className="liquid-glass liquid-rim-gold p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/10 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Swords className="h-4 w-4 astra-text-gold" />
                <span className="font-display text-sm font-semibold astra-text-primary">
                  Astra Arena Battle Results
                </span>
              </div>
              <span className="font-mono text-[10px] astra-text-gold">
                PICK WINNER TO COMMIT INTO THREAD
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(
                [
                  { key: 'A' as const, side: arenaComparison.sideA },
                  { key: 'B' as const, side: arenaComparison.sideB },
                ] as const
              ).map(({ key, side }) => (
                <div
                  key={key}
                  className="rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-[#D4AF7A]/30 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/8 dark:border-white/[0.07]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-[#E8B84B]/20 font-mono text-[10px] font-bold astra-text-gold">
                          MODEL {key}
                        </span>
                        <span className="font-display text-xs sm:text-sm font-semibold astra-text-primary truncate">
                          {side.modelName}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] astra-text-gold tabular-nums shrink-0">
                        ⚡ {side.elapsedMs} ms
                      </span>
                    </div>

                    <div className="text-xs sm:text-sm astra-text-primary max-h-80 overflow-y-auto pr-1 select-text">
                      <RichMarkdown
                        content={side.text}
                        onSelectFallback={(text) => setSelectTextContent(text)}
                      />
                    </div>
                  </div>

                  {onPickArenaWinner && (
                    <button
                      type="button"
                      onClick={() => onPickArenaWinner(key)}
                      className="btn-metallic-gold w-full h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      <span>Pick Winner &amp; Continue Thread</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Live Generation Timer + Floating Astra Spark Pill */}
        {isGenerating && (
          <div className="liquid-glass-subtle p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-5 w-5 rounded-full border-2 border-[#E8B84B] border-t-transparent animate-spin" />
              <div>
                <div className="text-xs font-medium astra-text-primary">
                  {activeModel.name} synthesizing...
                </div>
                <div className="font-mono text-[11px] astra-text-gold tabular-nums">
                  ⚡ {(elapsedLiveMs / 1000).toFixed(1)}s elapsed
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenSparkWhileGenerating}
              className="h-9 px-3.5 rounded-full bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/24 border border-[#D4AF7A]/40 text-xs font-medium astra-text-gold flex items-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Play Astra Spark while NI thinks</span>
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Inline Status Toast */}
      {statusNotice && (
        <div className="shrink-0 mx-4 sm:mx-6 mb-2 px-3.5 py-2 rounded-xl liquid-glass border border-[#D4AF7A]/40 text-xs astra-text-gold flex items-center justify-between">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="astra-text-muted hover:astra-text-primary cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Composer Region (permanently pinned above floating dock on mobile & clean footer on desktop) */}
      <div className="shrink-0 relative px-3 sm:px-6 pt-2 pb-[calc(env(safe-area-inset-bottom)+84px)] lg:pb-5">
        {/* @Core Autocomplete Popup */}
        {matchingCores.length > 0 && (
          <div className="liquid-glass mb-2 p-2 max-h-52 overflow-y-auto space-y-1">
            <div className="px-2 py-1 font-mono text-[10px] astra-text-gold">
              SUMMON ASTRA CORE
            </div>
            {matchingCores.map((core) => (
              <button
                key={core.id}
                type="button"
                onClick={() => applyCoreMention(core)}
                className="w-full px-3 py-2 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/10 text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold astra-text-primary">{core.name}</div>
                  <div className="text-[11px] astra-text-muted">{core.tagline}</div>
                </div>
                <span className="font-mono text-xs astra-text-gold">@{core.handle}</span>
              </button>
            ))}
          </div>
        )}

        {/* /Slash Hack Popup */}
        {matchingSlashCommands.length > 0 && (
          <div className="liquid-glass mb-2 p-2 max-h-64 overflow-y-auto space-y-1">
            <div className="px-2 py-1 flex items-center justify-between font-mono text-[10px] astra-text-gold">
              <span>SLASH HACKS ({matchingSlashCommands.length} SHOWN)</span>
              <button
                type="button"
                onClick={() => setSlashModalOpen(true)}
                className="underline hover:opacity-80 cursor-pointer"
              >
                Open All {availableSlashCommands.length}
              </button>
            </div>
            {matchingSlashCommands.map((cmd) => (
              <button
                key={cmd.command}
                type="button"
                onClick={() => applySlashCommand(cmd)}
                className="w-full px-3 py-2 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/10 text-left flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold astra-text-gold">
                      {cmd.command}
                    </span>
                    <span className="text-xs astra-text-primary">{cmd.label}</span>
                    <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] astra-text-muted">
                      {cmd.category}
                    </span>
                    {cmd.secret && (
                      <span className="font-mono text-[9px] astra-text-gold uppercase">ADMIN</span>
                    )}
                  </div>
                  <p className="text-[11px] astra-text-muted truncate">{cmd.description}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Full 3-Way Astra Polyglot Modal Panel */}
        {polyglotOpen && (
          <div
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = touchStartYRef.current;
              const endY = e.changedTouches[0]?.clientY ?? null;
              if (startY !== null && endY !== null && endY - startY > 60) {
                setPolyglotOpen(false);
              }
              touchStartYRef.current = null;
            }}
            className="liquid-glass-elevated mb-2 p-4 space-y-3 text-xs"
          >
            <div className="sm:hidden mx-auto w-10 h-1 rounded-full bg-black/15 dark:bg-white/20 mb-1" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 astra-text-gold" />
                <span className="font-display font-semibold text-sm astra-text-primary">
                  3-Way Astra Polyglot · All-India Languages
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPolyglotOpen(false)}
                aria-label="Close Polyglot controls"
                className="h-7 w-7 rounded-lg bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center astra-text-muted hover:astra-text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-[0.14em] astra-text-muted mb-1">
                  1. Input Language
                </label>
                <select
                  aria-label="Polyglot input language"
                  value={polyglot.inputLang}
                  onChange={(e) => setPolyglot((p) => ({ ...p, inputLang: e.target.value }))}
                  className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                >
                  {INDIA_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-[0.14em] astra-text-muted mb-1">
                  2. Translate-to-Send
                </label>
                <select
                  aria-label="Polyglot translate-to-send language"
                  value={polyglot.sendLang}
                  onChange={(e) => setPolyglot((p) => ({ ...p, sendLang: e.target.value }))}
                  className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                >
                  {INDIA_LANGUAGES.filter((l) => l !== 'Auto-Detect').map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-[0.14em] astra-text-muted mb-1">
                  3. Output Reply Language
                </label>
                <select
                  aria-label="Polyglot output reply language"
                  value={polyglot.outputLang}
                  onChange={(e) => setPolyglot((p) => ({ ...p, outputLang: e.target.value }))}
                  className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                >
                  {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-black/8 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setPolyglot((p) => ({ ...p, autoSend: !p.autoSend }))}
                className={`h-8 px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                  polyglot.autoSend
                    ? 'bg-[#D4AF7A]/20 border-[#D4AF7A]/45 astra-text-gold'
                    : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/10 dark:border-white/10 astra-text-secondary'
                }`}
              >
                Dispatch: {polyglot.autoSend ? 'Auto-Send Translated' : 'Manual Preview First'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPolyglot((p) => ({ ...p, enabled: !p.enabled }));
                  setPolyglotOpen(false);
                }}
                className="btn-metallic-gold h-8 px-4 rounded-xl text-xs cursor-pointer"
              >
                {polyglot.enabled ? 'Disable Translate-to-Send' : 'Enable 3-Way Polyglot'}
              </button>
            </div>
          </div>
        )}

        {/* Polyglot Preview Confirmation */}
        {polyglotPreview && (
          <div className="liquid-glass-subtle mb-2 p-3 space-y-2 border-[#E8B84B]/40">
            <div className="text-[11px] font-mono astra-text-gold">
              POLYGLOT PREVIEW ({polyglot.inputLang} → {polyglot.sendLang})
            </div>
            <p className="text-xs astra-text-primary">{polyglotPreview}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => dispatchPrompt(polyglotPreview)}
                className="btn-metallic-gold h-8 px-3.5 rounded-lg text-xs cursor-pointer"
              >
                Send Translated
              </button>
              <button
                type="button"
                onClick={() => {
                  setInput(polyglotPreview);
                  setPolyglotPreview(null);
                }}
                className="h-8 px-3 rounded-lg bg-black/[0.05] dark:bg-white/5 text-xs astra-text-primary cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setPolyglotPreview(null)}
                className="h-8 px-3 rounded-lg text-xs astra-text-muted cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Attach File / URL Popover */}
        {attachMenuOpen && (
          <div className="liquid-glass-subtle mb-2 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium astra-text-primary">Attach Context</span>
              <button
                type="button"
                onClick={() => setAttachMenuOpen(false)}
                aria-label="Close attachment panel"
                className="astra-text-muted hover:astra-text-primary cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="h-9 px-3 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/40 text-xs font-medium astra-text-gold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Camera className="h-3.5 w-3.5" /> Image / Screenshot (Lens)
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={parsingDoc}
                className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 text-xs astra-text-primary flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Paperclip className="h-3.5 w-3.5 astra-text-gold" />{' '}
                {parsingDoc ? 'Reading file...' : 'PDF / Excel / File'}
              </button>
              <div className="flex flex-1 gap-1.5">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/article"
                  className="flex-1 h-9 rounded-xl astra-input px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={handleUrlAttach}
                  disabled={fetchingUrl}
                  className="h-9 px-3 rounded-xl bg-[#D4AF7A]/18 border border-[#D4AF7A]/40 text-xs font-medium astra-text-gold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{fetchingUrl ? 'Reading...' : 'Attach URL'}</span>
                </button>
              </div>
            </div>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleImageAttach}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xlsx,.xls,.csv,.txt,.md,.json,.ts,.tsx,.js,.html,.css,.py,application/pdf"
              onChange={handleFileAttach}
              className="hidden"
            />
          </div>
        )}

        {/* Active Context Chips Strip + 1-Tap PDF / Spreadsheet Actions */}
        {attachments.length > 0 && (
          <div className="space-y-2 mb-2">
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D4AF7A]/15 border border-[#D4AF7A]/35 text-xs astra-text-gold"
                >
                  {att.type === 'image' && att.dataUrl ? (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="h-5 w-5 rounded object-cover border border-[#D4AF7A]/40"
                    />
                  ) : att.type === 'pdf' ? (
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                  ) : att.type === 'spreadsheet' ? (
                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Paperclip className="h-3 w-3 shrink-0" />
                  )}
                  <span className="max-w-[230px] truncate">{att.metaLabel || att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    aria-label={`Remove attachment ${att.name}`}
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            {attachments.some((a) => a.type === 'pdf') && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(() => {
                  const pdf = attachments.find((a) => a.type === 'pdf')!;
                  return (
                    [
                      { id: 'summarize' as const, label: 'Summarize' },
                      { id: 'tables' as const, label: 'Extract Tables' },
                      { id: 'checklist' as const, label: 'Convert to Checklist' },
                      { id: 'qa' as const, label: 'Ask Q&A' },
                    ] as const
                  ).map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => dispatchPrompt(buildPdfQuickPrompt(act.id, pdf.name))}
                      className="px-2.5 py-1 rounded-lg border border-[#D4AF7A]/40 bg-[#D4AF7A]/10 hover:bg-[#D4AF7A]/20 text-[11px] font-medium astra-text-gold transition-colors cursor-pointer"
                    >
                      {act.label}
                    </button>
                  ));
                })()}
              </div>
            )}

            {attachments.some((a) => a.type === 'spreadsheet') && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(() => {
                  const sheet = attachments.find((a) => a.type === 'spreadsheet')!;
                  return [
                    {
                      label: 'Analyze Insights',
                      prompt: `Analyze the uploaded spreadsheet "${sheet.name}" and highlight key trends, anomalies, totals, and top 5 insights.`,
                    },
                    {
                      label: 'Build Excel Formulas',
                      prompt: `Suggest clean Excel formulas (SUMIFS, XLOOKUP, Pivot summaries) for "${sheet.name}" based on its columns.`,
                    },
                    {
                      label: 'Clean Summary Table',
                      prompt: `Create an executive KPI summary Markdown table from "${sheet.name}" ready for Excel export.`,
                    },
                  ].map((act) => (
                    <button
                      key={act.label}
                      type="button"
                      onClick={() => dispatchPrompt(act.prompt)}
                      className="px-2.5 py-1 rounded-lg border border-[#D4AF7A]/40 bg-[#D4AF7A]/10 hover:bg-[#D4AF7A]/20 text-[11px] font-medium astra-text-gold transition-colors cursor-pointer"
                    >
                      {act.label}
                    </button>
                  ));
                })()}
              </div>
            )}
          </div>
        )}

        {/* Main Liquid Glass Composer */}
        <div className="liquid-glass p-2.5 sm:p-3">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={copy.chatPlaceholder}
            aria-label="Neural Intelligence prompt input"
            className="w-full resize-none bg-transparent px-2 py-1 text-sm astra-text-primary placeholder:astra-text-muted focus:outline-none max-h-36"
          />

          <div className="mt-2 pt-2 border-t border-black/8 dark:border-white/[0.06] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setAttachMenuOpen((v) => !v)}
                aria-label="Attach file or URL"
                className="h-9 w-9 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 flex items-center justify-center astra-text-secondary active:scale-[0.95] cursor-pointer"
              >
                <span className="text-base leading-none">+</span>
              </button>

              <button
                type="button"
                onClick={() => setPolyglotOpen((v) => !v)}
                aria-label="Toggle 3-Way Polyglot live translator"
                className={`h-9 px-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 active:scale-[0.95] transition-colors cursor-pointer whitespace-nowrap ${
                  polyglot.enabled || polyglot.outputLang !== 'Mirror User Language'
                    ? 'bg-[#D4AF7A]/20 border-[#D4AF7A]/45 astra-text-gold'
                    : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] border-black/10 dark:border-white/10 astra-text-secondary'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Polyglot</span>
              </button>

              <button
                type="button"
                onClick={handleEnhancePrompt}
                disabled={enhancing || !input.trim()}
                aria-label="Magic Prompt Enhancer"
                className="h-9 px-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 text-xs astra-text-gold disabled:opacity-40 flex items-center gap-1 active:scale-[0.95] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{enhancing ? 'Enhancing...' : 'Enhance'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                className={`h-9 w-9 rounded-xl border flex items-center justify-center active:scale-[0.95] cursor-pointer ${
                  listening
                    ? 'bg-red-500/20 border-red-400/50 text-red-500 dark:text-red-200'
                    : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] border-black/10 dark:border-white/10 astra-text-secondary'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            </div>

            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGenerating}
                aria-label="Stop generation"
                className="h-9 px-4 rounded-xl bg-red-500/18 hover:bg-red-500/28 border border-red-400/40 text-xs font-semibold text-red-600 dark:text-red-100 flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{copy.stop}</span>
              </button>
            ) : input.trim() || attachments.length > 0 ? (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={translating || parsingDoc}
                aria-label="Send message"
                className="btn-metallic-gold h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 active:scale-[0.97] transition-all cursor-pointer"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                <span>{translating ? 'Translating...' : copy.send}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (onOpenVoiceOverlay ? onOpenVoiceOverlay() : handleToggleMic())}
                aria-label="Open Live Voice Conversation"
                className="h-9 px-3.5 rounded-xl bg-[#E8B84B]/18 hover:bg-[#E8B84B]/28 border border-[#C68B24]/40 dark:border-[#E8B84B]/40 text-xs font-semibold astra-text-gold flex items-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer"
              >
                <AudioWaveform className="h-4 w-4" />
                <span>Voice</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Native Select Text Modal */}
      {selectTextContent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select text modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10">
              <h3 className="font-display text-sm font-semibold astra-text-primary">
                Select &amp; Copy Exact Text
              </h3>
              <button
                type="button"
                onClick={() => setSelectTextContent(null)}
                aria-label="Close select text modal"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <textarea
                readOnly
                value={selectTextContent}
                rows={12}
                className="w-full rounded-xl astra-input p-3.5 text-sm leading-relaxed focus:outline-none select-text"
              />
            </div>
            <div className="px-5 py-3 border-t border-black/10 dark:border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  handleCopyText(selectTextContent, 'modal-copy');
                  setSelectTextContent(null);
                  flashNotice('Copied full text');
                }}
                className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer"
              >
                Copy All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Searchable 100+ Astra Slash Hacks Directory Modal */}
      {slashModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Astra Slash Hacks Directory"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = touchStartYRef.current;
              const endY = e.changedTouches[0]?.clientY ?? null;
              if (startY !== null && endY !== null && endY - startY > 70) {
                setSlashModalOpen(false);
              }
              touchStartYRef.current = null;
            }}
            className="bg-[#F7F4EC] dark:bg-[#0D1017] border border-[#D4AF7A]/40 rounded-[24px] shadow-[0_28px_80px_rgba(0,0,0,0.55)] w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden"
          >
            <div className="sm:hidden mx-auto w-10 h-1 rounded-full bg-black/15 dark:bg-white/20 mt-2.5" />
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10">
              <div>
                <div className="font-mono text-[10px] tracking-[0.2em] astra-text-gold">
                  ASTRA COMMAND PROTOCOLS · {availableSlashCommands.length} HACKS
                </div>
                <h3 className="font-display text-base font-semibold astra-text-primary">
                  Astra Slash Hacks Directory
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSlashModalOpen(false)}
                aria-label="Close Slash Hacks Directory"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 pt-3.5 pb-2 space-y-3 border-b border-black/8 dark:border-white/[0.07]">
              <div className="relative">
                <Search className="h-4 w-4 astra-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={slashSearch}
                  onChange={(e) => setSlashSearch(e.target.value)}
                  placeholder="Search 100+ hacks (/pdf, /stickynotes, /yt-audit, /upsc, /debug, /invoice)..."
                  aria-label="Search slash hacks"
                  className="astra-input w-full h-10 rounded-xl pl-9 pr-3 text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['All', ...SLASH_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSlashCategory(cat)}
                    className={`h-7 px-3 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                      slashCategory === cat
                        ? 'btn-metallic-gold border-transparent'
                        : 'bg-black/[0.04] dark:bg-white/[0.04] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-primary'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredDirectoryCommands.map((cmd) => (
                <button
                  key={cmd.command}
                  type="button"
                  onClick={() => {
                    setSlashModalOpen(false);
                    if (cmd.actionRoute && !input.trim()) {
                      void dispatchPrompt(cmd.command);
                    } else {
                      applySlashCommand(cmd);
                    }
                  }}
                  className="p-3 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.03] hover:border-[#E8B84B]/55 hover:bg-[#E8B84B]/[0.06] text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold astra-text-gold">
                      {cmd.command}
                    </span>
                    <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] astra-text-muted">
                      {cmd.category}
                    </span>
                  </div>
                  <div className="text-xs font-semibold astra-text-primary">{cmd.label}</div>
                  <p className="text-[11px] astra-text-muted leading-snug">{cmd.description}</p>
                </button>
              ))}
              {filteredDirectoryCommands.length === 0 && (
                <div className="col-span-full py-10 text-center text-xs astra-text-muted">
                  No slash hacks matched &ldquo;{slashSearch}&rdquo;.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Media Lightbox Modal (Wikimedia / Openverse Verified Visuals) */}
      {lightboxMedia && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setLightboxMedia(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass max-w-2xl w-full overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-black/10 dark:border-white/10">
              <div className="min-w-0">
                <div className="font-mono text-[10px] astra-text-gold">
                  {lightboxMedia.sourceLabel}
                  {lightboxMedia.attribution ? ` · ${lightboxMedia.attribution}` : ''}
                </div>
                <div className="text-sm font-semibold astra-text-primary truncate">{lightboxMedia.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                aria-label="Close visual lightbox"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-[#06070A] flex items-center justify-center max-h-[70vh] p-2">
              <img
                src={lightboxMedia.url || lightboxMedia.thumbnailUrl}
                alt={lightboxMedia.title}
                className="max-h-[65vh] w-auto object-contain rounded-xl"
              />
            </div>
            {lightboxMedia.url && (
              <div className="px-5 py-3 flex items-center justify-end border-t border-black/10 dark:border-white/10">
                <a
                  href={lightboxMedia.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Source</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* YouTube Inline Video Context Modal */}
      {videoModalMedia && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Video preview"
          onClick={() => setVideoModalMedia(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass max-w-2xl w-full overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-black/10 dark:border-white/10">
              <div className="min-w-0">
                <div className="font-mono text-[10px] astra-text-gold">{videoModalMedia.sourceLabel}</div>
                <div className="text-sm font-semibold astra-text-primary truncate">{videoModalMedia.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setVideoModalMedia(null)}
                aria-label="Close video modal"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              {videoModalMedia.embedUrl ? (
                <iframe
                  title={videoModalMedia.title}
                  src={videoModalMedia.embedUrl}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-white/75">
                  Video preview unavailable
                </div>
              )}
            </div>
            {videoModalMedia.url && (
              <div className="px-5 py-3 flex items-center justify-end border-t border-black/10 dark:border-white/10">
                <a
                  href={videoModalMedia.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Watch on YouTube</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
