export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type DifficultyTier = 'EASY' | 'MEDIUM' | 'HARD' | 'GRANDMASTER';

export interface GridPoint {
  x: number;
  y: number;
}

export interface TeleportPair {
  id: 'A' | 'B';
  a: GridPoint;
  b: GridPoint;
}

export function getDifficultyTier(rawLevel: number): {
  tier: DifficultyTier;
  label: string;
  range: string;
} {
  const lvl = clampLevel(rawLevel);
  if (lvl <= 10) return { tier: 'EASY', label: 'Easy Warm-Up', range: 'Lv. 1–10' };
  if (lvl <= 35) return { tier: 'MEDIUM', label: 'Medium Brain-Teaser', range: 'Lv. 11–35' };
  if (lvl <= 70) return { tier: 'HARD', label: 'Hard Strategist', range: 'Lv. 36–70' };
  return { tier: 'GRANDMASTER', label: 'Grandmaster Challenge', range: 'Lv. 71–100' };
}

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

const INVERSE_DIR: Record<Direction, Direction> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

export function pointKey(p: GridPoint): string {
  return `${p.x},${p.y}`;
}

// ============================================================================
// GAME 1: MIRROR SHIFT (Progressive 4-Tier Inverse Twin-Orb Puzzle, Lv 1..100)
// Guaranteed 100% solvable via BFS state-space reachability over (solar, lunar)!
// - Lv 1–10 (Easy): 5x5 grid, 1–2 walls, 3–5 optimal moves
// - Lv 11–35 (Medium): 6x6 grid, 4–6 blocker traps, 5–8 optimal moves
// - Lv 36–70 (Hard): 6x6/7x7 grid, 7–10 multi-wall geometry, 7–11 optimal moves
// - Lv 71–100 (Grandmaster): 7x7 grid, 10–14 asymmetric walls, 10–15 optimal moves
// ============================================================================
export interface MirrorShiftLevel {
  level: number;
  tier: DifficultyTier;
  size: number;
  walls: string[];
  solarStart: GridPoint;
  lunarStart: GridPoint;
  solarGoal: GridPoint;
  lunarGoal: GridPoint;
  parMoves: number;
}

export interface MirrorShiftState {
  solar: GridPoint;
  lunar: GridPoint;
  moves: number;
  won: boolean;
}

function stepMirrorOrbs(
  size: number,
  wallSet: Set<string>,
  solar: GridPoint,
  lunar: GridPoint,
  dir: Direction,
): { solar: GridPoint; lunar: GridPoint } {
  const ds = DIR_DELTA[dir];
  const dl = DIR_DELTA[INVERSE_DIR[dir]];

  const candSolar = { x: solar.x + ds.x, y: solar.y + ds.y };
  const nextSolar =
    candSolar.x >= 0 &&
    candSolar.x < size &&
    candSolar.y >= 0 &&
    candSolar.y < size &&
    !wallSet.has(pointKey(candSolar))
      ? candSolar
      : solar;

  const candLunar = { x: lunar.x + dl.x, y: lunar.y + dl.y };
  const nextLunar =
    candLunar.x >= 0 &&
    candLunar.x < size &&
    candLunar.y >= 0 &&
    candLunar.y < size &&
    !wallSet.has(pointKey(candLunar))
      ? candLunar
      : lunar;

  return { solar: nextSolar, lunar: nextLunar };
}

export function generateMirrorShiftLevel(rawLevel: number): MirrorShiftLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 7919 + 1337);

  const size =
    tier === 'EASY' ? 5 : tier === 'MEDIUM' ? 6 : tier === 'HARD' ? (level < 55 ? 6 : 7) : 7;

  const wallTarget =
    tier === 'EASY'
      ? Math.min(2, 1 + Math.floor(level / 5))
      : tier === 'MEDIUM'
        ? 4 + Math.floor((level - 11) / 8)
        : tier === 'HARD'
          ? 7 + Math.floor((level - 36) / 10)
          : 10 + Math.floor((level - 71) / 8);

  const desiredMinPar =
    tier === 'EASY'
      ? Math.min(5, 2 + Math.floor(level / 3))
      : tier === 'MEDIUM'
        ? 5 + Math.floor((level - 11) / 9)
        : tier === 'HARD'
          ? 8 + Math.floor((level - 36) / 12)
          : 11 + Math.floor((level - 71) / 8);

  const solarStart: GridPoint = { x: 0, y: 0 };
  const lunarStart: GridPoint = { x: size - 1, y: size - 1 };

  let bestWalls = new Set<string>();
  let bestSolarGoal: GridPoint = { x: 1, y: 1 };
  let bestLunarGoal: GridPoint = { x: size - 2, y: size - 2 };
  let bestDist = 0;

  for (let trial = 0; trial < 8; trial++) {
    const wallSet = new Set<string>();
    let attempts = 0;
    while (wallSet.size < wallTarget && attempts < 140) {
      attempts++;
      const wx = Math.floor(rand() * size);
      const wy = Math.floor(rand() * size);
      if ((wx === solarStart.x && wy === solarStart.y) || (wx === lunarStart.x && wy === lunarStart.y)) {
        continue;
      }
      wallSet.add(`${wx},${wy}`);
    }

    // Bounded BFS over paired (solar, lunar) states to pick an exact mathematically optimal target
    const startKey = `${solarStart.x},${solarStart.y}|${lunarStart.x},${lunarStart.y}`;
    const dist = new Map<string, number>([[startKey, 0]]);
    const queue: Array<{ s: GridPoint; l: GridPoint }> = [{ s: solarStart, l: lunarStart }];

    let pickS = solarStart;
    let pickL = lunarStart;
    let pickDist = 0;

    while (queue.length > 0 && dist.size < 1800) {
      const curr = queue.shift()!;
      const currKey = `${curr.s.x},${curr.s.y}|${curr.l.x},${curr.l.y}`;
      const cd = dist.get(currKey) ?? 0;

      // Require non-trivial alignment where solar & lunar aren't overlapping and moved off start
      const distinct = curr.s.x !== curr.l.x || curr.s.y !== curr.l.y;
      if (cd >= desiredMinPar && distinct) {
        pickS = curr.s;
        pickL = curr.l;
        pickDist = cd;
        if (cd >= desiredMinPar + 2) break;
      } else if (cd > pickDist && distinct) {
        pickS = curr.s;
        pickL = curr.l;
        pickDist = cd;
      }

      for (const dir of ['UP', 'DOWN', 'LEFT', 'RIGHT'] as Direction[]) {
        const nxt = stepMirrorOrbs(size, wallSet, curr.s, curr.l, dir);
        const nk = `${nxt.solar.x},${nxt.solar.y}|${nxt.lunar.x},${nxt.lunar.y}`;
        if (!dist.has(nk)) {
          dist.set(nk, cd + 1);
          queue.push({ s: nxt.solar, l: nxt.lunar });
        }
      }
    }

    if (pickDist > bestDist) {
      bestDist = pickDist;
      bestWalls = wallSet;
      bestSolarGoal = pickS;
      bestLunarGoal = pickL;
    }
    if (bestDist >= desiredMinPar) break;
  }

  return {
    level,
    tier,
    size,
    walls: Array.from(bestWalls),
    solarStart,
    lunarStart,
    solarGoal: bestSolarGoal,
    lunarGoal: bestLunarGoal,
    parMoves: Math.max(2, bestDist),
  };
}

export function createInitialMirrorState(lvl: MirrorShiftLevel): MirrorShiftState {
  return {
    solar: { ...lvl.solarStart },
    lunar: { ...lvl.lunarStart },
    moves: 0,
    won: false,
  };
}

export function moveMirrorShift(
  lvl: MirrorShiftLevel,
  state: MirrorShiftState,
  dir: Direction,
): MirrorShiftState {
  if (state.won) return state;
  const wallSet = new Set(lvl.walls);
  const { solar, lunar } = stepMirrorOrbs(lvl.size, wallSet, state.solar, state.lunar, dir);
  const changed =
    solar.x !== state.solar.x ||
    solar.y !== state.solar.y ||
    lunar.x !== state.lunar.x ||
    lunar.y !== state.lunar.y;

  const moves = changed ? state.moves + 1 : state.moves;
  const won =
    solar.x === lvl.solarGoal.x &&
    solar.y === lvl.solarGoal.y &&
    lunar.x === lvl.lunarGoal.x &&
    lunar.y === lvl.lunarGoal.y;

  return { solar, lunar, moves, won };
}

// ============================================================================
// GAME 2: RULE BREAKER (Progressive 4-Tier Reverse/Lie Logic Vault, Lv 1..100)
// - Lv 1–10 (Easy): Clean TRUTH rules over 4 distinct keys
// - Lv 11–35 (Medium): Crimson REVERSE / LIE rules inverting targets
// - Lv 36–70 (Hard): Chained trap rules (DOUBLE REVERSE + Parity Filter)
// - Lv 71–100 (Grandmaster): 6-Card Vault + Compound Lie + Digit-Sum / Parity Modifiers
// ============================================================================
export interface VaultSymbolCard {
  id: string;
  label: string;
  value: number;
  suit: 'GOLD' | 'TITANIUM' | 'OBSIDIAN' | 'PLATINUM';
  shape: 'STAR' | 'ARROW' | 'HEX' | 'DIAMOND';
}

export type RuleProtocolMode =
  | 'TRUTH'
  | 'CRIMSON_LIE'
  | 'CHAINED_DOUBLE_REVERSE'
  | 'GRANDMASTER_INVERT';

export interface RuleBreakerLevel {
  level: number;
  tier: DifficultyTier;
  mode: RuleProtocolMode;
  isCrimson: boolean;
  directiveText: string;
  secondaryTrap?: string;
  cards: VaultSymbolCard[];
  correctCardId: string;
  explanation: string;
}

const SUITS: VaultSymbolCard['suit'][] = ['GOLD', 'TITANIUM', 'OBSIDIAN', 'PLATINUM'];
const SHAPES: VaultSymbolCard['shape'][] = ['STAR', 'ARROW', 'HEX', 'DIAMOND'];

function digitSum(n: number): number {
  return String(Math.abs(n))
    .split('')
    .reduce((acc, ch) => acc + Number(ch), 0);
}

export function generateRuleBreakerLevel(rawLevel: number): RuleBreakerLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 4999 + 90210);

  const cardCount = tier === 'GRANDMASTER' ? 6 : 4;
  const valuesSet = new Set<number>();
  // Guarantee at least 2 even and 2 odd numbers for parity traps
  while (valuesSet.size < cardCount) {
    const candidate = 12 + Math.floor(rand() * (55 + level));
    if (valuesSet.size < 2 && candidate % 2 !== 0) continue;
    if (valuesSet.size >= 2 && valuesSet.size < 4 && candidate % 2 === 0) continue;
    valuesSet.add(candidate);
  }
  const values = Array.from(valuesSet);

  const cards: VaultSymbolCard[] = values.map((val, idx) => ({
    id: `card-${level}-${idx}`,
    label: `${val}`,
    value: val,
    suit: SUITS[idx % SUITS.length],
    shape: SHAPES[(idx + level) % SHAPES.length],
  }));

  const sortedByVal = [...cards].sort((a, b) => a.value - b.value);

  // TIER 1: EASY (Lv 1–10)
  if (tier === 'EASY') {
    const pickHigh = level % 2 === 1;
    const correct = pickHigh ? sortedByVal[sortedByVal.length - 1] : sortedByVal[0];
    return {
      level,
      tier,
      mode: 'TRUTH',
      isCrimson: false,
      directiveText: pickHigh ? 'Tap the HIGHEST vault key.' : 'Tap the LOWEST vault key.',
      cards,
      correctCardId: correct.id,
      explanation: `TRUTH protocol -> select ${pickHigh ? 'HIGHEST' : 'LOWEST'} (${correct.value}).`,
    };
  }

  // TIER 2: MEDIUM (Lv 11–35) — Crimson LIE / Reverse Rules
  if (tier === 'MEDIUM') {
    const isCrimson = level % 3 !== 0; // Majority crimson reverse rules
    const mode: RuleProtocolMode = isCrimson ? 'CRIMSON_LIE' : 'TRUTH';
    const kind = level % 3;
    if (kind === 0) {
      const correct = isCrimson ? sortedByVal[0] : sortedByVal[sortedByVal.length - 1];
      return {
        level,
        tier,
        mode,
        isCrimson,
        directiveText: 'Tap the HIGHEST vault key.',
        cards,
        correctCardId: correct.id,
        explanation: isCrimson
          ? `CRIMSON LIE active -> invert HIGHEST to LOWEST (${correct.value}).`
          : `TRUTH active -> pick HIGHEST (${correct.value}).`,
      };
    }
    if (kind === 1) {
      const correct = isCrimson ? sortedByVal[1] : sortedByVal[sortedByVal.length - 2];
      return {
        level,
        tier,
        mode,
        isCrimson,
        directiveText: 'Tap the SECOND HIGHEST vault key.',
        cards,
        correctCardId: correct.id,
        explanation: isCrimson
          ? `CRIMSON LIE active -> invert 2nd Highest to 2nd Lowest (${correct.value}).`
          : `TRUTH active -> pick 2nd Highest (${correct.value}).`,
      };
    }
    const targetSuit = SUITS[Math.floor(rand() * 4)];
    const opp: Record<VaultSymbolCard['suit'], VaultSymbolCard['suit']> = {
      GOLD: 'OBSIDIAN',
      OBSIDIAN: 'GOLD',
      TITANIUM: 'PLATINUM',
      PLATINUM: 'TITANIUM',
    };
    const wantedSuit = isCrimson ? opp[targetSuit] : targetSuit;
    const correct = cards.find((c) => c.suit === wantedSuit) ?? cards[0];
    return {
      level,
      tier,
      mode,
      isCrimson,
      directiveText: `Tap the ${targetSuit} crest key.`,
      secondaryTrap: 'Opposite crests: GOLD ↔ OBSIDIAN · TITANIUM ↔ PLATINUM',
      cards,
      correctCardId: correct.id,
      explanation: isCrimson
        ? `CRIMSON LIE active -> opposite of ${targetSuit} is ${wantedSuit} (${correct.value}).`
        : `TRUTH active -> pick ${targetSuit} (${correct.value}).`,
    };
  }

  // TIER 3: HARD (Lv 36–70) — Chained Trap Rules (Double Reverse + Parity Filter)
  if (tier === 'HARD') {
    const isCrimson = level % 2 === 1;
    const mode: RuleProtocolMode = isCrimson ? 'CRIMSON_LIE' : 'CHAINED_DOUBLE_REVERSE';
    const wantEvenInitially = level % 4 < 2;
    // In CRIMSON_LIE, invert BOTH parity AND high/low! In DOUBLE_REVERSE, both cancel out!
    const actualEven = isCrimson ? !wantEvenInitially : wantEvenInitially;
    const pool = cards.filter((c) => (actualEven ? c.value % 2 === 0 : c.value % 2 !== 0));
    const sortedPool = [...pool].sort((a, b) => a.value - b.value);
    const correct = isCrimson ? sortedPool[0] : sortedPool[sortedPool.length - 1];

    return {
      level,
      tier,
      mode,
      isCrimson,
      directiveText: `Tap the HIGHEST ${wantEvenInitially ? 'EVEN' : 'ODD'} vault key.`,
      secondaryTrap: isCrimson
        ? 'CRIMSON CHAIN: Invert BOTH Highest→Lowest AND Even↔Odd.'
        : 'DOUBLE REVERSE: Two inversions cancel out — obey the literal rule.',
      cards,
      correctCardId: correct.id,
      explanation: isCrimson
        ? `CRIMSON CHAIN -> pick LOWEST ${actualEven ? 'EVEN' : 'ODD'} (${correct.value}).`
        : `DOUBLE REVERSE cancels out -> pick HIGHEST ${wantEvenInitially ? 'EVEN' : 'ODD'} (${correct.value}).`,
    };
  }

  // TIER 4: GRANDMASTER (Lv 71–100) — 6-Card Vault + Digit Sum + Crimson Inversion
  const isCrimson = level % 3 !== 0;
  const mode: RuleProtocolMode = isCrimson ? 'GRANDMASTER_INVERT' : 'CHAINED_DOUBLE_REVERSE';
  const sortedByDigitSum = [...cards].sort((a, b) => digitSum(a.value) - digitSum(b.value) || a.value - b.value);
  const correct = isCrimson
    ? sortedByDigitSum[0]
    : sortedByDigitSum[sortedByDigitSum.length - 1];

  return {
    level,
    tier,
    mode,
    isCrimson,
    directiveText: 'Tap the key with the HIGHEST digit sum (e.g. 49 → 4+9 = 13).',
    secondaryTrap: isCrimson
      ? 'GRANDMASTER CRIMSON: Invert to LOWEST digit sum (tie-breaker: lower number).'
      : 'DOUBLE REVERSE: Inversions cancel — pick HIGHEST digit sum (tie-breaker: higher number).',
    cards,
    correctCardId: correct.id,
    explanation: isCrimson
      ? `GRANDMASTER CRIMSON -> lowest digit sum is ${correct.value} (sum ${digitSum(correct.value)}).`
      : `DOUBLE REVERSE -> highest digit sum is ${correct.value} (sum ${digitSum(correct.value)}).`,
  };
}

export function evaluateRuleBreakerChoice(
  lvl: RuleBreakerLevel,
  chosenCardId: string,
): { correct: boolean; explanation: string } {
  return {
    correct: chosenCardId === lvl.correctCardId,
    explanation: lvl.explanation,
  };
}

// ============================================================================
// GAME 3: GRAVITY FLIP (Progressive 4-Tier Zero-G Momentum Maze, Lv 1..100)
// Guaranteed 100% solvable via BFS over momentum + teleport stopping states!
// - Lv 1–10 (Easy): 5x5 grid, 2–3 walls, no teleports
// - Lv 11–35 (Medium): 6x6 grid, 1 Teleport Pad Pair (Portal A)
// - Lv 36–70 (Hard): 7x7 grid, 1 Teleport Pad Pair (Portal A) + tight par flips
// - Lv 71–100 (Grandmaster): 8x8 grid, DUAL Teleport Pad Pairs (Portal A + Portal B)
// ============================================================================
export interface GravityFlipLevel {
  level: number;
  tier: DifficultyTier;
  size: number;
  walls: string[];
  teleports: TeleportPair[];
  start: GridPoint;
  goal: GridPoint;
  parFlips: number;
}

export interface GravityFlipState {
  pos: GridPoint;
  flips: number;
  won: boolean;
  lastTeleported?: 'A' | 'B' | null;
}

export function slideGravityPoint(
  size: number,
  wallSet: Set<string>,
  from: GridPoint,
  dir: Direction,
  teleports: TeleportPair[] = [],
): { pos: GridPoint; teleported: 'A' | 'B' | null } {
  const d = DIR_DELTA[dir];
  let cx = from.x;
  let cy = from.y;

  while (true) {
    const nx = cx + d.x;
    const ny = cy + d.y;
    if (nx < 0 || nx >= size || ny < 0 || ny >= size) break;
    if (wallSet.has(`${nx},${ny}`)) break;
    cx = nx;
    cy = ny;

    // Entering a teleport pad warps immediately to its paired exit pad and halts momentum safely
    for (const tp of teleports) {
      if (cx === tp.a.x && cy === tp.a.y) {
        return { pos: { ...tp.b }, teleported: tp.id };
      }
      if (cx === tp.b.x && cy === tp.b.y) {
        return { pos: { ...tp.a }, teleported: tp.id };
      }
    }
  }

  return { pos: { x: cx, y: cy }, teleported: null };
}

export function generateGravityFlipLevel(rawLevel: number): GravityFlipLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 104729 + 42);

  const size =
    tier === 'EASY' ? 5 : tier === 'MEDIUM' ? 6 : tier === 'HARD' ? 7 : 8;
  const teleportPairCount =
    tier === 'EASY' ? 0 : tier === 'GRANDMASTER' ? 2 : 1;
  const targetMinPar =
    tier === 'EASY' ? 2 : tier === 'MEDIUM' ? 4 : tier === 'HARD' ? 6 : 8;

  const start: GridPoint = { x: 0, y: 0 };

  let bestWalls = new Set<string>();
  let bestTeleports: TeleportPair[] = [];
  let bestGoal: GridPoint = { x: size - 1, y: size - 1 };
  let bestDist = 1;

  for (let trial = 0; trial < 16; trial++) {
    const wallSet = new Set<string>();
    const wallCount =
      tier === 'EASY'
        ? 2 + (level % 2)
        : Math.floor(size * size * (tier === 'MEDIUM' ? 0.17 : 0.21)) + (trial % 2);

    let tries = 0;
    while (wallSet.size < wallCount && tries < 180) {
      tries++;
      const wx = Math.floor(rand() * size);
      const wy = Math.floor(rand() * size);
      if (wx === 0 && wy === 0) continue;
      wallSet.add(`${wx},${wy}`);
    }

    // Place teleport pairs on guaranteed non-wall, non-start cells
    const usedSpecial = new Set<string>(['0,0']);
    const teleports: TeleportPair[] = [];
    const ids: Array<'A' | 'B'> = ['A', 'B'];
    for (let t = 0; t < teleportPairCount; t++) {
      const pts: GridPoint[] = [];
      let guard = 0;
      while (pts.length < 2 && guard < 120) {
        guard++;
        const tx = Math.floor(rand() * size);
        const ty = Math.floor(rand() * size);
        const tk = `${tx},${ty}`;
        if (wallSet.has(tk) || usedSpecial.has(tk)) continue;
        usedSpecial.add(tk);
        pts.push({ x: tx, y: ty });
      }
      if (pts.length === 2) {
        teleports.push({ id: ids[t], a: pts[0], b: pts[1] });
      }
    }

    // BFS over momentum + teleport states to pick a mathematically reachable deepest goal
    const dist = new Map<string, number>([[pointKey(start), 0]]);
    const queue: GridPoint[] = [start];

    let farthestPoint = start;
    let farthestDist = 0;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const cd = dist.get(pointKey(curr)) ?? 0;
      const onPortal = teleports.some(
        (tp) => pointKey(tp.a) === pointKey(curr) || pointKey(tp.b) === pointKey(curr),
      );
      if (cd > farthestDist && !onPortal && pointKey(curr) !== pointKey(start)) {
        farthestDist = cd;
        farthestPoint = curr;
      }
      for (const dir of ['UP', 'DOWN', 'LEFT', 'RIGHT'] as Direction[]) {
        const res = slideGravityPoint(size, wallSet, curr, dir, teleports);
        const key = pointKey(res.pos);
        if (!dist.has(key)) {
          dist.set(key, cd + 1);
          queue.push(res.pos);
        }
      }
    }

    if (farthestDist > bestDist) {
      bestDist = farthestDist;
      bestGoal = farthestPoint;
      bestWalls = wallSet;
      bestTeleports = teleports;
    }
    if (bestDist >= targetMinPar) break;
  }

  return {
    level,
    tier,
    size,
    walls: Array.from(bestWalls),
    teleports: bestTeleports,
    start,
    goal: bestGoal,
    parFlips: Math.max(1, bestDist),
  };
}

export function createInitialGravityState(lvl: GravityFlipLevel): GravityFlipState {
  return {
    pos: { ...lvl.start },
    flips: 0,
    won: false,
    lastTeleported: null,
  };
}

export function flipGravity(
  lvl: GravityFlipLevel,
  state: GravityFlipState,
  dir: Direction,
): GravityFlipState {
  if (state.won) return state;
  const wallSet = new Set(lvl.walls);
  const { pos: next, teleported } = slideGravityPoint(
    lvl.size,
    wallSet,
    state.pos,
    dir,
    lvl.teleports,
  );
  const moved = next.x !== state.pos.x || next.y !== state.pos.y;
  const flips = moved ? state.flips + 1 : state.flips;
  const won = next.x === lvl.goal.x && next.y === lvl.goal.y;
  return { pos: next, flips, won, lastTeleported: teleported };
}
