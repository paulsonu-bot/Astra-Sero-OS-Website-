export type UserRole = 'ADMIN' | 'MEMBER';

export type WorkspaceMode = 'agent' | 'chat' | 'photo' | 'video' | 'docs';

export interface ArenaSideResult {
  modelId: LiveModelConfig['id'];
  modelName: string;
  text: string;
  routedVia?: string | null;
  elapsedMs: number;
  ok: boolean;
}

export interface ArenaComparison {
  id: string;
  prompt: string;
  createdAt: number;
  sideA: ArenaSideResult;
  sideB: ArenaSideResult;
  winner?: 'A' | 'B' | null;
}

export type ThemeMode = 'dark' | 'light';

export type MainTab =
  | 'home'
  | 'agent'
  | 'chat'
  | 'projects'
  | 'studio'
  | 'cores'
  | 'vault'
  | 'spark'
  | 'live-voice'
  | 'focus-hud'
  | 'upgrade'
  | 'settings';

export type AppLanguage = 'en' | 'hi' | 'hinglish';

export type VoiceProfileId = 'deep-male' | 'pro-male' | 'warm-female' | 'crisp-female';

export type NIPersonality = 'executive' | 'architect' | 'creative' | 'socratic';

export interface UserSession {
  uid?: string;
  email: string;
  displayName: string;
  picture?: string;
  role: UserRole;
  actualRole: UserRole;
  signedInAt: number;
  isGuest?: boolean;
  referralCode?: string;
}

export type AstraModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-2.5-flash'
  | 'gemini-2.5-pro'
  | 'astra-flash'
  | 'astra-pro'
  | 'astra-turbo'
  | 'astra-lite'
  | 'astra-fusion';

export interface LiveModelConfig {
  id: AstraModelId;
  provider: 'Astra Core' | 'Astra Velocity';
  name: string;
  badge: string;
  tier: string;
  description: string;
  speedNote: string;
  failoverCapable?: boolean;
}

export interface UpcomingModelTeaser {
  id: string;
  provider: string;
  models: string;
  summary: string;
}

export interface AstraCore {
  id: string;
  handle: string;
  name: string;
  tagline: string;
  category: string;
  systemPrompt: string;
  accent: string;
  official?: boolean;
  pinned?: boolean;
  createdAt: number;
}

export type SlashCategory =
  | 'Study'
  | 'Creators & Video'
  | 'Docs & Export'
  | 'Coding & Dev'
  | 'Business & Career'
  | 'Daily Life'
  | 'Admin';

export interface SlashCommand {
  command: string;
  label: string;
  category?: SlashCategory;
  description: string;
  directive: string;
  secret?: boolean;
  actionRoute?: 'chat' | 'photo' | 'video' | 'music' | 'vault' | 'agent' | 'youtube-audit';
}

export interface ChatAttachment {
  id: string;
  type: 'file' | 'url' | 'image' | 'pdf' | 'spreadsheet';
  name: string;
  content: string;
  mimeType?: string;
  dataUrl?: string;
  pageCount?: number;
  metaLabel?: string;
}

export interface ChecklistEntry {
  id: string;
  text: string;
  done: boolean;
}

export interface MediaStripItem {
  id: string;
  type: 'image' | 'video';
  title: string;
  url: string;
  thumbnailUrl: string;
  sourceLabel: string;
  embedUrl?: string;
  attribution?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  modelName?: string;
  routedVia?: string | null;
  elapsedMs?: number;
  coreHandle?: string | null;
  attachments?: ChatAttachment[];
  checklist?: ChecklistEntry[];
  mediaItems?: MediaStripItem[];
  verifiedNote?: string;
  isError?: boolean;
}

export interface ChatThread {
  id: string;
  title: string;
  roleScope: UserRole;
  projectId: string | null;
  pinned: boolean;
  ghost: boolean;
  coreId: string | null;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  roleScope: UserRole;
  createdAt: number;
}

export interface PinnedFact {
  id: string;
  text: string;
  sourceChatId?: string;
  roleScope: UserRole;
  createdAt: number;
}

export type VaultCategory = 'Code' | 'Scripts' | 'Docs' | 'Prompts';

export interface VaultItem {
  id: string;
  title: string;
  category: VaultCategory;
  content: string;
  tags: string[];
  roleScope: UserRole;
  createdAt: number;
  updatedAt: number;
}

export type SnippetCategory = 'Hashtags' | 'Bios' | 'Signatures' | 'Code' | 'Prompts';

export interface SnippetItem {
  id: string;
  title: string;
  category: SnippetCategory;
  content: string;
  createdAt: number;
}

export interface AppSettings {
  theme: ThemeMode;
  personality: NIPersonality;
  emojiMood: number; // 0 to 100
  voiceId: VoiceProfileId;
  voiceLang: 'en-US' | 'en-GB' | 'en-IN' | 'hi-IN';
  appLanguage: AppLanguage;
  neuralTwinEnabled: boolean;
  neuralTwinSamples: string;
}

export type SparkCategory = 'All' | 'Logic' | 'Physics' | 'Memory' | 'Speed' | 'Strategy';

export type SparkGameId =
  | 'mirror'
  | 'rule'
  | 'gravity'
  | 'cipher'
  | 'shadow'
  | 'paradox'
  | 'signal'
  | 'zerosum'
  | 'echo'
  | 'pattern'
  | 'orbital'
  | 'hexa'
  | 'prism'
  | 'circuit'
  | 'rift'
  | 'quantum'
  | 'nodehack'
  | 'chrono'
  | 'flux'
  | 'echochord'
  | 'vortex'
  | 'logicgate'
  | 'glyph'
  | 'pulsedodge'
  | 'chess';

export interface SparkSaveState {
  mirrorShiftLevel: number;
  ruleBreakerLevel: number;
  gravityFlipLevel: number;
  cipherLockLevel: number;
  shadowPathLevel: number;
  colorParadoxLevel: number;
  signalSplitLevel: number;
  zeroSumGridLevel: number;
  timeEchoLevel: number;
  patternForgeLevel: number;
  orbitalSyncLevel: number;
  hexaChainLevel: number;
  prismRicochetLevel: number;
  circuitSurgeLevel: number;
  mentalRiftLevel: number;
  quantumSplitLevel: number;
  nodeHackLevel: number;
  chronoSliceLevel: number;
  fluxBalanceLevel: number;
  echoChordLevel: number;
  vortexEscapeLevel: number;
  logicGateLevel: number;
  glyphShiftLevel: number;
  pulseDodgeLevel: number;
  chessBlitzLevel: number;
  hardcoreMode?: boolean;
  totalSolved: number;
  lastActiveGame?: SparkGameId;
}

export interface SparkLedger {
  timestamps: number[];
}

export interface GovernanceConfig {
  freeSparkLimit: number;
  proPriceInr: number;
  ultraPriceInr: number;
}

export interface WaitlistRecord {
  id: string;
  email: string;
  name: string;
  targetId: string;
  targetLabel: string;
  createdAt: number;
}

export interface VaultSlotStatus {
  id: string;
  name: string;
  envVar: string;
  category: string;
  configured: boolean;
  builtIn?: boolean;
  statusLabel: string;
}

export interface PolyglotConfig {
  enabled: boolean;
  inputLang: string;
  sendLang: string;
  outputLang: string;
  autoSend: boolean;
}

export interface AstraDropPayload {
  title: string;
  body: string;
  subtitle?: string;
  badge?: string;
}

export type BuiltInAgentId = 'web-builder' | 'youtube-producer' | 'photo-editor' | 'custom';

export type CustomAgentCategory = 'Study' | 'Freelance' | 'Business' | 'Coding' | 'Research';

export interface CustomAgentConfig {
  id: string;
  name: string;
  category: CustomAgentCategory;
  description: string;
  steps: string[];
  webhookUrl?: string;
  roleScope: UserRole;
  createdAt: number;
}

export type TransformMode = 'shorter' | 'hinglish' | 'table' | 'video-script' | 'pro-tone';

export type KanbanColumnId = 'ideas' | 'in-progress' | 'done';

export interface KanbanCard {
  id: string;
  title: string;
  content: string;
  column: KanbanColumnId;
  projectId: string | null;
  source: 'NI Chat' | 'Agent Forge' | 'Transformer' | 'Manual';
  priority: 'Normal' | 'High';
  roleScope: UserRole;
  createdAt: number;
  updatedAt: number;
}
