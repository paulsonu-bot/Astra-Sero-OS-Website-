import { useEffect, useRef, useState } from 'react';
import { Check, Download, Share2, Sparkles, X } from 'lucide-react';
import { renderAstraDropCanvas } from '../lib/astraDrop';
import type { AstraDropPayload } from '../lib/types';

interface AstraDropModalProps {
  payload: AstraDropPayload | null;
  onClose: () => void;
}

export function AstraDropModal({ payload, onClose }: AstraDropModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [format, setFormat] = useState<'story' | 'square'>('story');
  const [dataUrl, setDataUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [shareState, setShareState] = useState<'idle' | 'shared' | 'downloaded'>('idle');

  useEffect(() => {
    if (!payload || !canvasRef.current) return;
    let active = true;
    setRendering(true);
    setShareState('idle');
    renderAstraDropCanvas(canvasRef.current, payload, format).then((url) => {
      if (active) {
        setDataUrl(url);
        setRendering(false);
      }
    });
    return () => {
      active = false;
    };
  }, [payload, format]);

  if (!payload) return null;

  const safeSlug = (payload.title || 'astra-drop')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `astra-drop-${safeSlug || 'card'}-${format}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShareState('downloaded');
    setTimeout(() => setShareState('idle'), 2200);
  };

  const handleShare = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob((b) => resolve(b), 'image/png'),
      );
      if (blob && typeof navigator !== 'undefined' && navigator.share) {
        const file = new File([blob], `astra-drop-${safeSlug || 'card'}.png`, {
          type: 'image/png',
        });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: payload.title,
            text: 'Created in Astra Sero OS · Neural Intelligence',
            files: [file],
          });
          setShareState('shared');
          setTimeout(() => setShareState('idle'), 2200);
          return;
        }
      }
    } catch {
      // Fallback to direct PNG download if share sheet is dismissed or unavailable
    }
    handleDownload();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Astra Drop Share Card"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-md"
      />

      <div className="relative z-10 w-full max-w-xl liquid-glass-elevated p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-live">LIVE</span>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                Astra Drop · PNG Card Studio
              </span>
            </div>
            <h2 className="font-display text-lg font-semibold astra-text-primary mt-1">
              Velvet Obsidian Share Card
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Astra Drop"
            className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center astra-text-secondary hover:astra-text-primary transition active:scale-[0.96]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Aspect Toggle */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="inline-flex rounded-xl p-1 border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setFormat('story')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                format === 'story'
                  ? 'gold-cta'
                  : 'astra-text-secondary hover:astra-text-primary'
              }`}
            >
              Portrait 4:5 (1080×1350)
            </button>
            <button
              type="button"
              onClick={() => setFormat('square')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                format === 'square'
                  ? 'gold-cta'
                  : 'astra-text-secondary hover:astra-text-primary'
              }`}
            >
              Square 1:1 (1080×1080)
            </button>
          </div>
          <span className="text-[11px] font-mono astra-text-muted hidden sm:inline">
            HD PNG · Watermarked
          </span>
        </div>

        {/* Live Canvas Preview */}
        <div className="rounded-2xl overflow-hidden border border-[#D4AF7A]/25 bg-[#06070A] flex items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            className={`w-full h-auto max-h-[52vh] object-contain rounded-xl transition-opacity duration-200 ${
              rendering ? 'opacity-60' : 'opacity-100'
            }`}
          />
        </div>

        {/* Export Actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 text-[11px] astra-text-muted">
            <Sparkles className="h-3.5 w-3.5 astra-text-gold" />
            <span>Includes Astra Sero brushed titanium emblem &amp; watermark</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleShare}
              disabled={!dataUrl || rendering}
              className="px-4 py-2.5 rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-white/[0.06] text-xs font-medium astra-text-primary flex items-center gap-2 hover:border-[#D4AF7A]/50 transition active:scale-[0.96] disabled:opacity-50"
            >
              {shareState === 'shared' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Shared
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!dataUrl || rendering}
              className="gold-cta px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50"
            >
              {shareState === 'downloaded' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  PNG Saved
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Download PNG
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
