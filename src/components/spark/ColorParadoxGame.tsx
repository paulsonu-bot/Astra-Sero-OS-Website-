import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Play, RotateCcw, Timer, Zap } from 'lucide-react';
import {
  evaluateParadoxChoice,
  generateColorParadoxLevel,
  PARADOX_COLORS,
  type ParadoxColorId,
} from '../../lib/sparkArcadeEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface ColorParadoxGameProps {
  level: number;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

type ParadoxPhase = 'READY' | 'PLAYING' | 'TIMEOUT' | 'WON';

export function ColorParadoxGame({
  level,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: ColorParadoxGameProps) {
  const puzzle = useMemo(() => generateColorParadoxLevel(level), [level]);
  const tierInfo = getDifficultyTier(level);

  const [phase, setPhase] = useState<ParadoxPhase>('READY');
  const [roundIdx, setRoundIdx] = useState(0);
  const [streak, setStreak] = useState(0);
  const [remainingMs, setRemainingMs] = useState(puzzle.timeLimitMs);
  const [flashWrong, setFlashWrong] = useState(false);

  const deadlineRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  const stopTimer = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const resetReady = useCallback(() => {
    stopTimer();
    setPhase('READY');
    setRoundIdx(0);
    setStreak(0);
    setRemainingMs(puzzle.timeLimitMs);
    setFlashWrong(false);
  }, [puzzle.timeLimitMs, stopTimer]);

  useEffect(() => {
    resetReady();
    return stopTimer;
  }, [puzzle, resetReady, stopTimer]);

  const startRun = useCallback(() => {
    stopTimer();
    setPhase('PLAYING');
    setRoundIdx(0);
    setStreak(0);
    setFlashWrong(false);
    setRemainingMs(puzzle.timeLimitMs);
    deadlineRef.current = performance.now() + puzzle.timeLimitMs;
    playSparkSfx('tap', muted);

    const tick = (now: number) => {
      const left = Math.max(0, deadlineRef.current - now);
      setRemainingMs(left);
      if (left <= 0) {
        setPhase('TIMEOUT');
        playSparkSfx('error', muted);
        rafRef.current = null;
      } else {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [puzzle.timeLimitMs, muted, stopTimer]);

  const currentRound = puzzle.rounds[roundIdx % puzzle.rounds.length];

  const handlePick = useCallback(
    (colorId: ParadoxColorId) => {
      if (phase !== 'PLAYING') return;
      const correct = evaluateParadoxChoice(currentRound, colorId);
      if (correct) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setFlashWrong(false);
        if (nextStreak >= puzzle.targetStreak) {
          stopTimer();
          setPhase('WON');
          playSparkSfx('win', muted);
          onSolved();
        } else {
          setRoundIdx((prev) => prev + 1);
          playSparkSfx('success', muted);
        }
      } else {
        setStreak(0);
        setFlashWrong(true);
        setRoundIdx((prev) => prev + 1);
        playSparkSfx('error', muted);
        window.setTimeout(() => setFlashWrong(false), 260);
      }
    },
    [phase, currentRound, streak, puzzle.targetStreak, stopTimer, muted, onSolved],
  );

  // Keyboard shortcuts: 1-4 to pick color, Space/Enter to start
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (phase === 'READY' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        startRun();
        return;
      }
      if (phase !== 'PLAYING') return;
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (idx >= 0 && currentRound.options[idx]) {
        e.preventDefault();
        handlePick(currentRound.options[idx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, startRun, currentRound, handlePick]);

  const inkDef = PARADOX_COLORS[currentRound.inkColorId];
  const wordDef = PARADOX_COLORS[currentRound.wordColorId];
  const timePct = Math.max(0, Math.min(100, (remainingMs / puzzle.timeLimitMs) * 100));

  return (
    <div className="liquid-glass p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Zap className="h-4 w-4 astra-text-gold" />
            Color Paradox · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Hit a {puzzle.targetStreak}-streak before time expires. Keys 1–4 supported.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs astra-text-gold tabular-nums">
            Streak {streak}/{puzzle.targetStreak}
          </span>
          <span className="font-mono text-xs astra-text-muted tabular-nums flex items-center gap-1">
            <Timer className="h-3.5 w-3.5" />
            {(remainingMs / 1000).toFixed(1)}s
          </span>
          <button
            type="button"
            onClick={resetReady}
            className="p-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 cursor-pointer"
            title="Reset Level"
          >
            <RotateCcw className="h-4 w-4 astra-text-secondary" />
          </button>
        </div>
      </div>

      {/* Timer Bar */}
      <div className="max-w-md mx-auto mb-5">
        <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-[width] duration-75 ${
              timePct < 25
                ? 'bg-red-500'
                : 'bg-gradient-to-r from-[#D4AF7A] to-[#F3D078]'
            }`}
            style={{ width: `${timePct}%` }}
          />
        </div>
      </div>

      {phase === 'READY' && (
        <div className="max-w-md mx-auto rounded-2xl border border-[#D4AF7A]/35 bg-[#D4AF7A]/8 p-6 text-center">
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] astra-text-gold mb-2">
            STROOP REFLEX PROTOCOL
          </div>
          <p className="text-sm astra-text-secondary mb-5">
            Follow the dynamic rule banner for each flash: match the painted <strong>INK COLOR</strong>,
            match the spelled <strong>WORD TEXT</strong>, or dodge <strong>CRIMSON REVERSE TRAPS</strong>.
          </p>
          <button
            type="button"
            onClick={startRun}
            className="btn-metallic-gold px-6 py-2.5 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Play className="h-4 w-4" />
            Start {puzzle.targetStreak}-Streak Sprint
          </button>
        </div>
      )}

      {phase === 'PLAYING' && (
        <div className="max-w-md mx-auto space-y-4">
          {/* Dynamic Rule Banner */}
          <div
            className={`rounded-2xl border px-4 py-3 text-center transition-colors ${
              currentRound.isCrimsonTrap
                ? 'border-red-500/60 bg-red-500/12'
                : 'border-[#D4AF7A]/45 bg-[#D4AF7A]/10'
            }`}
          >
            <div
              className={`font-mono text-xs font-bold tracking-[0.14em] uppercase ${
                currentRound.isCrimsonTrap
                  ? 'text-red-600 dark:text-red-300'
                  : 'astra-text-gold'
              }`}
            >
              {currentRound.ruleLabel}
            </div>
            <div className="text-[11px] astra-text-secondary mt-0.5">
              {currentRound.ruleSubtext}
            </div>
          </div>

          {/* High-Contrast Dark Obsidian Stage for Unambiguous Ink Color Readability */}
          <div
            className={`rounded-2xl border bg-[#0A0D14] py-8 px-4 text-center transition-transform ${
              flashWrong
                ? 'border-red-500 scale-[0.98]'
                : 'border-[#D4AF7A]/30'
            }`}
          >
            <div
              className="font-display text-4xl sm:text-5xl font-black tracking-[0.12em] select-none"
              style={{ color: inkDef.hex }}
            >
              {wordDef.label}
            </div>
            <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
              {flashWrong ? 'STREAK RESET — FOCUS' : `ROUND ${roundIdx + 1}`}
            </div>
          </div>

          {/* 4 Color Choice Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            {currentRound.options.map((cid, idx) => {
              const def = PARADOX_COLORS[cid];
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => handlePick(cid)}
                  className="min-h-[52px] rounded-xl border border-black/12 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.04] hover:border-[#D4AF7A]/60 px-3.5 py-2.5 flex items-center justify-between gap-2 transition-all active:scale-[0.97] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="h-4 w-4 rounded-full shrink-0 ring-1 ring-black/20 dark:ring-white/25"
                      style={{ backgroundColor: def.hex }}
                    />
                    <span className="font-display text-sm font-bold astra-text-primary">
                      {def.label}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] astra-text-muted px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/8">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {phase === 'TIMEOUT' && (
        <div className="max-w-md mx-auto rounded-2xl border border-red-500/40 bg-red-500/10 p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Flame className="h-5 w-5 text-red-500 shrink-0" />
            <div>
              <div className="font-display text-sm font-semibold text-red-600 dark:text-red-300">
                Time Expired · Best Streak {streak}/{puzzle.targetStreak}
              </div>
              <div className="text-xs astra-text-secondary">
                Stay sharp on Crimson Reverse traps and sprint again.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={startRun}
            className="btn-metallic-gold px-4 py-2 text-xs cursor-pointer"
          >
            Retry Sprint
          </button>
        </div>
      )}

      {phase === 'WON' && (
        <SparkVictoryBanner
          gameName="Color Paradox"
          level={puzzle.level}
          summary={`Nailed ${puzzle.targetStreak} consecutive Stroop calls with ${(remainingMs / 1000).toFixed(1)}s left.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </div>
  );
}
