import { ChevronDown, Cpu, Globe, Layers, Menu, Moon, Search, Settings, Sparkles, Star, Sun, Zap } from 'lucide-react';
import type { LiveModelConfig, MainTab, ThemeMode } from '../lib/types';

interface TopBarProps {
  activeModel: LiveModelConfig;
  activeTab: MainTab;
  theme: ThemeMode;
  isGuest?: boolean;
  polyglotLanguage?: string;
  onOpenPolyglot?: () => void;
  onToggleTheme: () => void;
  onOpenSidebar: () => void;
  onOpenModelDrawer: () => void;
  onOpenCommandPalette: () => void;
  onOpenGuestUpgrade?: () => void;
  onNavigate: (tab: MainTab) => void;
  sparkHasOutputReady?: boolean;
}

export function TopBar({
  activeModel,
  activeTab,
  theme,
  isGuest = false,
  polyglotLanguage = 'Auto-Detect',
  onOpenPolyglot,
  onToggleTheme,
  onOpenSidebar,
  onOpenModelDrawer,
  onOpenCommandPalette,
  onOpenGuestUpgrade,
  onNavigate,
  sparkHasOutputReady = false,
}: TopBarProps) {
  const polyglotCustom = Boolean(polyglotLanguage && polyglotLanguage !== 'Auto-Detect');
  const shortLang = polyglotCustom ? polyglotLanguage.split(' ')[0] : 'Polyglot';

  return (
    <header className="astra-surface-topbar sticky top-0 z-30 h-14 sm:h-16 w-full px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-2 border-b">
      {/* Left: Drawer trigger + Theme toggle + Cmd/Ctrl+K Palette */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open command sidebar"
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 flex items-center justify-center astra-text-primary active:scale-[0.97] transition-all cursor-pointer"
        >
          <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Alabaster Light Mode' : 'Switch to Velvet Obsidian Dark Mode'}
          title={theme === 'dark' ? 'Warm Alabaster Light Mode' : 'Velvet Obsidian Dark Mode'}
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 flex items-center justify-center astra-text-gold active:scale-[0.97] transition-all cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open global Command Palette (Ctrl or Cmd + K)"
          title="Command Palette (Ctrl/Cmd + K)"
          className="hidden sm:flex h-10 px-2.5 sm:px-3 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 items-center gap-1.5 astra-text-secondary hover:astra-text-primary active:scale-[0.97] transition-all cursor-pointer"
        >
          <Search className="h-3.5 w-3.5 astra-text-gold" />
          <span className="hidden md:inline font-mono text-[10px] tracking-[0.12em]">⌘K</span>
        </button>
      </div>

      {/* Center: Single tappable ultra-minimal Model Pill */}
      <div className="flex-1 flex justify-center min-w-0 overflow-hidden px-1">
        <button
          type="button"
          onClick={onOpenModelDrawer}
          aria-label={`Select model: ${activeModel.name}`}
          className="max-w-full sm:max-w-[280px] min-w-0 h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full bg-white/85 hover:bg-white dark:bg-[#14161D]/90 dark:hover:bg-[#1A1D26] border border-black/[0.10] dark:border-white/[0.14] hover:border-[#C68B24]/45 dark:hover:border-[#E8B84B]/45 flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium astra-text-primary shadow-sm active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
        >
          {activeModel.id.startsWith('astra-') ? (
            <Layers className="h-3.5 w-3.5 shrink-0 text-[#5B554D] dark:text-[#C5CDDD]" />
          ) : (
            <Cpu className="h-3.5 w-3.5 shrink-0 text-[#5B554D] dark:text-[#C5CDDD]" />
          )}
          <span className="truncate font-display tracking-tight">{activeModel.name}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7A7368] dark:text-[#9CA3AF]" />
        </button>
      </div>

      {/* Right: Global Polyglot + Guest/Pro + Astra Spark + Settings */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {onOpenPolyglot && (
          <button
            type="button"
            onClick={onOpenPolyglot}
            aria-label={`Global All-India Polyglot Language: ${polyglotLanguage}`}
            title={`All-India Polyglot (${polyglotLanguage})`}
            className={`h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer ${
              polyglotCustom
                ? 'bg-[#E8B84B]/18 border-[#C68B24]/50 dark:border-[#E8B84B]/50 astra-text-gold'
                : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-primary'
            }`}
          >
            <Globe className="h-3.5 w-3.5 astra-text-gold shrink-0" />
            <span className="hidden md:inline max-w-[78px] truncate">{shortLang}</span>
          </button>
        )}

        {isGuest && onOpenGuestUpgrade ? (
          <button
            type="button"
            onClick={onOpenGuestUpgrade}
            aria-label="Initiate Astra account"
            className="btn-metallic-gold h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl text-[11px] font-display tracking-[0.1em] flex items-center gap-1.5 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">INITIATE</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('upgrade')}
            aria-label="Upgrade Neural Power"
            className={`h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'upgrade'
                ? 'btn-metallic-gold border-transparent'
                : 'bg-[#E8B84B]/14 hover:bg-[#E8B84B]/24 border-[#C68B24]/35 dark:border-[#E8B84B]/35 astra-text-gold'
            }`}
          >
            <Star className="h-3.5 w-3.5 fill-current" />
            <span className="hidden sm:inline">Pro</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('spark')}
          aria-label="Open Astra Spark brain games"
          className={`relative h-9 w-9 sm:h-10 sm:w-10 rounded-xl border flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer ${
            activeTab === 'spark'
              ? 'bg-[#E8B84B]/22 border-[#C68B24]/50 astra-text-gold'
              : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-black/10 dark:border-white/10 astra-text-primary'
          }`}
        >
          <Zap className="h-4 w-4" />
          {sparkHasOutputReady && <span className="sr-only">Neural Intelligence output ready</span>}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Open Settings"
          className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl border flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-[#E8B84B]/22 border-[#C68B24]/50 astra-text-gold'
              : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-black/10 dark:border-white/10 astra-text-primary'
          }`}
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
