import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Scale } from 'lucide-react';
import {
  computeBeamTorque,
  generateFluxBalanceLevel,
  torqueToTiltDeg,
  type BeamWeight,
} from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface FluxBalanceGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const LOGICAL_W = 420;
const LOGICAL_H = 290;
const FULCRUM_X = 210;
const FULCRUM_Y = 205;
const SLOT_SPACING = 40;

export function FluxBalanceGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: FluxBalanceGameProps) {
  const puzzle = useMemo(
    () => generateFluxBalanceLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [placed, setPlaced] = useState<Array<BeamWeight & { trayIdx: number }>>([]);
  const [selectedTrayIdx, setSelectedTrayIdx] = useState<number | null>(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [shakeTick, setShakeTick] = useState(0);

  const allWeights = useMemo(
    () => [...puzzle.fixedWeights, ...placed],
    [puzzle.fixedWeights, placed],
  );
  const torque = useMemo(() => computeBeamTorque(allWeights), [allWeights]);
  const targetTiltDeg = useMemo(() => torqueToTiltDeg(torque), [torque]);

  const animRef = useRef({
    currentDeg: torqueToTiltDeg(computeBeamTorque(puzzle.fixedWeights)),
    velocity: 0,
    targetDeg: targetTiltDeg,
    weights: allWeights,
  });

  useEffect(() => {
    animRef.current.targetDeg = targetTiltDeg;
    animRef.current.weights = allWeights;
  }, [targetTiltDeg, allWeights]);

  const resetLevel = useCallback(() => {
    setPlaced([]);
    setSelectedTrayIdx(0);
    setStatus('playing');
    animRef.current.currentDeg = torqueToTiltDeg(computeBeamTorque(puzzle.fixedWeights));
    animRef.current.velocity = 0;
  }, [puzzle.fixedWeights]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  const usedTrayIndices = useMemo(() => new Set(placed.map((p) => p.trayIdx)), [placed]);

  const handleSlotClick = useCallback(
    (slot: number) => {
      if (status !== 'playing') return;

      // Cannot modify a fixed counterweight slot
      if (puzzle.fixedWeights.some((w) => w.slot === slot)) {
        playSparkSfx('error', muted);
        return;
      }

      // If player already placed a block on this slot, lift it back to tray
      const existing = placed.find((p) => p.slot === slot);
      if (existing) {
        const nextPlaced = placed.filter((p) => p.slot !== slot);
        setPlaced(nextPlaced);
        setSelectedTrayIdx(existing.trayIdx);
        playSparkSfx('tap', muted);
        return;
      }

      // Drop selected tray weight onto slot
      const activeTrayIdx =
        selectedTrayIdx !== null && !usedTrayIndices.has(selectedTrayIdx)
          ? selectedTrayIdx
          : puzzle.trayMasses.findIndex((_, idx) => !usedTrayIndices.has(idx));

      if (activeTrayIdx < 0) return;
      const mass = puzzle.trayMasses[activeTrayIdx];
      const nextPlaced = [...placed, { slot, mass, trayIdx: activeTrayIdx }];
      const nextAll = [...puzzle.fixedWeights, ...nextPlaced];
      const nextTorque = computeBeamTorque(nextAll);
      const nextTilt = torqueToTiltDeg(nextTorque);

      setPlaced(nextPlaced);
      const nextFree = puzzle.trayMasses.findIndex(
        (_, idx) => idx !== activeTrayIdx && !nextPlaced.some((p) => p.trayIdx === idx),
      );
      setSelectedTrayIdx(nextFree >= 0 ? nextFree : null);

      if (Math.abs(nextTilt) > puzzle.maxTiltDeg) {
        setStatus('failed');
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      } else if (nextPlaced.length === puzzle.trayMasses.length && nextTorque === 0) {
        setStatus('won');
        playSparkSfx('win', muted);
        onSolved();
      } else {
        playSparkSfx('lock', muted);
      }
    },
    [status, puzzle, placed, selectedTrayIdx, usedTrayIndices, muted, onSolved],
  );

  // 60fps spring-damped physics balance beam render loop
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
      const anim = animRef.current;

      // Damped harmonic spring toward target angle
      const stiffness = 62;
      const damping = 9.5;
      const force = (anim.targetDeg - anim.currentDeg) * stiffness;
      anim.velocity += (force - anim.velocity * damping) * dt;
      anim.currentDeg += anim.velocity * dt;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
        canvas.width = LOGICAL_W * dpr;
        canvas.height = LOGICAL_H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Chamber
      const bg = ctx.createRadialGradient(FULCRUM_X, 140, 20, FULCRUM_X, 140, 240);
      bg.addColorStop(0, '#141926');
      bg.addColorStop(1, '#06070A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Equilibrium Horizontal Reference Line
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle =
        Math.abs(anim.targetDeg) < 0.1
          ? 'rgba(52, 211, 153, 0.55)'
          : 'rgba(232, 184, 75, 0.25)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(26, FULCRUM_Y);
      ctx.lineTo(LOGICAL_W - 26, FULCRUM_Y);
      ctx.stroke();
      ctx.restore();

      // Danger Tilt Arc Guides
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.32)';
      ctx.lineWidth = 1.5;
      const dangerRad = (puzzle.maxTiltDeg * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(FULCRUM_X - Math.cos(dangerRad) * 185, FULCRUM_Y - Math.sin(dangerRad) * 185);
      ctx.lineTo(FULCRUM_X + Math.cos(dangerRad) * 185, FULCRUM_Y + Math.sin(dangerRad) * 185);
      ctx.moveTo(FULCRUM_X - Math.cos(dangerRad) * 185, FULCRUM_Y + Math.sin(dangerRad) * 185);
      ctx.lineTo(FULCRUM_X + Math.cos(dangerRad) * 185, FULCRUM_Y - Math.sin(dangerRad) * 185);
      ctx.stroke();
      ctx.restore();

      // Titanium Fulcrum Pedestal
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(FULCRUM_X, FULCRUM_Y);
      ctx.lineTo(FULCRUM_X - 24, FULCRUM_Y + 56);
      ctx.lineTo(FULCRUM_X + 24, FULCRUM_Y + 56);
      ctx.closePath();
      ctx.fillStyle = '#1B2233';
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Rotating Titanium Beam + Weights
      ctx.save();
      ctx.translate(FULCRUM_X, FULCRUM_Y);
      ctx.rotate((anim.currentDeg * Math.PI) / 180);

      const isBalanced = Math.abs(anim.targetDeg) < 0.01;
      ctx.fillStyle = '#1E2538';
      ctx.strokeStyle = isBalanced ? '#34D399' : '#E8B84B';
      ctx.lineWidth = 2.4;
      ctx.shadowBlur = isBalanced ? 18 : 10;
      ctx.shadowColor = isBalanced ? '#34D399' : 'rgba(232, 184, 75, 0.45)';
      ctx.beginPath();
      ctx.roundRect(-182, -7, 364, 14, 6);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Slot tick notches & labels
      for (const s of puzzle.slots) {
        const sx = s * SLOT_SPACING;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
        ctx.font = '600 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(s > 0 ? `+${s}` : `${s}`, sx, 20);
        ctx.beginPath();
        ctx.arc(sx, 0, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#E8B84B';
        ctx.fill();
      }

      // Draw weights sitting on beam
      for (const w of anim.weights) {
        const sx = w.slot * SLOT_SPACING;
        const size = 22 + Math.min(12, w.mass * 2.2);
        ctx.save();
        ctx.fillStyle = w.fixed ? '#334155' : '#E8B84B';
        ctx.strokeStyle = w.fixed ? '#94A3B8' : '#FFF6D6';
        ctx.lineWidth = 2;
        ctx.shadowBlur = w.fixed ? 4 : 14;
        ctx.shadowColor = w.fixed ? 'transparent' : 'rgba(232, 184, 75, 0.65)';
        ctx.beginPath();
        ctx.roundRect(sx - size / 2, -7 - size, size, size, 6);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = w.fixed ? '#F8FAFC' : '#06070A';
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${w.mass}x`, sx, -7 - size / 2);
        ctx.restore();
      }

      // Center Pivot Bolt
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF6D6';
      ctx.fill();
      ctx.restore();

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle]);

  return (
    <section
      key={`flux-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Scale className="h-4 w-4 astra-text-gold" />
            Flux Balance · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Place all metallic blocks to reach exact{' '}
            <strong className="astra-text-gold">Torque = 0</strong> (Slot × Mass) without tipping past ±{puzzle.maxTiltDeg}°.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className={torque === 0 ? 'text-emerald-500 font-semibold' : 'astra-text-gold'}>
            Torque {torque > 0 ? `+${torque}` : torque}
          </span>
          <span className="astra-text-muted">
            Tilt {targetTiltDeg.toFixed(1)}° / ±{puzzle.maxTiltDeg}°
          </span>
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Flux Balance"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-[420px] aspect-[420/290] rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas ref={canvasRef} className="w-full h-full block select-none" />
        </div>

        {/* Beam Slot Drop Bar */}
        <div className="w-full max-w-[420px] grid grid-cols-8 gap-1.5">
          {puzzle.slots.map((slot) => {
            const fixed = puzzle.fixedWeights.find((w) => w.slot === slot);
            const playerW = placed.find((w) => w.slot === slot);
            return (
              <button
                key={slot}
                type="button"
                disabled={Boolean(fixed) || status !== 'playing'}
                onClick={() => handleSlotClick(slot)}
                className={`h-12 rounded-xl border font-mono text-[11px] flex flex-col items-center justify-center transition cursor-pointer ${
                  fixed
                    ? 'bg-slate-800/80 border-slate-600/50 text-slate-300 cursor-not-allowed'
                    : playerW
                      ? 'bg-[#E8B84B]/25 border-[#E8B84B] astra-text-gold font-bold'
                      : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/10 dark:border-white/15 astra-text-primary hover:border-[#E8B84B]/60'
                }`}
              >
                <span className="text-[10px] opacity-75">{slot > 0 ? `+${slot}` : slot}</span>
                <span className="font-bold">
                  {fixed ? `${fixed.mass}x` : playerW ? `${playerW.mass}x` : '·'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Metallic Weight Tray */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="font-mono text-[11px] astra-text-muted mr-1">Tray Blocks:</span>
          {puzzle.trayMasses.map((m, idx) => {
            const isPlaced = usedTrayIndices.has(idx);
            const isSelected = selectedTrayIdx === idx && !isPlaced;
            return (
              <button
                key={`tray-${idx}`}
                type="button"
                disabled={isPlaced || status !== 'playing'}
                onClick={() => {
                  setSelectedTrayIdx(idx);
                  playSparkSfx('tap', muted);
                }}
                className={`h-10 px-4 rounded-xl font-mono text-xs font-bold border transition cursor-pointer ${
                  isPlaced
                    ? 'opacity-35 border-black/10 dark:border-white/10 astra-text-muted line-through cursor-not-allowed'
                    : isSelected
                      ? 'btn-metallic-gold border-transparent shadow-[0_0_16px_rgba(232,184,75,0.4)]'
                      : 'border-[#E8B84B]/40 bg-[#E8B84B]/10 astra-text-gold hover:bg-[#E8B84B]/20'
                }`}
              >
                {m}x Mass
              </button>
            );
          })}
        </div>
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Beam tipped past ±{puzzle.maxTiltDeg}° safety angle! Counter-balance earlier or drop closer to center.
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
          gameName="Flux Balance"
          level={puzzle.level}
          summary={`Achieved exact zero-torque equilibrium using all ${puzzle.trayMasses.length} weighted blocks${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
