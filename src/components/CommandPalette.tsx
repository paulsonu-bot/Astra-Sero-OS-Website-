import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Camera,
  ClipboardList,
  Code2,
  Cpu,
  Film,
  Gavel,
  Headphones,
  Home,
  Kanban,
  Layers,
  MessageSquare,
  Mic,
  Moon,
  Plus,
  Scissors,
  Search,
  Settings,
  Sliders,
  Star,
  Sun,
  Wand2,
  Workflow,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { AstraCore, ChatThread, MainTab, ThemeMode, UserRole } from '../lib/types';
import type { StudioToolId } from './StudioView';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  effectiveRole: UserRole;
  theme: ThemeMode;
  threads: ChatThread[];
  cores: AstraCore[];
  onNavigate: (tab: MainTab) => void;
  onOpenStudioTool: (tool: StudioToolId) => void;
  onSelectThread: (threadId: string) => void;
  onLaunchCore: (coreId: string) => void;
  onNewChat: () => void;
  onToggleTheme: () => void;
}

interface PaletteEntry {
  id: string;
  group: 'Tools & Modules' | 'Quick Actions' | 'Astra Cores' | 'Recent Chats';
  label: string;
  subtitle: string;
  keywords: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  effectiveRole,
  theme,
  threads,
  cores,
  onNavigate,
  onOpenStudioTool,
  onSelectThread,
  onLaunchCore,
  onNewChat,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = [
      {
        id: 'act-new-chat',
        group: 'Quick Actions',
        label: 'New NI Chat Session',
        subtitle: 'Start a fresh Neural Intelligence conversation',
        keywords: 'new chat blank ni message',
        icon: Plus,
        run: onNewChat,
      },
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: theme === 'dark' ? 'Switch to Alabaster Pearl (Light Mode)' : 'Switch to Velvet Obsidian (Dark Mode)',
        subtitle: 'Toggle Luxury Dual Theme instantly',
        keywords: 'theme dark light obsidian pearl mode toggle',
        icon: theme === 'dark' ? Sun : Moon,
        run: onToggleTheme,
      },
      {
        id: 'act-agent-mode',
        group: 'Quick Actions',
        label: 'Agent Mode (Micro-App Builder)',
        subtitle: '2-Step Micro-App & Web Page Builder, YouTube Producer, Photo Editor & Custom Agents',
        keywords: 'agent mode forge autonomous web builder youtube photo custom',
        icon: Workflow,
        run: () => onNavigate('agent'),
      },
      {
        id: 'tool-micro-tools',
        group: 'Tools & Modules',
        label: 'Astra Micro-Tools (8 Zero-Token Utilities)',
        subtitle: 'Compressor, Evidence Editor, Script Timer, QR, Palette, Password, Diff & Units',
        keywords: 'micro tools compressor qr password diff palette script timer calculator units zero token',
        icon: Wrench,
        run: () => onOpenStudioTool('micro-tools'),
      },
      {
        id: 'tool-kanban',
        group: 'Tools & Modules',
        label: 'Astra Kanban Idea Board (Projects)',
        subtitle: 'Ideas -> In Progress -> Done workflow board',
        keywords: 'kanban projects board ideas workflow tasks',
        icon: Kanban,
        run: () => onNavigate('projects'),
      },
      {
        id: 'tool-lens',
        group: 'Tools & Modules',
        label: 'Astra Lens Vision (Image & Screenshot)',
        subtitle: 'Upload photo, book page, code error, or creator screenshot',
        keywords: 'lens vision image photo screenshot flashcards quiz debug audit',
        icon: Camera,
        run: () => onOpenStudioTool('lens'),
      },
      {
        id: 'tool-templates',
        group: 'Tools & Modules',
        label: 'Astra Daily Templates',
        subtitle: 'Resume, Pro Email, Exam Notes, Diet, Pitch & Reply Wingman',
        keywords: 'templates resume cv email exam mcq diet workout pitch wingman reply',
        icon: ClipboardList,
        run: () => onOpenStudioTool('templates'),
      },
      {
        id: 'tool-prompt-studio',
        group: 'Tools & Modules',
        label: 'Astra Prompt Studio (0-Token Builder)',
        subtitle: 'Tap Goal + Tone + Audience + Format chips offline',
        keywords: 'prompt studio builder chips zero token offline',
        icon: Sliders,
        run: () => onOpenStudioTool('prompt-studio'),
      },
      {
        id: 'tool-snippets',
        group: 'Tools & Modules',
        label: 'Astra Snippets Vault (0-Token Quick Copy)',
        subtitle: 'Offline reusable hashtags, bios, signatures & code',
        keywords: 'snippets vault hashtags bios signatures copy offline',
        icon: Scissors,
        run: () => onOpenStudioTool('snippets'),
      },
      {
        id: 'tool-chat',
        group: 'Tools & Modules',
        label: 'NI Chat',
        subtitle: 'All-India Polyglot, @Cores, /SlashHacks & Vision',
        keywords: 'chat ni polyglot conversation',
        icon: MessageSquare,
        run: () => onNavigate('chat'),
      },
      {
        id: 'tool-home',
        group: 'Tools & Modules',
        label: 'Home Workspace',
        subtitle: 'Flagship overview & launchpad',
        keywords: 'home dashboard overview',
        icon: Home,
        run: () => onNavigate('home'),
      },
      {
        id: 'tool-spark',
        group: 'Tools & Modules',
        label: 'Astra Spark Arena (1–100 Brain Games)',
        subtitle: 'Mirror Shift, Rule Breaker & Gravity Flip (Unlimited)',
        keywords: 'spark games puzzle mirror shift rule breaker gravity flip',
        icon: Zap,
        run: () => onNavigate('spark'),
      },
      {
        id: 'tool-war-room',
        group: 'Tools & Modules',
        label: 'Astra War Room',
        subtitle: 'Strategist, Skeptic & Builder debate -> Executive Verdict',
        keywords: 'war room debate verdict',
        icon: Gavel,
        run: () => onOpenStudioTool('war-room'),
      },
      {
        id: 'tool-multiplier',
        group: 'Tools & Modules',
        label: '1→10 Creator Multiplier',
        subtitle: 'Script, 3 Hooks, IG Carousel, LinkedIn & SEO Titles',
        keywords: 'multiplier creator script hooks carousel seo',
        icon: Layers,
        run: () => onOpenStudioTool('multiplier'),
      },
      {
        id: 'tool-lab',
        group: 'Tools & Modules',
        label: 'Astra Lab (Live Web Builder)',
        subtitle: 'Interactive HTML/CSS/JS live sandbox preview',
        keywords: 'lab html preview builder code',
        icon: Code2,
        run: () => onOpenStudioTool('lab'),
      },
      {
        id: 'tool-xml',
        group: 'Tools & Modules',
        label: 'Alight Motion .XML & CapCut Studio',
        subtitle: 'Download motion presets & CapCut edit blueprints',
        keywords: 'xml alight motion capcut reel',
        icon: Film,
        run: () => onOpenStudioTool('xml'),
      },
      {
        id: 'tool-prompt-architect',
        group: 'Tools & Modules',
        label: 'Prompt Architect',
        subtitle: 'Raw thought -> Cinematic Photo, Video & Coding master prompts',
        keywords: 'prompt architect cinematic photo video coding',
        icon: Wand2,
        run: () => onOpenStudioTool('prompt-architect'),
      },
      {
        id: 'tool-live-voice',
        group: 'Tools & Modules',
        label: 'Astra Live Voice (BETA)',
        subtitle: 'Hands-free voice conversation with Liquid-Metal Orb',
        keywords: 'voice live orb speech audio',
        icon: Mic,
        run: () => onNavigate('live-voice'),
      },
      {
        id: 'tool-focus-hud',
        group: 'Tools & Modules',
        label: 'Astra Focus HUD',
        subtitle: 'Pomodoro + offline Rain & Deep Space ambient synth',
        keywords: 'focus hud pomodoro rain ambient timer',
        icon: Headphones,
        run: () => onNavigate('focus-hud'),
      },
      {
        id: 'tool-vault',
        group: 'Tools & Modules',
        label: effectiveRole === 'MEMBER' ? 'Library' : 'Vault',
        subtitle: 'Saved code, scripts, docs & prompts',
        keywords: 'vault library saved archive',
        icon: Archive,
        run: () => onNavigate('vault'),
      },
      {
        id: 'tool-upgrade',
        group: 'Tools & Modules',
        label: 'Upgrade Neural Power (Pro / Ultra Waitlist)',
        subtitle: 'Plans, Jan 2027 countdown & waitlist access',
        keywords: 'upgrade pro ultra pricing waitlist',
        icon: Star,
        run: () => onNavigate('upgrade'),
      },
      {
        id: 'tool-settings',
        group: 'Tools & Modules',
        label: 'Settings, Neural Twin, Referrals & Admin Console',
        subtitle: 'Themes, Voices, Neural Twin, Invite & Admin Control',
        keywords: 'settings admin console neural twin referral invite voice',
        icon: Settings,
        run: () => onNavigate('settings'),
      },
    ];

    for (const core of cores) {
      list.push({
        id: `core-${core.id}`,
        group: 'Astra Cores',
        label: `@${core.handle} · ${core.name}`,
        subtitle: core.tagline,
        keywords: `core ${core.handle} ${core.name} ${core.category} ${core.tagline}`,
        icon: Cpu,
        run: () => onLaunchCore(core.id),
      });
    }

    const roleThreads = threads
      .filter((t) => t.roleScope === effectiveRole)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 8);

    for (const t of roleThreads) {
      list.push({
        id: `thread-${t.id}`,
        group: 'Recent Chats',
        label: t.title,
        subtitle: `${t.messages.length} messages · NI Chat`,
        keywords: `chat thread ${t.title}`,
        icon: MessageSquare,
        run: () => onSelectThread(t.id),
      });
    }

    return list;
  }, [
    cores,
    effectiveRole,
    onLaunchCore,
    onNavigate,
    onNewChat,
    onOpenStudioTool,
    onSelectThread,
    onToggleTheme,
    theme,
    threads,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    return entries
      .filter(
        (e) =>
          e.label.toLowerCase().includes(q) ||
          e.subtitle.toLowerCase().includes(q) ||
          e.keywords.toLowerCase().includes(q),
      )
      .slice(0, 16);
  }, [entries, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  function executeEntry(entry: PaletteEntry | undefined) {
    if (!entry) return;
    entry.run();
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Astra Global Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-md p-4 pt-[10vh]"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedIndex((i) => Math.max(0, i - 1));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          executeEntry(filtered[selectedIndex]);
        }
      }}
    >
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0" />
      <div className="liquid-glass-elevated liquid-rim-gold relative z-10 w-full max-w-xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-black/10 dark:border-white/10">
          <Search className="h-4 w-4 astra-text-gold shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any Chat, @Core, Astra Lens, Daily Template, Game, or Theme..."
            aria-label="Search Astra Command Palette"
            className="flex-1 bg-transparent text-sm astra-text-primary placeholder:astra-text-muted focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] font-mono text-[10px] astra-text-muted">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="h-8 w-8 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center astra-text-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs astra-text-muted">
              No matching Astra tools, @Cores, or chats found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeEntry(item)}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E8B84B]/16 border border-[#D4AF7A]/45'
                      : 'border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-black/8 dark:border-white/10 flex items-center justify-center astra-text-gold shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold astra-text-primary truncate">
                        {item.label}
                      </div>
                      <div className="text-[11px] astra-text-muted truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] astra-text-muted shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-black/8 dark:border-white/[0.08] flex items-center justify-between font-mono text-[10px] astra-text-muted">
          <span>↑↓ Navigate · Enter Launch</span>
          <span>ASTRA COMMAND PALETTE · ⌘K / CTRL+K</span>
        </div>
      </div>
    </div>
  );
}
