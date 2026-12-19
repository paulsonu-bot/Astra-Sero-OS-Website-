import { Code2, Film, Image as ImageIcon, MessageSquare, Workflow } from 'lucide-react';
import type { WorkspaceMode } from '../lib/types';

interface WorkspaceModeBarProps {
  activeMode: WorkspaceMode | null;
  onSelectMode: (mode: WorkspaceMode) => void;
}

const MODES: Array<{
  id: WorkspaceMode;
  label: string;
  badge?: 'LIVE' | 'BETA';
  icon: typeof MessageSquare;
}> = [
  { id: 'agent', label: 'AGENT MODE', badge: 'LIVE', icon: Workflow },
  { id: 'chat', label: 'CHAT', icon: MessageSquare },
  { id: 'photo', label: 'PHOTO', badge: 'LIVE', icon: ImageIcon },
  { id: 'video', label: 'VIDEO', badge: 'LIVE', icon: Film },
  { id: 'docs', label: 'DOCS & CODE', icon: Code2 },
];

export function WorkspaceModeBar({ activeMode, onSelectMode }: WorkspaceModeBarProps) {
  return (
    <div className="sticky top-14 sm:top-16 z-20 px-3 sm:px-6 py-2 bg-[#F8F6F1]/82 dark:bg-[#06070A]/82 backdrop-blur-xl border-b border-black/[0.07] dark:border-white/[0.06]">
      <div className="max-w-5xl mx-auto flex items-center justify-center">
        <div
          role="tablist"
          aria-label="Workspace modes"
          className="inline-flex items-center gap-1 p-1 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 overflow-x-auto max-w-full"
        >
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectMode(m.id)}
                className={`h-8 px-3 sm:px-4 rounded-xl text-[11px] font-display font-semibold tracking-[0.08em] flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'btn-metallic-gold shadow-[0_6px_18px_rgba(212,175,122,0.28)]'
                    : 'astra-text-secondary hover:astra-text-primary hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{m.label}</span>
                {m.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold leading-none ${
                      active
                        ? 'bg-black/20 text-[#090A0D]'
                        : m.badge === 'LIVE'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'bg-[#D4AF7A]/20 astra-text-gold'
                    }`}
                  >
                    {m.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
