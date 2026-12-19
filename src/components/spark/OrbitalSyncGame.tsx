import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Orbit, RotateCcw, Zap } from 'lucide-react';
import {
  evaluateOrbitalShot,
  generateOrbitalSyncLevel,
  normalizeAngleRad,
} from '../../lib/sparkCanvasEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface OrbitalSyncGameProps {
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
  size: number;
}

interface Projectile {
  y: number;
  targetRadius: number;
  ringIdx: number;
  active: boolean;
  trail: Array<{ x: number; y: number; alpha: number }>;
}

const LOGICAL = 400;
const CX = LOGICAL / 2;
const CY = 188;
const LAUNCH_Y = 368;

export function OrbitalSyncGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: OrbitalSyncGameProps) {
  const puzzle = useMemo(
    () => generateOrbitalSyncLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeRingIdx, setActiveRingIdx] = useState(puzzle.rings.length - 1);
  const [dockedCounts, setDockedCounts] = useState<number[]>(() =>
    puzzle.rings.map(() => 0),
  );
  const [mistakes, setMistakes] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [failReason, setFailReason] = useState('');
  const [timeLeft, setTimeLeft] = useState<number | null>(puzzle.timeLimitSec);
  const [shakeTick, setShakeTick] = useState(0);
  const [spinTwistAlert, setSpinTwistAlert] = useState(false);

  // Mutable high-frequency animation state inside ref for tear-free 60fps canvas rendering
  const simRef = useRef({
    angles: puzzle.rings.map((_, i) => i * 1.15),
    dirs: puzzle.rings.map((r) => r.direction),
    reverseTimers: puzzle.rings.map(() => 0),
    elapsed: 0,
    projectile: null as Projectile | null,
    particles: [] as Particle[],
    dockedAngles: puzzle.rings.map(() => [] as number[]),
    activeRingIdx: puzzle.rings.length - 1,
    dockedCounts: puzzle.rings.map(() => 0),
    mistakes: 0,
    status: 'playing' as 'playing' | 'won' | 'failed',
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 24) => {
    const arr = simRef.current.particles;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const sp = 1.4 + Math.random() * 4.4;
      arr.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color,
        size: 1.8 + Math.random() * 2.6,
      });
    }
  }, []);

  const resetLevel = useCallback(() => {
    const outerIdx = puzzle.rings.length - 1;
    simRef.current = {
      angles: puzzle.rings.map((_, i) => i * 1.15),
      dirs: puzzle.rings.map((r) => r.direction),
      reverseTimers: puzzle.rings.map(() => 0),
      elapsed: 0,
      projectile: null,
      particles: [],
      dockedAngles: puzzle.rings.map(() => []),
      activeRingIdx: outerIdx,
      dockedCounts: puzzle.rings.map(() => 0),
      mistakes: 0,
      status: 'playing',
    };
    setActiveRingIdx(outerIdx);
    setDockedCounts(puzzle.rings.map(() => 0));
    setMistakes(0);
    setStatus('playing');
    setFailReason('');
    setTimeLeft(puzzle.timeLimitSec);
    setSpinTwistAlert(false);
  }, [puzzle]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  // Hardcore countdown timer
  useEffect(() => {
    if (status !== 'playing' || puzzle.timeLimitSec === null) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          simRef.current.status = 'failed';
          setStatus('failed');
          setFailReason('Orbital lock window expired.');
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, puzzle.timeLimitSec, muted]);

  const fireNode = useCallback(() => {
    const sim = simRef.current;
    if (sim.status !== 'playing') return;
    if (sim.projectile?.active) return;
    const ring = puzzle.rings[sim.activeRingIdx];
    if (!ring) return;

    playSparkSfx('tap', muted);
    sim.projectile = {
      y: LAUNCH_Y,
      targetRadius: ring.radius,
      ringIdx: sim.activeRingIdx,
      active: true,
      trail: [],
    };
  }, [puzzle.rings, muted]);

  // Space / Enter / Up keyboard firing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (simRef.current.status === 'failed') {
          resetLevel();
        } else {
          fireNode();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fireNode, resetLevel]);

  // 60fps requestAnimationFrame Physics & Render Loop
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
      sim.elapsed += dt;

      // Update ring physics
      let anyImminentReverse = false;
      for (let i = 0; i < puzzle.rings.length; i++) {
        const ring = puzzle.rings[i];
        if (sim.status === 'playing') {
          const pulse =
            ring.speedPulseAmp > 0
              ? 1 + Math.sin(sim.elapsed * 2.2 + i * 1.4) * ring.speedPulseAmp
              : 1;
          sim.angles[i] = normalizeAngleRad(
            sim.angles[i] + ring.baseSpeed * pulse * sim.dirs[i] * dt,
          );

          if (ring.reverseIntervalSec) {
            sim.reverseTimers[i] += dt;
            if (ring.reverseIntervalSec - sim.reverseTimers[i] < 0.55) {
              anyImminentReverse = true;
            }
            if (sim.reverseTimers[i] >= ring.reverseIntervalSec) {
              sim.reverseTimers[i] = 0;
              sim.dirs[i] = sim.dirs[i] === 1 ? -1 : 1;
            }
          }
        }
      }
      setSpinTwistAlert((prev) => (prev === anyImminentReverse ? prev : anyImminentReverse));

      // Update flying energy node projectile
      if (sim.projectile?.active) {
        const proj = sim.projectile;
        proj.y -= 620 * dt;
        proj.trail.push({ x: CX, y: proj.y, alpha: 1 });
        if (proj.trail.length > 14) proj.trail.shift();

        const targetY = CY + proj.targetRadius;
        if (proj.y <= targetY) {
          proj.active = false;
          const ring = puzzle.rings[proj.ringIdx];
          const hit = evaluateOrbitalShot(ring, sim.angles[proj.ringIdx], Math.PI / 2);

          if (hit === 'DOCK') {
            const localDockAngle = normalizeAngleRad(Math.PI / 2 - sim.angles[proj.ringIdx]);
            sim.dockedAngles[proj.ringIdx].push(localDockAngle);
            sim.dockedCounts[proj.ringIdx] += 1;
            setDockedCounts([...sim.dockedCounts]);
            spawnBurst(CX, targetY, '#E8B84B', 26);

            if (sim.dockedCounts[proj.ringIdx] >= ring.requiredDocks) {
              if (proj.ringIdx === 0) {
                sim.status = 'won';
                setStatus('won');
                spawnBurst(CX, CY, '#F7DF9C', 52);
                playSparkSfx('win', muted);
                onSolved();
              } else {
                sim.activeRingIdx = proj.ringIdx - 1;
                setActiveRingIdx(sim.activeRingIdx);
                playSparkSfx('lock', muted);
              }
            } else {
              playSparkSfx('lock', muted);
            }
          } else {
            // Hit titanium shield or missed open docking slot
            spawnBurst(CX, targetY, '#FB7185', 22);
            playSparkSfx('error', muted);
            setShakeTick((t) => t + 1);
            sim.mistakes += 1;
            setMistakes(sim.mistakes);

            if (sim.mistakes >= puzzle.maxMistakes) {
              sim.status = 'failed';
              setStatus('failed');
              setFailReason(
                hit === 'SHIELD'
                  ? 'Node shattered against orbiting titanium shield.'
                  : 'Node deflected off sealed orbital hull.',
              );
            }
          }
        }
      }

      // Update particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt * 1.75;
        if (p.life <= 0) sim.particles.splice(i, 1);
      }

      // High-DPI Render
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
        canvas.width = LOGICAL * dpr;
        canvas.height = LOGICAL * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Canvas Backdrop
      const bg = ctx.createRadialGradient(CX, CY, 12, CX, CY, 230);
      bg.addColorStop(0, '#131724');
      bg.addColorStop(0.65, '#090B12');
      bg.addColorStop(1, '#06070A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL, LOGICAL);

      // Subtle Radar Crosshairs
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(CX, 20);
      ctx.lineTo(CX, LAUNCH_Y);
      ctx.moveTo(26, CY);
      ctx.lineTo(LOGICAL - 26, CY);
      ctx.stroke();

      // Draw Concentric Rotating Rings
      puzzle.rings.forEach((ring, idx) => {
        const rot = sim.angles[idx];
        const isCurrent = idx === sim.activeRingIdx && sim.status === 'playing';
        const isLocked = sim.dockedCounts[idx] >= ring.requiredDocks;

        ctx.save();
        // Base Titanium Ring Track
        ctx.beginPath();
        ctx.arc(CX, CY, ring.radius, 0, Math.PI * 2);
        ctx.strokeStyle = isLocked
          ? 'rgba(52, 211, 153, 0.36)'
          : isCurrent
            ? 'rgba(226, 232, 240, 0.32)'
            : 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = isCurrent ? 7 : 5;
        ctx.stroke();

        // Open Metallic Gold Docking Slots
        for (const slot of ring.slots) {
          const a0 = rot + slot.start;
          const a1 = a0 + slot.span;
          ctx.beginPath();
          ctx.arc(CX, CY, ring.radius, a0, a1);
          ctx.strokeStyle = isLocked ? '#34D399' : '#E8B84B';
          ctx.lineWidth = isCurrent ? 10 : 6;
          ctx.lineCap = 'round';
          ctx.shadowBlur = isCurrent ? 16 : 6;
          ctx.shadowColor = isLocked ? '#34D399' : '#E8B84B';
          ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // Orbiting Crimson/Platinum Shield Arcs
        for (const shield of ring.shields) {
          const a0 = rot + shield.start;
          const a1 = a0 + shield.span;
          ctx.beginPath();
          ctx.arc(CX, CY, ring.radius, a0, a1);
          ctx.strokeStyle = '#FB7185';
          ctx.lineWidth = isCurrent ? 9 : 6;
          ctx.lineCap = 'butt';
          ctx.shadowBlur = 10;
          ctx.shadowColor = 'rgba(251, 113, 133, 0.65)';
          ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // Docked Energy Nodes rotating with the ring
        for (const localA of sim.dockedAngles[idx]) {
          const worldA = rot + localA;
          const nx = CX + Math.cos(worldA) * ring.radius;
          const ny = CY + Math.sin(worldA) * ring.radius;
          ctx.beginPath();
          ctx.arc(nx, ny, 6.5, 0, Math.PI * 2);
          ctx.fillStyle = '#F7DF9C';
          ctx.shadowBlur = 14;
          ctx.shadowColor = '#E8B84B';
          ctx.fill();
        }
        ctx.restore();
      });

      // Central Astra Core Orb
      const corePulse = 20 + Math.sin(sim.elapsed * 3.4) * 2.2;
      const coreGrad = ctx.createRadialGradient(CX, CY, 2, CX, CY, corePulse);
      coreGrad.addColorStop(0, '#FFF6D6');
      coreGrad.addColorStop(0.55, '#E8B84B');
      coreGrad.addColorStop(1, 'rgba(232, 184, 75, 0.08)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(CX, CY, corePulse, 0, Math.PI * 2);
      ctx.fill();

      // Firing Alignment Laser Guide (bottom launcher to active ring)
      const activeRing = puzzle.rings[sim.activeRingIdx];
      if (activeRing && sim.status === 'playing') {
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = 'rgba(232, 184, 75, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(CX, LAUNCH_Y - 14);
        ctx.lineTo(CX, CY + activeRing.radius + 6);
        ctx.stroke();
        ctx.restore();
      }

      // Launcher Emitter Base
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, LAUNCH_Y, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#151924';
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2.2;
      ctx.shadowBlur = 12;
      ctx.shadowColor = 'rgba(232, 184, 75, 0.5)';
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(CX, LAUNCH_Y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#F7DF9C';
      ctx.fill();
      ctx.restore();

      // Flying Projectile + Glowing Gold Trail
      if (sim.projectile?.active) {
        const proj = sim.projectile;
        for (let i = 0; i < proj.trail.length; i++) {
          const pt = proj.trail[i];
          const frac = (i + 1) / proj.trail.length;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2 + frac * 4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(232, 184, 75, ${frac * 0.65})`;
          ctx.fill();
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(CX, proj.y, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFF6D6';
        ctx.shadowBlur = 18;
        ctx.shadowColor = '#E8B84B';
        ctx.fill();
        ctx.restore();
      }

      // Render Particles
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle, muted, onSolved, spawnBurst]);

  const totalRequired = puzzle.rings.reduce((acc, r) => acc + r.requiredDocks, 0);
  const totalDocked = dockedCounts.reduce((acc, c) => acc + c, 0);

  return (
    <section
      key={`orbital-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Orbit className="h-4 w-4 astra-text-gold" />
            Orbital Sync · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Tap canvas or press Space to fire nodes into glowing{' '}
            <strong className="astra-text-gold">Gold Docking Slots</strong>. Avoid Crimson shields.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Docked {totalDocked}/{totalRequired}
          </span>
          <span className="astra-text-muted">
            Shield Hits {mistakes}/{puzzle.maxMistakes}
          </span>
          {timeLeft !== null && (
            <span className={timeLeft <= 6 ? 'text-rose-500 font-semibold' : 'astra-text-gold'}>
              {timeLeft}s
            </span>
          )}
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Orbital Sync level"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Ring Lock & Reverse-Spin Telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono astra-text-muted">
        <span>
          Active Ring: #{puzzle.rings.length - activeRingIdx} of {puzzle.rings.length}
          {hardcore ? ' · Commander Hardcore' : ''}
        </span>
        {spinTwistAlert && status === 'playing' && (
          <span className="text-amber-500 dark:text-amber-300 flex items-center gap-1 font-semibold">
            <Flame className="h-3.5 w-3.5" />
            Reverse-Spin Shift Incoming
          </span>
        )}
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-[380px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              fireNode();
            }}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>

        {status === 'playing' && (
          <button
            type="button"
            onClick={fireNode}
            className="btn-metallic-gold h-11 px-7 rounded-xl text-xs sm:text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Zap className="h-4 w-4" />
            Fire Energy Node (Tap / Space)
          </button>
        )}
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">{failReason}</div>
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
          gameName="Orbital Sync"
          level={puzzle.level}
          summary={`Synchronized ${puzzle.rings.length} orbital ring${puzzle.rings.length > 1 ? 's' : ''} with ${mistakes} shield hit${mistakes === 1 ? '' : 's'}${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
