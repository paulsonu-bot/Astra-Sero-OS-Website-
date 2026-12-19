import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Film,
  Music,
  Play,
  Scissors,
  Terminal,
  Upload,
} from 'lucide-react';
import { getOrCreateClientId } from '../lib/storage';

type MediaOperation = 'trim' | 'extract-audio' | 'metadata' | 'merge-script';

interface MediaProcessResponse {
  ok: boolean;
  mode: 'native-processed' | 'native-metadata' | 'cli-fallback';
  nativeFfmpeg?: boolean;
  ffmpegVersion?: string | null;
  operation?: string;
  fileName?: string;
  outputFileName?: string;
  outputMimeType?: string;
  outputSizeBytes?: number;
  outputDataUrl?: string;
  metadata?: {
    sizeBytes: number;
    duration: string;
    bitrate: string;
    videoStream: string;
    audioStream: string;
  };
  cliCommand?: string;
  pythonScript?: string;
  message?: string;
  error?: string;
}

export function MediaLabView({
  isGuest = false,
  authToken = null,
}: {
  isGuest?: boolean;
  authToken?: string | null;
}) {
  const [operation, setOperation] = useState<MediaOperation>('trim');
  const [startSec, setStartSec] = useState(0);
  const [durationSec, setDurationSec] = useState(8);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [nativeAvailable, setNativeAvailable] = useState<boolean | null>(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<MediaProcessResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedCli, setCopiedCli] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const headers: Record<string, string> = {
      'X-Astra-Client-Id': getOrCreateClientId(),
      'X-Requested-With': 'AstraSeroOS',
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    fetch(isGuest ? '/api/media/capabilities?isGuest=1' : '/api/media/capabilities', {
      credentials: 'include',
      headers,
    })
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.nativeFfmpeg === 'boolean') {
          setNativeAvailable(data.nativeFfmpeg);
        }
      })
      .catch(() => setNativeAvailable(false));
  }, [authToken, isGuest]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (file.size > 9 * 1024 * 1024) {
      // Allow generating CLI/Python script even for large files without loading huge base64!
      setSelectedFile({
        name: file.name,
        mimeType: file.type || 'video/mp4',
        size: file.size,
        dataUrl: '',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedFile({
          name: file.name,
          mimeType: file.type || 'video/mp4',
          size: file.size,
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleRunProcess() {
    if (processing) return;
    setProcessing(true);
    setError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/media/process', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          operation,
          fileName: selectedFile?.name || 'sample_clip.mp4',
          mimeType: selectedFile?.mimeType || 'video/mp4',
          base64Data: selectedFile?.dataUrl || '',
          startSec,
          durationSec,
          isGuest,
        }),
      });
      const data = (await res.json()) as MediaProcessResponse;
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not process media request.');
        return;
      }
      setResult(data);
    } catch {
      setError('Unable to reach Media Lab processing endpoint.');
    } finally {
      setProcessing(false);
    }
  }

  async function handleCopyCli() {
    if (!result?.cliCommand) return;
    try {
      await navigator.clipboard.writeText(result.cliCommand);
      setCopiedCli(true);
      window.setTimeout(() => setCopiedCli(false), 1800);
    } catch {
      // ignore
    }
  }

  function handleDownloadPython() {
    if (!result?.pythonScript) return;
    const blob = new Blob([result.pythonScript], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astra-media-${operation}.py`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleDownloadOutput() {
    if (!result?.outputDataUrl || !result.outputFileName) return;
    const a = document.createElement('a');
    a.href = result.outputDataUrl;
    a.download = result.outputFileName;
    a.click();
  }

  const ops: Array<{ id: MediaOperation; label: string; desc: string; icon: typeof Scissors }> = [
    { id: 'trim', label: 'Trim Clip', desc: 'Cut exact start & duration', icon: Scissors },
    { id: 'extract-audio', label: 'Extract MP3', desc: 'Pull crisp MP3 audio track', icon: Music },
    { id: 'metadata', label: 'Inspect Streams', desc: 'Duration, bitrate & codecs', icon: Film },
    { id: 'merge-script', label: 'Merge A/V Script', desc: 'CLI + Python mux pipeline', icon: Terminal },
  ];

  return (
    <section className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <span className="badge-live">LIVE</span>
          <span className="font-mono text-[11px] tracking-[0.22em] astra-text-gold">
            AUDIO / VIDEO PROCESSOR · FFmpeg ENGINE
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
          Media Lab (Audio / Video)
        </h1>
        <p className="mt-1 text-sm astra-text-secondary">
          Trim clips, extract MP3 audio, inspect stream metadata via server-side FFmpeg, or export ready-to-run CLI commands and Python scripts with zero-crash fallback.
        </p>
      </div>

      {/* Operation Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {ops.map((item) => {
          const Icon = item.icon;
          const active = operation === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setOperation(item.id)}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-[#D4AF7A]/16 border-[#D4AF7A]/55'
                  : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/10 hover:border-[#D4AF7A]/35'
              }`}
            >
              <Icon className="h-4 w-4 astra-text-gold mb-1.5" />
              <div className="font-display text-xs sm:text-sm font-semibold astra-text-primary">
                {item.label}
              </div>
              <div className="mt-0.5 text-[11px] astra-text-muted">{item.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Upload & Parameters */}
      <div className="liquid-glass p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-4 rounded-xl border border-[#D4AF7A]/45 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-2 cursor-pointer hover:bg-[#D4AF7A]/20 transition-colors"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{selectedFile ? 'Change Media Clip' : 'Upload Audio / Video Clip'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/mp4,audio/ogg"
              onChange={handleFileChange}
              className="hidden"
            />
            {selectedFile && (
              <span className="font-mono text-xs astra-text-primary truncate max-w-[240px]">
                {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
              </span>
            )}
          </div>

          <span className="font-mono text-[11px] astra-text-muted">
            {nativeAvailable === null
              ? 'Checking FFmpeg...'
              : nativeAvailable
                ? 'Native FFmpeg Ready (≤ 9 MB live)'
                : 'Sandbox Mode · CLI + Python Export'}
          </span>
        </div>

        {operation === 'trim' && (
          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <div>
              <label className="block font-mono text-[11px] astra-text-secondary mb-1">
                Start Time (sec)
              </label>
              <input
                type="number"
                min={0}
                max={36000}
                value={startSec}
                onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 rounded-xl astra-input px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] astra-text-secondary mb-1">
                Duration (sec)
              </label>
              <input
                type="number"
                min={1}
                max={600}
                value={durationSec}
                onChange={(e) => setDurationSec(Math.max(1, Number(e.target.value) || 1))}
                className="w-full h-10 rounded-xl astra-input px-3 text-sm tabular-nums"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={processing}
            onClick={handleRunProcess}
            className="btn-metallic-gold h-11 px-6 rounded-xl text-xs font-display tracking-[0.12em] flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            <span>{processing ? 'PROCESSING...' : 'RUN MEDIA LAB'}</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-500/10 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* Processing Result + CLI / Python Artifacts */}
      {result && (
        <div className="liquid-glass-subtle p-5 space-y-4">
          {result.message && (
            <div className="rounded-xl border border-[#D4AF7A]/35 bg-[#D4AF7A]/10 px-3.5 py-2.5 text-xs astra-text-primary">
              {result.message}
            </div>
          )}

          {result.mode === 'native-processed' && result.outputDataUrl && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-display text-sm font-semibold astra-text-gold">
                    Processed Output Ready · {result.outputFileName}
                  </div>
                  <div className="font-mono text-[11px] astra-text-muted tabular-nums">
                    {((result.outputSizeBytes || 0) / 1024).toFixed(1)} KB · {result.outputMimeType}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadOutput}
                  className="btn-metallic-gold h-9 px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Output</span>
                </button>
              </div>

              {result.outputMimeType?.startsWith('audio/') ? (
                <audio controls src={result.outputDataUrl} className="w-full" />
              ) : (
                <video
                  controls
                  src={result.outputDataUrl}
                  className="w-full max-h-72 rounded-xl border border-black/15 dark:border-white/15 bg-black"
                />
              )}
            </div>
          )}

          {result.mode === 'native-metadata' && result.metadata && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="font-mono text-[10px] uppercase astra-text-muted">Duration</div>
                <div className="font-mono text-sm font-semibold astra-text-gold mt-0.5 tabular-nums">
                  {result.metadata.duration}
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3">
                <div className="font-mono text-[10px] uppercase astra-text-muted">Bitrate / Size</div>
                <div className="font-mono text-sm font-semibold astra-text-primary mt-0.5 tabular-nums">
                  {result.metadata.bitrate} · {(result.metadata.sizeBytes / 1024).toFixed(1)} KB
                </div>
              </div>
              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3 sm:col-span-2">
                <div className="font-mono text-[10px] uppercase astra-text-muted">Video Stream</div>
                <div className="font-mono text-xs astra-text-primary mt-0.5 break-all">
                  {result.metadata.videoStream}
                </div>
                <div className="font-mono text-[10px] uppercase astra-text-muted mt-2.5">Audio Stream</div>
                <div className="font-mono text-xs astra-text-primary mt-0.5 break-all">
                  {result.metadata.audioStream}
                </div>
              </div>
            </div>
          )}

          {/* Always Show Ready-to-Run FFmpeg CLI + Downloadable .py Script */}
          {result.cliCommand && (
            <div className="space-y-2 pt-2 border-t border-black/10 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] astra-text-gold">
                  Ready-to-Run FFmpeg CLI &amp; Python Runner
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyCli}
                    className="h-8 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCli ? <Check className="h-3.5 w-3.5 astra-text-gold" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCli ? 'Copied CLI' : 'Copy CLI'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPython}
                    className="h-8 px-3 rounded-lg border border-[#D4AF7A]/40 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    <span>Download .py</span>
                  </button>
                </div>
              </div>
              <pre className="rounded-xl bg-[#0A0D14] border border-white/10 p-3 font-mono text-xs text-[#F3D078] overflow-x-auto">
                <code>{result.cliCommand}</code>
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
