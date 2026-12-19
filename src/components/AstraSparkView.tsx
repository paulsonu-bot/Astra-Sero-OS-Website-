import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  AudioWaveform,
  Binary,
  Box,
  Calculator,
  ChevronLeft,
  Clock,
  Compass,
  Cpu,
  Crown,
  Disc3,
  Flame,
  Footprints,
  Grid3X3,
  Hexagon,
  History,
  KeyRound,
  LayoutGrid,
  Network,
  Orbit,
  Radar,
  Radio,
  RotateCcw,
  Scale,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Split,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { SPARK_GAMES_CATALOG } from '../lib/sparkArcadeEngines';
import {
  getHardcoreParLimit,
  getHardcoreTimeLimitSec,
} from '../lib/sparkCanvasEngines';
import {
  createInitialGravityState,
  createInitialMirrorState,
  evaluateRuleBreakerChoice,
  flipGravity,
  generateGravityFlipLevel,
  generateMirrorShiftLevel,
  generateRuleBreakerLevel,
  getDifficultyTier,
  moveMirrorShift,
  pointKey,
  type Direction,
} from '../lib/sparkGames';
import { playSparkSfx } from '../lib/sparkSfx';
import type {
  AstraDropPayload,
  SparkCategory,
  SparkGameId,
  SparkSaveState,
} from '../lib/types';
import { ChessBlitzGame } from './spark/ChessBlitzGame';
import { ChronoSliceGame } from './spark/ChronoSliceGame';
import { CipherLockGame } from './spark/CipherLockGame';
import { CircuitSurgeGame } from './spark/CircuitSurgeGame';
import { ColorParadoxGame } from './spark/ColorParadoxGame';
import { EchoChordGame } from './spark/EchoChordGame';
import { FluxBalanceGame } from './spark/FluxBalanceGame';
import { GlyphShiftGame } from './spark/GlyphShiftGame';
import { HexaChainGame } from './spark/HexaChainGame';
import { LogicGateGame } from './spark/LogicGateGame';
import { MentalRiftGame } from './spark/MentalRiftGame';
import { NodeHackGame } from './spark/NodeHackGame';
import { OrbitalSyncGame } from './spark/OrbitalSyncGame';
import { PatternForgeGame } from './spark/PatternForgeGame';
import { PrismRicochetGame } from './spark/PrismRicochetGame';
import { PulseDodgeGame } from './spark/PulseDodgeGame';
import { QuantumSplitGame } from './spark/QuantumSplitGame';
import { ShadowPathGame } from './spark/ShadowPathGame';
import { SignalSplitGame } from './spark/SignalSplitGame';
import { SparkBurstOverlay } from './spark/SparkFxOverlay';
import { TimeEchoGame } from './spark/TimeEchoGame';
import { VortexEscapeGame } from './spark/VortexEscapeGame';
import { ZeroSumGridGame } from './spark/ZeroSumGridGame';

interface AstraSparkViewProps {
  sparkState: SparkSaveState;
  onUpdateSparkState: (next: SparkSaveState) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
  onBack: () => void;
  outputReadyBanner: boolean;
  onTapOutputReady: () => void;
  isGeneratingInBg: boolean;
  elapsedLiveMs: number;
}

const CATEGORIES: SparkCategory[] = ['All', 'Logic', 'Physics', 'Memory', 'Speed', 'Strategy'];

const GAME_ICONS: Record<SparkGameId, LucideIcon> = {
  mirror: Orbit,
  rule: ShieldAlert,
  gravity: Compass,
  cipher: KeyRound,
  shadow: Footprints,
  paradox: Zap,
  signal: Radio,
  zerosum: Calculator,
  echo: History,
  pattern: Grid3X3,
  orbital: Orbit,
  hexa: Hexagon,
  prism: Sparkles,
  circuit: Cpu,
  rift: Box,
  quantum: Split,
  nodehack: Network,
  chrono: Clock,
  flux: Scale,
  echochord: AudioWaveform,
  vortex: Disc3,
  logicgate: Binary,
  glyph: LayoutGrid,
  pulsedodge: Radar,
  chess: Crown,
};

const TIER_JUMPS = [
  { label: 'Easy (Lv.1)', level: 1 },
  { label: 'Medium (Lv.15)', level: 15 },
  { label: 'Hard (Lv.45)', level: 45 },
  { label: 'Grandmaster (Lv.85)', level: 85 },
];

export function AstraSparkView({
  sparkState,
  onUpdateSparkState,
  onCreateDrop,
  onBack,
  outputReadyBanner,
  onTapOutputReady,
  isGeneratingInBg,
  elapsedLiveMs,
}: AstraSparkViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<SparkCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGame, setActiveGame] = useState<SparkGameId>(
    sparkState.lastActiveGame ?? 'mirror',
  );
  const [muted, setMuted] = useState(false);
  const [burstTick, setBurstTick] = useState(0);
  const [shakeTick, setShakeTick] = useState(0);
  const [classicHardcoreFailed, setClassicHardcoreFailed] = useState<string | null>(null);
  const [classicResetNonce, setClassicResetNonce] = useState(0);

  const hardcore = Boolean(sparkState.hardcoreMode);

  const handleToggleHardcore = useCallback(
    (enabled: boolean) => {
      if (hardcore === enabled) return;
      playSparkSfx('lock', muted);
      setClassicHardcoreFailed(null);
      setClassicResetNonce((n) => n + 1);
      onUpdateSparkState({ ...sparkState, hardcoreMode: enabled });
    },
    [hardcore, muted, onUpdateSparkState, sparkState],
  );

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SPARK_GAMES_CATALOG.filter((g) => {
      const catOk = selectedCategory === 'All' || g.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  const activeMeta = useMemo(
    () => SPARK_GAMES_CATALOG.find((g) => g.id === activeGame) ?? SPARK_GAMES_CATALOG[0],
    [activeGame],
  );

  const activeLevelNum = sparkState[activeMeta.levelKey];
  const activeTierMeta = getDifficultyTier(activeLevelNum);
  const isNativeCanvasGame = Boolean(activeMeta.isCanvas60);

  // Hardcore Countdown Clock for the 10 Classic Games (5 new Canvas games run native timers)
  const classicHardcoreTimeSec = useMemo(
    () =>
      !isNativeCanvasGame
        ? getHardcoreTimeLimitSec(activeLevelNum, hardcore, activeGame === 'rule' ? 16 : 36)
        : null,
    [isNativeCanvasGame, activeLevelNum, hardcore, activeGame],
  );
  const [classicTimeLeft, setClassicTimeLeft] = useState<number | null>(classicHardcoreTimeSec);

  useEffect(() => {
    setClassicTimeLeft(classicHardcoreTimeSec);
    setClassicHardcoreFailed(null);
  }, [classicHardcoreTimeSec, activeGame, activeLevelNum, classicResetNonce]);

  const handleSelectGame = useCallback(
    (id: SparkGameId) => {
      setActiveGame(id);
      setClassicHardcoreFailed(null);
      if (sparkState.lastActiveGame !== id) {
        onUpdateSparkState({ ...sparkState, lastActiveGame: id });
      }
    },
    [sparkState, onUpdateSparkState],
  );

  const handleSelectCategory = useCallback(
    (cat: SparkCategory) => {
      setSelectedCategory(cat);
      if (cat === 'All') return;
      const inCat = SPARK_GAMES_CATALOG.filter((g) => g.category === cat);
      if (inCat.length > 0 && !inCat.some((g) => g.id === activeGame)) {
        handleSelectGame(inCat[0].id);
      }
    },
    [activeGame, handleSelectGame],
  );

  // --- Mirror Shift State ---
  const mirrorLevel = useMemo(
    () => generateMirrorShiftLevel(sparkState.mirrorShiftLevel),
    [sparkState.mirrorShiftLevel],
  );
  const [mirrorState, setMirrorState] = useState(() => createInitialMirrorState(mirrorLevel));
  const mirrorMoveCap = getHardcoreParLimit(mirrorLevel.parMoves, mirrorLevel.level, hardcore);

  useEffect(() => {
    setMirrorState(createInitialMirrorState(mirrorLevel));
  }, [mirrorLevel, classicResetNonce]);

  // --- Rule Breaker State ---
  const ruleLevel = useMemo(
    () => generateRuleBreakerLevel(sparkState.ruleBreakerLevel),
    [sparkState.ruleBreakerLevel],
  );
  const [ruleFeedback, setRuleFeedback] = useState<{
    status: 'idle' | 'won' | 'wrong';
    message: string;
  }>({ status: 'idle', message: '' });

  useEffect(() => {
    setRuleFeedback({ status: 'idle', message: '' });
  }, [ruleLevel, classicResetNonce]);

  // --- Gravity Flip State ---
  const gravityLevel = useMemo(
    () => generateGravityFlipLevel(sparkState.gravityFlipLevel),
    [sparkState.gravityFlipLevel],
  );
  const [gravityState, setGravityState] = useState(() => createInitialGravityState(gravityLevel));
  const gravityFlipCap = getHardcoreParLimit(gravityLevel.parFlips, gravityLevel.level, hardcore);

  useEffect(() => {
    setGravityState(createInitialGravityState(gravityLevel));
  }, [gravityLevel, classicResetNonce]);

  // Tick Hardcore countdown clock on classic games
  const classicWon =
    (activeGame === 'mirror' && mirrorState.won) ||
    (activeGame === 'rule' && ruleFeedback.status === 'won') ||
    (activeGame === 'gravity' && gravityState.won);

  useEffect(() => {
    if (
      !hardcore ||
      isNativeCanvasGame ||
      classicHardcoreTimeSec === null ||
      classicHardcoreFailed ||
      classicWon
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setClassicTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setClassicHardcoreFailed('Commander Hardcore countdown expired! Retry to beat the clock.');
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [hardcore, isNativeCanvasGame, classicHardcoreTimeSec, classicHardcoreFailed, classicWon, muted]);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const incrementSolved = useCallback(() => {
    setBurstTick((t) => t + 1);
    onUpdateSparkState({
      ...sparkState,
      totalSolved: sparkState.totalSolved + 1,
    });
  }, [sparkState, onUpdateSparkState]);

  const advanceGameLevel = useCallback(
    (gameId: SparkGameId) => {
      const meta = SPARK_GAMES_CATALOG.find((g) => g.id === gameId);
      if (!meta) return;
      const current = sparkState[meta.levelKey];
      setClassicHardcoreFailed(null);
      onUpdateSparkState({
        ...sparkState,
        [meta.levelKey]: Math.min(100, current + 1),
        lastActiveGame: gameId,
      });
    },
    [sparkState, onUpdateSparkState],
  );

  const handleMirrorMove = useCallback(
    (dir: Direction) => {
      if (classicHardcoreFailed) return;
      const next = moveMirrorShift(mirrorLevel, mirrorState, dir);
      setMirrorState(next);
      if (next.won && !mirrorState.won) {
        setBurstTick((t) => t + 1);
        playSparkSfx('win', muted);
        onUpdateSparkState({
          ...sparkState,
          totalSolved: sparkState.totalSolved + 1,
        });
      } else if (next.moves !== mirrorState.moves) {
        if (hardcore && mirrorMoveCap !== null && next.moves >= mirrorMoveCap && !next.won) {
          setClassicHardcoreFailed(`Hardcore par cap (${mirrorMoveCap} moves) exceeded.`);
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
        } else {
          playSparkSfx('tap', muted);
        }
      } else {
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      }
    },
    [mirrorLevel, mirrorState, muted, onUpdateSparkState, sparkState, hardcore, mirrorMoveCap, classicHardcoreFailed],
  );

  const handleGravityMove = useCallback(
    (dir: Direction) => {
      if (classicHardcoreFailed) return;
      const next = flipGravity(gravityLevel, gravityState, dir);
      setGravityState(next);
      if (next.won && !gravityState.won) {
        setBurstTick((t) => t + 1);
        playSparkSfx('win', muted);
        onUpdateSparkState({
          ...sparkState,
          totalSolved: sparkState.totalSolved + 1,
        });
      } else if (next.flips !== gravityState.flips) {
        if (hardcore && gravityFlipCap !== null && next.flips >= gravityFlipCap && !next.won) {
          setClassicHardcoreFailed(`Hardcore flip limit (${gravityFlipCap} flips) exceeded.`);
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
        } else {
          playSparkSfx(next.lastTeleported ? 'laser' : 'tap', muted);
        }
      } else {
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      }
    },
    [gravityLevel, gravityState, muted, onUpdateSparkState, sparkState, hardcore, gravityFlipCap, classicHardcoreFailed],
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (activeGame !== 'mirror' && activeGame !== 'gravity') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const map: Record<string, Direction> = {
        ArrowUp: 'UP',
        KeyW: 'UP',
        ArrowDown: 'DOWN',
        KeyS: 'DOWN',
        ArrowLeft: 'LEFT',
        KeyA: 'LEFT',
        ArrowRight: 'RIGHT',
        KeyD: 'RIGHT',
      };
      const dir = map[e.code];
      if (!dir) return;
      e.preventDefault();
      if (activeGame === 'mirror') handleMirrorMove(dir);
      if (activeGame === 'gravity') handleGravityMove(dir);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeGame, handleMirrorMove, handleGravityMove]);

  function handleTouchStart(x: number, y: number) {
    touchStartRef.current = { x, y };
  }

  function handleTouchEnd(x: number, y: number) {
    if (!touchStartRef.current) return;
    const dx = x - touchStartRef.current.x;
    const dy = y - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    const dir: Direction =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'RIGHT' : 'LEFT') : dy > 0 ? 'DOWN' : 'UP';
    if (activeGame === 'mirror') handleMirrorMove(dir);
    if (activeGame === 'gravity') handleGravityMove(dir);
  }

  function jumpCurrentGameLevel(level: number) {
    onUpdateSparkState({
      ...sparkState,
      [activeMeta.levelKey]: Math.max(1, Math.min(100, level)),
    });
  }

  function handleRuleChoice(cardId: string) {
    if (ruleFeedback.status === 'won' || classicHardcoreFailed) return;
    const res = evaluateRuleBreakerChoice(ruleLevel, cardId);
    if (res.correct) {
      setBurstTick((t) => t + 1);
      playSparkSfx('win', muted);
      setRuleFeedback({ status: 'won', message: res.explanation });
      onUpdateSparkState({
        ...sparkState,
        totalSolved: sparkState.totalSolved + 1,
      });
    } else {
      setShakeTick((t) => t + 1);
      playSparkSfx('error', muted);
      if (hardcore) {
        setClassicHardcoreFailed('Vault locked on wrong key in Commander Hardcore! Retry to unlock.');
      }
      setRuleFeedback({
        status: 'wrong',
        message: 'Vault rejected that key. Re-read the active protocol & trap modifier carefully.',
      });
    }
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-32 space-y-5">
      {/* Non-intrusive Floating Output Ready Banner */}
      {outputReadyBanner && (
        <div className="sticky top-2 z-30">
          <button
            type="button"
            onClick={onTapOutputReady}
            className="w-full btn-metallic-gold h-12 px-4 rounded-[16px] text-xs sm:text-sm flex items-center justify-between cursor-pointer shadow-lg"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>✨ Output Ready — Tap to View</span>
            </span>
            <span className="font-mono text-[11px] whitespace-nowrap shrink-0">Open NI Chat →</span>
          </button>
        </div>
      )}

      {!outputReadyBanner && isGeneratingInBg && (
        <div className="liquid-glass-subtle px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="astra-text-secondary">
            Neural Intelligence generating in background — keep playing!
          </span>
          <span className="font-mono astra-text-gold tabular-nums whitespace-nowrap shrink-0">
            ⚡ {(elapsedLiveMs / 1000).toFixed(1)}s
          </span>
        </div>
      )}

      {/* Arcade Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Exit Game from Astra Spark"
            className="h-10 px-3.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 flex items-center justify-center gap-1.5 text-xs font-semibold astra-text-primary active:scale-[0.97] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ChevronLeft className="h-4 w-4 astra-text-gold" />
            <span>Exit Game</span>
          </button>
          <div className="min-w-0">
            <div className="font-mono text-[10px] tracking-[0.2em] astra-text-gold uppercase">
              ASTRA SPARK · 25 GAMES • 2,500 TOTAL LEVELS
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold astra-text-primary truncate">
              Neural Reflex Arena
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Normal | Commander Hardcore Segmented Toggle */}
          <div
            role="group"
            aria-label="Difficulty Mode"
            className="inline-flex items-center p-1 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.04]"
          >
            <button
              type="button"
              onClick={() => handleToggleHardcore(false)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                !hardcore
                  ? 'bg-white dark:bg-[#191D29] astra-text-primary shadow-sm'
                  : 'astra-text-muted hover:astra-text-primary'
              }`}
            >
              Normal
            </button>
            <button
              type="button"
              onClick={() => handleToggleHardcore(true)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                hardcore
                  ? 'bg-rose-600 text-white shadow-[0_0_14px_rgba(225,29,72,0.4)]'
                  : 'astra-text-muted hover:text-rose-500 dark:hover:text-rose-300'
              }`}
            >
              <Flame className="h-3 w-3" />
              Commander Hardcore
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute Arcade SFX' : 'Mute Arcade SFX'}
            title={muted ? 'Unmute Arcade SFX' : 'Mute Arcade SFX'}
            className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] flex items-center justify-center astra-text-secondary hover:border-[#D4AF7A]/50 cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() =>
              onCreateDrop({
                title: `Astra Spark · ${sparkState.totalSolved} Cleared`,
                badge: `25 GAMES · 2,500 LEVELS`,
                subtitle: `${activeMeta.name.toUpperCase()} LV.${activeLevelNum} · ${hardcore ? 'COMMANDER HARDCORE' : `${activeTierMeta.tier} TIER`}`,
                body: `Cleared ${sparkState.totalSolved} verified cognitive levels across Astra Spark's 25-game 60fps Neural Reflex Arena.\nActive Mastery: ${activeMeta.name} Level ${activeLevelNum}/100 (${activeTierMeta.label}).`,
              })
            }
            className="h-9 px-3 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 hover:bg-[#D4AF7A]/20 transition-colors"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share via Astra Drop</span>
          </button>
          <div className="flex items-center gap-1.5 font-mono text-xs astra-text-gold tabular-nums px-2.5 h-9 rounded-xl border border-[#D4AF7A]/30 bg-[#D4AF7A]/8 whitespace-nowrap shrink-0">
            <Trophy className="h-3.5 w-3.5" />
            <span>{sparkState.totalSolved} Solved</span>
          </div>
        </div>
      </div>

      {/* Search Bar + Category Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Game categories">
          {CATEGORIES.map((cat) => {
            const count =
              cat === 'All'
                ? SPARK_GAMES_CATALOG.length
                : SPARK_GAMES_CATALOG.filter((g) => g.category === cat).length;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectCategory(cat)}
                className={`px-3 py-1.5 rounded-full font-mono text-xs font-medium border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'btn-metallic-gold border-transparent'
                    : 'border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] astra-text-secondary hover:border-[#D4AF7A]/45 hover:astra-text-primary'
                }`}
              >
                {cat} <span className="opacity-75 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-60 shrink-0">
          <Search className="h-3.5 w-3.5 astra-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search 25 games..."
            aria-label="Search 25 Astra Spark games"
            className="w-full h-9 pl-8 pr-8 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] text-xs astra-text-primary placeholder:astra-text-muted focus:outline-none focus:border-[#D4AF7A]/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear game search"
              className="absolute right-2 top-1/2 -translate-y-1/2 h-5 w-5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center astra-text-muted cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 25-Game Arcade Selector Grid */}
      {filteredGames.length === 0 ? (
        <div className="liquid-glass-subtle p-5 text-center space-y-2">
          <div className="text-xs astra-text-secondary">
            No games matched &ldquo;{searchQuery}&rdquo; in {selectedCategory}.
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
            }}
            className="btn-metallic-gold h-8 px-4 rounded-lg text-xs cursor-pointer"
          >
            Show All 25 Games
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {filteredGames.map((g) => {
            const Icon = GAME_ICONS[g.id];
            const active = activeGame === g.id;
            const savedLv = sparkState[g.levelKey];
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => handleSelectGame(g.id)}
                className={`p-3 rounded-[16px] border text-left transition-all active:scale-[0.98] cursor-pointer ${
                  active
                    ? 'bg-[#D4AF7A]/18 border-[#D4AF7A]/60 astra-text-primary shadow-[0_0_20px_rgba(212,175,122,0.12)]'
                    : 'bg-black/[0.025] dark:bg-white/[0.03] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] border-black/10 dark:border-white/[0.08] astra-text-secondary'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'astra-text-gold' : 'astra-text-muted'}`}
                  />
                  <span className="font-mono text-[9px] uppercase tracking-[0.14em] astra-text-muted">
                    {g.category}{g.isCanvas60 ? ' · 60fps' : ''}
                  </span>
                </div>
                <div className="font-display text-xs sm:text-sm font-semibold truncate astra-text-primary">
                  {g.name}
                </div>
                <div className="mt-1 flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] astra-text-gold tabular-nums">
                    Lv.{savedLv}/100
                  </span>
                  <span className="text-[10px] astra-text-muted truncate hidden sm:inline">
                    {g.tagline.split(' ')[0]}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Progressive Difficulty Tier Bar + Quick Tier Jump */}
      <div className="liquid-glass-subtle px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold uppercase tracking-[0.14em] border ${
              activeTierMeta.tier === 'GRANDMASTER'
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
                : activeTierMeta.tier === 'HARD'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : activeTierMeta.tier === 'MEDIUM'
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {activeTierMeta.label}
          </span>
          <span className="font-mono text-[11px] astra-text-muted tabular-nums">
            {activeMeta.name} · Lv.{activeLevelNum} ({activeTierMeta.range})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TIER_JUMPS.map((jump) => (
            <button
              key={jump.level}
              type="button"
              onClick={() => jumpCurrentGameLevel(jump.level)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[10px] border transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeLevelNum === jump.level
                  ? 'btn-metallic-gold border-transparent'
                  : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] astra-text-secondary hover:astra-text-primary'
              }`}
            >
              {jump.label}
            </button>
          ))}
        </div>
      </div>

      {/* Commander Hardcore Countdown Strip for Classic Games */}
      {hardcore && !isNativeCanvasGame && classicTimeLeft !== null && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <span className="text-rose-600 dark:text-rose-200 flex items-center gap-1.5 font-semibold">
            <Flame className="h-3.5 w-3.5" />
            Commander Hardcore Active · Tighter Par &amp; Countdown Pressure
          </span>
          <div className="flex items-center gap-3">
            <span
              className={`flex items-center gap-1 tabular-nums font-semibold ${
                classicTimeLeft <= 8 ? 'text-rose-500' : 'astra-text-gold'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              {classicTimeLeft}s
            </span>
            {classicHardcoreFailed && (
              <button
                type="button"
                onClick={() => {
                  setClassicHardcoreFailed(null);
                  setClassicResetNonce((n) => n + 1);
                }}
                className="btn-metallic-gold h-7 px-3 rounded-lg text-[11px] cursor-pointer whitespace-nowrap"
              >
                Retry Now
              </button>
            )}
          </div>
        </div>
      )}

      {classicHardcoreFailed && !isNativeCanvasGame && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            {classicHardcoreFailed}
          </span>
          <button
            type="button"
            onClick={() => {
              setClassicHardcoreFailed(null);
              setClassicResetNonce((n) => n + 1);
            }}
            className="btn-metallic-gold h-8 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
          >
            Retry Level
          </button>
        </div>
      )}

      {/* GAME 1: MIRROR SHIFT (Preserved 100% Intact + 60fps Gold Burst & Hardcore Cap) */}
      {activeGame === 'mirror' && (
        <section
          key={`mirror-shake-${shakeTick}`}
          className={`relative overflow-hidden liquid-glass p-5 sm:p-6 space-y-5 ${
            shakeTick > 0 ? 'astra-micro-shake' : ''
          }`}
        >
          <SparkBurstOverlay triggerKey={burstTick} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                Mirror Shift · Level {mirrorLevel.level} ({mirrorLevel.size}×{mirrorLevel.size})
              </h2>
              <p className="text-xs astra-text-secondary">
                Gold Solar Orb follows your input. Platinum Lunar Orb moves in the exact inverse direction. Align both on their rings.
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
              <span className="astra-text-gold">
                Moves: {mirrorState.moves}
                {hardcore && mirrorMoveCap ? `/${mirrorMoveCap}` : ''}
              </span>
              <span className="astra-text-muted">Par: {mirrorLevel.parMoves}</span>
              <button
                type="button"
                onClick={() => {
                  setClassicHardcoreFailed(null);
                  setClassicResetNonce((n) => n + 1);
                  setMirrorState(createInitialMirrorState(mirrorLevel));
                }}
                aria-label="Reset Mirror Shift level"
                className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            data-testid="mirror-shift-board"
            onTouchStart={(e) => handleTouchStart(e.touches[0].clientX, e.touches[0].clientY)}
            onTouchEnd={(e) => handleTouchEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY)}
            className="mx-auto w-full max-w-[360px] aspect-square grid gap-1.5 p-2 rounded-2xl bg-[#07090E] border border-white/10 select-none touch-none"
            style={{ gridTemplateColumns: `repeat(${mirrorLevel.size}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: mirrorLevel.size * mirrorLevel.size }).map((_, idx) => {
              const x = idx % mirrorLevel.size;
              const y = Math.floor(idx / mirrorLevel.size);
              const k = `${x},${y}`;
              const isWall = mirrorLevel.walls.includes(k);
              const isSolar = mirrorState.solar.x === x && mirrorState.solar.y === y;
              const isLunar = mirrorState.lunar.x === x && mirrorState.lunar.y === y;
              const isSolarGoal = mirrorLevel.solarGoal.x === x && mirrorLevel.solarGoal.y === y;
              const isLunarGoal = mirrorLevel.lunarGoal.x === x && mirrorLevel.lunarGoal.y === y;

              return (
                <div
                  key={k}
                  className={`relative rounded-lg flex items-center justify-center border ${
                    isWall
                      ? 'bg-[#1D212D] border-white/15'
                      : 'bg-[#0E1119] border-white/[0.05]'
                  }`}
                >
                  {isSolarGoal && (
                    <div className="absolute inset-1.5 rounded-full border-2 border-dashed border-[#E8B84B]/70" />
                  )}
                  {isLunarGoal && (
                    <div className="absolute inset-2 rounded-full border-2 border-dashed border-[#B7C7E2]/75" />
                  )}
                  {isSolar && (
                    <div className="relative z-10 h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-gradient-to-br from-[#F7D77B] to-[#C6922B] shadow-[0_0_16px_rgba(232,184,75,0.65)]" />
                  )}
                  {isLunar && (
                    <div className="relative z-10 h-4 w-4 sm:h-5 sm:w-5 rounded-full bg-gradient-to-br from-[#F0F4FA] to-[#8C9AB3] shadow-[0_0_14px_rgba(186,204,232,0.55)]" />
                  )}
                </div>
              );
            })}
          </div>

          {mirrorState.won ? (
            <div className="p-4 rounded-2xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/45 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-display font-semibold astra-text-gold">
                  Synchronization Complete!
                </div>
                <div className="text-xs astra-text-primary">
                  Cleared Level {mirrorLevel.level} ({activeTierMeta.label}) in {mirrorState.moves} moves (Par {mirrorLevel.parMoves}).
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onCreateDrop({
                      title: `Mirror Shift · Lv.${mirrorLevel.level} Cleared`,
                      badge: `ASTRA SPARK · ${mirrorLevel.tier}`,
                      subtitle: `${mirrorState.moves} MOVES · PAR ${mirrorLevel.parMoves}`,
                      body: `Synchronized Solar & Lunar orbs on ${mirrorLevel.size}×${mirrorLevel.size} Level ${mirrorLevel.level} (${activeTierMeta.label}) inside Astra Spark.`,
                    })
                  }
                  className="h-10 px-3.5 rounded-xl border border-[#D4AF7A]/45 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share via Astra Drop
                </button>
                <button
                  type="button"
                  onClick={() => advanceGameLevel('mirror')}
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  {mirrorLevel.level < 100 ? `Next Level (${mirrorLevel.level + 1})` : 'Mastered 100/100'}
                </button>
              </div>
            </div>
          ) : (
            <DirectionalPad onMove={handleMirrorMove} />
          )}
        </section>
      )}

      {/* GAME 2: RULE BREAKER (Preserved 100% Intact + 60fps Gold Burst & Micro Shake) */}
      {activeGame === 'rule' && (
        <section
          key={`rule-shake-${shakeTick}`}
          className={`relative overflow-hidden liquid-glass p-5 sm:p-6 space-y-5 ${
            ruleLevel.isCrimson ? 'border-rose-500/50 shadow-[0_0_40px_rgba(244,63,94,0.14)]' : ''
          } ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
        >
          <SparkBurstOverlay triggerKey={burstTick} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                Rule Breaker · Vault Level {ruleLevel.level}
              </h2>
              <p className="text-xs astra-text-secondary">
                Obey TRUTH verbatim, invert CRIMSON LIE / GRANDMASTER protocols, and watch for chained trap modifiers.
              </p>
            </div>
            <span
              className={`font-mono text-xs font-semibold px-3 py-1 rounded-full border ${
                ruleLevel.isCrimson
                  ? 'bg-rose-500/18 border-rose-500/50 text-rose-600 dark:text-rose-200'
                  : ruleLevel.mode === 'CHAINED_DOUBLE_REVERSE'
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-200'
                    : 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-200'
              }`}
            >
              PROTOCOL: {ruleLevel.mode.replace(/_/g, ' ')}
            </span>
          </div>

          <div
            className={`p-4 rounded-2xl border text-center space-y-1.5 ${
              ruleLevel.isCrimson
                ? 'bg-rose-500/10 border-rose-500/45'
                : 'bg-black/[0.04] dark:bg-[#0B0D13] border-[#D4AF7A]/30'
            }`}
          >
            <div
              className={`font-mono text-[10px] tracking-[0.2em] ${
                ruleLevel.isCrimson ? 'text-rose-600 dark:text-rose-300' : 'astra-text-gold'
              }`}
            >
              {ruleLevel.isCrimson ? 'CRIMSON REVERSE DIRECTIVE' : 'VAULT DIRECTIVE'}
            </div>
            <p className="font-display text-base sm:text-lg font-semibold astra-text-primary">
              {ruleLevel.directiveText}
            </p>
            {ruleLevel.secondaryTrap && (
              <p className="text-xs font-mono astra-text-secondary pt-1">
                {ruleLevel.secondaryTrap}
              </p>
            )}
          </div>

          <div
            className={`grid gap-3 sm:gap-4 ${
              ruleLevel.cards.length > 4 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {ruleLevel.cards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => handleRuleChoice(card.id)}
                className="p-5 rounded-[18px] bg-black/[0.03] dark:bg-white/[0.035] hover:bg-black/[0.07] dark:hover:bg-white/[0.08] border border-black/10 dark:border-white/12 hover:border-[#D4AF7A]/55 text-center transition-all active:scale-[0.97] cursor-pointer"
              >
                <div className="font-mono text-[10px] tracking-[0.18em] astra-text-gold">
                  {card.suit} · {card.shape}
                </div>
                <div className="mt-2 font-mono text-3xl font-bold astra-text-primary tabular-nums">
                  {card.label}
                </div>
              </button>
            ))}
          </div>

          {ruleFeedback.status !== 'idle' && (
            <div
              className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                ruleFeedback.status === 'won'
                  ? 'bg-[#D4AF7A]/16 border-[#D4AF7A]/45 astra-text-primary'
                  : 'bg-rose-500/12 border-rose-500/40 text-rose-700 dark:text-rose-200'
              }`}
            >
              <span className="text-xs sm:text-sm">{ruleFeedback.message}</span>
              {ruleFeedback.status === 'won' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onCreateDrop({
                        title: `Rule Breaker · Vault Lv.${ruleLevel.level}`,
                        badge: `ASTRA SPARK · ${ruleLevel.tier}`,
                        subtitle: ruleLevel.mode.replace(/_/g, ' '),
                        body: ruleFeedback.message,
                      })
                    }
                    className="h-9 px-3 rounded-xl border border-[#D4AF7A]/45 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share via Astra Drop
                  </button>
                  <button
                    type="button"
                    onClick={() => advanceGameLevel('rule')}
                    className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Next Vault ({Math.min(100, ruleLevel.level + 1)})
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* GAME 3: GRAVITY FLIP (Preserved 100% Intact + 60fps Gold Burst & Hardcore Cap) */}
      {activeGame === 'gravity' && (
        <section
          key={`gravity-shake-${shakeTick}`}
          className={`relative overflow-hidden liquid-glass p-5 sm:p-6 space-y-5 ${
            shakeTick > 0 ? 'astra-micro-shake' : ''
          }`}
        >
          <SparkBurstOverlay triggerKey={burstTick} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                Gravity Flip · Sector {gravityLevel.level} ({gravityLevel.size}×{gravityLevel.size})
              </h2>
              <p className="text-xs astra-text-secondary">
                Zero-G momentum maze: slide until striking a bulkhead wall
                {gravityLevel.teleports.length > 0
                  ? ` or warp instantly across ${gravityLevel.teleports.length === 2 ? 'dual Teleport Pads (A & B)' : 'Teleport Pad A'}.`
                  : '.'}{' '}
                Land on the gold beacon.
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
              <span className="astra-text-gold">
                Flips: {gravityState.flips}
                {hardcore && gravityFlipCap ? `/${gravityFlipCap}` : ''}
              </span>
              <span className="astra-text-muted">Par: {gravityLevel.parFlips}</span>
              <button
                type="button"
                onClick={() => {
                  setClassicHardcoreFailed(null);
                  setClassicResetNonce((n) => n + 1);
                  setGravityState(createInitialGravityState(gravityLevel));
                }}
                aria-label="Reset Gravity Flip level"
                className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {gravityLevel.teleports.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono astra-text-muted">
              <span className="inline-flex items-center gap-1.5 text-cyan-600 dark:text-cyan-300">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-cyan-400 inline-block" />
                Portal A (Warp Pair)
              </span>
              {gravityLevel.teleports.length > 1 && (
                <span className="inline-flex items-center gap-1.5 text-fuchsia-600 dark:text-fuchsia-300">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-fuchsia-400 inline-block" />
                  Portal B (Dual Warp Pair)
                </span>
              )}
              {gravityState.lastTeleported && (
                <span className="astra-text-gold">
                  · Warped through Portal {gravityState.lastTeleported}!
                </span>
              )}
            </div>
          )}

          <div
            data-testid="gravity-flip-board"
            onTouchStart={(e) => handleTouchStart(e.touches[0].clientX, e.touches[0].clientY)}
            onTouchEnd={(e) => handleTouchEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY)}
            className="mx-auto w-full max-w-[360px] aspect-square grid gap-1 p-2 rounded-2xl bg-[#07090E] border border-white/10 select-none touch-none"
            style={{ gridTemplateColumns: `repeat(${gravityLevel.size}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: gravityLevel.size * gravityLevel.size }).map((_, idx) => {
              const x = idx % gravityLevel.size;
              const y = Math.floor(idx / gravityLevel.size);
              const k = `${x},${y}`;
              const isWall = gravityLevel.walls.includes(k);
              const isPlayer = pointKey(gravityState.pos) === k;
              const isGoal = pointKey(gravityLevel.goal) === k;
              const portal = gravityLevel.teleports.find(
                (tp) => pointKey(tp.a) === k || pointKey(tp.b) === k,
              );

              return (
                <div
                  key={k}
                  className={`relative rounded-md flex items-center justify-center border ${
                    isWall
                      ? 'bg-[#222736] border-white/15'
                      : isGoal
                        ? 'bg-[#E8B84B]/18 border-[#E8B84B]/55'
                        : portal?.id === 'A'
                          ? 'bg-cyan-500/14 border-cyan-400/55'
                          : portal?.id === 'B'
                            ? 'bg-fuchsia-500/14 border-fuchsia-400/55'
                            : 'bg-[#0E1119] border-white/[0.04]'
                  }`}
                >
                  {portal && !isPlayer && (
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        portal.id === 'A' ? 'text-cyan-300' : 'text-fuchsia-300'
                      }`}
                    >
                      {portal.id}
                    </span>
                  )}
                  {isGoal && !isPlayer && (
                    <div className="h-2.5 w-2.5 rounded-full bg-[#E8B84B]" />
                  )}
                  {isPlayer && (
                    <div className="h-5 w-5 rounded-full bg-gradient-to-br from-[#F7D77B] via-[#E8B84B] to-[#A6781E] shadow-[0_0_16px_rgba(232,184,75,0.7)]" />
                  )}
                </div>
              );
            })}
          </div>

          {gravityState.won ? (
            <div className="p-4 rounded-2xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/45 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-display font-semibold astra-text-gold">Zero-G Dock Achieved!</div>
                <div className="text-xs astra-text-primary">
                  Cleared Sector {gravityLevel.level} ({activeTierMeta.label}) in {gravityState.flips} flips.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onCreateDrop({
                      title: `Gravity Flip · Sector ${gravityLevel.level}`,
                      badge: `ASTRA SPARK · ${gravityLevel.tier}`,
                      subtitle: `${gravityState.flips} FLIPS · PAR ${gravityLevel.parFlips}`,
                      body: `Docked the Zero-G core on ${gravityLevel.size}×${gravityLevel.size} Sector ${gravityLevel.level} with ${gravityLevel.teleports.length} teleport pair(s) in ${gravityState.flips} flips.`,
                    })
                  }
                  className="h-10 px-3.5 rounded-xl border border-[#D4AF7A]/45 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share via Astra Drop
                </button>
                <button
                  type="button"
                  onClick={() => advanceGameLevel('gravity')}
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  {gravityLevel.level < 100
                    ? `Next Sector (${gravityLevel.level + 1})`
                    : 'Mastered 100/100'}
                </button>
              </div>
            </div>
          ) : (
            <DirectionalPad onMove={handleGravityMove} />
          )}
        </section>
      )}

      {/* GAMES 4–10 (Preserved 100% Intact + Shared 60fps Gold Particle Burst Overlay) */}
      <div className="relative" key={`classic-wrap-${classicResetNonce}`}>
        {!isNativeCanvasGame && activeGame !== 'mirror' && activeGame !== 'rule' && activeGame !== 'gravity' && (
          <SparkBurstOverlay triggerKey={burstTick} />
        )}

        {/* GAME 4: CIPHER LOCK */}
        {activeGame === 'cipher' && (
          <CipherLockGame
            level={sparkState.cipherLockLevel}
            totalSolved={sparkState.totalSolved}
            muted={muted}
            onSolved={incrementSolved}
            onNextLevel={() => advanceGameLevel('cipher')}
            onCreateDrop={onCreateDrop}
          />
        )}

        {/* GAME 5: SHADOW PATH */}
        {activeGame === 'shadow' && (
          <ShadowPathGame
            level={sparkState.shadowPathLevel}
            totalSolved={sparkState.totalSolved}
            muted={muted}
            onSolved={incrementSolved}
            onNextLevel={() => advanceGameLevel('shadow')}
            onCreateDrop={onCreateDrop}
          />
        )}

        {/* GAME 6: COLOR PARADOX */}
        {activeGame === 'paradox' && (
          <ColorParadoxGame
            level={sparkState.colorParadoxLevel}
            totalSolved={sparkState.totalSolved}
            muted={muted}
            onSolved={incrementSolved}
            onNextLevel={() => advanceGameLevel('paradox')}
            onCreateDrop={onCreateDrop}
          />
        )}

        {/* GAME 7: SIGNAL SPLIT */}
        {activeGame === 'signal' && (
          <SignalSplitGame
            level={sparkState.signalSplitLevel}
            totalSolved={sparkState.totalSolved}
            muted={muted}
            onSolved={incrementSolved}
            onNextLevel={() => advanceGameLevel('signal')}
            onCreateDrop={onCreateDrop}
          />
        )}

        {/* GAME 8: ZERO-SUM GRID */}
        {activeGame === 'zerosum' && (
          <ZeroSumGridGame
            level={sparkState.zeroSumGridLevel}
            totalSolved={sparkState.totalSolved}
            muted={muted}
            onSolved={incrementSolved}
            onNextLevel={() => advanceGameLevel('zerosum')}
            onCreateDrop={onCreateDrop}
          />
        )}

        {/* GAME 9: TIME ECHO */}
        {activeGame === 'echo' && (
          <TimeEchoGame
            level={sparkState.timeEchoLevel}
            totalSolved={sparkState.totalSolved}
            muted={muted}
            onSolved={incrementSolved}
            onNextLevel={() => advanceGameLevel('echo')}
            onCreateDrop={onCreateDrop}
          />
        )}

        {/* GAME 10: PATTERN FORGE */}
        {activeGame === 'pattern' && (
          <PatternForgeGame
            level={sparkState.patternForgeLevel}
            totalSolved={sparkState.totalSolved}
            muted={muted}
            onSolved={incrementSolved}
            onNextLevel={() => advanceGameLevel('pattern')}
            onCreateDrop={onCreateDrop}
          />
        )}
      </div>

      {/* GAME 11: ORBITAL SYNC (60fps HTML5 Canvas Physics & Timing) */}
      {activeGame === 'orbital' && (
        <OrbitalSyncGame
          level={sparkState.orbitalSyncLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('orbital')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 12: HEXA CHAIN (60fps HTML5 Canvas Hex Territory Chain Reaction) */}
      {activeGame === 'hexa' && (
        <HexaChainGame
          level={sparkState.hexaChainLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('hexa')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 13: PRISM RICOCHET (60fps HTML5 Canvas Optical Angle Physics) */}
      {activeGame === 'prism' && (
        <PrismRicochetGame
          level={sparkState.prismRicochetLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('prism')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 14: CIRCUIT SURGE (60fps HTML5 Canvas High-Voltage Flow) */}
      {activeGame === 'circuit' && (
        <CircuitSurgeGame
          level={sparkState.circuitSurgeLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('circuit')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 15: MENTAL RIFT (60fps HTML5 Canvas 3D Constellation Rotation IQ) */}
      {activeGame === 'rift' && (
        <MentalRiftGame
          level={sparkState.mentalRiftLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('rift')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 16: QUANTUM SPLIT (Dual-Mind Multitask) */}
      {activeGame === 'quantum' && (
        <QuantumSplitGame
          level={sparkState.quantumSplitLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('quantum')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 17: NODE HACK (Cyber Graph Intrusion) */}
      {activeGame === 'nodehack' && (
        <NodeHackGame
          level={sparkState.nodeHackLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('nodehack')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 18: CHRONO SLICE (Precision Motion Timing) */}
      {activeGame === 'chrono' && (
        <ChronoSliceGame
          level={sparkState.chronoSliceLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('chrono')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 19: FLUX BALANCE (Physics Equilibrium) */}
      {activeGame === 'flux' && (
        <FluxBalanceGame
          level={sparkState.fluxBalanceLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('flux')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 20: ECHO CHORD (Audio-Visual Memory) */}
      {activeGame === 'echochord' && (
        <EchoChordGame
          level={sparkState.echoChordLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('echochord')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 21: VORTEX ESCAPE (Gravitational Orbit Slingshot) */}
      {activeGame === 'vortex' && (
        <VortexEscapeGame
          level={sparkState.vortexEscapeLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('vortex')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 22: LOGIC GATE (Boolean Circuit Puzzle) */}
      {activeGame === 'logicgate' && (
        <LogicGateGame
          level={sparkState.logicGateLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('logicgate')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 23: GLYPH SHIFT (Sliding Tile Matrix) */}
      {activeGame === 'glyph' && (
        <GlyphShiftGame
          level={sparkState.glyphShiftLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('glyph')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 24: PULSE DODGE (Predictive Spatial Reflex) */}
      {activeGame === 'pulsedodge' && (
        <PulseDodgeGame
          level={sparkState.pulseDodgeLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('pulsedodge')}
          onCreateDrop={onCreateDrop}
        />
      )}

      {/* GAME 25: ASTRA CHESS BLITZ (Tactical Mini-Board) */}
      {activeGame === 'chess' && (
        <ChessBlitzGame
          level={sparkState.chessBlitzLevel}
          hardcore={hardcore}
          totalSolved={sparkState.totalSolved}
          muted={muted}
          onSolved={incrementSolved}
          onNextLevel={() => advanceGameLevel('chess')}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}

function DirectionalPad({ onMove }: { onMove: (dir: Direction) => void }) {
  return (
    <div className="flex flex-col items-center gap-2 pt-1">
      <button
        type="button"
        onClick={() => onMove('UP')}
        aria-label="Move Up"
        className="h-11 w-14 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] border border-black/10 dark:border-white/12 flex items-center justify-center astra-text-primary active:scale-[0.94] cursor-pointer"
      >
        <ArrowUp className="h-5 w-5" />
      </button>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onMove('LEFT')}
          aria-label="Move Left"
          className="h-11 w-14 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] border border-black/10 dark:border-white/12 flex items-center justify-center astra-text-primary active:scale-[0.94] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => onMove('DOWN')}
          aria-label="Move Down"
          className="h-11 w-14 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] border border-black/10 dark:border-white/12 flex items-center justify-center astra-text-primary active:scale-[0.94] cursor-pointer"
        >
          <ArrowDown className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => onMove('RIGHT')}
          aria-label="Move Right"
          className="h-11 w-14 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] border border-black/10 dark:border-white/12 flex items-center justify-center astra-text-primary active:scale-[0.94] cursor-pointer"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
      <span className="font-mono text-[10px] astra-text-muted">
        Swipe board, tap arrows, or use WASD / Arrow keys
      </span>
    </div>
  );
}
