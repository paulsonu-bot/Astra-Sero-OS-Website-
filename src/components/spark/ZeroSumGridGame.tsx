import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calculator, Check, RotateCcw } from 'lucide-react';
import {
  evaluateZeroSumGrid,
  generateZeroSumGridLevel,
} from '../../lib/sparkArcadeEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface ZeroSumGridGameProps {
  level: number;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

export function ZeroSumGridGame({
  level,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: ZeroSumGridGameProps) {
  const puzzle = useMemo(() => generateZeroSumGridLevel(level), [level]);
  const tierInfo = getDifficultyTier(level);

  const createEmptyMask = useCallback(
    () => Array.from({ length: puzzle.size }, () => Array(puzzle.size).fill(false)),
    [puzzle.size],
  );

  const [activeMask, setActiveMask] = useState<boolean[][]>(() => createEmptyMask());
  const [taps, setTaps] = useState(0);
  const [won, setWon] = useState(false);

  const resetBoard = useCallback(() => {
    setActiveMask(createEmptyMask());
    setTaps(0);
    setWon(false);
  }, [createEmptyMask]);

  useEffect(() => {
    resetBoard();
  }, [puzzle, resetBoard]);

  const evalResult = useMemo(
    () => evaluateZeroSumGrid(puzzle, activeMask),
    [puzzle, activeMask],
  );

  const toggleCell = useCallback(
    (r: number, c: number) => {
      if (won) return;
      const nextMask = activeMask.map((row, ri) =>
        ri === r ? row.map((v, ci) => (ci === c ? !v : v)) : row,
      );
      setActiveMask(nextMask);
      setTaps((t) => t + 1);

      const nextEval = evaluateZeroSumGrid(puzzle, nextMask);
      if (nextEval.solved) {
        setWon(true);
        playSparkSfx('win', muted);
        onSolved();
      } else if (nextEval.rowMatched[r] || nextEval.colMatched[c]) {
        playSparkSfx('success', muted);
      } else {
        playSparkSfx('tap', muted);
      }
    },
    [won, activeMask, puzzle, muted, onSolved],
  );

  const matchedCount =
    evalResult.rowMatched.filter(Boolean).length +
    evalResult.colMatched.filter(Boolean).length;
  const totalAxes = puzzle.size * 2;

  return (
    <div className="liquid-glass p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Calculator className="h-4 w-4 astra-text-gold" />
            Zero-Sum Grid · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Toggle tiles ON/OFF so every row &amp; column matches its metallic target sum
            {puzzle.hasNegatives ? ' (includes negative values!).' : '.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs astra-text-gold tabular-nums">
            Matched {matchedCount}/{totalAxes}
          </span>
          <button
            type="button"
            onClick={resetBoard}
            className="p-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 cursor-pointer"
            title="Clear Grid"
          >
            <RotateCcw className="h-4 w-4 astra-text-secondary" />
          </button>
        </div>
      </div>

      {/* Matrix + Target Edges */}
      <div className="mx-auto max-w-[400px]">
        {/* Column Target Headers */}
        <div
          className="grid gap-1.5 mb-1.5"
          style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr)) 54px` }}
        >
          {puzzle.colTargets.map((target, c) => {
            const matched = evalResult.colMatched[c];
            const curr = evalResult.colSums[c];
            return (
              <div
                key={`col-${c}`}
                className={`rounded-xl border px-1 py-1.5 text-center transition-colors ${
                  matched
                    ? 'border-[#D4AF7A] bg-[#D4AF7A]/18'
                    : 'border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.03]'
                }`}
              >
                <div className="font-mono text-xs font-bold astra-text-primary tabular-nums flex items-center justify-center gap-0.5">
                  {matched && <Check className="h-3 w-3 astra-text-gold" />}
                  {target}
                </div>
                <div
                  className={`font-mono text-[10px] tabular-nums ${
                    matched ? 'astra-text-gold' : 'astra-text-muted'
                  }`}
                >
                  ({curr})
                </div>
              </div>
            );
          })}
          <div className="flex items-center justify-center font-mono text-[10px] uppercase astra-text-muted">
            SUM
          </div>
        </div>

        {/* Rows + Right Edge Row Targets */}
        <div className="space-y-1.5">
          {puzzle.values.map((rowVals, r) => {
            const rowMatched = evalResult.rowMatched[r];
            const rowCurr = evalResult.rowSums[r];
            return (
              <div
                key={`row-${r}`}
                className="grid gap-1.5 items-stretch"
                style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr)) 54px` }}
              >
                {rowVals.map((val, c) => {
                  const isOn = activeMask[r]?.[c] ?? false;
                  return (
                    <button
                      key={`cell-${r}-${c}`}
                      type="button"
                      onClick={() => toggleCell(r, c)}
                      className={`aspect-square min-h-[46px] rounded-xl border font-mono text-sm sm:text-base font-bold tabular-nums transition-all cursor-pointer active:scale-95 ${
                        isOn
                          ? 'bg-gradient-to-br from-[#F3D078]/35 to-[#B88622]/25 border-[#D4AF7A] astra-text-primary shadow-[0_0_12px_rgba(212,175,122,0.3)]'
                          : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/12 astra-text-muted hover:border-[#D4AF7A]/45'
                      }`}
                    >
                      {val > 0 && puzzle.hasNegatives ? `+${val}` : val}
                    </button>
                  );
                })}

                {/* Row Target Badge */}
                <div
                  className={`rounded-xl border px-1 py-1 flex flex-col items-center justify-center transition-colors ${
                    rowMatched
                      ? 'border-[#D4AF7A] bg-[#D4AF7A]/18'
                      : 'border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.03]'
                  }`}
                >
                  <div className="font-mono text-xs font-bold astra-text-primary tabular-nums flex items-center gap-0.5">
                    {rowMatched && <Check className="h-3 w-3 astra-text-gold" />}
                    {puzzle.rowTargets[r]}
                  </div>
                  <div
                    className={`font-mono text-[10px] tabular-nums ${
                      rowMatched ? 'astra-text-gold' : 'astra-text-muted'
                    }`}
                  >
                    ({rowCurr})
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {won && (
        <SparkVictoryBanner
          gameName="Zero-Sum Grid"
          level={puzzle.level}
          summary={`Balanced all ${puzzle.size} rows & ${puzzle.size} columns to exact target sums in ${taps} toggles.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}
