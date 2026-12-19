import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  RotateCcw,
} from 'lucide-react';
import {
  cloneMatrix,
  generateGlyphShiftLevel,
  isGlyphSolved,
  shiftGlyphCol,
  shiftGlyphRow,
} from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkBurstOverlay } from './SparkFxOverlay';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface GlyphShiftGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const GLYPH_STYLE: Record<number, { fill: string; stroke: string; label: string }> = {
  0: { fill: '#121622', stroke: 'rgba(148,163,184,0.28)', label: '·' },
  1: { fill: '#E8B84B', stroke: '#FFF6D6', label: '◆' },
  2: { fill: '#38BDF8', stroke: '#BAE6FD', label: '▲' },
  3: { fill: '#FB7185', stroke: '#FECDD3', label: '⬡' },
};

function drawGlyphBoard(
  ctx: CanvasRenderingContext2D,
  grid: number[][],
  sizePx: number,
  pulse: number,
) {
  const n = grid.length;
  const pad = 10;
  const gap = 6;
  const cell = (sizePx - pad * 2 - gap * (n - 1)) / n;

  ctx.fillStyle = '#06070A';
  ctx.fillRect(0, 0, sizePx, sizePx);

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const val = grid[r][c];
      const st = GLYPH_STYLE[val] ?? GLYPH_STYLE[0];
      const x = pad + c * (cell + gap);
      const y = pad + r * (cell + gap);
      const cx = x + cell / 2;
      const cy = y + cell / 2;

      ctx.save();
      ctx.fillStyle = val === 0 ? '#10141F' : '#171C2B';
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = val === 0 ? 1.2 : 2;
      ctx.shadowBlur = val === 1 ? 10 + pulse * 4 : val > 0 ? 8 : 0;
      ctx.shadowColor = st.fill;
      ctx.beginPath();
      ctx.roundRect(x, y, cell, cell, 10);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      if (val === 1) {
        // Metallic Gold Diamond
        const rad = cell * 0.27;
        ctx.fillStyle = st.fill;
        ctx.beginPath();
        ctx.moveTo(cx, cy - rad);
        ctx.lineTo(cx + rad, cy);
        ctx.lineTo(cx, cy + rad);
        ctx.lineTo(cx - rad, cy);
        ctx.closePath();
        ctx.fill();
      } else if (val === 2) {
        // Cyan Prism Triangle
        const rad = cell * 0.27;
        ctx.fillStyle = st.fill;
        ctx.beginPath();
        ctx.moveTo(cx, cy - rad);
        ctx.lineTo(cx + rad, cy + rad * 0.85);
        ctx.lineTo(cx - rad, cy + rad * 0.85);
        ctx.closePath();
        ctx.fill();
      } else if (val === 3) {
        // Crimson Hex Core
        const rad = cell * 0.26;
        ctx.fillStyle = st.fill;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(148,163,184,0.22)';
        ctx.beginPath();
        ctx.arc(cx, cy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

export function GlyphShiftGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: GlyphShiftGameProps) {
  const puzzle = useMemo(
    () => generateGlyphShiftLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [grid, setGrid] = useState<number[][]>(() => cloneMatrix(puzzle.initial));
  const [moves, setMoves] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [burstTick, setBurstTick] = useState(0);
  const [shakeTick, setShakeTick] = useState(0);

  const gridRef = useRef(grid);
  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  const resetLevel = useCallback(() => {
    const fresh = cloneMatrix(puzzle.initial);
    setGrid(fresh);
    gridRef.current = fresh;
    setMoves(0);
    setStatus('playing');
  }, [puzzle]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  const applyShift = useCallback(
    (axis: 'row' | 'col', idx: number, dir: -1 | 1) => {
      if (status !== 'playing') return;
      const next =
        axis === 'row' ? shiftGlyphRow(grid, idx, dir) : shiftGlyphCol(grid, idx, dir);
      const nextMoves = moves + 1;
      setGrid(next);
      setMoves(nextMoves);

      if (isGlyphSolved(next, puzzle.target)) {
        setStatus('won');
        setBurstTick((t) => t + 1);
        playSparkSfx('win', muted);
        onSolved();
      } else if (puzzle.maxMoves !== null && nextMoves >= puzzle.maxMoves) {
        setStatus('failed');
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      } else {
        playSparkSfx('tap', muted);
      }
    },
    [status, grid, moves, puzzle, muted, onSolved],
  );

  // 60fps Canvas render for main board + blueprint target
  useEffect(() => {
    const mainCanvas = mainCanvasRef.current;
    const targetCanvas = targetCanvasRef.current;
    if (!mainCanvas || !targetCanvas) return;
    const mainCtx = mainCanvas.getContext('2d');
    const targetCtx = targetCanvas.getContext('2d');
    if (!mainCtx || !targetCtx) return;

    const MAIN_PX = 260;
    const TARGET_PX = 128;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    targetCanvas.width = TARGET_PX * dpr;
    targetCanvas.height = TARGET_PX * dpr;
    targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGlyphBoard(targetCtx, puzzle.target, TARGET_PX, 0.5);

    let rafId = 0;
    const loop = (ts: number) => {
      if (mainCanvas.width !== MAIN_PX * dpr || mainCanvas.height !== MAIN_PX * dpr) {
        mainCanvas.width = MAIN_PX * dpr;
        mainCanvas.height = MAIN_PX * dpr;
      }
      mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawGlyphBoard(mainCtx, gridRef.current, MAIN_PX, (Math.sin(ts / 350) + 1) / 2);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle]);

  const indices = useMemo(
    () => Array.from({ length: puzzle.size }, (_, i) => i),
    [puzzle.size],
  );

  return (
    <section
      key={`glyph-${shakeTick}`}
      className={`relative overflow-hidden liquid-glass p-5 sm:p-6 space-y-4 ${
        shakeTick > 0 ? 'astra-micro-shake' : ''
      }`}
    >
      <SparkBurstOverlay triggerKey={burstTick} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 astra-text-gold" />
            Glyph Shift · Level {puzzle.level} / 100 ({puzzle.size}×{puzzle.size})
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Cyclically slide rows &amp; columns to match the{' '}
            <strong className="astra-text-gold">Target Blueprint</strong>.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Moves {moves}
            {puzzle.maxMoves ? `/${puzzle.maxMoves}` : ''}
          </span>
          <span className="astra-text-muted">Par {puzzle.parMoves}</span>
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Glyph Shift"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row items-center justify-center gap-6">
        {/* Interactive Matrix with Directional Shift Arrows */}
        <div className="flex flex-col items-center gap-1.5">
          {/* Top Column Shift Up Buttons */}
          <div
            className="grid gap-1.5 px-9"
            style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`, width: 332 }}
          >
            {indices.map((c) => (
              <button
                key={`cu-${c}`}
                type="button"
                disabled={status !== 'playing'}
                onClick={() => applyShift('col', c, -1)}
                aria-label={`Shift column ${c + 1} up`}
                className="h-7 rounded-lg border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.06] hover:border-[#E8B84B]/60 flex items-center justify-center astra-text-gold cursor-pointer"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {/* Left Row Shift Left Buttons */}
            <div
              className="grid gap-1.5"
              style={{ gridTemplateRows: `repeat(${puzzle.size}, minmax(0, 1fr))`, height: 260 }}
            >
              {indices.map((r) => (
                <button
                  key={`rl-${r}`}
                  type="button"
                  disabled={status !== 'playing'}
                  onClick={() => applyShift('row', r, -1)}
                  aria-label={`Shift row ${r + 1} left`}
                  className="w-7 rounded-lg border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.06] hover:border-[#E8B84B]/60 flex items-center justify-center astra-text-gold cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              ))}
            </div>

            <div className="w-[260px] h-[260px] rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_30px_rgba(232,184,75,0.1)]">
              <canvas ref={mainCanvasRef} className="w-full h-full block select-none" />
            </div>

            {/* Right Row Shift Right Buttons */}
            <div
              className="grid gap-1.5"
              style={{ gridTemplateRows: `repeat(${puzzle.size}, minmax(0, 1fr))`, height: 260 }}
            >
              {indices.map((r) => (
                <button
                  key={`rr-${r}`}
                  type="button"
                  disabled={status !== 'playing'}
                  onClick={() => applyShift('row', r, 1)}
                  aria-label={`Shift row ${r + 1} right`}
                  className="w-7 rounded-lg border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.06] hover:border-[#E8B84B]/60 flex items-center justify-center astra-text-gold cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Column Shift Down Buttons */}
          <div
            className="grid gap-1.5 px-9"
            style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`, width: 332 }}
          >
            {indices.map((c) => (
              <button
                key={`cd-${c}`}
                type="button"
                disabled={status !== 'playing'}
                onClick={() => applyShift('col', c, 1)}
                aria-label={`Shift column ${c + 1} down`}
                className="h-7 rounded-lg border border-black/10 dark:border-white/12 bg-black/[0.04] dark:bg-white/[0.06] hover:border-[#E8B84B]/60 flex items-center justify-center astra-text-gold cursor-pointer"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>

        {/* Target Blueprint Reference Card */}
        <div className="flex flex-col items-center gap-2 p-3.5 rounded-2xl border border-[#E8B84B]/30 bg-black/[0.03] dark:bg-white/[0.03]">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] astra-text-gold">
            Target Blueprint
          </span>
          <div className="w-[128px] h-[128px] rounded-xl overflow-hidden border border-[#E8B84B]/35 bg-[#06070A]">
            <canvas ref={targetCanvasRef} className="w-full h-full block" />
          </div>
          <span className="font-mono text-[10px] astra-text-muted">Align all glyphs</span>
        </div>
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Hardcore shift limit ({puzzle.maxMoves} moves) exceeded.
          </span>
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
          gameName="Glyph Shift"
          level={puzzle.level}
          summary={`Aligned the ${puzzle.size}×${puzzle.size} Metallic Gold glyph matrix in ${moves} shifts (Par ${puzzle.parMoves})${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
