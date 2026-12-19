import {
  getDifficultyTier,
  pointKey,
  type DifficultyTier,
  type Direction,
  type GridPoint,
} from './sparkGames';
import type { SparkCategory, SparkGameId, SparkSaveState } from './types';

export interface SparkGameMeta {
  id: SparkGameId;
  name: string;
  tagline: string;
  category: Exclude<SparkCategory, 'All'>;
  levelKey: Exclude<keyof SparkSaveState, 'totalSolved' | 'lastActiveGame' | 'hardcoreMode'>;
  totalLevels: 100;
  isCanvas60?: boolean;
}

export const SPARK_GAMES_CATALOG: SparkGameMeta[] = [
  {
    id: 'mirror',
    name: 'Mirror Shift',
    tagline: 'Inverse twin-orb maze',
    category: 'Strategy',
    levelKey: 'mirrorShiftLevel',
    totalLevels: 100,
  },
  {
    id: 'rule',
    name: 'Rule Breaker',
    tagline: 'Crimson lie-logic vault',
    category: 'Logic',
    levelKey: 'ruleBreakerLevel',
    totalLevels: 100,
  },
  {
    id: 'gravity',
    name: 'Gravity Flip',
    tagline: 'Zero-G portal momentum',
    category: 'Physics',
    levelKey: 'gravityFlipLevel',
    totalLevels: 100,
  },
  {
    id: 'cipher',
    name: 'Cipher Lock',
    tagline: 'Crack the metallic vault code',
    category: 'Logic',
    levelKey: 'cipherLockLevel',
    totalLevels: 100,
  },
  {
    id: 'shadow',
    name: 'Shadow Path',
    tagline: 'Memorize & trace past mines',
    category: 'Memory',
    levelKey: 'shadowPathLevel',
    totalLevels: 100,
  },
  {
    id: 'paradox',
    name: 'Color Paradox',
    tagline: 'Stroop reflex & reverse rules',
    category: 'Speed',
    levelKey: 'colorParadoxLevel',
    totalLevels: 100,
  },
  {
    id: 'signal',
    name: 'Signal Split',
    tagline: 'Route gold lasers via mirrors',
    category: 'Physics',
    levelKey: 'signalSplitLevel',
    totalLevels: 100,
  },
  {
    id: 'zerosum',
    name: 'Zero-Sum Grid',
    tagline: 'Match every row & col sum',
    category: 'Logic',
    levelKey: 'zeroSumGridLevel',
    totalLevels: 100,
  },
  {
    id: 'echo',
    name: 'Time Echo',
    tagline: 'Outrun your own past clones',
    category: 'Strategy',
    levelKey: 'timeEchoLevel',
    totalLevels: 100,
  },
  {
    id: 'pattern',
    name: 'Pattern Forge',
    tagline: '3×3 geometric Raven matrix',
    category: 'Logic',
    levelKey: 'patternForgeLevel',
    totalLevels: 100,
  },
  {
    id: 'orbital',
    name: 'Orbital Sync',
    tagline: '60fps ring timing & docking',
    category: 'Speed',
    levelKey: 'orbitalSyncLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'hexa',
    name: 'Hexa Chain',
    tagline: 'Hex territory chain overload',
    category: 'Strategy',
    levelKey: 'hexaChainLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'prism',
    name: 'Prism Ricochet',
    tagline: 'Optical mirror laser geometry',
    category: 'Physics',
    levelKey: 'prismRicochetLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'circuit',
    name: 'Circuit Surge',
    tagline: 'High-voltage zero-cross flow',
    category: 'Strategy',
    levelKey: 'circuitSurgeLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'rift',
    name: 'Mental Rift',
    tagline: '3D constellation rotation IQ',
    category: 'Memory',
    levelKey: 'mentalRiftLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'quantum',
    name: 'Quantum Split',
    tagline: 'Dual-orb simultaneous lanes',
    category: 'Speed',
    levelKey: 'quantumSplitLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'nodehack',
    name: 'Node Hack',
    tagline: 'Neural graph polarity breach',
    category: 'Logic',
    levelKey: 'nodeHackLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'chrono',
    name: 'Chrono Slice',
    tagline: 'Micro-window pendulum dial',
    category: 'Speed',
    levelKey: 'chronoSliceLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'flux',
    name: 'Flux Balance',
    tagline: 'Multi-weight torque equilibrium',
    category: 'Physics',
    levelKey: 'fluxBalanceLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'echochord',
    name: 'Echo Chord',
    tagline: '6-pad audio-visual memory',
    category: 'Memory',
    levelKey: 'echoChordLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'vortex',
    name: 'Vortex Escape',
    tagline: 'Gravity well orbit slingshot',
    category: 'Physics',
    levelKey: 'vortexEscapeLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'logicgate',
    name: 'Logic Gate',
    tagline: 'AND · OR · XOR · NOT circuit',
    category: 'Logic',
    levelKey: 'logicGateLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'glyph',
    name: 'Glyph Shift',
    tagline: '2D Rubik titanium matrix',
    category: 'Strategy',
    levelKey: 'glyphShiftLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'pulsedodge',
    name: 'Pulse Dodge',
    tagline: 'Telegraphed wave evasion',
    category: 'Speed',
    levelKey: 'pulseDodgeLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
  {
    id: 'chess',
    name: 'Astra Chess Blitz',
    tagline: '5×5 & 6×6 tactical mate puzzles',
    category: 'Strategy',
    levelKey: 'chessBlitzLevel',
    totalLevels: 100,
    isCanvas60: true,
  },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampLevel(level: number): number {
  return Math.max(1, Math.min(100, Math.floor(level)));
}

const DIR_DELTA: Record<Direction, GridPoint> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const ALL_DIRS: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

// ============================================================================
// GAME 4: CIPHER LOCK (Logic, 100 Levels — Mastermind Vault Code Breaker)
// ============================================================================
export interface CipherLockLevel {
  level: number;
  tier: DifficultyTier;
  codeLength: number;
  maxDigit: number; // digits 0..maxDigit inclusive
  allowRepeats: boolean;
  maxAttempts: number;
  secret: number[];
}

export interface CipherGuessResult {
  guess: number[];
  gold: number; // exact digit + exact position
  platinum: number; // right digit, wrong position
  won: boolean;
}

export function generateCipherLockLevel(rawLevel: number): CipherLockLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 6311 + 881);

  const codeLength =
    tier === 'EASY' ? 3 : tier === 'MEDIUM' ? 4 : tier === 'HARD' ? 4 : 5;
  const maxDigit =
    tier === 'EASY' ? 6 : tier === 'MEDIUM' ? 7 : 9;
  const allowRepeats = tier === 'HARD' || tier === 'GRANDMASTER';
  const maxAttempts =
    tier === 'EASY' ? 6 : tier === 'MEDIUM' ? 7 : tier === 'HARD' ? 7 : 8;

  const secret: number[] = [];
  if (allowRepeats) {
    for (let i = 0; i < codeLength; i++) {
      secret.push(Math.floor(rand() * (maxDigit + 1)));
    }
  } else {
    const pool = Array.from({ length: maxDigit + 1 }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (let i = 0; i < codeLength; i++) {
      secret.push(pool[i]);
    }
  }

  return {
    level,
    tier,
    codeLength,
    maxDigit,
    allowRepeats,
    maxAttempts,
    secret,
  };
}

export function evaluateCipherGuess(secret: number[], guess: number[]): CipherGuessResult {
  const len = secret.length;
  let gold = 0;
  const secretRem: number[] = [];
  const guessRem: number[] = [];

  for (let i = 0; i < len; i++) {
    if (guess[i] === secret[i]) {
      gold++;
    } else {
      secretRem.push(secret[i]);
      guessRem.push(guess[i]);
    }
  }

  const freq = new Map<number, number>();
  for (const d of secretRem) {
    freq.set(d, (freq.get(d) ?? 0) + 1);
  }

  let platinum = 0;
  for (const d of guessRem) {
    const count = freq.get(d) ?? 0;
    if (count > 0) {
      platinum++;
      freq.set(d, count - 1);
    }
  }

  return {
    guess: [...guess],
    gold,
    platinum,
    won: gold === len,
  };
}

// ============================================================================
// GAME 5: SHADOW PATH (Memory, 100 Levels — Vanishing Gold Path Over Mines)
// ============================================================================
export interface ShadowPathLevel {
  level: number;
  tier: DifficultyTier;
  size: number;
  previewMs: number;
  path: GridPoint[]; // ordered from start (index 0) to Astra Core (last index)
  start: GridPoint;
  core: GridPoint;
}

export function generateShadowPathLevel(rawLevel: number): ShadowPathLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 9157 + 2027);

  const size =
    tier === 'EASY' ? 4 : tier === 'MEDIUM' ? 5 : tier === 'HARD' ? 6 : 7;
  const previewMs =
    tier === 'EASY' ? 2800 : tier === 'MEDIUM' ? 2500 : tier === 'HARD' ? 2200 : 2000;
  const targetLen =
    tier === 'EASY'
      ? Math.min(7, 5 + Math.floor(level / 4))
      : tier === 'MEDIUM'
        ? Math.min(11, 7 + Math.floor((level - 11) / 6))
        : tier === 'HARD'
          ? Math.min(15, 10 + Math.floor((level - 36) / 7))
          : Math.min(20, 14 + Math.floor((level - 71) / 5));

  const start: GridPoint = { x: 0, y: Math.floor(rand() * size) };
  let bestPath: GridPoint[] = [];

  for (let trial = 0; trial < 40; trial++) {
    const visited = new Set<string>([pointKey(start)]);
    const path: GridPoint[] = [start];

    const dfs = (curr: GridPoint): boolean => {
      if (path.length >= targetLen) {
        return curr.x >= Math.floor(size / 2);
      }

      const dirs = [...ALL_DIRS];
      for (let i = dirs.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
      }

      for (const dir of dirs) {
        const d = DIR_DELTA[dir];
        const nx = curr.x + d.x;
        const ny = curr.y + d.y;
        if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
        const nk = `${nx},${ny}`;
        if (visited.has(nk)) continue;

        // Avoid touching non-parent path tiles so the glowing trail stays visually crisp
        let touchesOther = false;
        for (const checkDir of ALL_DIRS) {
          const cd = DIR_DELTA[checkDir];
          const ax = nx + cd.x;
          const ay = ny + cd.y;
          if (ax === curr.x && ay === curr.y) continue;
          if (visited.has(`${ax},${ay}`)) {
            touchesOther = true;
            break;
          }
        }
        if (touchesOther) continue;

        visited.add(nk);
        path.push({ x: nx, y: ny });
        if (path.length > bestPath.length) {
          bestPath = [...path];
        }
        if (dfs({ x: nx, y: ny })) return true;
        path.pop();
        visited.delete(nk);
      }
      return false;
    };

    if (dfs(start)) {
      bestPath = path;
      break;
    }
  }

  // Fallback guaranteed deterministic snake path if DFS ended short
  if (bestPath.length < Math.min(5, size)) {
    bestPath = [];
    for (let x = 0; x < size; x++) {
      bestPath.push({ x, y: 0 });
    }
    for (let y = 1; y < Math.min(size, 3); y++) {
      bestPath.push({ x: size - 1, y });
    }
  }

  return {
    level,
    tier,
    size,
    previewMs,
    path: bestPath,
    start: bestPath[0],
    core: bestPath[bestPath.length - 1],
  };
}

export function isAdjacentGridPoint(a: GridPoint, b: GridPoint): boolean {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

// ============================================================================
// GAME 6: COLOR PARADOX (Speed, 100 Levels — Stroop Reflex + Reverse Traps)
// ============================================================================
export type ParadoxColorId = 'GOLD' | 'CRIMSON' | 'EMERALD' | 'CYAN' | 'VIOLET' | 'AMBER';

export interface ParadoxColorDef {
  id: ParadoxColorId;
  label: string;
  hex: string;
  lightHex: string; // higher contrast for Alabaster Light Mode
}

export const PARADOX_COLORS: Record<ParadoxColorId, ParadoxColorDef> = {
  GOLD: { id: 'GOLD', label: 'GOLD', hex: '#F3C969', lightHex: '#B68214' },
  CRIMSON: { id: 'CRIMSON', label: 'CRIMSON', hex: '#F87171', lightHex: '#C81E2B' },
  EMERALD: { id: 'EMERALD', label: 'EMERALD', hex: '#34D399', lightHex: '#0F7A53' },
  CYAN: { id: 'CYAN', label: 'CYAN', hex: '#38BDF8', lightHex: '#0369A1' },
  VIOLET: { id: 'VIOLET', label: 'VIOLET', hex: '#C084FC', lightHex: '#7E22CE' },
  AMBER: { id: 'AMBER', label: 'AMBER', hex: '#FB923C', lightHex: '#C2410C' },
};

export type ParadoxRuleType = 'MATCH_INK' | 'MATCH_WORD' | 'AVOID_BOTH' | 'REVERSE_TO_WORD' | 'REVERSE_TO_INK';

export interface ColorParadoxRound {
  roundIndex: number;
  wordColorId: ParadoxColorId;
  inkColorId: ParadoxColorId;
  rule: ParadoxRuleType;
  isCrimsonTrap: boolean;
  ruleLabel: string;
  ruleSubtext: string;
  options: ParadoxColorId[];
  validAnswers: ParadoxColorId[];
}

export interface ColorParadoxLevel {
  level: number;
  tier: DifficultyTier;
  targetStreak: number;
  timeLimitMs: number;
  palette: ParadoxColorId[];
  rounds: ColorParadoxRound[];
}

export function generateColorParadoxLevel(rawLevel: number): ColorParadoxLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 12983 + 551);

  const palette: ParadoxColorId[] =
    tier === 'EASY' || tier === 'MEDIUM'
      ? ['GOLD', 'CRIMSON', 'EMERALD', 'CYAN']
      : tier === 'HARD'
        ? ['GOLD', 'CRIMSON', 'EMERALD', 'CYAN', 'VIOLET']
        : ['GOLD', 'CRIMSON', 'EMERALD', 'CYAN', 'VIOLET', 'AMBER'];

  const targetStreak =
    tier === 'EASY'
      ? 5 + Math.floor(level / 5)
      : tier === 'MEDIUM'
        ? 7 + Math.floor((level - 11) / 10)
        : tier === 'HARD'
          ? 9 + Math.floor((level - 36) / 12)
          : 11 + Math.floor((level - 71) / 10);

  const timeLimitMs =
    tier === 'EASY'
      ? 18000
      : tier === 'MEDIUM'
        ? 17500
        : tier === 'HARD'
          ? 17000
          : 16500;

  const totalRounds = targetStreak + 20;
  const rounds: ColorParadoxRound[] = [];

  for (let i = 0; i < totalRounds; i++) {
    const wordIdx = Math.floor(rand() * palette.length);
    let inkIdx = Math.floor(rand() * palette.length);
    if (inkIdx === wordIdx) {
      inkIdx = (inkIdx + 1) % palette.length;
    }
    const wordColorId = palette[wordIdx];
    const inkColorId = palette[inkIdx];

    let rule: ParadoxRuleType = rand() < 0.55 ? 'MATCH_INK' : 'MATCH_WORD';
    if (tier === 'MEDIUM' && rand() < 0.35) {
      rule = 'AVOID_BOTH';
    } else if (tier === 'HARD') {
      const roll = rand();
      if (roll < 0.28) rule = 'AVOID_BOTH';
      else if (roll < 0.48) rule = 'REVERSE_TO_WORD';
      else if (roll < 0.65) rule = 'REVERSE_TO_INK';
    } else if (tier === 'GRANDMASTER') {
      const roll = rand();
      if (roll < 0.34) rule = 'AVOID_BOTH';
      else if (roll < 0.56) rule = 'REVERSE_TO_WORD';
      else if (roll < 0.78) rule = 'REVERSE_TO_INK';
    }

    // Build 4 button options (always including word, ink, and at least 2 others for AVOID_BOTH)
    const optionSet = new Set<ParadoxColorId>([wordColorId, inkColorId]);
    const shuffledPool = [...palette];
    for (let s = shuffledPool.length - 1; s > 0; s--) {
      const j = Math.floor(rand() * (s + 1));
      [shuffledPool[s], shuffledPool[j]] = [shuffledPool[j], shuffledPool[s]];
    }
    for (const c of shuffledPool) {
      if (optionSet.size >= 4) break;
      optionSet.add(c);
    }
    const options = Array.from(optionSet);
    for (let s = options.length - 1; s > 0; s--) {
      const j = Math.floor(rand() * (s + 1));
      [options[s], options[j]] = [options[j], options[s]];
    }

    let isCrimsonTrap = false;
    let ruleLabel = 'Match INK COLOR';
    let ruleSubtext = 'Tap the color of the painted letters.';
    let validAnswers: ParadoxColorId[] = [inkColorId];

    if (rule === 'MATCH_WORD') {
      ruleLabel = 'Match WORD TEXT';
      ruleSubtext = 'Ignore ink — read the spelled word.';
      validAnswers = [wordColorId];
    } else if (rule === 'AVOID_BOTH') {
      isCrimsonTrap = true;
      ruleLabel = 'CRIMSON TRAP · AVOID BOTH';
      ruleSubtext = 'Tap a color that is NEITHER the word nor the ink.';
      validAnswers = options.filter((c) => c !== wordColorId && c !== inkColorId);
    } else if (rule === 'REVERSE_TO_WORD') {
      isCrimsonTrap = true;
      ruleLabel = 'CRIMSON REVERSE · NOT INK → WORD';
      ruleSubtext = 'Rule inverted — tap the spelled WORD text.';
      validAnswers = [wordColorId];
    } else if (rule === 'REVERSE_TO_INK') {
      isCrimsonTrap = true;
      ruleLabel = 'CRIMSON REVERSE · NOT WORD → INK';
      ruleSubtext = 'Rule inverted — tap the painted INK color.';
      validAnswers = [inkColorId];
    }

    rounds.push({
      roundIndex: i,
      wordColorId,
      inkColorId,
      rule,
      isCrimsonTrap,
      ruleLabel,
      ruleSubtext,
      options,
      validAnswers,
    });
  }

  return {
    level,
    tier,
    targetStreak,
    timeLimitMs,
    palette,
    rounds,
  };
}

export function evaluateParadoxChoice(
  round: ColorParadoxRound,
  chosen: ParadoxColorId,
): boolean {
  return round.validAnswers.includes(chosen);
}

// ============================================================================
// GAME 7: SIGNAL SPLIT (Spatial, 100 Levels — Laser Mirror & Splitter Grid)
// Guaranteed 100% solvable by building forward from Emitter & verifying ray-trace!
// ============================================================================
export type BeamColor = 'GOLD' | 'CYAN';
export type SignalPieceKind = 'MIRROR' | 'SPLITTER' | 'PRISM';

export interface SignalPiece {
  x: number;
  y: number;
  kind: SignalPieceKind;
  initialOrientation: 0 | 1; // 0 = '/', 1 = '\'
  solutionOrientation: 0 | 1;
}

export interface SignalReceiver {
  x: number;
  y: number;
  requiredColor: BeamColor;
}

export interface SignalSplitLevel {
  level: number;
  tier: DifficultyTier;
  size: number;
  emitter: { x: number; y: number; dir: Direction };
  pieces: SignalPiece[];
  receivers: SignalReceiver[];
  blockers: string[];
  dualColor: boolean;
}

export interface BeamSegment {
  from: GridPoint;
  to: GridPoint;
  color: BeamColor;
}

export interface SignalTraceResult {
  segments: BeamSegment[];
  litReceiverKeys: string[];
  solved: boolean;
}

function reflectDir(dir: Direction, orientation: 0 | 1): Direction {
  // orientation 0 = '/' ; orientation 1 = '\'
  if (orientation === 0) {
    if (dir === 'RIGHT') return 'UP';
    if (dir === 'UP') return 'RIGHT';
    if (dir === 'LEFT') return 'DOWN';
    return 'LEFT';
  }
  if (dir === 'RIGHT') return 'DOWN';
  if (dir === 'DOWN') return 'RIGHT';
  if (dir === 'LEFT') return 'UP';
  return 'LEFT';
}

export function traceSignalBeams(
  level: SignalSplitLevel,
  orientations: Record<string, 0 | 1>,
): SignalTraceResult {
  const pieceMap = new Map<string, SignalPiece>();
  for (const p of level.pieces) {
    pieceMap.set(`${p.x},${p.y}`, p);
  }
  const blockerSet = new Set(level.blockers);
  const receiverMap = new Map<string, SignalReceiver>();
  for (const r of level.receivers) {
    receiverMap.set(`${r.x},${r.y}`, r);
  }

  const segments: BeamSegment[] = [];
  const litReceiverKeys = new Set<string>();
  const visitedStates = new Set<string>();

  const queue: Array<{ x: number; y: number; dir: Direction; color: BeamColor }> = [
    { x: level.emitter.x, y: level.emitter.y, dir: level.emitter.dir, color: 'GOLD' },
  ];

  let safety = 0;
  while (queue.length > 0 && safety < 240) {
    safety++;
    const ray = queue.shift()!;
    const stateKey = `${ray.x},${ray.y},${ray.dir},${ray.color}`;
    if (visitedStates.has(stateKey)) continue;
    visitedStates.add(stateKey);

    const d = DIR_DELTA[ray.dir];
    let cx = ray.x;
    let cy = ray.y;
    const startPt: GridPoint = { x: cx, y: cy };

    while (true) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (nx < 0 || nx >= level.size || ny < 0 || ny >= level.size) {
        if (cx !== startPt.x || cy !== startPt.y) {
          segments.push({ from: startPt, to: { x: cx, y: cy }, color: ray.color });
        }
        break;
      }

      const nk = `${nx},${ny}`;
      if (blockerSet.has(nk)) {
        if (cx !== startPt.x || cy !== startPt.y) {
          segments.push({ from: startPt, to: { x: cx, y: cy }, color: ray.color });
        }
        break;
      }

      cx = nx;
      cy = ny;

      const rec = receiverMap.get(nk);
      if (rec) {
        segments.push({ from: startPt, to: { x: cx, y: cy }, color: ray.color });
        if (rec.requiredColor === ray.color) {
          litReceiverKeys.add(nk);
        }
        break;
      }

      const piece = pieceMap.get(nk);
      if (piece) {
        segments.push({ from: startPt, to: { x: cx, y: cy }, color: ray.color });
        const orient = orientations[nk] ?? piece.initialOrientation;
        const bouncedDir = reflectDir(ray.dir, orient);
        if (piece.kind === 'MIRROR') {
          queue.push({ x: cx, y: cy, dir: bouncedDir, color: ray.color });
        } else if (piece.kind === 'SPLITTER') {
          queue.push({ x: cx, y: cy, dir: ray.dir, color: ray.color });
          queue.push({ x: cx, y: cy, dir: bouncedDir, color: ray.color });
        } else {
          // PRISM: straight stays GOLD/current, reflected shifts to CYAN!
          queue.push({ x: cx, y: cy, dir: ray.dir, color: ray.color });
          queue.push({ x: cx, y: cy, dir: bouncedDir, color: 'CYAN' });
        }
        break;
      }
    }
  }

  const solved =
    level.receivers.length > 0 &&
    level.receivers.every((r) => litReceiverKeys.has(`${r.x},${r.y}`));

  return {
    segments,
    litReceiverKeys: Array.from(litReceiverKeys),
    solved,
  };
}

export function generateSignalSplitLevel(rawLevel: number): SignalSplitLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 15401 + 709);

  const size = tier === 'EASY' ? 5 : tier === 'MEDIUM' ? 6 : tier === 'HARD' ? 6 : 7;
  const dualColor = tier === 'GRANDMASTER';
  const targetReceivers =
    tier === 'EASY' ? 1 : tier === 'MEDIUM' ? 2 : tier === 'HARD' ? (level < 55 ? 2 : 3) : 3;
  const blockerTarget =
    tier === 'EASY' ? 2 : tier === 'MEDIUM' ? 4 : tier === 'HARD' ? 5 : 7;

  // Try deterministic branching optical layouts until we get a clean, verified, non-trivial puzzle
  for (let attempt = 0; attempt < 60; attempt++) {
    const emitterY = Math.floor(rand() * size);
    const emitter = { x: 0, y: emitterY, dir: 'RIGHT' as Direction };

    const occupied = new Set<string>([`${emitter.x},${emitter.y}`]);
    const beamCells = new Set<string>([`${emitter.x},${emitter.y}`]);
    const pieces: SignalPiece[] = [];
    const receivers: SignalReceiver[] = [];

    interface BranchSeed {
      x: number;
      y: number;
      dir: Direction;
      color: BeamColor;
      turnsLeft: number;
      canSplit: boolean;
    }

    const branches: BranchSeed[] = [
      {
        x: emitter.x,
        y: emitter.y,
        dir: emitter.dir,
        color: 'GOLD',
        turnsLeft: tier === 'EASY' ? 2 : 2,
        canSplit: targetReceivers > 1,
      },
    ];

    let splitUsed = 0;
    const maxSplits = targetReceivers - 1;
    let valid = true;

    while (branches.length > 0 && receivers.length < targetReceivers) {
      const b = branches.shift()!;
      const d = DIR_DELTA[b.dir];

      // Collect reachable unoccupied cells along ray direction
      const candidates: GridPoint[] = [];
      let cx = b.x + d.x;
      let cy = b.y + d.y;
      while (cx >= 0 && cx < size && cy >= 0 && cy < size) {
        const k = `${cx},${cy}`;
        if (occupied.has(k)) break;
        candidates.push({ x: cx, y: cy });
        cx += d.x;
        cy += d.y;
      }

      if (candidates.length === 0) {
        valid = false;
        break;
      }

      const shouldSplit =
        b.canSplit &&
        splitUsed < maxSplits &&
        candidates.length >= 2;

      if (shouldSplit) {
        // Pick an interior cell so straight beam can keep going AND perpendicular beam has room
        const interior = candidates.slice(0, candidates.length - 1);
        const pick = interior[Math.floor(rand() * interior.length)];

        // Choose orientation 0 or 1 that points into at least 1 free cell
        const orients: Array<0 | 1> = rand() < 0.5 ? [0, 1] : [1, 0];
        let chosenOrient: 0 | 1 | null = null;
        for (const o of orients) {
          const rDir = reflectDir(b.dir, o);
          const rd = DIR_DELTA[rDir];
          const rx = pick.x + rd.x;
          const ry = pick.y + rd.y;
          if (
            rx >= 0 &&
            rx < size &&
            ry >= 0 &&
            ry < size &&
            !occupied.has(`${rx},${ry}`)
          ) {
            chosenOrient = o;
            break;
          }
        }

        if (chosenOrient !== null) {
          // Mark beam trail up to pick
          let tx = b.x + d.x;
          let ty = b.y + d.y;
          while (tx !== pick.x || ty !== pick.y) {
            beamCells.add(`${tx},${ty}`);
            tx += d.x;
            ty += d.y;
          }
          occupied.add(`${pick.x},${pick.y}`);
          beamCells.add(`${pick.x},${pick.y}`);

          const usePrism = dualColor && splitUsed === 0;
          pieces.push({
            x: pick.x,
            y: pick.y,
            kind: usePrism ? 'PRISM' : 'SPLITTER',
            initialOrientation: chosenOrient,
            solutionOrientation: chosenOrient,
          });
          splitUsed++;

          const reflectedDir = reflectDir(b.dir, chosenOrient);
          branches.push({
            x: pick.x,
            y: pick.y,
            dir: b.dir,
            color: b.color,
            turnsLeft: 1,
            canSplit: splitUsed < maxSplits,
          });
          branches.push({
            x: pick.x,
            y: pick.y,
            dir: reflectedDir,
            color: usePrism ? 'CYAN' : b.color,
            turnsLeft: 1,
            canSplit: false,
          });
          continue;
        }
      }

      if (b.turnsLeft > 0 && candidates.length >= 1) {
        // Pick a cell that has a free perpendicular neighbor for a mirror turn
        const shuffled = [...candidates];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }

        let placedMirror = false;
        for (const pick of shuffled) {
          const orients: Array<0 | 1> = rand() < 0.5 ? [0, 1] : [1, 0];
          for (const o of orients) {
            const rDir = reflectDir(b.dir, o);
            const rd = DIR_DELTA[rDir];
            const rx = pick.x + rd.x;
            const ry = pick.y + rd.y;
            if (
              rx >= 0 &&
              rx < size &&
              ry >= 0 &&
              ry < size &&
              !occupied.has(`${rx},${ry}`)
            ) {
              let tx = b.x + d.x;
              let ty = b.y + d.y;
              while (tx !== pick.x || ty !== pick.y) {
                beamCells.add(`${tx},${ty}`);
                tx += d.x;
                ty += d.y;
              }
              occupied.add(`${pick.x},${pick.y}`);
              beamCells.add(`${pick.x},${pick.y}`);
              pieces.push({
                x: pick.x,
                y: pick.y,
                kind: 'MIRROR',
                initialOrientation: o,
                solutionOrientation: o,
              });
              branches.push({
                x: pick.x,
                y: pick.y,
                dir: rDir,
                color: b.color,
                turnsLeft: b.turnsLeft - 1,
                canSplit: false,
              });
              placedMirror = true;
              break;
            }
          }
          if (placedMirror) break;
        }

        if (placedMirror) continue;
      }

      // Terminate this branch with a Receiver at the farthest candidate cell
      const endPt = candidates[candidates.length - 1];
      let tx = b.x + d.x;
      let ty = b.y + d.y;
      while (tx !== endPt.x || ty !== endPt.y) {
        beamCells.add(`${tx},${ty}`);
        tx += d.x;
        ty += d.y;
      }
      occupied.add(`${endPt.x},${endPt.y}`);
      beamCells.add(`${endPt.x},${endPt.y}`);
      receivers.push({
        x: endPt.x,
        y: endPt.y,
        requiredColor: b.color,
      });
    }

    if (!valid || receivers.length < targetReceivers || pieces.length < 2) {
      continue;
    }

    // Place blockers strictly outside beamCells & occupied
    const blockers: string[] = [];
    let guard = 0;
    while (blockers.length < blockerTarget && guard < 120) {
      guard++;
      const bx = Math.floor(rand() * size);
      const by = Math.floor(rand() * size);
      const bk = `${bx},${by}`;
      if (beamCells.has(bk) || occupied.has(bk) || blockers.includes(bk)) continue;
      blockers.push(bk);
    }

    // Scramble orientations so puzzle starts unsolved
    const scrambledPieces: SignalPiece[] = pieces.map((p, idx) => ({
      ...p,
      initialOrientation:
        idx % 2 === 0 || rand() < 0.65
          ? ((p.solutionOrientation === 0 ? 1 : 0) as 0 | 1)
          : p.solutionOrientation,
    }));

    const candidateLevel: SignalSplitLevel = {
      level,
      tier,
      size,
      emitter,
      pieces: scrambledPieces,
      receivers,
      blockers,
      dualColor: dualColor && receivers.some((r) => r.requiredColor === 'CYAN'),
    };

    const solutionMap: Record<string, 0 | 1> = {};
    const initialMap: Record<string, 0 | 1> = {};
    for (const p of scrambledPieces) {
      solutionMap[`${p.x},${p.y}`] = p.solutionOrientation;
      initialMap[`${p.x},${p.y}`] = p.initialOrientation;
    }

    const solvedCheck = traceSignalBeams(candidateLevel, solutionMap);
    const initialCheck = traceSignalBeams(candidateLevel, initialMap);
    if (solvedCheck.solved && !initialCheck.solved) {
      return candidateLevel;
    }
  }

  // Deterministic rock-solid fallback layout (always solvable!)
  const fallbackPieces: SignalPiece[] = [
    { x: size - 2, y: 0, kind: 'MIRROR', initialOrientation: 0, solutionOrientation: 1 },
    { x: size - 2, y: size - 2, kind: 'MIRROR', initialOrientation: 1, solutionOrientation: 0 },
  ];
  return {
    level,
    tier,
    size,
    emitter: { x: 0, y: 0, dir: 'RIGHT' },
    pieces: fallbackPieces,
    receivers: [{ x: 1, y: size - 2, requiredColor: 'GOLD' }],
    blockers: [`2,2`],
    dualColor: false,
  };
}

// ============================================================================
// GAME 8: ZERO-SUM GRID (Logic, 100 Levels — Exact Row/Column Target Sums)
// Guaranteed 100% solvable by deriving row/col targets from a valid subset mask!
// ============================================================================
export interface ZeroSumGridLevel {
  level: number;
  tier: DifficultyTier;
  size: number;
  values: number[][]; // [row][col]
  rowTargets: number[];
  colTargets: number[];
  solutionMask: boolean[][];
  hasNegatives: boolean;
}

export interface ZeroSumEvaluation {
  rowSums: number[];
  colSums: number[];
  rowMatched: boolean[];
  colMatched: boolean[];
  solved: boolean;
}

export function generateZeroSumGridLevel(rawLevel: number): ZeroSumGridLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 19301 + 419);

  const size =
    tier === 'EASY' ? 3 : tier === 'MEDIUM' ? 4 : tier === 'HARD' ? 4 : 5;
  const hasNegatives = tier === 'HARD' || tier === 'GRANDMASTER';

  const pickVal = (): number => {
    if (!hasNegatives) {
      const maxVal = tier === 'EASY' ? 8 : 11;
      return 1 + Math.floor(rand() * maxVal);
    }
    const minVal = tier === 'HARD' ? -6 : -9;
    const maxVal = tier === 'HARD' ? 9 : 12;
    let v = 0;
    while (v === 0) {
      v = minVal + Math.floor(rand() * (maxVal - minVal + 1));
    }
    return v;
  };

  for (let trial = 0; trial < 30; trial++) {
    const values: number[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => pickVal()),
    );

    const solutionMask: boolean[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => rand() < 0.5),
    );

    // Ensure every row & col has at least one active and one inactive tile
    for (let r = 0; r < size; r++) {
      const activeCount = solutionMask[r].filter(Boolean).length;
      if (activeCount === 0) solutionMask[r][Math.floor(rand() * size)] = true;
      if (activeCount === size) solutionMask[r][Math.floor(rand() * size)] = false;
    }
    for (let c = 0; c < size; c++) {
      let activeCount = 0;
      for (let r = 0; r < size; r++) if (solutionMask[r][c]) activeCount++;
      if (activeCount === 0) solutionMask[Math.floor(rand() * size)][c] = true;
      if (activeCount === size) solutionMask[Math.floor(rand() * size)][c] = false;
    }

    const rowTargets = Array.from({ length: size }, (_, r) =>
      values[r].reduce((acc, v, c) => acc + (solutionMask[r][c] ? v : 0), 0),
    );
    const colTargets = Array.from({ length: size }, (_, c) => {
      let sum = 0;
      for (let r = 0; r < size; r++) {
        if (solutionMask[r][c]) sum += values[r][c];
      }
      return sum;
    });

    const nonZeroTargets =
      rowTargets.filter((t) => t !== 0).length + colTargets.filter((t) => t !== 0).length;
    if (nonZeroTargets >= size) {
      return {
        level,
        tier,
        size,
        values,
        rowTargets,
        colTargets,
        solutionMask,
        hasNegatives,
      };
    }
  }

  // Fallback
  const values = [
    [2, 5, 3],
    [4, 1, 6],
    [7, 2, 1],
  ];
  const solutionMask = [
    [true, false, true],
    [false, true, true],
    [true, true, false],
  ];
  return {
    level,
    tier,
    size: 3,
    values,
    rowTargets: [5, 7, 9],
    colTargets: [9, 3, 9],
    solutionMask,
    hasNegatives: false,
  };
}

export function evaluateZeroSumGrid(
  lvl: ZeroSumGridLevel,
  activeMask: boolean[][],
): ZeroSumEvaluation {
  const rowSums = Array.from({ length: lvl.size }, (_, r) =>
    lvl.values[r].reduce((acc, v, c) => acc + (activeMask[r]?.[c] ? v : 0), 0),
  );
  const colSums = Array.from({ length: lvl.size }, (_, c) => {
    let sum = 0;
    for (let r = 0; r < lvl.size; r++) {
      if (activeMask[r]?.[c]) sum += lvl.values[r][c];
    }
    return sum;
  });

  const rowMatched = rowSums.map((s, i) => s === lvl.rowTargets[i]);
  const colMatched = colSums.map((s, i) => s === lvl.colTargets[i]);
  const solved = rowMatched.every(Boolean) && colMatched.every(Boolean);

  return { rowSums, colSums, rowMatched, colMatched, solved };
}

// ============================================================================
// GAME 9: TIME ECHO (Spatial, 100 Levels — Outrun Your Past Shadow Clones)
// Guaranteed 100% solvable via BFS path verification!
// ============================================================================
export interface TimeEchoLevel {
  level: number;
  tier: DifficultyTier;
  size: number;
  walls: string[];
  start: GridPoint;
  portal: GridPoint;
  echoInterval: number; // spawn a new Shadow Echo every N moves
  parMoves: number;
}

export interface TimeEchoClone {
  id: number;
  historyIndex: number;
  pos: GridPoint;
}

export interface TimeEchoState {
  pos: GridPoint;
  history: GridPoint[];
  echoes: TimeEchoClone[];
  moves: number;
  won: boolean;
  collided: boolean;
}

export function generateTimeEchoLevel(rawLevel: number): TimeEchoLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 22619 + 997);

  const size =
    tier === 'EASY' ? 5 : tier === 'MEDIUM' ? 6 : tier === 'HARD' ? 6 : 7;
  const echoInterval = tier === 'EASY' || tier === 'MEDIUM' ? 3 : 2;
  const wallTarget =
    tier === 'EASY'
      ? 3 + (level % 3)
      : tier === 'MEDIUM'
        ? 6 + Math.floor((level - 11) / 8)
        : tier === 'HARD'
          ? 8 + Math.floor((level - 36) / 10)
          : 12 + Math.floor((level - 71) / 8);

  const start: GridPoint = { x: 0, y: 0 };
  const portal: GridPoint = { x: size - 1, y: size - 1 };

  let bestWalls = new Set<string>();
  let bestDist = (size - 1) * 2;

  for (let trial = 0; trial < 28; trial++) {
    const wallSet = new Set<string>();
    let tries = 0;
    while (wallSet.size < wallTarget && tries < 180) {
      tries++;
      const wx = Math.floor(rand() * size);
      const wy = Math.floor(rand() * size);
      if ((wx === start.x && wy === start.y) || (wx === portal.x && wy === portal.y)) continue;
      wallSet.add(`${wx},${wy}`);
    }

    // BFS shortest path from start to portal
    const dist = new Map<string, number>([[pointKey(start), 0]]);
    const queue: GridPoint[] = [start];
    let portalDist = -1;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const cd = dist.get(pointKey(curr)) ?? 0;
      if (curr.x === portal.x && curr.y === portal.y) {
        portalDist = cd;
        break;
      }
      for (const dir of ALL_DIRS) {
        const d = DIR_DELTA[dir];
        const nx = curr.x + d.x;
        const ny = curr.y + d.y;
        if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
        const nk = `${nx},${ny}`;
        if (wallSet.has(nk) || dist.has(nk)) continue;
        dist.set(nk, cd + 1);
        queue.push({ x: nx, y: ny });
      }
    }

    if (portalDist > 0 && portalDist >= bestDist) {
      bestDist = portalDist;
      bestWalls = wallSet;
      if (portalDist >= (size - 1) * 2 + (tier === 'EASY' ? 0 : 2)) break;
    }
  }

  return {
    level,
    tier,
    size,
    walls: Array.from(bestWalls),
    start,
    portal,
    echoInterval,
    parMoves: bestDist,
  };
}

export function createInitialTimeEchoState(lvl: TimeEchoLevel): TimeEchoState {
  return {
    pos: { ...lvl.start },
    history: [{ ...lvl.start }],
    echoes: [],
    moves: 0,
    won: false,
    collided: false,
  };
}

export function stepTimeEcho(
  lvl: TimeEchoLevel,
  state: TimeEchoState,
  dir: Direction,
): TimeEchoState {
  if (state.won || state.collided) return state;
  const d = DIR_DELTA[dir];
  const nx = state.pos.x + d.x;
  const ny = state.pos.y + d.y;
  if (nx < 0 || nx >= lvl.size || ny < 0 || ny >= lvl.size) return state;
  if (lvl.walls.includes(`${nx},${ny}`)) return state;

  const nextPos: GridPoint = { x: nx, y: ny };
  const nextMoves = state.moves + 1;
  const nextHistory = [...state.history, nextPos];

  // Advance every existing Shadow Echo by 1 step along player's recorded history
  const movedEchoes: TimeEchoClone[] = state.echoes.map((echo) => {
    const nextIdx = Math.min(echo.historyIndex + 1, nextHistory.length - 1);
    return {
      ...echo,
      historyIndex: nextIdx,
      pos: { ...nextHistory[nextIdx] },
    };
  });

  // Spawn a brand-new Shadow Echo at Start every echoInterval moves
  if (nextMoves % lvl.echoInterval === 0) {
    movedEchoes.push({
      id: movedEchoes.length + 1,
      historyIndex: 0,
      pos: { ...nextHistory[0] },
    });
  }

  // Check collision (landing on same cell OR head-on swap with an echo)
  let collided = false;
  for (let i = 0; i < movedEchoes.length; i++) {
    const after = movedEchoes[i];
    const before = state.echoes[i];
    if (after.pos.x === nextPos.x && after.pos.y === nextPos.y) {
      collided = true;
      break;
    }
    if (
      before &&
      before.pos.x === nextPos.x &&
      before.pos.y === nextPos.y &&
      after.pos.x === state.pos.x &&
      after.pos.y === state.pos.y
    ) {
      collided = true;
      break;
    }
  }

  const won = !collided && nextPos.x === lvl.portal.x && nextPos.y === lvl.portal.y;

  return {
    pos: nextPos,
    history: nextHistory,
    echoes: movedEchoes,
    moves: nextMoves,
    won,
    collided,
  };
}

// ============================================================================
// GAME 10: PATTERN FORGE (Logic, 100 Levels — 3x3 Geometric Raven Matrix)
// Crisp deterministic SVG patterns: Shape Cycles, Rotations, Counts, XOR Grids!
// ============================================================================
export type ForgeShape = 'circle' | 'triangle' | 'square' | 'diamond' | 'hex' | 'star';
export type ForgeFill = 'solid' | 'outline' | 'dual';
export type ForgeAccent = 'gold' | 'platinum' | 'cyan';

export interface ForgeCellSpec {
  mode: 'GEOMETRIC' | 'XOR_GRID';
  // Geometric mode properties
  shape?: ForgeShape;
  count?: number; // 1..4
  rotation?: number; // degrees
  fill?: ForgeFill;
  accent?: ForgeAccent;
  innerDot?: boolean;
  // XOR_GRID mode properties (3x3 mini-grid = 9 booleans)
  bits?: boolean[];
}

export interface PatternForgeLevel {
  level: number;
  tier: DifficultyTier;
  matrix: (ForgeCellSpec | null)[][]; // 3x3 with [2][2] === null
  options: ForgeCellSpec[]; // 4 distinct options
  correctIndex: number;
  ruleSummary: string;
}

const FORGE_SHAPES: ForgeShape[] = ['triangle', 'square', 'diamond', 'hex', 'star', 'circle'];
const FORGE_FILLS: ForgeFill[] = ['solid', 'outline', 'dual'];
const FORGE_ACCENTS: ForgeAccent[] = ['gold', 'platinum', 'cyan'];

function serializeForgeCell(cell: ForgeCellSpec): string {
  if (cell.mode === 'XOR_GRID') {
    return `XOR:${(cell.bits ?? []).map((b) => (b ? '1' : '0')).join('')}:${cell.accent ?? 'gold'}`;
  }
  return `GEO:${cell.shape}:${cell.count}:${(cell.rotation ?? 0) % 360}:${cell.fill}:${cell.accent}:${cell.innerDot ? 1 : 0}`;
}

function rotateBits90CW(bits: boolean[]): boolean[] {
  const out = Array(9).fill(false);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[c * 3 + (2 - r)] = bits[r * 3 + c];
    }
  }
  return out;
}

export function generatePatternForgeLevel(rawLevel: number): PatternForgeLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 27457 + 31337);

  let fullGrid: ForgeCellSpec[][] = [];
  let ruleSummary = '';

  const useXorMode =
    (tier === 'HARD' && level % 2 === 0) ||
    (tier === 'GRANDMASTER' && level % 3 !== 0);

  if (useXorMode) {
    const accent: ForgeAccent = tier === 'GRANDMASTER' ? 'cyan' : 'gold';
    const variant = level % 2; // 0 = Row XOR (Col 3 = Col 1 XOR Col 2), 1 = 90° CW Rotation per column
    if (variant === 0) {
      ruleSummary = 'Row XOR Overlay: Tile 3 keeps cells lit in Tile 1 OR Tile 2, never both.';
      fullGrid = Array.from({ length: 3 }, () => {
        const b1 = Array.from({ length: 9 }, () => rand() < 0.48);
        const b2 = Array.from({ length: 9 }, () => rand() < 0.48);
        // Ensure non-empty interesting XOR result
        b1[0] = true;
        b2[8] = true;
        const b3 = b1.map((v, i) => v !== b2[i]);
        return [
          { mode: 'XOR_GRID', bits: b1, accent },
          { mode: 'XOR_GRID', bits: b2, accent },
          { mode: 'XOR_GRID', bits: b3, accent },
        ];
      });
    } else {
      ruleSummary = '90° Clockwise Matrix Rotation across each row from left to right.';
      fullGrid = Array.from({ length: 3 }, () => {
        const b1 = Array.from({ length: 9 }, () => rand() < 0.42);
        // Break rotational symmetry so rotation is visually distinct
        b1[0] = true;
        b1[1] = true;
        b1[8] = false;
        b1[6] = false;
        const b2 = rotateBits90CW(b1);
        const b3 = rotateBits90CW(b2);
        return [
          { mode: 'XOR_GRID', bits: b1, accent },
          { mode: 'XOR_GRID', bits: b2, accent },
          { mode: 'XOR_GRID', bits: b3, accent },
        ];
      });
    }
  } else {
    // Pick 3 distinct directional/clear shapes for a Latin Square
    const pool = [...FORGE_SHAPES];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const shapes3 = pool.slice(0, 3);
    const baseRot = Math.floor(rand() * 4) * 90;
    const rotStep = tier === 'EASY' ? 90 : tier === 'MEDIUM' ? 90 : 45;
    const baseFillIdx = Math.floor(rand() * 3);
    const baseAccentIdx = Math.floor(rand() * 3);

    if (tier === 'EASY') {
      const ruleKind = level % 3;
      if (ruleKind === 0) {
        ruleSummary = 'Each row cycles through all 3 unique geometric shapes.';
        fullGrid = Array.from({ length: 3 }, (_, r) =>
          Array.from({ length: 3 }, (_, c) => ({
            mode: 'GEOMETRIC' as const,
            shape: shapes3[(r + c) % 3],
            count: 1,
            rotation: 0,
            fill: 'solid' as const,
            accent: 'gold' as const,
            innerDot: false,
          })),
        );
      } else if (ruleKind === 1) {
        ruleSummary = 'Element count increases +1 from left to right across every row.';
        fullGrid = Array.from({ length: 3 }, (_, r) =>
          Array.from({ length: 3 }, (_, c) => ({
            mode: 'GEOMETRIC' as const,
            shape: shapes3[r],
            count: c + 1,
            rotation: 0,
            fill: 'dual' as const,
            accent: FORGE_ACCENTS[(baseAccentIdx + r) % 3],
            innerDot: false,
          })),
        );
      } else {
        ruleSummary = 'Shape rotates +90° clockwise step-by-step across each row.';
        const rotShape: ForgeShape = level % 2 === 0 ? 'triangle' : 'star';
        fullGrid = Array.from({ length: 3 }, (_, r) =>
          Array.from({ length: 3 }, (_, c) => ({
            mode: 'GEOMETRIC' as const,
            shape: rotShape,
            count: 1,
            rotation: (baseRot + r * 90 + c * 90) % 360,
            fill: FORGE_FILLS[r % 3],
            accent: 'gold' as const,
            innerDot: false,
          })),
        );
      }
    } else if (tier === 'MEDIUM') {
      ruleSummary = 'Dual Rule: Shapes cycle as a Latin square AND count advances +1 across columns.';
      fullGrid = Array.from({ length: 3 }, (_, r) =>
        Array.from({ length: 3 }, (_, c) => ({
          mode: 'GEOMETRIC' as const,
          shape: shapes3[(r + c) % 3],
          count: ((r + c) % 3) + 1,
          rotation: 0,
          fill: FORGE_FILLS[(baseFillIdx + r) % 3],
          accent: FORGE_ACCENTS[(baseAccentIdx + c) % 3],
          innerDot: false,
        })),
      );
    } else {
      ruleSummary =
        tier === 'HARD'
          ? 'Triple Rule: Shape Latin square + Fill cycle + Accent shift across rows and columns.'
          : 'Grandmaster Matrix: Coupled Shape cycle + Count shift + Fill inversion + Core dot parity.';
      fullGrid = Array.from({ length: 3 }, (_, r) =>
        Array.from({ length: 3 }, (_, c) => ({
          mode: 'GEOMETRIC' as const,
          shape: shapes3[(r + c) % 3],
          count: tier === 'GRANDMASTER' ? ((r * 2 + c) % 3) + 1 : ((c + r) % 3) + 1,
          rotation: (baseRot + c * rotStep) % 360,
          fill: FORGE_FILLS[(baseFillIdx + r + c) % 3],
          accent: FORGE_ACCENTS[(baseAccentIdx + r * 2 + c) % 3],
          innerDot: tier === 'GRANDMASTER' ? (r + c) % 2 === 0 : false,
        })),
      );
    }
  }

  const answer = fullGrid[2][2];
  const answerKey = serializeForgeCell(answer);

  // Generate 3 unique near-miss distractors
  const distractors: ForgeCellSpec[] = [];
  const usedKeys = new Set<string>([answerKey]);

  let guard = 0;
  while (distractors.length < 3 && guard < 120) {
    guard++;
    let cand: ForgeCellSpec;
    if (answer.mode === 'XOR_GRID') {
      const bits = [...(answer.bits ?? Array(9).fill(false))];
      const flips = 1 + (guard % 2);
      for (let f = 0; f < flips; f++) {
        const idx = Math.floor(rand() * 9);
        bits[idx] = !bits[idx];
      }
      cand = { ...answer, bits };
    } else {
      cand = { ...answer };
      const mutation = guard % 5;
      if (mutation === 0) {
        cand.shape = FORGE_SHAPES[Math.floor(rand() * FORGE_SHAPES.length)];
      } else if (mutation === 1) {
        cand.count = 1 + Math.floor(rand() * 3);
      } else if (mutation === 2) {
        cand.fill = FORGE_FILLS[Math.floor(rand() * FORGE_FILLS.length)];
      } else if (mutation === 3) {
        cand.accent = FORGE_ACCENTS[Math.floor(rand() * FORGE_ACCENTS.length)];
      } else {
        cand.rotation = ((cand.rotation ?? 0) + 90 * (1 + Math.floor(rand() * 3))) % 360;
        cand.innerDot = !cand.innerDot;
      }
    }

    const key = serializeForgeCell(cand);
    if (!usedKeys.has(key)) {
      usedKeys.add(key);
      distractors.push(cand);
    }
  }

  const options = [answer, ...distractors];
  // Deterministically shuffle options and track exact correctIndex
  const indexed = options.map((opt, idx) => ({ opt, isCorrect: idx === 0 }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }

  const correctIndex = indexed.findIndex((item) => item.isCorrect);
  const matrix: (ForgeCellSpec | null)[][] = [
    [fullGrid[0][0], fullGrid[0][1], fullGrid[0][2]],
    [fullGrid[1][0], fullGrid[1][1], fullGrid[1][2]],
    [fullGrid[2][0], fullGrid[2][1], null],
  ];

  return {
    level,
    tier,
    matrix,
    options: indexed.map((item) => item.opt),
    correctIndex,
    ruleSummary,
  };
}
