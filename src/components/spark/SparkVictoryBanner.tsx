import { Share2, Trophy } from 'lucide-react';
import { getDifficultyTier } from '../../lib/sparkGames';
import type { AstraDropPayload } from '../../lib/types';

interface SparkVictoryBannerProps {
  gameName: string;
  level: number;
  summary: string;
  totalSolved: number;
  onNextLevel: () => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

export function SparkVictoryBanner({
  gameName,
  level,
  summary,
  totalSolved,
  onNextLevel,
  onCreateDrop,
}: SparkVictoryBannerProps) {
  const tierInfo = getDifficultyTier(level);

  return (
    <div className="mt-4 rounded-2xl border border-[#D4AF7A]/50 bg-[#D4AF7A]/12 p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="h-9 w-9 rounded-xl bg-[#D4AF7A]/20 border border-[#D4AF7A]/40 flex items-center justify-center shrink-0">
          <Trophy className="h-4 w-4 astra-text-gold" />
        </div>
        <div className="min-w-0">
          <div className="font-display text-sm font-semibold astra-text-gold">
            {gameName} · Level {level} Cleared
          </div>
          <div className="text-xs astra-text-secondary mt-0.5">{summary}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() =>
            onCreateDrop({
              title: `${gameName} · Level ${level} Cleared`,
              subtitle: `ASTRA SPARK · ${tierInfo.label.toUpperCase()}`,
              badge: `LV ${level}/100`,
              body: `Completed ${gameName} Level ${level} (${tierInfo.label}) inside Astra Sero OS.\n${summary}\nTotal Arcade Levels Cleared: ${totalSolved}.`,
            })
          }
          className="px-3 py-2 rounded-xl border border-[#D4AF7A]/45 bg-[#D4AF7A]/15 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer hover:bg-[#D4AF7A]/25 transition-colors whitespace-nowrap shrink-0"
        >
          <Share2 className="h-3.5 w-3.5" />
          Share via Astra Drop
        </button>
        <button
          type="button"
          onClick={onNextLevel}
          className="btn-metallic-gold px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
        >
          {level < 100 ? `Level ${level + 1}` : 'Replay Lv.100'}
        </button>
      </div>
    </div>
  );
}
