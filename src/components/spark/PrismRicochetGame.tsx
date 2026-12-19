import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, RotateCcw, Sparkles } from 'lucide-react';
import {
  generatePrismRicochetLevel,
  getMovingShieldSegment,
  tracePrismLaser,
  type LaserSegment,
} from '../../lib/sparkCanvasEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface PrismRicochetGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

interface ShardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export function PrismRicochetGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: PrismRicochetGameProps) {
  const puzzle = useMemo(
    () => generatePrismRicochetLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [aimDeg, setAimDeg] = useState(-90);
  const [shotsUsed, setShotsUsed] = useState(0);
  const [destroyedIds, setDestroyedIds] = useState<string[]>([]);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [shakeTick, setShakeTick] = useState(0);
  const [feedback, setFeedback] = useState('Drag anywhere in the chamber to aim, then Fire Laser.');

  const simRef = useRef({
    aimDeg: -90,
    elapsed: 0,
    dragging: false,
    destroyedSet: new Set<string>(),
    activeBeam: null as { segments: LaserSegment[]; alpha: number } | null,
    particles: [] as ShardParticle[],
    shotsUsed: 0,
    status: 'playing' as 'playing' | 'won' | 'failed',
  });

  const resetLevel = useCallback(() => {
    simRef.current = {
      aimDeg: -90,
      elapsed: 0,
      dragging: false,
      destroyedSet: new Set(),
      activeBeam: null,
      particles: [],
      shotsUsed: 0,
      status: 'playing',
    };
    setAimDeg(-90);
    setShotsUsed(0);
    setDestroyedIds([]);
    setStatus('playing');
    setFeedback('Drag inside the obsidian chamber or use Left/Right arrows, then Fire Laser.');
  }, []);

  useEffect(() => {
    resetLevel();
  }, [puzzle, resetLevel]);

  const spawnShards = useCallback((x: number, y: number, color: string, count = 20) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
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

  const updateAimFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const lx = ((clientX - rect.left) / rect.width) * puzzle.width;
      const ly = ((clientY - rect.top) / rect.height) * puzzle.height;
      const rawDeg = (Math.atan2(ly - puzzle.emitter.y, lx - puzzle.emitter.x) * 180) / Math.PI;
      const clamped = Math.max(-168, Math.min(-12, rawDeg));
      simRef.current.aimDeg = clamped;
      setAimDeg(Math.round(clamped * 2) / 2);
    },
    [puzzle],
  );

  const fireLaser = useCallback(() => {
    const sim = simRef.current;
    if (sim.status !== 'playing') return;

    const trace = tracePrismLaser(puzzle, sim.aimDeg, sim.elapsed, sim.destroyedSet);
    sim.activeBeam = { segments: trace.segments, alpha: 1 };
    sim.shotsUsed += 1;
    setShotsUsed(sim.shotsUsed);
    playSparkSfx('laser', muted);

    if (trace.hitCrystalIds.length > 0) {
      for (const cid of trace.hitCrystalIds) {
        sim.destroyedSet.add(cid);
        const cry = puzzle.crystals.find((c) => c.id === cid);
        if (cry) spawnShards(cry.x, cry.y, '#38BDF8', 24);
      }
      playSparkSfx('shatter', muted);
      setDestroyedIds(Array.from(sim.destroyedSet));
    }

    if (sim.destroyedSet.size >= puzzle.crystals.length) {
      sim.status = 'won';
      setStatus('won');
      spawnShards(puzzle.width / 2, puzzle.height / 2, '#E8B84B', 42);
      playSparkSfx('win', muted);
      setFeedback(`All ${puzzle.crystals.length} crystals shattered across ${trace.bounces} bounce${trace.bounces === 1 ? '' : 's'}!`);
      onSolved();
      return;
    }

    if (trace.blockedByShield) {
      setShakeTick((t) => t + 1);
      setFeedback('Beam absorbed by moving titanium shield — time the gap!');
    } else if (trace.hitCrystalIds.length === 0) {
      setShakeTick((t) => t + 1);
      setFeedback('Beam missed targets. Adjust ricochet angle.');
    } else {
      setFeedback(
        `Shattered ${trace.hitCrystalIds.length} crystal${trace.hitCrystalIds.length > 1 ? 's' : ''}! ${puzzle.crystals.length - sim.destroyedSet.size} remaining.`,
      );
    }

    if (sim.shotsUsed >= puzzle.maxShots) {
      sim.status = 'failed';
      setStatus('failed');
      setShakeTick((t) => t + 1);
      playSparkSfx('error', muted);
    }
  }, [puzzle, muted, onSolved, spawnShards]);

  // Keyboard precision aiming + Space to fire
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        const next = Math.max(-168, simRef.current.aimDeg - (e.shiftKey ? 0.5 : 2));
        simRef.current.aimDeg = next;
        setAimDeg(Math.round(next * 2) / 2);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        const next = Math.min(-12, simRef.current.aimDeg + (e.shiftKey ? 0.5 : 2));
        simRef.current.aimDeg = next;
        setAimDeg(Math.round(next * 2) / 2);
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (simRef.current.status === 'failed') resetLevel();
        else fireLaser();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fireLaser, resetLevel]);

  // 60fps Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const render = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const sim = simRef.current;
      sim.elapsed += dt;

      if (sim.activeBeam) {
        sim.activeBeam.alpha = Math.max(0, sim.activeBeam.alpha - dt * 1.15);
        if (sim.activeBeam.alpha <= 0.01) sim.activeBeam = null;
      }

      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt * 1.6;
        if (p.life <= 0) sim.particles.splice(i, 1);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== puzzle.width * dpr || canvas.height !== puzzle.height * dpr) {
        canvas.width = puzzle.width * dpr;
        canvas.height = puzzle.height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Chamber
      ctx.fillStyle = '#06070A';
      ctx.fillRect(0, 0, puzzle.width, puzzle.height);

      // Subtle Grid Lines
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.04)';
      ctx.lineWidth = 1;
      for (let g = 42; g < puzzle.width; g += 42) {
        ctx.beginPath();
        ctx.moveTo(g, 22);
        ctx.lineTo(g, puzzle.height - 22);
        ctx.moveTo(22, g);
        ctx.lineTo(puzzle.width - 22, g);
        ctx.stroke();
      }

      // Neon-Platinum Reflective Chamber Walls
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 22, puzzle.width - 44, puzzle.height - 44);

      // Short Tactical Aim Sightline
      if (sim.status === 'playing') {
        const rad = (sim.aimDeg * Math.PI) / 180;
        const sx = puzzle.emitter.x + Math.cos(rad) * puzzle.sightlineLength;
        const sy = puzzle.emitter.y + Math.sin(rad) * puzzle.sightlineLength;
        ctx.save();
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = 'rgba(232, 184, 75, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(puzzle.emitter.x, puzzle.emitter.y);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.restore();
      }

      // Mirrors & Glass Prisms
      for (const m of puzzle.mirrors) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(m.x1, m.y1);
        ctx.lineTo(m.x2, m.y2);
        if (m.kind === 'PRISM') {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 5;
          ctx.shadowBlur = 14;
          ctx.shadowColor = '#38BDF8';
        } else {
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 4.5;
          ctx.shadowBlur = 10;
          ctx.shadowColor = 'rgba(226, 232, 240, 0.55)';
        }
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      // Moving Titanium Shield
      if (puzzle.movingShield) {
        const seg = getMovingShieldSegment(puzzle.movingShield, sim.elapsed);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 12;
        ctx.shadowColor = 'rgba(251, 113, 133, 0.7)';
        ctx.stroke();
        ctx.restore();
      }

      // Target Crystals
      for (const c of puzzle.crystals) {
        if (sim.destroyedSet.has(c.id)) continue;
        const pulse = 1 + Math.sin(sim.elapsed * 4 + c.x) * 0.08;
        const r = c.radius * pulse;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(sim.elapsed * 0.6);
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.82, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.82, 0);
        ctx.closePath();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 2;
        ctx.shadowBlur = 14;
        ctx.shadowColor = '#38BDF8';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Active Fired Laser Beams (Metallic Gold + Refracted Cyan)
      if (sim.activeBeam) {
        for (const seg of sim.activeBeam.segments) {
          const hex = seg.color === 'CYAN' ? '#38BDF8' : '#E8B84B';
          ctx.save();
          ctx.globalAlpha = sim.activeBeam.alpha;
          ctx.beginPath();
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
          ctx.strokeStyle = hex;
          ctx.lineWidth = 3.8;
          ctx.shadowBlur = 18;
          ctx.shadowColor = hex;
          ctx.stroke();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Emitter Turret
      ctx.save();
      const rad = (sim.aimDeg * Math.PI) / 180;
      ctx.translate(puzzle.emitter.x, puzzle.emitter.y);
      ctx.rotate(rad);
      ctx.fillStyle = '#E8B84B';
      ctx.fillRect(0, -3.5, 18, 7);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(puzzle.emitter.x, puzzle.emitter.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#141823';
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2.2;
      ctx.shadowBlur = 12;
      ctx.shadowColor = 'rgba(232, 184, 75, 0.6)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Shatter Particles
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 8;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle]);

  return (
    <section
      key={`prism-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Sparkles className="h-4 w-4 astra-text-gold" />
            Prism Ricochet · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Aim off platinum mirrors &amp; cyan prisms to shatter all{' '}
            <strong className="astra-text-gold">{puzzle.crystals.length} crystals</strong>.
            {puzzle.movingShield ? ' Time your shot past the Crimson shield!' : ''}
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Crystals {destroyedIds.length}/{puzzle.crystals.length}
          </span>
          <span className="astra-text-muted">
            Shots {puzzle.maxShots - shotsUsed}/{puzzle.maxShots}
          </span>
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Prism Ricochet level"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono astra-text-muted">
        <span>{feedback}</span>
        <span className="astra-text-gold tabular-nums">Angle: {Math.round(aimDeg + 180)}°</span>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-[400px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(56,189,248,0.08)]">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              simRef.current.dragging = true;
              updateAimFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!simRef.current.dragging && e.buttons === 0) return;
              updateAimFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              simRef.current.dragging = false;
            }}
            className="w-full h-full block cursor-crosshair touch-none select-none"
          />
        </div>

        {status === 'playing' && (
          <div className="w-full max-w-[400px] flex flex-wrap items-center justify-between gap-2">
            <input
              type="range"
              min={-168}
              max={-12}
              step={0.5}
              value={aimDeg}
              onChange={(e) => {
                const v = Number(e.target.value);
                simRef.current.aimDeg = v;
                setAimDeg(v);
              }}
              aria-label="Fine laser aim angle"
              className="flex-1 min-w-[160px] accent-[#E8B84B] cursor-pointer"
            />
            <button
              type="button"
              onClick={fireLaser}
              className="btn-metallic-gold h-10 px-5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Crosshair className="h-4 w-4" />
              Fire Laser (Space)
            </button>
          </div>
        )}
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Out of laser charges with {puzzle.crystals.length - destroyedIds.length} crystal(s) intact.
          </div>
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
          gameName="Prism Ricochet"
          level={puzzle.level}
          summary={`Shattered all ${puzzle.crystals.length} crystals in ${shotsUsed} shot${shotsUsed === 1 ? '' : 's'}${hardcore ? ' (Commander Hardcore)' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
