import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioWaveform, Play, RotateCcw } from 'lucide-react';
import { generateEchoChordLevel } from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playMusicalPadChord, playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface EchoChordGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: string;
}

const LOGICAL = 380;
const CX = 190;
const CY = 190;
const RING_R = 112;
const PAD_R = 38;

const PADS = [
  { id: 0, label: 'C', color: '#E8B84B', glow: 'rgba(232, 184, 75, 0.85)' },
  { id: 1, label: 'D', color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.85)' },
  { id: 2, label: 'E', color: '#34D399', glow: 'rgba(52, 211, 153, 0.85)' },
  { id: 3, label: 'G', color: '#FB7185', glow: 'rgba(251, 113, 133, 0.85)' },
  { id: 4, label: 'A', color: '#C084FC', glow: 'rgba(192, 132, 252, 0.85)' },
  { id: 5, label: 'C+', color: '#E2E8F0', glow: 'rgba(226, 232, 240, 0.85)' },
].map((p, idx) => {
  const angle = (Math.PI * 2 * idx) / 6 - Math.PI / 2;
  return {
    ...p,
    x: CX + Math.cos(angle) * RING_R,
    y: CY + Math.sin(angle) * RING_R,
  };
});

export function EchoChordGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: EchoChordGameProps) {
  const puzzle = useMemo(
    () => generateEchoChordLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<'listening' | 'input' | 'won' | 'wrong'>('listening');
  const [inputStep, setInputStep] = useState(0);
  const [shakeTick, setShakeTick] = useState(0);

  const expectedSeq = useMemo(
    () => (puzzle.reversePlayback ? [...puzzle.sequence].reverse() : puzzle.sequence),
    [puzzle],
  );

  const fxRef = useRef({
    litPad: -1,
    litDecay: 0,
    ripples: [] as Ripple[],
    playbackTimers: [] as number[],
  });

  const pulsePad = useCallback(
    (padId: number, playAudio = true) => {
      const pad = PADS[padId];
      if (!pad) return;
      fxRef.current.litPad = padId;
      fxRef.current.litDecay = 1;
      fxRef.current.ripples.push({
        x: pad.x,
        y: pad.y,
        r: PAD_R,
        alpha: 0.9,
        color: pad.color,
      });
      if (playAudio) playMusicalPadChord(padId, muted);
    },
    [muted],
  );

  const clearPlayback = useCallback(() => {
    for (const id of fxRef.current.playbackTimers) {
      window.clearTimeout(id);
    }
    fxRef.current.playbackTimers = [];
  }, []);

  const playSequence = useCallback(() => {
    clearPlayback();
    setPhase('listening');
    setInputStep(0);

    puzzle.sequence.forEach((padId, idx) => {
      const tid = window.setTimeout(() => {
        pulsePad(padId, true);
      }, 360 + idx * puzzle.stepMs);
      fxRef.current.playbackTimers.push(tid);
    });

    const endTid = window.setTimeout(() => {
      setPhase('input');
    }, 460 + puzzle.sequence.length * puzzle.stepMs);
    fxRef.current.playbackTimers.push(endTid);
  }, [clearPlayback, puzzle, pulsePad]);

  useEffect(() => {
    playSequence();
    return clearPlayback;
  }, [playSequence, clearPlayback]);

  const handlePadPress = useCallback(
    (padId: number) => {
      if (phase !== 'input') return;
      pulsePad(padId, true);

      if (expectedSeq[inputStep] === padId) {
        const nextStep = inputStep + 1;
        setInputStep(nextStep);
        if (nextStep >= expectedSeq.length) {
          setPhase('won');
          playSparkSfx('win', muted);
          onSolved();
        }
      } else {
        setPhase('wrong');
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      }
    },
    [phase, pulsePad, expectedSeq, inputStep, muted, onSolved],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const num = Number(e.key);
      if (num >= 1 && num <= 6) {
        e.preventDefault();
        handlePadPress(num - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlePadPress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const fx = fxRef.current;

      if (fx.litDecay > 0) fx.litDecay = Math.max(0, fx.litDecay - dt * 2.5);
      for (let i = fx.ripples.length - 1; i >= 0; i--) {
        const rp = fx.ripples[i];
        rp.r += dt * 150;
        rp.alpha -= dt * 1.45;
        if (rp.alpha <= 0) fx.ripples.splice(i, 1);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
        canvas.width = LOGICAL * dpr;
        canvas.height = LOGICAL * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Acoustic Chamber
      const bg = ctx.createRadialGradient(CX, CY, 16, CX, CY, 210);
      bg.addColorStop(0, '#141927');
      bg.addColorStop(1, '#06070A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL, LOGICAL);

      // Connecting Hexagonal Resonance Ring
      ctx.strokeStyle = 'rgba(232, 184, 75, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(CX, CY, RING_R, 0, Math.PI * 2);
      ctx.stroke();

      // Expanding Harmonic Ripples
      for (const rp of fx.ripples) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, rp.alpha);
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 6 Crystalline Sound Pads
      for (const pad of PADS) {
        const isLit = fx.litPad === pad.id && fx.litDecay > 0.05;
        const glowAmt = isLit ? fx.litDecay : 0;

        ctx.save();
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, PAD_R + glowAmt * 4, 0, Math.PI * 2);
        ctx.fillStyle = isLit ? pad.color : '#111622';
        ctx.strokeStyle = pad.color;
        ctx.lineWidth = isLit ? 3.2 : 2;
        ctx.shadowBlur = isLit ? 28 : 8;
        ctx.shadowColor = pad.glow;
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = '700 13px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isLit ? '#06070A' : pad.color;
        ctx.fillText(pad.label, pad.x, pad.y - 5);
        ctx.font = '600 9px ui-monospace, monospace';
        ctx.fillStyle = isLit ? 'rgba(6,7,10,0.75)' : 'rgba(226,232,240,0.55)';
        ctx.fillText(`${pad.id + 1}`, pad.x, pad.y + 11);
        ctx.restore();
      }

      // Center Core Status Medallion
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, CY, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#0B0F18';
      ctx.strokeStyle = puzzle.reversePlayback ? '#FB7185' : '#E8B84B';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = puzzle.reversePlayback ? '#FDA4AF' : '#F7DF9C';
      ctx.fillText(puzzle.reversePlayback ? 'REVERSE' : 'FORWARD', CX, CY - 5);
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`${puzzle.sequence.length} CHORDS`, CX, CY + 10);
      ctx.restore();

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle]);

  const handleCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL;
    for (const pad of PADS) {
      if (Math.hypot(x - pad.x, y - pad.y) <= PAD_R + 6) {
        handlePadPress(pad.id);
        return;
      }
    }
  };

  return (
    <section
      key={`echochord-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <AudioWaveform className="h-4 w-4 astra-text-gold" />
            Echo Chord · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Listen &amp; watch the 6 crystalline chord pads, then replay{' '}
            {puzzle.reversePlayback ? (
              <strong className="text-rose-500">in REVERSE order</strong>
            ) : (
              <strong className="astra-text-gold">in exact order</strong>
            )}{' '}
            (Tap or keys 1–6).
          </p>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Step {inputStep}/{puzzle.sequence.length}
          </span>
          <button
            type="button"
            onClick={playSequence}
            className="h-8 px-3 rounded-lg border border-[#E8B84B]/40 bg-[#E8B84B]/12 astra-text-gold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            Replay
          </button>
          <button
            type="button"
            onClick={playSequence}
            aria-label="Reset Echo Chord"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {puzzle.reversePlayback && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-mono text-rose-600 dark:text-rose-200 font-semibold text-center">
          REVERSE PLAYBACK ROUND · Tap the sequence from LAST chord back to FIRST!
        </div>
      )}

      <div className="flex flex-col items-center gap-2">
        <div className="relative w-full max-w-[370px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasDown}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>
        <span className="font-mono text-[11px] astra-text-muted">
          {phase === 'listening'
            ? 'Listening to harmonic sequence...'
            : phase === 'input'
              ? `Your turn — ${puzzle.reversePlayback ? 'replay backwards' : 'replay the chords'}!`
              : phase === 'wrong'
                ? 'Discordant note detected!'
                : 'Harmonic Lock Complete!'}
        </span>
      </div>

      {phase === 'wrong' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Chord mismatch on step {inputStep + 1}. Replay the harmonic pattern and try again.
          </span>
          <button
            type="button"
            onClick={playSequence}
            className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
          >
            Replay Sequence
          </button>
        </div>
      )}

      {phase === 'won' && (
        <SparkVictoryBanner
          gameName="Echo Chord"
          level={puzzle.level}
          summary={`Matched a ${puzzle.sequence.length}-chord ${puzzle.reversePlayback ? 'reverse-order ' : ''}crystalline sequence${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
