import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Disc3, Lightbulb, Rocket, RotateCcw } from 'lucide-react';
import {
  generateVortexEscapeLevel,
  simulateVortexTrajectory,
} from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface VortexEscapeGameProps {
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

const LOGICAL = 420;

export function VortexEscapeGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: VortexEscapeGameProps) {
  const puzzle = useMemo(
    () => generateVortexEscapeLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [angleDeg, setAngleDeg] = useState(0);
  const [power, setPower] = useState(175);
  const [shotsUsed, setShotsUsed] = useState(0);
  const [status, setStatus] = useState<'aiming' | 'flying' | 'won' | 'failed'>('aiming');
  const [failReason, setFailReason] = useState('');
  const [showVectorHint, setShowVectorHint] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);

  const flightRef = useRef({
    points: [] as Array<{ x: number; y: number }>,
    outcome: 'ESCAPED' as 'WORMHOLE' | 'SUCKED_IN' | 'ESCAPED',
    progress: 0,
    active: false,
    elapsed: 0,
    angleDeg: 0,
    power: 175,
    showVectorHint: false,
    particles: [] as Particle[],
  });

  useEffect(() => {
    flightRef.current.angleDeg = angleDeg;
    flightRef.current.power = power;
    flightRef.current.showVectorHint = showVectorHint;
  }, [angleDeg, power, showVectorHint]);

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 28) => {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const sp = 1.6 + Math.random() * 4.5;
      flightRef.current.particles.push({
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
    setAngleDeg(0);
    setPower(175);
    setShotsUsed(0);
    setStatus('aiming');
    setFailReason('');
    setShowVectorHint(false);
    flightRef.current.points = [];
    flightRef.current.active = false;
    flightRef.current.progress = 0;
    flightRef.current.particles = [];
  }, []);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  const launchProbe = useCallback(() => {
    if (status !== 'aiming') return;
    const sim = simulateVortexTrajectory(puzzle, angleDeg, power);
    flightRef.current.points = sim.points;
    flightRef.current.outcome = sim.outcome;
    flightRef.current.progress = 1;
    flightRef.current.active = true;
    setStatus('flying');
    setShotsUsed((s) => s + 1);
    playSparkSfx('laser', muted);
  }, [status, puzzle, angleDeg, power, muted]);

  const handleCanvasAim = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (status !== 'aiming') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL;
    const dx = x - puzzle.launcher.x;
    const dy = y - puzzle.launcher.y;
    if (Math.hypot(dx, dy) < 12) return;
    const deg = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 2) / 2;
    const clampedDeg = Math.max(-75, Math.min(75, deg));
    const dist = Math.hypot(dx, dy);
    const nextPower = Math.max(115, Math.min(250, Math.round(dist * 1.15)));
    setAngleDeg(clampedDeg);
    setPower(nextPower);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (status === 'failed') resetLevel();
        else launchProbe();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, launchProbe, resetLevel]);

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
      const fl = flightRef.current;
      fl.elapsed += dt;

      if (fl.active) {
        fl.progress += dt * 115;
        if (fl.progress >= fl.points.length) {
          fl.active = false;
          const endPt = fl.points[fl.points.length - 1] ?? puzzle.launcher;
          if (fl.outcome === 'WORMHOLE') {
            setStatus('won');
            spawnBurst(puzzle.wormhole.x, puzzle.wormhole.y, '#F7DF9C', 52);
            playSparkSfx('win', muted);
            onSolved();
          } else {
            spawnBurst(endPt.x, endPt.y, '#FB7185', 24);
            setShakeTick((t) => t + 1);
            playSparkSfx('error', muted);
            setShotsUsed((curShots) => {
              if (curShots >= puzzle.maxShots) {
                setStatus('failed');
                setFailReason(
                  fl.outcome === 'SUCKED_IN'
                    ? 'Probe collapsed into a dark gravity well event horizon.'
                    : 'Probe drifted past chamber bounds. Out of launches.',
                );
              } else {
                setStatus('aiming');
              }
              return curShots;
            });
          }
        }
      }

      for (let i = fl.particles.length - 1; i >= 0; i--) {
        const p = fl.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life -= dt * 1.7;
        if (p.life <= 0) fl.particles.splice(i, 1);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
        canvas.width = LOGICAL * dpr;
        canvas.height = LOGICAL * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep Space Obsidian Backdrop
      const bg = ctx.createRadialGradient(210, 210, 14, 210, 210, 260);
      bg.addColorStop(0, '#101524');
      bg.addColorStop(1, '#050609');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL, LOGICAL);

      // Faint Starfield Dots
      ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
      for (let s = 0; s < 24; s++) {
        const sx = ((s * 97 + puzzle.level * 29) % 396) + 12;
        const sy = ((s * 131 + puzzle.level * 53) % 396) + 12;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }

      // Draw Dark Gravity Wells with Swirling Accretion Disks
      for (const w of puzzle.wells) {
        const pullGrad = ctx.createRadialGradient(w.x, w.y, w.horizonR, w.x, w.y, w.horizonR * 3.4);
        pullGrad.addColorStop(0, 'rgba(139, 92, 246, 0.34)');
        pullGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.08)');
        pullGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = pullGrad;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.horizonR * 3.4, 0, Math.PI * 2);
        ctx.fill();

        // Rotating accretion rings
        ctx.save();
        ctx.translate(w.x, w.y);
        ctx.rotate(fl.elapsed * 1.4);
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, w.horizonR + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Event Horizon Core
        ctx.save();
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.horizonR, 0, Math.PI * 2);
        ctx.fillStyle = '#030407';
        ctx.strokeStyle = '#C084FC';
        ctx.lineWidth = 2.2;
        ctx.shadowBlur = 16;
        ctx.shadowColor = 'rgba(192, 132, 252, 0.7)';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Draw Glowing Golden Astra Wormhole
      const whPulse = puzzle.wormhole.r + Math.sin(fl.elapsed * 4.5) * 2.2;
      ctx.save();
      const whGrad = ctx.createRadialGradient(
        puzzle.wormhole.x,
        puzzle.wormhole.y,
        2,
        puzzle.wormhole.x,
        puzzle.wormhole.y,
        whPulse * 1.7,
      );
      whGrad.addColorStop(0, '#FFF8DC');
      whGrad.addColorStop(0.5, '#E8B84B');
      whGrad.addColorStop(1, 'rgba(232, 184, 75, 0)');
      ctx.fillStyle = whGrad;
      ctx.beginPath();
      ctx.arc(puzzle.wormhole.x, puzzle.wormhole.y, whPulse * 1.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#F7DF9C';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(puzzle.wormhole.x, puzzle.wormhole.y, puzzle.wormhole.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Short Predictive Preview Arc while aiming (first 26 steps so player still feels gravity pull)
      if (!fl.active) {
        const preview = simulateVortexTrajectory(puzzle, fl.angleDeg, fl.power);
        const previewCount = hardcore ? 16 : 32;
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(232, 184, 75, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < Math.min(previewCount, preview.points.length); i++) {
          const pt = preview.points[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();

        if (fl.showVectorHint) {
          const hRad = (puzzle.solutionAngleDeg * Math.PI) / 180;
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(puzzle.launcher.x, puzzle.launcher.y);
          ctx.lineTo(
            puzzle.launcher.x + Math.cos(hRad) * 90,
            puzzle.launcher.y + Math.sin(hRad) * 90,
          );
          ctx.stroke();
          ctx.restore();
        }
      }

      // Active / Previous Curved Probe Trail
      if (fl.points.length > 1) {
        const limit = fl.active
          ? Math.min(fl.points.length, Math.floor(fl.progress))
          : fl.points.length;
        ctx.save();
        ctx.strokeStyle = '#E8B84B';
        ctx.lineWidth = 2.4;
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#E8B84B';
        ctx.beginPath();
        for (let i = 0; i < limit; i++) {
          const pt = fl.points[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        const head = fl.points[Math.max(0, limit - 1)];
        if (head && fl.active) {
          ctx.beginPath();
          ctx.arc(head.x, head.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#FFF8DC';
          ctx.fill();
        }
        ctx.restore();
      }

      // Titanium Launcher Pad
      ctx.save();
      ctx.beginPath();
      ctx.arc(puzzle.launcher.x, puzzle.launcher.y, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#181E2E';
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2.2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Particles
      for (const p of fl.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle, hardcore, muted, onSolved, spawnBurst]);

  return (
    <section
      key={`vortex-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Disc3 className="h-4 w-4 astra-text-gold" />
            Vortex Escape · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Slingshot the titanium probe around{' '}
            <strong className="text-violet-500 dark:text-violet-300">Gravity Wells</strong> into the{' '}
            <strong className="astra-text-gold">Golden Wormhole</strong>. Tap/drag canvas or fine-tune sliders.
          </p>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Launches {shotsUsed}/{puzzle.maxShots}
          </span>
          {status === 'aiming' && (
            <button
              type="button"
              onClick={() => setShowVectorHint((v) => !v)}
              className="h-8 px-2.5 rounded-lg border border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 flex items-center gap-1 cursor-pointer"
              title="Toggle optimal launch vector hint"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Vector</span>
            </button>
          )}
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Vortex Escape"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-[400px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#050609] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasAim}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleCanvasAim(e);
            }}
            className="w-full h-full block cursor-crosshair touch-none select-none"
          />
        </div>

        {status !== 'won' && status !== 'failed' && (
          <div className="w-full max-w-[400px] space-y-2.5">
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <label className="space-y-1">
                <div className="flex justify-between astra-text-secondary">
                  <span>Angle</span>
                  <span className="astra-text-gold">{angleDeg.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min={-75}
                  max={75}
                  step={0.5}
                  value={angleDeg}
                  onChange={(e) => setAngleDeg(Number(e.target.value))}
                  className="w-full accent-[#E8B84B] cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between astra-text-secondary">
                  <span>Thrust</span>
                  <span className="astra-text-gold">{power}</span>
                </div>
                <input
                  type="range"
                  min={115}
                  max={250}
                  step={1}
                  value={power}
                  onChange={(e) => setPower(Number(e.target.value))}
                  className="w-full accent-[#E8B84B] cursor-pointer"
                />
              </label>
            </div>
            {showVectorHint && (
              <div className="text-center font-mono text-[11px] text-sky-600 dark:text-sky-300">
                Telemetry Hint · Angle ≈ {puzzle.solutionAngleDeg}° · Thrust ≈ {puzzle.solutionPower}
              </div>
            )}
            <div className="flex justify-center">
              <button
                type="button"
                disabled={status !== 'aiming'}
                onClick={launchProbe}
                className="btn-metallic-gold h-11 px-7 rounded-xl text-xs sm:text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Rocket className="h-4 w-4" />
                Launch Probe (Space)
              </button>
            </div>
          </div>
        )}
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">{failReason}</span>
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
          gameName="Vortex Escape"
          level={puzzle.level}
          summary={`Slingshotted past ${puzzle.wells.length} gravity well${puzzle.wells.length > 1 ? 's' : ''} into the Astra Wormhole in ${shotsUsed} launch${shotsUsed === 1 ? '' : 'es'}${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
