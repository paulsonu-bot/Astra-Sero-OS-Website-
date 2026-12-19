import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import {
  Download,
  EyeOff,
  Globe,
  RotateCcw,
  Square,
  Trash2,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import { getOrCreateClientId } from '../lib/storage';

interface BoxAnnotation {
  id: string;
  kind: 'highlight' | 'redact';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

interface TextAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}

type FilterPreset = 'none' | 'noir' | 'gold' | 'contrast' | 'grayscale' | 'blur';

interface EvidencePhotoEditorProps {
  initialImageUrl?: string | null;
  authToken?: string | null;
  isGuest?: boolean;
  allowUrlImport?: boolean;
  title?: string;
}

const FILTER_CSS: Record<FilterPreset, string> = {
  none: 'none',
  noir: 'contrast(1.22) brightness(0.92) saturate(0.65)',
  gold: 'sepia(0.28) saturate(1.25) contrast(1.06)',
  contrast: 'contrast(1.38) saturate(1.12)',
  grayscale: 'grayscale(1) contrast(1.15)',
  blur: 'blur(2.5px)',
};

export function EvidencePhotoEditor({
  initialImageUrl = null,
  authToken = null,
  isGuest = false,
  allowUrlImport = true,
  title = 'Quick Evidence & Photo Editor',
}: EvidencePhotoEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [imageSrc, setImageSrc] = useState<string | null>(initialImageUrl);
  const [urlInput, setUrlInput] = useState('');
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [tool, setTool] = useState<'highlight' | 'redact' | 'text'>('highlight');
  const [captionText, setCaptionText] = useState('KEY EVIDENCE');
  const [captionColor, setCaptionColor] = useState('#EF4444');
  const [filterPreset, setFilterPreset] = useState<FilterPreset>('none');
  const [exportMaxWidth, setExportMaxWidth] = useState<number>(1280);

  const [boxes, setBoxes] = useState<BoxAnnotation[]>([]);
  const [texts, setTexts] = useState<TextAnnotation[]>([]);
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [imgDimensions, setImgDimensions] = useState<{ w: number; h: number }>({ w: 960, h: 540 });

  useEffect(() => {
    if (initialImageUrl && initialImageUrl !== imageSrc) {
      setImageSrc(initialImageUrl);
      setBoxes([]);
      setTexts([]);
      setStatusError(null);
    }
  }, [initialImageUrl]);

  function drawAll(
    img: HTMLImageElement | null,
    boxList: BoxAnnotation[],
    textList: TextAnnotation[],
    activeDraft: { x: number; y: number; w: number; h: number } | null,
    filter: FilterPreset,
  ) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (img) {
      ctx.save();
      ctx.filter = FILTER_CSS[filter];
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0B0D14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(232,184,75,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
      ctx.fillStyle = '#E8B84B';
      ctx.font = '600 22px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload a photo or import a URL to annotate', canvas.width / 2, canvas.height / 2 - 6);
      ctx.fillStyle = '#9BA3B8';
      ctx.font = '400 14px Inter, sans-serif';
      ctx.fillText('Draw red highlight boxes, redact private areas, add captions & export PNG', canvas.width / 2, canvas.height / 2 + 22);
    }

    for (const b of boxList) {
      const rx = b.w >= 0 ? b.x : b.x + b.w;
      const ry = b.h >= 0 ? b.y : b.y + b.h;
      const rw = Math.abs(b.w);
      const rh = Math.abs(b.h);
      if (b.kind === 'redact') {
        ctx.save();
        ctx.fillStyle = '#090A0E';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = 'rgba(232,184,75,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.fillStyle = 'rgba(232,184,75,0.75)';
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        if (rw > 70 && rh > 22) {
          ctx.fillText('REDACTED', rx + rw / 2, ry + rh / 2 + 4);
        }
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = 'rgba(239,68,68,0.14)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = b.color || '#EF4444';
        ctx.lineWidth = Math.max(3, Math.round(canvas.width / 260));
        ctx.shadowColor = 'rgba(239,68,68,0.65)';
        ctx.shadowBlur = 10;
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.restore();
      }
    }

    if (activeDraft) {
      const rx = activeDraft.w >= 0 ? activeDraft.x : activeDraft.x + activeDraft.w;
      const ry = activeDraft.h >= 0 ? activeDraft.y : activeDraft.y + activeDraft.h;
      const rw = Math.abs(activeDraft.w);
      const rh = Math.abs(activeDraft.h);
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = tool === 'redact' ? '#E8B84B' : '#EF4444';
      ctx.lineWidth = 3;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }

    for (const t of textList) {
      ctx.save();
      const fontSize = Math.max(20, Math.round(canvas.width / 36));
      ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
      const metrics = ctx.measureText(t.text);
      const padX = 12;
      const padY = 8;
      const boxW = metrics.width + padX * 2;
      const boxH = fontSize + padY * 2;
      ctx.fillStyle = 'rgba(6, 7, 10, 0.84)';
      ctx.fillRect(t.x - padX, t.y - fontSize - padY / 2, boxW, boxH);
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x - padX, t.y - fontSize - padY / 2, boxW, boxH);
      ctx.fillStyle = t.color;
      ctx.textAlign = 'left';
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
  }

  useEffect(() => {
    if (!imageSrc) {
      imgRef.current = null;
      drawAll(null, boxes, texts, draftBox, filterPreset);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const maxW = 1200;
      const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
      const w = Math.max(320, Math.round(img.naturalWidth * scale));
      const h = Math.max(200, Math.round(img.naturalHeight * scale));
      setImgDimensions({ w, h });
      if (canvasRef.current) {
        canvasRef.current.width = w;
        canvasRef.current.height = h;
      }
      drawAll(img, boxes, texts, draftBox, filterPreset);
    };
    img.onerror = () => {
      setStatusError('Could not render image on canvas.');
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    drawAll(imgRef.current, boxes, texts, draftBox, filterPreset);
  }, [boxes, texts, draftBox, filterPreset, tool]);

  function getCanvasCoords(e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const pt = getCanvasCoords(e);
    if (tool === 'text') {
      const label = captionText.trim() || 'HIGHLIGHT';
      setTexts((prev) => [
        ...prev,
        { id: `txt-${Date.now()}`, x: pt.x, y: pt.y, text: label, color: captionColor },
      ]);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    setDraftBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
  }

  function handlePointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!dragging || !draftBox) return;
    const pt = getCanvasCoords(e);
    setDraftBox((prev) => (prev ? { ...prev, w: pt.x - prev.x, h: pt.y - prev.y } : null));
  }

  function handlePointerUp() {
    if (!dragging || !draftBox) return;
    setDragging(false);
    if (Math.abs(draftBox.w) > 8 && Math.abs(draftBox.h) > 8) {
      setBoxes((prev) => [
        ...prev,
        {
          id: `box-${Date.now()}`,
          kind: tool === 'redact' ? 'redact' : 'highlight',
          x: draftBox.x,
          y: draftBox.y,
          w: draftBox.w,
          h: draftBox.h,
          color: '#EF4444',
        },
      ]);
    }
    setDraftBox(null);
  }

  function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusError('Please select a PNG, JPG, or WEBP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageSrc(reader.result);
        setBoxes([]);
        setTexts([]);
        setStatusError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function handleImportUrl() {
    const clean = urlInput.trim();
    if (!clean || loadingUrl) return;
    setLoadingUrl(true);
    setStatusError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/agent/fetch-image', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ url: clean, isGuest }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.dataUrl) {
        setStatusError(data.error || 'Could not load image from URL.');
      } else {
        setImageSrc(data.dataUrl);
        setBoxes([]);
        setTexts([]);
        setUrlInput('');
      }
    } catch {
      setStatusError('Unable to reach image proxy.');
    } finally {
      setLoadingUrl(false);
    }
  }

  function handleUndo() {
    if (tool === 'text' && texts.length > 0) {
      setTexts((prev) => prev.slice(0, -1));
    } else if (boxes.length > 0) {
      setBoxes((prev) => prev.slice(0, -1));
    } else if (texts.length > 0) {
      setTexts((prev) => prev.slice(0, -1));
    }
  }

  function handleExportPng() {
    const source = canvasRef.current;
    if (!source) return;
    const scale = source.width > exportMaxWidth ? exportMaxWidth / source.width : 1;
    const out = document.createElement('canvas');
    out.width = Math.round(source.width * scale);
    out.height = Math.round(source.height * scale);
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(source, 0, 0, out.width, out.height);
    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `astra-edited-evidence-${Date.now().toString(36)}.png`;
    a.click();
  }

  return (
    <div className="liquid-glass p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold astra-text-primary">{title}</h3>
          <p className="text-xs astra-text-muted">
            Draw red evidence boxes, redact sensitive details, add captions, apply filters &amp; export PNG.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.09] dark:hover:bg-white/[0.12] border border-black/10 dark:border-white/12 text-xs font-medium astra-text-primary flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 astra-text-gold" />
            <span>Upload Photo</span>
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            className="btn-metallic-gold h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export PNG</span>
          </button>
        </div>
      </div>

      {allowUrlImport && (
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 astra-text-muted" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleImportUrl()}
              placeholder="Paste public PNG/JPG image URL to edit directly in-app..."
              className="astra-input w-full h-9 rounded-xl pl-8 pr-3 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleImportUrl}
            disabled={loadingUrl || !urlInput.trim()}
            className="h-9 px-4 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/40 text-xs font-medium astra-text-gold disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            {loadingUrl ? 'Loading...' : 'Import Image URL'}
          </button>
        </div>
      )}

      {statusError && (
        <div className="rounded-xl bg-red-500/10 border border-red-400/30 px-3 py-2 text-xs text-red-600 dark:text-red-200">
          {statusError}
        </div>
      )}

      {/* Annotation & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('highlight')}
            className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              tool === 'highlight'
                ? 'bg-red-500/20 text-red-600 dark:text-red-300 border border-red-400/45'
                : 'astra-text-secondary hover:astra-text-primary'
            }`}
          >
            <Square className="h-3.5 w-3.5" />
            <span>Red Evidence Box</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('redact')}
            className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              tool === 'redact'
                ? 'bg-[#E8B84B]/20 astra-text-gold border border-[#D4AF7A]/45'
                : 'astra-text-secondary hover:astra-text-primary'
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>Redact / Hide</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('text')}
            className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              tool === 'text'
                ? 'bg-[#E8B84B]/20 astra-text-gold border border-[#D4AF7A]/45'
                : 'astra-text-secondary hover:astra-text-primary'
            }`}
          >
            <TypeIcon className="h-3.5 w-3.5" />
            <span>Tap Text Label</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Photo filter preset"
            value={filterPreset}
            onChange={(e) => setFilterPreset(e.target.value as FilterPreset)}
            className="h-8 rounded-lg astra-input px-2.5 text-xs"
          >
            <option value="none">Filter: Original</option>
            <option value="noir">Obsidian Noir</option>
            <option value="gold">Warm Metallic Gold</option>
            <option value="contrast">High Contrast</option>
            <option value="grayscale">Documentary B&amp;W</option>
            <option value="blur">Soft Blur</option>
          </select>

          <select
            aria-label="Export width"
            value={exportMaxWidth}
            onChange={(e) => setExportMaxWidth(Number(e.target.value))}
            className="h-8 rounded-lg astra-input px-2 text-xs font-mono"
          >
            <option value={1920}>Max 1920px</option>
            <option value={1280}>Max 1280px</option>
            <option value={800}>Max 800px</option>
          </select>

          <button
            type="button"
            onClick={handleUndo}
            disabled={boxes.length === 0 && texts.length === 0}
            className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary hover:astra-text-primary disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBoxes([]);
              setTexts([]);
            }}
            disabled={boxes.length === 0 && texts.length === 0}
            className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary hover:text-red-500 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {tool === 'text' && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={captionText}
            onChange={(e) => setCaptionText(e.target.value)}
            placeholder="Label text (then click anywhere on canvas)..."
            className="astra-input flex-1 min-w-[200px] h-9 rounded-xl px-3 text-xs"
          />
          <div className="flex items-center gap-1.5">
            {['#EF4444', '#E8B84B', '#FFFFFF', '#22C55E'].map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Set caption color ${hex}`}
                onClick={() => setCaptionColor(hex)}
                className={`h-7 w-7 rounded-lg border-2 cursor-pointer ${
                  captionColor === hex ? 'border-white scale-105' : 'border-transparent opacity-75'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Interactive Drawing Canvas */}
      <div className="rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 bg-[#06070A] flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={imgDimensions.w}
          height={imgDimensions.h}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="w-full max-h-[460px] object-contain touch-none cursor-crosshair"
        />
      </div>
    </div>
  );
}
