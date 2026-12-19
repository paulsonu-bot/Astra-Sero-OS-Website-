import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, Network, RotateCcw } from 'lucide-react';
import { generateNodeHackLevel, toggleHackNode } from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface NodeHackGameProps {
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

export function NodeHackGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: NodeHackGameProps) {
  const puzzle = useMemo(
    () => generateNodeHackLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [unlocked, setUnlocked] = useState<boolean[]>(puzzle.initialUnlocked);
  const [clicks, setClicks] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [shakeTick, setShakeTick] = useState(0);
  const [hintNodeId, setHintNodeId] = useState<number | null>(null);

  const stateRef = useRef({
    unlocked: puzzle.initialUnlocked,
    hoverId: -1,
    hintNodeId: null as number | null,
    particles: [] as Particle[],
    elapsed: 0,
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 18) => {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const sp = 1.4 + Math.random() * 3.8;
      stateRef.current.particles.push({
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
    setUnlocked(puzzle.initialUnlocked);
    setClicks(0);
    setStatus('playing');
    setHintNodeId(null);
    stateRef.current.unlocked = puzzle.initialUnlocked;
    stateRef.current.hintNodeId = null;
    stateRef.current.particles = [];
  }, [puzzle]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  useEffect(() => {
    stateRef.current.unlocked = unlocked;
  }, [unlocked]);

  useEffect(() => {
    stateRef.current.hintNodeId = hintNodeId;
  }, [hintNodeId]);

  const handleNodeTap = useCallback(
    (nodeId: number) => {
      if (status !== 'playing') return;
      const node = puzzle.nodes[nodeId];
      if (!node) return;

      const next = toggleHackNode(puzzle.nodes, unlocked, nodeId);
      const nextClicks = clicks + 1;
      setUnlocked(next);
      setClicks(nextClicks);
      setHintNodeId(null);
      spawnBurst(node.x, node.y, next[nodeId] ? '#E8B84B' : '#38BDF8', 14);

      if (next.every(Boolean)) {
        setStatus('won');
        spawnBurst(200, 200, '#F7DF9C', 48);
        playSparkSfx('win', muted);
        onSolved();
      } else if (nextClicks >= puzzle.maxClicks) {
        setStatus('failed');
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      } else {
        playSparkSfx('lock', muted);
      }
    },
    [status, puzzle, unlocked, clicks, muted, onSolved, spawnBurst],
  );

  const findNodeAt = (clientX: number, clientY: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * LOGICAL;
    const y = ((clientY - rect.top) / rect.height) * LOGICAL;
    for (const n of puzzle.nodes) {
      if (Math.hypot(x - n.x, y - n.y) <= 28) return n.id;
    }
    return -1;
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
      const st = stateRef.current;
      st.elapsed += dt;

      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt * 1.9;
        if (p.life <= 0) st.particles.splice(i, 1);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
        canvas.width = LOGICAL * dpr;
        canvas.height = LOGICAL * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian Cyber Matrix Backdrop
      const bg = ctx.createRadialGradient(200, 200, 14, 200, 200, 230);
      bg.addColorStop(0, '#121826');
      bg.addColorStop(1, '#06070A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL, LOGICAL);

      // Draw Network Edges + Flowing Data Pulses
      for (const n of puzzle.nodes) {
        for (const nbId of n.neighbors) {
          if (nbId < n.id) continue;
          const nb = puzzle.nodes[nbId];
          const bothGold = st.unlocked[n.id] && st.unlocked[nbId];
          const hovered = st.hoverId === n.id || st.hoverId === nbId;

          ctx.strokeStyle = bothGold
            ? 'rgba(232, 184, 75, 0.72)'
            : hovered
              ? 'rgba(56, 189, 248, 0.65)'
              : 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = bothGold ? 2.6 : hovered ? 2.2 : 1.5;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(nb.x, nb.y);
          ctx.stroke();

          // Traveling pulse packet
          const pulseT = (st.elapsed * 0.65 + (n.id * 0.23 + nbId * 0.17)) % 1;
          const px = n.x + (nb.x - n.x) * pulseT;
          const py = n.y + (nb.y - n.y) * pulseT;
          ctx.beginPath();
          ctx.arc(px, py, bothGold ? 2.6 : 1.8, 0, Math.PI * 2);
          ctx.fillStyle = bothGold ? '#F7DF9C' : 'rgba(148, 163, 184, 0.55)';
          ctx.fill();
        }
      }

      // Draw Cyber Server Nodes
      for (const n of puzzle.nodes) {
        const isGold = st.unlocked[n.id];
        const isHovered = st.hoverId === n.id;
        const isHint = st.hintNodeId === n.id;

        ctx.save();
        if (isHint) {
          const ringR = 26 + Math.sin(st.elapsed * 7) * 3.5;
          ctx.beginPath();
          ctx.arc(n.x, n.y, ringR, 0, Math.PI * 2);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, isHovered ? 22 : 19, 0, Math.PI * 2);
        ctx.fillStyle = isGold ? '#E8B84B' : '#141925';
        ctx.strokeStyle = isGold ? '#FFF3C4' : isHovered ? '#38BDF8' : '#FB7185';
        ctx.lineWidth = isHovered ? 3 : 2.2;
        ctx.shadowBlur = isGold ? 18 : 10;
        ctx.shadowColor = isGold ? '#E8B84B' : 'rgba(251, 113, 133, 0.5)';
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isGold ? '#06070A' : '#FDA4AF';
        ctx.fillText(isGold ? 'ON' : `N${n.id + 1}`, n.x, n.y);
        ctx.restore();
      }

      // Particles
      for (const p of st.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle]);

  const unlockedCount = unlocked.filter(Boolean).length;

  return (
    <section
      key={`nodehack-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Network className="h-4 w-4 astra-text-gold" />
            Node Hack · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Click any server node to flip its polarity and all connected neighbors. Turn every node{' '}
            <strong className="astra-text-gold">Metallic Gold</strong>.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Gold {unlockedCount}/{puzzle.nodes.length}
          </span>
          <span className="astra-text-muted">
            Clicks {clicks}/{puzzle.maxClicks} (Par {puzzle.parClicks})
          </span>
          {status === 'playing' && clicks === 0 && (
            <button
              type="button"
              onClick={() => setHintNodeId(puzzle.solutionClicks[0] ?? null)}
              className="h-8 px-2.5 rounded-lg border border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 flex items-center gap-1 cursor-pointer"
              title="Highlight one optimal opening node"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Hint</span>
            </button>
          )}
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Node Hack"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center">
        <div className="relative w-full max-w-[380px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerMove={(e) => {
              stateRef.current.hoverId = findNodeAt(e.clientX, e.clientY);
            }}
            onPointerLeave={() => {
              stateRef.current.hoverId = -1;
            }}
            onPointerDown={(e) => {
              const id = findNodeAt(e.clientX, e.clientY);
              if (id >= 0) handleNodeTap(id);
            }}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Intrusion click budget ({puzzle.maxClicks}) exhausted. Reset to re-sync the network!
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
          gameName="Node Hack"
          level={puzzle.level}
          summary={`Unlocked all ${puzzle.nodes.length} neural nodes in ${clicks} clicks (Par ${puzzle.parClicks})${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
