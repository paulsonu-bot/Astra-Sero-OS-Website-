import { useCallback, useEffect, useMemo, useState } from 'react';
import { Grid3X3, HelpCircle, RotateCcw } from 'lucide-react';
import {
  generatePatternForgeLevel,
  type ForgeAccent,
  type ForgeCellSpec,
  type ForgeShape,
} from '../../lib/sparkArcadeEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface PatternForgeGameProps {
  level: number;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const ACCENT_STROKE: Record<ForgeAccent, string> = {
  gold: '#F3D078',
  platinum: '#CBD5E1',
  cyan: '#38BDF8',
};

const ACCENT_FILL_SOFT: Record<ForgeAccent, string> = {
  gold: 'rgba(243, 208, 120, 0.28)',
  platinum: 'rgba(203, 213, 225, 0.25)',
  cyan: 'rgba(56, 189, 248, 0.28)',
};

function renderSingleShape(
  shape: ForgeShape,
  cx: number,
  cy: number,
  r: number,
  rotation: number,
  fillMode: 'solid' | 'outline' | 'dual',
  accent: ForgeAccent,
  innerDot: boolean,
  key: string,
) {
  const stroke = ACCENT_STROKE[accent];
  const fill =
    fillMode === 'solid'
      ? stroke
      : fillMode === 'dual'
        ? ACCENT_FILL_SOFT[accent]
        : 'none';

  const transform = `rotate(${rotation} ${cx} ${cy})`;

  let element = null;
  if (shape === 'circle') {
    element = <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth="2.4" />;
  } else if (shape === 'square') {
    element = (
      <rect
        x={cx - r}
        y={cy - r}
        width={r * 2}
        height={r * 2}
        rx="2"
        fill={fill}
        stroke={stroke}
        strokeWidth="2.4"
      />
    );
  } else if (shape === 'diamond') {
    element = (
      <polygon
        points={`${cx},${cy - r * 1.1} ${cx + r},${cy} ${cx},${cy + r * 1.1} ${cx - r},${cy}`}
        fill={fill}
        stroke={stroke}
        strokeWidth="2.4"
      />
    );
  } else if (shape === 'triangle') {
    element = (
      <polygon
        points={`${cx},${cy - r * 1.1} ${cx + r * 1.05},${cy + r * 0.85} ${cx - r * 1.05},${cy + r * 0.85}`}
        fill={fill}
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    );
  } else if (shape === 'hex') {
    const pts = Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${(cx + Math.cos(a) * r * 1.08).toFixed(1)},${(cy + Math.sin(a) * r * 1.08).toFixed(1)}`;
    }).join(' ');
    element = <polygon points={pts} fill={fill} stroke={stroke} strokeWidth="2.4" />;
  } else {
    // 5-point asymmetric star so rotation is unmistakably clear
    const pts = Array.from({ length: 10 }, (_, i) => {
      const rad = i % 2 === 0 ? r * 1.15 : r * 0.48;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      return `${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`;
    }).join(' ');
    element = <polygon points={pts} fill={fill} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />;
  }

  return (
    <g key={key} transform={transform}>
      {element}
      {innerDot && (
        <circle
          cx={cx}
          cy={cy}
          r={Math.max(2.5, r * 0.25)}
          fill={fillMode === 'solid' ? '#0A0D14' : stroke}
        />
      )}
    </g>
  );
}

function ForgeTileSvg({ cell }: { cell: ForgeCellSpec }) {
  if (cell.mode === 'XOR_GRID') {
    const bits = cell.bits ?? Array(9).fill(false);
    const accent = cell.accent ?? 'gold';
    const litColor = ACCENT_STROKE[accent];
    return (
      <svg viewBox="0 0 80 80" className="w-full h-full">
        {bits.map((on, i) => {
          const r = Math.floor(i / 3);
          const c = i % 3;
          return (
            <rect
              key={i}
              x={10 + c * 21}
              y={10 + r * 21}
              width="17"
              height="17"
              rx="3"
              fill={on ? litColor : 'rgba(255,255,255,0.06)'}
              stroke={on ? litColor : 'rgba(255,255,255,0.16)'}
              strokeWidth="1.2"
            />
          );
        })}
      </svg>
    );
  }

  const shape = cell.shape ?? 'triangle';
  const count = cell.count ?? 1;
  const rotation = cell.rotation ?? 0;
  const fillMode = cell.fill ?? 'solid';
  const accent = cell.accent ?? 'gold';
  const innerDot = Boolean(cell.innerDot);

  const centers: Array<{ x: number; y: number; r: number }> =
    count === 1
      ? [{ x: 40, y: 40, r: 20 }]
      : count === 2
        ? [
            { x: 24, y: 40, r: 12.5 },
            { x: 56, y: 40, r: 12.5 },
          ]
        : [
            { x: 40, y: 23, r: 10.5 },
            { x: 23, y: 55, r: 10.5 },
            { x: 57, y: 55, r: 10.5 },
          ];

  return (
    <svg viewBox="0 0 80 80" className="w-full h-full">
      {centers.map((pt, i) =>
        renderSingleShape(
          shape,
          pt.x,
          pt.y,
          pt.r,
          rotation,
          fillMode,
          accent,
          innerDot,
          `s-${i}`,
        ),
      )}
    </svg>
  );
}

export function PatternForgeGame({
  level,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: PatternForgeGameProps) {
  const puzzle = useMemo(() => generatePatternForgeLevel(level), [level]);
  const tierInfo = getDifficultyTier(level);

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'won'>('idle');
  const [attempts, setAttempts] = useState(0);

  const resetBoard = useCallback(() => {
    setSelectedIdx(null);
    setStatus('idle');
    setAttempts(0);
  }, []);

  useEffect(() => {
    resetBoard();
  }, [puzzle, resetBoard]);

  const handleChoose = useCallback(
    (idx: number) => {
      if (status === 'won') return;
      setSelectedIdx(idx);
      setAttempts((a) => a + 1);
      if (idx === puzzle.correctIndex) {
        setStatus('won');
        playSparkSfx('win', muted);
        onSolved();
      } else {
        setStatus('wrong');
        playSparkSfx('error', muted);
      }
    },
    [status, puzzle.correctIndex, muted, onSolved],
  );

  // Keyboard shortcuts 1-4
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (status === 'won') return;
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (idx >= 0) {
        e.preventDefault();
        handleChoose(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, handleChoose]);

  return (
    <div className="liquid-glass p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Grid3X3 className="h-4 w-4 astra-text-gold" />
            Pattern Forge · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Deduce the geometric progression and pick the missing bottom-right tile (keys 1–4).
          </p>
        </div>

        <button
          type="button"
          onClick={resetBoard}
          className="p-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 cursor-pointer"
          title="Reset Selection"
        >
          <RotateCcw className="h-4 w-4 astra-text-secondary" />
        </button>
      </div>

      {/* 3x3 Titanium Raven Matrix */}
      <div className="mx-auto max-w-[310px] rounded-2xl border border-[#D4AF7A]/30 bg-[#0A0D14] p-3 mb-5">
        <div className="grid grid-cols-3 gap-2">
          {puzzle.matrix.flatMap((row, r) =>
            row.map((cell, c) => {
              const isMissing = cell === null;
              return (
                <div
                  key={`m-${r}-${c}`}
                  className={`aspect-square rounded-xl border p-1.5 flex items-center justify-center ${
                    isMissing
                      ? status === 'won'
                        ? 'border-[#F3D078] bg-[#F3D078]/15 shadow-[0_0_16px_rgba(243,208,120,0.45)]'
                        : 'border-[#D4AF7A]/70 border-dashed bg-[#D4AF7A]/10'
                      : 'border-white/12 bg-white/[0.03]'
                  }`}
                >
                  {isMissing ? (
                    status === 'won' ? (
                      <ForgeTileSvg cell={puzzle.options[puzzle.correctIndex]} />
                    ) : (
                      <HelpCircle className="h-7 w-7 text-[#F3D078] animate-pulse" />
                    )
                  ) : (
                    <ForgeTileSvg cell={cell} />
                  )}
                </div>
              );
            }),
          )}
        </div>
      </div>

      {/* 4 Selectable Option Tiles */}
      <div className="max-w-md mx-auto">
        <div className="text-[11px] font-mono uppercase tracking-[0.16em] astra-text-muted text-center mb-2.5">
          Select Missing Tile
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {puzzle.options.map((opt, idx) => {
            const isSelected = selectedIdx === idx;
            const isWrongPick = status === 'wrong' && isSelected;
            const isCorrectPick = status === 'won' && idx === puzzle.correctIndex;
            return (
              <button
                key={`opt-${idx}`}
                type="button"
                onClick={() => handleChoose(idx)}
                className={`relative aspect-square rounded-2xl border p-2 bg-[#0A0D14] transition-all cursor-pointer active:scale-95 ${
                  isCorrectPick
                    ? 'border-[#F3D078] ring-2 ring-[#F3D078]/40'
                    : isWrongPick
                      ? 'border-red-500 ring-2 ring-red-500/35'
                      : 'border-white/15 hover:border-[#D4AF7A]/75'
                }`}
              >
                <span className="absolute top-1 left-1.5 font-mono text-[10px] text-white/55">
                  {idx + 1}
                </span>
                <ForgeTileSvg cell={opt} />
              </button>
            );
          })}
        </div>
      </div>

      {status === 'wrong' && (
        <div className="max-w-md mx-auto mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300 text-center">
          Not quite — compare each row left-to-right and try another tile.
        </div>
      )}

      {status === 'won' && (
        <SparkVictoryBanner
          gameName="Pattern Forge"
          level={puzzle.level}
          summary={`${puzzle.ruleSummary} Solved in ${attempts} attempt${attempts === 1 ? '' : 's'}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}
