import { Columns3, Cpu, Home, Layers, MessageSquare, type LucideIcon } from 'lucide-react';
import type { MainTab, UserRole } from '../lib/types';

interface MobileDockProps {
  effectiveRole: UserRole;
  activeTab: MainTab;
  onNavigate: (tab: MainTab) => void;
}

const DOCK_ITEMS: Array<{
  id: MainTab;
  label: string;
  Icon: LucideIcon;
}> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'agent', label: 'Agent', Icon: Cpu },
  { id: 'chat', label: 'NI Chat', Icon: MessageSquare },
  { id: 'projects', label: 'Board', Icon: Columns3 },
  { id: 'studio', label: 'Studio', Icon: Layers },
];

export function MobileDock({ activeTab, onNavigate }: MobileDockProps) {
  // Hidden on full-screen utility views
  if (
    activeTab === 'settings' ||
    activeTab === 'upgrade' ||
    activeTab === 'spark' ||
    activeTab === 'live-voice' ||
    activeTab === 'focus-hud'
  ) {
    return null;
  }

  const activeIndex = DOCK_ITEMS.findIndex((item) => item.id === activeTab);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-3 left-3 right-3 z-40 flex justify-center pointer-events-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="liquid-glass pointer-events-auto w-full max-w-md p-1.5">
        <div
          className="relative grid items-center"
          style={{ gridTemplateColumns: `repeat(${DOCK_ITEMS.length}, minmax(0, 1fr))` }}
        >
          {/* Smooth sliding metallic gold active pill */}
          {activeIndex >= 0 && (
            <span
              aria-hidden="true"
              className="astra-dock-pill-track pointer-events-none absolute top-0 bottom-0 left-0 w-1/5 p-0.5 will-change-transform"
              style={{
                transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
                transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <span className="block h-full w-full rounded-[16px] bg-gradient-to-br from-[#F0C866] via-[#E8B84B] to-[#C6922B] shadow-[0_6px_18px_-6px_rgba(232,184,75,0.65)]" />
            </span>
          )}

          {DOCK_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative z-10 h-12 min-w-[44px] rounded-[16px] flex flex-col items-center justify-center gap-0.5 cursor-pointer select-none transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8B84B] ${
                  isActive ? 'text-[#090A0D]' : 'astra-text-muted hover:text-[var(--astra-text)]'
                }`}
              >
                <Icon
                  className={`h-5 w-5 transition-transform duration-200 ease-out ${
                    isActive ? 'scale-105' : 'scale-100'
                  }`}
                  strokeWidth={isActive ? 2.2 : 1.75}
                  aria-hidden="true"
                />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
