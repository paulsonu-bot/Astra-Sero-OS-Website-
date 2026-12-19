import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Flame, Footprints, RotateCcw, Sparkles } from 'lucide-react';
import {
  generateShadowPathLevel,
  isAdjacentGridPoint,
} from '../../lib/sparkArcadeEngines';
import { getDifficultyTier, pointKey, type GridPoint } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface ShadowPathGameProps {
  level: number;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

type ShadowPhase = 'PREVIEW' | 'PLAYING' | 'MINE_HIT' | 'WON';

export function ShadowPathGame({
  level,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: ShadowPathGameProps) {
  const puzzle = useMemo(() => generateShadowPathLevel(level), [level]);
  const tierInfo = getDifficultyTier(level);

  const [phase, setPhase] = useState<ShadowPhase>('PREVIEW');
  const [previewProgress, setPreviewProgress] = useState(100);
  const [traced, setTraced] = useState<GridPoint[]>([puzzle.start]);
  const [mineCellKey, setMineCellKey] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const rafRef = useRef<number | null>(null);
  const pathKeySet = useMemo(
    () => new Set(puzzle.path.map((p) => pointKey(p))),
    [puzzle.path],
  );
  const tracedKeySet = useMemo(
    () => new Set(traced.map((p) => pointKey(p))),
    [traced],
  );

  const startPreview = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setPhase('PREVIEW');
    setPreviewProgress(100);
    setTraced([puzzle.start]);
    setMineCellKey(null);
    setIsDragging(false);

    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.max(0, 100 - (elapsed / puzzle.previewMs) * 100);
      setPreviewProgress(pct);
      if (elapsed >= puzzle.previewMs) {
        setPhase('PLAYING');
        rafRef.current = null;
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [puzzle.previewMs, puzzle.start]);

  useEffect(() => {
    startPreview();
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [puzzle, startPreview]);

  const attemptStep = useCallback(
    (pt: GridPoint) => {
      if (phase !== 'PLAYING') return;
      const key = pointKey(pt);
      const last = traced[traced.length - 1];
      if (pointKey(last) === key) return;
      if (tracedKeySet.has(key)) return;
      if (!isAdjacentGridPoint(last, pt)) return;

      const expectedNext = puzzle.path[traced.length];
      if (
        expectedNext &&
        expectedNext.x === pt.x &&
        expectedNext.y === pt.y
      ) {
        const nextTraced = [...traced, pt];
        setTraced(nextTraced);
        if (nextTraced.length === puzzle.path.length) {
          setPhase('WON');
          setIsDragging(false);
          playSparkSfx('win', muted);
          onSolved();
        } else {
          playSparkSfx('tap', muted);
        }
      } else if (pathKeySet.has(key)) {
        // Stepped onto a valid path tile out of sequence -> still treat as wrong branch
        setMineCellKey(key);
        setPhase('MINE_HIT');
        setIsDragging(false);
        playSparkSfx('error', muted);
      } else {
        setMineCellKey(key);
        setPhase('MINE_HIT');
        setIsDragging(false);
        playSparkSfx('error', muted);
      }
    },
    [phase, traced, tracedKeySet, puzzle.path, pathKeySet, muted, onSolved],
  );

  // Touch/pointer smooth drag support across cells
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDragging || phase !== 'PLAYING') return;
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const cellAttr = el?.closest('[data-shadow-cell]')?.getAttribute('data-shadow-cell');
      if (!cellAttr) return;
      const [xs, ys] = cellAttr.split(',');
      const x = Number(xs);
      const y = Number(ys);
      if (!Number.isNaN(x) && !Number.isNaN(y)) {
        attemptStep({ x, y });
      }
    },
    [isDragging, phase, attemptStep],
  );

  // Desktop Arrow/WASD keyboard tracing support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'PLAYING') return;
      const deltaMap: Record<string, GridPoint> = {
        ArrowUp: { x: 0, y: -1 },
        KeyW: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        KeyS: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        KeyA: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        KeyD: { x: 1, y: 0 },
      };
      const d = deltaMap[e.code];
      if (!d) return;
      e.preventDefault();
      const last = traced[traced.length - 1];
      const nx = last.x + d.x;
      const ny = last.y + d.y;
      if (nx >= 0 && nx < puzzle.size && ny >= 0 && ny < puzzle.size) {
        attemptStep({ x: nx, y: ny });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, traced, puzzle.size, attemptStep]);

  const showFullPath = phase === 'PREVIEW' || phase === 'MINE_HIT' || phase === 'WON';
  const currentTip = traced[traced.length - 1];

  return (
    <div
      className="liquid-glass p-5 sm:p-6 select-none"
      onPointerUp={() => setIsDragging(false)}
      onPointerCancel={() => setIsDragging(false)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Footprints className="h-4 w-4 astra-text-gold" />
            Shadow Path · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Memorize the glowing gold trail, then tap, drag, or use arrow keys from{' '}
            <strong className="astra-text-gold">START</strong> to <strong className="astra-text-gold">CORE</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs astra-text-muted tabular-nums">
            Steps {traced.length}/{puzzle.path.length}
          </span>
          <button
            type="button"
            onClick={startPreview}
            className="px-2.5 py-1.5 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 text-xs font-mono astra-text-secondary flex items-center gap-1 cursor-pointer"
            title="Flash path again & restart"
          >
            <Eye className="h-3.5 w-3.5 astra-text-gold" />
            Re-Flash
          </button>
        </div>
      </div>

      {/* Phase Status Bar */}
      <div className="max-w-sm mx-auto mb-4">
        <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
          <span
            className={
              phase === 'PREVIEW'
                ? 'astra-text-gold font-semibold'
                : phase === 'MINE_HIT'
                  ? 'text-red-500 font-semibold'
                  : 'astra-text-secondary'
            }
          >
            {phase === 'PREVIEW'
              ? 'MEMORIZE PATH — VANISHING SOON'
              : phase === 'PLAYING'
                ? 'SHADOWS ACTIVE — TRACE SAFELY'
                : phase === 'MINE_HIT'
                  ? 'SHADOW MINE TRIGGERED'
                  : 'ASTRA CORE REACHED'}
          </span>
          <span className="astra-text-muted tabular-nums">
            {puzzle.size}×{puzzle.size}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-[width] duration-75 ${
              phase === 'MINE_HIT'
                ? 'bg-red-500'
                : 'bg-gradient-to-r from-[#D4AF7A] to-[#F3D078]'
            }`}
            style={{
              width:
                phase === 'PREVIEW'
                  ? `${previewProgress}%`
                  : `${Math.round((traced.length / puzzle.path.length) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* Titanium Grid */}
      <div
        className="mx-auto grid gap-1.5 max-w-[360px] touch-none"
        style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))` }}
        onPointerMove={handlePointerMove}
      >
        {Array.from({ length: puzzle.size * puzzle.size }, (_, idx) => {
          const x = idx % puzzle.size;
          const y = Math.floor(idx / puzzle.size);
          const key = `${x},${y}`;
          const isStart = x === puzzle.start.x && y === puzzle.start.y;
          const isCore = x === puzzle.core.x && y === puzzle.core.y;
          const isPath = pathKeySet.has(key);
          const isTraced = tracedKeySet.has(key);
          const isCurrentTip = currentTip.x === x && currentTip.y === y;
          const isMineHit = mineCellKey === key;
          const pathIndex = puzzle.path.findIndex((p) => p.x === x && p.y === y);

          return (
            <button
              key={key}
              type="button"
              data-shadow-cell={key}
              onPointerDown={(e) => {
                e.preventDefault();
                if (phase !== 'PLAYING') return;
                setIsDragging(true);
                attemptStep({ x, y });
              }}
              className={`aspect-square min-h-[42px] rounded-xl border flex flex-col items-center justify-center transition-all duration-150 relative cursor-pointer ${
                isMineHit
                  ? 'bg-red-500/25 border-red-500 shadow-[0_0_16px_rgba(239,68,68,0.5)]'
                  : isTraced
                    ? 'bg-gradient-to-br from-[#F3D078]/35 to-[#B88622]/25 border-[#D4AF7A] shadow-[0_0_14px_rgba(212,175,122,0.35)]'
                    : showFullPath && isPath
                      ? 'bg-[#D4AF7A]/25 border-[#D4AF7A]/75 shadow-[0_0_14px_rgba(232,184,75,0.4)]'
                      : isCore
                        ? 'bg-[#D4AF7A]/12 border-[#D4AF7A]/60 border-dashed'
                        : 'bg-[#10131C]/85 dark:bg-[#0D1018]/90 border-black/15 dark:border-white/10 hover:border-[#D4AF7A]/35'
              }`}
            >
              {isMineHit ? (
                <Flame className="h-5 w-5 text-red-400" />
              ) : isStart ? (
                <span className="font-mono text-[10px] font-bold text-[#F3D078]">START</span>
              ) : isCore ? (
                <Sparkles className="h-4 w-4 text-[#F3D078]" />
              ) : showFullPath && isPath ? (
                <span className="font-mono text-[11px] font-bold text-[#F3D078] tabular-nums">
                  {pathIndex + 1}
                </span>
              ) : isCurrentTip ? (
                <span className="h-3 w-3 rounded-full bg-[#F3D078] shadow-[0_0_10px_#F3D078]" />
              ) : null}
            </button>
          );
        })}
      </div>

      {phase === 'MINE_HIT' && (
        <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-display text-sm font-semibold text-red-600 dark:text-red-300">
              Shadow Mine Hit!
            </div>
            <div className="text-xs astra-text-secondary mt-0.5">
              Safe path revealed above — study it, then re-flash to try again.
            </div>
          </div>
          <button
            type="button"
            onClick={startPreview}
            className="btn-metallic-gold px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Re-Flash &amp; Retry
          </button>
        </div>
      )}

      {phase === 'WON' && (
        <SparkVictoryBanner
          gameName="Shadow Path"
          level={puzzle.level}
          summary={`Traced all ${puzzle.path.length} stealth tiles across the ${puzzle.size}×${puzzle.size} minefield cleanly.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}
