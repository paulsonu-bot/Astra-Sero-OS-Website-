import { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Share2,
} from 'lucide-react';
import {
  DOC_FORGE_THEMES,
  buildFlashcardsFromDoc,
  type DocForgeDocument,
} from '../../lib/docForge';
import {
  downloadFlashcardPng,
  renderFlashcardCanvasPng,
} from '../../lib/docForgeExporters';

interface DocForgeFlashcardPanelProps {
  doc: DocForgeDocument;
}

export function DocForgeFlashcardPanel({ doc }: DocForgeFlashcardPanelProps) {
  const cards = buildFlashcardsFromDoc(doc);
  const [idx, setIdx] = useState(0);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  if (cards.length === 0) return null;
  const safeIdx = Math.min(idx, cards.length - 1);
  const card = cards[safeIdx];
  const palette = DOC_FORGE_THEMES[doc.theme] || DOC_FORGE_THEMES['warm-gold'];
  const accent = doc.accentHex || palette.defaultAccent;

  async function handleShareCard() {
    setShareNote(null);
    const { blob } = await renderFlashcardCanvasPng(card, doc.theme, accent);
    if (!blob) return;
    const file = new File([blob], `note-card-${card.index}.png`, { type: 'image/png' });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };

    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      try {
        await nav.share({
          title: card.title,
          text: card.points.join('\n• ') || card.summary,
          files: [file],
        });
        setShareNote('Shared card.');
        return;
      } catch {
        // user cancelled or unsupported — fall through cleanly to download
      }
    }

    await downloadFlashcardPng(card, doc.theme, accent);
    setShareNote('Saved HD PNG card ready to share.');
  }

  async function handleDownloadAll() {
    setDownloadingAll(true);
    try {
      for (const c of cards) {
        await downloadFlashcardPng(c, doc.theme, accent);
      }
      setShareNote(`Downloaded ${cards.length} flashcard PNGs.`);
    } finally {
      setDownloadingAll(false);
    }
  }

  async function handleCopyCardText() {
    const txt = [card.title, card.summary, ...card.points.map((p) => `• ${p}`)]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="liquid-glass p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold astra-text-primary">
            Shareable Flashcards &amp; Note Cards
          </h3>
          <p className="text-xs astra-text-secondary">
            Clean high-resolution 1080×1350 PNG cards with zero watermarks — swipe, save, or share directly.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setIdx((v) => Math.max(0, v - 1))}
            aria-label="Previous card"
            className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-mono text-xs tabular-nums px-2 astra-text-secondary">
            {String(safeIdx + 1).padStart(2, '0')} / {String(cards.length).padStart(2, '0')}
          </span>
          <button
            type="button"
            disabled={safeIdx >= cards.length - 1}
            onClick={() => setIdx((v) => Math.min(cards.length - 1, v + 1))}
            aria-label="Next card"
            className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Card Visual Preview */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-6 flex justify-center">
          <div
            style={{
              backgroundColor: palette.bg,
              color: palette.text,
              borderColor: palette.border,
              borderTop: `4px solid ${accent}`,
              fontFamily: '"Inter", "Noto Sans Devanagari", system-ui, sans-serif',
            }}
            className="w-full max-w-[340px] aspect-[4/5] rounded-2xl border shadow-md p-6 flex flex-col justify-between overflow-hidden"
          >
            <div className="space-y-3 min-h-0">
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider">
                <span style={{ color: accent }} className="truncate">
                  {card.kicker}
                </span>
                <span style={{ color: palette.muted }} className="font-mono tabular-nums shrink-0">
                  {String(card.index).padStart(2, '0')}/{String(card.total).padStart(2, '0')}
                </span>
              </div>

              <h4 className="text-lg font-bold leading-snug line-clamp-2">{card.title}</h4>

              {card.imageDataUrl && (
                <div className="aspect-[16/9] rounded-xl overflow-hidden bg-black/5">
                  <img
                    src={card.imageDataUrl}
                    alt={card.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {card.summary && (
                <p style={{ color: palette.muted }} className="text-xs leading-relaxed line-clamp-3">
                  {card.summary}
                </p>
              )}

              {card.points.length > 0 && (
                <ul className="space-y-1.5 text-xs">
                  {card.points.slice(0, 4).map((pt, pIdx) => (
                    <li key={pIdx} className="flex items-start gap-2">
                      <span style={{ color: accent }} className="shrink-0">
                        •
                      </span>
                      <span className="line-clamp-2 leading-snug">{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {card.authorLine && (
              <div
                style={{ borderTopColor: palette.border, color: palette.muted }}
                className="pt-2.5 border-t text-[11px] font-medium truncate"
              >
                {card.authorLine}
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-6 space-y-3">
          <button
            type="button"
            onClick={() => void downloadFlashcardPng(card, doc.theme, accent)}
            className="btn-metallic-gold w-full h-11 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Download This Flashcard (.png)</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleShareCard()}
              className="h-10 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 astra-text-gold" />
              <span>Share Card</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyCardText()}
              className="h-10 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/[0.05] text-xs font-medium astra-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Text'}</span>
            </button>
          </div>

          {cards.length > 1 && (
            <button
              type="button"
              disabled={downloadingAll}
              onClick={() => void handleDownloadAll()}
              className="w-full h-10 px-4 rounded-xl border border-[#D4AF7A]/40 bg-[#D4AF7A]/10 text-xs font-medium astra-text-gold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloadingAll ? 'Rendering Deck...' : `Download All ${cards.length} Cards (.png)`}</span>
            </button>
          )}

          {shareNote && <p className="text-xs astra-text-gold">{shareNote}</p>}
        </div>
      </div>
    </div>
  );
}
