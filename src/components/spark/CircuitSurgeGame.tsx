import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cpu, RotateCcw } from 'lucide-react';
import {
  evaluateCircuitPaths,
  generateCircuitSurgeLevel,
  type CircuitColorId,
} from '../../lib/sparkCanvasEngines';
import { getDifficultyTier, type GridPoint } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkBurstOverlay } from './SparkFxOverlay';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface CircuitSurgeGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const LOGICAL = 400;
const PAD = 18;

export function CircuitSurgeGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: CircuitSurgeGameProps) {
  const puzzle = useMemo(
    () => generateCircuitSurgeLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [paths, setPaths] = useState<Partial<Record<CircuitColorId, GridPoint[]>>>({});
  const [timeLeft, setTimeLeft] = useState(puzzle.surgeTimeSec);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [shakeTick, setShakeTick] = useState(0);
  const [burstTick, setBurstTick] = useState(0);

  const drawRef = useRef({
    paths: {} as Partial<Record<CircuitColorId, GridPoint[]>>,
    activeColor: null as CircuitColorId | null,
    elapsed: 0,
    completedIds: new Set<CircuitColorId>(),
  });

  const blockedSet = useMemo(() => new Set(puzzle.blocked), [puzzle.blocked]);

  const evalResult = useMemo(
    () => evaluateCircuitPaths(puzzle, paths),
    [puzzle, paths],
  );

  useEffect(() => {
    drawRef.current.paths = paths;
    drawRef.current.completedIds = new Set(evalResult.completedIds);
  }, [paths, evalResult.completedIds]);

  const resetLevel = useCallback(() => {
    setPaths({});
    drawRef.current.paths = {};
    drawRef.current.activeColor = null;
    drawRef.current.completedIds = new Set();
    setTimeLeft(puzzle.surgeTimeSec);
    setStatus('playing');
  }, [puzzle.surgeTimeSec]);

  useEffect(() => {
    resetLevel();
  }, [puzzle, resetLevel]);

  // Surge countdown timer
  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setStatus('failed');
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, muted]);

  const cellSize = (LOGICAL - PAD * 2) / puzzle.size;

  const getCellFromPointer = useCallback(
    (clientX: number, clientY: number): GridPoint | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const lx = ((clientX - rect.left) / rect.width) * LOGICAL;
      const ly = ((clientY - rect.top) / rect.height) * LOGICAL;
      const gx = Math.floor((lx - PAD) / cellSize);
      const gy = Math.floor((ly - PAD) / cellSize);
      if (gx < 0 || gx >= puzzle.size || gy < 0 || gy >= puzzle.size) return null;
      return { x: gx, y: gy };
    },
    [cellSize, puzzle.size],
  );

  const terminalAt = useCallback(
    (pt: GridPoint): CircuitColorId | null => {
      for (const pair of puzzle.pairs) {
        if (
          (pair.start.x === pt.x && pair.start.y === pt.y) ||
          (pair.end.x === pt.x && pair.end.y === pt.y)
        ) {
          return pair.id;
        }
      }
      return null;
    },
    [puzzle.pairs],
  );

  const commitPaths = useCallback(
    (next: Partial<Record<CircuitColorId, GridPoint[]>>) => {
      drawRef.current.paths = next;
      setPaths(next);
      const check = evaluateCircuitPaths(puzzle, next);
      if (check.allSolved && status === 'playing') {
        setStatus('won');
        setBurstTick((t) => t + 1);
        playSparkSfx('win', muted);
        onSolved();
      }
    },
    [puzzle, status, muted, onSolved],
  );

  const handlePointerDown = (clientX: number, clientY: number) => {
    if (status !== 'playing') return;
    const cell = getCellFromPointer(clientX, clientY);
    if (!cell) return;
    if (blockedSet.has(`${cell.x},${cell.y}`)) {
      setShakeTick((t) => t + 1);
      playSparkSfx('error', muted);
      return;
    }

    const termColor = terminalAt(cell);
    if (termColor) {
      drawRef.current.activeColor = termColor;
      playSparkSfx('tap', muted);
      commitPaths({ ...drawRef.current.paths, [termColor]: [cell] });
      return;
    }

    // Allow resuming from an existing path cell
    for (const pair of puzzle.pairs) {
      const existing = drawRef.current.paths[pair.id];
      if (!existing) continue;
      const idx = existing.findIndex((p) => p.x === cell.x && p.y === cell.y);
      if (idx >= 0) {
        drawRef.current.activeColor = pair.id;
        playSparkSfx('tap', muted);
        commitPaths({ ...drawRef.current.paths, [pair.id]: existing.slice(0, idx + 1) });
        return;
      }
    }
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (status !== 'playing') return;
    const active = drawRef.current.activeColor;
    if (!active) return;

    const cell = getCellFromPointer(clientX, clientY);
    if (!cell) return;
    if (blockedSet.has(`${cell.x},${cell.y}`)) return;

    const currPath = drawRef.current.paths[active] ?? [];
    if (currPath.length === 0) return;
    const head = currPath[currPath.length - 1];
    if (head.x === cell.x && head.y === cell.y) return;

    // Must move orthogonally 1 step
    if (Math.abs(cell.x - head.x) + Math.abs(cell.y - head.y) !== 1) return;

    // Backtrack if stepping back onto our own wire
    const selfIdx = currPath.findIndex((p) => p.x === cell.x && p.y === cell.y);
    if (selfIdx >= 0) {
      const trimmed = currPath.slice(0, selfIdx + 1);
      commitPaths({ ...drawRef.current.paths, [active]: trimmed });
      return;
    }

    // Cannot enter another color's terminal
    const termColor = terminalAt(cell);
    if (termColor && termColor !== active) {
      setShakeTick((t) => t + 1);
      playSparkSfx('error', muted);
      return;
    }

    // Cannot cross another color's wire (strict zero-crossing rule)
    for (const pair of puzzle.pairs) {
      if (pair.id === active) continue;
      const other = drawRef.current.paths[pair.id];
      if (other?.some((p) => p.x === cell.x && p.y === cell.y)) {
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
        return;
      }
    }

    // Stop extending once both matching terminals of this pair are connected
    const pairSpec = puzzle.pairs.find((p) => p.id === active);
    if (pairSpec && currPath.length >= 2) {
      const prevReached =
        (head.x === pairSpec.start.x && head.y === pairSpec.start.y) ||
        (head.x === pairSpec.end.x && head.y === pairSpec.end.y);
      if (prevReached) return;
    }

    const updated = [...currPath, cell];
    const completedNow =
      pairSpec &&
      ((cell.x === pairSpec.start.x && cell.y === pairSpec.start.y) ||
        (cell.x === pairSpec.end.x && cell.y === pairSpec.end.y));

    if (completedNow) {
      playSparkSfx('lock', muted);
    } else {
      playSparkSfx('tick', muted);
    }

    commitPaths({ ...drawRef.current.paths, [active]: updated });
  };

  // 60fps High-Voltage Circuit Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const render = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      drawRef.current.elapsed += dt;
      const t = drawRef.current.elapsed;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
        canvas.width = LOGICAL * dpr;
        canvas.height = LOGICAL * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#06070A';
      ctx.fillRect(0, 0, LOGICAL, LOGICAL);

      // Draw circuit board grid cells
      for (let y = 0; y < puzzle.size; y++) {
        for (let x = 0; x < puzzle.size; x++) {
          const px = PAD + x * cellSize;
          const py = PAD + y * cellSize;
          const isBlocked = blockedSet.has(`${x},${y}`);

          ctx.fillStyle = isBlocked ? '#1D2230' : '#0C0F18';
          ctx.strokeStyle = isBlocked
            ? 'rgba(251, 113, 133, 0.35)'
            : 'rgba(226, 232, 240, 0.09)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(px + 2, py + 2, cellSize - 4, cellSize - 4, 8);
          ctx.fill();
          ctx.stroke();

          if (isBlocked) {
            ctx.strokeStyle = 'rgba(251, 113, 133, 0.5)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(px + 11, py + 11);
            ctx.lineTo(px + cellSize - 11, py + cellSize - 11);
            ctx.moveTo(px + cellSize - 11, py + 11);
            ctx.lineTo(px + 11, py + cellSize - 11);
            ctx.stroke();
          }
        }
      }

      // Draw glowing energy conduits
      for (const pair of puzzle.pairs) {
        const pts = drawRef.current.paths[pair.id];
        if (!pts || pts.length < 2) continue;
        const isDone = drawRef.current.completedIds.has(pair.id);

        ctx.save();
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          const cx = PAD + (pt.x + 0.5) * cellSize;
          const cy = PAD + (pt.y + 0.5) * cellSize;
          if (idx === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        });
        ctx.strokeStyle = pair.hex;
        ctx.lineWidth = Math.max(7, cellSize * 0.24);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowBlur = isDone ? 18 : 10;
        ctx.shadowColor = pair.hex;
        ctx.stroke();

        // Inner bright white-gold filament
        ctx.strokeStyle = 'rgba(255,255,255,0.62)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Animated surge pulse bead racing along completed circuit!
        if (isDone) {
          const segCount = pts.length - 1;
          const prog = (t * 1.45) % segCount;
          const sIdx = Math.floor(prog);
          const frac = prog - sIdx;
          const a = pts[sIdx];
          const b = pts[Math.min(segCount, sIdx + 1)];
          const bx = PAD + (a.x + (b.x - a.x) * frac + 0.5) * cellSize;
          const by = PAD + (a.y + (b.y - a.y) * frac + 0.5) * cellSize;
          ctx.beginPath();
          ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.shadowBlur = 14;
          ctx.shadowColor = '#FFFFFF';
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw Power Terminals
      for (const pair of puzzle.pairs) {
        const isDone = drawRef.current.completedIds.has(pair.id);
        for (const endPt of [pair.start, pair.end]) {
          const cx = PAD + (endPt.x + 0.5) * cellSize;
          const cy = PAD + (endPt.y + 0.5) * cellSize;
          const r = cellSize * 0.31;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = pair.hex;
          ctx.shadowBlur = isDone ? 18 : 11;
          ctx.shadowColor = pair.hex;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.48, 0, Math.PI * 2);
          ctx.fillStyle = '#06070A';
          ctx.fill();

          ctx.fillStyle = '#F8FAFC';
          ctx.font = `700 ${Math.max(9, Math.round(cellSize * 0.22))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pair.label[0], cx, cy + 0.5);
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle, cellSize, blockedSet]);

  return (
    <section
      key={`circuit-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Cpu className="h-4 w-4 astra-text-gold" />
            Circuit Surge · Level {puzzle.level} / 100 ({puzzle.size}×{puzzle.size})
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Drag from any glowing power terminal to its matching color without crossing wires or striking blocked nodes.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Linked {evalResult.completedIds.length}/{puzzle.pairs.length}
          </span>
          <span className={timeLeft <= 8 ? 'text-rose-500 font-semibold' : 'astra-text-muted'}>
            {timeLeft}s
          </span>
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Circuit Surge board"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Color Terminal Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
        {puzzle.pairs.map((p) => {
          const done = evalResult.completedIds.includes(p.id);
          return (
            <span
              key={p.id}
              className={`inline-flex items-center gap-1.5 ${done ? 'astra-text-primary font-semibold' : 'astra-text-muted'}`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full inline-block"
                style={{ backgroundColor: p.hex }}
              />
              {p.label} {done ? '✓' : ''}
            </span>
          );
        })}
      </div>

      <div className="flex justify-center">
        <div className="relative w-full max-w-[390px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.09)]">
          <SparkBurstOverlay triggerKey={burstTick} />
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handlePointerDown(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!drawRef.current.activeColor) return;
              handlePointerMove(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              drawRef.current.activeColor = null;
            }}
            onPointerCancel={() => {
              drawRef.current.activeColor = null;
            }}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Voltage surge timer expired! Route outer-edge conduits first to keep the core clear.
          </div>
          <button
            type="button"
            onClick={resetLevel}
            className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
          >
            Retry Level {puzzle.level}
          </button>
        </div>
      )}

      {status === 'won' && (
        <SparkVictoryBanner
          gameName="Circuit Surge"
          level={puzzle.level}
          summary={`Linked all ${puzzle.pairs.length} high-voltage conduits on ${puzzle.size}×${puzzle.size} with ${timeLeft}s remaining${hardcore ? ' (Commander Hardcore)' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
