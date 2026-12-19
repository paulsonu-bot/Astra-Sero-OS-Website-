import { useState, type FormEvent } from 'react';
import { Check, Copy, FileArchive, FileSpreadsheet, Plus, Search, Share2, Trash2, X } from 'lucide-react';
import { downloadVaultZip, exportMarkdownToXlsx } from '../lib/docTools';
import { RichMarkdown } from './RichMarkdown';
import type { AstraDropPayload, UserRole, VaultCategory, VaultItem } from '../lib/types';

interface VaultViewProps {
  effectiveRole: UserRole;
  items: VaultItem[];
  onAddItem: (title: string, category: VaultCategory, content: string, tags: string[]) => void;
  onDeleteItem: (id: string) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

const CATEGORIES: Array<'All' | VaultCategory> = ['All', 'Code', 'Scripts', 'Docs', 'Prompts'];

export function VaultView({
  effectiveRole,
  items,
  onAddItem,
  onDeleteItem,
  onCreateDrop,
}: VaultViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | VaultCategory>('All');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [newCategory, setNewCategory] = useState<VaultCategory>('Prompts');
  const [content, setContent] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bundlingZip, setBundlingZip] = useState(false);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleDownloadZip() {
    const chosen =
      selectedIds.length > 0
        ? items.filter((it) => selectedIds.includes(it.id))
        : filtered;
    if (chosen.length === 0) return;
    setBundlingZip(true);
    try {
      await downloadVaultZip(chosen, 'astra-vault-bundle');
    } finally {
      setBundlingZip(false);
    }
  }

  const q = search.trim().toLowerCase();
  const filtered = items.filter((item) => {
    const matchesCat = category === 'All' || item.category === category;
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q));
    return matchesCat && matchesQuery;
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    onAddItem(title.trim(), newCategory, content.trim(), tags);
    setTitle('');
    setContent('');
    setTagsInput('');
    setCreating(false);
  }

  async function handleCopy(item: VaultItem) {
    try {
      await navigator.clipboard.writeText(item.content);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 lg:pb-12 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
            PERSISTENT ARCHIVE · {effectiveRole}
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            {effectiveRole === 'MEMBER' ? 'Library' : 'Vault & Library'}
          </h1>
          <p className="mt-1 text-sm astra-text-secondary">
            Searchable repository for saved code blocks, scripts, documents, and reusable Neural Intelligence prompts.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            disabled={bundlingZip || filtered.length === 0}
            onClick={handleDownloadZip}
            className="h-11 px-4 rounded-[14px] border border-[#D4AF7A]/45 bg-[#D4AF7A]/12 hover:bg-[#D4AF7A]/22 text-xs font-medium astra-text-gold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45"
          >
            <FileArchive className="h-4 w-4" />
            <span>
              {bundlingZip
                ? 'Bundling...'
                : selectedIds.length > 0
                  ? `Download .ZIP (${selectedIds.length})`
                  : 'Download .ZIP'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="btn-metallic-gold h-11 px-5 rounded-[14px] text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>+ New</span>
          </button>
        </div>
      </header>

      {/* Search + Category Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved code, scripts, docs, or prompts..."
            aria-label="Search Vault items"
            className="w-full h-11 rounded-[14px] astra-input pl-10 pr-4 text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`h-10 px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                category === cat
                  ? 'btn-metallic-gold'
                  : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/10 dark:border-white/10 astra-text-secondary'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Vault Items Grid (Rich Markdown rendered cleanly — zero raw ** stars) */}
      {filtered.length === 0 ? (
        <div className="liquid-glass-subtle p-10 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold astra-text-primary">
            No matching Vault entries
          </h2>
          <p className="text-sm astra-text-muted">
            Save responses directly from NI Chat or create a new Vault artifact right now.
          </p>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="btn-metallic-gold h-10 px-5 rounded-xl text-xs cursor-pointer"
          >
            Create Vault Item
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <article key={item.id} className="liquid-glass p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      aria-label={`Select ${item.title} for ZIP export`}
                      className="mt-1 h-4 w-4 accent-[#E8B84B] cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] astra-text-gold">
                        {item.category}
                        {item.tags.length > 0 ? ` · ${item.tags.join(' / ')}` : ''}
                      </div>
                      <h2 className="mt-1 font-display text-base font-semibold astra-text-primary truncate">
                        {item.title}
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => exportMarkdownToXlsx(item.content, item.title)}
                      title="Export as formatted Excel (.xlsx)"
                      aria-label={`Export ${item.title} to Excel`}
                      className="h-8 px-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[11px] astra-text-secondary flex items-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 astra-text-gold" />
                      <span className="hidden sm:inline">.xlsx</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCreateDrop({
                          title: item.title,
                          badge: `ASTRA VAULT · ${item.category.toUpperCase()}`,
                          subtitle: item.tags.join(' · ').toUpperCase() || 'SAVED ARCHIVE',
                          body: item.content,
                        })
                      }
                      aria-label={`Create Astra Drop for ${item.title}`}
                      className="h-8 w-8 rounded-lg bg-[#D4AF7A]/14 hover:bg-[#D4AF7A]/24 border border-[#D4AF7A]/35 astra-text-gold flex items-center justify-center cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      aria-label={`Copy ${item.title}`}
                      className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-xs astra-text-primary flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-3.5 w-3.5 astra-text-gold" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="h-8 w-8 rounded-lg bg-black/[0.04] dark:bg-white/[0.04] hover:bg-red-500/15 astra-text-muted hover:text-red-500 dark:hover:text-red-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-black/[0.025] dark:bg-white/[0.03] border border-black/8 dark:border-white/[0.07] max-h-60 overflow-y-auto select-text">
                  <RichMarkdown content={item.content} />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* New Vault Item Modal */}
      {creating && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-vault-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
              <h2 id="new-vault-title" className="font-display text-lg font-semibold astra-text-primary">
                New Vault Entry
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                aria-label="Close new vault modal"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs astra-text-secondary mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Launch Video Script"
                  className="w-full h-10 rounded-xl astra-input px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as VaultCategory)}
                    className="w-full h-10 rounded-xl astra-input px-3 text-sm"
                  >
                    <option value="Code">Code</option>
                    <option value="Scripts">Scripts</option>
                    <option value="Docs">Docs</option>
                    <option value="Prompts">Prompts</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Tags (comma separated)</label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="architecture, launch"
                    className="w-full h-10 rounded-xl astra-input px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs astra-text-secondary mb-1">Content (Markdown supported)</label>
                <textarea
                  rows={5}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste code, script, document, or prompt template..."
                  className="w-full rounded-xl astra-input p-3 font-mono text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="h-10 px-4 rounded-xl text-xs astra-text-secondary hover:bg-black/[0.05] dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs cursor-pointer"
                >
                  Save to Vault
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
