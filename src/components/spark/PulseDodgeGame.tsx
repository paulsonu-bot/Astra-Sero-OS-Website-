import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Radar, RotateCcw } from 'lucide-react';
import { generatePulseDodgeLevel } from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface PulseDodgeGameProps {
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

const LOGICAL = 400;
const PLAYER_R = 11;

export function PulseDodgeGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: PulseDodgeGameProps) {
  const puzzle = useMemo(
    () => generatePulseDodgeLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [status, setStatus] = useState<'ready' | 'playing' | 'won' | 'failed'>('ready');
  const [hits, setHits] = useState(0);
  const [timeLeft, setTimeLeft] = useState(puzzle.durationSec);
  const [shakeTick, setShakeTick] = useState(0);

  const keysRef = useRef<Set<string>>(new Set());
  const simRef = useRef({
    status: 'ready' as 'ready' | 'playing' | 'won' | 'failed',
    elapsed: 0,
    x: 200,
    y: 200,
    targetX: null as number | null,
    targetY: null as number | null,
    trail: [] as Array<{ x: number; y: number }>,
    hits: 0,
    invulnTimer: 0,
    lastSec: puzzle.durationSec,
    particles: [] as Particle[],
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 24) => {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const sp = 1.5 + Math.random() * 4.2;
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

  const resetLevel = useCallback(
    (autoStart = false) => {
      const nextStatus = autoStart ? 'playing' : 'ready';
      simRef.current = {
        status: nextStatus,
        elapsed: 0,
        x: 200,
        y: 200,
        targetX: null,
        targetY: null,
        trail: [],
        hits: 0,
        invulnTimer: 0,
        lastSec: puzzle.durationSec,
        particles: [],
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

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(
          e.code,
        )
      ) {
        e.preventDefault();
        keysRef.current.add(e.code);
        if (simRef.current.status === 'ready') {
          simRef.current.status = 'playing';
          setStatus('playing');
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const moveToPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(20, Math.min(LOGICAL - 20, ((e.clientX - rect.left) / rect.width) * LOGICAL));
    const y = Math.max(20, Math.min(LOGICAL - 20, ((e.clientY - rect.top) / rect.height) * LOGICAL));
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
    sim.targetX = x;
    sim.targetY = y;
  };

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
        sim.elapsed += dt;
        if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);

        // Keyboard movement
        const k = keysRef.current;
        let dx = 0;
        let dy = 0;
        if (k.has('ArrowLeft') || k.has('KeyA')) dx -= 1;
        if (k.has('ArrowRight') || k.has('KeyD')) dx += 1;
        if (k.has('ArrowUp') || k.has('KeyW')) dy -= 1;
        if (k.has('ArrowDown') || k.has('KeyS')) dy += 1;
        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          sim.x = Math.max(20, Math.min(LOGICAL - 20, sim.x + (dx / len) * 265 * dt));
          sim.y = Math.max(20, Math.min(LOGICAL - 20, sim.y + (dy / len) * 265 * dt));
          sim.targetX = null;
          sim.targetY = null;
        } else if (sim.targetX !== null && sim.targetY !== null) {
          sim.x += (sim.targetX - sim.x) * Math.min(1, dt * 16);
          sim.y += (sim.targetY - sim.y) * Math.min(1, dt * 16);
        }

        sim.trail.push({ x: sim.x, y: sim.y });
        if (sim.trail.length > 14) sim.trail.shift();

        // Check active firing hazards
        if (sim.invulnTimer <= 0) {
          for (const h of puzzle.hazards) {
            if (sim.elapsed >= h.fireStartSec && sim.elapsed <= h.fireEndSec) {
              let hit = false;
              if (h.kind === 'H_BEAM') {
                hit = Math.abs(sim.y - h.pos) <= h.thickness / 2 + PLAYER_R - 3;
              } else if (h.kind === 'V_BEAM') {
                hit = Math.abs(sim.x - h.pos) <= h.thickness / 2 + PLAYER_R - 3;
              } else {
                const frac =
                  (sim.elapsed - h.fireStartSec) / Math.max(0.05, h.fireEndSec - h.fireStartSec);
                const curR = h.maxRadius * frac;
                const d = Math.hypot(sim.x - h.cx, sim.y - h.cy);
                hit = Math.abs(d - curR) <= PLAYER_R + 5;
              }
              if (hit) {
                sim.hits += 1;
                sim.invulnTimer = 0.65;
                setHits(sim.hits);
                setShakeTick((t) => t + 1);
                spawnBurst(sim.x, sim.y, '#FB7185', 24);
                playSparkSfx('error', muted);
                if (sim.hits >= puzzle.maxHits) {
                  sim.status = 'failed';
                  setStatus('failed');
                }
                break;
              }
            }
          }
        }

        const rem = Math.max(0, Math.ceil(puzzle.durationSec - sim.elapsed));
        if (rem !== sim.lastSec) {
          sim.lastSec = rem;
          setTimeLeft(rem);
        }

        if (sim.status === 'playing' && sim.elapsed >= puzzle.durationSec) {
          sim.status = 'won';
          setStatus('won');
          setTimeLeft(0);
          spawnBurst(sim.x, sim.y, '#E8B84B', 48);
          playSparkSfx('win', muted);
          onSolved();
        }
      }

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
      if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
        canvas.width = LOGICAL * dpr;
        canvas.height = LOGICAL * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Reflex Arena
      const bg = ctx.createRadialGradient(200, 200, 12, 200, 200, 240);
      bg.addColorStop(0, '#121623');
      bg.addColorStop(1, '#050609');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL, LOGICAL);

      // Arena perimeter grid
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.05)';
      ctx.lineWidth = 1;
      for (let g = 40; g < LOGICAL; g += 40) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, LOGICAL);
        ctx.moveTo(0, g);
        ctx.lineTo(LOGICAL, g);
        ctx.stroke();
      }

      // Render Telegraphs & Firing Beams / Shock Rings
      for (const h of puzzle.hazards) {
        const isWarn = sim.elapsed >= h.warnStartSec && sim.elapsed < h.fireStartSec;
        const isFire = sim.elapsed >= h.fireStartSec && sim.elapsed <= h.fireEndSec;
        if (!isWarn && !isFire) continue;

        ctx.save();
        if (isWarn) {
          const prog =
            (sim.elapsed - h.warnStartSec) / Math.max(0.05, h.fireStartSec - h.warnStartSec);
          ctx.strokeStyle = `rgba(251, 113, 133, ${0.28 + prog * 0.6})`;
          ctx.fillStyle = `rgba(251, 113, 133, ${0.06 + prog * 0.1})`;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([6, 6]);
          if (h.kind === 'H_BEAM') {
            ctx.fillRect(0, h.pos - h.thickness / 2, LOGICAL, h.thickness);
            ctx.strokeRect(0, h.pos - h.thickness / 2, LOGICAL, h.thickness);
          } else if (h.kind === 'V_BEAM') {
            ctx.fillRect(h.pos - h.thickness / 2, 0, h.thickness, LOGICAL);
            ctx.strokeRect(h.pos - h.thickness / 2, 0, h.thickness, LOGICAL);
          } else {
            ctx.beginPath();
            ctx.arc(h.cx, h.cy, h.maxRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else if (isFire) {
          ctx.shadowBlur = 20;
          ctx.shadowColor = '#FB7185';
          if (h.kind === 'H_BEAM') {
            ctx.fillStyle = '#FB7185';
            ctx.fillRect(0, h.pos - h.thickness / 2, LOGICAL, h.thickness);
            ctx.fillStyle = '#FFF1F2';
            ctx.fillRect(0, h.pos - 3, LOGICAL, 6);
          } else if (h.kind === 'V_BEAM') {
            ctx.fillStyle = '#FB7185';
            ctx.fillRect(h.pos - h.thickness / 2, 0, h.thickness, LOGICAL);
            ctx.fillStyle = '#FFF1F2';
            ctx.fillRect(h.pos - 3, 0, 6, LOGICAL);
          } else {
            const frac =
              (sim.elapsed - h.fireStartSec) / Math.max(0.05, h.fireEndSec - h.fireStartSec);
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.arc(h.cx, h.cy, Math.max(4, h.maxRadius * frac), 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Gold Core Trail
      for (let i = 0; i < sim.trail.length; i++) {
        const pt = sim.trail[i];
        const frac = (i + 1) / sim.trail.length;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2 + frac * 7, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(232, 184, 75, ${frac * 0.35})`;
        ctx.fill();
      }

      // Player Metallic Gold Core
      ctx.save();
      ctx.globalAlpha = sim.invulnTimer > 0 && Math.floor(sim.elapsed * 20) % 2 === 0 ? 0.4 : 1;
      ctx.beginPath();
      ctx.arc(sim.x, sim.y, PLAYER_R, 0, Math.PI * 2);
      ctx.fillStyle = '#E8B84B';
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#E8B84B';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sim.x, sim.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF8DC';
      ctx.fill();
      ctx.restore();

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

      // Top survival progress bar
      const prog = Math.min(1, sim.elapsed / puzzle.durationSec);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, 0, LOGICAL, 4);
      ctx.fillStyle = '#E8B84B';
      ctx.fillRect(0, 0, LOGICAL * prog, 4);

      if (sim.status === 'ready') {
        ctx.fillStyle = 'rgba(5, 6, 9, 0.56)';
        ctx.fillRect(0, 0, LOGICAL, LOGICAL);
        ctx.font = '600 14px ui-sans-serif, system-ui';
        ctx.fillStyle = '#F7DF9C';
        ctx.textAlign = 'center';
        ctx.fillText('DRAG OR USE WASD / ARROWS TO BEGIN', LOGICAL / 2, LOGICAL / 2 - 6);
        ctx.font = '500 11px ui-monospace, monospace';
        ctx.fillStyle = '#CBD5E1';
        ctx.fillText(
          `Dodge telegraphed beams & shock rings for ${puzzle.durationSec}s`,
          LOGICAL / 2,
          LOGICAL / 2 + 16,
        );
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle, muted, onSolved, spawnBurst]);

  return (
    <section
      key={`pulsedodge-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Radar className="h-4 w-4 astra-text-gold" />
            Pulse Dodge · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Drag/touch or steer (WASD/Arrows) your{' '}
            <strong className="astra-text-gold">Gold Core</strong> clear of dashed Crimson telegraphs ({puzzle.telegraphSec}s warning).
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">Survive {timeLeft}s</span>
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
            aria-label="Reset Pulse Dodge"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center">
        <div className="relative w-full max-w-[390px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#050609] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerDown={moveToPointer}
            onPointerMove={(e) => {
              if (e.buttons === 1 || e.pointerType === 'touch') moveToPointer(e);
            }}
            className="w-full h-full block cursor-crosshair touch-none select-none"
          />
        </div>
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Gold Core struck with {timeLeft}s left in the pulse wave.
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
          gameName="Pulse Dodge"
          level={puzzle.level}
          summary={`Evaded ${puzzle.hazards.length} telegraphed laser & shockwave hazards for ${puzzle.durationSec}s with ${hits} hit${hits === 1 ? '' : 's'}${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
