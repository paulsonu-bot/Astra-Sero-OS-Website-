import { useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Plus, Scissors, Search, Trash2 } from 'lucide-react';
import type { SnippetCategory, SnippetItem } from '../lib/types';

interface SnippetsVaultViewProps {
  snippets: SnippetItem[];
  onAddSnippet: (title: string, category: SnippetCategory, content: string) => void;
  onDeleteSnippet: (id: string) => void;
}

const CATEGORIES: Array<'All' | SnippetCategory> = [
  'All',
  'Hashtags',
  'Bios',
  'Signatures',
  'Code',
  'Prompts',
];

export function SnippetsVaultView({
  snippets,
  onAddSnippet,
  onDeleteSnippet,
}: SnippetsVaultViewProps) {
  const [activeCategory, setActiveCategory] = useState<'All' | SnippetCategory>('All');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SnippetCategory>('Hashtags');
  const [content, setContent] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snippets.filter((s) => {
      if (activeCategory !== 'All' && s.category !== activeCategory) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [snippets, activeCategory, search]);

  async function handleCopy(item: SnippetItem) {
    try {
      await navigator.clipboard.writeText(item.content);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  }

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onAddSnippet(title.trim(), category, content.trim());
    setTitle('');
    setContent('');
    setAdding(false);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-live">0-TOKEN · OFFLINE</span>
            <span className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
              INSTANT 1-TAP CLIPBOARD VAULT
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            Astra Snippets Vault
          </h1>
          <p className="mt-1 text-sm astra-text-secondary">
            Save and 1-tap copy reusable hashtags, bios, signatures, prompts, and code blocks completely offline.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="btn-metallic-gold h-10 px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{adding ? 'Close Editor' : 'New Snippet'}</span>
        </button>
      </div>

      {adding && (
        <form onSubmit={handleCreate} className="liquid-glass p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Snippet title (e.g. YouTube Description Footer)"
              className="sm:col-span-2 h-10 rounded-xl astra-input px-3 text-xs"
            />
            <select
              aria-label="Snippet category"
              value={category}
              onChange={(e) => setCategory(e.target.value as SnippetCategory)}
              className="h-10 rounded-xl astra-input px-3 text-xs"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste hashtags, bio, signature, or code snippet..."
            className="w-full rounded-xl astra-input p-3 text-xs font-mono"
          />
          <div className="flex justify-end">
            <button type="submit" className="btn-metallic-gold h-9 px-5 rounded-xl text-xs cursor-pointer">
              Save Offline Snippet
            </button>
          </div>
        </form>
      )}

      {/* Search + Category Pills */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeCategory === cat
                  ? 'bg-[#D4AF7A]/18 border-[#D4AF7A]/45 astra-text-gold'
                  : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 astra-text-secondary'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 astra-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter snippets..."
            aria-label="Filter snippets"
            className="w-full h-9 rounded-xl astra-input pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {/* Snippets Grid */}
      {filtered.length === 0 ? (
        <div className="liquid-glass-subtle p-10 text-center text-xs astra-text-muted">
          No snippets match this filter. Tap New Snippet to save your first quick-copy block.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="liquid-glass-subtle p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Scissors className="h-3.5 w-3.5 astra-text-gold shrink-0" />
                    <h3 className="font-display text-sm font-semibold astra-text-primary truncate">
                      {item.title}
                    </h3>
                  </div>
                  <span className="font-mono text-[10px] astra-text-gold shrink-0">
                    {item.category}
                  </span>
                </div>
                <pre className="rounded-xl bg-black/[0.04] dark:bg-[#080A0F] border border-black/8 dark:border-white/10 p-3 font-mono text-xs astra-text-secondary whitespace-pre-wrap break-words max-h-36 overflow-y-auto">
                  {item.content}
                </pre>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(item)}
                  className="btn-metallic-gold flex-1 h-9 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedId === item.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedId === item.id ? 'Copied!' : '1-Tap Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSnippet(item.id)}
                  aria-label={`Delete snippet ${item.title}`}
                  className="h-9 w-9 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:text-red-500 flex items-center justify-center astra-text-muted cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
