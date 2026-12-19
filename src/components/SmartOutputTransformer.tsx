import { useState } from 'react';
import {
  Check,
  Copy,
  FileSpreadsheet,
  FileText,
  Kanban,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { exportMarkdownToPdf, exportMarkdownToXlsx } from '../lib/docTools';
import { getOrCreateClientId } from '../lib/storage';
import { RichMarkdown } from './RichMarkdown';
import type { TransformMode } from '../lib/types';

interface SmartOutputTransformerProps {
  sourceText: string;
  sourceTitle: string;
  authToken?: string | null;
  isGuest?: boolean;
  onSaveToKanban?: (title: string, content: string, source: 'Transformer') => void;
  onNotice?: (msg: string) => void;
}

const TRANSFORM_PILLS: Array<{ mode: TransformMode; label: string }> = [
  { mode: 'shorter', label: '50% Shorter' },
  { mode: 'hinglish', label: 'Make Hinglish' },
  { mode: 'table', label: 'To Table' },
  { mode: 'video-script', label: 'To Video Script' },
  { mode: 'pro-tone', label: 'Pro Tone' },
];

export function SmartOutputTransformer({
  sourceText,
  sourceTitle,
  authToken = null,
  isGuest = false,
  onSaveToKanban,
  onNotice,
}: SmartOutputTransformerProps) {
  const [loadingMode, setLoadingMode] = useState<TransformMode | null>(null);
  const [result, setResult] = useState<{ mode: TransformMode; label: string; text: string; elapsedMs: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function runTransform(mode: TransformMode, label: string) {
    if (loadingMode || !sourceText.trim()) return;
    setLoadingMode(mode);
    setError(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/ni/transform', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          text: sourceText,
          mode,
          isGuest,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.text) {
        setError(data.error || 'Could not transform response right now.');
      } else {
        setResult({
          mode,
          label,
          text: data.text,
          elapsedMs: Number(data.elapsedMs || 0),
        });
      }
    } catch {
      setError('Connection interrupted while transforming response.');
    } finally {
      setLoadingMode(null);
    }
  }

  async function handleCopy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      onNotice?.('Copied transformed output');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <div className="pt-2.5 mt-2 border-t border-black/8 dark:border-white/[0.06] space-y-2.5">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-mono astra-text-gold shrink-0 mr-1">
          <Sparkles className="h-3 w-3" />
          <span>TRANSFORM:</span>
        </span>
        {TRANSFORM_PILLS.map((pill) => {
          const busy = loadingMode === pill.mode;
          const active = result?.mode === pill.mode;
          return (
            <button
              key={pill.mode}
              type="button"
              disabled={Boolean(loadingMode)}
              onClick={() => runTransform(pill.mode, pill.label)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                active
                  ? 'bg-[#E8B84B]/20 border border-[#D4AF7A]/50 astra-text-gold'
                  : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-[#D4AF7A]/15 border border-black/8 dark:border-white/[0.08] astra-text-secondary hover:astra-text-primary'
              }`}
            >
              {busy && <Loader2 className="h-3 w-3 animate-spin astra-text-gold" />}
              <span>{pill.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-400/25 px-3 py-2 text-xs text-red-600 dark:text-red-200">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-2xl bg-black/[0.03] dark:bg-[#0A0C12] border border-[#D4AF7A]/35 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/8 dark:border-white/[0.07]">
            <div className="flex items-center gap-2 font-mono text-[10px] astra-text-gold">
              <span>SMART TRANSFORM · {result.label.toUpperCase()}</span>
              {result.elapsedMs > 0 && (
                <span className="astra-text-muted tabular-nums">
                  · {(result.elapsedMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              aria-label="Close transformed output"
              className="h-6 w-6 rounded-md hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center astra-text-muted cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="text-xs sm:text-sm astra-text-primary select-text">
            <RichMarkdown content={result.text} />
          </div>

          <div className="pt-2 border-t border-black/8 dark:border-white/[0.07] flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="h-7 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[11px] astra-text-primary flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 astra-text-gold" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportMarkdownToPdf(result.text, `${sourceTitle}-${result.mode}`);
                onNotice?.('Exported transformed .pdf');
              }}
              className="h-7 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[11px] astra-text-secondary flex items-center gap-1 cursor-pointer"
            >
              <FileText className="h-3 w-3 astra-text-gold" />
              <span>Export .pdf</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportMarkdownToXlsx(result.text, `${sourceTitle}-${result.mode}`);
                onNotice?.('Exported transformed .xlsx');
              }}
              className="h-7 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[11px] astra-text-secondary flex items-center gap-1 cursor-pointer"
            >
              <FileSpreadsheet className="h-3 w-3 astra-text-gold" />
              <span>Export .xlsx</span>
            </button>

            {onSaveToKanban && (
              <button
                type="button"
                onClick={() => {
                  onSaveToKanban(`${sourceTitle} (${result.label})`, result.text, 'Transformer');
                  onNotice?.('Saved to Astra Kanban Board');
                }}
                className="h-7 px-2.5 rounded-lg bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/40 text-[11px] font-medium astra-text-gold flex items-center gap-1 cursor-pointer"
              >
                <Kanban className="h-3 w-3" />
                <span>Send to Board</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
