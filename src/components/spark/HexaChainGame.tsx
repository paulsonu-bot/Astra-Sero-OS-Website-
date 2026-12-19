import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Hexagon, RotateCcw } from 'lucide-react';
import {
  applyHexaMove,
  cloneHexBoard,
  computeHexaBotMove,
  generateHexaChainLevel,
  type HexCell,
} from '../../lib/sparkCanvasEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface HexaChainGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

interface HexRipple {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: string;
}

const LOGICAL = 420;
const CX = LOGICAL / 2;
const CY = LOGICAL / 2;

function axialToPixel(q: number, r: number, hexSize: number): { x: number; y: number } {
  const x = CX + hexSize * Math.sqrt(3) * (q + r / 2);
  const y = CY + hexSize * 1.5 * r;
  return { x, y };
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + size * Math.cos(angle);
    const py = cy + size * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function HexaChainGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: HexaChainGameProps) {
  const puzzle = useMemo(
    () => generateHexaChainLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const hexSize = puzzle.radius === 3 ? 28 : 37;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [board, setBoard] = useState<HexCell[]>(() => cloneHexBoard(puzzle.cells));
  const [turn, setTurn] = useState<'PLAYER' | 'BOT'>('PLAYER');
  const [winner, setWinner] = useState<'PLAYER' | 'BOT' | null>(null);
  const [moves, setMoves] = useState(0);
  const [lastChainInfo, setLastChainInfo] = useState('Tap any empty or Gold hex to inject energy.');
  const [turnTime, setTurnTime] = useState<number | null>(puzzle.turnTimeSec);
  const [shakeTick, setShakeTick] = useState(0);

  const fxRef = useRef({
    board: cloneHexBoard(puzzle.cells),
    hoveredKey: null as string | null,
    ripples: [] as HexRipple[],
    elapsed: 0,
    lastBotKey: null as string | null,
  });

  const spawnHexRipples = useCallback(
    (keys: string[], cells: HexCell[], color: string) => {
      const map = new Map(cells.map((c) => [c.key, c]));
      for (const k of keys) {
        const cell = map.get(k);
        if (!cell) continue;
        const pos = axialToPixel(cell.q, cell.r, hexSize);
        fxRef.current.ripples.push({
          x: pos.x,
          y: pos.y,
          r: hexSize * 0.4,
          alpha: 1,
          color,
        });
      }
    },
    [hexSize],
  );

  const resetLevel = useCallback(() => {
    const fresh = cloneHexBoard(puzzle.cells);
    setBoard(fresh);
    fxRef.current.board = fresh;
    fxRef.current.ripples = [];
    fxRef.current.lastBotKey = null;
    setTurn('PLAYER');
    setWinner(null);
    setMoves(0);
    setTurnTime(puzzle.turnTimeSec);
    setLastChainInfo('Tap any empty or Gold hex to overload & capture Crimson cells.');
  }, [puzzle]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  useEffect(() => {
    fxRef.current.board = board;
  }, [board]);

  // Trigger Bot Heuristic Turn cleanly after short visual delay
  useEffect(() => {
    if (turn !== 'BOT' || winner) return;
    const timer = window.setTimeout(() => {
      const botKey = computeHexaBotMove(puzzle, fxRef.current.board);
      if (!botKey) {
        setTurn('PLAYER');
        return;
      }
      const res = applyHexaMove(fxRef.current.board, botKey, 'BOT');
      fxRef.current.lastBotKey = botKey;
      setBoard(res.board);
      if (res.explodedKeys.length > 0) {
        spawnHexRipples(res.explodedKeys, res.board, '#FB7185');
        playSparkSfx('chain', muted);
        setLastChainInfo(
          `Crimson Bot triggered ${res.explodedKeys.length} overload${res.explodedKeys.length > 1 ? 's' : ''}!`,
        );
      } else {
        playSparkSfx('tick', muted);
        setLastChainInfo('Your turn — build pressure near low-mass edges & corners.');
      }

      if (res.winner) {
        setWinner(res.winner);
        if (res.winner === 'PLAYER') {
          playSparkSfx('win', muted);
          onSolved();
        } else {
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
        }
      } else {
        setTurn('PLAYER');
        setTurnTime(puzzle.turnTimeSec);
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [turn, winner, puzzle, muted, onSolved, spawnHexRipples]);

  // Hardcore per-turn countdown timer
  useEffect(() => {
    if (turn !== 'PLAYER' || winner || puzzle.turnTimeSec === null) return;
    const id = window.setInterval(() => {
      setTurnTime((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          // Forfeit turn to bot on timeout in Hardcore
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
          setLastChainInfo('Turn timer expired — Crimson Bot seizes momentum!');
          setTurn('BOT');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [turn, winner, puzzle.turnTimeSec, muted]);

  const handleCellClick = useCallback(
    (key: string) => {
      if (turn !== 'PLAYER' || winner) return;
      const res = applyHexaMove(fxRef.current.board, key, 'PLAYER');
      if (!res.valid) {
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
        setLastChainInfo('Cannot inject directly into a Crimson-held hex.');
        return;
      }

      setBoard(res.board);
      setMoves((m) => m + 1);

      if (res.explodedKeys.length > 0) {
        spawnHexRipples(res.explodedKeys, res.board, '#E8B84B');
        playSparkSfx('chain', muted);
        setLastChainInfo(
          `Chain Surge! ${res.explodedKeys.length} hex overload${res.explodedKeys.length > 1 ? 's' : ''}, ${res.capturedCount} captured.`,
        );
      } else {
        playSparkSfx('tap', muted);
        setLastChainInfo('Energy injected. Crimson Bot calculating...');
      }

      if (res.winner === 'PLAYER') {
        setWinner('PLAYER');
        playSparkSfx('win', muted);
        onSolved();
      } else if (res.winner === 'BOT') {
        setWinner('BOT');
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
      } else {
        setTurn('BOT');
      }
    },
    [turn, winner, muted, onSolved, spawnHexRipples],
  );

  const findHexAtCanvasPoint = useCallback(
    (clientX: number, clientY: number): string | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const lx = ((clientX - rect.left) / rect.width) * LOGICAL;
      const ly = ((clientY - rect.top) / rect.height) * LOGICAL;

      let bestKey: string | null = null;
      let bestDist = hexSize * 0.92;
      for (const cell of fxRef.current.board) {
        const p = axialToPixel(cell.q, cell.r, hexSize);
        const d = Math.hypot(lx - p.x, ly - p.y);
        if (d < bestDist) {
          bestDist = d;
          bestKey = cell.key;
        }
      }
      return bestKey;
    },
    [hexSize],
  );

  // 60fps Canvas Render Loop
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
      const fx = fxRef.current;
      fx.elapsed += dt;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
        canvas.width = LOGICAL * dpr;
        canvas.height = LOGICAL * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Obsidian backdrop
      const bg = ctx.createRadialGradient(CX, CY, 16, CX, CY, 240);
      bg.addColorStop(0, '#131723');
      bg.addColorStop(1, '#06070A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, LOGICAL, LOGICAL);

      // Draw Hexagonal Titanium Grid
      for (const cell of fx.board) {
        const { x, y } = axialToPixel(cell.q, cell.r, hexSize);
        const isHovered = fx.hoveredKey === cell.key && cell.owner !== 'BOT';
        const isCritical = cell.charges > 0 && cell.charges === cell.criticalMass - 1;
        const wobble = isCritical ? Math.sin(fx.elapsed * 14 + cell.q) * 1.4 : 0;

        ctx.save();
        drawHexPath(ctx, x + wobble, y, hexSize - 2.2);

        if (cell.owner === 'PLAYER') {
          ctx.fillStyle = isCritical
            ? 'rgba(232, 184, 75, 0.28)'
            : 'rgba(232, 184, 75, 0.14)';
          ctx.strokeStyle = isCritical ? '#F7DF9C' : '#E8B84B';
          ctx.lineWidth = isCritical ? 2.2 : 1.5;
        } else if (cell.owner === 'BOT') {
          ctx.fillStyle = isCritical
            ? 'rgba(251, 113, 133, 0.28)'
            : 'rgba(251, 113, 133, 0.14)';
          ctx.strokeStyle = fx.lastBotKey === cell.key ? '#FDA4AF' : '#FB7185';
          ctx.lineWidth = isCritical ? 2.2 : 1.5;
        } else {
          ctx.fillStyle = isHovered ? 'rgba(226, 232, 240, 0.12)' : '#0E111B';
          ctx.strokeStyle = isHovered
            ? 'rgba(232, 184, 75, 0.7)'
            : 'rgba(226, 232, 240, 0.16)';
          ctx.lineWidth = isHovered ? 1.8 : 1.1;
        }
        ctx.fill();
        ctx.stroke();

        // Subtle Critical Mass indicator in bottom corner of hex
        ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
        ctx.font = '600 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`/${cell.criticalMass}`, x, y + hexSize * 0.62);

        // Orbiting Energy Orbs inside owned hexes
        if (cell.charges > 0) {
          const orbColor = cell.owner === 'PLAYER' ? '#E8B84B' : '#FB7185';
          const spinSpeed = isCritical ? 4.2 : 1.8;
          const orbR = cell.charges === 1 ? 0 : hexSize * 0.26;
          for (let i = 0; i < cell.charges; i++) {
            const a = fx.elapsed * spinSpeed + (Math.PI * 2 * i) / cell.charges;
            const ox = x + wobble + Math.cos(a) * orbR;
            const oy = y - 2 + Math.sin(a) * orbR;
            ctx.beginPath();
            ctx.arc(ox, oy, cell.charges >= 4 ? 4.2 : 5.4, 0, Math.PI * 2);
            ctx.fillStyle = orbColor;
            ctx.shadowBlur = isCritical ? 14 : 8;
            ctx.shadowColor = orbColor;
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Draw Overload Shockwave Ripples
      for (let i = fx.ripples.length - 1; i >= 0; i--) {
        const rp = fx.ripples[i];
        rp.r += dt * 150;
        rp.alpha -= dt * 2.1;
        if (rp.alpha <= 0) {
          fx.ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = rp.alpha;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 12;
        ctx.shadowColor = rp.color;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [hexSize]);

  const playerCells = board.filter((c) => c.owner === 'PLAYER' && c.charges > 0).length;
  const botCells = board.filter((c) => c.owner === 'BOT' && c.charges > 0).length;

  return (
    <section
      key={`hexa-${shakeTick}`}
      className={`liquid-glass p-5 sm:p-6 space-y-4 ${shakeTick > 0 ? 'astra-micro-shake' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Hexagon className="h-4 w-4 astra-text-gold" />
            Hexa Chain · Level {puzzle.level} / 100
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · Inject Gold energy to reach a hex&apos;s{' '}
            <strong className="astra-text-gold">critical mass (/N)</strong> and trigger chain captures. Eliminate all Crimson hexes.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">Gold: {playerCells}</span>
          <span className="text-rose-500 dark:text-rose-300">Bot: {botCells}</span>
          {turnTime !== null && !winner && (
            <span className={turnTime <= 4 ? 'text-rose-500 font-semibold' : 'astra-text-muted'}>
              {turnTime}s
            </span>
          )}
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Hexa Chain level"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <span className={turn === 'PLAYER' ? 'astra-text-gold font-semibold' : 'text-rose-500 dark:text-rose-300'}>
          {winner
            ? winner === 'PLAYER'
              ? 'Territory Conquered'
              : 'Crimson Bot Dominated'
            : turn === 'PLAYER'
              ? 'Your Turn (Gold)'
              : 'Crimson Bot Thinking...'}
        </span>
        <span className="astra-text-muted">{lastChainInfo}</span>
      </div>

      <div className="flex justify-center">
        <div className="relative w-full max-w-[400px] aspect-square rounded-2xl overflow-hidden border border-[#E2E8F0]/20 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.08)]">
          <canvas
            ref={canvasRef}
            onPointerMove={(e) => {
              fxRef.current.hoveredKey = findHexAtCanvasPoint(e.clientX, e.clientY);
            }}
            onPointerLeave={() => {
              fxRef.current.hoveredKey = null;
            }}
            onPointerDown={(e) => {
              const key = findHexAtCanvasPoint(e.clientX, e.clientY);
              if (key) handleCellClick(key);
            }}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>
      </div>

      {winner === 'BOT' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">
            Crimson Bot overtook the hex grid. Seize low-mass corner cells early to spark faster chain reactions.
          </div>
          <button
            type="button"
            onClick={resetLevel}
            className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
          >
            Rematch Level {puzzle.level}
          </button>
        </div>
      )}

      {winner === 'PLAYER' && (
        <SparkVictoryBanner
          gameName="Hexa Chain"
          level={puzzle.level}
          summary={`Overwhelmed the Crimson heuristic bot across ${board.length} hexes in ${moves} move${moves === 1 ? '' : 's'}${hardcore ? ' (Commander Hardcore)' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
