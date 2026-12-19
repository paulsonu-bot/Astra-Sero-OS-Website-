import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Archive,
  BarChart3,
  BookOpen,
  Briefcase,
  Check,
  Copy,
  Download,
  FileBadge2,
  FileSpreadsheet,
  FileText,
  Layers,
  MailCheck,
  PenLine,
  Presentation,
  Printer,
  Receipt,
  Send,
  Sliders,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  DOC_FORGE_FORMATS,
  DOC_FORGE_TEMPLATES,
  DOC_FORGE_THEMES,
  createBlankDocForgeSection,
  docForgeToPlainText,
  normalizeDocForgeDocument,
  renderDocForgeHtml,
  type DocForgeDocument,
  type DocForgeFormat,
  type DocForgeImageDensity,
  type DocForgeLanguage,
  type DocForgeTemplateId,
  type DocForgeThemeId,
  type DocForgeTone,
} from '../lib/docForge';
import {
  exportDocForgeToCsv,
  exportDocForgeToDocx,
  exportDocForgeToPptx,
  exportDocForgeToXlsx,
} from '../lib/docForgeExporters';
import {
  buildPdfQuickPrompt,
  exportMarkdownToXlsx,
  parseSpreadsheetFile,
} from '../lib/docTools';
import { getOrCreateClientId } from '../lib/storage';
import type { VaultCategory } from '../lib/types';
import { DocForgeFlashcardPanel } from './docforge/DocForgeFlashcardPanel';
import { DocForgePreviewEditor } from './docforge/DocForgePreviewEditor';

interface DocumentLabViewProps {
  isGuest?: boolean;
  authToken?: string | null;
  onSparkConsumed?: (serverRemaining?: number) => void;
  onLimitBlocked?: () => void;
  onSendPromptToChat: (prompt: string) => void;
  onSaveToVault: (title: string, category: VaultCategory, content: string, tags: string[]) => void;
}

interface LoadedDocument {
  kind: 'pdf' | 'spreadsheet';
  fileName: string;
  metaLabel: string;
  text: string;
  warning?: string;
}

type DocLabTab = 'forge' | 'analyze';
type ForgeStep = 1 | 2 | 3;

const PRESET_COUNT_OPTIONS = [1, 2, 3, 4, 5, 8, 10] as const;

const TEMPLATE_ICONS: Record<DocForgeTemplateId, typeof Receipt> = {
  'study-notes': BookOpen,
  'lecture-ppt': Presentation,
  'shop-bill': Receipt,
  'resume-cv': FileBadge2,
  'business-proposal': Briefcase,
  'cheat-sheet': Layers,
  'data-tracker': BarChart3,
  'official-letter': MailCheck,
  custom: Sliders,
};

export function DocumentLabView({
  isGuest = false,
  authToken = null,
  onSparkConsumed,
  onLimitBlocked,
  onSendPromptToChat,
  onSaveToVault,
}: DocumentLabViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<DocLabTab>('forge');
  const [step, setStep] = useState<ForgeStep>(1);

  // === STEP 1: CONFIGURE STATE ===
  const [format, setFormat] = useState<DocForgeFormat>('pdf');
  const [templateId, setTemplateId] = useState<DocForgeTemplateId>('study-notes');
  const [pageCount, setPageCount] = useState<number>(4);
  const [customPageMode, setCustomPageMode] = useState(false);
  const [language, setLanguage] = useState<DocForgeLanguage>('English');
  const [tone, setTone] = useState<DocForgeTone>('Professional');
  const [theme, setTheme] = useState<DocForgeThemeId>('minimal-light');
  const [imageDensity, setImageDensity] = useState<DocForgeImageDensity>('balanced');

  const [prompt, setPrompt] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [clientName, setClientName] = useState('');
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstRate, setGstRate] = useState(18);
  const [gstNumber, setGstNumber] = useState('');

  // Generation & Export state
  const [forging, setForging] = useState(false);
  const [forgeStatus, setForgeStatus] = useState('');
  const [forgeError, setForgeError] = useState<string | null>(null);
  const [forgedDoc, setForgedDoc] = useState<DocForgeDocument | null>(null);
  const [busyExport, setBusyExport] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [forgeCopied, setForgeCopied] = useState(false);
  const [forgeSaved, setForgeSaved] = useState(false);
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);
  const flashcardSectionRef = useRef<HTMLDivElement | null>(null);

  // === ANALYZE PDF / EXCEL STATE ===
  const [doc, setDoc] = useState<LoadedDocument | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedTemplate =
    DOC_FORGE_TEMPLATES.find((t) => t.id === templateId) || DOC_FORGE_TEMPLATES[0];

  function selectPreset(id: DocForgeTemplateId) {
    setTemplateId(id);
    setForgeError(null);
    const meta = DOC_FORGE_TEMPLATES.find((t) => t.id === id);
    if (meta) {
      setPageCount(meta.defaultPages);
      setCustomPageMode(false);
      setFormat(meta.defaultFormat);
      if (id === 'shop-bill' || id === 'official-letter' || id === 'resume-cv') {
        setImageDensity('text-only');
      }
    }
  }

  async function hydrateSectionVisuals(
    draft: DocForgeDocument,
    density: DocForgeImageDensity,
    fmt: DocForgeFormat,
  ): Promise<DocForgeDocument> {
    if (density === 'text-only' || draft.sections.length === 0) return draft;
    const perSectionLimit = density === 'visual-heavy' ? 2 : 1;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Astra-Client-Id': getOrCreateClientId(),
      'X-Requested-With': 'AstraSeroOS',
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    const tasks = draft.sections.map(async (sec) => {
      const q = (sec.visualQuery || '').trim();
      if (!q) return sec;
      try {
        const res = await fetch('/api/studio/media-search', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            query: q,
            limit: perSectionLimit,
            allowGif: fmt === 'pptx',
            isGuest,
          }),
        });
        if (!res.ok) return sec;
        const data = await res.json();
        if (Array.isArray(data.results) && data.results.length > 0) {
          return {
            ...sec,
            images: data.results.slice(0, perSectionLimit).map((r: Record<string, unknown>, i: number) => ({
              id: String(r.id || `auto-${sec.id}-${i}`),
              dataUrl: String(r.dataUrl || ''),
              caption: typeof r.caption === 'string' ? r.caption : undefined,
              source: typeof r.source === 'string' ? r.source : undefined,
              isGif: Boolean(r.isGif),
            })),
          };
        }
      } catch {
        // non-blocking visual fetch
      }
      return sec;
    });

    const updatedSections = await Promise.all(tasks);
    return { ...draft, sections: updatedSections };
  }

  async function handleGenerateForge() {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setForgeError('Describe what document, deck, bill, or study sheet you want to build.');
      return;
    }

    setForgeError(null);
    setExportNotice(null);
    setForging(true);
    setForgeStatus('Structuring sections & charts...');

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/studio/doc-forge', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          templateId,
          format,
          pageCount,
          tone,
          theme,
          imageDensity,
          prompt: cleanPrompt,
          businessName: businessName.trim(),
          clientName: clientName.trim(),
          gstEnabled: templateId === 'shop-bill' ? gstEnabled : false,
          gstRate,
          gstNumber: gstNumber.trim(),
          language,
          isGuest,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.authRequired || data.quotaExceeded || res.status === 401 || res.status === 429) {
          onLimitBlocked?.();
        }
        setForgeError(data.error || 'Could not generate structured draft.');
        return;
      }

      if (typeof data.remainingSparks === 'number') {
        onSparkConsumed?.(data.remainingSparks);
      } else {
        onSparkConsumed?.();
      }

      let normalized = normalizeDocForgeDocument(
        {
          ...data.document,
          format,
          theme,
          accentHex: DOC_FORGE_THEMES[theme].defaultAccent,
          title: customTitle.trim() || data.document?.title,
          organizationHeader: businessName.trim() || data.document?.organizationHeader,
          footerNote: '',
        },
        templateId,
      );

      if (imageDensity !== 'text-only') {
        setForgeStatus('Fetching watermark-free photos for sections...');
        normalized = await hydrateSectionVisuals(normalized, imageDensity, format);
      }

      setForgedDoc(normalized);
      setForgeCopied(false);
      setForgeSaved(false);
      setStep(format === 'flashcard' ? 3 : 2);
    } catch {
      setForgeError('Unable to reach Doc & Deck Forge service right now.');
    } finally {
      setForging(false);
      setForgeStatus('');
    }
  }

  function handleStartBlankDraft() {
    const draft = normalizeDocForgeDocument(
      {
        templateId,
        format,
        theme,
        accentHex: DOC_FORGE_THEMES[theme].defaultAccent,
        language,
        tone,
        title: customTitle.trim() || selectedTemplate.title,
        subtitle: 'Click any text, table cell, chart, or visual to edit live.',
        organizationHeader: businessName.trim() || undefined,
        sections: Array.from({ length: Math.min(6, Math.max(1, pageCount)) }, (_, i) =>
          createBlankDocForgeSection(i + 1),
        ),
        tables:
          templateId === 'shop-bill' || templateId === 'data-tracker'
            ? [
                {
                  caption: templateId === 'shop-bill' ? 'Itemized Billing' : 'Data Table',
                  columns: ['Item / Metric', 'Qty / Period', 'Value'],
                  rows: [['Sample Row 1', '1', '100']],
                },
              ]
            : [],
        footerNote: '',
      },
      templateId,
    );
    setForgedDoc(draft);
    setForgeError(null);
    setStep(2);
  }

  async function handlePrintPdf() {
    if (!forgedDoc || busyExport) return;
    setBusyExport('pdf');
    setExportNotice(null);
    try {
      const html = renderDocForgeHtml(forgedDoc);
      const frame = printFrameRef.current;
      if (!frame) {
        window.print();
        return;
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        const timeout = window.setTimeout(finish, 1800);
        frame.onload = () => {
          const fontPromise = frame.contentDocument?.fonts?.ready;
          if (fontPromise && typeof fontPromise.then === 'function') {
            fontPromise
              .then(() => {
                window.clearTimeout(timeout);
                finish();
              })
              .catch(() => {
                window.clearTimeout(timeout);
                finish();
              });
          } else {
            window.clearTimeout(timeout);
            finish();
          }
        };
        frame.srcdoc = html;
      });

      const win = frame.contentWindow;
      if (win) {
        win.focus();
        win.print();
      } else {
        window.print();
      }
    } finally {
      setBusyExport(null);
    }
  }

  async function handleRunExport(kind: 'pptx' | 'docx' | 'xlsx' | 'csv' | 'html') {
    if (!forgedDoc || busyExport) return;
    setBusyExport(kind);
    setExportNotice(null);
    try {
      if (kind === 'pptx') {
        const ok = await exportDocForgeToPptx(forgedDoc);
        setExportNotice(ok ? 'Downloaded editable PowerPoint (.pptx).' : 'Could not build .pptx.');
      } else if (kind === 'docx') {
        const ok = await exportDocForgeToDocx(forgedDoc);
        setExportNotice(ok ? 'Downloaded editable Word Document (.docx).' : 'Could not build .docx.');
      } else if (kind === 'xlsx') {
        const ok = await exportDocForgeToXlsx(forgedDoc);
        setExportNotice(ok ? 'Downloaded Excel Workbook (.xlsx).' : 'Could not build .xlsx.');
      } else if (kind === 'csv') {
        exportDocForgeToCsv(forgedDoc);
        setExportNotice('Downloaded CSV spreadsheet (.csv).');
      } else if (kind === 'html') {
        const html = renderDocForgeHtml(forgedDoc);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${forgedDoc.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').slice(0, 40) || 'document'}.html`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setExportNotice('Downloaded standalone printable HTML.');
      }
    } finally {
      setBusyExport(null);
    }
  }

  async function handleCopyForgedText() {
    if (!forgedDoc) return;
    try {
      await navigator.clipboard.writeText(docForgeToPlainText(forgedDoc));
      setForgeCopied(true);
      window.setTimeout(() => setForgeCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  // === ANALYZE PDF / EXCEL HANDLERS ===
  async function handleFile(file: File | undefined) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    setError(null);

    if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
      if (file.size > 8 * 1024 * 1024) {
        setError('PDF must be under 8 MB.');
        return;
      }
      setLoading(true);
      try {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('Read failed'));
          reader.onerror = () => reject(new Error('Read failed'));
          reader.readAsDataURL(file);
        });

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Astra-Client-Id': getOrCreateClientId(),
          'X-Requested-With': 'AstraSeroOS',
        };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;

        const res = await fetch('/api/docs/parse-pdf', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ fileName: file.name, base64Data, isGuest }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setError(data.error || 'Could not parse PDF document.');
          return;
        }
        const pages = Number(data.pageCount || 1);
        setDoc({
          kind: 'pdf',
          fileName: file.name,
          metaLabel: `${file.name} • ${pages} ${pages === 1 ? 'page' : 'pages'}`,
          text: data.text || '',
          warning: data.warning,
        });
      } catch {
        setError('Unable to reach server PDF extraction service.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
      setLoading(true);
      try {
        const parsed = await parseSpreadsheetFile(file);
        const sheetWord = parsed.sheetNames.length === 1 ? 'sheet' : 'sheets';
        setDoc({
          kind: 'spreadsheet',
          fileName: file.name,
          metaLabel: `${file.name} • ${parsed.sheetNames.length} ${sheetWord} • ${parsed.totalRows} rows`,
          text: parsed.previewText,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not parse spreadsheet.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setError('Please upload a .pdf, .xlsx, .xls, or .csv file.');
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    void handleFile(e.target.files?.[0]);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  }

  async function handleCopy() {
    if (!doc?.text) return;
    try {
      await navigator.clipboard.writeText(doc.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  function sendWithAction(action: 'summarize' | 'tables' | 'checklist' | 'qa') {
    if (!doc) return;
    const header = buildPdfQuickPrompt(action, doc.fileName);
    const body = doc.text.slice(0, 14000);
    onSendPromptToChat(`${header}\n\n---\nDocument (${doc.metaLabel}):\n${body}`);
  }

  return (
    <section className="space-y-5">
      {/* Header + 2-Tab Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs astra-text-muted">
            <span className="font-medium astra-text-gold">Zero-Watermark Document Studio</span>
            <span aria-hidden="true">·</span>
            <span>PDF / PPTX / DOCX / XLSX / Flashcards</span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            {activeSubTab === 'forge' ? 'Doc & Deck Forge' : 'Analyze PDF & Excel'}
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Document Studio Modes"
          className="inline-flex p-1 rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.04] shrink-0 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'forge'}
            onClick={() => setActiveSubTab('forge')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'forge'
                ? 'btn-metallic-gold shadow-sm'
                : 'astra-text-secondary hover:astra-text-primary'
            }`}
          >
            Doc &amp; Deck Forge
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'analyze'}
            onClick={() => setActiveSubTab('analyze')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'analyze'
                ? 'btn-metallic-gold shadow-sm'
                : 'astra-text-secondary hover:astra-text-primary'
            }`}
          >
            Analyze PDF / Excel
          </button>
        </div>
      </div>

      {/* ============================================================
          TAB 1: MODULAR DOC & DECK FORGE (3 CLEAN STEPS)
         ============================================================ */}
      {activeSubTab === 'forge' && (
        <div className="space-y-5">
          {/* Minimal 3-Step Stepper */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 dark:border-white/10 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 1 as ForgeStep, label: '01. Configure' },
                  { id: 2 as ForgeStep, label: '02. Edit & Visuals' },
                  { id: 3 as ForgeStep, label: '03. Export & Flashcards' },
                ] as const
              ).map((item) => {
                const disabled = item.id > 1 && !forgedDoc;
                const active = step === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setStep(item.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      active
                        ? 'btn-metallic-gold font-semibold'
                        : 'bg-black/[0.04] dark:bg-white/[0.04] astra-text-secondary hover:astra-text-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {forgedDoc && (
              <button
                type="button"
                onClick={() => {
                  setStep(3);
                  window.setTimeout(
                    () => flashcardSectionRef.current?.scrollIntoView({ behavior: 'smooth' }),
                    80,
                  );
                }}
                className="h-9 px-3.5 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-[#D4AF7A]/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Save as Flashcard / Premium Note</span>
              </button>
            )}
          </div>

          {/* ----------------------------------------------------------
              STEP 1: CONFIGURE FORMAT, PRESET, OPTIONS & PROMPT
             ---------------------------------------------------------- */}
          {step === 1 && (
            <div className="space-y-5">
              {/* 1A. Output Format */}
              <div className="space-y-2">
                <div className="text-xs font-semibold astra-text-secondary">
                  1. Choose Output Format
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {DOC_FORGE_FORMATS.map((fmt) => {
                    const active = format === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setFormat(fmt.id)}
                        className={`px-4 py-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 min-w-0 overflow-hidden ${
                          active
                            ? 'border-[#D4AF7A]/70 bg-[#D4AF7A]/14'
                            : 'border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] hover:border-[#D4AF7A]/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 min-w-0 w-full">
                          <span className="font-display text-xs sm:text-sm font-semibold astra-text-primary leading-snug break-words">
                            {fmt.label}
                          </span>
                          <span className="font-mono text-[10px] astra-text-gold leading-snug break-words">
                            {fmt.ext}
                          </span>
                        </div>
                        <div className="text-[11px] astra-text-muted leading-snug break-words">
                          {fmt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1B. Preset Category */}
              <div className="space-y-2">
                <div className="text-xs font-semibold astra-text-secondary">
                  2. Choose Preset Category
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {DOC_FORGE_TEMPLATES.map((tpl) => {
                    const Icon = TEMPLATE_ICONS[tpl.id];
                    const active = templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => selectPreset(tpl.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          active
                            ? 'border-[#D4AF7A]/70 bg-[#D4AF7A]/14'
                            : 'border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] hover:border-[#D4AF7A]/40'
                        }`}
                      >
                        <Icon className="h-4 w-4 astra-text-gold mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-display text-xs font-semibold astra-text-primary leading-snug">
                            {tpl.title}
                          </div>
                          <div className="mt-0.5 text-[11px] astra-text-muted leading-snug line-clamp-2">
                            {tpl.shortDesc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1C. Granular Customization & Prompt Card */}
              <div className="liquid-glass p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {/* Page / Slide Count */}
                  <div>
                    <label className="block text-[11px] font-medium astra-text-muted mb-1.5">
                      {format === 'pptx' ? 'Slide Count' : 'Page / Section Count'}
                    </label>
                    <div className="flex flex-wrap items-center gap-1">
                      {PRESET_COUNT_OPTIONS.map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => {
                            setPageCount(cnt);
                            setCustomPageMode(false);
                          }}
                          className={`h-8 min-w-[30px] px-2 rounded-lg text-xs font-medium tabular-nums cursor-pointer ${
                            !customPageMode && pageCount === cnt
                              ? 'btn-metallic-gold'
                              : 'bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setCustomPageMode(true)}
                        className={`h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer ${
                          customPageMode
                            ? 'btn-metallic-gold'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary'
                        }`}
                      >
                        Custom
                      </button>
                      {customPageMode && (
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={pageCount}
                          onChange={(e) =>
                            setPageCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                          }
                          aria-label="Custom page or slide count"
                          className="h-8 w-16 rounded-lg astra-input px-2 text-xs tabular-nums"
                        />
                      )}
                    </div>
                  </div>

                  {/* Tone & Language */}
                  <div>
                    <label className="block text-[11px] font-medium astra-text-muted mb-1.5">
                      Language &amp; Tone
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Output language"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value as DocForgeLanguage)}
                        className="h-9 rounded-xl astra-input px-2.5 text-xs"
                      >
                        <option value="English">English</option>
                        <option value="Hindi">Hindi (हिन्दी)</option>
                        <option value="Hinglish">Hinglish</option>
                        <option value="Bilingual">Bilingual</option>
                      </select>
                      <select
                        aria-label="Writing tone"
                        value={tone}
                        onChange={(e) => setTone(e.target.value as DocForgeTone)}
                        className="h-9 rounded-xl astra-input px-2.5 text-xs"
                      >
                        <option value="Professional">Professional</option>
                        <option value="Academic">Academic</option>
                        <option value="Concise">Concise</option>
                        <option value="Creative">Creative</option>
                        <option value="Conversational">Conversational</option>
                      </select>
                    </div>
                  </div>

                  {/* Visual Theme */}
                  <div>
                    <label className="block text-[11px] font-medium astra-text-muted mb-1.5">
                      Visual Theme
                    </label>
                    <select
                      aria-label="Visual theme"
                      value={theme}
                      onChange={(e) => setTheme(e.target.value as DocForgeThemeId)}
                      className="w-full h-9 rounded-xl astra-input px-3 text-xs"
                    >
                      {Object.values(DOC_FORGE_THEMES).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Image Density */}
                  <div>
                    <label className="block text-[11px] font-medium astra-text-muted mb-1.5">
                      Image &amp; Chart Density
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05]">
                      {(
                        [
                          { id: 'text-only', label: 'Text' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'visual-heavy', label: 'Visual+' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setImageDensity(opt.id)}
                          className={`h-8 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                            imageDensity === opt.id
                              ? 'btn-metallic-gold'
                              : 'astra-text-secondary hover:astra-text-primary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Optional Header & Branding (Zero Automatic Watermark) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium astra-text-muted mb-1">
                      Custom Title (Optional)
                    </label>
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Leave blank for automatic title"
                      className="w-full h-9 rounded-xl astra-input px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium astra-text-muted mb-1">
                      Author / Shop Header (Optional)
                    </label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="No automatic branding if blank"
                      className="w-full h-9 rounded-xl astra-input px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium astra-text-muted mb-1">
                      Client / Recipient (Optional)
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-9 rounded-xl astra-input px-3 text-xs"
                    />
                  </div>
                </div>

                {templateId === 'shop-bill' && (
                  <div className="rounded-xl border border-[#D4AF7A]/30 bg-[#D4AF7A]/8 p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium astra-text-primary">Tax Mode:</span>
                      <button
                        type="button"
                        onClick={() => setGstEnabled(false)}
                        className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                          !gstEnabled
                            ? 'btn-metallic-gold'
                            : 'bg-black/[0.05] dark:bg-white/[0.05] astra-text-secondary'
                        }`}
                      >
                        Non-GST Bill
                      </button>
                      <button
                        type="button"
                        onClick={() => setGstEnabled(true)}
                        className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                          gstEnabled
                            ? 'btn-metallic-gold'
                            : 'bg-black/[0.05] dark:bg-white/[0.05] astra-text-secondary'
                        }`}
                      >
                        GST Invoice
                      </button>
                    </div>
                    {gstEnabled && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="GST rate"
                          value={gstRate}
                          onChange={(e) => setGstRate(Number(e.target.value))}
                          className="h-8 rounded-lg astra-input px-2.5 text-xs"
                        >
                          <option value={5}>GST 5%</option>
                          <option value={12}>GST 12%</option>
                          <option value={18}>GST 18%</option>
                          <option value={28}>GST 28%</option>
                        </select>
                        <input
                          type="text"
                          value={gstNumber}
                          onChange={(e) => setGstNumber(e.target.value)}
                          placeholder="Optional GSTIN"
                          className="h-8 w-44 rounded-lg astra-input px-2.5 text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Topic / Prompt */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium astra-text-secondary">
                      Topic or Details ({selectedTemplate.title})
                    </label>
                    <button
                      type="button"
                      onClick={() => setPrompt(selectedTemplate.samplePrompt)}
                      className="text-xs font-medium astra-text-gold hover:opacity-80 cursor-pointer"
                    >
                      Use Sample
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={selectedTemplate.placeholder}
                    className="w-full rounded-xl astra-input p-3.5 text-sm leading-relaxed"
                  />
                </div>

                {forgeError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-500/10 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-200"
                  >
                    {forgeError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleStartBlankDraft}
                    className="h-10 px-4 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] text-xs font-medium astra-text-secondary hover:astra-text-primary flex items-center gap-1.5 cursor-pointer"
                  >
                    <PenLine className="h-3.5 w-3.5" />
                    <span>Start Blank Editor</span>
                  </button>

                  <button
                    type="button"
                    disabled={forging}
                    onClick={handleGenerateForge}
                    className="btn-metallic-gold h-11 px-6 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <FileText className="h-4 w-4" />
                    <span>
                      {forging
                        ? forgeStatus || 'Generating Draft...'
                        : 'Generate Editable Draft & Visuals'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ----------------------------------------------------------
              STEP 2: INTERACTIVE MICRO-EDITING & VISUAL SWAP PREVIEW
             ---------------------------------------------------------- */}
          {step === 2 && forgedDoc && (
            <DocForgePreviewEditor
              doc={forgedDoc}
              onChange={setForgedDoc}
              onContinueToExport={() => setStep(3)}
              authToken={authToken}
              isGuest={isGuest}
            />
          )}

          {/* ----------------------------------------------------------
              STEP 3: ZERO-WATERMARK EXPORTS & SHAREABLE FLASHCARDS
             ---------------------------------------------------------- */}
          {step === 3 && forgedDoc && (
            <div className="space-y-5">
              {/* Primary Export Formats Grid */}
              <div className="liquid-glass p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold astra-text-primary">
                      Export Zero-Watermark Files
                    </h2>
                    <p className="text-xs astra-text-secondary">
                      {forgedDoc.title} · {forgedDoc.sections.length}{' '}
                      {forgedDoc.sections.length === 1 ? 'section' : 'sections'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="h-9 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary cursor-pointer"
                    >
                      ← Back to Editor
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyForgedText}
                      className="h-9 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-primary flex items-center gap-1.5 cursor-pointer"
                    >
                      {forgeCopied ? (
                        <Check className="h-3.5 w-3.5 astra-text-gold" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{forgeCopied ? 'Copied' : 'Copy Text'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSaveToVault(
                          forgedDoc.title,
                          'Docs',
                          docForgeToPlainText(forgedDoc),
                          ['doc-forge', forgedDoc.templateId],
                        );
                        setForgeSaved(true);
                        window.setTimeout(() => setForgeSaved(false), 2000);
                      }}
                      className="h-9 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-primary flex items-center gap-1.5 cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5 astra-text-gold" />
                      <span>{forgeSaved ? 'Saved ✓' : 'Save to Vault'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* Print-Ready PDF */}
                  <div className="p-4 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 font-display text-sm font-semibold astra-text-primary">
                        <Printer className="h-4 w-4 astra-text-gold" />
                        <span>Print-Ready PDF</span>
                      </div>
                      <p className="mt-1 text-xs astra-text-muted">
                        Multi-page A4 vector PDF with Hindi Devanagari, images &amp; SVG charts.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyExport !== null}
                        onClick={() => void handlePrintPdf()}
                        className="btn-metallic-gold flex-1 h-9 px-3 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {busyExport === 'pdf' ? 'Preparing...' : 'Print / Save PDF'}
                      </button>
                      <button
                        type="button"
                        disabled={busyExport !== null}
                        onClick={() => void handleRunExport('html')}
                        className="h-9 px-2.5 rounded-lg border border-black/10 dark:border-white/10 text-xs astra-text-secondary cursor-pointer"
                      >
                        .HTML
                      </button>
                    </div>
                  </div>

                  {/* PowerPoint .pptx */}
                  <div className="p-4 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 font-display text-sm font-semibold astra-text-primary">
                        <Presentation className="h-4 w-4 astra-text-gold" />
                        <span>PowerPoint Deck</span>
                      </div>
                      <p className="mt-1 text-xs astra-text-muted">
                        Real editable .pptx slides with photos, animated GIFs &amp; native charts.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyExport !== null}
                      onClick={() => void handleRunExport('pptx')}
                      className="btn-metallic-gold h-9 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{busyExport === 'pptx' ? 'Packing .pptx...' : 'Download .PPTX'}</span>
                    </button>
                  </div>

                  {/* Word .docx */}
                  <div className="p-4 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 font-display text-sm font-semibold astra-text-primary">
                        <FileText className="h-4 w-4 astra-text-gold" />
                        <span>Word Document</span>
                      </div>
                      <p className="mt-1 text-xs astra-text-muted">
                        Editable .docx sections, formatted tables, embedded photos &amp; charts.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyExport !== null}
                      onClick={() => void handleRunExport('docx')}
                      className="btn-metallic-gold h-9 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{busyExport === 'docx' ? 'Packing .docx...' : 'Download .DOCX'}</span>
                    </button>
                  </div>

                  {/* Excel & CSV */}
                  <div className="p-4 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 font-display text-sm font-semibold astra-text-primary">
                        <FileSpreadsheet className="h-4 w-4 astra-text-gold" />
                        <span>Spreadsheet / Data</span>
                      </div>
                      <p className="mt-1 text-xs astra-text-muted">
                        Clean tables &amp; totals workbook in .xlsx or comma-separated .csv.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busyExport !== null}
                        onClick={() => void handleRunExport('xlsx')}
                        className="btn-metallic-gold h-9 px-2.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        .XLSX
                      </button>
                      <button
                        type="button"
                        disabled={busyExport !== null}
                        onClick={() => void handleRunExport('csv')}
                        className="h-9 px-2.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold astra-text-primary cursor-pointer"
                      >
                        .CSV
                      </button>
                    </div>
                  </div>
                </div>

                {exportNotice && (
                  <p className="text-xs font-medium astra-text-gold">{exportNotice}</p>
                )}
              </div>

              {/* 1-Click Shareable Flashcards & Note Cards */}
              <div ref={flashcardSectionRef}>
                <DocForgeFlashcardPanel doc={forgedDoc} />
              </div>
            </div>
          )}

          {/* Off-screen Print Iframe for Native A4 Vector PDF Generation */}
          <iframe
            ref={printFrameRef}
            title="Doc & Deck Forge Print Sheet"
            aria-hidden="true"
            className="fixed -left-[9999px] top-0 w-[210mm] h-[297mm] opacity-0 pointer-events-none border-0"
          />
        </div>
      )}

      {/* ============================================================
          TAB 2: ANALYZE PDF / EXCEL (EXISTING UPLOAD LAB PRESERVED)
         ============================================================ */}
      {activeSubTab === 'analyze' && (
        <div className="liquid-glass p-5 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              dragging
                ? 'border-[#E8B84B] bg-[#E8B84B]/10'
                : 'border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.02]'
            }`}
          >
            <div className="h-12 w-12 rounded-2xl bg-[#E8B84B]/14 border border-[#D4AF7A]/35 flex items-center justify-center astra-text-gold mx-auto mb-3">
              <FileText className="h-6 w-6" />
            </div>
            <div className="font-display text-sm font-semibold astra-text-primary">
              {loading ? 'Extracting Document Contents...' : 'Drop a PDF or Excel Spreadsheet Here'}
            </div>
            <p className="mt-1 text-xs astra-text-muted">
              Supports .pdf (up to 8 MB via server pdf-parse) and .xlsx / .xls / .csv (up to 10 MB via xlsx)
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 btn-metallic-gold h-10 px-5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{loading ? 'Parsing...' : 'Choose PDF or Excel File'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xlsx,.xls,.csv,application/pdf"
              onChange={handleInputChange}
              className="hidden"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-200"
            >
              {error}
            </div>
          )}

          {doc && (
            <div className="space-y-4 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/40 text-xs font-medium astra-text-gold">
                  {doc.kind === 'pdf' ? (
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{doc.metaLabel}</span>
                  <button
                    type="button"
                    onClick={() => setDoc(null)}
                    aria-label="Clear loaded document"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 astra-text-gold" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? 'Copied' : 'Copy Text'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportMarkdownToXlsx(doc.text, doc.fileName.replace(/\.[^.]+$/, ''))
                    }
                    className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 astra-text-gold" />
                    <span>Export .xlsx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveToVault(
                        doc.fileName,
                        'Docs',
                        doc.text || doc.warning || '',
                        [doc.kind, 'document-lab'],
                      );
                      setSaved(true);
                      window.setTimeout(() => setSaved(false), 2000);
                    }}
                    className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                  >
                    <Archive className="h-3.5 w-3.5 astra-text-gold" />
                    <span>{saved ? 'Saved ✓' : 'Save to Vault'}</span>
                  </button>
                </div>
              </div>

              {doc.warning && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-200">
                  {doc.warning}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => sendWithAction('summarize')}
                  className="btn-metallic-gold h-9 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Summarize in NI Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendWithAction('tables')}
                  className="h-9 px-3.5 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold cursor-pointer"
                >
                  Extract Tables
                </button>
                <button
                  type="button"
                  onClick={() => sendWithAction('checklist')}
                  className="h-9 px-3.5 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold cursor-pointer"
                >
                  Convert to Checklist
                </button>
                <button
                  type="button"
                  onClick={() => sendWithAction('qa')}
                  className="h-9 px-3.5 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold cursor-pointer"
                >
                  Ask Q&amp;A
                </button>
              </div>

              <div>
                <label className="block font-mono text-[11px] uppercase tracking-[0.14em] astra-text-muted mb-1.5">
                  Extracted Text ({doc.text.length.toLocaleString()} chars)
                </label>
                <textarea
                  rows={10}
                  value={doc.text}
                  onChange={(e) =>
                    setDoc((prev) => (prev ? { ...prev, text: e.target.value } : null))
                  }
                  className="w-full rounded-xl astra-input p-3.5 font-mono text-xs leading-relaxed"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
