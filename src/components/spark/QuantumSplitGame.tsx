import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, RotateCcw, Split } from 'lucide-react';
import { generateQuantumSplitLevel } from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface QuantumSplitGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

interface ActiveObstacle {
  id: number;
  y: number;
  leftBlocked: number[];
  rightBlocked: number[];
  phaseShift: boolean;
  hitLeft: boolean;
  hitRight: boolean;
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

const LOGICAL_W = 420;
const LOGICAL_H = 380;
const PLAYER_Y = 326;
const HALF_W = LOGICAL_W / 2;
const LANE_W = (HALF_W - 22) / 3;

function laneCenterX(side: 'left' | 'right', lane: number): number {
  const start = side === 'left' ? 11 : HALF_W + 11;
  return start + lane * LANE_W + LANE_W / 2;
}

export function QuantumSplitGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: QuantumSplitGameProps) {
  const puzzle = useMemo(
    () => generateQuantumSplitLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [status, setStatus] = useState<'ready' | 'playing' | 'won' | 'failed'>('ready');
  const [hits, setHits] = useState(0);
  const [timeLeft, setTimeLeft] = useState(puzzle.durationSec);
  const [shakeTick, setShakeTick] = useState(0);

  const simRef = useRef({
    status: 'ready' as 'ready' | 'playing' | 'won' | 'failed',
    elapsed: 0,
    leftLane: 1,
    rightLane: 1,
    leftX: laneCenterX('left', 1),
    rightX: laneCenterX('right', 1),
    leftTrail: [] as Array<{ x: number; y: number }>,
    rightTrail: [] as Array<{ x: number; y: number }>,
    spawnedIdx: 0,
    obstacles: [] as ActiveObstacle[],
    particles: [] as Particle[],
    hits: 0,
    invulnTimer: 0,
    lastReportedSec: puzzle.durationSec,
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 20) => {
    const arr = simRef.current.particles;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const sp = 1.5 + Math.random() * 4.2;
      arr.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color,
        size: 1.8 + Math.random() * 2.5,
      });
    }
  }, []);

  const resetLevel = useCallback(
    (autoStart = false) => {
      const nextStatus = autoStart ? 'playing' : 'ready';
      simRef.current = {
        status: nextStatus,
        elapsed: 0,
        leftLane: 1,
        rightLane: 1,
        leftX: laneCenterX('left', 1),
        rightX: laneCenterX('right', 1),
        leftTrail: [],
        rightTrail: [],
        spawnedIdx: 0,
        obstacles: [],
        particles: [],
        hits: 0,
        invulnTimer: 0,
        lastReportedSec: puzzle.durationSec,
      };
      setStatus(nextStatus);
      setHits(0);
      setTimeLeft(puzzle.durationSec);
    },
    [puzzle.durationSec],
  );

  useEffect(() => {
    resetLevel(false);
  }, [resetLevel]);

  const steerSide = useCallback(
    (side: 'left' | 'right', delta: -1 | 1) => {
      const sim = simRef.current;
      if (sim.status === 'won' || sim.status === 'failed') return;
      if (sim.status === 'ready') {
        sim.status = 'playing';
        setStatus('playing');
      }
      if (side === 'left') {
        const next = Math.max(0, Math.min(2, sim.leftLane + delta));
        if (next !== sim.leftLane) {
          sim.leftLane = next;
          playSparkSfx('tap', muted);
        }
      } else {
        const next = Math.max(0, Math.min(2, sim.rightLane + delta));
        if (next !== sim.rightLane) {
          sim.rightLane = next;
          playSparkSfx('tap', muted);
        }
      }
    },
    [muted],
  );

  const handleCanvasPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const sim = simRef.current;
      if (sim.status === 'failed') {
        resetLevel(true);
        return;
      }
      if (sim.status === 'won') return;
      if (sim.status === 'ready') {
        sim.status = 'playing';
        setStatus('playing');
      }
      if (x < HALF_W) {
        const lane = Math.max(0, Math.min(2, Math.floor((x - 11) / LANE_W)));
        if (lane !== sim.leftLane) {
          sim.leftLane = lane;
          playSparkSfx('tap', muted);
        }
      } else {
        const lane = Math.max(0, Math.min(2, Math.floor((x - HALF_W - 11) / LANE_W)));
        if (lane !== sim.rightLane) {
          sim.rightLane = lane;
          playSparkSfx('tap', muted);
        }
      }
    },
    [muted, resetLevel],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyA') {
        e.preventDefault();
        steerSide('left', -1);
      } else if (e.code === 'KeyD') {
        e.preventDefault();
        steerSide('left', 1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        steerSide('right', -1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        steerSide('right', 1);
      } else if (e.code === 'Space' && simRef.current.status === 'ready') {
        e.preventDefault();
        simRef.current.status = 'playing';
        setStatus('playing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steerSide]);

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

      // Smooth spring lerp for both orbs
      const targetLX = laneCenterX('left', sim.leftLane);
      const targetRX = laneCenterX('right', sim.rightLane);
      sim.leftX += (targetLX - sim.leftX) * Math.min(1, dt * 18);
      sim.rightX += (targetRX - sim.rightX) * Math.min(1, dt * 18);

      sim.leftTrail.push({ x: sim.leftX, y: PLAYER_Y });
      if (sim.leftTrail.length > 10) sim.leftTrail.shift();
      sim.rightTrail.push({ x: sim.rightX, y: PLAYER_Y });
      if (sim.rightTrail.length > 10) sim.rightTrail.shift();

      if (sim.status === 'playing') {
        sim.elapsed += dt;
        if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);

        const remaining = Math.max(0, Math.ceil(puzzle.durationSec - sim.elapsed));
        if (remaining !== sim.lastReportedSec) {
          sim.lastReportedSec = remaining;
          setTimeLeft(remaining);
        }

        // Spawn scheduled waves
        while (
          sim.spawnedIdx < puzzle.waves.length &&
          puzzle.waves[sim.spawnedIdx].spawnTimeSec <= sim.elapsed
        ) {
          const w = puzzle.waves[sim.spawnedIdx++];
          sim.obstacles.push({
            id: w.id,
            y: -20,
            leftBlocked: w.leftBlocked,
            rightBlocked: w.rightBlocked,
            phaseShift: w.phaseShift,
            hitLeft: false,
            hitRight: false,
          });
        }

        // Advance obstacles & check collisions
        for (let i = sim.obstacles.length - 1; i >= 0; i--) {
          const ob = sim.obstacles[i];
          const phaseBoost = ob.phaseShift && ob.y > 110 ? 1.48 : 1;
          ob.y += puzzle.baseFallSpeed * phaseBoost * dt;

          const inZone = Math.abs(ob.y - PLAYER_Y) < 20;
          if (inZone && sim.invulnTimer <= 0) {
            let collided = false;
            if (!ob.hitLeft && ob.leftBlocked.includes(sim.leftLane)) {
              ob.hitLeft = true;
              collided = true;
              spawnBurst(sim.leftX, PLAYER_Y, '#FB7185', 22);
            }
            if (!ob.hitRight && ob.rightBlocked.includes(sim.rightLane)) {
              ob.hitRight = true;
              collided = true;
              spawnBurst(sim.rightX, PLAYER_Y, '#FB7185', 22);
            }
            if (collided) {
              sim.hits += 1;
              sim.invulnTimer = 0.45;
              setHits(sim.hits);
              setShakeTick((t) => t + 1);
              playSparkSfx('error', muted);
              if (sim.hits >= puzzle.maxHits) {
                sim.status = 'failed';
                setStatus('failed');
              }
            }
          }

          if (ob.y > LOGICAL_H + 30) {
            sim.obstacles.splice(i, 1);
          }
        }

        if (sim.status === 'playing' && sim.elapsed >= puzzle.durationSec) {
          sim.status = 'won';
          setStatus('won');
          setTimeLeft(0);
          spawnBurst(sim.leftX, PLAYER_Y, '#E8B84B', 34);
          spawnBurst(sim.rightX, PLAYER_Y, '#E2E8F0', 34);
          playSparkSfx('win', muted);
          onSolved();
        }
      }

      // Particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life -= dt * 1.8;
        if (p.life <= 0) sim.particles.splice(i, 1);
      }

      // High-DPI Render
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
        canvas.width = LOGICAL_W * dpr;
        canvas.height = LOGICAL_H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Background
      ctx.fillStyle = '#06070A';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Left Gold tint + Right Platinum tint
      const leftBg = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      leftBg.addColorStop(0, 'rgba(232, 184, 75, 0.08)');
      leftBg.addColorStop(1, 'rgba(232, 184, 75, 0.01)');
      ctx.fillStyle = leftBg;
      ctx.fillRect(0, 0, HALF_W, LOGICAL_H);

      const rightBg = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      rightBg.addColorStop(0, 'rgba(226, 232, 240, 0.08)');
      rightBg.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
      ctx.fillStyle = rightBg;
      ctx.fillRect(HALF_W, 0, HALF_W, LOGICAL_H);

      // Scrolling vertical lane dividers
      const scrollOffset = (sim.elapsed * puzzle.baseFallSpeed * 0.5) % 28;
      ctx.save();
      ctx.setLineDash([10, 18]);
      ctx.lineDashOffset = -scrollOffset;
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i++) {
        ctx.strokeStyle = 'rgba(232, 184, 75, 0.16)';
        ctx.beginPath();
        ctx.moveTo(11 + i * LANE_W, 0);
        ctx.lineTo(11 + i * LANE_W, LOGICAL_H);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
        ctx.beginPath();
        ctx.moveTo(HALF_W + 11 + i * LANE_W, 0);
        ctx.lineTo(HALF_W + 11 + i * LANE_W, LOGICAL_H);
        ctx.stroke();
      }
      ctx.restore();

      // Center Titanium Divider
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(HALF_W, 0);
      ctx.lineTo(HALF_W, LOGICAL_H);
      ctx.stroke();

      // Top lane labels
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(232, 184, 75, 0.85)';
      ctx.textAlign = 'center';
      ctx.fillText('GOLD LANE · A / D', HALF_W / 2, 18);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.fillText('PLATINUM LANE · ◀ / ▶', HALF_W + HALF_W / 2, 18);

      // Draw Falling Obstacle Gates
      for (const ob of sim.obstacles) {
        const isPhase = ob.phaseShift && ob.y > 110;
        const drawGate = (side: 'left' | 'right', lane: number) => {
          const cx = laneCenterX(side, lane);
          const w = LANE_W - 10;
          const h = 16;
          ctx.save();
          ctx.fillStyle = isPhase ? '#FB7185' : side === 'left' ? '#B45309' : '#475569';
          ctx.strokeStyle = isPhase ? '#FDA4AF' : side === 'left' ? '#F7DF9C' : '#E2E8F0';
          ctx.lineWidth = 1.6;
          ctx.shadowBlur = isPhase ? 16 : 8;
          ctx.shadowColor = isPhase ? '#FB7185' : 'rgba(226, 232, 240, 0.35)';
          ctx.beginPath();
          ctx.roundRect(cx - w / 2, ob.y - h / 2, w, h, 5);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        };
        ob.leftBlocked.forEach((l) => drawGate('left', l));
        ob.rightBlocked.forEach((l) => drawGate('right', l));
      }

      // Draw Orbs + Energy Trails
      const drawOrb = (
        trail: Array<{ x: number; y: number }>,
        x: number,
        coreColor: string,
        glowColor: string,
      ) => {
        for (let i = 0; i < trail.length; i++) {
          const pt = trail[i];
          const frac = (i + 1) / trail.length;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y + (trail.length - i) * 2.2, 3 + frac * 6, 0, Math.PI * 2);
          ctx.fillStyle = glowColor.replace('ALPHA', (frac * 0.36).toFixed(2));
          ctx.fill();
        }
        ctx.save();
        ctx.globalAlpha = sim.invulnTimer > 0 && Math.floor(sim.elapsed * 18) % 2 === 0 ? 0.45 : 1;
        ctx.beginPath();
        ctx.arc(x, PLAYER_Y, 12, 0, Math.PI * 2);
        ctx.fillStyle = coreColor;
        ctx.shadowBlur = 18;
        ctx.shadowColor = coreColor;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, PLAYER_Y, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();
      };

      drawOrb(sim.leftTrail, sim.leftX, '#E8B84B', 'rgba(232, 184, 75, ALPHA)');
      drawOrb(sim.rightTrail, sim.rightX, '#E2E8F0', 'rgba(186, 230, 253, ALPHA)');

      // Particles
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 8;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Progress bar along top
      const prog = Math.min(1, sim.elapsed / puzzle.durationSec);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, LOGICAL_W, 4);
      ctx.fillStyle = '#E8B84B';
      ctx.fillRect(0, 0, LOGICAL_W * prog, 4);

      if (sim.status === 'ready') {
        ctx.fillStyle = 'rgba(6, 7, 10, 0.56)';
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.font = '600 14px ui-sans-serif, system-ui';
        ctx.fillStyle = '#F7DF9C';
        ctx.textAlign = 'center';
        ctx.fillText('TAP ANY LANE OR PRESS A / D / ARROWS', LOGICAL_W / 2, LOGICAL_H / 2 - 6);
        ctx.font = '500 11px ui-monospace, monospace';
        ctx.fillStyle = '#CBD5E1';
        ctx.fillText(`Survive ${puzzle.durationSec}s · Crimson gates accelerate mid-drop`, LOGICAL_W / 2, LOGICAL_H / 2 + 16);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle, muted, onSolved, spawnBurst]);

  return (
    <section
      key={`quantum-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Split className="h-4 w-4 astra-text-gold" />
            Quantum Split · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Steer <strong className="astra-text-gold">Gold</strong> (A/D or Left Tap) &amp;{' '}
            <strong>Platinum</strong> (Arrows or Right Tap) simultaneously.
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">Time {timeLeft}s</span>
          <span className={hits > 0 ? 'text-rose-500 font-semibold' : 'astra-text-muted'}>
            Shields {Math.max(0, puzzle.maxHits - hits)}/{puzzle.maxHits}
          </span>
          {hardcore && (
            <span className="text-rose-500 flex items-center gap-1 font-semibold">
              <Flame className="h-3.5 w-3.5" /> HC
            </span>
          )}
          <button
            type="button"
            onClick={() => resetLevel(false)}
            aria-label="Reset Quantum Split"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-[420px] aspect-[420/380] rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointer}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>

        {/* Dual Mobile Thumb Steering Controls */}
        {status !== 'won' && status !== 'failed' && (
          <div className="w-full max-w-[420px] grid grid-cols-2 gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  steerSide('left', -1);
                }}
                className="flex-1 h-11 rounded-xl border border-[#E8B84B]/40 bg-[#E8B84B]/12 astra-text-gold flex items-center justify-center active:scale-95 cursor-pointer"
                aria-label="Gold Orb Left"
              >
                <ChevronLeft className="h-5 w-5" />
                <span className="font-mono text-[11px] font-semibold">A</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  steerSide('left', 1);
                }}
                className="flex-1 h-11 rounded-xl border border-[#E8B84B]/40 bg-[#E8B84B]/12 astra-text-gold flex items-center justify-center active:scale-95 cursor-pointer"
                aria-label="Gold Orb Right"
              >
                <span className="font-mono text-[11px] font-semibold">D</span>
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  steerSide('right', -1);
                }}
                className="flex-1 h-11 rounded-xl border border-black/15 dark:border-white/20 bg-black/[0.04] dark:bg-white/[0.07] astra-text-primary flex items-center justify-center active:scale-95 cursor-pointer"
                aria-label="Platinum Orb Left"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  steerSide('right', 1);
                }}
                className="flex-1 h-11 rounded-xl border border-black/15 dark:border-white/20 bg-black/[0.04] dark:bg-white/[0.07] astra-text-primary flex items-center justify-center active:scale-95 cursor-pointer"
                aria-label="Platinum Orb Right"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Dual-lane integrity breached with {timeLeft}s remaining.
          </span>
          <button
            type="button"
            onClick={() => resetLevel(true)}
            className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
          >
            Retry Level {puzzle.level}
          </button>
        </div>
      )}

      {status === 'won' && (
        <SparkVictoryBanner
          gameName="Quantum Split"
          level={puzzle.level}
          summary={`Survived ${puzzle.durationSec}s across simultaneous dual obstacle lanes with ${hits} hit${hits === 1 ? '' : 's'}${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
