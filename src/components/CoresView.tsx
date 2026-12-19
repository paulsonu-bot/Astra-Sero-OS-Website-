import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  MessageSquarePlus,
  Pin,
  Plus,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AstraCore } from '../lib/types';

interface CoresViewProps {
  cores: AstraCore[];
  onLaunchCore: (coreId: string) => void;
  onTogglePinCore: (coreId: string) => void;
  onAddCore: (core: AstraCore) => void;
  onDeleteCore: (coreId: string) => void;
  onStartCoreViaChat: () => void;
  initialOpenCreator?: boolean;
  onCreatorHandled?: () => void;
}

export function CoresView({
  cores,
  onLaunchCore,
  onTogglePinCore,
  onAddCore,
  onDeleteCore,
  onStartCoreViaChat,
  initialOpenCreator = false,
  onCreatorHandled,
}: CoresViewProps) {
  const [creatorOpen, setCreatorOpen] = useState(initialOpenCreator);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [category, setCategory] = useState('Custom');
  const [tagline, setTagline] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialOpenCreator) {
      setCreatorOpen(true);
      onCreatorHandled?.();
    }
  }, [initialOpenCreator, onCreatorHandled]);

  function showNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2800);
  }

  function handleExportCore(core: AstraCore) {
    const payload = JSON.stringify(
      {
        format: 'astra-core-v1',
        core: {
          name: core.name,
          handle: core.handle,
          tagline: core.tagline,
          category: core.category,
          systemPrompt: core.systemPrompt,
          accent: core.accent,
        },
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${core.handle.toLowerCase()}.astra`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice(`Exported ${core.handle.toLowerCase()}.astra`);
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const src = raw.core ?? raw;
      if (!src?.name || !src?.systemPrompt) {
        showNotice('Invalid .astra JSON file: missing name or systemPrompt.');
        return;
      }
      const imported: AstraCore = {
        id: `core-imp-${Date.now()}`,
        name: String(src.name).slice(0, 60),
        handle: String(src.handle || src.name.replace(/\W+/g, '')).slice(0, 24),
        tagline: String(src.tagline || 'Imported custom Neural Intelligence Core.').slice(0, 140),
        category: String(src.category || 'Imported').slice(0, 24),
        systemPrompt: String(src.systemPrompt).slice(0, 4000),
        accent: '#E8B84B',
        pinned: true,
        createdAt: Date.now(),
      };
      onAddCore(imported);
      showNotice(`Imported Astra Core: ${imported.name}`);
    } catch {
      showNotice('Could not parse .astra JSON file.');
    }
    e.target.value = '';
  }

  function handleCreateManual(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !systemPrompt.trim()) {
      showNotice('Enter a Core name and Neural Intelligence instructions.');
      return;
    }
    const cleanHandle = (handle.trim() || name.trim().replace(/\s+/g, '')).replace(/[^a-zA-Z0-9_-]/g, '');
    const created: AstraCore = {
      id: `core-custom-${Date.now()}`,
      name: name.trim(),
      handle: cleanHandle || 'CustomCore',
      tagline: tagline.trim() || 'Custom specialized Neural Intelligence persona.',
      category: category.trim() || 'Custom',
      systemPrompt: systemPrompt.trim(),
      accent: '#E8B84B',
      pinned: true,
      createdAt: Date.now(),
    };
    onAddCore(created);
    setName('');
    setHandle('');
    setTagline('');
    setSystemPrompt('');
    setCreatorOpen(false);
    showNotice(`Created @${created.handle}`);
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28 lg:pb-12 space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
            DISCOVERY HUB · SPECIALIZED PERSONAS
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            Astra Cores
          </h1>
          <p className="mt-1 text-sm astra-text-secondary">
            Launch official Master Cores or forge, import, and export custom `.astra` Neural Intelligence modules.
          </p>
        </div>
      </header>

      {notice && (
        <div className="rounded-xl liquid-glass border border-[#D4AF7A]/40 px-4 py-2.5 text-xs astra-text-gold">
          {notice}
        </div>
      )}

      {/* 3 Crisp Action Cards: Via Chat, Import, Manual */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={onStartCoreViaChat}
          className="liquid-glass-subtle p-5 text-left hover:border-[#D4AF7A]/45 transition-all active:scale-[0.98] flex flex-col justify-between gap-3 min-h-[132px] cursor-pointer"
        >
          <div className="h-10 w-10 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/35 flex items-center justify-center astra-text-gold">
            <MessageSquarePlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold astra-text-primary">Via Chat</h2>
            <p className="mt-1 text-xs astra-text-secondary leading-relaxed">
              Co-design a tailored Neural Intelligence Core interactively inside NI Chat.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => importRef.current?.click()}
          className="liquid-glass-subtle p-5 text-left hover:border-[#D4AF7A]/45 transition-all active:scale-[0.98] flex flex-col justify-between gap-3 min-h-[132px] cursor-pointer"
        >
          <div className="h-10 w-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 flex items-center justify-center astra-text-primary">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold astra-text-primary">Import</h2>
            <p className="mt-1 text-xs astra-text-secondary leading-relaxed">
              Load any portable `.astra` JSON Core file directly into your workspace.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCreatorOpen(true)}
          className="liquid-glass-subtle p-5 text-left hover:border-[#D4AF7A]/45 transition-all active:scale-[0.98] flex flex-col justify-between gap-3 min-h-[132px] cursor-pointer"
        >
          <div className="h-10 w-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 flex items-center justify-center astra-text-gold">
            <Sliders className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold astra-text-primary">Manual</h2>
            <p className="mt-1 text-xs astra-text-secondary leading-relaxed">
              Author exact system directives, handle, and domain focus from scratch.
            </p>
          </div>
        </button>

        <input
          ref={importRef}
          type="file"
          accept=".astra,.json"
          onChange={handleImportFile}
          className="hidden"
        />
      </section>

      {/* Master Cores + Custom Cores Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold astra-text-primary">
            Official Master Cores &amp; Library
          </h2>
          <span className="font-mono text-xs astra-text-muted tabular-nums">{cores.length} Cores</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {cores.map((core) => (
            <article
              key={core.id}
              className="liquid-glass p-5 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] astra-text-gold">
                      @{core.handle} · {core.category}
                    </div>
                    <h3 className="mt-1 font-display text-lg font-semibold astra-text-primary truncate">
                      {core.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTogglePinCore(core.id)}
                      aria-label={`Pin ${core.name} to sidebar`}
                      className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        core.pinned
                          ? 'bg-[#D4AF7A]/20 astra-text-gold'
                          : 'bg-black/[0.04] dark:bg-white/5 astra-text-muted hover:astra-text-primary'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCore(core)}
                      aria-label={`Export ${core.name} as .astra file`}
                      className="h-8 w-8 rounded-lg bg-black/[0.04] dark:bg-white/5 astra-text-muted hover:astra-text-primary flex items-center justify-center cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {!core.official && (
                      <button
                        type="button"
                        onClick={() => onDeleteCore(core.id)}
                        aria-label={`Delete custom core ${core.name}`}
                        className="h-8 w-8 rounded-lg bg-black/[0.04] dark:bg-white/5 astra-text-muted hover:text-red-500 dark:hover:text-red-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 text-xs astra-text-secondary leading-relaxed">{core.tagline}</p>
              </div>

              <button
                type="button"
                onClick={() => onLaunchCore(core.id)}
                className="btn-metallic-gold w-full h-11 rounded-[14px] text-xs tracking-wide cursor-pointer"
              >
                Launch Core
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* Manual Core Creator Modal */}
      {creatorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-core-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
              <h2 id="create-core-title" className="font-display text-lg font-semibold astra-text-primary">
                Create Custom Astra Core
              </h2>
              <button
                type="button"
                onClick={() => setCreatorOpen(false)}
                aria-label="Close core creator"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/5 hover:bg-black/[0.1] dark:hover:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateManual} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Core Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Venture Analyst"
                    className="w-full h-10 rounded-xl astra-input px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">@Handle</label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="Venture"
                    className="w-full h-10 rounded-xl astra-input px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Category</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Strategy"
                    className="w-full h-10 rounded-xl astra-input px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Short Tagline</label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Sharp diligence & market sizing"
                    className="w-full h-10 rounded-xl astra-input px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs astra-text-secondary mb-1">
                  Neural Intelligence Directive
                </label>
                <textarea
                  rows={4}
                  required
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Describe persona, tone, rules, and output structure..."
                  className="w-full rounded-xl astra-input p-3 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreatorOpen(false)}
                  className="h-10 px-4 rounded-xl text-xs astra-text-secondary hover:bg-black/[0.05] dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Save Astra Core</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
