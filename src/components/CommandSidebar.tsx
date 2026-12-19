import { useRef, useState } from 'react';
import {
  Archive,
  Bookmark,
  Bot,
  Check,
  Cpu,
  Edit3,
  FolderPlus,
  Headphones,
  Home,
  Kanban,
  Layers,
  MessageSquare,
  Mic,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import { AstraLogo } from './AstraLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { UI_COPY } from '../lib/constants';
import type {
  AppLanguage,
  AstraCore,
  ChatThread,
  CustomAgentConfig,
  MainTab,
  PinnedFact,
  UserRole,
  UserSession,
  WorkspaceProject,
} from '../lib/types';

interface CommandSidebarProps {
  open: boolean;
  desktopCollapsed?: boolean;
  onClose: () => void;
  session: UserSession;
  effectiveRole: UserRole;
  activeTab: MainTab;
  language: AppLanguage;
  freeSparks: number;
  freeSparkLimit: number;
  sparkResetText?: string | null;
  guestSparksRemaining?: number;
  onOpenGuestUpgrade?: () => void;
  cores: AstraCore[];
  facts: PinnedFact[];
  projects: WorkspaceProject[];
  threads: ChatThread[];
  activeThreadId: string | null;
  activeProjectId: string | null;
  onNavigate: (tab: MainTab) => void;
  onNewChat: (coreId?: string | null) => void;
  onSelectThread: (threadId: string) => void;
  onTogglePinThread: (threadId: string) => void;
  onRenameThread: (threadId: string, title: string) => void;
  onDeleteThread: (threadId: string) => void;
  onCreateProject: (name: string) => void;
  onSelectProject: (projectId: string | null) => void;
  onDeleteProject: (projectId: string) => void;
  onAddFact: (text: string) => void;
  onDeleteFact: (factId: string) => void;
  onOpenNewCore: () => void;
  customAgents?: CustomAgentConfig[];
  onLaunchCustomAgent?: (agentId: string) => void;
}

export function CommandSidebar({
  open,
  desktopCollapsed = false,
  onClose,
  session,
  effectiveRole,
  activeTab,
  language,
  freeSparks,
  freeSparkLimit,
  sparkResetText = null,
  guestSparksRemaining = 3,
  onOpenGuestUpgrade,
  cores,
  facts,
  projects,
  threads,
  activeThreadId,
  activeProjectId,
  onNavigate,
  onNewChat,
  onSelectThread,
  onTogglePinThread,
  onRenameThread,
  onDeleteThread,
  onCreateProject,
  onSelectProject,
  onDeleteProject,
  onAddFact,
  onDeleteFact,
  onOpenNewCore,
  customAgents = [],
  onLaunchCustomAgent,
}: CommandSidebarProps) {
  const [search, setSearch] = useState('');
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [addingFact, setAddingFact] = useState(false);
  const [newFactText, setNewFactText] = useState('');
  const [showAllPinnedCores, setShowAllPinnedCores] = useState(false);
  const swipeStartXRef = useRef<number | null>(null);

  const copy = UI_COPY[language];
  const q = search.trim().toLowerCase();

  const allPinnedCores = cores.filter((c) => c.pinned).slice(0, 6);
  const pinnedCores = showAllPinnedCores ? allPinnedCores : allPinnedCores.slice(0, 3);
  const roleProjects = projects.filter((p) => p.roleScope === effectiveRole);
  const roleFacts = facts.filter(
    (f) => f.roleScope === effectiveRole && (!q || f.text.toLowerCase().includes(q)),
  );
  const roleThreads = threads
    .filter((t) => t.roleScope === effectiveRole)
    .filter((t) => (!activeProjectId ? true : t.projectId === activeProjectId))
    .filter((t) => (!q ? true : t.title.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

  const roleCustomAgents = customAgents.filter((a) => a.roleScope === effectiveRole);

  const navItems: Array<{ id: MainTab; label: string; icon: typeof Home; badge?: 'LIVE' | 'BETA' }> =
    effectiveRole === 'MEMBER'
      ? [
          { id: 'home', label: 'Create', icon: Sparkles },
          { id: 'agent', label: 'Agent Mode', icon: Workflow, badge: 'LIVE' },
          { id: 'chat', label: 'NI Chat', icon: MessageSquare },
          { id: 'projects', label: 'Kanban Board', icon: Kanban, badge: 'LIVE' },
          { id: 'studio', label: 'Studio', icon: Layers },
          { id: 'vault', label: 'Library', icon: Archive },
          { id: 'live-voice', label: 'Astra Live Voice', icon: Mic, badge: 'BETA' },
          { id: 'focus-hud', label: 'Astra Focus HUD', icon: Headphones, badge: 'LIVE' },
        ]
      : [
          { id: 'home', label: 'Home', icon: Home },
          { id: 'agent', label: 'Agent Mode', icon: Workflow, badge: 'LIVE' },
          { id: 'chat', label: 'NI Chat', icon: MessageSquare },
          { id: 'projects', label: 'Kanban Board', icon: Kanban, badge: 'LIVE' },
          { id: 'studio', label: 'Studio', icon: Layers },
          { id: 'cores', label: 'Cores', icon: Cpu },
          { id: 'vault', label: 'Vault', icon: Archive },
          { id: 'live-voice', label: 'Astra Live Voice', icon: Mic, badge: 'BETA' },
          { id: 'focus-hud', label: 'Astra Focus HUD', icon: Headphones, badge: 'LIVE' },
        ];

  function commitRename(id: string) {
    if (editingTitle.trim()) {
      onRenameThread(id, editingTitle.trim());
    }
    setEditingThreadId(null);
    setEditingTitle('');
  }

  function submitProject() {
    if (newProjectName.trim()) {
      onCreateProject(newProjectName.trim());
      setNewProjectName('');
      setAddingProject(false);
    }
  }

  function submitFact() {
    if (newFactText.trim()) {
      onAddFact(newFactText.trim());
      setNewFactText('');
      setAddingFact(false);
    }
  }

  const sidebarContent = (
    <div className="astra-surface-sidebar flex h-full flex-col overflow-hidden border-r astra-text-primary">
      {/* Brand + Mobile Close */}
      <div className="shrink-0 flex items-center justify-between px-4 pt-4 pb-3 border-b border-black/[0.07] dark:border-white/[0.07]">
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            onClose();
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <AstraLogo size={34} />
          <div>
            <div className="font-display text-xs font-semibold tracking-[0.26em] astra-text-primary">
              ASTRA SERO
            </div>
            <div className="font-mono text-[9px] tracking-[0.18em] astra-text-gold">
              NEURAL INTELLIGENCE
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="lg:hidden h-9 w-9 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center astra-text-muted cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Gold CTA + Search */}
      <div className="shrink-0 p-3.5 space-y-2.5 border-b border-black/[0.07] dark:border-white/[0.07]">
        <button
          type="button"
          onClick={() => {
            onNewChat(null);
            onClose();
          }}
          className="btn-metallic-gold w-full h-11 rounded-[14px] text-xs tracking-[0.14em] font-display flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>{copy.newChat}</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 astra-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label="Search sidebar"
            className="astra-input w-full h-9 rounded-xl pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {/* Scrollable Command Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-2.5 pb-6 space-y-4">
        <nav aria-label="Workspace destinations" className="grid grid-cols-1 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                className={`h-8 px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#E8B84B]/16 astra-text-gold border border-[#B88622]/35 dark:border-[#E8B84B]/35'
                    : 'astra-text-secondary hover:bg-black/[0.04] dark:hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md font-mono text-[9px] font-semibold shrink-0 ${
                      item.badge === 'LIVE' ? 'badge-live' : 'badge-beta'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Saved Custom Autonomous Agents */}
        {roleCustomAgents.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[11px] font-medium astra-text-muted">Saved Custom Agents</span>
              <button
                type="button"
                onClick={() => {
                  onNavigate('agent');
                  onClose();
                }}
                className="text-[11px] font-medium astra-text-gold hover:opacity-80 cursor-pointer"
              >
                Open Forge
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {roleCustomAgents.slice(0, 6).map((ag) => (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => {
                    onLaunchCustomAgent?.(ag.id);
                    onClose();
                  }}
                  className="group w-full px-2.5 py-2 rounded-xl bg-black/[0.025] hover:bg-black/[0.06] dark:bg-white/[0.025] dark:hover:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.06] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <Bot className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium astra-text-primary truncate">{ag.name}</div>
                      <div className="font-mono text-[10px] astra-text-muted truncate">
                        {ag.category} · {ag.steps.length} steps
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono astra-text-gold opacity-80 group-hover:opacity-100 shrink-0">
                    Run
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Pinned Astra Cores */}
        <section>
          <div className="flex items-center justify-between mb-1.5 px-1">
            <span className="text-[11px] font-medium astra-text-muted">{copy.pinnedCores}</span>
            <div className="flex items-center gap-2">
              {allPinnedCores.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllPinnedCores((v) => !v)}
                  className="text-[10px] font-mono astra-text-muted hover:astra-text-gold cursor-pointer"
                >
                  {showAllPinnedCores ? 'Less' : `+${allPinnedCores.length - 3}`}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onOpenNewCore();
                  onClose();
                }}
                className="text-[11px] font-medium astra-text-gold hover:opacity-80 cursor-pointer"
              >
                + New Core
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-1">
            {pinnedCores.map((core) => (
              <button
                key={core.id}
                type="button"
                onClick={() => {
                  onNewChat(core.id);
                  onClose();
                }}
                className="group w-full px-2.5 py-1.5 rounded-xl bg-black/[0.025] hover:bg-black/[0.06] dark:bg-white/[0.025] dark:hover:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.06] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium astra-text-primary truncate">{core.name}</div>
                  <div className="font-mono text-[10px] astra-text-muted truncate">
                    @{core.handle} · {core.category}
                  </div>
                </div>
                <span className="text-[10px] font-mono astra-text-gold opacity-80 group-hover:opacity-100 shrink-0">
                  Launch
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Pinned Memory & Facts */}
        <section>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-medium astra-text-muted">{copy.pinnedMemory}</span>
            <button
              type="button"
              onClick={() => setAddingFact((v) => !v)}
              aria-label="Add pinned memory fact"
              className="text-[11px] font-medium astra-text-gold hover:opacity-80 cursor-pointer"
            >
              + Add
            </button>
          </div>

          {addingFact && (
            <div className="mb-2 flex gap-1.5">
              <input
                type="text"
                value={newFactText}
                onChange={(e) => setNewFactText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitFact()}
                placeholder="Pin a workspace fact..."
                className="astra-input flex-1 h-8 rounded-lg px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={submitFact}
                aria-label="Save pinned fact"
                className="h-8 px-2.5 rounded-lg bg-[#E8B84B] text-[#090A0D] text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          )}

          {roleFacts.length === 0 ? (
            <p className="px-2 py-2 text-[11px] astra-text-muted rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.05] dark:border-white/[0.05]">
              Pin facts from NI Chat to keep persistent memory active.
            </p>
          ) : (
            <div className="space-y-1.5">
              {roleFacts.slice(0, 5).map((fact) => (
                <div
                  key={fact.id}
                  className="group flex items-start gap-2 rounded-xl bg-black/[0.025] dark:bg-white/[0.025] border border-black/[0.07] dark:border-white/[0.06] px-2.5 py-2"
                >
                  <Bookmark className="h-3.5 w-3.5 astra-text-gold mt-0.5 shrink-0" />
                  <p className="flex-1 text-[11px] leading-snug astra-text-secondary line-clamp-2">
                    {fact.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => onDeleteFact(fact.id)}
                    aria-label={`Remove pinned fact: ${fact.text.slice(0, 20)}`}
                    className="opacity-60 hover:opacity-100 astra-text-muted hover:text-red-500 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Isolated Projects per active role */}
        <section>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-medium astra-text-muted">
              {copy.projects} · {effectiveRole}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onNavigate('projects');
                  onClose();
                }}
                className="text-[10px] font-medium astra-text-gold hover:opacity-80 cursor-pointer"
              >
                Kanban
              </button>
              <button
                type="button"
                onClick={() => setAddingProject((v) => !v)}
                aria-label="New project"
                className="astra-text-gold hover:opacity-80 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {addingProject && (
            <div className="mb-2 flex gap-1.5">
              <input
                type="text"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitProject()}
                placeholder="Project name..."
                className="astra-input flex-1 h-8 rounded-lg px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={submitProject}
                className="h-8 px-2.5 rounded-lg bg-[#E8B84B] text-[#090A0D] text-xs font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSelectProject(null)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                activeProjectId === null
                  ? 'bg-[#E8B84B]/18 astra-text-gold border border-[#B88622]/40'
                  : 'bg-black/[0.03] dark:bg-white/[0.03] astra-text-muted border border-black/10 dark:border-white/10'
              }`}
            >
              All
            </button>
            {roleProjects.map((proj) => (
              <div
                key={proj.id}
                className={`inline-flex items-center gap-1 rounded-lg border text-[11px] ${
                  activeProjectId === proj.id
                    ? 'bg-[#E8B84B]/18 astra-text-gold border-[#B88622]/40'
                    : 'bg-black/[0.03] dark:bg-white/[0.03] astra-text-muted border-black/10 dark:border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectProject(proj.id)}
                  className="px-2.5 py-1 font-medium cursor-pointer"
                >
                  {proj.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteProject(proj.id)}
                  aria-label={`Delete project ${proj.name}`}
                  className="pr-1.5 opacity-60 hover:opacity-100 hover:text-red-500 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Chats (Grouped: Pinned, Today, Yesterday, Earlier) */}
        <section>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-medium astra-text-muted">
              {copy.recentChats} ({roleThreads.length})
            </span>
          </div>

          {roleThreads.length === 0 ? (
            <p className="px-2 py-2.5 text-[11px] astra-text-muted rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.05] dark:border-white/[0.05]">
              No chats in this role scope yet. Start a new Neural Intelligence session above.
            </p>
          ) : (
            <div className="space-y-3">
              {(() => {
                const startOfToday = new Date();
                startOfToday.setHours(0, 0, 0, 0);
                const todayMs = startOfToday.getTime();
                const yesterdayMs = todayMs - 86_400_000;

                const pinnedGroup = roleThreads.filter((t) => t.pinned);
                const unpinned = roleThreads.filter((t) => !t.pinned);
                const todayGroup = unpinned.filter((t) => t.updatedAt >= todayMs);
                const yesterdayGroup = unpinned.filter(
                  (t) => t.updatedAt < todayMs && t.updatedAt >= yesterdayMs,
                );
                const earlierGroup = unpinned.filter((t) => t.updatedAt < yesterdayMs);

                const groups: Array<{ label: string; items: ChatThread[] }> = [
                  { label: 'Pinned', items: pinnedGroup },
                  { label: 'Today', items: todayGroup },
                  { label: 'Yesterday', items: yesterdayGroup },
                  { label: 'Earlier', items: earlierGroup },
                ].filter((g) => g.items.length > 0);

                return groups.map((group) => (
                  <div key={group.label} className="space-y-1">
                    <div className="px-2 font-mono text-[9.5px] uppercase tracking-[0.16em] astra-text-muted">
                      {group.label}
                    </div>
                    {group.items.map((thread) => {
                      const isSelected = thread.id === activeThreadId && activeTab === 'chat';
                      const isEditing = editingThreadId === thread.id;
                      return (
                        <div
                          key={thread.id}
                          className={`group flex items-center gap-1.5 rounded-xl px-2.5 py-2 border transition-colors ${
                            isSelected
                              ? 'bg-[#E8B84B]/12 border-[#C68B24]/40 astra-text-primary'
                              : 'bg-transparent border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.04] astra-text-secondary'
                          }`}
                        >
                          {isEditing ? (
                            <div className="flex flex-1 items-center gap-1">
                              <input
                                type="text"
                                value={editingTitle}
                                onChange={(e) => setEditingTitle(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && commitRename(thread.id)}
                                autoFocus
                                className="astra-input flex-1 h-7 rounded px-2 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => commitRename(thread.id)}
                                aria-label="Confirm rename"
                                className="h-7 w-7 flex items-center justify-center rounded bg-[#E8B84B] text-[#090A0D] cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectThread(thread.id);
                                  onClose();
                                }}
                                className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                              >
                                {thread.pinned && <Pin className="h-3 w-3 astra-text-gold shrink-0" />}
                                <span className="text-xs truncate">{thread.title}</span>
                              </button>
                              <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onTogglePinThread(thread.id)}
                                  aria-label={`Pin chat ${thread.title}`}
                                  className={`h-6 w-6 rounded flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer ${
                                    thread.pinned ? 'astra-text-gold' : 'astra-text-muted'
                                  }`}
                                >
                                  <Pin className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingThreadId(thread.id);
                                    setEditingTitle(thread.title);
                                  }}
                                  aria-label={`Rename chat ${thread.title}`}
                                  className="h-6 w-6 rounded flex items-center justify-center astra-text-muted hover:text-[var(--astra-text)] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteThread(thread.id)}
                                  aria-label={`Delete chat ${thread.title}`}
                                  className="h-6 w-6 rounded flex items-center justify-center astra-text-muted hover:text-red-500 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ));
              })()}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Pinned Profile Footer */}
      <div className="shrink-0 p-3.5 border-t border-black/[0.08] dark:border-white/[0.08] space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#E8B84B]/30 to-[#7C8AA5]/20 border border-[#B88622]/40 flex items-center justify-center font-display text-xs font-bold astra-text-gold shrink-0">
            {session.displayName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold astra-text-primary truncate">
                {session.displayName}
              </span>
              <span className="font-mono text-[10px] astra-text-muted shrink-0">
                {session.isGuest ? 'GUEST' : effectiveRole}
              </span>
            </div>
            {session.isGuest ? (
              <div className="font-mono text-[10px] astra-text-gold tabular-nums whitespace-nowrap">
                GUEST · {guestSparksRemaining}/3 Free Sparks
              </div>
            ) : (
              <div className="font-mono text-[10px] astra-text-gold tabular-nums truncate">
                {freeSparks}/{freeSparkLimit} Sparks · {sparkResetText || '6h Shield'}
              </div>
            )}
          </div>
        </div>

        <PWAInstallButton compact />

        {session.isGuest && onOpenGuestUpgrade ? (
          <button
            type="button"
            onClick={() => {
              onOpenGuestUpgrade();
              onClose();
            }}
            className="btn-metallic-gold w-full h-9 rounded-xl text-xs font-display tracking-[0.12em] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>INITIATE ASTRA</span>
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onNavigate('upgrade');
                onClose();
              }}
              className="h-9 rounded-xl bg-[#E8B84B]/16 hover:bg-[#E8B84B]/24 border border-[#B88622]/35 astra-text-gold text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Star className="h-3.5 w-3.5 fill-current" />
              <span>{copy.upgrade}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate('settings');
                onClose();
              }}
              className="h-9 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 astra-text-primary text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{copy.settings}</span>
            </button>
          </div>
        )}

        <div
          role="status"
          className="pt-1 flex items-center justify-center"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 font-mono text-[10px] text-[#16A34A] dark:text-emerald-300 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] shrink-0" aria-hidden="true" />
            <span>All Systems Operational • v4.0</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {!desktopCollapsed && (
        <aside className="hidden lg:flex lg:flex-col w-[280px] shrink-0 h-screen sticky top-0 z-20 overflow-hidden">
          {sidebarContent}
        </aside>
      )}

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />
          <aside
            onTouchStart={(e) => {
              swipeStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (swipeStartXRef.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? swipeStartXRef.current;
              if (endX - swipeStartXRef.current < -55) {
                onClose();
              }
              swipeStartXRef.current = null;
            }}
            className="relative z-10 w-[86vw] max-w-[310px] h-full overflow-hidden shadow-2xl"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
