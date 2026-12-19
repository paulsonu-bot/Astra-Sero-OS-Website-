import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Binary, RotateCcw } from 'lucide-react';
import {
  evaluateLogicCircuit,
  generateLogicGateLevel,
} from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface LogicGateGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const LOGICAL_W = 440;
const LOGICAL_H = 320;

export function LogicGateGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: LogicGateGameProps) {
  const puzzle = useMemo(
    () => generateLogicGateLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [inputs, setInputs] = useState<boolean[]>(() =>
    Array.from({ length: puzzle.inputCount }, () => false),
  );
  const [toggles, setToggles] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [shakeTick, setShakeTick] = useState(0);

  const evalResult = useMemo(
    () => evaluateLogicCircuit(puzzle, inputs),
    [puzzle, inputs],
  );

  // Precompute deterministic layout positions for inputs, layer-1 gates, layer-2 output gates
  const layout = useMemo(() => {
    const pos: Record<string, { x: number; y: number }> = {};
    const spreadY = (count: number, idx: number) =>
      ((idx + 1) / (count + 1)) * (LOGICAL_H - 36) + 18;

    for (let i = 0; i < puzzle.inputCount; i++) {
      pos[`IN_${i}`] = { x: 54, y: spreadY(puzzle.inputCount, i) };
    }
    const l1 = puzzle.gates.filter((g) => g.layer === 1);
    l1.forEach((g, idx) => {
      pos[g.id] = { x: 196, y: spreadY(l1.length, idx) };
    });
    const l2 = puzzle.gates.filter((g) => g.layer === 2);
    l2.forEach((g, idx) => {
      pos[g.id] = { x: 348, y: spreadY(l2.length, idx) };
    });
    return pos;
  }, [puzzle]);

  const drawStateRef = useRef({
    values: evalResult.values,
    elapsed: 0,
  });

  useEffect(() => {
    drawStateRef.current.values = evalResult.values;
  }, [evalResult.values]);

  const resetLevel = useCallback(() => {
    setInputs(Array.from({ length: puzzle.inputCount }, () => false));
    setToggles(0);
    setStatus('playing');
  }, [puzzle.inputCount]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  const toggleSwitch = useCallback(
    (idx: number) => {
      if (status !== 'playing') return;
      const nextInputs = inputs.map((v, i) => (i === idx ? !v : v));
      const nextToggles = toggles + 1;
      const res = evaluateLogicCircuit(puzzle, nextInputs);
      setInputs(nextInputs);
      setToggles(nextToggles);

      if (res.allSolved) {
        setStatus('won');
        playSparkSfx('win', muted);
        onSolved();
      } else if (puzzle.maxToggles !== null && nextToggles >= puzzle.maxToggles) {
        setStatus('failed');
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      } else {
        playSparkSfx('lock', muted);
      }
    },
    [status, inputs, toggles, puzzle, muted, onSolved],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const num = Number(e.key);
      if (num >= 1 && num <= puzzle.inputCount) {
        e.preventDefault();
        toggleSwitch(num - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [puzzle.inputCount, toggleSwitch]);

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
      const st = drawStateRef.current;
      st.elapsed += dt;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
        canvas.width = LOGICAL_W * dpr;
        canvas.height = LOGICAL_H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Velvet Obsidian PCB Backdrop
      ctx.fillStyle = '#06070A';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle circuit grid
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.04)';
      ctx.lineWidth = 1;
      for (let gx = 20; gx < LOGICAL_W; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, LOGICAL_H);
        ctx.stroke();
      }
      for (let gy = 20; gy < LOGICAL_H; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(LOGICAL_W, gy);
        ctx.stroke();
      }

      // Draw Wires + Animated Energy Pulses
      for (const gate of puzzle.gates) {
        const dst = layout[gate.id];
        if (!dst) continue;
        gate.inputs.forEach((srcId, iIdx) => {
          const src = layout[srcId];
          if (!src) return;
          const active = Boolean(st.values[srcId]);
          const yOff = gate.inputs.length === 1 ? 0 : iIdx === 0 ? -9 : 9;
          const x1 = src.x + 26;
          const y1 = src.y;
          const x2 = dst.x - 32;
          const y2 = dst.y + yOff;
          const midX = (x1 + x2) / 2;

          ctx.save();
          ctx.strokeStyle = active ? '#E8B84B' : 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = active ? 2.6 : 1.6;
          ctx.shadowBlur = active ? 10 : 0;
          ctx.shadowColor = '#E8B84B';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.bezierCurveTo(midX, y1, midX, y2, x2, y2);
          ctx.stroke();

          if (active) {
            const t = (st.elapsed * 0.9 + iIdx * 0.35) % 1;
            const omt = 1 - t;
            const px =
              omt * omt * omt * x1 +
              3 * omt * omt * t * midX +
              3 * omt * t * t * midX +
              t * t * t * x2;
            const py =
              omt * omt * omt * y1 +
              3 * omt * omt * t * y1 +
              3 * omt * t * t * y2 +
              t * t * t * y2;
            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fillStyle = '#FFF6D6';
            ctx.fill();
          }
          ctx.restore();
        });
      }

      // Draw Input Switches (Interactive)
      for (let i = 0; i < puzzle.inputCount; i++) {
        const id = `IN_${i}`;
        const pt = layout[id];
        const on = Boolean(st.values[id]);
        ctx.save();
        ctx.fillStyle = on ? '#E8B84B' : '#141925';
        ctx.strokeStyle = on ? '#FFF6D6' : 'rgba(226, 232, 240, 0.35)';
        ctx.lineWidth = 2;
        ctx.shadowBlur = on ? 14 : 0;
        ctx.shadowColor = '#E8B84B';
        ctx.beginPath();
        ctx.roundRect(pt.x - 24, pt.y - 16, 48, 32, 8);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = on ? '#06070A' : '#CBD5E1';
        ctx.fillText(`S${i + 1}:${on ? '1' : '0'}`, pt.x, pt.y);
        ctx.restore();
      }

      // Draw Logic Gates + Output Cores
      for (const gate of puzzle.gates) {
        const pt = layout[gate.id];
        const out = Boolean(st.values[gate.id]);
        const isOutput = gate.layer === 2;

        ctx.save();
        ctx.fillStyle = out ? (isOutput ? '#064E3B' : '#2E2411') : '#121622';
        ctx.strokeStyle = out ? (isOutput ? '#34D399' : '#E8B84B') : 'rgba(148, 163, 184, 0.38)';
        ctx.lineWidth = isOutput ? 2.4 : 2;
        ctx.shadowBlur = out ? 16 : 0;
        ctx.shadowColor = isOutput ? '#34D399' : '#E8B84B';
        ctx.beginPath();
        ctx.roundRect(pt.x - 32, pt.y - 18, 64, 36, 10);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = out ? (isOutput ? '#6EE7B7' : '#F7DF9C') : '#94A3B8';
        ctx.fillText(gate.op, pt.x, pt.y - (isOutput ? 4 : 0));
        if (isOutput) {
          ctx.font = '600 9px ui-monospace, monospace';
          ctx.fillText(out ? 'CORE ON' : 'OFF', pt.x, pt.y + 9);
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [puzzle, layout]);

  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;

    for (let i = 0; i < puzzle.inputCount; i++) {
      const pt = layout[`IN_${i}`];
      if (Math.abs(x - pt.x) <= 30 && Math.abs(y - pt.y) <= 22) {
        toggleSwitch(i);
        return;
      }
    }
  };

  const poweredCount = evalResult.outputsPowered.filter(Boolean).length;

  return (
    <section
      key={`logicgate-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Binary className="h-4 w-4 astra-text-gold" />
            Logic Gate · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Toggle binary switches (<strong className="astra-text-gold">0 / 1</strong>) through{' '}
            <code>AND</code>, <code>OR</code>, <code>XOR</code>, <code>NOT</code> gates to energize all Output Cores.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Cores {poweredCount}/{puzzle.outputGateIds.length}
          </span>
          <span className="astra-text-muted">
            Toggles {toggles}
            {puzzle.maxToggles ? `/${puzzle.maxToggles}` : ''}
          </span>
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Logic Gate"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-[440px] aspect-[440/320] rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.1)]">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasClick}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>

        {/* Accessible Tactile Binary Switch Strip (also keyboard 1..5) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {inputs.map((on, idx) => (
            <button
              key={`sw-${idx}`}
              type="button"
              disabled={status !== 'playing'}
              onClick={() => toggleSwitch(idx)}
              className={`h-10 px-3.5 rounded-xl font-mono text-xs font-bold border transition cursor-pointer ${
                on
                  ? 'btn-metallic-gold border-transparent shadow-[0_0_16px_rgba(232,184,75,0.35)]'
                  : 'border-black/15 dark:border-white/15 bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary hover:border-[#E8B84B]/50'
              }`}
            >
              S{idx + 1}: {on ? '1' : '0'}
            </button>
          ))}
        </div>
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Hardcore toggle cap ({puzzle.maxToggles}) reached. Trace the gates from right to left and retry!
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
          gameName="Logic Gate"
          level={puzzle.level}
          summary={`Energized all ${puzzle.outputGateIds.length} Boolean Output Core${puzzle.outputGateIds.length > 1 ? 's' : ''} in ${toggles} switch toggle${toggles === 1 ? '' : 's'}${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
