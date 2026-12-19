import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  clearAllPhotoHistoryDb,
  deletePhotoFromHistoryDb,
  loadAllPhotoHistory,
  savePhotoToHistoryDb,
  type StoredPhotoItem,
} from '../lib/photoHistoryDb';
import { checkPhotoPromptSafety, PHOTO_SAFETY_POLICY_MESSAGE } from '../lib/photoSafety';
import { getOrCreateClientId } from '../lib/storage';
import type { AstraDropPayload, VaultCategory } from '../lib/types';

interface PhotoStudioViewProps {
  authToken: string | null;
  isGuest: boolean;
  guestSparksRemaining?: number;
  onCreateDrop: (payload: AstraDropPayload) => void;
  onSaveToVault: (title: string, category: VaultCategory, content: string) => void;
  onSparkConsumed?: (serverRemaining?: number) => void;
  onLimitBlocked?: () => void;
  initialPrompt?: string;
  autoStickyNotes?: boolean;
  launchNonce?: number;
}

interface DesignSpec {
  title: string;
  subtitle: string;
  badge: string;
  accentHex: string;
  secondaryHex: string;
}

interface StudyBoardNote {
  heading: string;
  tag: string;
  points: string[];
}

interface StudyBoardData {
  title: string;
  subtitle: string;
  accentHex: string;
  notes: StudyBoardNote[];
}

type PhotoResult = StoredPhotoItem;

const STYLE_PRESETS = [
  { id: 'cinematic', label: 'Cinematic Editorial' },
  { id: 'luxury-product', label: 'Luxury Product' },
  { id: 'anime-neon', label: 'Cyber Anime' },
  { id: 'indian-heritage', label: 'Royal Indian Art' },
  { id: 'minimal-poster', label: 'Minimal Poster' },
  { id: 'photoreal', label: 'Studio Photoreal' },
] as const;

const ASPECT_OPTIONS = [
  { id: '1:1', label: '1:1 Square', desc: '1024×1024' },
  { id: '16:9', label: '16:9 Wide', desc: '1344×768' },
  { id: '9:16', label: '9:16 Vertical', desc: '768×1344' },
  { id: '4:3', label: '4:3 Editorial', desc: '1024×768' },
] as const;

function createFreshSeed(): number {
  return Math.floor(Math.random() * 2_147_483_646) + 1;
}

async function cropBottomPercent(dataUrl: string, keepRatio = 0.88): Promise<string> {
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const targetH = Math.max(64, Math.floor(h * keepRatio));
        if (!w || !targetH || targetH >= h) {
          resolve(dataUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, targetH, 0, 0, w, targetH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function renderStudyNotesBoardCanvas(board: StudyBoardData, width: number, height: number): string {
  const w = Math.max(1280, width);
  const h = Math.max(960, height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#090B10');
  bg.addColorStop(0.5, '#12151F');
  bg.addColorStop(1, '#0A0C12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(232, 184, 75, 0.10)';
  for (let gx = 32; gx < w; gx += 32) {
    for (let gy = 32; gy < h; gy += 32) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  const accent = /^#[0-9a-fA-F]{6}$/.test(board.accentHex) ? board.accentHex : '#E8B84B';

  ctx.fillStyle = '#0F121B';
  ctx.fillRect(0, 0, w, 138);
  const barGrad = ctx.createLinearGradient(0, 138, w, 138);
  barGrad.addColorStop(0, 'transparent');
  barGrad.addColorStop(0.5, accent);
  barGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 136, w, 3);

  ctx.fillStyle = accent;
  ctx.font = '700 15px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('✦ STUDY NOTES BOARD  ·  KEY CONCEPTS & FACTS', 48, 42);

  ctx.fillStyle = '#F7F8FB';
  ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText((board.title || 'Study Notes Board').slice(0, 48), 48, 92);

  ctx.fillStyle = '#B7C0D1';
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillText((board.subtitle || 'Structured Key Facts & Revision Takeaways').slice(0, 76), 48, 120);

  const noteThemes = [
    { bg: '#FFF6D6', border: '#D4A73A', header: '#1A160B', tagBg: '#F1DC92', tagText: '#5A4108', body: '#272214' },
    { bg: '#EBF5FF', border: '#5B9BD5', header: '#0D2238', tagBg: '#CDE4FA', tagText: '#14426D', body: '#1A2D42' },
    { bg: '#ECF9F1', border: '#46A575', header: '#0E291B', tagBg: '#CBEEDB', tagText: '#115133', body: '#1A3426' },
    { bg: '#FDF0F5', border: '#D16C96', header: '#331020', tagBg: '#F7D2E2', tagText: '#6F1B40', body: '#3B1E2B' },
    { bg: '#F4F0FF', border: '#8E73D9', header: '#20153A', tagBg: '#E1D6FC', tagText: '#41257F', body: '#2B2147' },
    { bg: '#FFF2E6', border: '#DB8A3E', header: '#331C08', tagBg: '#FBDAB8', tagText: '#6F390A', body: '#3D2614' },
  ];

  const notes = board.notes.slice(0, 8);
  const cols = notes.length <= 4 ? 2 : notes.length <= 6 ? 3 : 4;
  const rows = Math.ceil(notes.length / cols);
  const padX = 46;
  const topY = 170;
  const bottomMargin = 62;
  const gap = 24;
  const cardW = (w - padX * 2 - gap * (cols - 1)) / cols;
  const cardH = Math.min(340, (h - topY - bottomMargin - gap * (rows - 1)) / rows);

  notes.forEach((note, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (cardW + gap);
    const y = topY + row * (cardH + gap);
    const theme = noteThemes[idx % noteThemes.length];
    const tilt = ((idx % 3) - 1) * 0.008;

    ctx.save();
    ctx.translate(x + cardW / 2, y + cardH / 2);
    ctx.rotate(tilt);
    ctx.translate(-cardW / 2, -cardH / 2);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;

    ctx.fillStyle = theme.bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, cardW, cardH, 16);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = theme.border;
    ctx.fillRect(24, 0, cardW - 48, 6);

    ctx.beginPath();
    ctx.arc(cardW / 2, 18, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#141721';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cardW / 2 - 1.5, 16.5, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#E8B84B';
    ctx.fill();

    const tagText = (note.tag || `NOTE ${idx + 1}`).toUpperCase();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
    const tagW = Math.min(cardW - 44, ctx.measureText(tagText).width + 18);
    ctx.fillStyle = theme.tagBg;
    ctx.beginPath();
    ctx.roundRect(22, 34, tagW, 24, 6);
    ctx.fill();
    ctx.fillStyle = theme.tagText;
    ctx.fillText(tagText, 31, 50);

    ctx.fillStyle = theme.header;
    ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
    const headingLines = wrapCanvasLines(ctx, note.heading, cardW - 44, 2);
    let textY = 86;
    for (const hl of headingLines) {
      ctx.fillText(hl, 22, textY);
      textY += 26;
    }

    ctx.fillStyle = `${theme.border}66`;
    ctx.fillRect(22, textY - 10, cardW - 44, 1.5);
    textY += 12;

    ctx.font = '500 15.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = theme.body;
    const bulletMaxW = cardW - 60;
    for (const pt of note.points.slice(0, 3)) {
      if (textY > cardH - 22) break;
      ctx.fillStyle = theme.border;
      ctx.beginPath();
      ctx.arc(28, textY - 5, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.body;
      const wrappedPt = wrapCanvasLines(ctx, pt, bulletMaxW, 3);
      for (const line of wrappedPt) {
        if (textY > cardH - 16) break;
        ctx.fillText(line, 40, textY);
        textY += 21;
      }
      textY += 6;
    }

    ctx.restore();
  });

  return canvas.toDataURL('image/png');
}

function getEngineBadgeLabel(source: PhotoResult['source']): string {
  switch (source) {
    case 'study-board':
      return 'HD STUDY BOARD';
    case 'cloudflare-lucid':
      return 'LUCID ORIGIN · CF';
    case 'cloudflare-flux':
      return 'FLUX PRO · CF';
    case 'huggingface-flux':
      return 'FLUX PRO · HF';
    case 'huggingface-sdxl':
      return 'SDXL STUDIO · HF';
    default:
      return 'FLUX PRO HD';
  }
}

export function PhotoStudioView({
  authToken,
  isGuest,
  guestSparksRemaining,
  onCreateDrop,
  onSaveToVault,
  onSparkConsumed,
  onLimitBlocked,
  initialPrompt,
  autoStickyNotes = false,
  launchNonce,
}: PhotoStudioViewProps) {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<string>('cinematic');
  const [aspectRatio, setAspectRatio] = useState<string>('1:1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [renderStageIdx, setRenderStageIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isSafetyBlocked, setIsSafetyBlocked] = useState(false);
  const [result, setResult] = useState<PhotoResult | null>(null);
  const [history, setHistory] = useState<PhotoResult[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const lastNonceRef = useRef<number | undefined>(undefined);
  const activeAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  // Hydrate persistent IndexedDB All Photos gallery cleanly without touching localStorage with heavy PNGs
  useEffect(() => {
    let alive = true;
    void loadAllPhotoHistory()
      .then((items) => {
        if (!alive || items.length === 0) return;
        setHistory(items);
        setResult((prev) => prev ?? items[0]);
      })
      .catch(() => {
        // never crash UI on storage hiccup
      });
    return () => {
      alive = false;
      activeAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!launchNonce || launchNonce === lastNonceRef.current) return;
    lastNonceRef.current = launchNonce;
    const clean = (initialPrompt || '').trim();
    if (autoStickyNotes) {
      setStyle('minimal-poster');
      const nextPrompt = clean
        ? `Sticky notes study board for: ${clean}`
        : 'Sticky notes study board with 6 crisp revision cards on Modern Physics';
      setPrompt(nextPrompt);
      if (clean) {
        void handleGenerate(nextPrompt);
      }
    } else if (clean) {
      setPrompt(clean);
      void handleGenerate(clean);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchNonce]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!isGenerating) {
      setRenderStageIdx(0);
      return;
    }
    setRenderStageIdx(0);
    const t1 = window.setTimeout(() => setRenderStageIdx(1), 2600);
    const t2 = window.setTimeout(() => setRenderStageIdx(2), 8200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isGenerating]);

  async function requestPhotoOnce(
    activePrompt: string,
    seed: number,
    signal: AbortSignal,
  ): Promise<{
    ok: boolean;
    status: number;
    blocked?: boolean;
    quotaExceeded?: boolean;
    data?: Record<string, unknown>;
    error?: string;
  }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Astra-Client-Id': getOrCreateClientId(),
      'X-Requested-With': 'AstraSeroOS',
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    const res = await fetch('/api/photo/generate', {
      method: 'POST',
      credentials: 'include',
      headers,
      signal,
      body: JSON.stringify({
        prompt: activePrompt,
        aspectRatio,
        style,
        seed,
        isGuest,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        status: res.status,
        blocked: Boolean(data?.blocked || data?.code === 'BLOCKED_UNSAFE_PROMPT'),
        quotaExceeded: Boolean(data?.quotaExceeded),
        data,
        error:
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : `Image engine failed (HTTP ${res.status}).`,
      };
    }
    return { ok: true, status: res.status, data };
  }

  async function handleGenerate(overridePrompt?: string) {
    const activePrompt = (overridePrompt ?? prompt).trim();
    if (!activePrompt || isGenerating) return;

    // Clear prior errors & notices cleanly before every request
    setError(null);
    setIsSafetyBlocked(false);
    setNotice(null);

    // Client-side pre-flight strict multi-language safety guardrail
    const clientSafety = checkPhotoPromptSafety(activePrompt);
    if (!clientSafety.safe) {
      setIsSafetyBlocked(true);
      setError(PHOTO_SAFETY_POLICY_MESSAGE);
      return;
    }

    if (isGuest && typeof guestSparksRemaining === 'number' && guestSparksRemaining <= 0) {
      onLimitBlocked?.();
      setError('Your 3 Free Guest Sparks are complete. Please sign in to continue creating visuals.');
      return;
    }

    activeAbortRef.current?.abort();
    const requestSeq = ++requestSeqRef.current;
    setIsGenerating(true);

    const dimMap: Record<string, { w: number; h: number }> = {
      '1:1': { w: 1024, h: 1024 },
      '16:9': { w: 1344, h: 768 },
      '9:16': { w: 768, h: 1344 },
      '4:3': { w: 1024, h: 768 },
    };
    const targetDims = dimMap[aspectRatio] || dimMap['1:1'];

    try {
      let finalResponse: Awaited<ReturnType<typeof requestPhotoOnce>> | null = null;
      let usedSeed = createFreshSeed();

      // Up to 2 attempts: initial + 1 automatic retry on 429/5xx/timeout (never retry safety blocks or auth)
      for (let attempt = 0; attempt < 2; attempt++) {
        if (requestSeqRef.current !== requestSeq) return;
        usedSeed = createFreshSeed();
        const controller = new AbortController();
        activeAbortRef.current = controller;
        const timeoutId = window.setTimeout(() => controller.abort(), 58_000);

        try {
          const outcome = await requestPhotoOnce(activePrompt, usedSeed, controller.signal);
          window.clearTimeout(timeoutId);

          if (outcome.ok) {
            finalResponse = outcome;
            break;
          }

          if (outcome.blocked || outcome.status === 400 || outcome.status === 401 || outcome.status === 403 || outcome.quotaExceeded) {
            finalResponse = outcome;
            break;
          }

          const isRetryableHttp = outcome.status === 429 || outcome.status >= 500;
          if (!isRetryableHttp || attempt === 1) {
            finalResponse = outcome;
            break;
          }
        } catch (err) {
          window.clearTimeout(timeoutId);
          if (requestSeqRef.current !== requestSeq) return;
          if (attempt === 1) {
            const msg =
              err instanceof Error && err.name === 'AbortError'
                ? 'Image generation timed out. Tap Retry.'
                : 'Network hiccup while reaching image engine. Tap Retry.';
            setError(msg);
            return;
          }
        }

        // Brief backoff before automatic retry #2 with a fresh controller & fresh seed
        await new Promise((resolve) => setTimeout(resolve, 650));
      }

      if (requestSeqRef.current !== requestSeq) return;

      if (!finalResponse || !finalResponse.ok || !finalResponse.data) {
        if (finalResponse?.blocked) {
          setIsSafetyBlocked(true);
          setError(PHOTO_SAFETY_POLICY_MESSAGE);
        } else {
          if (finalResponse?.quotaExceeded || finalResponse?.status === 429) {
            onLimitBlocked?.();
          }
          setError(finalResponse?.error || 'All image engines timed out. Tap Retry.');
        }
        return;
      }

      const data = finalResponse.data;
      const spec: DesignSpec = (data?.designSpec as DesignSpec | undefined) || {
        title: activePrompt.slice(0, 44),
        subtitle: `${style.toUpperCase()} · ASTRA VISION`,
        badge: 'FLUX PRO',
        accentHex: '#E8B84B',
        secondaryHex: '#C4CDD8',
      };

      const w = Number(data?.width) || targetDims.w;
      const h = Number(data?.height) || targetDims.h;
      const studyBoardObj = data?.studyBoard as StudyBoardData | undefined;
      const hasStudyBoard =
        data?.source === 'study-board' &&
        Boolean(studyBoardObj && Array.isArray(studyBoardObj.notes));
      const hasRemoteImg =
        typeof data?.imageDataUrl === 'string' && data.imageDataUrl.startsWith('data:image/');

      if (!hasStudyBoard && !hasRemoteImg) {
        setError('Image engine returned an empty frame. Tap Retry.');
        return;
      }

      let finalRemoteUrl = hasRemoteImg ? String(data.imageDataUrl) : '';
      if (hasRemoteImg && (data?.needsBottomCrop || data?.source === 'flux-backup-crop')) {
        finalRemoteUrl = await cropBottomPercent(finalRemoteUrl, 0.88);
      }

      const finalDataUrl =
        hasStudyBoard && studyBoardObj
          ? renderStudyNotesBoardCanvas(studyBoardObj, w, h)
          : finalRemoteUrl;

      if (!finalDataUrl || !finalDataUrl.startsWith('data:image/')) {
        setError('Could not finalize rendered image canvas. Tap Retry.');
        return;
      }

      const resolvedSource: PhotoResult['source'] = hasStudyBoard
        ? 'study-board'
        : data?.source === 'cloudflare-lucid'
          ? 'cloudflare-lucid'
          : data?.source === 'cloudflare-flux'
            ? 'cloudflare-flux'
            : data?.source === 'huggingface-flux'
              ? 'huggingface-flux'
              : data?.source === 'huggingface-sdxl'
                ? 'huggingface-sdxl'
                : 'flux-backup-crop';

      const finalSpec: DesignSpec =
        hasStudyBoard && studyBoardObj
          ? {
              ...spec,
              title: String(studyBoardObj.title || spec.title),
              subtitle: String(studyBoardObj.subtitle || spec.subtitle),
              badge: 'STUDY BOARD',
            }
          : spec;

      const resolvedSeed = Number(data?.seed) || usedSeed;
      const next: PhotoResult = {
        id: `photo-${Date.now()}-${resolvedSeed}`,
        createdAt: Date.now(),
        seed: resolvedSeed,
        rawPrompt: activePrompt,
        style,
        aspectRatio,
        source: resolvedSource,
        imageDataUrl: finalDataUrl,
        enhancedPrompt: String(data?.enhancedPrompt || activePrompt),
        width: w,
        height: h,
        elapsedMs: Number(data?.elapsedMs || 0),
        designSpec: finalSpec,
      };

      setResult(next);
      setHistory((prev) => [next, ...prev.filter((item) => item.id !== next.id)].slice(0, 30));
      void savePhotoToHistoryDb(next);
      onSparkConsumed?.(
        typeof data?.remainingSparks === 'number' ? data.remainingSparks : undefined,
      );

      setNotice(
        resolvedSource === 'study-board'
          ? 'Rendered 100% readable high-res Study Notes Board PNG (Zero Watermark)'
          : resolvedSource === 'cloudflare-lucid'
            ? 'Generated studio-grade visual via Lucid Origin'
            : resolvedSource === 'cloudflare-flux'
              ? 'Generated HD zero-watermark visual via FLUX Pro (Cloudflare)'
              : resolvedSource === 'huggingface-flux' || resolvedSource === 'huggingface-sdxl'
                ? 'Generated HD zero-watermark visual via FLUX Studio'
                : 'Generated crisp watermark-free visual via FLUX Fast',
      );
    } catch {
      if (requestSeqRef.current === requestSeq) {
        setError('All image engines timed out. Tap Retry.');
      }
    } finally {
      if (requestSeqRef.current === requestSeq) {
        activeAbortRef.current = null;
        setIsGenerating(false);
      }
    }
  }

  function handleDownloadPng(item: PhotoResult) {
    try {
      const a = document.createElement('a');
      a.href = item.imageDataUrl;
      const slug = (item.designSpec.title || 'astra-photo')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32);
      a.download = `${slug || 'astra-photo'}.png`;
      a.click();
      setNotice('Downloaded high-resolution PNG');
    } catch {
      setError('Unable to trigger file download in this browser view.');
    }
  }

  function handleDeletePhoto(id: string) {
    setHistory((prev) => {
      const remaining = prev.filter((item) => item.id !== id);
      if (result?.id === id) {
        setResult(remaining[0] ?? null);
      }
      return remaining;
    });
    void deletePhotoFromHistoryDb(id);
  }

  function handleClearAllPhotos() {
    setHistory([]);
    setResult(null);
    void clearAllPhotoHistoryDb();
    setNotice('Cleared All Photos gallery');
  }

  const starterPrompts = [
    'Sticky notes study board for the French Revolution with key dates, causes & impact',
    'Luxury gold-and-obsidian Indian smartwatch studio product shot, dramatic rim lighting',
    'Cyberpunk Mumbai skyline at twilight, rain reflections, warm champagne gold neon lights',
  ];

  return (
    <div className="space-y-6 pb-32">
      <section className="liquid-glass liquid-rim-gold p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="badge-live">LIVE · ₹0 REAL GENERATION</span>
              <span className="font-mono text-[10px] astra-text-muted">ALL-INDIA MULTILINGUAL</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold astra-text-primary flex items-center gap-2">
              <ImageIcon className="h-5 w-5 astra-text-gold" />
              <span>Astra Photo Studio</span>
            </h2>
            <p className="text-xs sm:text-sm astra-text-secondary mt-1">
              Describe any visual in Hindi, Hinglish, English, or any regional language — Neural Intelligence enhances your prompt and renders a real downloadable PNG saved in All Photos.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <textarea
            ref={promptRef}
            rows={3}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              if (error) {
                setError(null);
                setIsSafetyBlocked(false);
              }
            }}
            placeholder="Describe your scene, thumbnail, poster, or product shot in any language..."
            className="w-full rounded-2xl astra-input p-3.5 text-sm resize-none"
          />

          <div className="flex flex-wrap gap-1.5">
            {starterPrompts.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setPrompt(s);
                  setError(null);
                  setIsSafetyBlocked(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#D4AF7A]/18 border border-black/10 dark:border-white/10 text-[11px] astra-text-secondary hover:astra-text-gold transition cursor-pointer text-left"
              >
                {s.slice(0, 56)}…
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] astra-text-muted">
                Visual Style
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STYLE_PRESETS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStyle(st.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      style === st.id
                        ? 'bg-[#D4AF7A]/20 border-[#D4AF7A]/55 astra-text-gold'
                        : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 astra-text-secondary'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] astra-text-muted">
                Aspect Ratio
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ASPECT_OPTIONS.map((ar) => (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => setAspectRatio(ar.id)}
                    className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                      aspectRatio === ar.id
                        ? 'bg-[#D4AF7A]/20 border-[#D4AF7A]/55 astra-text-gold'
                        : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 astra-text-secondary'
                    }`}
                  >
                    <div className="font-mono text-xs font-semibold">{ar.id}</div>
                    <div className="text-[10px] opacity-80 truncate">{ar.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-[11px] font-mono astra-text-muted">
              Lucid Origin &amp; FLUX Studio · Full-Res 1024px+ Engine
            </div>
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={isGenerating || !prompt.trim()}
              className="btn-metallic-gold h-11 px-6 rounded-xl text-xs sm:text-sm font-display font-semibold flex items-center gap-2 disabled:opacity-45 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Rendering Visual...</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  <span>Generate Image</span>
                </>
              )}
            </button>
          </div>

          {isGenerating && (() => {
            const sizeLabel =
              aspectRatio === '16:9'
                ? '1344x768'
                : aspectRatio === '9:16'
                  ? '768x1344'
                  : aspectRatio === '4:3'
                    ? '1024x768'
                    : '1024x1024';
            const stages = [
              { label: 'Routing FLUX Pro HD...', pct: 32 },
              { label: `Rendering ${sizeLabel}...`, pct: 68 },
              { label: 'Finalizing clean export...', pct: 92 },
            ];
            const activeStage = stages[Math.min(renderStageIdx, stages.length - 1)];
            return (
              <div
                role="status"
                aria-live="polite"
                className="p-3 rounded-xl border border-[#D4AF7A]/30 bg-black/[0.025] dark:bg-white/[0.03] space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="astra-text-gold font-medium">{activeStage.label}</span>
                  <span className="astra-text-muted">{activeStage.pct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D4AF7A] to-[#E8B84B] transition-all duration-700 ease-out"
                    style={{ width: `${activeStage.pct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {error && (
            <div className="p-3 rounded-xl bg-red-500/12 border border-red-400/35 text-xs text-red-600 dark:text-red-200 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                {isSafetyBlocked && <ShieldAlert className="h-4 w-4 shrink-0" />}
                <span>{error}</span>
              </span>
              {!isSafetyBlocked && (
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  className="px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-400/40 font-semibold hover:bg-red-500/30 shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/40 text-xs astra-text-gold">
              {notice}
            </div>
          )}
        </div>
      </section>

      {result && (
        <section className="liquid-glass-subtle p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 astra-text-gold" />
              <span className="font-display text-sm font-semibold astra-text-primary">
                {result.designSpec.title}
              </span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-[#D4AF7A]/15 border border-[#D4AF7A]/35 astra-text-gold">
                {getEngineBadgeLabel(result.source)} · {result.width}×{result.height} ·{' '}
                {(result.elapsedMs / 1000).toFixed(1)}s
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadPng(result)}
                className="btn-metallic-gold h-9 px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateDrop({
                    title: result.designSpec.title,
                    badge: 'ASTRA PHOTO DROP',
                    subtitle: `${result.width}×${result.height} · ${result.style.toUpperCase()}`,
                    body: `Enhanced NI Prompt:\n${result.enhancedPrompt}`,
                  })
                }
                className="h-9 px-3.5 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/40 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share via Astra Drop</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveToVault(
                    `Photo Prompt: ${result.designSpec.title}`,
                    'Prompts',
                    `### Astra Photo Studio Spec\n\n- **Resolution:** ${result.width}×${result.height}\n- **Style:** ${result.style}\n\n\`\`\`prompt\n${result.enhancedPrompt}\n\`\`\``,
                  );
                  setNotice('Saved enhanced prompt to Vault');
                }}
                className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>Save Prompt</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#D4AF7A]/35 bg-[#06070A] flex items-center justify-center max-h-[540px]">
            <img
              src={result.imageDataUrl}
              alt={result.designSpec.title}
              referrerPolicy="no-referrer"
              className="max-h-[540px] w-auto object-contain"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 text-xs">
            <div className="font-mono text-[10px] astra-text-gold uppercase mb-1">
              NI Enhanced Prompt
            </div>
            <p className="astra-text-secondary leading-relaxed">{result.enhancedPrompt}</p>
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono astra-text-gold">
              <Layers className="h-3.5 w-3.5" />
              <span>ALL PHOTOS ({history.length})</span>
            </div>
            <button
              type="button"
              onClick={handleClearAllPhotos}
              className="text-[11px] font-mono astra-text-muted hover:text-red-400 transition cursor-pointer"
            >
              Clear Gallery
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {history.map((item) => {
              const selected = result?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`group relative rounded-xl overflow-hidden border bg-[#06070A] aspect-square transition ${
                    selected
                      ? 'border-[#E8B84B] ring-2 ring-[#E8B84B]/40'
                      : 'border-black/10 dark:border-white/12 hover:border-[#D4AF7A]/55'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setResult(item)}
                    className="w-full h-full cursor-pointer block"
                    title={item.designSpec.title}
                  >
                    <img
                      src={item.imageDataUrl}
                      alt={item.designSpec.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePhoto(item.id)}
                    aria-label={`Remove ${item.designSpec.title}`}
                    className="absolute top-1.5 right-1.5 h-6 w-6 rounded-lg bg-black/70 text-white/80 hover:text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
