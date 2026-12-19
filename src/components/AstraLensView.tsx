import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Archive,
  BookOpen,
  Bug,
  Camera,
  Check,
  Copy,
  HelpCircle,
  Layers,
  ScanText,
  Send,
  Share2,
  Sparkles,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { RichMarkdown } from './RichMarkdown';
import { getOrCreateClientId } from '../lib/storage';
import type { AstraDropPayload, LiveModelConfig, VaultCategory } from '../lib/types';

interface AstraLensViewProps {
  activeModel: LiveModelConfig;
  isGuest?: boolean;
  authToken?: string | null;
  onSparkConsumed?: (serverRemaining?: number) => void;
  onLimitBlocked?: () => void;
  onSendToChat?: (prompt: string) => void;
  onSaveToVault: (title: string, category: VaultCategory, content: string, tags: string[]) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
}

type LensMode = 'study-notes' | 'flashcards' | 'quiz' | 'code-debug' | 'creator-audit' | 'custom';

const LENS_MODES: Array<{ id: LensMode; label: string; desc: string; icon: typeof BookOpen }> = [
  { id: 'study-notes', label: 'Study Notes', desc: 'Book page / slide -> crisp revision notes', icon: BookOpen },
  { id: 'flashcards', label: 'Flashcards', desc: '8 high-retention Q&A flashcards table', icon: Layers },
  { id: 'quiz', label: 'Quick Quiz', desc: '5-question MCQ quiz with answer key', icon: HelpCircle },
  { id: 'code-debug', label: 'Code Debugger', desc: 'Error screenshot -> root cause & patched code', icon: Bug },
  { id: 'creator-audit', label: 'Creator Audit', desc: 'YouTube / IG profile & packaging teardown', icon: TrendingUp },
  { id: 'custom', label: 'Custom Lens', desc: 'Ask anything about the uploaded image', icon: Sparkles },
];

export function AstraLensView({
  activeModel,
  isGuest = false,
  authToken = null,
  onSparkConsumed,
  onLimitBlocked,
  onSendToChat,
  onSaveToVault,
  onCreateDrop,
}: AstraLensViewProps) {
  const [mode, setMode] = useState<LensMode>('study-notes');
  const [customPrompt, setCustomPrompt] = useState('');
  const [imagePreview, setImagePreview] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string>('');
  const [meta, setMeta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  // Real In-Browser OCR Scanner (tesseract.js — supports eng & hin)
  const [ocrLang, setOcrLang] = useState<'eng' | 'hin' | 'eng+hin'>('eng');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrCopied, setOcrCopied] = useState(false);
  const [ocrSaved, setOcrSaved] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function loadImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a PNG, JPG, WEBP, or GIF image or screenshot.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Image must be under 6 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview({
          name: file.name,
          mimeType: file.type,
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    loadImageFile(e.target.files?.[0]);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    loadImageFile(e.dataTransfer.files?.[0]);
  }

  async function handleAnalyze() {
    if (!imagePreview || loading) return;
    setLoading(true);
    setError(null);
    setMeta(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/ni/lens', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          image: {
            mimeType: imagePreview.mimeType,
            data: imagePreview.dataUrl,
            name: imagePreview.name,
          },
          mode,
          customPrompt,
          modelId: activeModel.id,
          isGuest,
        }),
      });
      const data = await res.json();
      if (res.status === 429 || data.limitReached) {
        setError(data.error || 'Free Spark Shield reached.');
        onLimitBlocked?.();
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not analyze image.');
        return;
      }
      setResult(data.text);
      onSparkConsumed?.(
        typeof data.remainingSparks === 'number' ? data.remainingSparks : undefined,
      );
      const sec = ((data.elapsedMs || 1200) / 1000).toFixed(1);
      setMeta(`Analyzed in ${sec}s via ${data.usedModelLabel || activeModel.name}`);
    } catch {
      setError('Unable to reach Astra Lens multimodal vision engine.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRunOcr() {
    if (!imagePreview || ocrRunning) return;
    setOcrRunning(true);
    setOcrProgress(5);
    setOcrStatus('Initializing local Tesseract OCR engine...');
    setError(null);

    let worker: { recognize: (img: string) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<unknown> } | null = null;
    try {
      const { createWorker } = await import('tesseract.js');
      worker = await createWorker(ocrLang, 1, {
        logger: (m) => {
          if (typeof m.progress === 'number') {
            setOcrProgress(Math.max(5, Math.min(100, Math.round(m.progress * 100))));
          }
          if (m.status) {
            setOcrStatus(m.status.replace(/_/g, ' '));
          }
        },
      });
      const ret = await worker.recognize(imagePreview.dataUrl);
      const extracted = (ret?.data?.text || '').trim();
      setOcrProgress(100);
      setOcrStatus('OCR complete');
      setOcrText(extracted || '(No readable text detected in this image.)');
    } catch {
      setError('OCR engine could not scan this image right now. Try a clearer photo or run Gemini Vision.');
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch {
          // ignore
        }
      }
      setOcrRunning(false);
    }
  }

  async function handleCopyOcr() {
    if (!ocrText) return;
    try {
      await navigator.clipboard.writeText(ocrText);
      setOcrCopied(true);
      window.setTimeout(() => setOcrCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleCopy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
            MULTIMODAL VISION ENGINE
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
          Astra Lens Web
        </h1>
        <p className="mt-1 text-sm astra-text-secondary">
          Drop any photo, book page, code error screenshot, or YouTube/Instagram profile screenshot for instant Study Notes, Flashcards, Quiz, Debugging, or Creator Audit.
        </p>
      </div>

      {/* Mode Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {LENS_MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-[#D4AF7A]/16 border-[#D4AF7A]/55'
                  : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/35'
              }`}
            >
              <Icon className="h-4 w-4 astra-text-gold mb-1.5" />
              <div className="font-display text-xs font-semibold astra-text-primary">{m.label}</div>
              <div className="mt-0.5 text-[10px] astra-text-muted leading-snug">{m.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Dropzone & Controls */}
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
          {imagePreview ? (
            <div className="space-y-3">
              <div className="relative inline-block max-w-full">
                <img
                  src={imagePreview.dataUrl}
                  alt={imagePreview.name}
                  className="max-h-64 rounded-xl border border-black/15 dark:border-white/15 mx-auto object-contain"
                />
                <button
                  type="button"
                  onClick={() => setImagePreview(null)}
                  aria-label="Remove uploaded image"
                  className="absolute -top-2 -right-2 h-8 w-8 rounded-full bg-black/80 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="font-mono text-xs astra-text-gold">{imagePreview.name}</div>
            </div>
          ) : (
            <div className="space-y-3 py-3">
              <div className="h-12 w-12 rounded-2xl bg-[#E8B84B]/14 border border-[#D4AF7A]/35 flex items-center justify-center astra-text-gold mx-auto">
                <Camera className="h-6 w-6" />
              </div>
              <div>
                <div className="font-display text-sm font-semibold astra-text-primary">
                  Drag &amp; Drop Screenshot or Photo Here
                </div>
                <p className="mt-1 text-xs astra-text-muted">
                  Supports PNG, JPG, WEBP, GIF up to 6 MB · Book pages, errors, UI screens, or creator profiles
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-metallic-gold h-10 px-5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Choose Image / Screenshot</span>
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileInput}
            className="hidden"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder={
              mode === 'custom'
                ? 'Ask anything specific about this image...'
                : 'Optional extra focus (e.g. "Explain in Hinglish" or "Focus on lines 12-20")'
            }
            aria-label="Astra Lens additional prompt"
            className="flex-1 h-11 rounded-xl astra-input px-4 text-sm"
          />
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!imagePreview || loading}
            className="btn-metallic-gold h-11 px-6 rounded-xl text-xs font-display tracking-[0.12em] flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? 'ANALYZING...' : 'RUN ASTRA LENS'}</span>
          </button>
        </div>

        {/* Local Browser OCR Scanner Bar (0-Token Tesseract.js — English & Hindi) */}
        <div className="pt-3 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] astra-text-gold flex items-center gap-1.5">
              <ScanText className="h-3.5 w-3.5" />
              In-Browser OCR (0-Token)
            </span>
            <select
              value={ocrLang}
              onChange={(e) => setOcrLang(e.target.value as 'eng' | 'hin' | 'eng+hin')}
              aria-label="OCR language"
              className="h-9 rounded-xl astra-input px-2.5 text-xs"
            >
              <option value="eng">English (eng)</option>
              <option value="hin">Hindi (hin)</option>
              <option value="eng+hin">English + Hindi</option>
            </select>
          </div>
          <button
            type="button"
            disabled={!imagePreview || ocrRunning}
            onClick={handleRunOcr}
            className="h-9 px-4 rounded-xl border border-[#D4AF7A]/50 bg-[#D4AF7A]/14 hover:bg-[#D4AF7A]/24 text-xs font-semibold astra-text-gold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <ScanText className="h-3.5 w-3.5" />
            <span>{ocrRunning ? `Scanning ${ocrProgress}%` : 'Extract Text (OCR)'}</span>
          </button>
        </div>

        {ocrRunning && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="astra-text-secondary capitalize">{ocrStatus || 'Scanning image...'}</span>
              <span className="astra-text-gold tabular-nums">{ocrProgress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#B88622] via-[#E8B84B] to-[#F7D77B] transition-[width] duration-150"
                style={{ width: `${ocrProgress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-500/10 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-200"
          >
            {error}
          </div>
        )}
        {meta && <div className="font-mono text-[11px] astra-text-gold">{meta}</div>}
      </div>

      {/* Editable OCR Output Card */}
      {ocrText && (
        <div className="liquid-glass-subtle p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-black/10 dark:border-white/10">
            <div className="flex items-center gap-2">
              <ScanText className="h-4 w-4 astra-text-gold" />
              <span className="font-display text-sm font-semibold astra-text-primary">
                OCR Extracted Text ({ocrLang.toUpperCase()})
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleCopyOcr}
                className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
              >
                {ocrCopied ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{ocrCopied ? 'Copied' : 'Copy'}</span>
              </button>
              {onSendToChat && (
                <button
                  type="button"
                  onClick={() =>
                    onSendToChat(
                      `Clean up, structure, and explain this OCR text extracted from "${imagePreview?.name || 'image'}":\n\n${ocrText}`,
                    )
                  }
                  className="btn-metallic-gold h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send to NI Chat</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onSaveToVault(
                    `OCR Scan: ${imagePreview?.name || 'Document'}`,
                    'Docs',
                    ocrText,
                    ['ocr', ocrLang],
                  );
                  setOcrSaved(true);
                  window.setTimeout(() => setOcrSaved(false), 2000);
                }}
                className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5 astra-text-gold" />
                <span>{ocrSaved ? 'Saved ✓' : 'Save to Vault'}</span>
              </button>
            </div>
          </div>
          <textarea
            rows={7}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            aria-label="Editable OCR extracted text"
            className="w-full rounded-xl astra-input p-3.5 font-mono text-xs leading-relaxed"
          />
        </div>
      )}

      {/* Rendered Multimodal Output */}
      {result && (
        <div className="liquid-glass-subtle p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/10 dark:border-white/10">
            <span className="font-display text-sm font-semibold astra-text-primary">
              Astra Lens Output · {LENS_MODES.find((m) => m.id === mode)?.label}
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleCopy}
                className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveToVault(
                    `Astra Lens: ${imagePreview?.name || mode}`,
                    mode === 'code-debug' ? 'Code' : 'Docs',
                    result,
                    ['astra-lens', mode],
                  );
                  setSaved(true);
                  window.setTimeout(() => setSaved(false), 2000);
                }}
                className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5 astra-text-gold" />
                <span>{saved ? 'Saved ✓' : 'Save to Vault'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateDrop({
                    title: `Astra Lens · ${LENS_MODES.find((m) => m.id === mode)?.label}`,
                    badge: 'ASTRA LENS VISION',
                    subtitle: activeModel.name.toUpperCase(),
                    body: result,
                  })
                }
                className="h-8 px-3 rounded-lg bg-[#D4AF7A]/16 border border-[#D4AF7A]/35 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Astra Drop</span>
              </button>
            </div>
          </div>
          <RichMarkdown content={result} />
        </div>
      )}
    </section>
  );
}
