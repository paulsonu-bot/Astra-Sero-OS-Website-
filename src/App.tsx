import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as FirebaseAuthUser } from 'firebase/auth';
import { Globe, X } from 'lucide-react';
import { BootAndAuth } from './components/BootAndAuth';
import { LegalPage } from './components/LegalPage';
import { TopBar } from './components/TopBar';
import { CommandSidebar } from './components/CommandSidebar';
import { MobileDock } from './components/MobileDock';
import { ModelDrawer } from './components/ModelDrawer';
import { HomeView } from './components/HomeView';
import { NIChatView } from './components/NIChatView';
import { AstraDropModal } from './components/AstraDropModal';
import { CommandPalette } from './components/CommandPalette';
import { OnboardingTourModal } from './components/OnboardingTourModal';
import { WaitlistModal, type WaitlistTarget } from './components/WaitlistModal';
import { GuestUpgradeModal } from './components/GuestUpgradeModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { WorkspaceModeBar } from './components/WorkspaceModeBar';
import { PinLockOverlay } from './components/PinLockOverlay';
import { AstraModuleFallback } from './components/AstraModuleFallback';
import { PwaColdBootOverlay } from './components/PwaColdBootOverlay';
import {
  Dec8DropModal,
  hasSeenDec8Drop,
  markDec8DropSeen,
} from './components/Dec8DropModal';
import type { StudioToolId } from './components/StudioView';
import {
  mergeByIdTimestamp,
  mergeSparkStates,
  pullUserWorkspaceFromCloud,
  pushWorkspaceSliceToCloud,
  resetCloudSyncMemory,
  sanitizeThreadsForCloud,
  subscribeFirebaseSyncUser,
} from './lib/cloudSync';

// Code-split heavy secondary modules so initial 4G Home & NI Chat load stays sub-second
const CoresView = lazy(() =>
  import('./components/CoresView').then((m) => ({ default: m.CoresView })),
);
const StudioView = lazy(() =>
  import('./components/StudioView').then((m) => ({ default: m.StudioView })),
);
const VaultView = lazy(() =>
  import('./components/VaultView').then((m) => ({ default: m.VaultView })),
);
const AstraSparkView = lazy(() =>
  import('./components/AstraSparkView').then((m) => ({ default: m.AstraSparkView })),
);
const UpgradeView = lazy(() =>
  import('./components/UpgradeView').then((m) => ({ default: m.UpgradeView })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const AstraLiveVoiceView = lazy(() =>
  import('./components/AstraLiveVoiceView').then((m) => ({ default: m.AstraLiveVoiceView })),
);
const FocusHudView = lazy(() =>
  import('./components/FocusHudView').then((m) => ({ default: m.FocusHudView })),
);
const AgentForgeView = lazy(() =>
  import('./components/AgentForgeView').then((m) => ({ default: m.AgentForgeView })),
);
const ProjectsKanbanView = lazy(() =>
  import('./components/ProjectsKanbanView').then((m) => ({ default: m.ProjectsKanbanView })),
);
import {
  DEFAULT_LAB_HTML,
  INDIA_LANGUAGES,
  LIVE_MODELS,
  normalizeAstraModelId,
} from './lib/constants';
import {
  disablePinLock,
  enablePinLock,
  loadPinLockConfig,
  type PinLockConfig,
} from './lib/pinLock';
import {
  buildNeuralTwinDirective,
  formatResetCountdown,
  generateReferralCode,
  getSparkShieldStatus,
  GUEST_FREE_SPARKS,
  recordSparkUsage,
  resolveRestoredGuestSparks,
  resolveSparkConsumption,
} from './lib/sparksShield';
import { getActiveFirebaseIdToken, signOutFirebase } from './lib/firebase';
import { verifyAuthSessionWithRetry } from './lib/authBoot';
import {
  buildGuestUserSession,
  clearAstraCache,
  clearGuestSession,
  getOrCreateClientId,
  loadActiveModel,
  loadAuthToken,
  loadCores,
  loadCustomAgents,
  loadGovernanceCache,
  loadGuestSession,
  loadGuestSparksRemaining,
  loadKanbanCards,
  loadLabHtml,
  loadPinnedFacts,
  loadProjects,
  loadSettings,
  loadSnippets,
  loadSparkLedger,
  loadSparkState,
  loadThreads,
  loadTourSeen,
  loadVault,
  loadWaitlist,
  saveActiveModel,
  saveAuthToken,
  saveCores,
  saveCustomAgents,
  saveGovernanceCache,
  saveGuestSession,
  saveGuestSparksRemaining,
  saveKanbanCards,
  saveLabHtml,
  savePinnedFacts,
  saveProjects,
  saveSession,
  saveSettings,
  saveSnippets,
  saveSparkLedger,
  saveSparkState,
  saveThreads,
  saveTourSeen,
  saveVault,
  saveWaitlist,
} from './lib/storage';
import type {
  AppSettings,
  ArenaComparison,
  AstraCore,
  AstraDropPayload,
  ChatAttachment,
  ChatMessage,
  ChatThread,
  CustomAgentConfig,
  GovernanceConfig,
  KanbanCard,
  KanbanColumnId,
  LiveModelConfig,
  MainTab,
  PinnedFact,
  SnippetCategory,
  SnippetItem,
  SparkLedger,
  SparkSaveState,
  UserRole,
  UserSession,
  VaultCategory,
  VaultItem,
  WorkspaceMode,
  WorkspaceProject,
} from './lib/types';

function createBlankThread(
  roleScope: UserRole,
  coreId: string | null = null,
  projectId: string | null = null,
): ChatThread {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New NI Session',
    roleScope,
    projectId,
    pinned: false,
    ghost: false,
    coreId,
    messages: [],
    updatedAt: Date.now(),
  };
}

export default function App() {
  const [legalRoute, setLegalRoute] = useState<'terms' | 'privacy' | null>(() => {
    if (typeof window === 'undefined') return null;
    const path = window.location.pathname.toLowerCase();
    if (path === '/terms') return 'terms';
    if (path === '/privacy') return 'privacy';
    return null;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPop = () => {
      const path = window.location.pathname.toLowerCase();
      setLegalRoute(path === '/terms' ? 'terms' : path === '/privacy' ? 'privacy' : null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const skipBoot = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  // Session is hydrated from server-verified 30-day JWT (HttpOnly cookie + localStorage astra_auth_token Bearer fallback)
  const [session, setSession] = useState<UserSession | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authToken, setAuthToken] = useState<string | null>(() => loadAuthToken());
  const manualSignedOutRef = useRef<boolean>(false);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [previousTab, setPreviousTab] = useState<MainTab>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [modelDrawerOpen, setModelDrawerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [dec8DropOpen, setDec8DropOpen] = useState(false);
  const [waitlistTarget, setWaitlistTarget] = useState<WaitlistTarget | null>(null);
  const [guestUpgradeOpen, setGuestUpgradeOpen] = useState(false);
  const [guestUpgradeReason, setGuestUpgradeReason] = useState<string | undefined>(undefined);
  const [openCoreCreatorOnNav, setOpenCoreCreatorOnNav] = useState(false);
  const [studioInitialTool, setStudioInitialTool] = useState<StudioToolId | undefined>(undefined);
  const [studioLaunchPayload, setStudioLaunchPayload] = useState<{
    subTab?: string;
    prompt?: string;
    nonce: number;
  } | null>(null);
  const [activeStudioTool, setActiveStudioTool] = useState<StudioToolId>('photo-studio');
  const [dropPayload, setDropPayload] = useState<AstraDropPayload | null>(null);

  // Global All-India Polyglot & Live Voice Overlay (stays in-place across tabs)
  const [polyglotLang, setPolyglotLang] = useState<string>('Auto-Detect');
  const [polyglotSheetOpen, setPolyglotSheetOpen] = useState<boolean>(false);
  const [voiceOverlayOpen, setVoiceOverlayOpen] = useState<boolean>(false);
  const polyglotTouchStartYRef = useRef<number | null>(null);

  // Astra Arena (Dual-Model Live Compare — OFF by default)
  const [arenaMode, setArenaMode] = useState<boolean>(false);
  const [arenaModelA, setArenaModelA] = useState<LiveModelConfig['id']>('gemini-4-hydrogen');
  const [arenaModelB, setArenaModelB] = useState<LiveModelConfig['id']>('gemini-4-neon');
  const [arenaComparison, setArenaComparison] = useState<ArenaComparison | null>(null);

  // Optional Manual 4-Digit In-App PIN Lock (OFF by default)
  const [pinConfig, setPinConfig] = useState<PinLockConfig | null>(() => loadPinLockConfig());
  const [pinLocked, setPinLocked] = useState<boolean>(() => Boolean(loadPinLockConfig()?.enabled));

  const [activeModelId, setActiveModelId] = useState<string>(() => loadActiveModel());
  const [threads, setThreads] = useState<ChatThread[]>(() => loadThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [projects, setProjects] = useState<WorkspaceProject[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [facts, setFacts] = useState<PinnedFact[]>(() => loadPinnedFacts());
  const [cores, setCores] = useState<AstraCore[]>(() => loadCores());
  const [vault, setVault] = useState<VaultItem[]>(() => loadVault());
  const [snippets, setSnippets] = useState<SnippetItem[]>(() => loadSnippets());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [sparkState, setSparkState] = useState<SparkSaveState>(() => loadSparkState());
  const [waitlistIds, setWaitlistIds] = useState<string[]>(() => loadWaitlist());
  const [sparkLedger, setSparkLedger] = useState<SparkLedger>(() => loadSparkLedger());
  const [guestSparksRemaining, setGuestSparksRemaining] = useState<number>(
    () => loadGuestSession()?.remainingSparks ?? loadGuestSparksRemaining(),
  );
  const [governance, setGovernance] = useState<GovernanceConfig>(() => loadGovernanceCache());
  const [labHtml, setLabHtml] = useState<string>(() => loadLabHtml(DEFAULT_LAB_HTML));
  const [customAgents, setCustomAgents] = useState<CustomAgentConfig[]>(() => loadCustomAgents());
  const [selectedCustomAgentId, setSelectedCustomAgentId] = useState<string | null>(null);
  const [kanbanCards, setKanbanCards] = useState<KanbanCard[]>(() => loadKanbanCards());
  const [draftPrompt, setDraftPrompt] = useState<string>('');
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Generation state (survives tab switches so users can play Astra Spark while NI thinks)
  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedLiveMs, setElapsedLiveMs] = useState(0);
  const [sparkOutputReady, setSparkOutputReady] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeTabRef = useRef<MainTab>(activeTab);

  // Cloud Firestore Sync (verified authenticated users; localStorage remains instant offline cache)
  const [firebaseUser, setFirebaseUser] = useState<FirebaseAuthUser | null>(null);
  const [cloudHydratedUid, setCloudHydratedUid] = useState<string | null>(null);

  useEffect(() => {
    return subscribeFirebaseSyncUser((user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudHydratedUid(null);
      }
    });
  }, []);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Show Dec 8 Drop — What's New modal strictly once per browser after cold-boot finishes
  useEffect(() => {
    if (!session || authChecking || pinLocked || tourOpen || skipBoot) return;
    if (hasSeenDec8Drop()) return;
    const timer = window.setTimeout(() => {
      if (!hasSeenDec8Drop()) {
        setDec8DropOpen(true);
      }
    }, 880);
    return () => window.clearTimeout(timer);
  }, [session, authChecking, pinLocked, tourOpen, skipBoot]);

  // Refresh 6-hour shield countdown every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Hydrate persistent 30-day verified session via cookie + localStorage bearer fallback with Cloud Run cold-start retries
  useEffect(() => {
    let active = true;
    const abortCtrl = new AbortController();
    // Purge legacy unverified session object (auth is always verified server-side via JWT cookie/bearer)
    saveSession(null);

    let isHydrated = false;

    async function runAuthBootCheck(initialCheck: boolean) {
      const clientId = getOrCreateClientId();
      const savedGuest = loadGuestSession();
      const storedToken = loadAuthToken();
      const outcome = await verifyAuthSessionWithRetry({
        token: storedToken,
        clientId,
        maxRetries: 2,
        retryDelayMs: 1500,
        signal: abortCtrl.signal,
      });

      if (!active || abortCtrl.signal.aborted) return;

      if (outcome.status === 'authenticated') {
        isHydrated = true;
        manualSignedOutRef.current = false;
        clearGuestSession();
        saveAuthToken(outcome.authToken);
        setAuthToken(outcome.authToken);
        setSession(outcome.session);
        if (initialCheck) setAuthChecking(false);
        return;
      }

      if (outcome.status === 'invalid_signature') {
        isHydrated = false;
        // Confirmed 401 Invalid Signature: clear tampered/expired token cleanly
        saveAuthToken(null);
        setAuthToken(null);
        if (!manualSignedOutRef.current && savedGuest?.active) {
          const restored = resolveRestoredGuestSparks(
            savedGuest.remainingSparks,
            outcome.guestSparksRemaining,
          );
          setGuestSparksRemaining(restored);
          saveGuestSession(restored);
          setSession(buildGuestUserSession(clientId));
        } else {
          if (typeof outcome.guestSparksRemaining === 'number') {
            setGuestSparksRemaining(outcome.guestSparksRemaining);
          }
          setSession(null);
        }
        if (initialCheck) setAuthChecking(false);
        return;
      }

      if (outcome.status === 'transient_error') {
        // Network hiccup or Cloud Run 502/503/504: NEVER wipe astra_auth_token or active session
        if (!manualSignedOutRef.current && savedGuest?.active) {
          setGuestSparksRemaining(savedGuest.remainingSparks);
          setSession((prev) => prev ?? buildGuestUserSession(clientId));
        }
        if (initialCheck) setAuthChecking(false);
        return;
      }

      // Unauthenticated 200: if Firebase Client Auth retained Google Sign-In via browserLocalPersistence, silently restore session
      if (!manualSignedOutRef.current) {
        const fbIdToken = await getActiveFirebaseIdToken();
        if (fbIdToken && active && !abortCtrl.signal.aborted) {
          try {
            const restoreRes = await fetch('/api/auth/google', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'AstraSeroOS',
              },
              body: JSON.stringify({ idToken: fbIdToken, agreedTerms: true }),
              signal: abortCtrl.signal,
            });
            if (restoreRes.ok) {
              const restoreData = (await restoreRes.json()) as {
                ok?: boolean;
                session?: UserSession;
                authToken?: string;
              };
              if (restoreData?.ok && restoreData.session && active) {
                isHydrated = true;
                clearGuestSession();
                const nextTok = typeof restoreData.authToken === 'string' ? restoreData.authToken : null;
                saveAuthToken(nextTok);
                setAuthToken(nextTok);
                setSession(restoreData.session);
                if (initialCheck) setAuthChecking(false);
                return;
              }
            }
          } catch {
            // Leave existing state safely if offline during restore
          }
        }
      }

      // Restore persisted Guest Mode across reloads instead of bouncing back to login screen
      if (!manualSignedOutRef.current && savedGuest?.active) {
        const restored = resolveRestoredGuestSparks(
          savedGuest.remainingSparks,
          outcome.guestSparksRemaining,
        );
        setGuestSparksRemaining(restored);
        saveGuestSession(restored);
        saveAuthToken(null);
        setAuthToken(null);
        setSession(buildGuestUserSession(clientId));
        if (initialCheck) setAuthChecking(false);
        return;
      }

      if (typeof outcome.guestSparksRemaining === 'number') {
        setGuestSparksRemaining(outcome.guestSparksRemaining);
      }
      isHydrated = false;
      saveAuthToken(null);
      setAuthToken(null);
      setSession(null);
      if (initialCheck) setAuthChecking(false);
    }

    void runAuthBootCheck(true);

    const handleOnlineRecovery = () => {
      if (!isHydrated && loadAuthToken()) {
        void runAuthBootCheck(false);
      }
    };
    window.addEventListener('online', handleOnlineRecovery);

    return () => {
      active = false;
      abortCtrl.abort();
      window.removeEventListener('online', handleOnlineRecovery);
    };
  }, []);

  // Fetch live server governance config (6h spark limit & ₹ Pro/Ultra pricing)
  useEffect(() => {
    fetch('/api/governance')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok && data.governance) {
          setGovernance(data.governance as GovernanceConfig);
          saveGovernanceCache(data.governance as GovernanceConfig);
        }
      })
      .catch(() => {
        /* use cached governance offline */
      });
  }, []);

  // Global Cmd/Ctrl + K Command Palette shortcut
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (session) {
          setCommandPaletteOpen((v) => !v);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [session]);

  // Sync Dual Luxury Theme (`dark` class on <html> + mobile browser theme-color)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      const isDark = settings.theme === 'dark';
      document.documentElement.classList.toggle('dark', isDark);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', isDark ? '#06070A' : '#F7F4EC');
      }
    }
  }, [settings.theme]);

  const effectiveRole: UserRole =
    session?.actualRole === 'ADMIN' && previewRole ? previewRole : session?.role ?? 'MEMBER';

  const activeModel: LiveModelConfig =
    LIVE_MODELS.find((m) => m.id === activeModelId) ?? LIVE_MODELS[0];

  const shieldStatus = useMemo(
    () => getSparkShieldStatus(sparkLedger, governance.freeSparkLimit, nowTick),
    [sparkLedger, governance.freeSparkLimit, nowTick],
  );

  const sparkResetText = useMemo(
    () => (shieldStatus.resetInMs > 0 ? `Resets in ${formatResetCountdown(shieldStatus.resetInMs)}` : null),
    [shieldStatus.resetInMs],
  );

  // Persist workspace slices to instant localStorage offline cache
  useEffect(() => saveThreads(threads), [threads]);
  useEffect(() => saveProjects(projects), [projects]);
  useEffect(() => savePinnedFacts(facts), [facts]);
  useEffect(() => saveCores(cores), [cores]);
  useEffect(() => saveVault(vault), [vault]);
  useEffect(() => saveSnippets(snippets), [snippets]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveSparkState(sparkState), [sparkState]);
  useEffect(() => saveWaitlist(waitlistIds), [waitlistIds]);
  useEffect(() => saveSparkLedger(sparkLedger), [sparkLedger]);
  useEffect(() => {
    saveGuestSparksRemaining(guestSparksRemaining);
    if (session?.isGuest) {
      saveGuestSession(guestSparksRemaining);
    }
  }, [guestSparksRemaining, session?.isGuest]);
  useEffect(() => saveActiveModel(activeModelId), [activeModelId]);
  useEffect(() => saveLabHtml(labHtml), [labHtml]);
  useEffect(() => saveCustomAgents(customAgents), [customAgents]);
  useEffect(() => saveKanbanCards(kanbanCards), [kanbanCards]);

  // Pull & merge Cloud Firestore workspace once per authenticated user session (safe offline fallback)
  useEffect(() => {
    if (!session || session.isGuest || !firebaseUser?.uid) return;
    let cancelled = false;
    const uid = firebaseUser.uid;
    const refCode = session.referralCode || generateReferralCode(session.email || session.displayName);

    pullUserWorkspaceFromCloud(firebaseUser, refCode)
      .then((remote) => {
        if (cancelled) return;
        if (remote) {
          if (remote.chats?.length) {
            setThreads((prev) => mergeByIdTimestamp(prev, remote.chats!));
          }
          if (remote.projects?.length) {
            setProjects((prev) => mergeByIdTimestamp(prev, remote.projects!));
          }
          if (remote.kanban?.length) {
            setKanbanCards((prev) => mergeByIdTimestamp(prev, remote.kanban!));
          }
          if (remote.cores?.length) {
            setCores((prev) => mergeByIdTimestamp(prev, remote.cores!));
          }
          if (remote.vault?.length) {
            setVault((prev) => mergeByIdTimestamp(prev, remote.vault!));
          }
          if (remote.spark) {
            setSparkState((prev) => mergeSparkStates(prev, remote.spark));
          }
        }
        setCloudHydratedUid(uid);
      })
      .catch(() => {
        if (!cancelled) setCloudHydratedUid(uid);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.email, session?.isGuest, session?.referralCode, session?.displayName, firebaseUser]);

  // Debounced background Cloud Firestore sync for Chats, Projects, Kanban, Cores, Vault & Astra Spark
  const canSyncCloud = Boolean(
    session && !session.isGuest && firebaseUser?.uid && cloudHydratedUid === firebaseUser.uid,
  );
  const syncReferralCode =
    session?.referralCode ||
    generateReferralCode(session?.email || session?.displayName || 'creator');

  useEffect(() => {
    if (!canSyncCloud || !firebaseUser) return;
    const timer = window.setTimeout(() => {
      void pushWorkspaceSliceToCloud(firebaseUser, syncReferralCode, 'chats', {
        items: sanitizeThreadsForCloud(threads),
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [canSyncCloud, firebaseUser, syncReferralCode, threads]);

  useEffect(() => {
    if (!canSyncCloud || !firebaseUser) return;
    const timer = window.setTimeout(() => {
      void pushWorkspaceSliceToCloud(firebaseUser, syncReferralCode, 'projects', {
        items: projects,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [canSyncCloud, firebaseUser, syncReferralCode, projects]);

  useEffect(() => {
    if (!canSyncCloud || !firebaseUser) return;
    const timer = window.setTimeout(() => {
      void pushWorkspaceSliceToCloud(firebaseUser, syncReferralCode, 'kanban', {
        items: kanbanCards,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [canSyncCloud, firebaseUser, syncReferralCode, kanbanCards]);

  useEffect(() => {
    if (!canSyncCloud || !firebaseUser) return;
    const timer = window.setTimeout(() => {
      void pushWorkspaceSliceToCloud(firebaseUser, syncReferralCode, 'cores', {
        items: cores,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [canSyncCloud, firebaseUser, syncReferralCode, cores]);

  useEffect(() => {
    if (!canSyncCloud || !firebaseUser) return;
    const timer = window.setTimeout(() => {
      void pushWorkspaceSliceToCloud(firebaseUser, syncReferralCode, 'vault', {
        items: vault,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [canSyncCloud, firebaseUser, syncReferralCode, vault]);

  useEffect(() => {
    if (!canSyncCloud || !firebaseUser) return;
    const timer = window.setTimeout(() => {
      void pushWorkspaceSliceToCloud(firebaseUser, syncReferralCode, 'spark', {
        data: sparkState as unknown as Record<string, unknown>,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [canSyncCloud, firebaseUser, syncReferralCode, sparkState]);

  // Live generation stopwatch
  useEffect(() => {
    if (!isGenerating) return;
    const started = Date.now();
    const interval = window.setInterval(() => {
      setElapsedLiveMs(Date.now() - started);
    }, 100);
    return () => window.clearInterval(interval);
  }, [isGenerating]);

  const currentThread = useMemo(() => {
    const roleThreads = threads.filter((t) => t.roleScope === effectiveRole);
    const found = roleThreads.find((t) => t.id === activeThreadId);
    if (found) return found;
    return roleThreads[0] ?? null;
  }, [threads, effectiveRole, activeThreadId]);

  const ensureActiveThread = useCallback(
    (coreId?: string | null): ChatThread => {
      if (currentThread && coreId === undefined) return currentThread;
      const fresh = createBlankThread(effectiveRole, coreId ?? null, activeProjectId);
      setThreads((prev) => [fresh, ...prev]);
      setActiveThreadId(fresh.id);
      return fresh;
    },
    [currentThread, effectiveRole, activeProjectId],
  );

  function maybeShowFirstVisitTour() {
    if (!skipBoot && !loadTourSeen()) {
      setTourOpen(true);
    }
  }

  function handleNavigate(nextTab: MainTab) {
    if (nextTab === activeTab) return;
    if (
      activeTab !== 'settings' &&
      activeTab !== 'upgrade' &&
      activeTab !== 'spark' &&
      activeTab !== 'live-voice' &&
      activeTab !== 'focus-hud'
    ) {
      setPreviousTab(activeTab);
    }
    if (nextTab === 'chat') {
      setSparkOutputReady(false);
      if (!currentThread) {
        ensureActiveThread(null);
      }
    }
    setActiveTab(nextTab);
  }

  function handleOpenStudioTool(tool: StudioToolId) {
    setStudioInitialTool(tool);
    setActiveStudioTool(tool);
    handleNavigate('studio');
  }

  function handleSelectWorkspaceMode(mode: WorkspaceMode) {
    if (mode === 'agent') {
      handleNavigate('agent');
    } else if (mode === 'chat') {
      handleNavigate('chat');
    } else if (mode === 'photo') {
      handleOpenStudioTool('photo-studio');
    } else if (mode === 'video') {
      handleOpenStudioTool('video-studio');
    } else {
      handleOpenStudioTool('document-lab');
    }
  }

  const activeWorkspaceMode: WorkspaceMode | null =
    activeTab === 'agent'
      ? 'agent'
      : activeTab === 'chat'
        ? 'chat'
        : activeTab === 'studio'
          ? activeStudioTool === 'photo-studio'
            ? 'photo'
            : activeStudioTool === 'video-studio' || activeStudioTool === 'media-lab' || activeStudioTool === 'xml'
              ? 'video'
              : 'docs'
          : null;

  function handleSaveToKanban(
    title: string,
    content: string,
    source: KanbanCard['source'] = 'NI Chat',
    column: KanbanColumnId = 'ideas',
    priority: KanbanCard['priority'] = 'Normal',
  ) {
    const cleanTitle = title.trim().slice(0, 120) || 'Astra Deliverable';
    const card: KanbanCard = {
      id: `kanban-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: cleanTitle,
      content: content.trim(),
      column,
      projectId: activeProjectId,
      source,
      priority,
      roleScope: effectiveRole,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setKanbanCards((prev) => [card, ...prev]);
  }

  function handleToggleTheme() {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }

  function handleAuthenticated(nextSession: UserSession, nextToken: string | null) {
    manualSignedOutRef.current = false;
    clearGuestSession();
    const withReferral: UserSession = {
      ...nextSession,
      referralCode:
        nextSession.referralCode ||
        generateReferralCode(nextSession.email || nextSession.displayName),
    };
    saveSession(null);
    saveAuthToken(nextToken);
    setSession(withReferral);
    setAuthToken(nextToken);
    setPreviewRole(null);
    setActiveTab('home');
    maybeShowFirstVisitTour();
  }

  async function handleEnterGuestMode(): Promise<string | null> {
    manualSignedOutRef.current = false;
    let resolvedRemaining = guestSparksRemaining;
    try {
      const res = await fetch('/api/auth/guest', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Astra-Client-Id': getOrCreateClientId(),
          'X-Requested-With': 'AstraSeroOS',
        },
      });
      const data = await res.json();
      const persistedRemaining = loadGuestSession()?.remainingSparks ?? resolvedRemaining;
      resolvedRemaining = resolveRestoredGuestSparks(
        persistedRemaining,
        typeof data?.guestSparksRemaining === 'number' ? data.guestSparksRemaining : undefined,
      );
      saveGuestSparksRemaining(resolvedRemaining);
      saveGuestSession(resolvedRemaining);
      setGuestSparksRemaining(resolvedRemaining);

      if (resolvedRemaining <= 0) {
        return 'Your 3 Free Guest Sparks are complete. Please sign in with ENTER ASTRA, INITIATE ASTRA, or Continue with Google.';
      }
    } catch {
      if (resolvedRemaining <= 0) {
        return 'Your 3 Free Guest Sparks are complete. Please sign in to continue.';
      }
    }

    const clientId = getOrCreateClientId();
    const guestSession = buildGuestUserSession(clientId);
    saveGuestSession(resolvedRemaining);
    saveAuthToken(null);
    setSession(guestSession);
    setAuthToken(null);
    setPreviewRole(null);
    const fresh = createBlankThread('MEMBER', null, null);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setActiveTab('chat');
    maybeShowFirstVisitTour();
    return null;
  }

  function handleGuestUpgraded(newSession: UserSession, nextToken: string | null) {
    manualSignedOutRef.current = false;
    clearGuestSession();
    const withReferral: UserSession = {
      ...newSession,
      isGuest: false,
      referralCode:
        newSession.referralCode ||
        generateReferralCode(newSession.email || newSession.displayName),
    };
    // Preserve all existing guest threads seamlessly while keeping auth strictly server-backed!
    saveSession(null);
    saveAuthToken(nextToken);
    setSession(withReferral);
    setAuthToken(nextToken);
    setGuestUpgradeOpen(false);
    setGuestUpgradeReason(undefined);
  }

  function handleNewChat(coreId: string | null = null) {
    const fresh = createBlankThread(effectiveRole, coreId, activeProjectId);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setActiveTab('chat');
    setSparkOutputReady(false);
  }

  function handleStartChatWithPrompt(prompt: string, coreId?: string | null) {
    handleNewChat(coreId ?? null);
    if (prompt) {
      setDraftPrompt(prompt);
    }
  }

  function handleSelectThread(threadId: string) {
    setActiveThreadId(threadId);
    setActiveTab('chat');
    setSparkOutputReady(false);
  }

  function handleAddVaultItem(
    title: string,
    category: VaultCategory,
    content: string,
    tags: string[] = ['astra'],
  ) {
    setVault((prev) => [
      {
        id: `vault-${Date.now()}`,
        title,
        category,
        content,
        tags,
        roleScope: effectiveRole,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      ...prev,
    ]);
  }

  function handleAddSnippet(title: string, category: SnippetCategory, content: string) {
    setSnippets((prev) => [
      {
        id: `snip-${Date.now()}`,
        title,
        category,
        content,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
  }

  function handleConsumeSpark(serverRemaining?: number) {
    if (session?.isGuest) {
      setGuestSparksRemaining((prev) => {
        const nextRemaining = resolveSparkConsumption(
          prev,
          serverRemaining,
          GUEST_FREE_SPARKS,
        );
        saveGuestSparksRemaining(nextRemaining);
        saveGuestSession(nextRemaining);
        return nextRemaining;
      });
    } else {
      setSparkLedger((prev) => recordSparkUsage(prev, Date.now()));
    }
    setNowTick(Date.now());
  }

  function handleSaveLiveVoiceTranscript(
    turns: Array<{ role: 'user' | 'assistant'; content: string }>,
  ) {
    const firstUser = turns.find((t) => t.role === 'user')?.content || 'Live Voice Session';
    const newThread: ChatThread = {
      id: `chat-voice-${Date.now()}`,
      title: `Voice: ${firstUser.slice(0, 38)}`,
      roleScope: effectiveRole,
      projectId: activeProjectId,
      pinned: false,
      ghost: false,
      coreId: null,
      messages: turns.map((t, i) => ({
        id: `msg-lv-${Date.now()}-${i}`,
        role: t.role,
        content: t.content,
        createdAt: Date.now() + i,
        modelName: t.role === 'assistant' ? `${activeModel.name} · Live Voice` : undefined,
      })),
      updatedAt: Date.now(),
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newThread.id);
    setActiveTab('chat');
  }

  function buildSystemInstruction(
    core: AstraCore | null,
    clarifyMode: boolean,
    slashDirective?: string,
  ): string {
    const personalityMap: Record<AppSettings['personality'], string> = {
      executive: 'Adopt an executive, high-signal, decisive communication tone.',
      architect: 'Respond like a principal systems architect with concrete trade-offs and clean code.',
      creative: 'Write with vivid editorial craft, strong openings, and engaging rhythm.',
      socratic: 'Teach clearly from first principles using analogies and thoughtful checkpoints.',
    };

    const emojiRule =
      settings.emojiMood <= 15
        ? 'Use zero emojis.'
        : settings.emojiMood <= 50
          ? 'Use subtle emojis sparingly only when helpful.'
          : 'Feel free to use expressive emojis naturally.';

    const roleFacts = facts
      .filter((f) => f.roleScope === effectiveRole)
      .slice(0, 8)
      .map((f) => `- ${f.text}`)
      .join('\n');

    const neuralTwinDirective = buildNeuralTwinDirective(
      settings.neuralTwinEnabled,
      settings.neuralTwinSamples,
    );

    return [
      personalityMap[settings.personality],
      emojiRule,
      neuralTwinDirective,
      core ? `ACTIVE ASTRA CORE (@${core.handle} - ${core.name}): ${core.systemPrompt}` : '',
      clarifyMode
        ? 'CLARIFY MODE ACTIVE: If any requirement is ambiguous, begin with 2-3 pinpoint clarifying questions and then provide your best recommended answer.'
        : '',
      slashDirective ? `ACTIVE COMMAND PROTOCOL: ${slashDirective}` : '',
      roleFacts ? `PINNED WORKSPACE MEMORY & FACTS:\n${roleFacts}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  async function handleSendMessage(
    prompt: string,
    options: {
      attachments: ChatAttachment[];
      clarifyMode: boolean;
      slashDirective?: string;
      outputLanguageOverride?: string;
    },
  ) {
    // Enforce Guest 3-Spark Limit or Rolling 6-Hour Free Shield
    if (session?.isGuest && guestSparksRemaining <= 0) {
      setGuestUpgradeReason(
        `You've used all ${GUEST_FREE_SPARKS} Guest Free Sparks! Initiate your free Astra Sero account to unlock ${governance.freeSparkLimit} Free Sparks every 6 hours — your current guest conversation will stay saved.`,
      );
      setGuestUpgradeOpen(true);
      return;
    }

    const isPrivileged = session?.actualRole === 'ADMIN';
    if (!session?.isGuest && !isPrivileged && shieldStatus.remaining <= 0) {
      const targetThread = currentThread ?? ensureActiveThread(null);
      const limitMsg: ChatMessage = {
        id: `msg-limit-${Date.now()}`,
        role: 'assistant',
        content: `### 6-Hour Free Spark Shield Active\n\nYou have used all **${governance.freeSparkLimit} Free Sparks** in the current rolling 6-hour window (**${sparkResetText || 'Resets soon'}**).\n\n- **Unlimited Offline Tools:** Keep using **Astra Spark (100 Levels)**, **0-Token Prompt Studio**, **Snippets Vault**, and **Focus HUD** with zero limit.\n- **Need Higher Capacity?** Join the **Astra Pro / Ultra** priority waitlist from the Pro tab.`,
        createdAt: Date.now(),
        modelName: 'Astra Shield',
        isError: true,
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetThread.id
            ? { ...t, messages: [...t.messages, limitMsg], updatedAt: Date.now() }
            : t,
        ),
      );
      return;
    }

    const targetThread = currentThread ?? ensureActiveThread(null);
    const targetThreadId = targetThread.id;
    const core = cores.find((c) => c.id === targetThread.coreId) ?? null;

    const textAttachments = options.attachments.filter((a) => a.type !== 'image');
    const imageAttachments = options.attachments
      .filter((a) => a.type === 'image' && a.dataUrl && a.mimeType)
      .map((a) => ({
        name: a.name,
        mimeType: a.mimeType!,
        dataUrl: a.dataUrl!,
      }));

    const attachmentContext = textAttachments
      .map((a) => `[Attached ${a.type.toUpperCase()}: ${a.name}]\n${a.content}`)
      .join('\n\n');

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: Date.now(),
      attachments: options.attachments,
    };

    const updatedMessages = [...targetThread.messages, userMsg];
    const autoTitle =
      targetThread.messages.length === 0
        ? prompt.slice(0, 44) + (prompt.length > 44 ? '…' : '')
        : targetThread.title;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? { ...t, title: autoTitle, messages: updatedMessages, updatedAt: Date.now() }
          : t,
      ),
    );

    setIsGenerating(true);
    setElapsedLiveMs(0);
    setSparkOutputReady(false);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const apiMessages = updatedMessages.map((m, idx) => ({
      role: m.role,
      content:
        idx === updatedMessages.length - 1 && attachmentContext
          ? `${m.content}\n\n${attachmentContext}`
          : m.content,
    }));

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch('/api/ni/chat', {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          modelId: activeModel.id,
          messages: apiMessages,
          images: imageAttachments,
          isGuest: Boolean(session?.isGuest),
          outputLanguageOverride:
            options.outputLanguageOverride ||
            (polyglotLang !== 'Auto-Detect' ? polyglotLang : ''),
          systemInstruction: buildSystemInstruction(
            core,
            options.clarifyMode,
            options.slashDirective,
          ),
        }),
      });
      const data = await res.json();

      if (res.status === 401 && data.authRequired) {
        setSession(null);
        setAuthToken(null);
        return;
      }

      if (res.status === 429 && session?.isGuest) {
        setGuestSparksRemaining(0);
        setGuestUpgradeReason(
          data.error ||
            'Your 3 Free Guest Sparks are complete! Sign in with ENTER ASTRA, INITIATE ASTRA, or Google to keep going.',
        );
        setGuestUpgradeOpen(true);
      }

      const isReplyError = !(res.ok && data.ok);
      const assistantMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: !isReplyError
          ? data.text
          : data.error || 'Neural Intelligence could not complete this request.',
        createdAt: Date.now(),
        modelName: data.usedModelLabel || activeModel.name,
        routedVia: null,
        elapsedMs: data.elapsedMs ?? elapsedLiveMs,
        coreHandle: core?.handle ?? null,
        isError: isReplyError,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetThreadId
            ? { ...t, messages: [...t.messages, assistantMsg], updatedAt: Date.now() }
            : t,
        ),
      );

      if (res.ok && data.ok) {
        handleConsumeSpark(
          typeof data.remainingSparks === 'number' ? data.remainingSparks : undefined,
        );
      }
      if (activeTabRef.current === 'spark') {
        setSparkOutputReady(true);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const errMsg: ChatMessage = {
          id: `msg-err-${Date.now()}`,
          role: 'assistant',
          content:
            'Connection interrupted while reaching the Neural Intelligence server. Please try again.',
          createdAt: Date.now(),
          modelName: activeModel.name,
          elapsedMs: elapsedLiveMs,
          isError: true,
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: [...t.messages, errMsg], updatedAt: Date.now() }
              : t,
          ),
        );
      }
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  }

  function handleStopGenerating() {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
  }

  async function handleRunArena(
    prompt: string,
    options: {
      attachments: ChatAttachment[];
      clarifyMode: boolean;
      slashDirective?: string;
      outputLanguageOverride?: string;
    },
  ) {
    if (session?.isGuest && guestSparksRemaining <= 0) {
      setGuestUpgradeReason(
        `You've used all ${GUEST_FREE_SPARKS} Guest Free Sparks! Initiate your free Astra Sero account to continue using Astra Arena.`,
      );
      setGuestUpgradeOpen(true);
      return;
    }

    const isPrivileged = session?.actualRole === 'ADMIN';
    if (!session?.isGuest && !isPrivileged && shieldStatus.remaining <= 0) {
      return;
    }

    const targetThread = currentThread ?? ensureActiveThread(null);
    const targetThreadId = targetThread.id;
    const core = cores.find((c) => c.id === targetThread.coreId) ?? null;

    const textAttachments = options.attachments.filter((a) => a.type !== 'image');
    const imageAttachments = options.attachments
      .filter((a) => a.type === 'image' && a.dataUrl && a.mimeType)
      .map((a) => ({
        name: a.name,
        mimeType: a.mimeType!,
        dataUrl: a.dataUrl!,
      }));
    const attachmentContext = textAttachments
      .map((a) => `[Attached ${a.type.toUpperCase()}: ${a.name}]\n${a.content}`)
      .join('\n\n');

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: Date.now(),
      attachments: options.attachments,
    };

    const updatedMessages = [...targetThread.messages, userMsg];
    const autoTitle =
      targetThread.messages.length === 0
        ? `Arena: ${prompt.slice(0, 38)}${prompt.length > 38 ? '…' : ''}`
        : targetThread.title;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? { ...t, title: autoTitle, messages: updatedMessages, updatedAt: Date.now() }
          : t,
      ),
    );

    setArenaComparison(null);
    setIsGenerating(true);
    setElapsedLiveMs(0);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const apiMessages = updatedMessages.map((m, idx) => ({
      role: m.role,
      content:
        idx === updatedMessages.length - 1 && attachmentContext
          ? `${m.content}\n\n${attachmentContext}`
          : m.content,
    }));

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/ni/arena', {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          modelA: arenaModelA,
          modelB: arenaModelB,
          messages: apiMessages,
          images: imageAttachments,
          isGuest: Boolean(session?.isGuest),
          outputLanguageOverride:
            options.outputLanguageOverride ||
            (polyglotLang !== 'Auto-Detect' ? polyglotLang : ''),
          systemInstruction: buildSystemInstruction(
            core,
            options.clarifyMode,
            options.slashDirective,
          ),
        }),
      });
      const data = await res.json();
      if (res.status === 401 && data.authRequired) {
        setSession(null);
        setAuthToken(null);
        return;
      }
      if (res.ok && data.ok && data.sideA && data.sideB) {
        handleConsumeSpark(
          typeof data.remainingSparks === 'number' ? data.remainingSparks : undefined,
        );
        setArenaComparison({
          id: `arena-${Date.now()}`,
          prompt,
          createdAt: Date.now(),
          sideA: data.sideA,
          sideB: data.sideB,
          winner: null,
        });
        if (activeTabRef.current === 'spark') {
          setSparkOutputReady(true);
        }
      } else {
        const errMsg: ChatMessage = {
          id: `msg-arena-err-${Date.now()}`,
          role: 'assistant',
          content: data?.error || 'Astra Arena could not compare both engines right now.',
          createdAt: Date.now(),
          modelName: 'Astra Arena',
          isError: true,
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: [...t.messages, errMsg], updatedAt: Date.now() }
              : t,
          ),
        );
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const errMsg: ChatMessage = {
          id: `msg-arena-err-${Date.now()}`,
          role: 'assistant',
          content: 'Connection interrupted while running Astra Arena comparison.',
          createdAt: Date.now(),
          modelName: 'Astra Arena',
          isError: true,
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetThreadId
              ? { ...t, messages: [...t.messages, errMsg], updatedAt: Date.now() }
              : t,
          ),
        );
      }
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  }

  function handlePickArenaWinner(side: 'A' | 'B') {
    if (!arenaComparison) return;
    const chosen = side === 'A' ? arenaComparison.sideA : arenaComparison.sideB;
    const targetThread = currentThread ?? ensureActiveThread(null);
    const assistantMsg: ChatMessage = {
      id: `msg-arena-win-${Date.now()}`,
      role: 'assistant',
      content: chosen.text,
      createdAt: Date.now(),
      modelName: `${chosen.modelName} · Arena Winner`,
      routedVia: null,
      elapsedMs: chosen.elapsedMs,
    };
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThread.id
          ? { ...t, messages: [...t.messages, assistantMsg], updatedAt: Date.now() }
          : t,
      ),
    );
    setActiveModelId(chosen.modelId);
    setArenaComparison({ ...arenaComparison, winner: side });
  }

  function handleVerifyMessage(msg: ChatMessage) {
    handleSendMessage(
      `Verify and audit the accuracy, logic, and edge cases of your previous output:\n\n"${msg.content.slice(0, 1200)}"`,
      {
        attachments: [],
        clarifyMode: false,
        slashDirective:
          'Fact & Logic Audit: Highlight verified statements, potential caveats, and any corrections clearly.',
      },
    );
  }

  function handleBranchThread(upToMessageId: string) {
    if (!currentThread) return;
    const idx = currentThread.messages.findIndex((m) => m.id === upToMessageId);
    const slice = idx >= 0 ? currentThread.messages.slice(0, idx + 1) : currentThread.messages;
    const branched: ChatThread = {
      ...currentThread,
      id: `chat-branch-${Date.now()}`,
      title: `${currentThread.title} (Branch)`,
      pinned: false,
      messages: slice.map((m) => ({ ...m })),
      updatedAt: Date.now(),
    };
    setThreads((prev) => [branched, ...prev]);
    setActiveThreadId(branched.id);
  }

  async function handleSignOut() {
    manualSignedOutRef.current = true;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'AstraSeroOS' },
      });
    } catch {
      // ignore network error on sign out
    }
    await signOutFirebase();
    resetCloudSyncMemory();
    setCloudHydratedUid(null);
    clearGuestSession();
    saveSession(null);
    saveAuthToken(null);
    setSession(null);
    setAuthToken(null);
    setPreviewRole(null);
    setActiveTab('home');
  }

  function handleClearCache() {
    clearAstraCache(true);
    setThreads([]);
    setActiveThreadId(null);
    setFacts(loadPinnedFacts());
    setCores(loadCores());
    setVault(loadVault());
    setSnippets(loadSnippets());
    setSparkState(loadSparkState());
    setSparkLedger({ timestamps: [] });
    setLabHtml(DEFAULT_LAB_HTML);
  }

  if (legalRoute) {
    return (
      <LegalPage
        mode={legalRoute}
        onBackToApp={() => {
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/');
          }
          setLegalRoute(null);
        }}
      />
    );
  }

  if (authChecking) {
    return (
      <div className="relative min-h-screen w-full overflow-hidden bg-[var(--astra-bg)] astra-text-primary flex flex-col items-center justify-center px-4">
        <PwaColdBootOverlay disabled={skipBoot} />
        <div className="astra-aura-bg" aria-hidden="true" />
        <div className="relative z-10 font-mono text-xs tracking-[0.28em] astra-text-gold animate-pulse">
          VERIFYING ASTRA SESSION...
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <PwaColdBootOverlay disabled={skipBoot} />
        <OfflineIndicator />
        <BootAndAuth
          onAuthenticated={handleAuthenticated}
          onEnterGuestMode={handleEnterGuestMode}
          skipBoot={true}
        />
      </>
    );
  }

  const chatThreadToRender = currentThread ?? createBlankThread(effectiveRole, null, activeProjectId);
  const isFullScreenUtility =
    activeTab === 'settings' ||
    activeTab === 'upgrade' ||
    activeTab === 'spark' ||
    activeTab === 'live-voice' ||
    activeTab === 'focus-hud';

  return (
    <div className="relative min-h-screen w-full bg-[var(--astra-bg)] text-[var(--astra-text)] flex transition-colors duration-200">
      <PwaColdBootOverlay disabled={skipBoot} />
      <div className="astra-aura-bg" aria-hidden="true" />
      <OfflineIndicator />

      {/* Left Command Sidebar */}
      <CommandSidebar
        open={sidebarOpen}
        desktopCollapsed={desktopSidebarCollapsed}
        onClose={() => setSidebarOpen(false)}
        session={session}
        effectiveRole={effectiveRole}
        activeTab={activeTab}
        language={settings.appLanguage}
        freeSparks={shieldStatus.remaining}
        freeSparkLimit={governance.freeSparkLimit}
        sparkResetText={sparkResetText}
        guestSparksRemaining={guestSparksRemaining}
        onOpenGuestUpgrade={() => {
          setGuestUpgradeReason(undefined);
          setGuestUpgradeOpen(true);
        }}
        cores={cores}
        facts={facts}
        projects={projects}
        threads={threads}
        activeThreadId={currentThread?.id ?? null}
        activeProjectId={activeProjectId}
        onNavigate={handleNavigate}
        onNewChat={handleNewChat}
        onSelectThread={handleSelectThread}
        onTogglePinThread={(id) =>
          setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t)))
        }
        onRenameThread={(id, title) =>
          setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title } : t)))
        }
        onDeleteThread={(id) => {
          setThreads((prev) => prev.filter((t) => t.id !== id));
          if (activeThreadId === id) setActiveThreadId(null);
        }}
        onCreateProject={(name) => {
          const created: WorkspaceProject = {
            id: `proj-${Date.now()}`,
            name,
            roleScope: effectiveRole,
            createdAt: Date.now(),
          };
          setProjects((prev) => [...prev, created]);
          setActiveProjectId(created.id);
        }}
        onSelectProject={setActiveProjectId}
        onDeleteProject={(id) => {
          setProjects((prev) => prev.filter((p) => p.id !== id));
          if (activeProjectId === id) setActiveProjectId(null);
        }}
        onAddFact={(text) =>
          setFacts((prev) => [
            {
              id: `fact-${Date.now()}`,
              text,
              roleScope: effectiveRole,
              createdAt: Date.now(),
            },
            ...prev,
          ])
        }
        onDeleteFact={(id) => setFacts((prev) => prev.filter((f) => f.id !== id))}
        onOpenNewCore={() => {
          setOpenCoreCreatorOnNav(true);
          handleNavigate('cores');
        }}
        customAgents={customAgents}
        onLaunchCustomAgent={(agentId) => {
          setSelectedCustomAgentId(agentId);
          handleNavigate('agent');
        }}
      />

      {/* Main Content Workspace */}
      <div
        className={
          activeTab === 'chat'
            ? 'relative z-10 flex-1 min-w-0 flex flex-col h-[100dvh] overflow-hidden'
            : 'relative z-10 flex-1 min-w-0 flex flex-col min-h-screen'
        }
      >
        {!isFullScreenUtility && (
          <>
            <TopBar
              activeModel={activeModel}
              activeTab={activeTab}
              theme={settings.theme}
              isGuest={Boolean(session.isGuest)}
              polyglotLanguage={polyglotLang}
              onOpenPolyglot={() => setPolyglotSheetOpen(true)}
              onToggleTheme={handleToggleTheme}
              onOpenSidebar={() => {
                if (window.innerWidth >= 1024) {
                  setDesktopSidebarCollapsed((v) => !v);
                } else {
                  setSidebarOpen(true);
                }
              }}
              onOpenModelDrawer={() => setModelDrawerOpen(true)}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
              onOpenGuestUpgrade={() => {
                setGuestUpgradeReason(undefined);
                setGuestUpgradeOpen(true);
              }}
              onNavigate={handleNavigate}
              sparkHasOutputReady={sparkOutputReady}
            />
            <WorkspaceModeBar
              activeMode={activeWorkspaceMode}
              onSelectMode={handleSelectWorkspaceMode}
            />
          </>
        )}

        <main
          className={
            activeTab === 'chat'
              ? 'flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden'
              : 'flex-1 min-w-0'
          }
        >
          <div
            key={activeTab}
            className={
              activeTab === 'chat'
                ? 'astra-view-fade flex-1 min-h-0 flex flex-col overflow-hidden'
                : 'astra-view-fade'
            }
          >
          {activeTab === 'home' && (
            <HomeView
              effectiveRole={effectiveRole}
              displayName={session.displayName}
              cores={cores}
              threads={threads}
              sparkState={sparkState}
              vaultCount={vault.length}
              polyglotLanguage={polyglotLang}
              onOpenPolyglot={() => setPolyglotSheetOpen(true)}
              onOpenVoiceOverlay={() => setVoiceOverlayOpen(true)}
              onNavigate={handleNavigate}
              onOpenStudioTool={handleOpenStudioTool}
              onOpenWaitlist={setWaitlistTarget}
              onStartChatWithPrompt={handleStartChatWithPrompt}
              onSelectThread={handleSelectThread}
            />
          )}

          {activeTab === 'agent' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Agent Forge" />}>
              <AgentForgeView
                activeModel={activeModel}
                effectiveRole={effectiveRole}
                isAdmin={session.actualRole === 'ADMIN'}
                isGuest={Boolean(session.isGuest)}
                authToken={authToken}
                freeSparksRemaining={session.isGuest ? guestSparksRemaining : shieldStatus.remaining}
                freeSparkLimit={session.isGuest ? GUEST_FREE_SPARKS : governance.freeSparkLimit}
                customAgents={customAgents}
                selectedCustomAgentId={selectedCustomAgentId}
                onAddCustomAgent={(agent) => setCustomAgents((prev) => [agent, ...prev])}
                onDeleteCustomAgent={(id) =>
                  setCustomAgents((prev) => prev.filter((a) => a.id !== id))
                }
                onOpenInAstraLab={(html) => {
                  setLabHtml(html);
                  handleOpenStudioTool('lab');
                }}
                onSaveToKanban={(title, content, src = 'Agent Forge') =>
                  handleSaveToKanban(title, content, src, 'ideas', 'Normal')
                }
                onSparkConsumed={handleConsumeSpark}
                onOpenModelDrawer={() => setModelDrawerOpen(true)}
                onLimitBlocked={() => {
                  if (session.isGuest) {
                    setGuestUpgradeReason(
                      'Guest Free Sparks reached! Initiate your Astra account to keep running Autonomous Agents.',
                    );
                    setGuestUpgradeOpen(true);
                  } else {
                    handleNavigate('upgrade');
                  }
                }}
              />
            </Suspense>
          )}

          {activeTab === 'projects' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Kanban Board" />}>
              <ProjectsKanbanView
                effectiveRole={effectiveRole}
                projects={projects}
                activeProjectId={activeProjectId}
                onSelectProject={setActiveProjectId}
                onCreateProject={(name) => {
                  const created: WorkspaceProject = {
                    id: `proj-${Date.now()}`,
                    name,
                    roleScope: effectiveRole,
                    createdAt: Date.now(),
                  };
                  setProjects((prev) => [...prev, created]);
                  setActiveProjectId(created.id);
                }}
                cards={kanbanCards}
                onAddCard={(title, content, column, source = 'Manual', priority = 'Normal') =>
                  handleSaveToKanban(title, content, source, column, priority)
                }
                onMoveCard={(cardId, nextCol) =>
                  setKanbanCards((prev) =>
                    prev.map((c) =>
                      c.id === cardId ? { ...c, column: nextCol, updatedAt: Date.now() } : c,
                    ),
                  )
                }
                onDeleteCard={(cardId) =>
                  setKanbanCards((prev) => prev.filter((c) => c.id !== cardId))
                }
              />
            </Suspense>
          )}

          {activeTab === 'chat' && (
            <NIChatView
              thread={chatThreadToRender}
              activeModel={activeModel}
              effectiveRole={effectiveRole}
              cores={cores}
              settings={settings}
              isGenerating={isGenerating}
              elapsedLiveMs={elapsedLiveMs}
              isGuest={Boolean(session.isGuest)}
              guestSparksRemaining={guestSparksRemaining}
              freeSparksRemaining={shieldStatus.remaining}
              freeSparkLimit={governance.freeSparkLimit}
              sparkResetText={sparkResetText}
              onOpenGuestUpgrade={() => {
                setGuestUpgradeReason(undefined);
                setGuestUpgradeOpen(true);
              }}
              onSendMessage={handleSendMessage}
              onStopGenerating={handleStopGenerating}
              onToggleGhost={() => {
                const target = currentThread ?? ensureActiveThread(null);
                setThreads((prev) =>
                  prev.map((t) => (t.id === target.id ? { ...t, ghost: !t.ghost } : t)),
                );
              }}
              onSetCore={(coreId) => {
                const target = currentThread ?? ensureActiveThread(coreId);
                setThreads((prev) =>
                  prev.map((t) => (t.id === target.id ? { ...t, coreId } : t)),
                );
              }}
              onPinFact={(text, sourceChatId) =>
                setFacts((prev) => [
                  {
                    id: `fact-${Date.now()}`,
                    text,
                    sourceChatId,
                    roleScope: effectiveRole,
                    createdAt: Date.now(),
                  },
                  ...prev,
                ])
              }
              onSaveToVault={(title, category, content) =>
                handleAddVaultItem(title, category, content, ['ni-chat'])
              }
              onCreateDrop={setDropPayload}
              onBranchThread={handleBranchThread}
              onUpdateMessageChecklist={(messageId, checklist) => {
                if (!currentThread) return;
                setThreads((prev) =>
                  prev.map((t) =>
                    t.id === currentThread.id
                      ? {
                          ...t,
                          messages: t.messages.map((m) =>
                            m.id === messageId ? { ...m, checklist } : m,
                          ),
                        }
                      : t,
                  ),
                );
              }}
              onVerifyMessage={handleVerifyMessage}
              onOpenSparkWhileGenerating={() => handleNavigate('spark')}
              authToken={authToken}
              draftPrompt={draftPrompt}
              onClearDraftPrompt={() => setDraftPrompt('')}
              arenaMode={arenaMode}
              onToggleArenaMode={() => {
                setArenaMode((v) => !v);
                setArenaComparison(null);
              }}
              arenaModelA={arenaModelA}
              arenaModelB={arenaModelB}
              onChangeArenaModels={(a, b) => {
                setArenaModelA(normalizeAstraModelId(a));
                setArenaModelB(normalizeAstraModelId(b));
              }}
              arenaComparison={arenaComparison}
              onRunArena={handleRunArena}
              onPickArenaWinner={handlePickArenaWinner}
              onSaveToKanban={(title, content, src = 'NI Chat') =>
                handleSaveToKanban(title, content, src, 'ideas', 'Normal')
              }
              onOpenStudioTool={(tool, options) => {
                setStudioLaunchPayload({
                  subTab: options?.subTab,
                  prompt: options?.prompt,
                  nonce: Date.now(),
                });
                handleOpenStudioTool(tool);
              }}
              onOpenAgentMode={() => handleNavigate('agent')}
              globalPolyglotLang={polyglotLang}
              onOpenGlobalPolyglot={() => setPolyglotSheetOpen(true)}
              onOpenVoiceOverlay={() => setVoiceOverlayOpen(true)}
              onRunHtmlInLab={(html) => {
                setLabHtml(html);
                handleOpenStudioTool('lab');
              }}
            />
          )}

          {activeTab === 'cores' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Astra Cores" />}>
              <CoresView
                cores={cores}
                onLaunchCore={(coreId) => handleNewChat(coreId)}
                onTogglePinCore={(coreId) =>
                  setCores((prev) =>
                    prev.map((c) => (c.id === coreId ? { ...c, pinned: !c.pinned } : c)),
                  )
                }
                onAddCore={(core) => setCores((prev) => [core, ...prev])}
                onDeleteCore={(coreId) => setCores((prev) => prev.filter((c) => c.id !== coreId))}
                onStartCoreViaChat={() =>
                  handleStartChatWithPrompt(
                    'Help me design a new custom Astra Core. Ask me 3 crisp questions about its role, tone, and output rules, then produce a portable .astra JSON config.',
                  )
                }
                initialOpenCreator={openCoreCreatorOnNav}
                onCreatorHandled={() => setOpenCoreCreatorOnNav(false)}
              />
            </Suspense>
          )}

          {activeTab === 'studio' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Astra Studio" />}>
              <StudioView
                activeModel={activeModel}
                isGuest={Boolean(session.isGuest)}
                guestSparksRemaining={guestSparksRemaining}
                authToken={authToken}
                labHtml={labHtml}
                onChangeLabHtml={setLabHtml}
                waitlistIds={waitlistIds}
                onOpenWaitlist={setWaitlistTarget}
                snippets={snippets}
                onAddSnippet={handleAddSnippet}
                onDeleteSnippet={(id) => setSnippets((prev) => prev.filter((s) => s.id !== id))}
                onSendPromptToChat={(prompt) => handleStartChatWithPrompt(prompt)}
                onSparkConsumed={handleConsumeSpark}
                onLimitBlocked={() => {
                  if (session.isGuest) {
                    setGuestUpgradeReason(
                      'Guest Free Sparks reached! Initiate your Astra account to keep using Studio tools and save your history.',
                    );
                    setGuestUpgradeOpen(true);
                  } else {
                    handleNavigate('upgrade');
                  }
                }}
                onSaveToVault={handleAddVaultItem}
                onCreateDrop={setDropPayload}
                initialTool={studioInitialTool}
                onInitialToolHandled={() => setStudioInitialTool(undefined)}
                launchPayload={studioLaunchPayload}
                onLaunchPayloadHandled={() => setStudioLaunchPayload(null)}
                onActiveToolChange={setActiveStudioTool}
              />
            </Suspense>
          )}

          {activeTab === 'vault' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Vault" />}>
              <VaultView
                effectiveRole={effectiveRole}
                items={vault}
                onAddItem={handleAddVaultItem}
                onDeleteItem={(id) => setVault((prev) => prev.filter((v) => v.id !== id))}
                onCreateDrop={setDropPayload}
              />
            </Suspense>
          )}

          {activeTab === 'spark' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Astra Spark Arcade" />}>
              <AstraSparkView
                sparkState={sparkState}
                onUpdateSparkState={setSparkState}
                onCreateDrop={setDropPayload}
                onBack={() => setActiveTab(previousTab)}
                outputReadyBanner={sparkOutputReady}
                onTapOutputReady={() => {
                  setSparkOutputReady(false);
                  setActiveTab('chat');
                }}
                isGeneratingInBg={isGenerating}
                elapsedLiveMs={elapsedLiveMs}
              />
            </Suspense>
          )}

          {activeTab === 'live-voice' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Astra Live Voice" />}>
              <AstraLiveVoiceView
                activeModel={activeModel}
                settings={settings}
                onExit={() => setActiveTab(previousTab)}
                onSaveTranscript={handleSaveLiveVoiceTranscript}
              />
            </Suspense>
          )}

          {activeTab === 'focus-hud' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Focus HUD" />}>
              <FocusHudView
                activeModel={activeModel}
                onExit={() => setActiveTab(previousTab)}
              />
            </Suspense>
          )}

          {activeTab === 'upgrade' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Astra Pro" />}>
              <UpgradeView
                waitlistIds={waitlistIds}
                governance={governance}
                onOpenWaitlist={setWaitlistTarget}
                onBack={() => setActiveTab(previousTab)}
              />
            </Suspense>
          )}

          {activeTab === 'settings' && (
            <Suspense fallback={<AstraModuleFallback label="Loading Settings & Command OS" />}>
              <SettingsView
                session={session}
                effectiveRole={effectiveRole}
                authToken={authToken}
                governance={governance}
                onChangePreviewRole={(nextRole) => {
                  setPreviewRole(nextRole);
                  setActiveProjectId(null);
                }}
                onGovernanceUpdated={(next) => {
                  setGovernance(next);
                  saveGovernanceCache(next);
                }}
                onTokenRefreshed={(token) => {
                  saveAuthToken(token);
                  setAuthToken(token);
                }}
                settings={settings}
                onChangeSettings={setSettings}
                onCreateDrop={setDropPayload}
                onClearCache={handleClearCache}
                onSignOut={handleSignOut}
                onBack={() => setActiveTab(previousTab)}
                pinConfig={pinConfig}
                onEnablePin={async (pin) => {
                  const cfg = await enablePinLock(pin);
                  setPinConfig(cfg);
                }}
                onDisablePin={() => {
                  disablePinLock();
                  setPinConfig(null);
                  setPinLocked(false);
                }}
                onLockNow={() => setPinLocked(true)}
              />
            </Suspense>
          )}
          </div>
        </main>

        {/* Floating Liquid Glass Mobile Bottom Dock */}
        <MobileDock
          effectiveRole={effectiveRole}
          activeTab={activeTab}
          onNavigate={handleNavigate}
        />
      </div>

      {/* Model Switcher Drawer (Stay-in-Place: selecting Model or Arena stays on current page) */}
      <ModelDrawer
        open={modelDrawerOpen}
        onClose={() => setModelDrawerOpen(false)}
        activeModelId={activeModel.id}
        onSelectModel={(id) => {
          setArenaMode(false);
          setActiveModelId(id);
        }}
        arenaActive={arenaMode}
        onLaunchArena={() => {
          setArenaMode((v) => !v);
        }}
        waitlistIds={waitlistIds}
        onOpenWaitlist={(target) => {
          setModelDrawerOpen(false);
          setWaitlistTarget(target);
        }}
      />

      {/* Global Command Palette (Ctrl/Cmd + K) */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        effectiveRole={effectiveRole}
        theme={settings.theme}
        threads={threads}
        cores={cores}
        onNavigate={handleNavigate}
        onOpenStudioTool={handleOpenStudioTool}
        onSelectThread={handleSelectThread}
        onLaunchCore={(coreId) => handleNewChat(coreId)}
        onNewChat={() => handleNewChat(null)}
        onToggleTheme={handleToggleTheme}
      />

      {/* First-Visit 3-Slide Interactive Tour */}
      <OnboardingTourModal
        open={tourOpen}
        onFinish={() => {
          saveTourSeen(true);
          setTourOpen(false);
        }}
        onTryFeature={(action) => {
          saveTourSeen(true);
          setTourOpen(false);
          if (action === 'cores') {
            handleStartChatWithPrompt('@');
          } else if (action === 'slash') {
            handleStartChatWithPrompt('/blueprint ');
          } else {
            handleNavigate('chat');
          }
        }}
      />

      {/* Real Persistent Waitlist Modal */}
      <WaitlistModal
        target={waitlistTarget}
        defaultEmail={session.email}
        defaultName={session.displayName}
        onClose={() => setWaitlistTarget(null)}
        onConfirmed={(targetId) => {
          setWaitlistIds((prev) => (prev.includes(targetId) ? prev : [...prev, targetId]));
        }}
      />

      {/* Seamless Guest-to-Member Account Upgrade Modal */}
      <GuestUpgradeModal
        open={guestUpgradeOpen}
        reason={guestUpgradeReason}
        onClose={() => setGuestUpgradeOpen(false)}
        onUpgraded={handleGuestUpgraded}
      />

      {/* Astra Drop Share Card Studio Modal */}
      <AstraDropModal payload={dropPayload} onClose={() => setDropPayload(null)} />

      {/* Dec 8 Drop — What's New Modal (Shown Once per Browser via localStorage) */}
      <Dec8DropModal
        open={dec8DropOpen}
        onExplore={() => {
          markDec8DropSeen();
          setDec8DropOpen(false);
        }}
      />

      {/* Global All-India Polyglot Bottom Sheet (stays on current page) */}
      {polyglotSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Global All-India Polyglot selector"
          onClick={() => setPolyglotSheetOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              polyglotTouchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = polyglotTouchStartYRef.current;
              const endY = e.changedTouches[0]?.clientY ?? null;
              if (startY !== null && endY !== null && endY - startY > 60) {
                setPolyglotSheetOpen(false);
              }
              polyglotTouchStartYRef.current = null;
            }}
            className="liquid-glass-elevated w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] p-5 space-y-4"
          >
            <div className="sm:hidden mx-auto w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 astra-text-gold" />
                <div>
                  <h3 className="font-display text-sm font-semibold astra-text-primary">
                    All-India Polyglot Language
                  </h3>
                  <p className="text-[11px] astra-text-muted">
                    Applies instantly across NI Chat, Agent Mode &amp; Translations
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPolyglotSheetOpen(false)}
                aria-label="Close Polyglot selector"
                className="h-8 w-8 rounded-xl bg-black/[0.05] dark:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {INDIA_LANGUAGES.map((lang) => {
                const selected = polyglotLang === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      setPolyglotLang(lang);
                      setPolyglotSheetOpen(false);
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                      selected
                        ? 'btn-metallic-gold border-transparent'
                        : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 astra-text-primary hover:border-[#E8B84B]/45'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Voice Overlay (Home / NI Chat mic waveform trigger) */}
      {voiceOverlayOpen && (
        <Suspense fallback={<AstraModuleFallback label="Starting Live Voice" />}>
          <AstraLiveVoiceView
            isOverlay
            activeModel={activeModel}
            settings={settings}
            onExit={() => setVoiceOverlayOpen(false)}
            onSaveTranscript={(turns) => {
              setVoiceOverlayOpen(false);
              handleSaveLiveVoiceTranscript(turns);
            }}
          />
        </Suspense>
      )}

      {/* Optional 4-Digit Privacy PIN Lock Overlay (OFF by default) */}
      {pinLocked && pinConfig?.enabled && (
        <PinLockOverlay config={pinConfig} onUnlock={() => setPinLocked(false)} />
      )}
    </div>
  );
}
