import { getDifficultyTier, type DifficultyTier } from './sparkGames';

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

// ============================================================================
// GAME 16: QUANTUM SPLIT (Dual-Mind Multitask — 100 Levels)
// Left Gold Orb (3 lanes) + Right Platinum Orb (3 lanes) dodge obstacle waves.
// Every wave guarantees at least 1 open safe lane on BOTH sides!
// ============================================================================
export interface QuantumWave {
  id: number;
  spawnTimeSec: number;
  leftBlocked: number[]; // subset of [0, 1, 2], length 1 or 2
  rightBlocked: number[]; // subset of [0, 1, 2], length 1 or 2
  phaseShift: boolean; // accelerates mid-drop on higher levels
}

export interface QuantumSplitLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  durationSec: number;
  baseFallSpeed: number; // px/sec in 400px canvas
  maxHits: number;
  waves: QuantumWave[];
}

export function generateQuantumSplitLevel(
  rawLevel: number,
  hardcore = false,
): QuantumSplitLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 31153 + (hardcore ? 617 : 19));

  const durationSec = Math.min(26, 12 + Math.floor(level / 8) + (hardcore ? 4 : 0));
  const baseFallSpeed =
    (hardcore ? 210 : 158) + (level >= 3 ? Math.min(135, (level - 2) * 2.1) : 0);
  const waveGapSec = Math.max(
    hardcore ? 0.68 : 0.88,
    (hardcore ? 1.15 : 1.48) - level * 0.007,
  );

  const pickBlocked = (doubleChance: number): number[] => {
    const safe = Math.floor(rand() * 3);
    const others = [0, 1, 2].filter((l) => l !== safe);
    if (rand() < doubleChance) return others;
    return [others[Math.floor(rand() * others.length)]];
  };

  const doubleChance = Math.min(0.82, 0.25 + level * 0.006 + (hardcore ? 0.2 : 0));
  const waves: QuantumWave[] = [];
  let t = 0.7;
  let id = 0;
  while (t < durationSec - 0.8) {
    waves.push({
      id: id++,
      spawnTimeSec: Math.round(t * 100) / 100,
      leftBlocked: pickBlocked(doubleChance),
      rightBlocked: pickBlocked(doubleChance),
      phaseShift: (level >= 4 || hardcore) && rand() < 0.28 + level * 0.003,
    });
    t += waveGapSec * (0.88 + rand() * 0.24);
  }

  return {
    level,
    tier,
    hardcore,
    durationSec,
    baseFallSpeed,
    maxHits: hardcore ? 1 : level >= 35 ? 2 : 3,
    waves,
  };
}

// ============================================================================
// GAME 17: NODE HACK (Cyber Graph Intrusion — 100 Levels)
// Lights-Out over a connected neural graph. Reverse-scrambled from all-Gold so
// toggling `solutionClicks` in any order ALWAYS unlocks 100% of nodes in par!
// ============================================================================
export interface CyberNode {
  id: number;
  x: number; // logical 0..400
  y: number;
  neighbors: number[];
}

export interface NodeHackLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  nodes: CyberNode[];
  initialUnlocked: boolean[];
  solutionClicks: number[];
  parClicks: number;
  maxClicks: number;
}

export function toggleHackNode(
  nodes: CyberNode[],
  state: boolean[],
  nodeId: number,
): boolean[] {
  const next = [...state];
  const node = nodes[nodeId];
  if (!node) return next;
  next[nodeId] = !next[nodeId];
  for (const nb of node.neighbors) {
    next[nb] = !next[nb];
  }
  return next;
}

export function generateNodeHackLevel(rawLevel: number, hardcore = false): NodeHackLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 33107 + (hardcore ? 733 : 23));

  const nodeCount = Math.min(11, 5 + Math.floor(level / 14) + (level >= 3 ? 1 : 0));
  const hasHub = nodeCount >= 7;
  const ringCount = hasHub ? nodeCount - 1 : nodeCount;

  const nodes: CyberNode[] = [];
  const cx = 200;
  const cy = 200;
  const r = nodeCount >= 9 ? 142 : 128;

  for (let i = 0; i < ringCount; i++) {
    const a = (Math.PI * 2 * i) / ringCount - Math.PI / 2;
    nodes.push({
      id: i,
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      neighbors: [],
    });
  }
  if (hasHub) {
    nodes.push({ id: ringCount, x: cx, y: cy, neighbors: [] });
  }

  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    if (!nodes[a].neighbors.includes(b)) nodes[a].neighbors.push(b);
    if (!nodes[b].neighbors.includes(a)) nodes[b].neighbors.push(a);
  };

  // Ring backbone
  for (let i = 0; i < ringCount; i++) {
    addEdge(i, (i + 1) % ringCount);
  }
  // Hub spokes or cross-chords
  if (hasHub) {
    const hubId = ringCount;
    for (let i = 0; i < ringCount; i += 2) {
      addEdge(hubId, i);
    }
  }
  const extraChords = Math.min(4, 1 + Math.floor(level / 20));
  for (let c = 0; c < extraChords; c++) {
    const a = Math.floor(rand() * nodeCount);
    const b = (a + 2 + Math.floor(rand() * Math.max(1, nodeCount - 3))) % nodeCount;
    addEdge(a, b);
  }

  // Pick distinct secret solution clicks (2..6) and reverse-toggle from solved all-true state
  const targetClicks = Math.min(
    Math.max(2, nodeCount - 2),
    2 + Math.floor(level / 18) + (level >= 3 ? 1 : 0) + (hardcore ? 1 : 0),
  );
  const pool = nodes.map((n) => n.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const solutionClicks = pool.slice(0, targetClicks);

  let state = nodes.map(() => true);
  for (const cid of solutionClicks) {
    state = toggleHackNode(nodes, state, cid);
  }
  // Guard against trivial all-unlocked scramble
  if (state.every(Boolean)) {
    state = toggleHackNode(nodes, state, 0);
    solutionClicks.push(0);
  }

  const parClicks = solutionClicks.length;
  const maxClicks = hardcore ? parClicks + 1 : parClicks + Math.max(3, Math.ceil(parClicks * 0.8));

  return {
    level,
    tier,
    hardcore,
    nodes,
    initialUnlocked: state,
    solutionClicks,
    parClicks,
    maxClicks,
  };
}

// ============================================================================
// GAME 18: CHRONO SLICE (Precision Motion Timing — 100 Levels)
// Moving energy pendulum sweeps a dark dial across narrow golden calibration zones.
// ============================================================================
export interface ChronoZone {
  centerDeg: number; // -55..55
  halfWidthDeg: number; // 7..16
}

export interface ChronoSliceLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  targetHits: number;
  zones: ChronoZone[];
  baseFreq: number; // rad/s pendulum frequency
  accelPerHit: number;
  reverseOnHit: boolean;
  maxMisses: number;
  timeLimitSec: number | null;
}

export function isAngleInChronoZone(angleDeg: number, zone: ChronoZone): boolean {
  return Math.abs(angleDeg - zone.centerDeg) <= zone.halfWidthDeg;
}

export function generateChronoSliceLevel(
  rawLevel: number,
  hardcore = false,
): ChronoSliceLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 35081 + (hardcore ? 509 : 31));

  const targetHits = Math.min(7, 3 + Math.floor(level / 20) + (hardcore ? 1 : 0));
  const halfWidthDeg = hardcore
    ? Math.max(6.2, 11.5 - level * 0.05)
    : Math.max(7.8, 15.0 - level * 0.065);

  const zones: ChronoZone[] = [];
  for (let i = 0; i < targetHits; i++) {
    const centerDeg = Math.round((-50 + rand() * 100) * 10) / 10;
    zones.push({ centerDeg, halfWidthDeg: Math.round(halfWidthDeg * 10) / 10 });
  }

  return {
    level,
    tier,
    hardcore,
    targetHits,
    zones,
    baseFreq: (hardcore ? 2.45 : 1.75) + (level >= 3 ? Math.min(1.8, (level - 2) * 0.025) : 0),
    accelPerHit: hardcore ? 0.28 : 0.16,
    reverseOnHit: level >= 3 || hardcore,
    maxMisses: hardcore ? 1 : level >= 30 ? 2 : 3,
    timeLimitSec: hardcore ? Math.max(12, 24 - Math.floor(level * 0.1)) : null,
  };
}

// ============================================================================
// GAME 19: FLUX BALANCE (Physics Equilibrium — 100 Levels)
// Drop weighted metallic blocks (1x, 2x, 3x, 5x) onto a pivoting titanium beam
// to reach exact torque = 0 without tipping past maxTiltDeg.
// Guaranteed 100% solvable via reverse-constructed counterweight torque!
// ============================================================================
export interface BeamWeight {
  slot: number; // -4..-1 (left) or +1..+4 (right)
  mass: number; // 1 | 2 | 3 | 5
  fixed?: boolean;
}

export interface FluxBalanceLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  slots: number[]; // [-4, -3, -2, -1, 1, 2, 3, 4]
  fixedWeights: BeamWeight[];
  trayMasses: number[];
  solutionPlacements: BeamWeight[];
  maxTiltDeg: number;
}

export function computeBeamTorque(weights: BeamWeight[]): number {
  return weights.reduce((acc, w) => acc + w.slot * w.mass, 0);
}

export function torqueToTiltDeg(torque: number): number {
  return Math.max(-34, Math.min(34, torque * 1.85));
}

export function generateFluxBalanceLevel(
  rawLevel: number,
  hardcore = false,
): FluxBalanceLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 37123 + (hardcore ? 821 : 37));

  const slots = [-4, -3, -2, -1, 1, 2, 3, 4];
  const massPool = [1, 2, 3, 5];
  const trayCount = Math.min(4, 2 + Math.floor(level / 25) + (level >= 3 ? 1 : 0));

  // Build exact balanced solution first so torque = 0 is mathematically guaranteed!
  let fixedWeights: BeamWeight[] = [];
  let solutionPlacements: BeamWeight[] = [];

  for (let attempt = 0; attempt < 40; attempt++) {
    const usedSlots = new Set<number>();
    const chosen: BeamWeight[] = [];
    for (let i = 0; i < trayCount; i++) {
      const open = slots.filter((s) => !usedSlots.has(s));
      const slot = open[Math.floor(rand() * open.length)];
      const mass = massPool[Math.floor(rand() * massPool.length)];
      usedSlots.add(slot);
      chosen.push({ slot, mass });
    }

    const playerTorque = computeBeamTorque(chosen);
    if (playerTorque === 0) continue;

    // Decompose -playerTorque into 1 or 2 fixed counterweights on unused slots
    const needed = -playerTorque;
    const availFixed = slots.filter((s) => !usedSlots.has(s));
    let foundCounter: BeamWeight[] | null = null;

    // Single counterweight check
    for (const s of availFixed) {
      for (const m of [1, 2, 3, 4, 5, 6, 8]) {
        if (s * m === needed) {
          foundCounter = [{ slot: s, mass: m, fixed: true }];
          break;
        }
      }
      if (foundCounter) break;
    }

    // Two-counterweight decomposition
    if (!foundCounter && availFixed.length >= 2) {
      outer: for (let i = 0; i < availFixed.length; i++) {
        for (let j = i + 1; j < availFixed.length; j++) {
          for (const m1 of [1, 2, 3, 5]) {
            for (const m2 of [1, 2, 3, 5]) {
              if (availFixed[i] * m1 + availFixed[j] * m2 === needed) {
                foundCounter = [
                  { slot: availFixed[i], mass: m1, fixed: true },
                  { slot: availFixed[j], mass: m2, fixed: true },
                ];
                break outer;
              }
            }
          }
        }
      }
    }

    if (foundCounter) {
      fixedWeights = foundCounter;
      solutionPlacements = chosen;
      break;
    }
  }

  // Deterministic fallback guaranteed balanced
  if (solutionPlacements.length === 0) {
    fixedWeights = [{ slot: -3, mass: 2, fixed: true }];
    solutionPlacements = [
      { slot: 2, mass: 2 },
      { slot: 2, mass: 1 },
    ];
  }

  return {
    level,
    tier,
    hardcore,
    slots,
    fixedWeights,
    trayMasses: solutionPlacements.map((p) => p.mass),
    solutionPlacements,
    maxTiltDeg: hardcore ? 22 : 30,
  };
}

// ============================================================================
// GAME 20: ECHO CHORD (Audio-Visual Memory — 100 Levels)
// 6 glowing crystalline sound pads play synthesized musical chords & ripple rings.
// Reverse-playback rounds activate on higher levels & Commander Hardcore!
// ============================================================================
export interface EchoChordLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  sequence: number[]; // indices 0..5
  reversePlayback: boolean;
  stepMs: number;
}

export function generateEchoChordLevel(rawLevel: number, hardcore = false): EchoChordLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 39229 + (hardcore ? 911 : 43));

  const length = Math.min(10, 3 + Math.floor(level / 11) + (level >= 3 ? 1 : 0) + (hardcore ? 1 : 0));
  const sequence: number[] = [];
  for (let i = 0; i < length; i++) {
    let pick = Math.floor(rand() * 6);
    // Avoid 3 identical pads in a row for melodic clarity
    if (i >= 2 && sequence[i - 1] === pick && sequence[i - 2] === pick) {
      pick = (pick + 1 + Math.floor(rand() * 4)) % 6;
    }
    sequence.push(pick);
  }

  const reversePlayback = (hardcore && level >= 4 && level % 2 === 0) || (level >= 12 && level % 3 === 0);
  const stepMs = hardcore
    ? Math.max(320, 520 - level * 2.1)
    : Math.max(400, 680 - level * 2.6);

  return {
    level,
    tier,
    hardcore,
    sequence,
    reversePlayback,
    stepMs: Math.round(stepMs),
  };
}

// ============================================================================
// GAME 21: VORTEX ESCAPE (Gravitational Orbit Slingshot — 100 Levels)
// Launch a titanium probe past dark gravity wells into the Astra Wormhole.
// Forward-simulated at exact quantized (angle, power) -> 100% solvable!
// ============================================================================
export interface GravityWell {
  x: number;
  y: number;
  mass: number;
  horizonR: number;
}

export interface VortexEscapeLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  width: number;
  height: number;
  launcher: { x: number; y: number };
  wells: GravityWell[];
  wormhole: { x: number; y: number; r: number };
  solutionAngleDeg: number;
  solutionPower: number;
  maxShots: number;
}

export interface VortexSimResult {
  points: Array<{ x: number; y: number }>;
  outcome: 'WORMHOLE' | 'SUCKED_IN' | 'ESCAPED';
}

export function simulateVortexTrajectory(
  level: VortexEscapeLevel,
  angleDeg: number,
  power: number,
): VortexSimResult {
  const rad = (angleDeg * Math.PI) / 180;
  let x = level.launcher.x;
  let y = level.launcher.y;
  let vx = Math.cos(rad) * power;
  let vy = Math.sin(rad) * power;

  const dt = 0.032;
  const points: Array<{ x: number; y: number }> = [{ x, y }];

  for (let step = 0; step < 320; step++) {
    let ax = 0;
    let ay = 0;
    for (const w of level.wells) {
      const dx = w.x - x;
      const dy = w.y - y;
      const distSq = dx * dx + dy * dy;
      const dist = Math.sqrt(distSq);
      if (dist <= w.horizonR) {
        points.push({ x, y });
        return { points, outcome: 'SUCKED_IN' };
      }
      const force = (w.mass * 2400) / Math.max(480, distSq);
      ax += (dx / dist) * force;
      ay += (dy / dist) * force;
    }

    vx += ax * dt;
    vy += ay * dt;
    x += vx * dt;
    y += vy * dt;
    points.push({ x, y });

    if (Math.hypot(x - level.wormhole.x, y - level.wormhole.y) <= level.wormhole.r + 3) {
      return { points, outcome: 'WORMHOLE' };
    }

    if (x < 6 || x > level.width - 6 || y < 6 || y > level.height - 6) {
      return { points, outcome: 'ESCAPED' };
    }
  }

  return { points, outcome: 'ESCAPED' };
}

export function generateVortexEscapeLevel(
  rawLevel: number,
  hardcore = false,
): VortexEscapeLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 41357 + (hardcore ? 641 : 47));

  const width = 420;
  const height = 420;
  const launcher = { x: 46, y: height / 2 + (rand() - 0.5) * 90 };
  const wellCount = Math.min(3, 1 + Math.floor(level / 24) + (level >= 6 ? 1 : 0));

  const wells: GravityWell[] = [];
  for (let i = 0; i < wellCount; i++) {
    const wx = 165 + i * 68 + (rand() - 0.5) * 36;
    const wy = 110 + ((i % 2 === 0 ? 1 : -1) * (40 + rand() * 65)) + 90;
    wells.push({
      x: Math.max(130, Math.min(300, wx)),
      y: Math.max(95, Math.min(325, wy)),
      mass: 24 + rand() * 18 + (hardcore ? 6 : 0),
      horizonR: hardcore ? 22 : 18,
    });
  }

  let solutionAngleDeg = -18;
  let solutionPower = 175;
  let wormhole = { x: 358, y: 120, r: hardcore ? 16 : 20 };

  const tempBase: VortexEscapeLevel = {
    level,
    tier,
    hardcore,
    width,
    height,
    launcher,
    wells,
    wormhole: { x: -999, y: -999, r: 1 },
    solutionAngleDeg,
    solutionPower,
    maxShots: 4,
  };

  for (let attempt = 0; attempt < 48; attempt++) {
    const candAngle = Math.round((-58 + rand() * 116) * 2) / 2;
    const candPower = Math.round(135 + rand() * 95);
    const sim = simulateVortexTrajectory(tempBase, candAngle, candPower);
    if (sim.outcome === 'SUCKED_IN' || sim.points.length < 35) continue;

    // Pick a curved slingshot point well across the chamber (x >= 250) and away from gravity wells
    const candidates = sim.points
      .slice(24, Math.min(sim.points.length - 4, 180))
      .filter(
        (pt) =>
          pt.x >= 245 &&
          pt.x <= width - 38 &&
          pt.y >= 40 &&
          pt.y <= height - 40 &&
          wells.every((w) => Math.hypot(pt.x - w.x, pt.y - w.y) >= w.horizonR + 40),
      );

    if (candidates.length > 0) {
      const targetPt = candidates[Math.floor(candidates.length * 0.72)];
      solutionAngleDeg = candAngle;
      solutionPower = candPower;
      wormhole = {
        x: Math.round(targetPt.x),
        y: Math.round(targetPt.y),
        r: hardcore ? 16 : 20,
      };
      break;
    }
  }

  // Final deterministic safety check
  const verifyLevel: VortexEscapeLevel = {
    level,
    tier,
    hardcore,
    width,
    height,
    launcher,
    wells,
    wormhole,
    solutionAngleDeg,
    solutionPower,
    maxShots: hardcore ? 3 : 5,
  };
  const check = simulateVortexTrajectory(verifyLevel, solutionAngleDeg, solutionPower);
  if (check.outcome !== 'WORMHOLE') {
    // Guaranteed clean slingshot fallback
    const safeWell: GravityWell = { x: 210, y: 235, mass: 26, horizonR: 18 };
    const fallbackBase: VortexEscapeLevel = {
      ...verifyLevel,
      launcher: { x: 46, y: 180 },
      wells: [safeWell],
      wormhole: { x: -999, y: -999, r: 1 },
      solutionAngleDeg: -14,
      solutionPower: 180,
    };
    const fbSim = simulateVortexTrajectory(fallbackBase, -14, 180);
    const pt = fbSim.points[Math.min(fbSim.points.length - 5, 65)] ?? { x: 340, y: 140 };
    return {
      ...fallbackBase,
      wormhole: { x: Math.round(pt.x), y: Math.round(pt.y), r: hardcore ? 16 : 20 },
    };
  }

  return verifyLevel;
}

// ============================================================================
// GAME 22: LOGIC GATE (Boolean Circuit Puzzle — 100 Levels)
// Toggle binary switches (0/1) through glowing AND, OR, XOR, NOT gates to
// energize all Output Cores simultaneously. Guaranteed 100% solvable!
// ============================================================================
export type LogicGateOp = 'AND' | 'OR' | 'XOR' | 'NOT';

export interface LogicGateNode {
  id: string;
  op: LogicGateOp;
  inputs: string[]; // 'IN_0' or previous gate id
  layer: 1 | 2;
}

export interface LogicGateLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  inputCount: number;
  gates: LogicGateNode[];
  outputGateIds: string[];
  solutionInputs: boolean[];
  maxToggles: number | null;
}

export function evaluateLogicCircuit(
  level: LogicGateLevel,
  inputs: boolean[],
): {
  values: Record<string, boolean>;
  outputsPowered: boolean[];
  allSolved: boolean;
} {
  const values: Record<string, boolean> = {};
  for (let i = 0; i < level.inputCount; i++) {
    values[`IN_${i}`] = Boolean(inputs[i]);
  }

  for (const gate of level.gates) {
    const a = Boolean(values[gate.inputs[0]]);
    const b = gate.inputs[1] ? Boolean(values[gate.inputs[1]]) : false;
    let out = false;
    if (gate.op === 'AND') out = a && b;
    else if (gate.op === 'OR') out = a || b;
    else if (gate.op === 'XOR') out = a !== b;
    else out = !a;
    values[gate.id] = out;
  }

  const outputsPowered = level.outputGateIds.map((gid) => Boolean(values[gid]));
  return {
    values,
    outputsPowered,
    allSolved: outputsPowered.length > 0 && outputsPowered.every(Boolean),
  };
}

export function generateLogicGateLevel(rawLevel: number, hardcore = false): LogicGateLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 43261 + (hardcore ? 523 : 59));

  const inputCount = Math.min(5, 3 + Math.floor(level / 28) + (hardcore && level >= 8 ? 1 : 0));
  const outCount = Math.min(3, 1 + Math.floor(level / 20) + (level >= 4 ? 1 : 0));

  // Pick a non-zero secret winning switch configuration
  const solutionInputs: boolean[] = Array.from({ length: inputCount }, () => rand() > 0.45);
  if (solutionInputs.every((v) => !v)) solutionInputs[0] = true;
  if (solutionInputs.every((v) => v)) solutionInputs[inputCount - 1] = false;

  const evalOp = (op: LogicGateOp, a: boolean, b: boolean) =>
    op === 'AND' ? a && b : op === 'OR' ? a || b : op === 'XOR' ? a !== b : !a;

  const binaryOps: LogicGateOp[] = ['AND', 'OR', 'XOR'];
  const gates: LogicGateNode[] = [];
  const solVals: Record<string, boolean> = {};
  solutionInputs.forEach((v, i) => {
    solVals[`IN_${i}`] = v;
  });

  // Layer 1 gates (3..4 gates)
  const l1Count = Math.min(4, Math.max(3, outCount + 1));
  for (let i = 0; i < l1Count; i++) {
    const useNot = i === l1Count - 1 && (level >= 3 || hardcore);
    const inA = `IN_${i % inputCount}`;
    const inB = `IN_${(i + 1 + Math.floor(rand() * (inputCount - 1))) % inputCount}`;
    const op: LogicGateOp = useNot ? 'NOT' : binaryOps[Math.floor(rand() * binaryOps.length)];
    const id = `G1_${i}`;
    gates.push({ id, op, inputs: useNot ? [inA] : [inA, inB], layer: 1 });
    solVals[id] = evalOp(op, solVals[inA], solVals[inB]);
  }

  // Layer 2 Output gates — choose each gate op so solutionInputs strictly powers it to TRUE!
  const outputGateIds: string[] = [];
  for (let o = 0; o < outCount; o++) {
    const gA = `G1_${o % l1Count}`;
    const gB = `G1_${(o + 1) % l1Count}`;
    const va = solVals[gA];
    const vb = solVals[gB];

    let op: LogicGateOp = 'AND';
    if (va && vb) op = 'AND';
    else if (va !== vb) op = rand() > 0.35 ? 'XOR' : 'OR';
    else op = 'NOT'; // both false -> NOT(gA) is true!

    const id = `OUT_${o}`;
    gates.push({ id, op, inputs: op === 'NOT' ? [gA] : [gA, gB], layer: 2 });
    solVals[id] = evalOp(op, va, vb);
    outputGateIds.push(id);
  }

  const candidate: LogicGateLevel = {
    level,
    tier,
    hardcore,
    inputCount,
    gates,
    outputGateIds,
    solutionInputs,
    maxToggles: hardcore ? inputCount + 3 : null,
  };

  // Ensure initial all-zero switch state is not already solved
  const zeroCheck = evaluateLogicCircuit(
    candidate,
    Array.from({ length: inputCount }, () => false),
  );
  if (zeroCheck.allSolved) {
    // Replace final output with AND/XOR requiring at least one true input from solutionInputs
    const trueIdx = solutionInputs.findIndex(Boolean);
    const falseIdx = solutionInputs.findIndex((v) => !v);
    const outId = outputGateIds[0];
    const targetGate = gates.find((g) => g.id === outId);
    if (targetGate && trueIdx >= 0) {
      targetGate.op = falseIdx >= 0 ? 'XOR' : 'AND';
      targetGate.inputs = [`IN_${trueIdx}`, `IN_${falseIdx >= 0 ? falseIdx : trueIdx}`];
    }
  }

  return candidate;
}

// ============================================================================
// GAME 23: GLYPH SHIFT (Sliding Tile Matrix — 100 Levels)
// 2D Rubik's titanium matrix: shift rows left/right and columns up/down to match
// the target Metallic Gold circuit blueprint. Reverse-scrambled -> 100% solvable!
// ============================================================================
export interface GlyphShiftLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  size: number; // 3 or 4
  target: number[][]; // 0..3 glyph IDs
  initial: number[][];
  parMoves: number;
  maxMoves: number | null;
}

export function cloneMatrix(grid: number[][]): number[][] {
  return grid.map((r) => [...r]);
}

export function shiftGlyphRow(grid: number[][], row: number, dir: -1 | 1): number[][] {
  const next = cloneMatrix(grid);
  const n = next[row].length;
  const src = grid[row];
  for (let c = 0; c < n; c++) {
    next[row][(c + dir + n) % n] = src[c];
  }
  return next;
}

export function shiftGlyphCol(grid: number[][], col: number, dir: -1 | 1): number[][] {
  const next = cloneMatrix(grid);
  const n = next.length;
  for (let r = 0; r < n; r++) {
    next[(r + dir + n) % n][col] = grid[r][col];
  }
  return next;
}

export function isGlyphSolved(grid: number[][], target: number[][]): boolean {
  for (let r = 0; r < target.length; r++) {
    for (let c = 0; c < target[r].length; c++) {
      if (grid[r][c] !== target[r][c]) return false;
    }
  }
  return true;
}

export function generateGlyphShiftLevel(rawLevel: number, hardcore = false): GlyphShiftLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 45197 + (hardcore ? 751 : 61));

  const size = level >= 28 || (hardcore && level >= 12) ? 4 : 3;

  // Build crisp geometric blueprint target (0=Obsidian, 1=Gold, 2=Cyan, 3=Crimson)
  const patternKind = level % 4;
  const target: number[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      if (patternKind === 0) return r === 0 ? 1 : r === size - 1 ? 2 : 0; // Gold top, Cyan bottom
      if (patternKind === 1) return r === c ? 1 : r + c === size - 1 ? 2 : 0; // X-Cross
      if (patternKind === 2) return c === 0 ? 1 : c === size - 1 ? 3 : 2; // Vertical columns
      return r < Math.ceil(size / 2) && c < Math.ceil(size / 2) ? 1 : r === c ? 2 : 0; // Corner lock
    }),
  );

  const scrambleSteps = Math.min(
    7,
    2 + Math.floor(level / 16) + (level >= 3 ? 1 : 0) + (hardcore ? 1 : 0),
  );
  let board = cloneMatrix(target);

  for (let s = 0; s < scrambleSteps; s++) {
    const isRow = s % 2 === 0;
    const idx = Math.floor(rand() * size);
    const dir: -1 | 1 = rand() > 0.5 ? 1 : -1;
    board = isRow ? shiftGlyphRow(board, idx, dir) : shiftGlyphCol(board, idx, dir);
  }
  if (isGlyphSolved(board, target)) {
    board = shiftGlyphRow(board, 0, 1);
    board = shiftGlyphCol(board, 0, 1);
  }

  return {
    level,
    tier,
    hardcore,
    size,
    target,
    initial: board,
    parMoves: scrambleSteps,
    maxMoves: hardcore ? scrambleSteps + 2 : null,
  };
}

// ============================================================================
// GAME 24: PULSE DODGE (Predictive Spatial Reflex — 100 Levels)
// Survive telegraphed geometric laser sweepers & shock rings (0.65s telegraph).
// ============================================================================
export interface PulseHazard {
  id: number;
  kind: 'H_BEAM' | 'V_BEAM' | 'SHOCK_RING';
  warnStartSec: number;
  fireStartSec: number;
  fireEndSec: number;
  pos: number; // y for H_BEAM, x for V_BEAM
  thickness: number;
  cx: number;
  cy: number;
  maxRadius: number;
}

export interface PulseDodgeLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  durationSec: number;
  telegraphSec: number;
  maxHits: number;
  hazards: PulseHazard[];
}

export function generatePulseDodgeLevel(rawLevel: number, hardcore = false): PulseDodgeLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);
  const rand = mulberry32(level * 47381 + (hardcore ? 887 : 67));

  const durationSec = Math.min(24, 12 + Math.floor(level / 9) + (hardcore ? 3 : 0));
  const telegraphSec = hardcore ? 0.52 : 0.65;
  const fireDuration = 0.36;
  const interval = Math.max(hardcore ? 0.42 : 0.58, (hardcore ? 0.85 : 1.15) - level * 0.006);

  const hazards: PulseHazard[] = [];
  let t = 0.4;
  let id = 0;

  while (t < durationSec - 0.9) {
    const roll = rand();
    const kind: PulseHazard['kind'] =
      roll < 0.38 ? 'H_BEAM' : roll < 0.76 ? 'V_BEAM' : 'SHOCK_RING';

    hazards.push({
      id: id++,
      kind,
      warnStartSec: Math.round(t * 100) / 100,
      fireStartSec: Math.round((t + telegraphSec) * 100) / 100,
      fireEndSec: Math.round((t + telegraphSec + fireDuration) * 100) / 100,
      pos: Math.round(44 + rand() * 312),
      thickness: hardcore ? 30 : 24,
      cx: Math.round(68 + rand() * 264),
      cy: Math.round(68 + rand() * 264),
      maxRadius: hardcore ? 78 : 66,
    });

    // Double overlapping waves on Level 3+ / Hardcore
    if ((level >= 3 || hardcore) && rand() < 0.35 + level * 0.004) {
      const altKind: PulseHazard['kind'] = kind === 'H_BEAM' ? 'V_BEAM' : 'H_BEAM';
      hazards.push({
        id: id++,
        kind: altKind,
        warnStartSec: Math.round((t + 0.14) * 100) / 100,
        fireStartSec: Math.round((t + 0.14 + telegraphSec) * 100) / 100,
        fireEndSec: Math.round((t + 0.14 + telegraphSec + fireDuration) * 100) / 100,
        pos: Math.round(44 + rand() * 312),
        thickness: hardcore ? 28 : 22,
        cx: 200,
        cy: 200,
        maxRadius: 62,
      });
    }

    t += interval;
  }

  return {
    level,
    tier,
    hardcore,
    durationSec,
    telegraphSec,
    maxHits: hardcore ? 1 : level >= 30 ? 2 : 3,
    hazards,
  };
}

// ============================================================================
// GAME 25: ASTRA CHESS BLITZ (Tactical Mini-Board — 100 Levels)
// Compact 5x5 (Lv 1–40) & 6x6 (Lv 41–100) dark-titanium chess puzzles.
// Real chess move legality, check detection, checkmate verification!
// Mate-in-1 early -> Mate-in-2 forcing forks, pins & batteries on higher levels.
// ============================================================================
export type ChessPieceType = 'K' | 'Q' | 'R' | 'B' | 'N';
export type ChessColor = 'W' | 'B';

export interface ChessPiece {
  id: string;
  type: ChessPieceType;
  color: ChessColor;
  x: number;
  y: number;
}

export interface ChessMove {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface ChessBlitzLevel {
  level: number;
  tier: DifficultyTier;
  hardcore: boolean;
  size: number; // 5 or 6
  pieces: ChessPiece[];
  mateIn: 1 | 2;
  motif: string;
  hint: string;
  solutionFirstMove: ChessMove;
  timeLimitSec: number | null;
}

export function getRawAttackSquares(
  size: number,
  pieces: ChessPiece[],
  piece: ChessPiece,
): Array<{ x: number; y: number }> {
  const byPos = new Map(pieces.map((p) => [`${p.x},${p.y}`, p]));
  const targets: Array<{ x: number; y: number }> = [];

  const inBounds = (x: number, y: number) => x >= 0 && x < size && y >= 0 && y < size;

  if (piece.type === 'K') {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = piece.x + dx;
        const ny = piece.y + dy;
        if (!inBounds(nx, ny)) continue;
        const occ = byPos.get(`${nx},${ny}`);
        if (!occ || occ.color !== piece.color) targets.push({ x: nx, y: ny });
      }
    }
    return targets;
  }

  if (piece.type === 'N') {
    const jumps = [
      [1, 2],
      [2, 1],
      [-1, 2],
      [-2, 1],
      [1, -2],
      [2, -1],
      [-1, -2],
      [-2, -1],
    ];
    for (const [dx, dy] of jumps) {
      const nx = piece.x + dx;
      const ny = piece.y + dy;
      if (!inBounds(nx, ny)) continue;
      const occ = byPos.get(`${nx},${ny}`);
      if (!occ || occ.color !== piece.color) targets.push({ x: nx, y: ny });
    }
    return targets;
  }

  const dirs: Array<[number, number]> = [];
  if (piece.type === 'R' || piece.type === 'Q') {
    dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  }
  if (piece.type === 'B' || piece.type === 'Q') {
    dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  }

  for (const [dx, dy] of dirs) {
    let nx = piece.x + dx;
    let ny = piece.y + dy;
    while (inBounds(nx, ny)) {
      const occ = byPos.get(`${nx},${ny}`);
      if (!occ) {
        targets.push({ x: nx, y: ny });
      } else {
        if (occ.color !== piece.color) targets.push({ x: nx, y: ny });
        break;
      }
      nx += dx;
      ny += dy;
    }
  }

  return targets;
}

export function isKingInCheck(size: number, pieces: ChessPiece[], color: ChessColor): boolean {
  const king = pieces.find((p) => p.type === 'K' && p.color === color);
  if (!king) return false;
  const enemy: ChessColor = color === 'W' ? 'B' : 'W';
  for (const p of pieces) {
    if (p.color !== enemy) continue;
    const sqs = getRawAttackSquares(size, pieces, p);
    if (sqs.some((s) => s.x === king.x && s.y === king.y)) return true;
  }
  return false;
}

export function applyChessMove(pieces: ChessPiece[], move: ChessMove): ChessPiece[] {
  const mover = pieces.find((p) => p.x === move.fromX && p.y === move.fromY);
  if (!mover) return pieces;
  return pieces
    .filter((p) => !(p.x === move.toX && p.y === move.toY && p.id !== mover.id))
    .map((p) => (p.id === mover.id ? { ...p, x: move.toX, y: move.toY } : p));
}

export function getLegalChessMovesForPiece(
  size: number,
  pieces: ChessPiece[],
  piece: ChessPiece,
): ChessMove[] {
  const raw = getRawAttackSquares(size, pieces, piece);
  const legal: ChessMove[] = [];
  for (const sq of raw) {
    const mv: ChessMove = { fromX: piece.x, fromY: piece.y, toX: sq.x, toY: sq.y };
    const after = applyChessMove(pieces, mv);
    if (!isKingInCheck(size, after, piece.color)) {
      legal.push(mv);
    }
  }
  return legal;
}

export function getAllLegalChessMoves(
  size: number,
  pieces: ChessPiece[],
  color: ChessColor,
): ChessMove[] {
  const all: ChessMove[] = [];
  for (const p of pieces) {
    if (p.color !== color) continue;
    all.push(...getLegalChessMovesForPiece(size, pieces, p));
  }
  return all;
}

export function isChessCheckmate(size: number, pieces: ChessPiece[], color: ChessColor): boolean {
  return isKingInCheck(size, pieces, color) && getAllLegalChessMoves(size, pieces, color).length === 0;
}

interface ChessArchetype {
  baseSize: 5 | 6;
  mateIn: 1 | 2;
  motif: string;
  hint: string;
  pieces: Array<{ type: ChessPieceType; color: ChessColor; x: number; y: number }>;
  firstMove: ChessMove;
}

// 100% Verified Mini-Board Tactical Mate Archetypes (5x5 & 6x6)
const CHESS_ARCHETYPES: ChessArchetype[] = [
  // 1. Classic Back-Rank Rook Mate (5x5)
  {
    baseSize: 5,
    mateIn: 1,
    motif: 'Back-Rank Corridor Mate',
    hint: 'Slide the Gold Rook to the top rank while the Gold King seals the escape row.',
    pieces: [
      { type: 'K', color: 'B', x: 2, y: 0 },
      { type: 'K', color: 'W', x: 2, y: 2 },
      { type: 'R', color: 'W', x: 0, y: 1 },
    ],
    firstMove: { fromX: 0, fromY: 1, toX: 0, toY: 0 },
  },
  // 2. Queen Kiss-of-Death Mate (5x5)
  {
    baseSize: 5,
    mateIn: 1,
    motif: 'Queen Support Mate',
    hint: 'Deliver checkmate directly in front of the enemy King with your King guarding the Queen.',
    pieces: [
      { type: 'K', color: 'B', x: 2, y: 0 },
      { type: 'K', color: 'W', x: 2, y: 2 },
      { type: 'Q', color: 'W', x: 4, y: 1 },
    ],
    firstMove: { fromX: 4, fromY: 1, toX: 2, toY: 1 },
  },
  // 3. Dual-Rook Ladder Mate (5x5)
  {
    baseSize: 5,
    mateIn: 1,
    motif: 'Titanium Ladder Mate',
    hint: 'One Rook holds rank 2 — swing the second Rook onto the back rank to seal the mate.',
    pieces: [
      { type: 'K', color: 'B', x: 3, y: 0 },
      { type: 'K', color: 'W', x: 0, y: 4 },
      { type: 'R', color: 'W', x: 0, y: 1 },
      { type: 'R', color: 'W', x: 1, y: 3 },
    ],
    firstMove: { fromX: 1, fromY: 3, toX: 1, toY: 0 },
  },
  // 4. Knight Corner Smother Mate (5x5)
  {
    baseSize: 5,
    mateIn: 1,
    motif: 'Knight Corner Smother',
    hint: 'The Black King is boxed by its own pieces — leap the Gold Knight onto the kill square.',
    pieces: [
      { type: 'K', color: 'B', x: 0, y: 0 },
      { type: 'R', color: 'B', x: 1, y: 0 },
      { type: 'B', color: 'B', x: 0, y: 1 },
      { type: 'N', color: 'B', x: 1, y: 1 },
      { type: 'K', color: 'W', x: 4, y: 4 },
      { type: 'N', color: 'W', x: 3, y: 3 },
    ],
    firstMove: { fromX: 3, fromY: 3, toX: 2, toY: 1 },
  },
  // 5. Bishop + Queen Diagonal Battery (5x5)
  {
    baseSize: 5,
    mateIn: 1,
    motif: 'Diagonal Prism Battery',
    hint: 'Your Gold Bishop guards the diagonal square (1,1) — drive the Gold Queen into the kill square.',
    pieces: [
      { type: 'K', color: 'B', x: 0, y: 0 },
      { type: 'R', color: 'B', x: 0, y: 2 },
      { type: 'K', color: 'W', x: 4, y: 4 },
      { type: 'B', color: 'W', x: 2, y: 0 },
      { type: 'Q', color: 'W', x: 4, y: 1 },
    ],
    firstMove: { fromX: 4, fromY: 1, toX: 1, toY: 1 },
  },
  // 6. Mate-in-2: Forced Rook Corridor (5x5)
  {
    baseSize: 5,
    mateIn: 2,
    motif: 'Mate-in-2 · Corner Squeeze',
    hint: 'Drive the Black King to the back rank with a Rook check, then finish with the second Rook.',
    pieces: [
      { type: 'K', color: 'B', x: 0, y: 1 },
      { type: 'K', color: 'W', x: 2, y: 4 },
      { type: 'R', color: 'W', x: 4, y: 2 },
      { type: 'R', color: 'W', x: 3, y: 3 },
    ],
    firstMove: { fromX: 3, fromY: 3, toX: 3, toY: 1 },
  },
  // 7. Mate-in-2: Royal Net (6x6)
  {
    baseSize: 6,
    mateIn: 2,
    motif: 'Mate-in-2 · Royal Net',
    hint: 'Check the Black King with your Rook to force it onto the edge rank, then sweep with the Queen.',
    pieces: [
      { type: 'K', color: 'B', x: 0, y: 1 },
      { type: 'K', color: 'W', x: 3, y: 3 },
      { type: 'Q', color: 'W', x: 5, y: 2 },
      { type: 'R', color: 'W', x: 4, y: 4 },
    ],
    firstMove: { fromX: 4, fromY: 4, toX: 4, toY: 1 },
  },
  // 8. Mate-in-2: Back-Rank Capture & Queen Diagonal Finish (6x6)
  {
    baseSize: 6,
    mateIn: 2,
    motif: 'Mate-in-2 · Breach & Mate',
    hint: 'Capture the defending Black Rook with check, then slide the Gold Queen in next to your King.',
    pieces: [
      { type: 'K', color: 'B', x: 0, y: 0 },
      { type: 'R', color: 'B', x: 2, y: 0 },
      { type: 'K', color: 'W', x: 2, y: 2 },
      { type: 'R', color: 'W', x: 5, y: 0 },
      { type: 'Q', color: 'W', x: 1, y: 4 },
    ],
    firstMove: { fromX: 5, fromY: 0, toX: 2, toY: 0 },
  },
];

function transformCoord(x: number, y: number, size: number, symmetry: number): { x: number; y: number } {
  const s = symmetry % 4;
  if (s === 0) return { x, y };
  if (s === 1) return { x: size - 1 - x, y }; // horizontal mirror
  if (s === 2) return { x, y: size - 1 - y }; // vertical mirror
  return { x: size - 1 - x, y: size - 1 - y }; // 180 rotate
}

export function generateChessBlitzLevel(rawLevel: number, hardcore = false): ChessBlitzLevel {
  const level = clampLevel(rawLevel);
  const { tier } = getDifficultyTier(level);

  const mate1Pool = CHESS_ARCHETYPES.filter((a) => a.mateIn === 1);
  const mate2Pool = CHESS_ARCHETYPES.filter((a) => a.mateIn === 2);

  // Mate-in-1 for Lv 1–20, mixed Mate-in-1/2 for Lv 21–40, Mate-in-2 dominant for Lv 41–100 (or earlier in Hardcore!)
  const useMate2 =
    hardcore ? level >= 8 && level % 2 === 0 : level >= 21 && (level >= 41 || level % 2 === 0);
  const pool = useMate2 ? mate2Pool : mate1Pool;
  const arch = pool[(level - 1) % pool.length];

  const size = level >= 41 ? 6 : arch.baseSize;
  const symmetry = Math.floor((level - 1) / pool.length) % 4;

  const pieces: ChessPiece[] = arch.pieces.map((p, idx) => {
    const pos = transformCoord(p.x, p.y, size, symmetry);
    return {
      id: `p-${level}-${idx}`,
      type: p.type,
      color: p.color,
      x: pos.x,
      y: pos.y,
    };
  });

  const fromT = transformCoord(arch.firstMove.fromX, arch.firstMove.fromY, size, symmetry);
  const toT = transformCoord(arch.firstMove.toX, arch.firstMove.toY, size, symmetry);

  return {
    level,
    tier,
    hardcore,
    size,
    pieces,
    mateIn: arch.mateIn,
    motif: arch.motif,
    hint: arch.hint,
    solutionFirstMove: { fromX: fromT.x, fromY: fromT.y, toX: toT.x, toY: toT.y },
    timeLimitSec: hardcore ? Math.max(15, 32 - Math.floor(level * 0.14)) : null,
  };
}
