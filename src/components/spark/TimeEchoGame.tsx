import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ghost,
  History,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  createInitialTimeEchoState,
  generateTimeEchoLevel,
  stepTimeEcho,
} from '../../lib/sparkArcadeEngines';
import { getDifficultyTier, pointKey, type Direction } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface TimeEchoGameProps {
  level: number;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

export function TimeEchoGame({
  level,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: TimeEchoGameProps) {
  const puzzle = useMemo(() => generateTimeEchoLevel(level), [level]);
  const tierInfo = getDifficultyTier(level);

  const [state, setState] = useState(() => createInitialTimeEchoState(puzzle));
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const resetBoard = useCallback(() => {
    setState(createInitialTimeEchoState(puzzle));
  }, [puzzle]);

  useEffect(() => {
    resetBoard();
  }, [puzzle, resetBoard]);

  const handleMove = useCallback(
    (dir: Direction) => {
      setState((prev) => {
        const next = stepTimeEcho(puzzle, prev, dir);
        if (next === prev) return prev;
        if (next.won && !prev.won) {
          playSparkSfx('win', muted);
          onSolved();
        } else if (next.collided && !prev.collided) {
          playSparkSfx('error', muted);
        } else {
          playSparkSfx('tap', muted);
        }
        return next;
      });
    },
    [puzzle, muted, onSolved],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
      handleMove(dir);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove]);

  const wallSet = useMemo(() => new Set(puzzle.walls), [puzzle.walls]);
  const echoPositions = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of state.echoes) {
      map.set(pointKey(e.pos), e.id);
    }
    return map;
  }, [state.echoes]);

  const movesUntilSpawn = puzzle.echoInterval - (state.moves % puzzle.echoInterval);

  return (
    <div
      className="liquid-glass p-5 sm:p-6 select-none"
      onTouchStart={(e) => {
        touchStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
      }}
      onTouchEnd={(e) => {
        if (!touchStartRef.current) return;
        const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
        const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
        touchStartRef.current = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        const dir: Direction =
          Math.abs(dx) > Math.abs(dy)
            ? dx > 0
              ? 'RIGHT'
              : 'LEFT'
            : dy > 0
              ? 'DOWN'
              : 'UP';
        handleMove(dir);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <History className="h-4 w-4 astra-text-gold" />
            Time Echo · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Reach the Astra Portal without touching your{' '}
            <strong className="text-violet-500 dark:text-violet-300">Shadow Echoes</strong> (spawn
            every {puzzle.echoInterval} moves).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs astra-text-muted tabular-nums">
            Moves {state.moves} · Par {puzzle.parMoves}
          </span>
          <button
            type="button"
            onClick={resetBoard}
            className="p-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 cursor-pointer"
            title="Restart Level"
          >
            <RotateCcw className="h-4 w-4 astra-text-secondary" />
          </button>
        </div>
      </div>

      {/* Live Echo Cadence Telemetry */}
      <div className="max-w-[340px] mx-auto mb-3 flex items-center justify-between text-[11px] font-mono">
        <span className="astra-text-secondary tabular-nums">
          Active Echoes: <strong className="text-violet-500 dark:text-violet-300">{state.echoes.length}</strong>
        </span>
        <span className="astra-text-muted tabular-nums">
          Next Echo in {movesUntilSpawn} move{movesUntilSpawn === 1 ? '' : 's'}
        </span>
      </div>

      {/* Maze Grid */}
      <div
        className="mx-auto grid gap-1.5 max-w-[340px] touch-none"
        style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: puzzle.size * puzzle.size }, (_, idx) => {
          const x = idx % puzzle.size;
          const y = Math.floor(idx / puzzle.size);
          const key = `${x},${y}`;
          const isWall = wallSet.has(key);
          const isPlayer = state.pos.x === x && state.pos.y === y;
          const isPortal = puzzle.portal.x === x && puzzle.portal.y === y;
          const isStart = puzzle.start.x === x && puzzle.start.y === y;
          const echoId = echoPositions.get(key);
          const isCollision = state.collided && isPlayer;

          return (
            <div
              key={key}
              className={`aspect-square rounded-xl border flex items-center justify-center relative transition-colors ${
                isWall
                  ? 'bg-black/25 dark:bg-white/15 border-black/20 dark:border-white/25'
                  : isCollision
                    ? 'bg-red-500/30 border-red-500 shadow-[0_0_16px_rgba(239,68,68,0.65)]'
                    : isPortal
                      ? 'bg-[#D4AF7A]/18 border-[#D4AF7A] border-dashed'
                      : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10'
              }`}
            >
              {isStart && !isPlayer && !echoId && (
                <span className="font-mono text-[9px] uppercase astra-text-muted">IN</span>
              )}

              {isPortal && !isPlayer && (
                <Sparkles className="h-4 w-4 astra-text-gold animate-pulse" />
              )}

              {echoId !== undefined && !isPlayer && (
                <div
                  title={`Shadow Echo #${echoId}`}
                  className="h-7 w-7 rounded-full bg-violet-500/25 border border-violet-400/75 flex items-center justify-center shadow-[0_0_12px_rgba(167,139,250,0.45)]"
                >
                  <Ghost className="h-3.5 w-3.5 text-violet-500 dark:text-violet-200" />
                </div>
              )}

              {isPlayer && (
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center font-mono text-[10px] font-black shadow-md ${
                    isCollision
                      ? 'bg-red-500 text-white'
                      : 'bg-gradient-to-br from-[#F3D078] to-[#B88622] text-[#0A0C12]'
                  }`}
                >
                  ★
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile + Desktop Tactile D-Pad */}
      {!state.won && !state.collided && (
        <div className="mt-5 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleMove('UP')}
            aria-label="Move Up"
            className="h-11 w-14 rounded-xl border border-black/12 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/60 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowUp className="h-4 w-4 astra-text-primary" />
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleMove('LEFT')}
              aria-label="Move Left"
              className="h-11 w-14 rounded-xl border border-black/12 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/60 flex items-center justify-center cursor-pointer active:scale-95"
            >
              <ArrowLeft className="h-4 w-4 astra-text-primary" />
            </button>
            <button
              type="button"
              onClick={() => handleMove('DOWN')}
              aria-label="Move Down"
              className="h-11 w-14 rounded-xl border border-black/12 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/60 flex items-center justify-center cursor-pointer active:scale-95"
            >
              <ArrowDown className="h-4 w-4 astra-text-primary" />
            </button>
            <button
              type="button"
              onClick={() => handleMove('RIGHT')}
              aria-label="Move Right"
              className="h-11 w-14 rounded-xl border border-black/12 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/60 flex items-center justify-center cursor-pointer active:scale-95"
            >
              <ArrowRight className="h-4 w-4 astra-text-primary" />
            </button>
          </div>
          <div className="text-[11px] font-mono astra-text-muted mt-1">
            Swipe board, tap D-pad, or use Arrow / WASD keys
          </div>
        </div>
      )}

      {state.collided && (
        <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-display text-sm font-semibold text-red-600 dark:text-red-300">
              Temporal Paradox · Collided with Your Past Echo!
            </div>
            <div className="text-xs astra-text-secondary mt-0.5">
              Plan a clean forward route so you never backtrack into your own clones.
            </div>
          </div>
          <button
            type="button"
            onClick={resetBoard}
            className="btn-metallic-gold px-4 py-2 text-xs cursor-pointer"
          >
            Rewind Timeline
          </button>
        </div>
      )}

      {state.won && (
        <SparkVictoryBanner
          gameName="Time Echo"
          level={puzzle.level}
          summary={`Escaped ${state.echoes.length} past Shadow Echo${state.echoes.length === 1 ? '' : 'es'} in ${state.moves} moves (Par ${puzzle.parMoves}).`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}
