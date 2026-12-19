import { useRef, useState } from 'react';
import { Bell, Check, Cpu, Image, Layers, Lock, Swords, Users, X } from 'lucide-react';
import { FLUX_PRO_VISUAL_ENGINE, LIVE_MODELS, UPCOMING_MODELS } from '../lib/constants';
import type { LiveModelConfig } from '../lib/types';
import type { WaitlistTarget } from './WaitlistModal';

interface ModelDrawerProps {
  open: boolean;
  onClose: () => void;
  activeModelId: string;
  onSelectModel: (id: LiveModelConfig['id']) => void;
  arenaActive?: boolean;
  onLaunchArena?: () => void;
  waitlistIds: string[];
  onOpenWaitlist: (target: WaitlistTarget) => void;
}

export function ModelDrawer({
  open,
  onClose,
  activeModelId,
  onSelectModel,
  arenaActive = false,
  onLaunchArena,
  waitlistIds,
  onOpenWaitlist,
}: ModelDrawerProps) {
  const [dragY, setDragY] = useState(0);
  const touchStartYRef = useRef<number | null>(null);

  if (!open) return null;

  const coreModels = LIVE_MODELS.filter((m) => m.provider === 'Astra Core');
  const velocityModels = LIVE_MODELS.filter((m) => m.provider === 'Astra Velocity');
  const councilJoined = waitlistIds.includes('teaser-council');

  const renderLiveCard = (model: LiveModelConfig) => {
    const selected = model.id === activeModelId && !arenaActive;
    const isAstraFamily = model.id.startsWith('astra-');
    const FamilyIcon = isAstraFamily ? Layers : Cpu;

    return (
      <button
        key={model.id}
        type="button"
        onClick={() => {
          onSelectModel(model.id);
          onClose();
        }}
        className={`w-full text-left p-4 rounded-2xl border transition-all active:scale-[0.985] cursor-pointer ${
          selected
            ? 'bg-[#E8B84B]/14 dark:bg-[#E8B84B]/14 border-[#C68B24]/65 dark:border-[#E8B84B]/65 shadow-[0_6px_20px_-8px_rgba(198,139,36,0.3)]'
            : 'bg-white/90 hover:bg-white dark:bg-[#202431]/85 dark:hover:bg-[#262B3A]/95 border-black/[0.08] dark:border-white/[0.10] hover:border-black/[0.18] dark:hover:border-white/[0.20]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            {/* Top Row: Minimal Monochrome Icon + Model Display Name + Max 1 subtle capability pill */}
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span
                className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border ${
                  selected
                    ? 'bg-[#E8B84B]/18 border-[#C68B24]/45 dark:border-[#E8B84B]/45 text-[#9E6D16] dark:text-[#F0C869]'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#4E4942] dark:text-[#C8D0E0]'
                }`}
              >
                <FamilyIcon className="h-3.5 w-3.5" />
              </span>
              <span className="font-display text-sm font-semibold text-[#171614] dark:text-[#F4F1EA] truncate">
                {model.name}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap shrink-0 border ${
                  selected
                    ? 'bg-[#E8B84B]/18 border-[#C68B24]/35 dark:border-[#E8B84B]/35 text-[#8F6112] dark:text-[#F0C869]'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.08] text-[#5B554D] dark:text-[#B8C1D4]'
                }`}
              >
                {model.badge}
              </span>
            </div>

            {/* Middle Line: 1 crisp honest use-case description */}
            <p className="text-xs text-[#5E584F] dark:text-[#C5CDDD] leading-relaxed">
              {model.description}
            </p>

            {/* Bottom Row: Max 1 clean muted context line */}
            <div className="text-[11px] font-mono text-[#7A7368] dark:text-[#909AAF] truncate">
              {model.speedNote}
            </div>
          </div>

          <div
            className={`mt-1 h-5 w-5 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
              selected
                ? 'bg-[#E8B84B] border-[#E8B84B] text-[#090A0D]'
                : 'border-black/20 dark:border-white/25 text-transparent'
            }`}
          >
            <Check className="h-3 w-3 stroke-[3]" />
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-drawer-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#06070A]/45 backdrop-blur-[8px] p-0 sm:p-4"
    >
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0" />

      <div
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragY > 0 ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative z-10 w-full sm:max-w-xl max-h-[88vh] rounded-t-[24px] rounded-b-none sm:rounded-[24px] flex flex-col overflow-hidden bg-[#FFFDF8]/[0.96] dark:bg-[#12141A]/[0.96] backdrop-blur-2xl border border-[#C68B24]/25 dark:border-[#E8B84B]/25 shadow-[0_24px_70px_-14px_rgba(12,14,20,0.34)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none h-[1.5px] w-full bg-gradient-to-r from-transparent via-[#E8B84B]/70 to-transparent"
        />

        {/* Swipe-down mobile drag handle */}
        <div
          onTouchStart={(e) => {
            touchStartYRef.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(e) => {
            if (touchStartYRef.current === null) return;
            const dy = (e.touches[0]?.clientY ?? 0) - touchStartYRef.current;
            if (dy > 0) setDragY(dy);
          }}
          onTouchEnd={() => {
            if (dragY > 80) {
              setDragY(0);
              touchStartYRef.current = null;
              onClose();
              return;
            }
            setDragY(0);
            touchStartYRef.current = null;
          }}
          className="sm:hidden w-full flex justify-center pt-2.5 pb-1 cursor-grab"
        >
          <span className="h-1 w-10 rounded-full bg-black/20 dark:bg-white/25" />
        </div>

        <div className="flex items-center justify-between px-5 py-4 border-b border-black/[0.08] dark:border-white/[0.10]">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#C68B24] dark:text-[#E8B84B]" />
              <h2
                id="model-drawer-title"
                className="font-display text-lg font-semibold text-[#171614] dark:text-[#F4F1EA]"
              >
                Select Model
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#6B655C] dark:text-[#9CA3AF]">
              Choose an engine for chat, coding, and studio workflows
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model selector"
            className="h-10 w-10 rounded-xl bg-black/[0.05] hover:bg-black/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.08] dark:border-white/[0.10] flex items-center justify-center text-[#171614] dark:text-[#F4F1EA] cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {onLaunchArena && (
              <button
                type="button"
                onClick={() => {
                  onLaunchArena();
                  onClose();
                }}
                className={`p-4 rounded-2xl border text-left transition-all active:scale-[0.985] cursor-pointer flex flex-col justify-between gap-2 ${
                  arenaActive
                    ? 'bg-[#E8B84B]/16 border-[#C68B24]/65 dark:border-[#E8B84B]/65 shadow-[0_6px_20px_-8px_rgba(232,184,75,0.35)]'
                    : 'bg-white/90 hover:bg-white dark:bg-[#202431]/85 dark:hover:bg-[#262B3A]/95 border-black/[0.08] dark:border-white/[0.10] hover:border-black/[0.18] dark:hover:border-white/[0.20]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#171614] dark:text-[#F4F1EA] font-display text-sm font-semibold">
                    <span className="h-7 w-7 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.10] flex items-center justify-center text-[#C68B24] dark:text-[#E8B84B] shrink-0">
                      <Swords className="h-3.5 w-3.5" />
                    </span>
                    <span>Astra Arena</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium border whitespace-nowrap ${
                      arenaActive
                        ? 'bg-[#E8B84B]/20 border-[#C68B24]/40 text-[#8F6112] dark:text-[#F0C869]'
                        : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.08] text-[#5B554D] dark:text-[#B8C1D4]'
                    }`}
                  >
                    {arenaActive ? 'Active' : 'Side-by-Side'}
                  </span>
                </div>
                <p className="text-xs text-[#5E584F] dark:text-[#C5CDDD] leading-relaxed">
                  Compare two models side by side for your next NI Chat prompt.
                </p>
              </button>
            )}

            <div className="p-4 rounded-2xl bg-white/90 dark:bg-[#202431]/85 border border-black/[0.08] dark:border-white/[0.10] flex flex-col justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-7 w-7 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.10] flex items-center justify-center text-[#4E4942] dark:text-[#C8D0E0] shrink-0">
                  <Image className="h-3.5 w-3.5" />
                </span>
                <span className="font-display text-sm font-semibold text-[#171614] dark:text-[#F4F1EA] truncate">
                  {FLUX_PRO_VISUAL_ENGINE.name}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] text-[#5B554D] dark:text-[#B8C1D4] whitespace-nowrap shrink-0">
                  {FLUX_PRO_VISUAL_ENGINE.badge}
                </span>
              </div>
              <p className="text-xs text-[#5E584F] dark:text-[#C5CDDD] leading-relaxed">
                {FLUX_PRO_VISUAL_ENGINE.description}
              </p>
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-[#7A7368] dark:text-[#9CA3AF] px-0.5">
              Gemini 4 Core
            </h3>
            <div className="space-y-2.5">{coreModels.map(renderLiveCard)}</div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-[#7A7368] dark:text-[#9CA3AF] px-0.5">
              Additional Engines
            </h3>
            <div className="space-y-2.5">{velocityModels.map(renderLiveCard)}</div>
          </section>

          <section className="space-y-2.5 pt-1 border-t border-black/[0.08] dark:border-white/[0.10]">
            <div className="flex items-center justify-between pt-3">
              <span className="badge-upcoming">UPCOMING • JAN 2027 APP / PRO</span>
              <span className="font-mono text-[11px] text-[#6B655C] dark:text-[#9CA3AF]">
                Waitlist Access
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#202431]/65 border border-black/[0.08] dark:border-white/[0.10] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Users className="h-3.5 w-3.5 text-[#C68B24] dark:text-[#E8B84B] shrink-0" />
                  <span className="font-display text-sm font-medium text-[#171614] dark:text-[#F4F1EA] truncate">
                    Astra Council
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6B655C] dark:text-[#B8C1D4]">
                  Multi-engine synthesis distilled into one consensus verdict.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenWaitlist({
                    id: 'teaser-council',
                    label: 'Astra Council (All-Engine Synthesis)',
                  })
                }
                className="h-9 px-3 rounded-xl bg-white/85 dark:bg-white/[0.08] border border-black/10 dark:border-white/15 text-xs font-medium text-[#171614] dark:text-[#F4F1EA] shrink-0 cursor-pointer"
              >
                {councilJoined ? 'Notified' : 'Notify Me'}
              </button>
            </div>

            {UPCOMING_MODELS.map((item) => {
              const joined = waitlistIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#202431]/65 border border-black/[0.08] dark:border-white/[0.10] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Lock className="h-3.5 w-3.5 text-[#6B655C] dark:text-[#9CA3AF] shrink-0" />
                      <span className="font-display text-sm font-medium text-[#171614] dark:text-[#F4F1EA] truncate">
                        {item.provider}
                      </span>
                      <span className="font-mono text-[10px] font-medium text-[#C68B24] dark:text-[#E8B84B] truncate">
                        {item.models}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#6B655C] dark:text-[#B8C1D4]">
                      {item.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenWaitlist({ id: item.id, label: `${item.provider} (${item.models})` })
                    }
                    className={`h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap ${
                      joined
                        ? 'bg-[#E8B84B]/20 border border-[#C68B24]/45 text-[#C68B24] dark:text-[#F0C869]'
                        : 'bg-white/85 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/10 dark:border-white/15 text-[#171614] dark:text-[#F4F1EA]'
                    }`}
                  >
                    {joined ? <Check className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                    <span>{joined ? 'Notified' : 'Notify Me'}</span>
                  </button>
                </div>
              );
            })}
          </section>
        </div>
      </div>
    </div>
  );
}
