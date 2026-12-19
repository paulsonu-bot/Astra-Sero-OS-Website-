import { DEFAULT_SETTINGS, OFFICIAL_CORES, SEED_VAULT_ITEMS } from './constants';
import { GUEST_FREE_SPARKS, generateReferralCode, pruneSparkLedger } from './sparksShield';
import type {
  AppSettings,
  AstraCore,
  ChatThread,
  CustomAgentConfig,
  GovernanceConfig,
  KanbanCard,
  PinnedFact,
  SnippetItem,
  SparkLedger,
  SparkSaveState,
  UserRole,
  UserSession,
  VaultItem,
  WorkspaceProject,
} from './types';

const KEYS = {
  session: 'astra_sero_session_v1',
  threads: 'astra_sero_threads_v1',
  projects: 'astra_sero_projects_v1',
  facts: 'astra_sero_facts_v1',
  cores: 'astra_sero_cores_v1',
  vault: 'astra_sero_vault_v1',
  settings: 'astra_sero_settings_v1',
  spark: 'astra_sero_spark_v1',
  waitlist: 'astra_sero_waitlist_v1',
  sparkLedger: 'astra_sero_spark_ledger_v2',
  guestSparks: 'astra_sero_guest_sparks_v2',
  tourSeen: 'astra_sero_tour_seen_v2',
  snippets: 'astra_sero_snippets_v2',
  governance: 'astra_sero_governance_v2',
  activeModel: 'astra_sero_active_model_v1',
  labHtml: 'astra_sero_lab_html_v1',
  clientId: 'astra_sero_client_id_v2',
  customAgents: 'astra_sero_custom_agents_v35',
  kanbanCards: 'astra_sero_kanban_cards_v35',
} as const;

export const SEED_SNIPPETS: SnippetItem[] = [
  {
    id: 'snip-1',
    title: 'Creator Launch Hashtags',
    category: 'Hashtags',
    content: '#AstraSero #NeuralIntelligence #CreatorOS #BuildInPublic #DeepWork #IndiaTech',
    createdAt: 1735689600000,
  },
  {
    id: 'snip-2',
    title: 'Executive LinkedIn Bio',
    category: 'Bios',
    content: 'Building next-generation Neural Intelligence systems & creator tools. Focused on speed, clarity, and timeless craft.',
    createdAt: 1735689601000,
  },
  {
    id: 'snip-3',
    title: 'Clean Email Signature',
    category: 'Signatures',
    content: 'Best regards,\nCommander · Astra Sero OS\nPowered by Neural Intelligence',
    createdAt: 1735689602000,
  },
  {
    id: 'snip-4',
    title: 'TypeScript Safe JSON Parse',
    category: 'Code',
    content: 'export function safeJson<T>(raw: string, fallback: T): T {\n  try { return JSON.parse(raw) as T; } catch { return fallback; }\n}',
    createdAt: 1735689603000,
  },
];

export const DEFAULT_GOVERNANCE: GovernanceConfig = {
  freeSparkLimit: 30,
  proPriceInr: 199,
  ultraPriceInr: 499,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function getOrCreateClientId(): string {
  const existing = safeRead<string>(KEYS.clientId, '');
  if (existing) return existing;
  const fresh = `astra-c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  safeWrite(KEYS.clientId, fresh);
  return fresh;
}

export const ASTRA_AUTH_TOKEN_KEY = 'astra_auth_token';

export function loadAuthToken(): string | null {
  try {
    const raw = localStorage.getItem(ASTRA_AUTH_TOKEN_KEY);
    if (!raw || !raw.trim()) return null;
    return raw.trim();
  } catch {
    return null;
  }
}

export function saveAuthToken(token: string | null): void {
  try {
    if (!token || !token.trim()) {
      localStorage.removeItem(ASTRA_AUTH_TOKEN_KEY);
    } else {
      localStorage.setItem(ASTRA_AUTH_TOKEN_KEY, token.trim());
    }
  } catch {
    // ignore storage access errors
  }
}

export function loadSession(): UserSession | null {
  return safeRead<UserSession | null>(KEYS.session, null);
}

export function saveSession(session: UserSession | null): void {
  if (!session) {
    localStorage.removeItem(KEYS.session);
  } else {
    safeWrite(KEYS.session, session);
  }
}

export const ASTRA_GUEST_SESSION_KEY = 'astra_guest_session';

export interface PersistedGuestSession {
  active: boolean;
  remainingSparks: number;
  updatedAt: number;
}

export function loadGuestSession(): PersistedGuestSession | null {
  try {
    const raw = localStorage.getItem(ASTRA_GUEST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedGuestSession>;
    if (!parsed || parsed.active !== true) return null;
    const remainingSparks =
      typeof parsed.remainingSparks === 'number' && Number.isFinite(parsed.remainingSparks)
        ? Math.max(0, Math.min(GUEST_FREE_SPARKS, Math.round(parsed.remainingSparks)))
        : GUEST_FREE_SPARKS;
    return {
      active: true,
      remainingSparks,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveGuestSession(remainingSparks: number): void {
  const clamped = Math.max(0, Math.min(GUEST_FREE_SPARKS, Math.round(remainingSparks)));
  safeWrite(ASTRA_GUEST_SESSION_KEY, {
    active: true,
    remainingSparks: clamped,
    updatedAt: Date.now(),
  } satisfies PersistedGuestSession);
}

export function clearGuestSession(): void {
  try {
    localStorage.removeItem(ASTRA_GUEST_SESSION_KEY);
  } catch {
    // ignore storage access errors
  }
}

export function buildGuestUserSession(clientId: string): UserSession {
  return {
    email: 'guest@astrasero.local',
    displayName: 'Guest Explorer',
    role: 'MEMBER',
    actualRole: 'MEMBER',
    signedInAt: Date.now(),
    isGuest: true,
    referralCode: generateReferralCode(clientId),
  };
}

export function loadThreads(): ChatThread[] {
  return safeRead<ChatThread[]>(KEYS.threads, []);
}

export function saveThreads(threads: ChatThread[]): void {
  safeWrite(
    KEYS.threads,
    threads.filter((t) => !t.ghost),
  );
}

export function loadProjects(): WorkspaceProject[] {
  const existing = safeRead<WorkspaceProject[]>(KEYS.projects, []);
  if (existing.length > 0) return existing;
  return [
    { id: 'proj-admin-os', name: 'Astra Sero Flagship', roleScope: 'ADMIN', createdAt: Date.now() - 86400000 },
    { id: 'proj-admin-engine', name: 'NI Engine Benchmarks', roleScope: 'ADMIN', createdAt: Date.now() - 86400000 },
    { id: 'proj-member-studio', name: 'Creator Launchpad', roleScope: 'MEMBER', createdAt: Date.now() - 86400000 },
  ];
}

export function saveProjects(projects: WorkspaceProject[]): void {
  safeWrite(KEYS.projects, projects);
}

export function loadPinnedFacts(): PinnedFact[] {
  const existing = safeRead<PinnedFact[]>(KEYS.facts, []);
  if (existing.length > 0) return existing;
  return [
    {
      id: 'fact-seed-1',
      text: 'Always use Neural Intelligence (NI) terminology across every product deliverable.',
      roleScope: 'ADMIN',
      createdAt: Date.now() - 3600000,
    },
  ];
}

export function savePinnedFacts(facts: PinnedFact[]): void {
  safeWrite(KEYS.facts, facts);
}

export function loadCores(): AstraCore[] {
  const stored = safeRead<AstraCore[]>(KEYS.cores, []);
  if (stored.length === 0) return OFFICIAL_CORES;
  const storedIds = new Set(stored.map((c) => c.id));
  const missingOfficial = OFFICIAL_CORES.filter((c) => !storedIds.has(c.id));
  return [...stored, ...missingOfficial];
}

export function saveCores(cores: AstraCore[]): void {
  safeWrite(KEYS.cores, cores);
}

export function loadVault(): VaultItem[] {
  return safeRead<VaultItem[]>(KEYS.vault, SEED_VAULT_ITEMS);
}

export function saveVault(items: VaultItem[]): void {
  safeWrite(KEYS.vault, items);
}

export function loadSnippets(): SnippetItem[] {
  return safeRead<SnippetItem[]>(KEYS.snippets, SEED_SNIPPETS);
}

export function saveSnippets(items: SnippetItem[]): void {
  safeWrite(KEYS.snippets, items);
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...safeRead<Partial<AppSettings>>(KEYS.settings, {}) };
}

export function saveSettings(settings: AppSettings): void {
  safeWrite(KEYS.settings, settings);
}

export const DEFAULT_SPARK_STATE: SparkSaveState = {
  mirrorShiftLevel: 1,
  ruleBreakerLevel: 1,
  gravityFlipLevel: 1,
  cipherLockLevel: 1,
  shadowPathLevel: 1,
  colorParadoxLevel: 1,
  signalSplitLevel: 1,
  zeroSumGridLevel: 1,
  timeEchoLevel: 1,
  patternForgeLevel: 1,
  orbitalSyncLevel: 1,
  hexaChainLevel: 1,
  prismRicochetLevel: 1,
  circuitSurgeLevel: 1,
  mentalRiftLevel: 1,
  quantumSplitLevel: 1,
  nodeHackLevel: 1,
  chronoSliceLevel: 1,
  fluxBalanceLevel: 1,
  echoChordLevel: 1,
  vortexEscapeLevel: 1,
  logicGateLevel: 1,
  glyphShiftLevel: 1,
  pulseDodgeLevel: 1,
  chessBlitzLevel: 1,
  hardcoreMode: false,
  totalSolved: 0,
  lastActiveGame: 'mirror',
};

export function loadSparkState(): SparkSaveState {
  const saved = safeRead<Partial<SparkSaveState>>(KEYS.spark, {});
  return {
    ...DEFAULT_SPARK_STATE,
    ...saved,
  };
}

export function saveSparkState(state: SparkSaveState): void {
  safeWrite(KEYS.spark, state);
}

export function loadWaitlist(): string[] {
  return safeRead<string[]>(KEYS.waitlist, []);
}

export function saveWaitlist(ids: string[]): void {
  safeWrite(KEYS.waitlist, ids);
}

export function loadSparkLedger(): SparkLedger {
  const raw = safeRead<SparkLedger>(KEYS.sparkLedger, { timestamps: [] });
  return pruneSparkLedger(raw);
}

export function saveSparkLedger(ledger: SparkLedger): void {
  safeWrite(KEYS.sparkLedger, pruneSparkLedger(ledger));
}

export function loadGuestSparksRemaining(): number {
  return safeRead<number>(KEYS.guestSparks, GUEST_FREE_SPARKS);
}

export function saveGuestSparksRemaining(count: number): void {
  safeWrite(KEYS.guestSparks, Math.max(0, Math.min(GUEST_FREE_SPARKS, count)));
}

export function loadTourSeen(): boolean {
  return safeRead<boolean>(KEYS.tourSeen, false);
}

export function saveTourSeen(seen: boolean): void {
  safeWrite(KEYS.tourSeen, seen);
}

export function loadGovernanceCache(): GovernanceConfig {
  return { ...DEFAULT_GOVERNANCE, ...safeRead<Partial<GovernanceConfig>>(KEYS.governance, {}) };
}

export function saveGovernanceCache(config: GovernanceConfig): void {
  safeWrite(KEYS.governance, config);
}

export function loadActiveModel(): string {
  const saved = safeRead<string>(KEYS.activeModel, 'gemini-4-hydrogen');
  switch (saved) {
    case 'gemini-4-neon':
      return 'gemini-4-neon';
    case 'gemini-4-carbon':
    case 'gemini-4-argon':
    case 'astra-pro':
    case 'deepseek-r1':
      return 'gemini-4-carbon';
    case 'gemini-2.5-flash':
    case 'gemini-3.8-flash':
    case 'gemini-3.5-flash-lite':
    case 'gemini-2.5-flash-lite':
    case 'astra-lite':
      return 'gemini-2.5-flash';
    case 'gemini-2.5-pro':
      return 'gemini-2.5-pro';
    case 'astra-turbo':
    case 'deepseek-v3':
      return 'astra-turbo';
    case 'astra-fusion':
      return 'astra-fusion';
    case 'gemini-4-hydrogen':
    case 'astra-flash':
    default:
      return 'gemini-4-hydrogen';
  }
}

export function saveActiveModel(modelId: string): void {
  safeWrite(KEYS.activeModel, modelId);
}

export function loadCustomAgents(): CustomAgentConfig[] {
  return safeRead<CustomAgentConfig[]>(KEYS.customAgents, []);
}

export function saveCustomAgents(agents: CustomAgentConfig[]): void {
  safeWrite(KEYS.customAgents, agents);
}

export const SEED_KANBAN_CARDS: KanbanCard[] = [
  {
    id: 'kanban-seed-1',
    title: 'Launch Hero Landing Page in Astra Forge',
    content: 'Use the Web & App Builder Agent to generate a responsive luxury product page and export the .ZIP bundle.',
    column: 'ideas',
    projectId: null,
    source: 'Manual',
    priority: 'High',
    roleScope: 'ADMIN',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
  },
  {
    id: 'kanban-seed-2',
    title: 'Morning YouTube Storyboard + Reel Pack',
    content: 'Generate viral hooks, 4 storyboard frames, and export CapCut + Alight Motion blueprints.',
    column: 'in-progress',
    projectId: null,
    source: 'Agent Forge',
    priority: 'Normal',
    roleScope: 'ADMIN',
    createdAt: 1735689601000,
    updatedAt: 1735689601000,
  },
  {
    id: 'kanban-seed-3',
    title: 'Welcome to Astra Kanban Board',
    content: 'Click + Save to Kanban on any NI Chat or Agent Forge output to move ideas smoothly from Ideas -> In Progress -> Done.',
    column: 'ideas',
    projectId: null,
    source: 'Manual',
    priority: 'Normal',
    roleScope: 'MEMBER',
    createdAt: 1735689602000,
    updatedAt: 1735689602000,
  },
];

export function loadKanbanCards(): KanbanCard[] {
  return safeRead<KanbanCard[]>(KEYS.kanbanCards, SEED_KANBAN_CARDS);
}

export function saveKanbanCards(cards: KanbanCard[]): void {
  safeWrite(KEYS.kanbanCards, cards);
}

export function loadLabHtml(fallback: string): string {
  return safeRead<string>(KEYS.labHtml, fallback);
}

export function saveLabHtml(html: string): void {
  safeWrite(KEYS.labHtml, html);
}

export function clearAstraCache(preserveSession: boolean): void {
  const currentSession = preserveSession ? loadSession() : null;
  const currentToken = preserveSession ? loadAuthToken() : null;
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  if (!preserveSession) {
    localStorage.removeItem(ASTRA_AUTH_TOKEN_KEY);
    clearGuestSession();
  } else if (currentToken) {
    saveAuthToken(currentToken);
  }
  if (currentSession) {
    saveSession(currentSession);
  }
}

export function getGreetingForRole(role: UserRole, hour = new Date().getHours()): {
  salutation: string;
  personaTitle: string;
} {
  const salutation =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const personaTitle = role === 'ADMIN' ? 'Commander' : 'Creator';
  return { salutation, personaTitle };
}
