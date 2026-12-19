import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, RotateCcw, Zap } from 'lucide-react';
import {
  generateChronoSliceLevel,
  isAngleInChronoZone,
} from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface ChronoSliceGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const LOGICAL_W = 400;
const LOGICAL_H = 340;
const PIVOT_X = 200;
const PIVOT_Y = 62;
const ARM_LEN = 228;

export function ChronoSliceGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: ChronoSliceGameProps) {
  const puzzle = useMemo(
    () => generateChronoSliceLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [timeLeft, setTimeLeft] = useState<number | null>(puzzle.timeLimitSec);
  const [shakeTick, setShakeTick] = useState(0);

  const simRef = useRef({
    phase: 0,
    dir: 1 as 1 | -1,
    angleDeg: 0,
    hits: 0,
    misses: 0,
    status: 'playing' as 'playing' | 'won' | 'failed',
    flashColor: null as string | null,
    flashAlpha: 0,
    particles: [] as Particle[],
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 24) => {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const sp = 1.6 + Math.random() * 4.5;
      simRef.current.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color,
      });
    }
  }, []);

  const resetLevel = useCallback(() => {
    simRef.current = {
      phase: 0,
      dir: 1,
      angleDeg: 0,
      hits: 0,
      misses: 0,
      status: 'playing',
      flashColor: null,
      flashAlpha: 0,
      particles: [],
    };
    setHits(0);
    setMisses(0);
    setStatus('playing');
    setTimeLeft(puzzle.timeLimitSec);
  }, [puzzle.timeLimitSec]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  useEffect(() => {
    if (status !== 'playing' || puzzle.timeLimitSec === null) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          simRef.current.status = 'failed';
          setStatus('failed');
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, puzzle.timeLimitSec, muted]);

  const triggerSlice = useCallback(() => {
    const sim = simRef.current;
    if (sim.status !== 'playing') return;
    const zone = puzzle.zones[sim.hits];
    if (!zone) return;

    const rad = ((90 - sim.angleDeg) * Math.PI) / 180;
    const tipX = PIVOT_X + Math.cos(rad) * ARM_LEN;
    const tipY = PIVOT_Y + Math.sin(rad) * ARM_LEN;

    if (isAngleInChronoZone(sim.angleDeg, zone)) {
      sim.hits += 1;
      setHits(sim.hits);
      sim.flashColor = '#E8B84B';
      sim.flashAlpha = 0.4;
      spawnBurst(tipX, tipY, '#E8B84B', 26);
      if (puzzle.reverseOnHit) {
        sim.dir = sim.dir === 1 ? -1 : 1;
      }

      if (sim.hits >= puzzle.targetHits) {
        sim.status = 'won';
        setStatus('won');
        spawnBurst(PIVOT_X, PIVOT_Y + ARM_LEN * 0.7, '#F7DF9C', 52);
        playSparkSfx('win', muted);
        onSolved();
      } else {
        playSparkSfx('lock', muted);
      }
    } else {
      sim.misses += 1;
      setMisses(sim.misses);
      sim.flashColor = '#FB7185';
      sim.flashAlpha = 0.45;
      spawnBurst(tipX, tipY, '#FB7185', 18);
      setShakeTick((t) => t + 1);
      playSparkSfx('error', muted);
      if (sim.misses >= puzzle.maxMisses) {
        sim.status = 'failed';
        setStatus('failed');
      }
    }
  }, [puzzle, muted, onSolved, spawnBurst]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (simRef.current.status === 'failed') resetLevel();
        else triggerSlice();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [triggerSlice, resetLevel]);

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
      const sim = simRef.current;

      if (sim.status === 'playing') {
        const speed = puzzle.baseFreq + sim.hits * puzzle.accelPerHit;
        sim.phase += speed * sim.dir * dt;
        sim.angleDeg = Math.sin(sim.phase) * 64;
      }

      if (sim.flashAlpha > 0) sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 1.4);

      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life -= dt * 1.8;
        if (p.life <= 0) sim.particles.splice(i, 1);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
        canvas.width = LOGICAL_W * dpr;
        canvas.height = LOGICAL_H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Dial Backdrop
      const bg = ctx.createRadialGradient(PIVOT_X, PIVOT_Y + 120, 20, PIVOT_X, PIVOT_Y + 120, 250);
      bg.addColorStop(0, '#141926');
      bg.addColorStop(1, '#06070A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Calibration Track Arc (-68°..+68° measured from straight down = PI/2)
      const degToCanvasRad = (d: number) => ((90 - d) * Math.PI) / 180;
      const trackStart = degToCanvasRad(68);
      const trackEnd = degToCanvasRad(-68);

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(PIVOT_X, PIVOT_Y, ARM_LEN, trackStart, trackEnd);
      ctx.stroke();

      // Tick marks along arc
      for (let d = -60; d <= 60; d += 10) {
        const r = degToCanvasRad(d);
        const r0 = ARM_LEN - 16;
        const r1 = ARM_LEN - 9;
        ctx.strokeStyle = d === 0 ? 'rgba(232, 184, 75, 0.5)' : 'rgba(226, 232, 240, 0.2)';
        ctx.lineWidth = d === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(PIVOT_X + Math.cos(r) * r0, PIVOT_Y + Math.sin(r) * r0);
        ctx.lineTo(PIVOT_X + Math.cos(r) * r1, PIVOT_Y + Math.sin(r) * r1);
        ctx.stroke();
      }

      // Active Golden Calibration Target Arc
      const zone = puzzle.zones[Math.min(sim.hits, puzzle.zones.length - 1)];
      if (zone) {
        const zStart = degToCanvasRad(zone.centerDeg + zone.halfWidthDeg);
        const zEnd = degToCanvasRad(zone.centerDeg - zone.halfWidthDeg);
        const aligned = isAngleInChronoZone(sim.angleDeg, zone);

        ctx.save();
        ctx.beginPath();
        ctx.arc(PIVOT_X, PIVOT_Y, ARM_LEN, zStart, zEnd);
        ctx.strokeStyle = aligned ? '#FFF6D6' : '#E8B84B';
        ctx.lineWidth = aligned ? 18 : 14;
        ctx.lineCap = 'round';
        ctx.shadowBlur = aligned ? 24 : 14;
        ctx.shadowColor = '#E8B84B';
        ctx.stroke();
        ctx.restore();
      }

      // Sweeping Pendulum Arm + Glowing Blade Tip
      const needleRad = degToCanvasRad(sim.angleDeg);
      const tipX = PIVOT_X + Math.cos(needleRad) * ARM_LEN;
      const tipY = PIVOT_Y + Math.sin(needleRad) * ARM_LEN;

      ctx.save();
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 3;
      ctx.shadowBlur = 14;
      ctx.shadowColor = 'rgba(232, 184, 75, 0.7)';
      ctx.beginPath();
      ctx.moveTo(PIVOT_X, PIVOT_Y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Pivot Crown
      ctx.beginPath();
      ctx.arc(PIVOT_X, PIVOT_Y, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#141925';
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2.5;
      ctx.fill();
      ctx.stroke();

      // Pendulum Tip Orb
      ctx.beginPath();
      ctx.arc(tipX, tipY, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF6D6';
      ctx.fill();
      ctx.restore();

      // Hit / Miss screen flash
      if (sim.flashAlpha > 0 && sim.flashColor) {
        ctx.fillStyle = sim.flashColor;
        ctx.globalAlpha = sim.flashAlpha * 0.25;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.globalAlpha = 1;
      }

      // Particles
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle]);

  return (
    <section
      key={`chrono-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Clock className="h-4 w-4 astra-text-gold" />
            Chrono Slice · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Strike inside the glowing{' '}
            <strong className="astra-text-gold">Golden Calibration Zone</strong>. Speed escalates
            {puzzle.reverseOnHit ? ' & reverses' : ''} after each slice.
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Slices {hits}/{puzzle.targetHits}
          </span>
          <span className="astra-text-muted">
            Misses {misses}/{puzzle.maxMisses}
          </span>
          {timeLeft !== null && (
            <span className={timeLeft <= 5 ? 'text-rose-500 font-semibold' : 'astra-text-gold'}>
              {timeLeft}s
            </span>
          )}
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Chrono Slice"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-[400px] aspect-[400/340] rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              triggerSlice();
            }}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>

        {status === 'playing' && (
          <button
            type="button"
            onClick={triggerSlice}
            className="btn-metallic-gold h-11 px-7 rounded-xl text-xs sm:text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Zap className="h-4 w-4" />
            Slice Now (Tap / Space)
          </button>
        )}
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Calibration window lost after {hits}/{puzzle.targetHits} slices.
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
          gameName="Chrono Slice"
          level={puzzle.level}
          summary={`Landed ${puzzle.targetHits}/${puzzle.targetHits} precision pendulum slices with ${misses} miss${misses === 1 ? '' : 'es'}${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
