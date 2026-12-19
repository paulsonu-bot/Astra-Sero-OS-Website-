import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import {
  Calculator,
  Check,
  Clock,
  Copy,
  Download,
  GitCompare,
  ImageDown,
  KeyRound,
  Palette,
  QrCode,
  RefreshCw,
  SquareDashed,
  Upload,
} from 'lucide-react';
import {
  analyzeScriptSpeakingTime,
  calculateAspectHeight,
  computeLineDiff,
  convertStorageSize,
  extractDominantColorsFromPixels,
  framesToTimecode,
  generateStrongPassword,
  pxToRem,
  remToPx,
  timecodeToFrames,
  type ExtractedSwatch,
} from '../lib/microTools';
import { EvidencePhotoEditor } from './EvidencePhotoEditor';

type MicroToolTab =
  | 'compressor'
  | 'evidence'
  | 'script-timer'
  | 'qr'
  | 'palette'
  | 'password'
  | 'diff'
  | 'units';

interface MicroToolsViewProps {
  authToken?: string | null;
  isGuest?: boolean;
}

const TOOLS: Array<{ id: MicroToolTab; label: string; icon: typeof ImageDown }> = [
  { id: 'compressor', label: 'Image Compressor', icon: ImageDown },
  { id: 'evidence', label: 'Evidence Editor', icon: SquareDashed },
  { id: 'script-timer', label: 'Script Timer', icon: Clock },
  { id: 'qr', label: 'QR Generator', icon: QrCode },
  { id: 'palette', label: 'Color Extractor', icon: Palette },
  { id: 'password', label: 'Password Gen', icon: KeyRound },
  { id: 'diff', label: 'JSON / Text Diff', icon: GitCompare },
  { id: 'units', label: 'Unit & Aspect Calc', icon: Calculator },
];

export function MicroToolsView({ authToken = null, isGuest = false }: MicroToolsViewProps) {
  const [active, setActive] = useState<MicroToolTab>('compressor');
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  function copyWithFeedback(text: string, tag: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedTag(tag);
      window.setTimeout(() => setCopiedTag(null), 1600);
    });
  }

  // 1. Image Compressor & Resizer
  const [compSrc, setCompSrc] = useState<string | null>(null);
  const [compOrigBytes, setCompOrigBytes] = useState<number>(0);
  const [compOrigDim, setCompOrigDim] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [compQuality, setCompQuality] = useState<number>(82);
  const [compMaxW, setCompMaxW] = useState<number>(1280);
  const [compFormat, setCompFormat] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/jpeg');
  const [compOutUrl, setCompOutUrl] = useState<string | null>(null);
  const [compOutBytes, setCompOutBytes] = useState<number>(0);
  const compInputRef = useRef<HTMLInputElement | null>(null);

  function handleCompFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setCompOrigBytes(file.size);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCompSrc(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  useEffect(() => {
    if (!compSrc) return;
    const img = new Image();
    img.onload = () => {
      setCompOrigDim({ w: img.naturalWidth, h: img.naturalHeight });
      const scale = img.naturalWidth > compMaxW ? compMaxW / img.naturalWidth : 1;
      const w = Math.max(64, Math.round(img.naturalWidth * scale));
      const h = Math.max(64, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (compFormat === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL(compFormat, compQuality / 100);
      setCompOutUrl(dataUrl);
      const base64Len = dataUrl.split(',')[1]?.length || 0;
      setCompOutBytes(Math.round((base64Len * 3) / 4));
    };
    img.src = compSrc;
  }, [compSrc, compQuality, compMaxW, compFormat]);

  // 3. Script Speaking-Time & Word Counter
  const [scriptText, setScriptText] = useState(
    'Most creators spend three hours editing before testing whether their first five seconds actually hold attention. Here is the clean three-step framework to tighten your hook, cut filler, and double watch-time.',
  );
  const scriptStats = useMemo(() => analyzeScriptSpeakingTime(scriptText), [scriptText]);

  // 4. QR Code Generator
  const [qrValue, setQrValue] = useState('https://astrasero.os');
  const [qrTheme, setQrTheme] = useState<'gold' | 'classic'>('gold');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const val = qrValue.trim() || 'Astra Sero OS';
    QRCode.toDataURL(val, {
      width: 360,
      margin: 2,
      color:
        qrTheme === 'gold'
          ? { dark: '#E8B84B', light: '#06070A' }
          : { dark: '#0B0D14', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [qrValue, qrTheme]);

  // 5. Color Palette Picker & Extractor
  const [paletteImg, setPaletteImg] = useState<string | null>(null);
  const [swatches, setSwatches] = useState<ExtractedSwatch[]>([
    { hex: '#06070A', rgb: 'rgb(6, 7, 10)', hsl: 'hsl(225, 25%, 3%)', percentage: 44 },
    { hex: '#E8B84B', rgb: 'rgb(232, 184, 75)', hsl: 'hsl(42, 77%, 60%)', percentage: 24 },
    { hex: '#D4AF7A', rgb: 'rgb(212, 175, 122)', hsl: 'hsl(35, 51%, 65%)', percentage: 16 },
    { hex: '#F7F5F0', rgb: 'rgb(247, 245, 240)', hsl: 'hsl(43, 30%, 95%)', percentage: 16 },
  ]);
  const paletteInputRef = useRef<HTMLInputElement | null>(null);

  function handlePaletteUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      setPaletteImg(reader.result);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const scale = Math.min(1, 220 / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.max(16, Math.round(img.naturalWidth * scale));
        c.height = Math.max(16, Math.round(img.naturalHeight * scale));
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
        const extracted = extractDominantColorsFromPixels(pixels, 6);
        if (extracted.length > 0) setSwatches(extracted);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  // 6. Strong Password Generator
  const [pwLen, setPwLen] = useState(20);
  const [pwUpper, setPwUpper] = useState(true);
  const [pwLower, setPwLower] = useState(true);
  const [pwNums, setPwNums] = useState(true);
  const [pwSyms, setPwSyms] = useState(true);
  const [pwNoAmbig, setPwNoAmbig] = useState(false);
  const [pwNonce, setPwNonce] = useState(0);

  const generatedPw = useMemo(
    () =>
      generateStrongPassword({
        length: pwLen,
        uppercase: pwUpper,
        lowercase: pwLower,
        numbers: pwNums,
        symbols: pwSyms,
        excludeAmbiguous: pwNoAmbig,
      }),
    [pwLen, pwUpper, pwLower, pwNums, pwSyms, pwNoAmbig, pwNonce],
  );

  // 7. JSON / Text Diff Checker
  const [diffLeft, setDiffLeft] = useState(
    '{\n  "engine": "Astra Sero OS",\n  "version": "3.0",\n  "agents": 0\n}',
  );
  const [diffRight, setDiffRight] = useState(
    '{\n  "engine": "Astra Sero OS",\n  "version": "3.5",\n  "agents": 4,\n  "microTools": 8\n}',
  );
  const diffResult = useMemo(() => computeLineDiff(diffLeft, diffRight), [diffLeft, diffRight]);

  function tryPrettyJson() {
    try {
      setDiffLeft(JSON.stringify(JSON.parse(diffLeft), null, 2));
    } catch {
      // keep raw text
    }
    try {
      setDiffRight(JSON.stringify(JSON.parse(diffRight), null, 2));
    } catch {
      // keep raw text
    }
  }

  // 8. Smart Unit & Aspect-Ratio Calculator
  const [pxInput, setPxInput] = useState(24);
  const [remBase, setRemBase] = useState(16);
  const [aspectW, setAspectW] = useState(1920);
  const [aspectPreset, setAspectPreset] = useState<'16:9' | '9:16' | '4:5' | '1:1' | '21:9'>('16:9');
  const [storageVal, setStorageVal] = useState(2.5);
  const [storageUnit, setStorageUnit] = useState<'KB' | 'MB' | 'GB' | 'TB'>('GB');
  const [tcFrames, setTcFrames] = useState(1800);
  const [tcFps, setTcFps] = useState(30);
  const [tcInput, setTcInput] = useState('00:01:00:00');

  const [ratioW, ratioH] = aspectPreset.split(':').map(Number);
  const calculatedH = calculateAspectHeight(aspectW, ratioW, ratioH);
  const storageTable = useMemo(() => convertStorageSize(storageVal, storageUnit), [storageVal, storageUnit]);

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono astra-text-gold">
            <span>0 TOKENS</span>
            <span aria-hidden="true">·</span>
            <span>100% LOCAL IN-BROWSER UTILITY SUITE</span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            Astra Micro-Tools
          </h1>
          <p className="mt-1 text-sm astra-text-secondary">
            8 everyday creator &amp; builder utilities running offline at zero Sparks.
          </p>
        </div>
      </div>

      {/* 8-Tool Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const isSelected = active === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActive(t.id)}
              className={`h-11 px-3 rounded-xl border text-xs font-medium flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'btn-metallic-gold border-transparent shadow-sm'
                  : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.03] astra-text-secondary hover:astra-text-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Image Compressor & Resizer */}
      {active === 'compressor' && (
        <div className="liquid-glass p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                Image Compressor &amp; Resizer
              </h2>
              <p className="text-xs astra-text-muted">
                Shrink heavy screenshots &amp; photos locally on HTML5 Canvas without uploading to any server.
              </p>
            </div>
            <input
              ref={compInputRef}
              type="file"
              accept="image/*"
              onChange={handleCompFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => compInputRef.current?.click()}
              className="btn-metallic-gold h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Choose Image</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1.5 text-xs astra-text-secondary">
              <div className="flex justify-between font-mono">
                <span>Quality</span>
                <span className="astra-text-gold tabular-nums">{compQuality}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={compQuality}
                onChange={(e) => setCompQuality(Number(e.target.value))}
                className="w-full accent-[#E8B84B]"
              />
            </label>

            <label className="space-y-1.5 text-xs astra-text-secondary">
              <div className="flex justify-between font-mono">
                <span>Max Width</span>
                <span className="astra-text-gold tabular-nums">{compMaxW}px</span>
              </div>
              <input
                type="range"
                min={320}
                max={3840}
                step={64}
                value={compMaxW}
                onChange={(e) => setCompMaxW(Number(e.target.value))}
                className="w-full accent-[#E8B84B]"
              />
            </label>

            <label className="space-y-1.5 text-xs astra-text-secondary">
              <span className="font-mono block">Format</span>
              <select
                value={compFormat}
                onChange={(e) => setCompFormat(e.target.value as 'image/jpeg' | 'image/webp' | 'image/png')}
                className="astra-input w-full h-9 rounded-xl px-3 text-xs"
              >
                <option value="image/jpeg">JPG (Smallest Photos)</option>
                <option value="image/webp">WEBP (Modern Web)</option>
                <option value="image/png">PNG (Lossless)</option>
              </select>
            </label>
          </div>

          {compOutUrl ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
              <div className="rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 bg-[#08090D] p-2">
                <img
                  src={compOutUrl}
                  alt="Compressed preview"
                  className="w-full max-h-72 object-contain rounded-xl"
                />
              </div>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                  <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/10">
                    <div className="astra-text-muted text-[10px]">ORIGINAL</div>
                    <div className="mt-1 text-base font-semibold astra-text-primary tabular-nums">
                      {(compOrigBytes / 1024).toFixed(1)} KB
                    </div>
                    <div className="text-[10px] astra-text-muted tabular-nums">
                      {compOrigDim.w} × {compOrigDim.h}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#D4AF7A]/12 border border-[#D4AF7A]/35">
                    <div className="astra-text-gold text-[10px]">COMPRESSED</div>
                    <div className="mt-1 text-base font-semibold astra-text-gold tabular-nums">
                      {(compOutBytes / 1024).toFixed(1)} KB
                    </div>
                    <div className="text-[10px] astra-text-secondary tabular-nums">
                      {compOrigBytes > 0
                        ? `${Math.max(0, Math.round((1 - compOutBytes / compOrigBytes) * 100))}% smaller`
                        : 'Ready'}
                    </div>
                  </div>
                </div>
                <a
                  href={compOutUrl}
                  download={`astra-compressed.${compFormat === 'image/png' ? 'png' : compFormat === 'image/webp' ? 'webp' : 'jpg'}`}
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Compressed Image</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 p-10 text-center text-xs astra-text-muted">
              Select any PNG, JPG, or WEBP file above to compress and resize instantly.
            </div>
          )}
        </div>
      )}

      {/* 2. Quick Evidence / Photo Editor */}
      {active === 'evidence' && (
        <EvidencePhotoEditor authToken={authToken} isGuest={isGuest} allowUrlImport />
      )}

      {/* 3. Script Speaking-Time & Word Counter */}
      {active === 'script-timer' && (
        <div className="liquid-glass p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold astra-text-primary">
              Script Speaking-Time &amp; Word Counter
            </h2>
            <p className="text-xs astra-text-muted">
              Estimate exact YouTube, Reel, or documentary voiceover runtime across three delivery speeds.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/10">
              <div className="font-mono text-[10px] astra-text-muted">CALM DOCUMENTARY (115 WPM)</div>
              <div className="mt-1 font-display text-2xl font-semibold astra-text-primary tabular-nums">
                {scriptStats.slowLabel}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/40">
              <div className="font-mono text-[10px] astra-text-gold">NORMAL VOICEOVER (145 WPM)</div>
              <div className="mt-1 font-display text-2xl font-semibold astra-text-gold tabular-nums">
                {scriptStats.normalLabel}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/10">
              <div className="font-mono text-[10px] astra-text-muted">FAST REELS / SHORTS (175 WPM)</div>
              <div className="mt-1 font-display text-2xl font-semibold astra-text-primary tabular-nums">
                {scriptStats.fastLabel}
              </div>
            </div>
          </div>

          <textarea
            rows={7}
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            placeholder="Paste your voiceover script or speech here..."
            className="astra-input w-full rounded-2xl p-4 text-sm leading-relaxed"
          />

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono astra-text-secondary tabular-nums">
            <span>Words: <strong className="astra-text-primary">{scriptStats.words}</strong></span>
            <span>Characters: <strong className="astra-text-primary">{scriptStats.characters}</strong></span>
            <span>Sentences: <strong className="astra-text-primary">{scriptStats.sentences}</strong></span>
            <span>Paragraphs: <strong className="astra-text-primary">{scriptStats.paragraphs}</strong></span>
          </div>
        </div>
      )}

      {/* 4. QR Code Generator */}
      {active === 'qr' && (
        <div className="liquid-glass p-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                QR Code Generator
              </h2>
              <p className="text-xs astra-text-muted">
                Generate scannable Metallic Gold or Classic PNG QR codes for links, UPI IDs, or Wi-Fi notes.
              </p>
            </div>
            <input
              type="text"
              value={qrValue}
              onChange={(e) => setQrValue(e.target.value)}
              placeholder="Enter URL, handle, or text..."
              className="astra-input w-full h-11 rounded-xl px-4 text-sm"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setQrTheme('gold')}
                className={`h-9 px-4 rounded-xl text-xs font-medium cursor-pointer ${
                  qrTheme === 'gold'
                    ? 'btn-metallic-gold'
                    : 'bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary border border-black/10 dark:border-white/10'
                }`}
              >
                Metallic Gold Edition
              </button>
              <button
                type="button"
                onClick={() => setQrTheme('classic')}
                className={`h-9 px-4 rounded-xl text-xs font-medium cursor-pointer ${
                  qrTheme === 'classic'
                    ? 'btn-metallic-gold'
                    : 'bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary border border-black/10 dark:border-white/10'
                }`}
              >
                Classic Print White
              </button>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`astra-qr-${qrTheme}.png`}
                  className="h-9 px-4 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/40 astra-text-gold text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PNG</span>
                </a>
              )}
            </div>
          </div>

          <div className="md:col-span-5 flex justify-center">
            <div className="p-4 rounded-2xl border border-[#D4AF7A]/35 bg-[#06070A] shadow-lg">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Generated QR code" className="w-52 h-52 rounded-xl" />
              ) : (
                <div className="w-52 h-52 flex items-center justify-center text-xs astra-text-muted">
                  Enter text to render QR
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Color Palette Picker & Extractor */}
      {active === 'palette' && (
        <div className="liquid-glass p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                Color Palette Picker &amp; Extractor
              </h2>
              <p className="text-xs astra-text-muted">
                Upload any reference image to extract dominant HEX, RGB, and HSL swatches locally.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={paletteInputRef}
                type="file"
                accept="image/*"
                onChange={handlePaletteUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => paletteInputRef.current?.click()}
                className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Extract from Image</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  copyWithFeedback(
                    swatches.map((s, i) => `--palette-${i + 1}: ${s.hex};`).join('\n'),
                    'css-vars',
                  )
                }
                className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-xs astra-text-primary flex items-center gap-1.5 cursor-pointer"
              >
                {copiedTag === 'css-vars' ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
                <span>Copy CSS Vars</span>
              </button>
            </div>
          </div>

          {paletteImg && (
            <img
              src={paletteImg}
              alt="Source reference"
              className="w-full max-h-48 object-cover rounded-2xl border border-black/10 dark:border-white/10"
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {swatches.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                onClick={() => copyWithFeedback(sw.hex, sw.hex)}
                className="p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/50 flex items-center gap-3 text-left cursor-pointer transition-colors"
              >
                <div
                  className="h-12 w-12 rounded-xl border border-white/20 shrink-0"
                  style={{ backgroundColor: sw.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-sm font-semibold astra-text-primary flex items-center justify-between">
                    <span>{sw.hex}</span>
                    <span className="text-[10px] astra-text-gold">
                      {copiedTag === sw.hex ? 'Copied' : `${sw.percentage}%`}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] astra-text-muted truncate">{sw.rgb}</div>
                  <div className="font-mono text-[10px] astra-text-muted truncate">{sw.hsl}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 6. Strong Password Generator */}
      {active === 'password' && (
        <div className="liquid-glass p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold astra-text-primary">
              Strong Password Generator
            </h2>
            <p className="text-xs astra-text-muted">
              Cryptographically generated locally via Web Crypto (`crypto.getRandomValues`) — never leaves your device.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#07090F] border border-[#D4AF7A]/35 flex flex-wrap items-center justify-between gap-3">
            <code className="font-mono text-base sm:text-lg text-[#F5D37E] break-all select-all">
              {generatedPw.password}
            </code>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPwNonce((n) => n + 1)}
                className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
              <button
                type="button"
                onClick={() => copyWithFeedback(generatedPw.password, 'pw')}
                className="btn-metallic-gold h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedTag === 'pw' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedTag === 'pw' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs font-mono">
            <span className="astra-text-secondary">
              Strength: <strong className="astra-text-gold">{generatedPw.strengthLabel}</strong>
            </span>
            <span className="astra-text-muted tabular-nums">Entropy: ~{generatedPw.entropyBits} bits</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs astra-text-secondary">
              <div className="flex justify-between font-mono">
                <span>Length</span>
                <span className="astra-text-gold tabular-nums">{pwLen} chars</span>
              </div>
              <input
                type="range"
                min={8}
                max={48}
                value={pwLen}
                onChange={(e) => setPwLen(Number(e.target.value))}
                className="w-full accent-[#E8B84B]"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 text-xs astra-text-primary">
              {[
                { label: 'A-Z', val: pwUpper, set: setPwUpper },
                { label: 'a-z', val: pwLower, set: setPwLower },
                { label: '0-9', val: pwNums, set: setPwNums },
                { label: '!@#$', val: pwSyms, set: setPwSyms },
                { label: 'No 0/O/1/l', val: pwNoAmbig, set: setPwNoAmbig },
              ].map((opt) => (
                <label key={opt.label} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opt.val}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="accent-[#E8B84B]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. JSON / Text Diff Checker */}
      {active === 'diff' && (
        <div className="liquid-glass p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                JSON / Text Diff Checker
              </h2>
              <p className="text-xs astra-text-muted">
                Line-by-line comparison with live addition &amp; removal highlights.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400">+{diffResult.added} added</span>
              <span className="text-red-600 dark:text-red-400">-{diffResult.removed} removed</span>
              <button
                type="button"
                onClick={tryPrettyJson}
                className="h-8 px-3 rounded-lg bg-[#D4AF7A]/16 border border-[#D4AF7A]/35 astra-text-gold text-xs cursor-pointer"
              >
                Format JSON
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <textarea
              rows={7}
              value={diffLeft}
              onChange={(e) => setDiffLeft(e.target.value)}
              aria-label="Original text"
              placeholder="Original text or JSON..."
              className="astra-input w-full rounded-xl p-3 font-mono text-xs"
            />
            <textarea
              rows={7}
              value={diffRight}
              onChange={(e) => setDiffRight(e.target.value)}
              aria-label="Updated text"
              placeholder="Modified text or JSON..."
              className="astra-input w-full rounded-xl p-3 font-mono text-xs"
            />
          </div>

          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#080A10] p-3 font-mono text-xs max-h-72 overflow-y-auto space-y-0.5">
            {diffResult.entries.map((row, idx) => (
              <div
                key={idx}
                className={`px-2.5 py-1 rounded flex items-start gap-3 ${
                  row.type === 'added'
                    ? 'bg-emerald-500/18 text-emerald-300'
                    : row.type === 'removed'
                      ? 'bg-red-500/18 text-red-300'
                      : 'text-[#B4BAC8]'
                }`}
              >
                <span className="w-6 shrink-0 opacity-60 tabular-nums">
                  {row.type === 'added' ? '+' : row.type === 'removed' ? '-' : ' '}
                </span>
                <span className="whitespace-pre-wrap break-all">{row.text || ' '}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. Smart Unit & Aspect-Ratio Calculator */}
      {active === 'units' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="liquid-glass p-5 space-y-3">
            <h3 className="font-display text-base font-semibold astra-text-primary">
              PX ↔ REM Design Scale
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs astra-text-secondary space-y-1">
                <span>Pixels (px)</span>
                <input
                  type="number"
                  value={pxInput}
                  onChange={(e) => setPxInput(Number(e.target.value))}
                  className="astra-input w-full h-9 rounded-xl px-3 font-mono text-xs"
                />
              </label>
              <label className="text-xs astra-text-secondary space-y-1">
                <span>Root Base (px)</span>
                <input
                  type="number"
                  value={remBase}
                  onChange={(e) => setRemBase(Math.max(1, Number(e.target.value)))}
                  className="astra-input w-full h-9 rounded-xl px-3 font-mono text-xs"
                />
              </label>
            </div>
            <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] font-mono text-xs flex justify-between tabular-nums">
              <span className="astra-text-muted">{pxInput}px =</span>
              <span className="astra-text-gold font-semibold">{pxToRem(pxInput, remBase)} rem</span>
              <span className="astra-text-muted">(1.5rem = {remToPx(1.5, remBase)}px)</span>
            </div>
          </div>

          <div className="liquid-glass p-5 space-y-3">
            <h3 className="font-display text-base font-semibold astra-text-primary">
              Aspect-Ratio Resolution Solver
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs astra-text-secondary space-y-1">
                <span>Target Width (px)</span>
                <input
                  type="number"
                  value={aspectW}
                  onChange={(e) => setAspectW(Math.max(1, Number(e.target.value)))}
                  className="astra-input w-full h-9 rounded-xl px-3 font-mono text-xs"
                />
              </label>
              <label className="text-xs astra-text-secondary space-y-1">
                <span>Ratio</span>
                <select
                  value={aspectPreset}
                  onChange={(e) => setAspectPreset(e.target.value as '16:9' | '9:16' | '4:5' | '1:1' | '21:9')}
                  className="astra-input w-full h-9 rounded-xl px-3 font-mono text-xs"
                >
                  <option value="16:9">16:9 (YouTube HD)</option>
                  <option value="9:16">9:16 (Reels / Shorts)</option>
                  <option value="4:5">4:5 (IG Portrait)</option>
                  <option value="1:1">1:1 (Square)</option>
                  <option value="21:9">21:9 (Cinema)</option>
                </select>
              </label>
            </div>
            <div className="p-3 rounded-xl bg-[#D4AF7A]/12 border border-[#D4AF7A]/30 font-mono text-sm font-semibold astra-text-gold tabular-nums">
              {aspectW} × {calculatedH} px ({aspectPreset})
            </div>
          </div>

          <div className="liquid-glass p-5 space-y-3">
            <h3 className="font-display text-base font-semibold astra-text-primary">
              Data Storage Converter
            </h3>
            <div className="flex gap-2">
              <input
                type="number"
                value={storageVal}
                onChange={(e) => setStorageVal(Number(e.target.value))}
                className="astra-input flex-1 h-9 rounded-xl px-3 font-mono text-xs"
              />
              <select
                value={storageUnit}
                onChange={(e) => setStorageUnit(e.target.value as 'KB' | 'MB' | 'GB' | 'TB')}
                className="astra-input h-9 rounded-xl px-3 font-mono text-xs"
              >
                <option value="KB">KB</option>
                <option value="MB">MB</option>
                <option value="GB">GB</option>
                <option value="TB">TB</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
              {(['KB', 'MB', 'GB', 'TB'] as const).map((u) => (
                <div key={u} className="p-2 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] flex justify-between">
                  <span className="astra-text-muted">{u}</span>
                  <span className="astra-text-primary font-medium">{storageTable[u]}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="liquid-glass p-5 space-y-3">
            <h3 className="font-display text-base font-semibold astra-text-primary">
              Video Timecode ↔ Frames
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs astra-text-secondary space-y-1">
                <span>Frames</span>
                <input
                  type="number"
                  value={tcFrames}
                  onChange={(e) => {
                    const next = Math.max(0, Number(e.target.value));
                    setTcFrames(next);
                    setTcInput(framesToTimecode(next, tcFps));
                  }}
                  className="astra-input w-full h-9 rounded-xl px-3 font-mono text-xs"
                />
              </label>
              <label className="text-xs astra-text-secondary space-y-1">
                <span>Frame Rate</span>
                <select
                  value={tcFps}
                  onChange={(e) => {
                    const nextFps = Number(e.target.value);
                    setTcFps(nextFps);
                    setTcInput(framesToTimecode(tcFrames, nextFps));
                  }}
                  className="astra-input w-full h-9 rounded-xl px-3 font-mono text-xs"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] font-mono text-xs">
              <input
                type="text"
                value={tcInput}
                onChange={(e) => {
                  setTcInput(e.target.value);
                  setTcFrames(timecodeToFrames(e.target.value, tcFps));
                }}
                aria-label="Timecode HH:MM:SS:FF"
                className="bg-transparent astra-text-gold font-semibold focus:outline-none w-32 tabular-nums"
              />
              <span className="astra-text-muted tabular-nums">
                {(tcFrames / tcFps).toFixed(2)}s @ {tcFps}fps
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
