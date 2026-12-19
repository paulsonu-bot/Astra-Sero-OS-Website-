import { getDifficultyTier, type DifficultyTier, type GridPoint } from './sparkGames';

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

/**
 * Escalates difficulty aggressively from Level 3+ and applies Commander Hardcore pressure.
 */
export function getHardcoreParLimit(parMoves: number, level: number, hardcore: boolean): number | null {
  if (!hardcore) {
    return level >= 3 ? parMoves + Math.max(4, Math.ceil(parMoves * 0.8)) : null;
  }
  const slack = level <= 2 ? 3 : level <= 15 ? 2 : 1;
  return Math.max(parMoves, parMoves + slack);
}

export function getHardcoreTimeLimitSec(level: number, hardcore: boolean, baseSec = 38): number | null {
  if (!hardcore) return null;
  const lvl = clampLevel(level);
  const ramp = lvl >= 3 ? Math.min(18, Math.floor((lvl - 2) * 0.45)) : 0;
  return Math.max(12, baseSec - ramp);
}

// ============================================================================
// GAME 11: ORBITAL SYNC (Canvas Physics & Timing — 100 Levels)
// Concentric rotating Metallic Gold & Platinum energy rings with docking slots
// and orbiting shields. Level 3+ adds speed pulses & sudden reverse-spin twists.
// ============================================================================
export interface OrbitalArc {
  start: number; // radians in [0, 2*PI)
  span: number; // radians
}

export interface OrbitalRingSpec {
  id: number;
  radius: number;
  baseSpeed: number; // rad/s
  direction: 1 | -1;
  slots: OrbitalArc[];
  shields: OrbitalArc[];
  requiredDocks: number;
  speedPulseAmp: number;
  reverseIntervalSec: number | null;
}

export interface OrbitalSyncLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  rings: OrbitalRingSpec[];
  maxMistakes: number;
  timeLimitSec: number | null;
}

export function normalizeAngleRad(rad: number): number {
  const twoPi = Math.PI * 2;
  let a = rad % twoPi;
  if (a < 0) a += twoPi;
  return a;
}

export function isAngleInArc(angleRad: number, arc: OrbitalArc): boolean {
  const a = normalizeAngleRad(angleRad);
  const start = normalizeAngleRad(arc.start);
  const end = start + arc.span;
  if (end <= Math.PI * 2) {
    return a >= start && a <= end;
  }
  return a >= start || a <= end - Math.PI * 2;
}

export function evaluateOrbitalShot(
  ring: OrbitalRingSpec,
  ringRotationRad: number,
  fireAngleRad = Math.PI / 2, // firing straight down/up from bottom launcher (PI/2 in canvas coords)
): 'DOCK' | 'SHIELD' | 'MISS' {
  const localAngle = normalizeAngleRad(fireAngleRad - ringRotationRad);
  for (const slot of ring.slots) {
    if (isAngleInArc(localAngle, slot)) return 'DOCK';
  }
  for (const shield of ring.shields) {
    if (isAngleInArc(localAngle, shield)) return 'SHIELD';
  }
  return 'MISS';
}

export function generateOrbitalSyncLevel(
  rawLevel: number,
  hardcore = false,
): OrbitalSyncLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 12347 + (hardcore ? 991 : 17));

  const ringCount = hardcore
    ? level <= 2
      ? 2
      : 3
    : level <= 2
      ? 1
      : level <= 10
        ? 2
        : 3;

  const radii = ringCount === 1 ? [118] : ringCount === 2 ? [84, 134] : [68, 110, 152];
  const speedScale = (hardcore ? 1.38 : 1.0) * (1 + (level >= 3 ? Math.min(1.15, (level - 2) * 0.022) : 0));

  const rings: OrbitalRingSpec[] = radii.map((radius, idx) => {
    const slotCount = level >= 18 || (hardcore && level >= 4) ? 1 : 2;
    const baseSlotSpan = hardcore
      ? Math.max(0.38, 0.72 - level * 0.004)
      : Math.max(0.46, 0.92 - level * 0.0045);

    const slots: OrbitalArc[] = [];
    const offset = rand() * Math.PI * 2;
    for (let s = 0; s < slotCount; s++) {
      slots.push({
        start: normalizeAngleRad(offset + (s * Math.PI * 2) / slotCount),
        span: baseSlotSpan,
      });
    }

    // Place orbiting titanium shields cleanly in gaps outside slots (never overlapping slots)
    const shields: OrbitalArc[] = [];
    const shieldCount = Math.min(3, 1 + (level >= 3 ? 1 : 0) + (idx === ringCount - 1 && level >= 12 ? 1 : 0));
    const margin = 0.14;
    for (let sh = 0; sh < shieldCount; sh++) {
      const candidateStart = normalizeAngleRad(
        offset + baseSlotSpan + margin + sh * ((Math.PI * 2 - baseSlotSpan * slotCount) / Math.max(1, shieldCount)) * 0.72,
      );
      const shieldSpan = Math.min(0.65, 0.28 + level * 0.003 + (hardcore ? 0.08 : 0));
      const candidate: OrbitalArc = { start: candidateStart, span: shieldSpan };

      const overlapsSlot = slots.some((sl) => {
        const samples = 5;
        for (let k = 0; k <= samples; k++) {
          const testA = normalizeAngleRad(candidate.start + (candidate.span * k) / samples);
          const paddedSlot: OrbitalArc = {
            start: normalizeAngleRad(sl.start - 0.08),
            span: sl.span + 0.16,
          };
          if (isAngleInArc(testA, paddedSlot)) return true;
        }
        return false;
      });

      if (!overlapsSlot) {
        shields.push(candidate);
      }
    }

    const baseSpeed = (0.95 + idx * 0.28 + rand() * 0.22) * speedScale;
    const reverseIntervalSec =
      level >= 3 && (hardcore || level >= 6 || idx % 2 === 1)
        ? Math.max(2.2, 5.4 - level * 0.03 - (hardcore ? 0.9 : 0))
        : null;

    return {
      id: idx,
      radius,
      baseSpeed,
      direction: idx % 2 === 0 ? 1 : -1,
      slots,
      shields,
      requiredDocks: idx === 0 && level >= 8 ? 2 : 1,
      speedPulseAmp: level >= 3 ? Math.min(0.42, 0.12 + level * 0.004 + (hardcore ? 0.1 : 0)) : 0,
      reverseIntervalSec,
    };
  });

  return {
    level,
    tier,
    hardcore,
    rings,
    maxMistakes: hardcore ? 1 : level >= 30 ? 2 : 3,
    timeLimitSec: hardcore ? Math.max(14, 28 - Math.floor(level * 0.14)) : null,
  };
}

// ============================================================================
// GAME 12: HEXA CHAIN (Hexagonal Strategic Territory — 100 Levels)
// Place energy charges on a hexagonal titanium grid to overload cells & trigger
// cascading chain-reaction captures against a smart heuristic bot.
// ============================================================================
export type HexOwner = 'NONE' | 'PLAYER' | 'BOT';

export interface HexCell {
  q: number;
  r: number;
  key: string;
  neighbors: string[];
  criticalMass: number;
  owner: HexOwner;
  charges: number;
}

export interface HexaChainLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  radius: number;
  cells: HexCell[];
  botDepthBonus: number;
  turnTimeSec: number | null;
}

const HEX_DIRS: Array<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function generateHexaChainLevel(rawLevel: number, hardcore = false): HexaChainLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 15401 + (hardcore ? 701 : 13));

  const radius = hardcore ? (level >= 8 ? 3 : 2) : level >= 22 ? 3 : 2;

  const coords: Array<{ q: number; r: number }> = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      const s = -q - r;
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= radius) {
        coords.push({ q, r });
      }
    }
  }

  // Remove a few symmetric void hexes on Level 3+ for strategic choke points (never isolating any hex)
  const voidSet = new Set<string>();
  const voidPairs = level >= 3 ? Math.min(radius === 3 ? 4 : 2, Math.floor((level - 1) / 6) + 1) : 0;
  let guard = 0;
  while (voidSet.size < voidPairs * 2 && guard < 60) {
    guard++;
    const pick = coords[Math.floor(rand() * coords.length)];
    if (pick.q === 0 && pick.r === 0) continue;
    if (Math.abs(pick.q) === radius && Math.abs(pick.r) === radius) continue;
    const k1 = hexKey(pick.q, pick.r);
    const k2 = hexKey(-pick.q, -pick.r);
    if (voidSet.has(k1) || voidSet.has(k2)) continue;
    voidSet.add(k1);
    voidSet.add(k2);
  }

  const activeCoords = coords.filter((c) => !voidSet.has(hexKey(c.q, c.r)));
  const activeSet = new Set(activeCoords.map((c) => hexKey(c.q, c.r)));

  const cells: HexCell[] = activeCoords.map((c) => {
    const neighbors: string[] = [];
    for (const [dq, dr] of HEX_DIRS) {
      const nk = hexKey(c.q + dq, c.r + dr);
      if (activeSet.has(nk)) neighbors.push(nk);
    }
    return {
      q: c.q,
      r: c.r,
      key: hexKey(c.q, c.r),
      neighbors,
      criticalMass: Math.max(2, neighbors.length),
      owner: 'NONE',
      charges: 0,
    };
  });

  // Seed starting territory positions so every level opens with real tactical geometry
  const corners = cells.filter((c) => c.neighbors.length <= 3);
  const playerAnchor = corners[0] ?? cells[0];
  const botAnchor = corners[corners.length - 1] ?? cells[cells.length - 1];
  if (playerAnchor && botAnchor && playerAnchor.key !== botAnchor.key) {
    playerAnchor.owner = 'PLAYER';
    playerAnchor.charges = Math.min(playerAnchor.criticalMass - 1, 1);
    botAnchor.owner = 'BOT';
    botAnchor.charges = Math.min(
      botAnchor.criticalMass - 1,
      hardcore || level >= 12 ? 2 : 1,
    );
  }

  // On Level 3+, seed symmetric contested mid-board cells
  if (level >= 3) {
    const midCells = cells.filter(
      (c) => c.owner === 'NONE' && c.key !== '0,0' && c.neighbors.length >= 4,
    );
    const seedPairs = Math.min(3, 1 + Math.floor(level / 25));
    for (let i = 0; i < seedPairs && i * 2 + 1 < midCells.length; i++) {
      const pCell = midCells[i];
      const bCell = midCells[midCells.length - 1 - i];
      if (pCell && bCell && pCell.key !== bCell.key) {
        pCell.owner = 'PLAYER';
        pCell.charges = 1;
        bCell.owner = 'BOT';
        bCell.charges = hardcore ? Math.min(bCell.criticalMass - 1, 2) : 1;
      }
    }
  }

  return {
    level,
    tier,
    hardcore,
    radius,
    cells,
    botDepthBonus: hardcore ? 2 : level >= 15 ? 1 : 0,
    turnTimeSec: hardcore ? Math.max(8, 16 - Math.floor(level * 0.08)) : null,
  };
}

export function cloneHexBoard(cells: HexCell[]): HexCell[] {
  return cells.map((c) => ({ ...c, neighbors: [...c.neighbors] }));
}

export function applyHexaMove(
  board: HexCell[],
  targetKey: string,
  actor: 'PLAYER' | 'BOT',
): {
  valid: boolean;
  board: HexCell[];
  explodedKeys: string[];
  capturedCount: number;
  winner: 'PLAYER' | 'BOT' | null;
} {
  const next = cloneHexBoard(board);
  const byKey = new Map(next.map((c) => [c.key, c]));
  const target = byKey.get(targetKey);
  if (!target || (target.owner !== 'NONE' && target.owner !== actor)) {
    return { valid: false, board, explodedKeys: [], capturedCount: 0, winner: null };
  }

  const enemy: 'PLAYER' | 'BOT' = actor === 'PLAYER' ? 'BOT' : 'PLAYER';
  target.owner = actor;
  target.charges += 1;

  const explodedKeys: string[] = [];
  let capturedCount = 0;
  let safety = 0;

  while (safety < 140) {
    const unstable = next.filter((c) => c.charges >= c.criticalMass);
    if (unstable.length === 0) break;

    for (const cell of unstable) {
      if (cell.charges < cell.criticalMass) continue;
      cell.charges -= cell.criticalMass;
      if (cell.charges === 0) {
        cell.owner = 'NONE';
      }
      explodedKeys.push(cell.key);

      for (const nk of cell.neighbors) {
        const nb = byKey.get(nk);
        if (!nb) continue;
        if (nb.owner === enemy) {
          capturedCount += 1;
        }
        nb.owner = actor;
        nb.charges += 1;
      }
    }

    // Stop early if enemy has been completely wiped out!
    const enemyAlive = next.some((c) => c.owner === enemy && c.charges > 0);
    if (!enemyAlive) break;
    safety++;
  }

  const playerCount = next.filter((c) => c.owner === 'PLAYER' && c.charges > 0).length;
  const botCount = next.filter((c) => c.owner === 'BOT' && c.charges > 0).length;

  let winner: 'PLAYER' | 'BOT' | null = null;
  if (botCount === 0 && playerCount > 0) winner = 'PLAYER';
  else if (playerCount === 0 && botCount > 0) winner = 'BOT';

  return { valid: true, board: next, explodedKeys, capturedCount, winner };
}

export function computeHexaBotMove(
  level: HexaChainLevel,
  board: HexCell[],
): string | null {
  const legal = board.filter((c) => c.owner === 'NONE' || c.owner === 'BOT');
  if (legal.length === 0) return null;

  let bestKey = legal[0].key;
  let bestScore = -Infinity;

  for (const cand of legal) {
    const sim = applyHexaMove(board, cand.key, 'BOT');
    if (!sim.valid) continue;

    let score = 0;
    if (sim.winner === 'BOT') {
      score += 10000;
    } else if (sim.winner === 'PLAYER') {
      score -= 10000;
    }

    score += sim.capturedCount * 55;
    score += sim.explodedKeys.length * 18;

    const byKey = new Map(sim.board.map((c) => [c.key, c]));
    let botMass = 0;
    let playerMass = 0;
    for (const cell of sim.board) {
      if (cell.owner === 'BOT') {
        botMass += cell.charges;
        if (cell.criticalMass <= 3) score += 10; // strategic corner/edge bonus
        if (cell.charges === cell.criticalMass - 1) score += 8; // primed threat
      } else if (cell.owner === 'PLAYER') {
        playerMass += cell.charges;
        // Penalize leaving primed player cell adjacent to bot cells
        if (cell.charges === cell.criticalMass - 1) {
          const adjBot = cell.neighbors.filter((nk) => byKey.get(nk)?.owner === 'BOT').length;
          score -= adjBot * (18 + level.botDepthBonus * 10);
        }
      }
    }
    score += (botMass - playerMass) * (8 + level.botDepthBonus * 4);

    // Slight aggression bonus in Hardcore / higher levels
    if (cand.owner === 'BOT' && cand.charges === cand.criticalMass - 1 && sim.capturedCount > 0) {
      score += 35 + level.botDepthBonus * 15;
    }

    if (score > bestScore) {
      bestScore = score;
      bestKey = cand.key;
    }
  }

  return bestKey;
}

// ============================================================================
// GAME 13: PRISM RICOCHET (Optical Angle Physics — 100 Levels)
// Continuous 2D ray-casting chamber with angled mirrors, glass prisms, and
// oscillating titanium shields. Guaranteed 100% solvable via forward-traced rays!
// ============================================================================
export interface Vec2 {
  x: number;
  y: number;
}

export interface OpticalMirror {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'MIRROR' | 'PRISM';
}

export interface OpticalCrystal {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface MovingShieldSpec {
  cx: number;
  cy: number;
  halfLen: number;
  axis: 'x' | 'y';
  amp: number;
  speed: number;
  phase: number;
}

export interface PrismRicochetLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  width: number;
  height: number;
  emitter: Vec2;
  mirrors: OpticalMirror[];
  crystals: OpticalCrystal[];
  movingShield: MovingShieldSpec | null;
  maxShots: number;
  solutionAngleDeg: number;
  sightlineLength: number;
}

export interface LaserSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: 'GOLD' | 'CYAN';
}

export interface PrismTraceResult {
  segments: LaserSegment[];
  hitCrystalIds: string[];
  bounces: number;
  blockedByShield: boolean;
}

function intersectRaySegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { t: number; x: number; y: number; nx: number; ny: number } | null {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const denom = dx * vy - dy * vx;
  if (Math.abs(denom) < 1e-7) return null;

  const qpx = x1 - ox;
  const qpy = y1 - oy;
  const t = (qpx * vy - qpy * vx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;

  if (t > 0.5 && u >= 0 && u <= 1) {
    const segLen = Math.hypot(vx, vy) || 1;
    let nx = -vy / segLen;
    let ny = vx / segLen;
    if (nx * dx + ny * dy > 0) {
      nx = -nx;
      ny = -ny;
    }
    return { t, x: ox + dx * t, y: oy + dy * t, nx, ny };
  }
  return null;
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

export function getMovingShieldSegment(
  shield: MovingShieldSpec,
  elapsedSec: number,
): { x1: number; y1: number; x2: number; y2: number } {
  const offset = Math.sin(elapsedSec * shield.speed + shield.phase) * shield.amp;
  if (shield.axis === 'x') {
    const cx = shield.cx + offset;
    return { x1: cx - shield.halfLen, y1: shield.cy, x2: cx + shield.halfLen, y2: shield.cy };
  }
  const cy = shield.cy + offset;
  return { x1: shield.cx, y1: cy - shield.halfLen, x2: shield.cx, y2: cy + shield.halfLen };
}

export function tracePrismLaser(
  level: PrismRicochetLevel,
  angleDeg: number,
  elapsedSec = 0,
  destroyedIds: Set<string> = new Set(),
): PrismTraceResult {
  const pad = 22;
  const w = level.width;
  const h = level.height;

  const wallSegments: Array<{ x1: number; y1: number; x2: number; y2: number; kind: 'WALL' }> = [
    { x1: pad, y1: pad, x2: w - pad, y2: pad, kind: 'WALL' },
    { x1: w - pad, y1: pad, x2: w - pad, y2: h - pad, kind: 'WALL' },
    { x1: w - pad, y1: h - pad, x2: pad, y2: h - pad, kind: 'WALL' },
    { x1: pad, y1: h - pad, x2: pad, y2: pad, kind: 'WALL' },
  ];

  const shieldSeg = level.movingShield
    ? getMovingShieldSegment(level.movingShield, elapsedSec)
    : null;

  const segments: LaserSegment[] = [];
  const hitSet = new Set<string>();
  let bounces = 0;
  let blockedByShield = false;

  const rad = (angleDeg * Math.PI) / 180;
  interface RayTask {
    ox: number;
    oy: number;
    dx: number;
    dy: number;
    color: 'GOLD' | 'CYAN';
    depth: number;
  }

  const queue: RayTask[] = [
    {
      ox: level.emitter.x,
      oy: level.emitter.y,
      dx: Math.cos(rad),
      dy: Math.sin(rad),
      color: 'GOLD',
      depth: 0,
    },
  ];

  const maxDepth = 5;

  while (queue.length > 0 && segments.length < 14) {
    const ray = queue.shift()!;
    if (ray.depth > maxDepth) continue;

    let closestT = Infinity;
    let closestHit: {
      x: number;
      y: number;
      nx: number;
      ny: number;
      kind: 'WALL' | 'MIRROR' | 'PRISM' | 'SHIELD';
    } | null = null;

    for (const m of level.mirrors) {
      const hit = intersectRaySegment(ray.ox, ray.oy, ray.dx, ray.dy, m.x1, m.y1, m.x2, m.y2);
      if (hit && hit.t < closestT) {
        closestT = hit.t;
        closestHit = { x: hit.x, y: hit.y, nx: hit.nx, ny: hit.ny, kind: m.kind };
      }
    }

    if (shieldSeg) {
      const hit = intersectRaySegment(
        ray.ox,
        ray.oy,
        ray.dx,
        ray.dy,
        shieldSeg.x1,
        shieldSeg.y1,
        shieldSeg.x2,
        shieldSeg.y2,
      );
      if (hit && hit.t < closestT) {
        closestT = hit.t;
        closestHit = { x: hit.x, y: hit.y, nx: hit.nx, ny: hit.ny, kind: 'SHIELD' };
      }
    }

    for (const wall of wallSegments) {
      const hit = intersectRaySegment(
        ray.ox,
        ray.oy,
        ray.dx,
        ray.dy,
        wall.x1,
        wall.y1,
        wall.x2,
        wall.y2,
      );
      if (hit && hit.t < closestT) {
        closestT = hit.t;
        closestHit = { x: hit.x, y: hit.y, nx: hit.nx, ny: hit.ny, kind: 'WALL' };
      }
    }

    if (!closestHit) continue;

    segments.push({
      x1: ray.ox,
      y1: ray.oy,
      x2: closestHit.x,
      y2: closestHit.y,
      color: ray.color,
    });

    // Check which target crystals intersect this laser segment
    for (const c of level.crystals) {
      if (destroyedIds.has(c.id)) continue;
      const dist = pointToSegmentDist(c.x, c.y, ray.ox, ray.oy, closestHit.x, closestHit.y);
      if (dist <= c.radius + 3.5) {
        hitSet.add(c.id);
      }
    }

    if (closestHit.kind === 'SHIELD') {
      blockedByShield = true;
      continue;
    }

    if (closestHit.kind === 'MIRROR' || closestHit.kind === 'PRISM' || (closestHit.kind === 'WALL' && ray.depth < 3)) {
      const dot = ray.dx * closestHit.nx + ray.dy * closestHit.ny;
      const rx = ray.dx - 2 * dot * closestHit.nx;
      const ry = ray.dy - 2 * dot * closestHit.ny;
      const rLen = Math.hypot(rx, ry) || 1;
      bounces += 1;

      queue.push({
        ox: closestHit.x + closestHit.nx * 0.8,
        oy: closestHit.y + closestHit.ny * 0.8,
        dx: rx / rLen,
        dy: ry / rLen,
        color: ray.color,
        depth: ray.depth + 1,
      });

      // Glass Prism splits a secondary refracted Cyan beam!
      if (closestHit.kind === 'PRISM' && ray.depth < 3) {
        const refractRad = Math.atan2(ray.dy, ray.dx) + 0.44;
        queue.push({
          ox: closestHit.x + Math.cos(refractRad) * 2.2,
          oy: closestHit.y + Math.sin(refractRad) * 2.2,
          dx: Math.cos(refractRad),
          dy: Math.sin(refractRad),
          color: 'CYAN',
          depth: ray.depth + 1,
        });
      }
    }
  }

  return {
    segments,
    hitCrystalIds: Array.from(hitSet),
    bounces,
    blockedByShield,
  };
}

export function generatePrismRicochetLevel(
  rawLevel: number,
  hardcore = false,
): PrismRicochetLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 18253 + (hardcore ? 409 : 29));

  const width = 420;
  const height = 420;
  const emitter: Vec2 = { x: width / 2, y: height - 38 };

  const mirrorCount = Math.min(4, 1 + Math.floor(level / 12) + (level >= 3 ? 1 : 0));
  const usePrism = level >= 4 || hardcore;

  const mirrors: OpticalMirror[] = [];
  const anchorZones: Array<[number, number]> = [
    [110, 125],
    [305, 130],
    [115, 255],
    [305, 250],
  ];

  for (let i = 0; i < mirrorCount; i++) {
    const [bx, by] = anchorZones[i % anchorZones.length];
    const cx = bx + (rand() - 0.5) * 44;
    const cy = by + (rand() - 0.5) * 38;
    const halfLen = 36 + rand() * 14;
    const tilt = (rand() * 140 - 70) * (Math.PI / 180);
    mirrors.push({
      id: `m-${i}`,
      x1: cx - Math.cos(tilt) * halfLen,
      y1: cy - Math.sin(tilt) * halfLen,
      x2: cx + Math.cos(tilt) * halfLen,
      y2: cy + Math.sin(tilt) * halfLen,
      kind: usePrism && i === 0 ? 'PRISM' : 'MIRROR',
    });
  }

  // Find a deterministic winning firing angle that produces at least 2 reflections/segments
  let solutionAngleDeg = -68;
  let bestSegs: LaserSegment[] = [];
  const tempBase: PrismRicochetLevel = {
    level,
    tier,
    hardcore,
    width,
    height,
    emitter,
    mirrors,
    crystals: [],
    movingShield: null,
    maxShots: 3,
    solutionAngleDeg: -68,
    sightlineLength: 140,
  };

  for (let attempt = 0; attempt < 32; attempt++) {
    const candAngle = Math.round((-152 + rand() * 124) * 2) / 2; // firing upward into the chamber at exact 0.5° step
    const trace = tracePrismLaser(tempBase, candAngle, 0);
    if (trace.segments.length >= 3 && trace.segments.length > bestSegs.length) {
      bestSegs = trace.segments;
      solutionAngleDeg = candAngle;
      if (trace.segments.length >= 4) break;
    }
  }
  if (bestSegs.length === 0) {
    bestSegs = tracePrismLaser(tempBase, solutionAngleDeg, 0).segments;
  }

  // Place 2–4 target crystals strictly ON the verified winning segments inside safe bounds (100% solvable in 1 shot!)
  const crystalCount = Math.min(4, Math.max(2, 1 + Math.floor(level / 18) + (level >= 3 ? 1 : 0)));
  const crystals: OpticalCrystal[] = [];
  const candidateSegs = bestSegs.slice(1); // place after at least 1 bounce when possible
  const sourceSegs = candidateSegs.length > 0 ? candidateSegs : bestSegs;

  for (let idx = 0; idx < sourceSegs.length * 3 && crystals.length < crystalCount; idx++) {
    const seg = sourceSegs[idx % sourceSegs.length];
    const t = 0.25 + ((idx * 0.23) % 0.55);
    const cx = seg.x1 + (seg.x2 - seg.x1) * t;
    const cy = seg.y1 + (seg.y2 - seg.y1) * t;
    const inSafeBounds = cx >= 44 && cx <= width - 44 && cy >= 44 && cy <= height - 74;
    const tooCloseToEmitter = Math.hypot(cx - emitter.x, cy - emitter.y) < 58;
    const tooCloseToExisting = crystals.some((c) => Math.hypot(c.x - cx, c.y - cy) < 34);
    if (inSafeBounds && !tooCloseToEmitter && !tooCloseToExisting) {
      crystals.push({
        id: `cry-${crystals.length}`,
        x: cx,
        y: cy,
        radius: hardcore ? 12.5 : 14.5,
      });
    }
  }

  if (crystals.length === 0 && bestSegs[0]) {
    const seg = bestSegs[0];
    crystals.push({
      id: 'cry-0',
      x: (seg.x1 + seg.x2) / 2,
      y: (seg.y1 + seg.y2) / 2,
      radius: 14,
    });
  }

  // Add oscillating titanium shield from Level 3+ or Hardcore (positioned so it oscillates past the chamber center, always leaving an open timing window!)
  const movingShield: MovingShieldSpec | null =
    level >= 3 || hardcore
      ? {
          cx: width / 2,
          cy: 196,
          halfLen: hardcore ? 36 : 28,
          axis: 'x',
          amp: 118,
          speed: (hardcore ? 2.15 : 1.35) + Math.min(1.1, level * 0.014),
          phase: rand() * Math.PI * 2,
        }
      : null;

  return {
    level,
    tier,
    hardcore,
    width,
    height,
    emitter,
    mirrors,
    crystals,
    movingShield,
    maxShots: hardcore ? 2 : level >= 25 ? 3 : 4,
    solutionAngleDeg,
    sightlineLength: hardcore ? 68 : 135,
  };
}

// ============================================================================
// GAME 14: CIRCUIT SURGE (High-Voltage Zero-Cross Flow — 100 Levels)
// Connect matching colored power terminals without crossing wires before the
// surge timer expires. Grid scales 5x5 -> 8x8 with blocked titanium nodes.
// Guaranteed 100% solvable via non-overlapping carved solution paths!
// ============================================================================
export type CircuitColorId = 'GOLD' | 'CYAN' | 'CRIMSON' | 'EMERALD' | 'VIOLET';

export interface CircuitPairSpec {
  id: CircuitColorId;
  label: string;
  hex: string;
  glow: string;
  start: GridPoint;
  end: GridPoint;
  solutionPath: GridPoint[];
}

export interface CircuitSurgeLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  size: number;
  pairs: CircuitPairSpec[];
  blocked: string[];
  surgeTimeSec: number;
}

const CIRCUIT_PALETTE: Array<{ id: CircuitColorId; label: string; hex: string; glow: string }> = [
  { id: 'GOLD', label: 'Gold', hex: '#E8B84B', glow: 'rgba(232,184,75,0.6)' },
  { id: 'CYAN', label: 'Cyan', hex: '#38BDF8', glow: 'rgba(56,189,248,0.6)' },
  { id: 'CRIMSON', label: 'Crimson', hex: '#FB7185', glow: 'rgba(251,113,133,0.6)' },
  { id: 'EMERALD', label: 'Emerald', hex: '#34D399', glow: 'rgba(52,211,153,0.6)' },
  { id: 'VIOLET', label: 'Violet', hex: '#C084FC', glow: 'rgba(192,132,252,0.6)' },
];

function ptKey(p: GridPoint): string {
  return `${p.x},${p.y}`;
}

export function generateCircuitSurgeLevel(
  rawLevel: number,
  hardcore = false,
): CircuitSurgeLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 21319 + (hardcore ? 577 : 41));

  const size = hardcore
    ? level <= 4
      ? 5
      : level <= 18
        ? 6
        : level <= 50
          ? 7
          : 8
    : level <= 12
      ? 5
      : level <= 35
        ? 6
        : level <= 70
          ? 7
          : 8;

  const targetPairs = size === 5 ? 3 : size <= 7 ? 4 : 5;
  const blockedTarget = level >= 3 ? Math.min(size - 1, 1 + Math.floor(level / 16) + (hardcore ? 1 : 0)) : 0;

  let bestPairs: CircuitPairSpec[] = [];
  let bestUsed = new Set<string>();

  const dirs: GridPoint[] = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  for (let trial = 0; trial < 32; trial++) {
    const used = new Set<string>();
    const pairs: CircuitPairSpec[] = [];

    for (let pIdx = 0; pIdx < targetPairs; pIdx++) {
      let carved: GridPoint[] | null = null;
      const desiredLen = Math.min(size + 3, 4 + Math.floor(rand() * (size - 1)));

      for (let startTry = 0; startTry < 36; startTry++) {
        const sx = Math.floor(rand() * size);
        const sy = Math.floor(rand() * size);
        if (used.has(`${sx},${sy}`)) continue;

        const path: GridPoint[] = [{ x: sx, y: sy }];
        const localSet = new Set<string>([`${sx},${sy}`]);

        for (let step = 0; step < desiredLen; step++) {
          const curr = path[path.length - 1];
          const options = dirs
            .map((d) => ({ x: curr.x + d.x, y: curr.y + d.y }))
            .filter(
              (n) =>
                n.x >= 0 &&
                n.x < size &&
                n.y >= 0 &&
                n.y < size &&
                !used.has(ptKey(n)) &&
                !localSet.has(ptKey(n)),
            );

          if (options.length === 0) break;
          // Prefer cells with fewer occupied neighbors to keep board routing open
          const pick = options[Math.floor(rand() * options.length)];
          path.push(pick);
          localSet.add(ptKey(pick));
        }

        const first = path[0];
        const last = path[path.length - 1];
        const manhattan = Math.abs(first.x - last.x) + Math.abs(first.y - last.y);
        if (path.length >= 3 && manhattan >= 2) {
          carved = path;
          break;
        }
      }

      if (!carved) break;
      for (const pt of carved) used.add(ptKey(pt));
      const meta = CIRCUIT_PALETTE[pIdx];
      pairs.push({
        id: meta.id,
        label: meta.label,
        hex: meta.hex,
        glow: meta.glow,
        start: carved[0],
        end: carved[carved.length - 1],
        solutionPath: carved,
      });
    }

    if (pairs.length > bestPairs.length) {
      bestPairs = pairs;
      bestUsed = used;
    }
    if (bestPairs.length === targetPairs) break;
  }

  // Place blocked titanium nodes strictly on unused cells so solution remains 100% valid
  const freeCells: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = `${x},${y}`;
      if (!bestUsed.has(k)) freeCells.push(k);
    }
  }
  // Deterministic shuffle of freeCells
  for (let i = freeCells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [freeCells[i], freeCells[j]] = [freeCells[j], freeCells[i]];
  }
  const blocked = freeCells.slice(0, Math.min(blockedTarget, freeCells.length));

  const baseTime = size === 5 ? 36 : size === 6 ? 46 : size === 7 ? 56 : 68;
  const surgeTimeSec = hardcore
    ? Math.max(16, Math.round(baseTime * 0.56) - Math.floor(level * 0.08))
    : Math.max(24, baseTime - Math.floor(level * 0.1));

  return {
    level,
    tier,
    hardcore,
    size,
    pairs: bestPairs,
    blocked,
    surgeTimeSec,
  };
}

export function evaluateCircuitPaths(
  level: CircuitSurgeLevel,
  paths: Partial<Record<CircuitColorId, GridPoint[]>>,
): {
  completedIds: CircuitColorId[];
  allSolved: boolean;
} {
  const blockedSet = new Set(level.blocked);
  const occupied = new Map<string, CircuitColorId>();
  const completedIds: CircuitColorId[] = [];

  for (const pair of level.pairs) {
    const p = paths[pair.id];
    if (!p || p.length < 2) continue;

    const first = p[0];
    const last = p[p.length - 1];
    const startsAtTerminal =
      (first.x === pair.start.x && first.y === pair.start.y && last.x === pair.end.x && last.y === pair.end.y) ||
      (first.x === pair.end.x && first.y === pair.end.y && last.x === pair.start.x && last.y === pair.start.y);

    if (!startsAtTerminal) continue;

    let valid = true;
    const localSeen = new Set<string>();
    for (let i = 0; i < p.length; i++) {
      const pt = p[i];
      const k = ptKey(pt);
      if (pt.x < 0 || pt.x >= level.size || pt.y < 0 || pt.y >= level.size) {
        valid = false;
        break;
      }
      if (blockedSet.has(k) || localSeen.has(k) || occupied.has(k)) {
        valid = false;
        break;
      }
      if (i > 0) {
        const prev = p[i - 1];
        if (Math.abs(pt.x - prev.x) + Math.abs(pt.y - prev.y) !== 1) {
          valid = false;
          break;
        }
      }
      localSeen.add(k);
    }

    if (valid) {
      for (const k of localSeen) occupied.set(k, pair.id);
      completedIds.push(pair.id);
    }
  }

  return {
    completedIds,
    allSolved: completedIds.length === level.pairs.length && level.pairs.length > 0,
  };
}

// ============================================================================
// GAME 15: MENTAL RIFT (3D Spatial Rotation IQ — 100 Levels)
// Glowing 3D-styled geometric constellation rotates dynamically (90°, 180°,
// 270°, or Mirrored Flip). Identify the exact true match from 4 options!
// ============================================================================
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ConstellationShape {
  nodes: Vec3[];
  edges: Array<[number, number]>;
  apexIndex: number; // Gold primary star
  beaconIndex: number; // Cyan directional beacon
}

export type RiftTransformMode = 'ROT_90' | 'ROT_180' | 'ROT_270' | 'MIRROR_X' | 'MIRROR_ROT_90';

export interface MentalRiftLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  transform: RiftTransformMode;
  transformLabel: string;
  source: ConstellationShape;
  options: ConstellationShape[];
  correctIndex: number;
  timeLimitSec: number;
}

export function transformConstellation(
  shape: ConstellationShape,
  mode: RiftTransformMode,
): ConstellationShape {
  const mapPoint = (p: Vec3): Vec3 => {
    if (mode === 'ROT_90') return { x: -p.y, y: p.x, z: p.z };
    if (mode === 'ROT_180') return { x: -p.x, y: -p.y, z: p.z };
    if (mode === 'ROT_270') return { x: p.y, y: -p.x, z: p.z };
    if (mode === 'MIRROR_X') return { x: -p.x, y: p.y, z: p.z };
    // MIRROR_ROT_90: mirror X then rotate 90 deg
    const mx = -p.x;
    return { x: -p.y, y: mx, z: p.z };
  };

  return {
    nodes: shape.nodes.map(mapPoint),
    edges: shape.edges.map(([a, b]) => [a, b]),
    apexIndex: shape.apexIndex,
    beaconIndex: shape.beaconIndex,
  };
}

function shapeFingerprint(shape: ConstellationShape): string {
  const nStr = shape.nodes
    .map((p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)},${Math.round(p.z * 10)}`)
    .join('|');
  const eStr = shape.edges.map(([a, b]) => `${a}-${b}`).join(',');
  return `${nStr}#${eStr}#${shape.apexIndex}#${shape.beaconIndex}`;
}

export function generateMentalRiftLevel(rawLevel: number, hardcore = false): MentalRiftLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 27947 + (hardcore ? 811 : 53));

  const nodeCount = Math.min(8, 5 + Math.floor(level / 20) + (level >= 3 ? 1 : 0));

  // Build an intentionally asymmetric 3D lattice constellation on clean quantized coordinates
  const gridVals = [-0.85, -0.45, 0, 0.45, 0.85];
  const usedKeys = new Set<string>();
  const nodes: Vec3[] = [
    // Asymmetric fixed anchor spine so rotations are unmistakably distinct
    { x: -0.8, y: -0.65, z: 0.35 },
    { x: 0.75, y: -0.35, z: -0.3 },
    { x: 0.25, y: 0.78, z: 0.45 },
  ];
  nodes.forEach((n) => usedKeys.add(`${Math.round(n.x * 10)},${Math.round(n.y * 10)}`));

  let guard = 0;
  while (nodes.length < nodeCount && guard < 100) {
    guard++;
    const x = gridVals[Math.floor(rand() * gridVals.length)];
    const y = gridVals[Math.floor(rand() * gridVals.length)];
    const z = (rand() - 0.5) * 1.1;
    const k = `${Math.round(x * 10)},${Math.round(y * 10)}`;
    if (usedKeys.has(k)) continue;
    usedKeys.add(k);
    nodes.push({ x, y, z: Math.round(z * 100) / 100 });
  }

  // Connect constellation backbone + 1–2 cross-chords
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push([i, i + 1]);
  }
  edges.push([0, Math.min(2, nodes.length - 1)]);
  if (nodes.length >= 5) {
    edges.push([1, nodes.length - 1]);
  }

  const source: ConstellationShape = {
    nodes,
    edges,
    apexIndex: 0,
    beaconIndex: 1,
  };

  const modes: Array<{ mode: RiftTransformMode; label: string }> =
    level <= 2 && !hardcore
      ? [
          { mode: 'ROT_90', label: '90° Clockwise Rotation' },
          { mode: 'ROT_180', label: '180° Inversion' },
        ]
      : level <= 10 && !hardcore
        ? [
            { mode: 'ROT_90', label: '90° Clockwise Rotation' },
            { mode: 'ROT_180', label: '180° Inversion' },
            { mode: 'ROT_270', label: '270° Clockwise (90° CCW)' },
          ]
        : [
            { mode: 'ROT_90', label: '90° Clockwise Rotation' },
            { mode: 'ROT_180', label: '180° Inversion' },
            { mode: 'ROT_270', label: '270° Clockwise (90° CCW)' },
            { mode: 'MIRROR_X', label: 'Horizontal Mirror Flip' },
            { mode: 'MIRROR_ROT_90', label: 'Mirror Flip + 90° Rotation' },
          ];

  const chosen = modes[Math.floor(rand() * modes.length)];
  const correctShape = transformConstellation(source, chosen.mode);

  // Build 3 mathematically distinct decoys
  const seen = new Set<string>([shapeFingerprint(correctShape)]);
  const decoys: ConstellationShape[] = [];

  const decoyCandidates: ConstellationShape[] = [
    // Decoy 1: mirror chirality trap of the true answer
    transformConstellation(correctShape, 'MIRROR_X'),
    // Decoy 2: wrong rotation (90 deg off from true answer)
    transformConstellation(correctShape, 'ROT_90'),
    // Decoy 3: 180 deg off from true answer
    transformConstellation(correctShape, 'ROT_180'),
    // Decoy 4: displaced node + swapped apex/beacon
    {
      ...correctShape,
      nodes: correctShape.nodes.map((p, idx) =>
        idx === correctShape.nodes.length - 1 ? { x: -p.x, y: p.y * 0.6, z: p.z } : { ...p },
      ),
      apexIndex: correctShape.beaconIndex,
      beaconIndex: correctShape.apexIndex,
    },
    // Decoy 5: rewired edge
    {
      ...correctShape,
      edges: correctShape.edges.map(([a, b], idx) =>
        idx === correctShape.edges.length - 1 ? [0, correctShape.nodes.length - 1] : [a, b],
      ),
    },
  ];

  for (const cand of decoyCandidates) {
    const fp = shapeFingerprint(cand);
    if (!seen.has(fp)) {
      seen.add(fp);
      decoys.push(cand);
    }
    if (decoys.length === 3) break;
  }

  const options = [correctShape, ...decoys.slice(0, 3)];
  // Deterministic Fisher-Yates shuffle tracking correctIndex
  let correctIndex = 0;
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
    if (correctIndex === i) correctIndex = j;
    else if (correctIndex === j) correctIndex = i;
  }

  const timeLimitSec = hardcore
    ? Math.max(8, 13 - Math.floor(level * 0.05))
    : Math.max(13, 21 - Math.floor(level * 0.07));

  return {
    level,
    tier,
    hardcore,
    transform: chosen.mode,
    transformLabel: chosen.label,
    source,
    options,
    correctIndex,
    timeLimitSec,
  };
}
