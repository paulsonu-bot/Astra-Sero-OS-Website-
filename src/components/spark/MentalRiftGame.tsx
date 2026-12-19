import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, RotateCcw } from 'lucide-react';
import {
  generateMentalRiftLevel,
  type ConstellationShape,
  type Vec3,
} from '../../lib/sparkCanvasEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkBurstOverlay } from './SparkFxOverlay';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface MentalRiftGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

function drawConstellation(
  ctx: CanvasRenderingContext2D,
  shape: ConstellationShape,
  size: number,
  tiltX: number,
  tiltY: number,
  elapsed: number,
  showRings: boolean,
) {
  const cx = size / 2;
  const cy = size / 2;
  const scale = size * 0.34;

  // Obsidian backdrop
  const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.62);
  bg.addColorStop(0, '#141927');
  bg.addColorStop(1, '#06070A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  if (showRings) {
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 184, 75, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, scale * 1.18, scale * 0.56, Math.sin(elapsed * 0.5) * 0.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.1)';
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 1.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle 3D tilt projection so depth feels sculptural while preserving true 2D orientation clarity!
  const cosY = Math.cos(tiltY);
  const sinY = Math.sin(tiltY);
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);

  const project = (p: Vec3) => {
    const rx = p.x * cosY + p.z * sinY;
    const rz1 = -p.x * sinY + p.z * cosY;
    const ry = p.y * cosX - rz1 * sinX;
    const rz = p.y * sinX + rz1 * cosX;
    const persp = 3.2 / (3.2 - rz * 0.45);
    return {
      sx: cx + rx * scale * persp,
      sy: cy + ry * scale * persp,
      depth: rz,
      persp,
    };
  };

  const projected = shape.nodes.map(project);

  // Draw glowing struts
  for (const [a, b] of shape.edges) {
    const pa = projected[a];
    const pb = projected[b];
    if (!pa || !pb) continue;
    ctx.save();
    const grad = ctx.createLinearGradient(pa.sx, pa.sy, pb.sx, pb.sy);
    grad.addColorStop(0, 'rgba(232, 184, 75, 0.85)');
    grad.addColorStop(1, 'rgba(226, 232, 240, 0.55)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = size > 200 ? 2.4 : 1.9;
    ctx.shadowBlur = 8;
    ctx.shadowColor = 'rgba(232, 184, 75, 0.45)';
    ctx.beginPath();
    ctx.moveTo(pa.sx, pa.sy);
    ctx.lineTo(pb.sx, pb.sy);
    ctx.stroke();
    ctx.restore();
  }

  // Depth-sorted glowing nodes
  const order = projected
    .map((p, idx) => ({ p, idx }))
    .sort((a, b) => a.p.depth - b.p.depth);

  for (const { p, idx } of order) {
    const isApex = idx === shape.apexIndex;
    const isBeacon = idx === shape.beaconIndex;
    const baseR = size > 200 ? 6.2 : 4.6;
    const r = (isApex ? baseR * 1.38 : isBeacon ? baseR * 1.18 : baseR) * (0.85 + p.persp * 0.2);

    ctx.save();
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    if (isApex) {
      ctx.fillStyle = '#E8B84B';
      ctx.shadowBlur = 14;
      ctx.shadowColor = '#E8B84B';
    } else if (isBeacon) {
      ctx.fillStyle = '#38BDF8';
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#38BDF8';
    } else {
      ctx.fillStyle = '#E2E8F0';
      ctx.shadowBlur = 6;
      ctx.shadowColor = 'rgba(226, 232, 240, 0.5)';
    }
    ctx.fill();

    if (isApex) {
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF7D6';
      ctx.fill();
    }
    ctx.restore();
  }
}

function RiftOptionCanvas({ shape }: { shape: ConstellationShape }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const logical = 160;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = logical * dpr;
    canvas.height = logical * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawConstellation(ctx, shape, logical, 0.14, 0.16, 0, false);
  }, [shape]);

  return (
    <canvas
      ref={ref}
      className="w-full aspect-square block rounded-xl pointer-events-none"
    />
  );
}

export function MentalRiftGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: MentalRiftGameProps) {
  const puzzle = useMemo(
    () => generateMentalRiftLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [timeLeft, setTimeLeft] = useState(puzzle.timeLimitSec);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [shakeTick, setShakeTick] = useState(0);
  const [burstTick, setBurstTick] = useState(0);
  const [failMessage, setFailMessage] = useState('');

  const resetLevel = useCallback(() => {
    setTimeLeft(puzzle.timeLimitSec);
    setStatus('playing');
    setPickedIndex(null);
    setFailMessage('');
  }, [puzzle.timeLimitSec]);

  useEffect(() => {
    resetLevel();
  }, [puzzle, resetLevel]);

  // Countdown timer
  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setStatus('failed');
          setFailMessage('Rift countdown expired before locking the rotated match.');
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, muted]);

  // 60fps Dynamic 3D Perspective Viewport Loop
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const logical = 260;

    const render = (ts: number) => {
      const elapsed = ts / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== logical * dpr || canvas.height !== logical * dpr) {
        canvas.width = logical * dpr;
        canvas.height = logical * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Gentle 3D depth parallax (small tilt so exact 90/180/270 planar orientation stays crisp!)
      const wobbleAmp = hardcore ? 0.24 : 0.16;
      const tiltX = Math.sin(elapsed * 1.35) * wobbleAmp;
      const tiltY = Math.cos(elapsed * 1.1) * wobbleAmp;
      drawConstellation(ctx, puzzle.source, logical, tiltX, tiltY, elapsed, true);

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle.source, hardcore]);

  const handleChooseOption = useCallback(
    (idx: number) => {
      if (status !== 'playing') return;
      setPickedIndex(idx);
      if (idx === puzzle.correctIndex) {
        setStatus('won');
        setBurstTick((t) => t + 1);
        playSparkSfx('win', muted);
        onSolved();
      } else {
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
        if (hardcore) {
          setStatus('failed');
          setFailMessage(
            `Decoy selected in Commander Hardcore. True rotated match was Option #${puzzle.correctIndex + 1}.`,
          );
        } else {
          setFailMessage('Subtle decoy! Track both the Gold Apex star and Cyan Beacon vector.');
        }
      }
    },
    [status, puzzle.correctIndex, muted, onSolved, hardcore],
  );

  // Keyboard shortcuts 1-4
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '1' && e.key <= '4') {
        handleChooseOption(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleChooseOption]);

  return (
    <section
      key={`rift-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Box className="h-4 w-4 astra-text-gold" />
            Mental Rift · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Mentally apply the target spatial transform to the 3D constellation and select the exact match (keys 1–4).
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className={timeLeft <= 5 ? 'text-rose-500 font-semibold' : 'astra-text-gold'}>
            {timeLeft}s
          </span>
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Restart Mental Rift level"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main 3D Constellation Viewport + Transformation Directive */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-5 flex flex-col items-center gap-2.5">
          <div className="relative w-full max-w-[260px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/22 bg-[#06070A] shadow-[0_0_36px_rgba(232,184,75,0.12)]">
            <SparkBurstOverlay triggerKey={burstTick} />
            <canvas ref={mainCanvasRef} className="w-full h-full block" />
          </div>
          <div className="text-center space-y-1">
            <div className="font-mono text-xs font-semibold astra-text-gold">
              Target Transform: {puzzle.transformLabel}
            </div>
            <div className="text-[11px] font-mono astra-text-muted">
              Gold = Apex Anchor · Cyan = Directional Beacon
            </div>
          </div>
        </div>

        {/* 4 Candidate Matches */}
        <div className="md:col-span-7 grid grid-cols-2 gap-3">
          {puzzle.options.map((opt, idx) => {
            const isPicked = pickedIndex === idx;
            const isRight = status === 'won' && idx === puzzle.correctIndex;
            const isWrongPick = isPicked && idx !== puzzle.correctIndex;
            return (
              <button
                key={`opt-${idx}`}
                type="button"
                onClick={() => handleChooseOption(idx)}
                className={`p-2.5 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                  isRight
                    ? 'border-emerald-400 bg-emerald-500/15 shadow-[0_0_24px_rgba(52,211,153,0.2)]'
                    : isWrongPick
                      ? 'border-rose-500 bg-rose-500/15'
                      : 'border-black/10 dark:border-white/15 bg-black/[0.03] dark:bg-white/[0.03] hover:border-[#E8B84B]/65'
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-1.5 font-mono text-[10px] astra-text-muted">
                  <span>Option #{idx + 1}</span>
                  <span className="astra-text-gold">Key {idx + 1}</span>
                </div>
                <RiftOptionCanvas shape={opt} />
              </button>
            );
          })}
        </div>
      </div>

      {failMessage && status !== 'won' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">{failMessage}</span>
          {status === 'failed' && (
            <button
              type="button"
              onClick={resetLevel}
              className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
            >
              Retry Level {puzzle.level}
            </button>
          )}
        </div>
      )}

      {status === 'won' && (
        <SparkVictoryBanner
          gameName="Mental Rift"
          level={puzzle.level}
          summary={`Locked the exact ${puzzle.transformLabel} match with ${timeLeft}s remaining${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
