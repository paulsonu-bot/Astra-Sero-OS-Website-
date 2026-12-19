import { useCallback, useEffect, useMemo, useState } from 'react';
import { Delete, KeyRound, LockOpen, RotateCcw } from 'lucide-react';
import {
  evaluateCipherGuess,
  generateCipherLockLevel,
  type CipherGuessResult,
} from '../../lib/sparkArcadeEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface CipherLockGameProps {
  level: number;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

export function CipherLockGame({
  level,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: CipherLockGameProps) {
  const puzzle = useMemo(() => generateCipherLockLevel(level), [level]);
  const tierInfo = getDifficultyTier(level);

  const [currentInput, setCurrentInput] = useState<number[]>([]);
  const [history, setHistory] = useState<CipherGuessResult[]>([]);
  const [won, setWon] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');

  const resetBoard = useCallback(() => {
    setCurrentInput([]);
    setHistory([]);
    setWon(false);
    setFailed(false);
    setNotice('');
  }, []);

  useEffect(() => {
    resetBoard();
  }, [puzzle, resetBoard]);

  const handleDigit = useCallback(
    (digit: number) => {
      if (won || failed) return;
      if (digit > puzzle.maxDigit) return;
      if (!puzzle.allowRepeats && currentInput.includes(digit)) {
        setNotice('Digits are unique on this tier.');
        playSparkSfx('error', muted);
        return;
      }
      if (currentInput.length >= puzzle.codeLength) return;
      setNotice('');
      playSparkSfx('tap', muted);
      setCurrentInput((prev) => [...prev, digit]);
    },
    [won, failed, puzzle.maxDigit, puzzle.allowRepeats, puzzle.codeLength, currentInput, muted],
  );

  const handleBackspace = useCallback(() => {
    if (won || failed) return;
    if (currentInput.length === 0) return;
    playSparkSfx('tick', muted);
    setCurrentInput((prev) => prev.slice(0, -1));
  }, [won, failed, currentInput.length, muted]);

  const handleSubmit = useCallback(() => {
    if (won || failed) return;
    if (currentInput.length !== puzzle.codeLength) {
      setNotice(`Enter all ${puzzle.codeLength} digits first.`);
      playSparkSfx('error', muted);
      return;
    }

    const res = evaluateCipherGuess(puzzle.secret, currentInput);
    const nextHistory = [...history, res];
    setHistory(nextHistory);
    setCurrentInput([]);
    setNotice('');

    if (res.won) {
      setWon(true);
      playSparkSfx('win', muted);
      onSolved();
    } else if (nextHistory.length >= puzzle.maxAttempts) {
      setFailed(true);
      playSparkSfx('error', muted);
    } else if (res.gold > 0 || res.platinum > 0) {
      playSparkSfx('success', muted);
    } else {
      playSparkSfx('tick', muted);
    }
  }, [won, failed, currentInput, puzzle, history, muted, onSolved]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '0' && e.key <= '9') {
        const num = Number(e.key);
        if (num <= puzzle.maxDigit) {
          e.preventDefault();
          handleDigit(num);
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [puzzle.maxDigit, handleDigit, handleBackspace, handleSubmit]);

  const digits = Array.from({ length: puzzle.maxDigit + 1 }, (_, i) => i);

  return (
    <div className="liquid-glass p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <KeyRound className="h-4 w-4 astra-text-gold" />
            Cipher Lock · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Crack the {puzzle.codeLength}-digit vault code (digits 0–{puzzle.maxDigit}
            {puzzle.allowRepeats ? ', repeats allowed' : ', all unique'}).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs astra-text-muted tabular-nums">
            Attempts {history.length}/{puzzle.maxAttempts}
          </span>
          <button
            type="button"
            onClick={resetBoard}
            className="p-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 transition-colors cursor-pointer"
            title="Reset Level"
          >
            <RotateCcw className="h-4 w-4 astra-text-secondary" />
          </button>
        </div>
      </div>

      {/* Clue Legend */}
      <div className="mb-4 flex flex-wrap items-center gap-4 text-[11px] font-mono astra-text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-gradient-to-br from-[#F3D078] to-[#B88622] inline-block" />
          Gold = Right digit &amp; spot
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-slate-400 dark:bg-slate-200 inline-block" />
          Platinum = Right digit, wrong spot
        </span>
      </div>

      {/* Attempt Rows + Active Input Row */}
      <div className="max-w-md mx-auto space-y-2 mb-5">
        {Array.from({ length: puzzle.maxAttempts }, (_, rowIdx) => {
          const past = history[rowIdx];
          const isCurrent = rowIdx === history.length && !won && !failed;

          return (
            <div
              key={rowIdx}
              className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 border transition-colors ${
                past?.won
                  ? 'border-[#D4AF7A]/70 bg-[#D4AF7A]/12'
                  : isCurrent
                    ? 'border-[#D4AF7A]/45 bg-black/[0.03] dark:bg-white/[0.04]'
                    : 'border-black/8 dark:border-white/8 bg-black/[0.015] dark:bg-white/[0.015]'
              }`}
            >
              <span className="font-mono text-[11px] astra-text-muted w-5 tabular-nums">
                {rowIdx + 1}.
              </span>

              <div className="flex items-center gap-2">
                {Array.from({ length: puzzle.codeLength }, (_, colIdx) => {
                  const val = past
                    ? past.guess[colIdx]
                    : isCurrent
                      ? currentInput[colIdx]
                      : undefined;
                  return (
                    <div
                      key={colIdx}
                      className={`h-9 w-9 sm:h-10 sm:w-10 rounded-lg border flex items-center justify-center font-mono text-base font-bold tabular-nums transition-transform ${
                        val !== undefined
                          ? 'border-[#D4AF7A]/55 bg-[#D4AF7A]/12 astra-text-primary'
                          : isCurrent && colIdx === currentInput.length
                            ? 'border-[#D4AF7A]/60 border-dashed astra-text-muted'
                            : 'border-black/10 dark:border-white/10 astra-text-muted'
                      }`}
                    >
                      {val !== undefined ? val : '·'}
                    </div>
                  );
                })}
              </div>

              {/* Gold & Platinum Clue Indicators */}
              <div className="flex items-center gap-1.5 min-w-[74px] justify-end">
                {past ? (
                  <>
                    {Array.from({ length: past.gold }, (_, i) => (
                      <span
                        key={`g-${i}`}
                        title="Exact match"
                        className="h-3 w-3 rounded-full bg-gradient-to-br from-[#F3D078] to-[#B88622] shadow-[0_0_8px_rgba(232,184,75,0.65)]"
                      />
                    ))}
                    {Array.from({ length: past.platinum }, (_, i) => (
                      <span
                        key={`p-${i}`}
                        title="Right digit, wrong spot"
                        className="h-3 w-3 rounded-full bg-slate-500 dark:bg-slate-200 ring-1 ring-black/15 dark:ring-white/30"
                      />
                    ))}
                    {Array.from({ length: puzzle.codeLength - past.gold - past.platinum }, (_, i) => (
                      <span
                        key={`e-${i}`}
                        className="h-2.5 w-2.5 rounded-full border border-black/15 dark:border-white/20"
                      />
                    ))}
                  </>
                ) : (
                  <span className="font-mono text-[10px] astra-text-muted">
                    {isCurrent ? 'ACTIVE' : 'LOCKED'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {notice && (
        <div className="max-w-md mx-auto mb-3 text-center font-mono text-xs text-red-600 dark:text-red-400">
          {notice}
        </div>
      )}

      {/* Metallic Numeric Keypad */}
      {!won && !failed && (
        <div className="max-w-md mx-auto space-y-2.5">
          <div className="grid grid-cols-5 gap-2">
            {digits.map((d) => {
              const disabledUnique = !puzzle.allowRepeats && currentInput.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={disabledUnique}
                  onClick={() => handleDigit(d)}
                  className={`min-h-[44px] rounded-xl border font-mono text-base font-bold tabular-nums transition-all cursor-pointer active:scale-95 ${
                    disabledUnique
                      ? 'opacity-35 border-black/10 dark:border-white/10 cursor-not-allowed astra-text-muted'
                      : 'border-black/12 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/60 astra-text-primary'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleBackspace}
              className="min-h-[44px] rounded-xl border border-black/12 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/50 text-xs font-mono astra-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Delete className="h-4 w-4" />
              Backspace
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="btn-metallic-gold min-h-[44px] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LockOpen className="h-4 w-4" />
              Test Code
            </button>
          </div>
        </div>
      )}

      {failed && (
        <div className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-display text-sm font-semibold text-red-600 dark:text-red-300">
              Vault Sealed · Out of Attempts
            </div>
            <div className="font-mono text-xs astra-text-secondary mt-0.5">
              Hidden Code was: <strong className="astra-text-primary">{puzzle.secret.join(' ')}</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={resetBoard}
            className="btn-metallic-gold px-4 py-2 text-xs cursor-pointer"
          >
            Retry Level {puzzle.level}
          </button>
        </div>
      )}

      {won && (
        <SparkVictoryBanner
          gameName="Cipher Lock"
          level={puzzle.level}
          summary={`Vault unlocked in ${history.length} of ${puzzle.maxAttempts} attempts · Code ${puzzle.secret.join('')}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}
