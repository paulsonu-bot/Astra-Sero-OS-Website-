import { useState, type DragEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FolderPlus,
  Lightbulb,
  Plus,
  Rocket,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { RichMarkdown } from './RichMarkdown';
import type { KanbanCard, KanbanColumnId, UserRole, WorkspaceProject } from '../lib/types';

interface ProjectsKanbanViewProps {
  effectiveRole: UserRole;
  projects: WorkspaceProject[];
  activeProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onCreateProject: (name: string) => void;
  cards: KanbanCard[];
  onAddCard: (
    title: string,
    content: string,
    column: KanbanColumnId,
    source?: KanbanCard['source'],
    priority?: KanbanCard['priority'],
  ) => void;
  onMoveCard: (cardId: string, nextColumn: KanbanColumnId) => void;
  onDeleteCard: (cardId: string) => void;
}

const COLUMNS: Array<{
  id: KanbanColumnId;
  label: string;
  subtitle: string;
  icon: typeof Lightbulb;
}> = [
  { id: 'ideas', label: 'Ideas', subtitle: 'Backlog & creative sparks', icon: Lightbulb },
  { id: 'in-progress', label: 'In Progress', subtitle: 'Active builds & drafts', icon: Rocket },
  { id: 'done', label: 'Done / Published', subtitle: 'Shipped deliverables', icon: CheckCircle2 },
];

export function ProjectsKanbanView({
  effectiveRole,
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  cards,
  onAddCard,
  onMoveCard,
  onDeleteCard,
}: ProjectsKanbanViewProps) {
  const [search, setSearch] = useState('');
  const [addingCard, setAddingCard] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCol, setNewCol] = useState<KanbanColumnId>('ideas');
  const [newPriority, setNewPriority] = useState<'Normal' | 'High'>('Normal');
  const [newProjectInput, setNewProjectInput] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KanbanColumnId | null>(null);
  const [expandedCard, setExpandedCard] = useState<KanbanCard | null>(null);

  const roleProjects = projects.filter((p) => p.roleScope === effectiveRole);
  const q = search.trim().toLowerCase();

  const visibleCards = cards.filter((c) => {
    if (c.roleScope !== effectiveRole) return false;
    if (activeProjectId && c.projectId !== activeProjectId) return false;
    if (q && !c.title.toLowerCase().includes(q) && !c.content.toLowerCase().includes(q)) return false;
    return true;
  });

  function handleSubmitCard(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddCard(newTitle.trim(), newContent.trim() || newTitle.trim(), newCol, 'Manual', newPriority);
    setNewTitle('');
    setNewContent('');
    setNewCol('ideas');
    setNewPriority('Normal');
    setAddingCard(false);
  }

  function handleDragStart(e: DragEvent<HTMLDivElement>, cardId: string) {
    setDraggingId(cardId);
    e.dataTransfer.setData('text/plain', cardId);
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDrop(e: DragEvent<HTMLElement>, targetCol: KanbanColumnId) {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    if (id) {
      onMoveCard(id, targetCol);
    }
    setDraggingId(null);
    setDragOverCol(null);
  }

  function moveStep(card: KanbanCard, dir: -1 | 1) {
    const order: KanbanColumnId[] = ['ideas', 'in-progress', 'done'];
    const idx = order.indexOf(card.column);
    const next = order[idx + dir];
    if (next) onMoveCard(card.id, next);
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-32 lg:pb-12 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
            PROJECTS &amp; WORKFLOW · {effectiveRole}
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            Astra Kanban Idea Board
          </h1>
          <p className="mt-1 text-sm astra-text-secondary">
            Move outputs from Agent Forge and NI Chat cleanly from Ideas to In Progress to Done / Published.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddingCard(true)}
          className="btn-metallic-gold h-11 px-5 rounded-[14px] text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>New Kanban Card</span>
        </button>
      </header>

      {/* Project Filter + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectProject(null)}
            className={`h-9 px-3.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
              activeProjectId === null
                ? 'btn-metallic-gold'
                : 'bg-black/[0.04] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 astra-text-secondary'
            }`}
          >
            All Projects
          </button>
          {roleProjects.map((proj) => (
            <button
              key={proj.id}
              type="button"
              onClick={() => onSelectProject(proj.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                activeProjectId === proj.id
                  ? 'btn-metallic-gold'
                  : 'bg-black/[0.04] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 astra-text-secondary'
              }`}
            >
              {proj.name}
            </button>
          ))}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newProjectInput.trim()) return;
              onCreateProject(newProjectInput.trim());
              setNewProjectInput('');
            }}
            className="inline-flex items-center gap-1.5"
          >
            <input
              type="text"
              value={newProjectInput}
              onChange={(e) => setNewProjectInput(e.target.value)}
              placeholder="+ Project folder..."
              className="astra-input h-9 w-36 rounded-xl px-3 text-xs"
            />
            {newProjectInput.trim() && (
              <button
                type="submit"
                aria-label="Create project"
                className="h-9 w-9 rounded-xl bg-[#E8B84B]/20 border border-[#D4AF7A]/40 astra-text-gold flex items-center justify-center cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter Kanban cards..."
            className="astra-input w-full h-9 rounded-xl pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      {/* 3-Column Liquid Glass Kanban Board */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {COLUMNS.map((col) => {
          const Icon = col.icon;
          const colCards = visibleCards
            .filter((c) => c.column === col.id)
            .sort((a, b) => b.updatedAt - a.updatedAt);

          return (
            <section
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol(col.id);
              }}
              onDragLeave={() => setDragOverCol((prev) => (prev === col.id ? null : prev))}
              onDrop={(e) => handleDrop(e, col.id)}
              className={`liquid-glass p-4 space-y-3 min-h-[340px] transition-colors ${
                dragOverCol === col.id ? 'border-[#E8B84B] bg-[#E8B84B]/[0.06]' : ''
              }`}
            >
              <div className="flex items-center justify-between pb-2.5 border-b border-black/8 dark:border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/35 flex items-center justify-center astra-text-gold">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-semibold astra-text-primary">{col.label}</h2>
                    <p className="text-[11px] astra-text-muted">{col.subtitle}</p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold astra-text-gold tabular-nums">
                  {colCards.length}
                </span>
              </div>

              {colCards.length === 0 ? (
                <div className="rounded-xl border border-dashed border-black/12 dark:border-white/12 p-6 text-center text-xs astra-text-muted">
                  Drag cards here or click &ldquo;+ Save to Kanban&rdquo; from NI Chat or Agent Mode.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {colCards.map((card) => (
                    <div
                      key={card.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, card.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverCol(null);
                      }}
                      className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.035] hover:border-[#D4AF7A]/45 border border-black/10 dark:border-white/[0.08] p-3.5 space-y-2.5 transition-colors cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedCard(card)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-[10px] font-mono astra-text-gold flex items-center gap-1.5">
                            <span>{card.source}</span>
                            {card.priority === 'High' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-500">High Priority</span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-1 font-display text-sm font-semibold astra-text-primary leading-snug">
                            {card.title}
                          </h3>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          aria-label={`Delete ${card.title}`}
                          className="h-7 w-7 rounded-lg hover:bg-red-500/15 astra-text-muted hover:text-red-500 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p
                        onClick={() => setExpandedCard(card)}
                        className="text-xs astra-text-secondary line-clamp-3 leading-relaxed cursor-pointer"
                      >
                        {card.content.replace(/[#*`]/g, '')}
                      </p>

                      <div className="pt-2 border-t border-black/6 dark:border-white/[0.06] flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => setExpandedCard(card)}
                          className="text-[11px] font-medium astra-text-gold hover:opacity-80 cursor-pointer"
                        >
                          Open Brief
                        </button>
                        <div className="flex items-center gap-1">
                          {col.id !== 'ideas' && (
                            <button
                              type="button"
                              onClick={() => moveStep(card, -1)}
                              aria-label="Move card left"
                              className="h-7 px-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[10px] astra-text-secondary flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowLeft className="h-3 w-3" />
                              <span>Back</span>
                            </button>
                          )}
                          {col.id !== 'done' && (
                            <button
                              type="button"
                              onClick={() => moveStep(card, 1)}
                              aria-label="Move card right"
                              className="h-7 px-2 rounded-lg bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 text-[10px] font-medium astra-text-gold flex items-center gap-1 cursor-pointer"
                            >
                              <span>{col.id === 'ideas' ? 'Start' : 'Ship'}</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Add Card Modal */}
      {addingCard && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
              <h2 className="font-display text-lg font-semibold astra-text-primary">New Kanban Card</h2>
              <button
                type="button"
                onClick={() => setAddingCard(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/5 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitCard} className="p-6 space-y-4">
              <div>
                <label className="block text-xs astra-text-secondary mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Launch Creator Reel Series"
                  className="astra-input w-full h-10 rounded-xl px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Column</label>
                  <select
                    value={newCol}
                    onChange={(e) => setNewCol(e.target.value as KanbanColumnId)}
                    className="astra-input w-full h-10 rounded-xl px-3 text-sm"
                  >
                    <option value="ideas">Ideas</option>
                    <option value="in-progress">In Progress</option>
                    <option value="done">Done / Published</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as 'Normal' | 'High')}
                    className="astra-input w-full h-10 rounded-xl px-3 text-sm"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High Priority</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs astra-text-secondary mb-1">Brief / Notes (Markdown)</label>
                <textarea
                  rows={4}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Add key milestones, scripts, or links..."
                  className="astra-input w-full rounded-xl p-3 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddingCard(false)}
                  className="h-10 px-4 rounded-xl text-xs astra-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold cursor-pointer">
                  Save to Board
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Expanded Card Reader Modal */}
      {expandedCard && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
              <div className="min-w-0">
                <div className="font-mono text-[10px] astra-text-gold">
                  {expandedCard.source} · {expandedCard.column.toUpperCase()}
                </div>
                <h2 className="font-display text-lg font-semibold astra-text-primary truncate">
                  {expandedCard.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setExpandedCard(null)}
                aria-label="Close card details"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/5 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto text-sm astra-text-primary select-text">
              <RichMarkdown content={expandedCard.content} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
