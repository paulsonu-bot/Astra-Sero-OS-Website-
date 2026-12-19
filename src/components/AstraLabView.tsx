import { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileArchive,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { DEFAULT_LAB_HTML } from '../lib/constants';
import { downloadAstraLabZip } from '../lib/docTools';
import type { LiveModelConfig } from '../lib/types';

interface AstraLabViewProps {
  activeModel: LiveModelConfig;
  isGuest?: boolean;
  authToken?: string | null;
  labHtml: string;
  onChangeLabHtml: (html: string) => void;
  onSparkConsumed?: (serverRemaining?: number) => void;
  onLimitBlocked?: () => void;
}

const LAB_PRESETS = [
  'Build an obsidian & gold interactive habit streak board with local checkoffs',
  'Create a minimalist luxury currency & unit converter with dark glass styling',
  'Design an interactive sound-wave breathing pacer with 4-7-8 timer animation',
];

export function AstraLabView({
  activeModel,
  isGuest = false,
  authToken = null,
  labHtml,
  onChangeLabHtml,
  onSparkConsumed,
  onLimitBlocked,
}: AstraLabViewProps) {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [labTab, setLabTab] = useState<'split' | 'preview' | 'code'>('split');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMeta, setStatusMeta] = useState<string | null>(null);

  async function handleGenerate(customPrompt?: string) {
    const q = (customPrompt ?? prompt).trim();
    if (!q || generating) return;
    setGenerating(true);
    setError(null);
    setStatusMeta(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/ni/lab', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          prompt: q,
          currentCode: labHtml,
          modelId: activeModel.id,
          isGuest,
        }),
      });
      const data = await res.json();
      if (res.status === 429 || data.limitReached) {
        setError(data.error || '6-hour Free Spark Shield reached.');
        onLimitBlocked?.();
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not generate web artifact.');
      } else {
        onChangeLabHtml(data.html);
        onSparkConsumed?.(
          typeof data.remainingSparks === 'number' ? data.remainingSparks : undefined,
        );
        setPrompt('');
        const sec = ((data.elapsedMs || 1200) / 1000).toFixed(1);
        setStatusMeta(`Built in ${sec}s via ${activeModel.name}`);
      }
    } catch {
      setError('Unable to reach Astra Lab builder.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(labHtml);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  function handleDownloadHtml() {
    const blob = new Blob([labHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'astra-lab-artifact.html';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDownloadZip() {
    await downloadAstraLabZip(labHtml, 'astra-lab-project');
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
              STUDIO ENGINE · SANDBOXED PREVIEW
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            Astra Lab
          </h1>
          <p className="mt-1 text-sm astra-text-secondary">
            Generate, edit, and preview interactive web apps in real time with 1-tap HTML &amp; .ZIP export.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/10 dark:border-white/10">
            {(['split', 'preview', 'code'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLabTab(mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                  labTab === mode
                    ? 'btn-metallic-gold'
                    : 'astra-text-secondary hover:astra-text-primary'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.09] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 text-xs font-medium astra-text-primary flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Block'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.09] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 text-xs font-medium astra-text-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 astra-text-gold" />
            <span>Download .html</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadZip}
            className="h-9 px-3 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/24 border border-[#D4AF7A]/40 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>Download .ZIP</span>
          </button>
        </div>
      </div>

      <div className="liquid-glass p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
            placeholder="Describe a web app or modification to build live..."
            aria-label="Astra Lab prompt"
            className="flex-1 h-11 rounded-[14px] astra-input px-4 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleGenerate()}
              disabled={generating || !prompt.trim()}
              className="btn-metallic-gold h-11 px-5 rounded-[14px] text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap flex-1 sm:flex-none"
            >
              <Sparkles className="h-4 w-4" />
              <span>{generating ? 'Building...' : 'Build Live'}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeLabHtml(DEFAULT_LAB_HTML)}
              aria-label="Reset Astra Lab template"
              className="h-11 w-11 rounded-[14px] bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.09] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {LAB_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setPrompt(preset);
                handleGenerate(preset);
              }}
              className="text-[11px] astra-text-secondary hover:astra-text-gold bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/[0.07] rounded-lg px-2.5 py-1 transition-colors cursor-pointer text-left"
            >
              {preset}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-400/25 px-3 py-2 text-xs text-red-600 dark:text-red-200">
            {error}
          </div>
        )}
        {statusMeta && (
          <div className="font-mono text-[11px] astra-text-gold">{statusMeta}</div>
        )}
      </div>

      <div
        className={`grid gap-4 ${
          labTab === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {(labTab === 'split' || labTab === 'preview') && (
          <div className="liquid-glass overflow-hidden flex flex-col min-h-[420px]">
            <div className="px-4 py-2.5 border-b border-black/10 dark:border-white/10 flex items-center justify-between bg-[#141720]">
              <span className="text-xs font-medium text-[#DCE1EC] flex items-center gap-2">
                <Eye className="h-3.5 w-3.5 text-[#E8B84B]" /> Live Sandboxed Preview
              </span>
              <span className="font-mono text-[10px] text-[#8E96A8]">sandbox=allow-scripts</span>
            </div>
            <iframe
              title="Astra Lab Live Sandboxed Preview"
              sandbox="allow-scripts"
              srcDoc={labHtml}
              className="w-full flex-1 min-h-[380px] bg-[#06070A] border-0"
            />
          </div>
        )}

        {(labTab === 'split' || labTab === 'code') && (
          <div className="liquid-glass overflow-hidden flex flex-col min-h-[420px]">
            <div className="px-4 py-2.5 border-b border-black/10 dark:border-white/10 flex items-center justify-between bg-[#141720]">
              <span className="text-xs font-medium text-[#DCE1EC] flex items-center gap-2">
                <Code2 className="h-3.5 w-3.5 text-[#D4AF7A]" /> Live HTML / CSS / JS Editor
              </span>
              <span className="font-mono text-[10px] text-[#8E96A8] flex items-center gap-1">
                <Play className="h-3 w-3 text-[#E8B84B]" /> Auto-sync
              </span>
            </div>
            <textarea
              aria-label="Astra Lab HTML code editor"
              value={labHtml}
              onChange={(e) => onChangeLabHtml(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full min-h-[380px] bg-[#07090D] p-4 font-mono text-xs leading-relaxed text-[#E3E9F4] focus:outline-none resize-none"
            />
          </div>
        )}
      </div>
    </section>
  );
}
