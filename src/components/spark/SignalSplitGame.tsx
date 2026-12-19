import { useCallback, useEffect, useMemo, useState } from 'react';
import { Radio, RotateCcw, Sparkles } from 'lucide-react';
import {
  generateSignalSplitLevel,
  traceSignalBeams,
  type SignalPiece,
} from '../../lib/sparkArcadeEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface SignalSplitGameProps {
  level: number;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

export function SignalSplitGame({
  level,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: SignalSplitGameProps) {
  const puzzle = useMemo(() => generateSignalSplitLevel(level), [level]);
  const tierInfo = getDifficultyTier(level);

  const buildInitialOrientations = useCallback(() => {
    const map: Record<string, 0 | 1> = {};
    for (const p of puzzle.pieces) {
      map[`${p.x},${p.y}`] = p.initialOrientation;
    }
    return map;
  }, [puzzle.pieces]);

  const [orientations, setOrientations] = useState<Record<string, 0 | 1>>(
    () => buildInitialOrientations(),
  );
  const [rotations, setRotations] = useState(0);
  const [won, setWon] = useState(false);

  const resetBoard = useCallback(() => {
    setOrientations(buildInitialOrientations());
    setRotations(0);
    setWon(false);
  }, [buildInitialOrientations]);

  useEffect(() => {
    resetBoard();
  }, [puzzle, resetBoard]);

  const trace = useMemo(
    () => traceSignalBeams(puzzle, orientations),
    [puzzle, orientations],
  );

  const pieceMap = useMemo(() => {
    const m = new Map<string, SignalPiece>();
    for (const p of puzzle.pieces) m.set(`${p.x},${p.y}`, p);
    return m;
  }, [puzzle.pieces]);

  const blockerSet = useMemo(() => new Set(puzzle.blockers), [puzzle.blockers]);

  const receiverMap = useMemo(() => {
    const m = new Map<string, { requiredColor: 'GOLD' | 'CYAN' }>();
    for (const r of puzzle.receivers) m.set(`${r.x},${r.y}`, { requiredColor: r.requiredColor });
    return m;
  }, [puzzle.receivers]);

  const litSet = useMemo(() => new Set(trace.litReceiverKeys), [trace.litReceiverKeys]);

  const togglePiece = useCallback(
    (key: string) => {
      if (won) return;
      if (!pieceMap.has(key)) return;
      const nextOrientations: Record<string, 0 | 1> = {
        ...orientations,
        [key]: orientations[key] === 0 ? 1 : 0,
      };
      setOrientations(nextOrientations);
      setRotations((r) => r + 1);
      const nextTrace = traceSignalBeams(puzzle, nextOrientations);
      if (nextTrace.solved) {
        setWon(true);
        playSparkSfx('win', muted);
        onSolved();
      } else {
        playSparkSfx('tap', muted);
      }
    },
    [won, pieceMap, orientations, puzzle, muted, onSolved],
  );

  const viewBoxSize = puzzle.size * 100;

  return (
    <div className="liquid-glass p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Radio className="h-4 w-4 astra-text-gold" />
            Signal Split · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Tap mirrors (<strong className="astra-text-gold">/ \</strong>) &amp;
            splitters to charge all {puzzle.receivers.length} receiver core
            {puzzle.receivers.length > 1 ? 's' : ''}.
            {puzzle.dualColor ? ' Prism splits Gold → Cyan!' : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs astra-text-gold tabular-nums">
            Cores {trace.litReceiverKeys.length}/{puzzle.receivers.length}
          </span>
          <span className="font-mono text-xs astra-text-muted tabular-nums">
            Turns {rotations}
          </span>
          <button
            type="button"
            onClick={resetBoard}
            className="p-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 cursor-pointer"
            title="Reset Mirrors"
          >
            <RotateCcw className="h-4 w-4 astra-text-secondary" />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="mb-4 flex flex-wrap items-center gap-3 text-[11px] font-mono astra-text-secondary">
        <span>Mirror: reflects 90°</span>
        <span>·</span>
        <span>Splitter (diamond): passes straight + reflects 90°</span>
        {puzzle.dualColor && (
          <>
            <span>·</span>
            <span className="text-sky-500 dark:text-sky-300">Prism: reflects Cyan beam</span>
          </>
        )}
      </div>

      {/* Optical Board with Synced SVG Laser Overlay */}
      <div className="relative mx-auto max-w-[360px] aspect-square rounded-2xl border border-[#D4AF7A]/30 bg-[#0A0D14] p-2 overflow-hidden">
        {/* SVG Laser Layer */}
        <svg
          viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
          className="absolute inset-2 w-[calc(100%-16px)] h-[calc(100%-16px)] pointer-events-none z-10"
        >
          <defs>
            <filter id="astra-laser-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {trace.segments.map((seg, i) => {
            const x1 = seg.from.x * 100 + 50;
            const y1 = seg.from.y * 100 + 50;
            const x2 = seg.to.x * 100 + 50;
            const y2 = seg.to.y * 100 + 50;
            const stroke = seg.color === 'CYAN' ? '#38BDF8' : '#F3D078';
            return (
              <g key={i} filter="url(#astra-laser-glow)">
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={stroke}
                  strokeWidth="8"
                  strokeOpacity="0.35"
                  strokeLinecap="round"
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={stroke}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
        </svg>

        {/* Interactive Tile Grid */}
        <div
          className="grid h-full w-full gap-1 relative z-20"
          style={{
            gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${puzzle.size}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: puzzle.size * puzzle.size }, (_, idx) => {
            const x = idx % puzzle.size;
            const y = Math.floor(idx / puzzle.size);
            const key = `${x},${y}`;
            const isEmitter = x === puzzle.emitter.x && y === puzzle.emitter.y;
            const isBlocker = blockerSet.has(key);
            const piece = pieceMap.get(key);
            const receiver = receiverMap.get(key);
            const isLit = litSet.has(key);
            const orient = piece ? (orientations[key] ?? piece.initialOrientation) : 0;

            if (piece) {
              const isSplitter = piece.kind === 'SPLITTER' || piece.kind === 'PRISM';
              const isPrism = piece.kind === 'PRISM';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => togglePiece(key)}
                  aria-label={`Rotate ${piece.kind.toLowerCase()} at ${x + 1},${y + 1}`}
                  className={`rounded-lg border flex items-center justify-center relative transition-colors cursor-pointer active:scale-95 ${
                    isPrism
                      ? 'bg-sky-400/15 border-sky-400/60 hover:bg-sky-400/25'
                      : isSplitter
                        ? 'bg-[#D4AF7A]/18 border-[#D4AF7A]/65 hover:bg-[#D4AF7A]/28'
                        : 'bg-white/[0.06] border-[#D4AF7A]/45 hover:border-[#F3D078]'
                  }`}
                >
                  <svg viewBox="0 0 40 40" className="w-4/5 h-4/5">
                    {orient === 0 ? (
                      <line
                        x1="8"
                        y1="32"
                        x2="32"
                        y2="8"
                        stroke={isPrism ? '#38BDF8' : '#F3D078'}
                        strokeWidth={isSplitter ? '3.5' : '4.5'}
                        strokeLinecap="round"
                      />
                    ) : (
                      <line
                        x1="8"
                        y1="8"
                        x2="32"
                        y2="32"
                        stroke={isPrism ? '#38BDF8' : '#F3D078'}
                        strokeWidth={isSplitter ? '3.5' : '4.5'}
                        strokeLinecap="round"
                      />
                    )}
                    {isSplitter && (
                      <polygon
                        points="20,12 28,20 20,28 12,20"
                        fill={isPrism ? 'rgba(56,189,248,0.35)' : 'rgba(243,208,120,0.3)'}
                        stroke={isPrism ? '#7DD3FC' : '#F3D078'}
                        strokeWidth="1.5"
                      />
                    )}
                  </svg>
                </button>
              );
            }

            return (
              <div
                key={key}
                className={`rounded-lg border flex items-center justify-center relative ${
                  isBlocker
                    ? 'bg-white/15 border-white/25'
                    : isEmitter
                      ? 'bg-[#D4AF7A]/25 border-[#F3D078]'
                      : receiver
                        ? isLit
                          ? receiver.requiredColor === 'CYAN'
                            ? 'bg-sky-400/35 border-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.75)]'
                            : 'bg-[#F3D078]/35 border-[#F3D078] shadow-[0_0_14px_rgba(243,208,120,0.75)]'
                          : receiver.requiredColor === 'CYAN'
                            ? 'bg-sky-500/10 border-sky-400/50 border-dashed'
                            : 'bg-[#D4AF7A]/10 border-[#D4AF7A]/50 border-dashed'
                        : 'bg-white/[0.02] border-white/[0.06]'
                }`}
              >
                {isEmitter && (
                  <span className="font-mono text-[10px] font-black text-[#F3D078]">TX→</span>
                )}
                {receiver && (
                  <Sparkles
                    className={`h-4 w-4 ${
                      receiver.requiredColor === 'CYAN'
                        ? isLit
                          ? 'text-sky-200'
                          : 'text-sky-400/70'
                        : isLit
                          ? 'text-[#FFF4CC]'
                          : 'text-[#D4AF7A]/70'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {won && (
        <SparkVictoryBanner
          gameName="Signal Split"
          level={puzzle.level}
          summary={`Charged all ${puzzle.receivers.length} receiver core${puzzle.receivers.length > 1 ? 's' : ''} in ${rotations} mirror rotation${rotations === 1 ? '' : 's'}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}
