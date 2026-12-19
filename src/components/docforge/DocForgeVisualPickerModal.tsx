import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BarChart3, Check, ImagePlus, Search, Upload, X } from 'lucide-react';
import { getOrCreateClientId } from '../../lib/storage';
import type { DocForgeChartData, DocForgeMediaItem } from '../../lib/docForge';

interface DocForgeVisualPickerModalProps {
  open: boolean;
  initialQuery?: string;
  initialChart?: DocForgeChartData | null;
  initialTab?: 'search' | 'upload' | 'chart';
  authToken?: string | null;
  isGuest?: boolean;
  onClose: () => void;
  onSelectMedia: (item: DocForgeMediaItem) => void;
  onSaveChart: (chart: DocForgeChartData | null) => void;
}

interface MediaCandidate {
  id: string;
  dataUrl: string;
  format: 'JPEG' | 'PNG' | 'GIF';
  caption: string;
  source: string;
  isGif: boolean;
}

export function DocForgeVisualPickerModal({
  open,
  initialQuery = '',
  initialChart = null,
  initialTab = 'search',
  authToken = null,
  isGuest = false,
  onClose,
  onSelectMedia,
  onSaveChart,
}: DocForgeVisualPickerModalProps) {
  const [tab, setTab] = useState<'search' | 'upload' | 'chart'>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [allowGif, setAllowGif] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<MediaCandidate[]>([]);

  // Upload state
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Chart builder state
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>(initialChart?.type || 'bar');
  const [chartTitle, setChartTitle] = useState(initialChart?.title || 'Key Metrics Overview');
  const [chartUnit, setChartUnit] = useState(initialChart?.unit || '');
  const [chartRows, setChartRows] = useState<Array<{ label: string; value: string }>>(
    initialChart && initialChart.labels.length > 0
      ? initialChart.labels.map((l, i) => ({ label: l, value: String(initialChart.values[i] ?? 0) }))
      : [
          { label: 'Q1', value: '42' },
          { label: 'Q2', value: '58' },
          { label: 'Q3', value: '74' },
          { label: 'Q4', value: '91' },
        ],
  );

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setQuery(initialQuery);
    setSearchError(null);
    setUploadError(null);
    if (initialChart) {
      setChartType(initialChart.type);
      setChartTitle(initialChart.title);
      setChartUnit(initialChart.unit || '');
      setChartRows(
        initialChart.labels.map((l, i) => ({
          label: l,
          value: String(initialChart.values[i] ?? 0),
        })),
      );
    }
    if (initialTab === 'search' && initialQuery.trim()) {
      void runSearch(initialQuery.trim(), allowGif);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  async function runSearch(q: string, gifMode: boolean) {
    if (!q.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/studio/media-search', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ query: q.trim(), limit: 6, allowGif: gifMode, isGuest }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSearchError(data.error || 'Could not search free public images.');
        return;
      }
      setResults(Array.isArray(data.results) ? data.results : []);
      if (!data.results || data.results.length === 0) {
        setSearchError('No watermark-free matches found for this phrase. Try simpler English keywords.');
      }
    } catch {
      setSearchError('Unable to reach public photo search service.');
    } finally {
      setSearching(false);
    }
  }

  function handleLocalFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setUploadError('Please keep images/GIFs under 4.5 MB.');
      return;
    }
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
      setUploadError('Supported formats: PNG, JPG, WebP, or animated GIF.');
      return;
    }
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSelectMedia({
          id: `up-${Date.now()}`,
          dataUrl: reader.result,
          caption: uploadCaption.trim() || file.name.replace(/\.[^.]+$/, ''),
          source: 'upload',
          isGif: file.type === 'image/gif',
        });
        onClose();
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSaveChartClick() {
    const cleanRows = chartRows
      .map((r) => ({ label: r.label.trim(), value: Number(r.value) }))
      .filter((r) => r.label.length > 0 && Number.isFinite(r.value));
    if (cleanRows.length < 2) return;
    onSaveChart({
      type: chartType,
      title: chartTitle.trim() || 'Chart',
      unit: chartUnit.trim() || undefined,
      labels: cleanRows.map((r) => r.label),
      values: cleanRows.map((r) => r.value),
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visual & Chart Picker"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
    >
      <div className="liquid-glass w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10">
          <h3 className="font-display text-sm sm:text-base font-semibold astra-text-primary">
            Add or Swap Section Visual
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close visual picker"
            className="h-8 w-8 rounded-lg flex items-center justify-center astra-text-muted hover:astra-text-primary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean 3-tab switch */}
        <div className="px-5 pt-3 flex items-center gap-1.5 border-b border-black/8 dark:border-white/10 pb-3">
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === 'search' ? 'btn-metallic-gold' : 'bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Free Public Photos</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === 'upload' ? 'btn-metallic-gold' : 'bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Photo / GIF</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('chart')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === 'chart' ? 'btn-metallic-gold' : 'bg-black/[0.04] dark:bg-white/[0.05] astra-text-secondary'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Chart Builder</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'search' && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(query, allowGif);
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="English photo search (e.g., Solar Eclipse NASA, Human Heart)"
                  className="flex-1 min-w-[200px] h-10 rounded-xl astra-input px-3 text-xs"
                />
                <label className="flex items-center gap-1.5 text-xs astra-text-secondary px-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowGif}
                    onChange={(e) => setAllowGif(e.target.checked)}
                    className="accent-[#C68B24]"
                  />
                  <span>Include GIFs</span>
                </label>
                <button
                  type="submit"
                  disabled={searching || !query.trim()}
                  className="btn-metallic-gold h-10 px-4 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {searching ? 'Searching...' : 'Search'}
                </button>
              </form>

              <p className="text-[11px] astra-text-muted">
                Watermark-free Creative Commons &amp; Public Domain imagery via Wikimedia Commons + Openverse.
              </p>

              {searchError && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-200">
                  {searchError}
                </div>
              )}

              {results.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {results.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectMedia({
                          id: item.id,
                          dataUrl: item.dataUrl,
                          caption: item.caption,
                          source: item.source,
                          isGif: item.isGif,
                        });
                        onClose();
                      }}
                      className="group rounded-xl overflow-hidden border border-black/10 dark:border-white/10 hover:border-[#D4AF7A] text-left bg-black/[0.02] dark:bg-white/[0.02] transition-all cursor-pointer"
                    >
                      <div className="aspect-[4/3] bg-black/10 overflow-hidden relative">
                        <img
                          src={item.dataUrl}
                          alt={item.caption}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                        />
                        {item.isGif && (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                            GIF
                          </span>
                        )}
                      </div>
                      <div className="p-2">
                        <div className="text-[11px] font-medium astra-text-primary line-clamp-1">
                          {item.caption}
                        </div>
                        <div className="text-[10px] astra-text-muted capitalize">
                          {item.source.replace('-', ' ')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'upload' && (
            <div className="space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] astra-text-muted mb-1">
                  Optional Image Caption
                </label>
                <input
                  type="text"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="e.g., Lab setup / Company logo / Animated workflow GIF"
                  className="w-full h-10 rounded-xl astra-input px-3 text-xs"
                />
              </div>

              <div className="rounded-2xl border-2 border-dashed border-black/15 dark:border-white/15 p-8 text-center space-y-3">
                <div className="h-11 w-11 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/35 flex items-center justify-center astra-text-gold mx-auto">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <div className="text-sm font-medium astra-text-primary">
                  Choose a Photo, Diagram, or Animated GIF
                </div>
                <p className="text-xs astra-text-muted">
                  Animated GIFs embed directly into PowerPoint (.pptx) exports; PNG/JPG embed cleanly in PDF, Word (.docx), PPTX, and Flashcards.
                </p>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Select File
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleLocalFile}
                  className="hidden"
                />
              </div>

              {uploadError && (
                <div className="rounded-xl bg-red-500/10 border border-red-400/30 px-3 py-2 text-xs text-red-600 dark:text-red-200">
                  {uploadError}
                </div>
              )}
            </div>
          )}

          {tab === 'chart' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.14em] astra-text-muted mb-1">
                    Chart Style
                  </label>
                  <select
                    value={chartType}
                    onChange={(e) => setChartType(e.target.value as 'bar' | 'line' | 'pie')}
                    className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                  >
                    <option value="bar">Bar Chart</option>
                    <option value="line">Line Trend</option>
                    <option value="pie">Pie Breakdown</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.14em] astra-text-muted mb-1">
                    Chart Title
                  </label>
                  <input
                    type="text"
                    value={chartTitle}
                    onChange={(e) => setChartTitle(e.target.value)}
                    className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.14em] astra-text-muted mb-1">
                    Unit (Optional)
                  </label>
                  <input
                    type="text"
                    value={chartUnit}
                    onChange={(e) => setChartUnit(e.target.value)}
                    placeholder="₹ / % / GW"
                    className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] astra-text-muted">
                    Data Points ({chartRows.length}/8)
                  </span>
                  {chartRows.length < 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setChartRows((prev) => [...prev, { label: `Item ${prev.length + 1}`, value: '50' }])
                      }
                      className="text-xs font-medium astra-text-gold cursor-pointer"
                    >
                      + Add Point
                    </button>
                  )}
                </div>

                {chartRows.map((row, rIdx) => (
                  <div key={rIdx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) =>
                        setChartRows((prev) =>
                          prev.map((r, i) => (i === rIdx ? { ...r, label: e.target.value } : r)),
                        )
                      }
                      placeholder="Label"
                      className="flex-1 h-9 rounded-xl astra-input px-3 text-xs"
                    />
                    <input
                      type="number"
                      value={row.value}
                      onChange={(e) =>
                        setChartRows((prev) =>
                          prev.map((r, i) => (i === rIdx ? { ...r, value: e.target.value } : r)),
                        )
                      }
                      placeholder="Value"
                      className="w-28 h-9 rounded-xl astra-input px-3 text-xs tabular-nums"
                    />
                    {chartRows.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setChartRows((prev) => prev.filter((_, i) => i !== rIdx))}
                        aria-label="Remove data point"
                        className="h-9 w-9 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] flex items-center justify-center astra-text-muted hover:text-red-500 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                {initialChart ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveChart(null);
                      onClose();
                    }}
                    className="h-9 px-3 rounded-xl text-xs text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    Remove Chart
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={handleSaveChartClick}
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Save Chart</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
