import { useEffect } from 'react';
import {
  Bot,
  Clapperboard,
  FileSpreadsheet,
  Gamepad2,
  Sparkles,
  X,
} from 'lucide-react';
import { AstraLogo } from './AstraLogo';

const DEC8_DROP_STORAGE_KEY = 'astra_sero_dec8_drop_seen_v37';

export function hasSeenDec8Drop(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(DEC8_DROP_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markDec8DropSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEC8_DROP_STORAGE_KEY, '1');
  } catch {
    // ignore storage quota / private mode
  }
}

const HIGHLIGHTS = [
  {
    icon: Bot,
    title: 'Autonomous Agent Mode',
    detail: 'Multi-step execution pipelines for live apps, reels, and executive deliverables.',
  },
  {
    icon: Clapperboard,
    title: 'Photo & Video Studio',
    detail: '3-tier resilient Photo Engine, Motion Reels, Pro Editor bridges & Astra Cinema.',
  },
  {
    icon: Gamepad2,
    title: '25-Game Astra Spark Arcade',
    detail: '2,500 progressive 60fps cognitive levels with auto-resume & Commander Hardcore.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Real PDF / Excel / OCR Suite',
    detail: 'Instant .pdf & .xlsx exports, ZIP project bundling, and multilingual OCR scanning.',
  },
] as const;

interface Dec8DropModalProps {
  open: boolean;
  onExplore: () => void;
}

export function Dec8DropModal({ open, onExplore }: Dec8DropModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExplore();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onExplore]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dec8-drop-title"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-lg rounded-[24px] overflow-hidden border border-[#D4AF7A]/45 bg-[#0A0C12]/95 text-[#F4F5F8] shadow-[0_28px_80px_rgba(0,0,0,0.72),0_0_40px_rgba(232,184,75,0.16)] backdrop-blur-2xl">
        {/* Top Luminous Metallic Gold Specular Edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F5D37E] to-transparent"
        />

        {/* Ambient Gold Crown Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-48 w-80 rounded-full bg-[#E8B84B]/18 blur-3xl"
        />

        <div className="relative p-6 sm:p-7 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="shrink-0">
                <AstraLogo size={46} />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.22em] text-[#F5D37E]">
                  <Sparkles className="h-3 w-3" />
                  <span>WHAT&apos;S NEW · RELEASE v3.7</span>
                </div>
                <h2
                  id="dec8-drop-title"
                  className="mt-1 font-display text-base sm:text-lg font-semibold tracking-[0.06em] text-[#F7F5F0] text-balance"
                >
                  ASTRA SERO OS • DEC 8 MAJOR DROP IS LIVE
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onExplore}
              aria-label="Close Dec 8 Drop announcement"
              className="h-9 w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-[#9BA3B8] hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-[#C3C9D8] leading-relaxed">
            Your flagship Neural Intelligence workspace just received its complete Dec 8 launch upgrade — engineered for sub-second speed, cloud sync, and unstoppable everyday creation.
          </p>

          {/* 4 Crisp Feature Highlights */}
          <ul className="space-y-2.5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.title}
                  className="flex items-start gap-3 rounded-2xl bg-white/[0.035] border border-white/[0.08] px-3.5 py-3"
                >
                  <div className="h-8 w-8 rounded-xl bg-[#E8B84B]/14 border border-[#D4AF7A]/35 flex items-center justify-center text-[#F5D37E] shrink-0 mt-0.5">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-[13px] font-semibold text-[#F7F5F0]">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11px] sm:text-xs text-[#9BA3B8] leading-snug">
                      {item.detail}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Metallic Gold Explore Now CTA */}
          <div className="pt-1 flex items-center justify-between gap-3">
            <span className="font-mono text-[10px] tracking-[0.16em] text-[#9BA3B8]">
              NEURAL INTELLIGENCE OS
            </span>
            <button
              type="button"
              onClick={onExplore}
              className="btn-metallic-gold h-11 px-6 rounded-xl text-xs sm:text-sm font-display font-semibold tracking-[0.06em] cursor-pointer whitespace-nowrap shadow-[0_10px_28px_rgba(232,184,75,0.34)]"
            >
              Explore Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
