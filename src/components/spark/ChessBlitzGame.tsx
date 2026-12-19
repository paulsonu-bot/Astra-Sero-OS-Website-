import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Lightbulb, RotateCcw } from 'lucide-react';
import {
  applyChessMove,
  generateChessBlitzLevel,
  getAllLegalChessMoves,
  getLegalChessMovesForPiece,
  isChessCheckmate,
  isKingInCheck,
  type ChessMove,
  type ChessPiece,
} from '../../lib/sparkExpansionEngines';
import { getDifficultyTier } from '../../lib/sparkGames';
import { playSparkSfx } from '../../lib/sparkSfx';
import type { AstraDropPayload } from '../../lib/types';
import { SparkBurstOverlay } from './SparkFxOverlay';
import { SparkVictoryBanner } from './SparkVictoryBanner';

interface ChessBlitzGameProps {
  level: number;
  hardcore: boolean;
  totalSolved: number;
  muted: boolean;
  onSolved: () => void;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const LOGICAL = 384;

const PIECE_GLYPH: Record<ChessPiece['type'], string> = {
  K: '♚',
  Q: '♛',
  R: '♜',
  B: '♝',
  N: '♞',
};

export function ChessBlitzGame({
  level,
  hardcore,
  totalSolved,
  muted,
  onSolved,
  onNextLevel,
  onCreateDrop,
}: ChessBlitzGameProps) {
  const puzzle = useMemo(
    () => generateChessBlitzLevel(level, hardcore),
    [level, hardcore],
  );
  const tierInfo = getDifficultyTier(level);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [pieces, setPieces] = useState<ChessPiece[]>(puzzle.pieces);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [movesMade, setMovesMade] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [feedback, setFeedback] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(puzzle.timeLimitSec);
  const [burstTick, setBurstTick] = useState(0);
  const [shakeTick, setShakeTick] = useState(0);

  const selectedPiece = useMemo(
    () => pieces.find((p) => p.id === selectedId && p.color === 'W') ?? null,
    [pieces, selectedId],
  );
  const legalMoves = useMemo(
    () =>
      selectedPiece ? getLegalChessMovesForPiece(puzzle.size, pieces, selectedPiece) : [],
    [puzzle.size, pieces, selectedPiece],
  );

  const resetLevel = useCallback(() => {
    setPieces(puzzle.pieces);
    setSelectedId(null);
    setMovesMade(0);
    setStatus('playing');
    setFeedback('');
    setShowHint(false);
    setTimeLeft(puzzle.timeLimitSec);
  }, [puzzle]);

  useEffect(() => {
    resetLevel();
  }, [resetLevel]);

  // Hardcore blitz countdown
  useEffect(() => {
    if (status !== 'playing' || puzzle.timeLimitSec === null) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setStatus('failed');
          setFeedback('Blitz clock expired before delivering checkmate!');
          setShakeTick((t) => t + 1);
          playSparkSfx('error', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, puzzle.timeLimitSec, muted]);

  const executeWhiteMove = useCallback(
    (mv: ChessMove) => {
      const afterWhite = applyChessMove(pieces, mv);
      const nextWhiteMoves = movesMade + 1;
      setSelectedId(null);

      // Immediate checkmate check
      if (isChessCheckmate(puzzle.size, afterWhite, 'B')) {
        setPieces(afterWhite);
        setMovesMade(nextWhiteMoves);
        setStatus('won');
        setFeedback('Checkmate! Tactical victory locked.');
        setBurstTick((t) => t + 1);
        playSparkSfx('win', muted);
        onSolved();
        return;
      }

      // If we hit the move limit without checkmate, fail cleanly with instant reset
      if (nextWhiteMoves >= puzzle.mateIn) {
        setPieces(afterWhite);
        setMovesMade(nextWhiteMoves);
        setStatus('failed');
        setFeedback(
          `Not checkmate in ${puzzle.mateIn}! Look for a forcing move that leaves Black zero escape squares.`,
        );
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
        return;
      }

      // Mate-in-2: compute Black's legal replies
      const blackReplies = getAllLegalChessMoves(puzzle.size, afterWhite, 'B');
      if (blackReplies.length === 0) {
        // Stalemate!
        setPieces(afterWhite);
        setMovesMade(nextWhiteMoves);
        setStatus('failed');
        setFeedback('Stalemate — Black has no legal moves but is not in check! Retry.');
        setShakeTick((t) => t + 1);
        playSparkSfx('error', muted);
        return;
      }

      // Pick Black's strongest defensive reply (prefer a move that avoids mate-in-1 if possible)
      let chosenReply = blackReplies[0];
      for (const br of blackReplies) {
        const afterBr = applyChessMove(afterWhite, br);
        const whiteNext = getAllLegalChessMoves(puzzle.size, afterBr, 'W');
        const whiteCanMate = whiteNext.some((wm) =>
          isChessCheckmate(puzzle.size, applyChessMove(afterBr, wm), 'B'),
        );
        if (!whiteCanMate) {
          chosenReply = br;
          break;
        }
      }

      const afterBlack = applyChessMove(afterWhite, chosenReply);
      setPieces(afterBlack);
      setMovesMade(nextWhiteMoves);
      setFeedback('Black responded — deliver checkmate on your next move!');
      playSparkSfx('lock', muted);
    },
    [pieces, movesMade, puzzle.size, puzzle.mateIn, muted, onSolved],
  );

  // Render crisp high-DPI dark-titanium chess board on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== LOGICAL * dpr || canvas.height !== LOGICAL * dpr) {
      canvas.width = LOGICAL * dpr;
      canvas.height = LOGICAL * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const n = puzzle.size;
    const cell = LOGICAL / n;
    const blackInCheck = isKingInCheck(n, pieces, 'B');

    // Squares
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const isDark = (x + y) % 2 === 1;
        ctx.fillStyle = isDark ? '#0B0E17' : '#161C2B';
        ctx.fillRect(x * cell, y * cell, cell, cell);

        // Subtle metallic border
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.06)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x * cell, y * cell, cell, cell);
      }
    }

    // Hint opening square highlight
    if (showHint && movesMade === 0) {
      const { fromX, fromY, toX, toY } = puzzle.solutionFirstMove;
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(fromX * cell + 4, fromY * cell + 4, cell - 8, cell - 8);
      ctx.strokeRect(toX * cell + 4, toY * cell + 4, cell - 8, cell - 8);
      ctx.restore();
    }

    // Selected piece highlight
    if (selectedPiece) {
      ctx.fillStyle = 'rgba(232, 184, 75, 0.24)';
      ctx.fillRect(selectedPiece.x * cell, selectedPiece.y * cell, cell, cell);
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(selectedPiece.x * cell + 1, selectedPiece.y * cell + 1, cell - 2, cell - 2);
    }

    // Legal move indicators
    for (const mv of legalMoves) {
      const cx = (mv.toX + 0.5) * cell;
      const cy = (mv.toY + 0.5) * cell;
      const hasEnemy = pieces.some((p) => p.x === mv.toX && p.y === mv.toY && p.color === 'B');
      ctx.save();
      if (hasEnemy) {
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.39, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(232, 184, 75, 0.72)';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#E8B84B';
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Pieces
    for (const p of pieces) {
      const cx = (p.x + 0.5) * cell;
      const cy = (p.y + 0.5) * cell;

      if (p.type === 'K' && p.color === 'B' && blackInCheck) {
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, cell * 0.48);
        g.addColorStop(0, 'rgba(251, 113, 133, 0.72)');
        g.addColorStop(1, 'rgba(251, 113, 133, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x * cell, p.y * cell, cell, cell);
      }

      ctx.save();
      // Pedestal disc for crisp legibility
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = p.color === 'W' ? 'rgba(232, 184, 75, 0.16)' : 'rgba(251, 113, 133, 0.14)';
      ctx.strokeStyle = p.color === 'W' ? 'rgba(232, 184, 75, 0.65)' : 'rgba(251, 113, 133, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.fill();
      ctx.stroke();

      ctx.font = `700 ${Math.round(cell * 0.56)}px ui-serif, Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.color === 'W' ? '#F7DF9C' : '#FDA4AF';
      ctx.shadowBlur = p.color === 'W' ? 14 : 8;
      ctx.shadowColor = p.color === 'W' ? 'rgba(232, 184, 75, 0.75)' : 'rgba(251, 113, 133, 0.55)';
      ctx.fillText(PIECE_GLYPH[p.type], cx, cy + 2);
      ctx.restore();
    }
  }, [puzzle, pieces, selectedPiece, legalMoves, showHint, movesMade]);

  const handleBoardPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (status !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const n = puzzle.size;
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * n);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * n);
    if (x < 0 || x >= n || y < 0 || y >= n) return;

    // Check if clicking a legal destination square for currently selected piece
    const matchingMove = legalMoves.find((m) => m.toX === x && m.toY === y);
    if (matchingMove) {
      executeWhiteMove(matchingMove);
      return;
    }

    // Otherwise select a White (Gold) piece
    const clickedWhite = pieces.find((p) => p.x === x && p.y === y && p.color === 'W');
    if (clickedWhite) {
      setSelectedId(clickedWhite.id === selectedId ? null : clickedWhite.id);
      playSparkSfx('tap', muted);
    } else {
      setSelectedId(null);
    }
  };

  return (
    <section
      key={`chess-${shakeTick}`}
      className={`relative overflow-hidden liquid-glass p-5 sm:p-6 space-y-4 ${
        shakeTick > 0 ? 'astra-micro-shake' : ''
      }`}
    >
      <SparkBurstOverlay triggerKey={burstTick} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold astra-text-primary flex items-center gap-2">
            <Crown className="h-4 w-4 astra-text-gold" />
            Astra Chess Blitz · Level {puzzle.level} / 100 ({puzzle.size}×{puzzle.size})
          </h2>
          <p className="text-xs astra-text-secondary mt-0.5">
            {tierInfo.label} · <strong className="astra-text-gold">{puzzle.motif}</strong> — Gold to move and force{' '}
            <strong>Checkmate in {puzzle.mateIn}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
          <span className="astra-text-gold">
            Moves {movesMade}/{puzzle.mateIn}
          </span>
          {timeLeft !== null && (
            <span className={timeLeft <= 6 ? 'text-rose-500 font-semibold' : 'astra-text-gold'}>
              {timeLeft}s
            </span>
          )}
          {status === 'playing' && (
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="h-8 px-2.5 rounded-lg border border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 flex items-center gap-1 cursor-pointer"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Hint</span>
            </button>
          )}
          <button
            type="button"
            onClick={resetLevel}
            aria-label="Reset Chess Blitz"
            className="h-8 w-8 rounded-lg bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {showHint && (
        <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-700 dark:text-sky-200">
          <strong>Tactical Hint:</strong> {puzzle.hint}
        </div>
      )}

      <div className="flex flex-col items-center gap-2">
        <div className="relative w-full max-w-[384px] aspect-square rounded-2xl overflow-hidden border border-[#E8B84B]/30 bg-[#06070A] shadow-[0_0_40px_rgba(232,184,75,0.12)]">
          <canvas
            ref={canvasRef}
            onPointerDown={handleBoardPointer}
            className="w-full h-full block cursor-pointer touch-none select-none"
          />
        </div>
        {feedback && status === 'playing' && (
          <span className="font-mono text-xs astra-text-gold">{feedback}</span>
        )}
      </div>

      {status === 'failed' && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-rose-700 dark:text-rose-200">{feedback}</span>
          <button
            type="button"
            onClick={resetLevel}
            className="btn-metallic-gold h-9 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
          >
            Reset Position
          </button>
        </div>
      )}

      {status === 'won' && (
        <SparkVictoryBanner
          gameName="Astra Chess Blitz"
          level={puzzle.level}
          summary={`Delivered ${puzzle.motif} checkmate on the ${puzzle.size}×${puzzle.size} board in ${movesMade} move${movesMade === 1 ? '' : 's'}${hardcore ? ' in Commander Hardcore' : ''}.`}
          totalSolved={totalSolved}
          onNextLevel={onNextLevel}
          onCreateDrop={onCreateDrop}
        />
      )}
    </section>
  );
}
