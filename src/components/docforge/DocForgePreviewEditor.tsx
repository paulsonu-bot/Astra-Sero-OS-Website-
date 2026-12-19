import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  CopyPlus,
  ImagePlus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  DOC_FORGE_THEMES,
  createBlankDocForgeSection,
  type DocForgeChartData,
  type DocForgeDocument,
  type DocForgeFontScale,
  type DocForgeMediaItem,
  type DocForgeSection,
  type DocForgeThemeId,
  type DocForgeThemePalette,
} from '../../lib/docForge';
import { DocForgeVisualPickerModal } from './DocForgeVisualPickerModal';

interface DocForgePreviewEditorProps {
  doc: DocForgeDocument;
  onChange: (next: DocForgeDocument) => void;
  onContinueToExport: () => void;
  authToken?: string | null;
  isGuest?: boolean;
}

const ACCENT_SWATCHES = ['#1E293B', '#C68B24', '#E8B84B', '#1E3A8A', '#0F766E', '#9F1239'];

function DeclarativeChartSvg({
  chart,
  palette,
  accentHex,
}: {
  chart: DocForgeChartData;
  palette: DocForgeThemePalette;
  accentHex: string;
}) {
  const labels = chart.labels.slice(0, 8);
  const values = chart.values.slice(0, 8).map((v) => (Number.isFinite(v) ? v : 0));
  if (labels.length === 0 || values.length === 0) return null;

  const W = 520;
  const H = 210;
  const padL = 44;
  const padR = 20;
  const padT = 36;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(1, ...values.map((v) => Math.abs(v)));
  const colors = [accentHex, '#0F766E', '#D97706', '#2563EB', '#7C3AED', '#DC2626', '#059669', '#475569'];

  if (chart.type === 'pie') {
    const cx = 135;
    const cy = 118;
    const r = 64;
    const total = Math.max(
      1,
      values.reduce((acc, v) => acc + Math.max(0, v), 0),
    );
    let angle = -Math.PI / 2;
    const slices = values.map((val, idx) => {
      const slice = (Math.max(0, val) / total) * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(angle + slice);
      const y2 = cy + r * Math.sin(angle + slice);
      const largeArc = slice > Math.PI ? 1 : 0;
      const startAngle = angle;
      angle += slice;
      return {
        idx,
        val,
        slice,
        startAngle,
        path: `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`,
        pct: Math.round((Math.max(0, val) / total) * 100),
      };
    });

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto rounded-lg border"
        style={{ background: palette.surface, borderColor: palette.border }}
      >
        <text x="16" y="22" fontSize="12" fontWeight="700" fill={palette.text}>
          {chart.title}
          {chart.unit ? ` (${chart.unit})` : ''}
        </text>
        {slices.map((s) =>
          s.slice >= Math.PI * 1.999 ? (
            <circle key={s.idx} cx={cx} cy={cy} r={r} fill={colors[s.idx % colors.length]} />
          ) : s.slice > 0.01 ? (
            <path
              key={s.idx}
              d={s.path}
              fill={colors[s.idx % colors.length]}
              stroke={palette.bg}
              strokeWidth="1.5"
            />
          ) : null,
        )}
        {slices.map((s) => {
          const ly = 52 + s.idx * 20;
          return (
            <g key={`leg-${s.idx}`}>
              <rect
                x="236"
                y={ly - 9}
                width="10"
                height="10"
                rx="2"
                fill={colors[s.idx % colors.length]}
              />
              <text x="252" y={ly} fontSize="10.5" fill={palette.text}>
                {`${labels[s.idx] || ''} (${s.val}${chart.unit ? ` ${chart.unit}` : ''} · ${s.pct}%)`}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  if (chart.type === 'line') {
    const stepX = labels.length > 1 ? plotW / (labels.length - 1) : plotW;
    const pts = values.map((v, i) => ({
      x: padL + i * stepX,
      y: padT + plotH - (Math.max(0, v) / maxVal) * plotH,
      v,
      label: labels[i] || '',
    }));
    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto rounded-lg border"
        style={{ background: palette.surface, borderColor: palette.border }}
      >
        <text x="16" y="22" fontSize="12" fontWeight="700" fill={palette.text}>
          {chart.title}
          {chart.unit ? ` (${chart.unit})` : ''}
        </text>
        {[0, 1, 2, 3].map((g) => (
          <line
            key={g}
            x1={padL}
            y1={padT + (plotH * g) / 3}
            x2={W - padR}
            y2={padT + (plotH * g) / 3}
            stroke={palette.border}
            strokeDasharray="3 3"
          />
        ))}
        <polyline fill="none" stroke={accentHex} strokeWidth="2.5" points={poly} />
        {pts.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.y} r="4" fill={accentHex} stroke={palette.bg} strokeWidth="1.5" />
            <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9.5" fontWeight="600" fill={palette.text}>
              {p.v}
            </text>
            <text x={p.x} y={H - 12} textAnchor="middle" fontSize="9.5" fill={palette.muted}>
              {p.label.slice(0, 12)}
            </text>
          </g>
        ))}
      </svg>
    );
  }

  const slotW = plotW / labels.length;
  const barW = Math.min(42, slotW * 0.56);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto rounded-lg border"
      style={{ background: palette.surface, borderColor: palette.border }}
    >
      <text x="16" y="22" fontSize="12" fontWeight="700" fill={palette.text}>
        {chart.title}
        {chart.unit ? ` (${chart.unit})` : ''}
      </text>
      {[0, 1, 2, 3].map((g) => (
        <line
          key={g}
          x1={padL}
          y1={padT + (plotH * g) / 3}
          x2={W - padR}
          y2={padT + (plotH * g) / 3}
          stroke={palette.border}
          strokeDasharray="3 3"
        />
      ))}
      {values.map((v, idx) => {
        const barH = Math.max(2, (Math.max(0, v) / maxVal) * plotH);
        const x = padL + idx * slotW + (slotW - barW) / 2;
        const y = padT + plotH - barH;
        return (
          <g key={idx}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx="4"
              fill={idx % 2 === 0 ? accentHex : colors[(idx + 1) % colors.length]}
            />
            <text
              x={x + barW / 2}
              y={y - 6}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="600"
              fill={palette.text}
            >
              {v}
            </text>
            <text x={x + barW / 2} y={H - 12} textAnchor="middle" fontSize="9.5" fill={palette.muted}>
              {(labels[idx] || '').slice(0, 12)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function DocForgePreviewEditor({
  doc,
  onChange,
  onContinueToExport,
  authToken = null,
  isGuest = false,
}: DocForgePreviewEditorProps) {
  const [pickerTarget, setPickerTarget] = useState<{
    sectionIdx: number;
    tab: 'search' | 'upload' | 'chart';
    replaceImgIdx?: number;
  } | null>(null);

  const palette = DOC_FORGE_THEMES[doc.theme] || DOC_FORGE_THEMES['minimal-light'];
  const accent = doc.accentHex || palette.defaultAccent;
  const textSizeClass =
    doc.fontScale === 'compact' ? 'text-xs' : doc.fontScale === 'large' ? 'text-sm sm:text-base' : 'text-xs sm:text-sm';

  function updateSection(idx: number, updater: (sec: DocForgeSection) => DocForgeSection) {
    onChange({
      ...doc,
      sections: doc.sections.map((s, i) => (i === idx ? updater(s) : s)),
    });
  }

  function moveSection(idx: number, delta: -1 | 1) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= doc.sections.length) return;
    const copy = [...doc.sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    onChange({ ...doc, sections: copy });
  }

  function duplicateSection(idx: number) {
    const src = doc.sections[idx];
    const clone: DocForgeSection = {
      ...src,
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      heading: `${src.heading} (Copy)`,
      images: src.images.map((im) => ({ ...im })),
      chart: src.chart ? { ...src.chart, labels: [...src.chart.labels], values: [...src.chart.values] } : null,
      callout: src.callout ? { ...src.callout } : null,
    };
    const copy = [...doc.sections];
    copy.splice(idx + 1, 0, clone);
    onChange({ ...doc, sections: copy });
  }

  function handleVisualPicked(item: DocForgeMediaItem) {
    if (!pickerTarget) return;
    const { sectionIdx, replaceImgIdx } = pickerTarget;
    updateSection(sectionIdx, (sec) => {
      const nextImages = [...(sec.images || [])];
      if (typeof replaceImgIdx === 'number' && nextImages[replaceImgIdx]) {
        nextImages[replaceImgIdx] = item;
      } else {
        nextImages.push(item);
      }
      return { ...sec, images: nextImages };
    });
  }

  function handleChartSaved(chart: DocForgeChartData | null) {
    if (!pickerTarget) return;
    updateSection(pickerTarget.sectionIdx, (sec) => ({ ...sec, chart }));
  }

  return (
    <div className="space-y-4">
      {/* Compact Live Style & Structure Toolbar */}
      <div className="liquid-glass p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Theme selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium astra-text-muted">Theme:</span>
            <select
              aria-label="Visual theme"
              value={doc.theme}
              onChange={(e) => {
                const nextTheme = e.target.value as DocForgeThemeId;
                onChange({
                  ...doc,
                  theme: nextTheme,
                  accentHex: DOC_FORGE_THEMES[nextTheme].defaultAccent,
                });
              }}
              className="h-8 rounded-lg astra-input px-2 text-xs"
            >
              {Object.values(DOC_FORGE_THEMES).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {/* Font size selector */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05]">
            {(['compact', 'standard', 'large'] as DocForgeFontScale[]).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => onChange({ ...doc, fontScale: sc })}
                className={`px-2 py-1 rounded-md text-[11px] capitalize cursor-pointer ${
                  doc.fontScale === sc
                    ? 'bg-white dark:bg-black/60 font-semibold astra-text-primary shadow-xs'
                    : 'astra-text-muted'
                }`}
              >
                {sc}
              </button>
            ))}
          </div>

          {/* Accent Swatches + Custom Color Picker */}
          <div className="flex items-center gap-1.5">
            {ACCENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Accent color ${hex}`}
                onClick={() => onChange({ ...doc, accentHex: hex })}
                style={{ backgroundColor: hex }}
                className={`h-5 w-5 rounded-full cursor-pointer transition-transform ${
                  accent.toLowerCase() === hex.toLowerCase()
                    ? 'ring-2 ring-offset-2 ring-[#C68B24] scale-110'
                    : 'opacity-80 hover:opacity-100'
                }`}
              />
            ))}
            <input
              type="color"
              aria-label="Custom accent color"
              value={accent}
              onChange={(e) => onChange({ ...doc, accentHex: e.target.value })}
              className="h-6 w-6 rounded cursor-pointer border-0 bg-transparent p-0"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                ...doc,
                sections: [...doc.sections, createBlankDocForgeSection(doc.sections.length + 1)],
              })
            }
            className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] border border-black/10 dark:border-white/10 text-xs font-medium astra-text-primary flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Section / Slide</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...doc,
                tables: [
                  ...doc.tables,
                  {
                    caption: `Table ${doc.tables.length + 1}`,
                    columns: ['Item', 'Details', 'Value'],
                    rows: [['Sample Entry', 'Click any cell to edit', '100']],
                  },
                ],
              })
            }
            className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] border border-black/10 dark:border-white/10 text-xs font-medium astra-text-primary flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Table</span>
          </button>

          <button
            type="button"
            onClick={onContinueToExport}
            className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <span>Export &amp; Flashcards</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Theme-Styled Interactive Sheet */}
      <div
        style={{
          backgroundColor: palette.bg,
          color: palette.text,
          borderColor: palette.border,
          fontFamily: '"Inter", "Noto Sans Devanagari", system-ui, sans-serif',
        }}
        className="rounded-2xl border p-5 sm:p-8 space-y-6 shadow-sm transition-colors"
      >
        {/* Editable Header Zone */}
        <header
          style={{ borderBottom: `2px solid ${accent}` }}
          className="pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
        >
          <div className="flex-1 min-w-0 space-y-1.5">
            <input
              type="text"
              value={doc.organizationHeader || ''}
              onChange={(e) => onChange({ ...doc, organizationHeader: e.target.value })}
              placeholder="Optional Header / Author / Shop Name (Zero forced watermark)"
              style={{ color: accent }}
              className="w-full bg-transparent text-xs sm:text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1 -mx-1"
            />
            {doc.gstNumber !== undefined && (
              <input
                type="text"
                value={doc.gstNumber || ''}
                onChange={(e) => onChange({ ...doc, gstNumber: e.target.value })}
                placeholder="Optional GSTIN"
                style={{ color: palette.muted }}
                className="w-full bg-transparent font-mono text-xs focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1 -mx-1"
              />
            )}
            <input
              type="text"
              value={doc.title}
              onChange={(e) => onChange({ ...doc, title: e.target.value })}
              aria-label="Document title"
              className="w-full bg-transparent text-xl sm:text-2xl font-bold leading-tight focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1 -mx-1"
            />
            <input
              type="text"
              value={doc.subtitle || ''}
              onChange={(e) => onChange({ ...doc, subtitle: e.target.value })}
              placeholder="Optional subtitle or brief summary"
              style={{ color: palette.muted }}
              className="w-full bg-transparent text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1 -mx-1"
            />
          </div>

          <div className="sm:w-44 space-y-1.5 shrink-0">
            <input
              type="text"
              value={doc.documentNumber || ''}
              onChange={(e) => onChange({ ...doc, documentNumber: e.target.value })}
              placeholder="Ref No (Optional)"
              style={{ color: palette.muted, borderColor: palette.border }}
              className="w-full bg-transparent sm:text-right text-xs border-b pb-0.5 focus:outline-none"
            />
            <input
              type="text"
              value={doc.dateText || ''}
              onChange={(e) => onChange({ ...doc, dateText: e.target.value })}
              placeholder="Date"
              style={{ color: palette.muted, borderColor: palette.border }}
              className="w-full bg-transparent sm:text-right text-xs border-b pb-0.5 focus:outline-none tabular-nums"
            />
          </div>
        </header>

        {/* Editable Header Meta Grid */}
        {doc.headerMeta.length > 0 && (
          <div
            style={{ backgroundColor: palette.surface, borderColor: palette.border }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl border p-3.5"
          >
            {doc.headerMeta.map((m, idx) => (
              <div key={idx} className="flex items-center gap-2 min-w-0">
                <input
                  type="text"
                  value={m.label}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      headerMeta: doc.headerMeta.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item,
                      ),
                    })
                  }
                  style={{ color: palette.muted }}
                  className="w-24 shrink-0 bg-transparent text-[11px] font-semibold uppercase tracking-wide focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1"
                />
                <input
                  type="text"
                  value={m.value}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      headerMeta: doc.headerMeta.map((item, i) =>
                        i === idx ? { ...item, value: e.target.value } : item,
                      ),
                    })
                  }
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...doc,
                      headerMeta: doc.headerMeta.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove metadata field"
                  className="opacity-50 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Editable Sections / Slides */}
        <div className="space-y-5">
          {doc.sections.map((sec, sIdx) => (
            <section
              key={sec.id}
              style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              className="rounded-xl border p-4 sm:p-5 space-y-3"
            >
              {/* Section Top Bar: Index + Title + Reorder/Delete */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-baseline gap-2.5 flex-1 min-w-0">
                  <span
                    style={{ color: accent }}
                    className="font-mono text-xs font-semibold tabular-nums shrink-0"
                  >
                    {String(sIdx + 1).padStart(2, '0')}.
                  </span>
                  <input
                    type="text"
                    value={sec.heading}
                    onChange={(e) =>
                      updateSection(sIdx, (cur) => ({ ...cur, heading: e.target.value }))
                    }
                    placeholder="Section or Slide Heading"
                    className="w-full bg-transparent text-base sm:text-lg font-bold focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1 -mx-1"
                  />
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={sIdx === 0}
                    onClick={() => moveSection(sIdx, -1)}
                    aria-label="Move section up"
                    className="h-7 w-7 rounded-lg flex items-center justify-center opacity-70 hover:opacity-100 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={sIdx === doc.sections.length - 1}
                    onClick={() => moveSection(sIdx, 1)}
                    aria-label="Move section down"
                    className="h-7 w-7 rounded-lg flex items-center justify-center opacity-70 hover:opacity-100 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateSection(sIdx)}
                    aria-label="Duplicate section"
                    className="h-7 w-7 rounded-lg flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                  </button>
                  {doc.sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...doc,
                          sections: doc.sections.filter((_, i) => i !== sIdx),
                        })
                      }
                      aria-label="Delete section"
                      className="h-7 w-7 rounded-lg flex items-center justify-center text-red-500 opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Text Editing Column */}
                <div
                  className={
                    sec.images.length > 0 || sec.chart ? 'lg:col-span-7 space-y-2.5' : 'lg:col-span-12 space-y-2.5'
                  }
                >
                  {sec.paragraphs.map((p, pIdx) => (
                    <div key={pIdx} className="group flex items-start gap-1.5">
                      <textarea
                        rows={Math.max(2, Math.min(5, Math.ceil(p.length / 72)))}
                        value={p}
                        onChange={(e) =>
                          updateSection(sIdx, (cur) => ({
                            ...cur,
                            paragraphs: cur.paragraphs.map((item, i) =>
                              i === pIdx ? e.target.value : item,
                            ),
                          }))
                        }
                        className={`w-full bg-transparent leading-relaxed resize-y focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1.5 py-1 ${textSizeClass}`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSection(sIdx, (cur) => ({
                            ...cur,
                            paragraphs: cur.paragraphs.filter((_, i) => i !== pIdx),
                          }))
                        }
                        aria-label="Remove paragraph"
                        className="opacity-40 group-hover:opacity-100 mt-1 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  {sec.bullets.length > 0 && (
                    <ul className="space-y-1.5">
                      {sec.bullets.map((b, bIdx) => (
                        <li key={bIdx} className="group flex items-start gap-2">
                          <span style={{ color: accent }} className="mt-1.5 text-xs shrink-0">
                            •
                          </span>
                          <input
                            type="text"
                            value={b}
                            onChange={(e) =>
                              updateSection(sIdx, (cur) => ({
                                ...cur,
                                bullets: cur.bullets.map((item, i) =>
                                  i === bIdx ? e.target.value : item,
                                ),
                              }))
                            }
                            className={`flex-1 min-w-0 bg-transparent leading-snug focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1.5 py-0.5 ${textSizeClass}`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSection(sIdx, (cur) => ({
                                ...cur,
                                bullets: cur.bullets.filter((_, i) => i !== bIdx),
                              }))
                            }
                            aria-label="Remove bullet"
                            className="opacity-40 group-hover:opacity-100 mt-1 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {sec.callout && (
                    <div
                      style={{ backgroundColor: palette.calloutBg, borderColor: palette.border }}
                      className="rounded-lg border p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={sec.callout.label}
                          onChange={(e) =>
                            updateSection(sIdx, (cur) => ({
                              ...cur,
                              callout: cur.callout ? { ...cur.callout, label: e.target.value } : null,
                            }))
                          }
                          style={{ color: accent }}
                          className="bg-transparent text-[11px] font-bold uppercase tracking-wider focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => updateSection(sIdx, (cur) => ({ ...cur, callout: null }))}
                          aria-label="Remove note box"
                          className="opacity-50 hover:opacity-100 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={sec.callout.text}
                        onChange={(e) =>
                          updateSection(sIdx, (cur) => ({
                            ...cur,
                            callout: cur.callout ? { ...cur.callout, text: e.target.value } : null,
                          }))
                        }
                        className="w-full bg-transparent text-xs focus:outline-none resize-y"
                      />
                    </div>
                  )}

                  {/* Quick Inline Add Row */}
                  <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(sIdx, (cur) => ({
                          ...cur,
                          paragraphs: [...cur.paragraphs, 'New paragraph text...'],
                        }))
                      }
                      style={{ color: accent, borderColor: palette.border }}
                      className="px-2 py-1 rounded-lg border hover:opacity-80 cursor-pointer"
                    >
                      + Paragraph
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(sIdx, (cur) => ({
                          ...cur,
                          bullets: [...cur.bullets, 'New key point'],
                        }))
                      }
                      style={{ color: accent, borderColor: palette.border }}
                      className="px-2 py-1 rounded-lg border hover:opacity-80 cursor-pointer"
                    >
                      + Bullet
                    </button>
                    {!sec.callout && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSection(sIdx, (cur) => ({
                            ...cur,
                            callout: { label: 'Key Note', text: 'Click to edit note...' },
                          }))
                        }
                        style={{ color: accent, borderColor: palette.border }}
                        className="px-2 py-1 rounded-lg border hover:opacity-80 cursor-pointer"
                      >
                        + Note Box
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPickerTarget({
                          sectionIdx: sIdx,
                          tab: 'search',
                        })
                      }
                      style={{ color: accent, borderColor: palette.border }}
                      className="px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 hover:opacity-80 cursor-pointer"
                    >
                      <ImagePlus className="h-3 w-3" />
                      <span>Add Photo / GIF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPickerTarget({
                          sectionIdx: sIdx,
                          tab: 'chart',
                        })
                      }
                      style={{ color: accent, borderColor: palette.border }}
                      className="px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1 hover:opacity-80 cursor-pointer"
                    >
                      <BarChart3 className="h-3 w-3" />
                      <span>{sec.chart ? 'Edit Chart' : 'Add Chart'}</span>
                    </button>
                  </div>
                </div>

                {/* Section Visuals & Chart Column */}
                {(sec.images.length > 0 || sec.chart) && (
                  <div className="lg:col-span-5 space-y-3">
                    {sec.images.map((im, imIdx) => (
                      <div
                        key={im.id}
                        style={{ borderColor: palette.border, backgroundColor: palette.bg }}
                        className="rounded-xl border p-2 space-y-1.5"
                      >
                        <div className="relative rounded-lg overflow-hidden aspect-[16/10] bg-black/5">
                          <img
                            src={im.dataUrl}
                            alt={im.caption || sec.heading}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPickerTarget({
                                  sectionIdx: sIdx,
                                  tab: 'search',
                                  replaceImgIdx: imIdx,
                                })
                              }
                              className="px-2 py-1 rounded-md bg-black/70 text-[10px] font-medium text-white hover:bg-black/85 cursor-pointer"
                            >
                              Swap
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSection(sIdx, (cur) => ({
                                  ...cur,
                                  images: cur.images.filter((_, i) => i !== imIdx),
                                }))
                              }
                              aria-label="Remove image"
                              className="h-6 w-6 rounded-md bg-black/70 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={im.caption || ''}
                          onChange={(e) =>
                            updateSection(sIdx, (cur) => ({
                              ...cur,
                              images: cur.images.map((item, i) =>
                                i === imIdx ? { ...item, caption: e.target.value } : item,
                              ),
                            }))
                          }
                          placeholder="Image caption..."
                          style={{ color: palette.muted }}
                          className="w-full bg-transparent text-[11px] focus:outline-none px-1"
                        />
                      </div>
                    ))}

                    {sec.chart && (
                      <div className="space-y-1">
                        <DeclarativeChartSvg chart={sec.chart} palette={palette} accentHex={accent} />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setPickerTarget({
                                sectionIdx: sIdx,
                                tab: 'chart',
                              })
                            }
                            style={{ color: accent }}
                            className="text-[11px] font-medium hover:opacity-80 cursor-pointer"
                          >
                            Edit Chart Data
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>

        {/* Interactive Editable Tables */}
        {doc.tables.map((tbl, tIdx) => (
          <div
            key={tIdx}
            style={{ borderColor: palette.border }}
            className="rounded-xl border p-3.5 space-y-2.5 overflow-x-auto"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={tbl.caption || ''}
                onChange={(e) =>
                  onChange({
                    ...doc,
                    tables: doc.tables.map((item, i) =>
                      i === tIdx ? { ...item, caption: e.target.value } : item,
                    ),
                  })
                }
                placeholder="Table caption (optional)"
                className="bg-transparent text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1"
              />
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...doc,
                      tables: doc.tables.map((item, i) =>
                        i === tIdx
                          ? { ...item, rows: [...item.rows, item.columns.map(() => '')] }
                          : item,
                      ),
                    })
                  }
                  style={{ color: accent }}
                  className="font-medium cursor-pointer"
                >
                  + Row
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...doc,
                      tables: doc.tables.map((item, i) =>
                        i === tIdx
                          ? {
                              ...item,
                              columns: [...item.columns, `Col ${item.columns.length + 1}`],
                              rows: item.rows.map((r) => [...r, '']),
                            }
                          : item,
                      ),
                    })
                  }
                  style={{ color: accent }}
                  className="font-medium cursor-pointer"
                >
                  + Column
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...doc,
                      tables: doc.tables.filter((_, i) => i !== tIdx),
                    })
                  }
                  className="text-red-500 cursor-pointer"
                >
                  Remove Table
                </button>
              </div>
            </div>

            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  {tbl.columns.map((col, cIdx) => (
                    <th
                      key={cIdx}
                      style={{ backgroundColor: palette.tableHeaderBg, borderColor: palette.border }}
                      className="border p-1.5 text-left font-bold"
                    >
                      <input
                        type="text"
                        value={col}
                        onChange={(e) =>
                          onChange({
                            ...doc,
                            tables: doc.tables.map((item, i) =>
                              i === tIdx
                                ? {
                                    ...item,
                                    columns: item.columns.map((c, j) =>
                                      j === cIdx ? e.target.value : c,
                                    ),
                                  }
                                : item,
                            ),
                          })
                        }
                        className="w-full bg-transparent font-bold focus:outline-none"
                      />
                    </th>
                  ))}
                  <th
                    style={{ backgroundColor: palette.tableHeaderBg, borderColor: palette.border }}
                    className="border w-8"
                  />
                </tr>
              </thead>
              <tbody>
                {tbl.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cellIdx) => (
                      <td
                        key={cellIdx}
                        style={{ borderColor: palette.border }}
                        className="border p-1.5 tabular-nums"
                      >
                        <input
                          type="text"
                          value={cell}
                          onChange={(e) =>
                            onChange({
                              ...doc,
                              tables: doc.tables.map((item, i) =>
                                i === tIdx
                                  ? {
                                      ...item,
                                      rows: item.rows.map((r, rj) =>
                                        rj === rIdx
                                          ? r.map((cv, cj) => (cj === cellIdx ? e.target.value : cv))
                                          : r,
                                      ),
                                    }
                                  : item,
                              ),
                            })
                          }
                          className="w-full bg-transparent focus:outline-none tabular-nums"
                        />
                      </td>
                    ))}
                    <td style={{ borderColor: palette.border }} className="border text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...doc,
                            tables: doc.tables.map((item, i) =>
                              i === tIdx
                                ? { ...item, rows: item.rows.filter((_, rj) => rj !== rIdx) }
                                : item,
                            ),
                          })
                        }
                        aria-label="Delete table row"
                        className="opacity-45 hover:opacity-100 hover:text-red-500 cursor-pointer"
                      >
                        <X className="h-3 w-3 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        {/* Editable Shop Bill / Financial Totals */}
        {doc.totals && (
          <div
            style={{ backgroundColor: palette.surface, borderColor: palette.border }}
            className="ml-auto w-full max-w-sm rounded-xl border p-4 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-3">
              <span style={{ color: palette.muted }}>Subtotal</span>
              <input
                type="text"
                value={doc.totals.subtotal || ''}
                onChange={(e) =>
                  onChange({ ...doc, totals: { ...doc.totals, subtotal: e.target.value } })
                }
                className="w-32 text-right bg-transparent font-semibold tabular-nums focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1"
              />
            </div>
            {(doc.totals.taxLabel || doc.totals.taxAmount) && (
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={doc.totals.taxLabel || 'GST'}
                  onChange={(e) =>
                    onChange({ ...doc, totals: { ...doc.totals, taxLabel: e.target.value } })
                  }
                  style={{ color: palette.muted }}
                  className="w-32 bg-transparent focus:outline-none"
                />
                <input
                  type="text"
                  value={doc.totals.taxAmount || ''}
                  onChange={(e) =>
                    onChange({ ...doc, totals: { ...doc.totals, taxAmount: e.target.value } })
                  }
                  className="w-32 text-right bg-transparent font-semibold tabular-nums focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1"
                />
              </div>
            )}
            <div
              style={{ borderTop: `1.5px solid ${accent}` }}
              className="flex items-center justify-between gap-3 pt-2 text-sm font-bold"
            >
              <span>Grand Total</span>
              <input
                type="text"
                value={doc.totals.grandTotal || ''}
                onChange={(e) =>
                  onChange({ ...doc, totals: { ...doc.totals, grandTotal: e.target.value } })
                }
                className="w-36 text-right bg-transparent font-bold tabular-nums focus:outline-none focus:ring-1 focus:ring-[#D4AF7A] rounded px-1"
              />
            </div>
            <input
              type="text"
              value={doc.totals.amountInWords || ''}
              onChange={(e) =>
                onChange({ ...doc, totals: { ...doc.totals, amountInWords: e.target.value } })
              }
              placeholder="Amount in words (optional)"
              style={{ color: palette.muted }}
              className="w-full bg-transparent text-[11px] pt-1 focus:outline-none"
            />
          </div>
        )}

        {/* Optional User Footer Note (Empty by default — Zero Forced Watermark) */}
        <footer
          style={{ borderTopColor: palette.border, color: palette.muted }}
          className="pt-3 border-t"
        >
          <input
            type="text"
            value={doc.footerNote || ''}
            onChange={(e) => onChange({ ...doc, footerNote: e.target.value })}
            placeholder="Optional custom footer note (leave blank for clean edge-to-edge export)"
            className="w-full bg-transparent text-[11px] focus:outline-none"
          />
        </footer>
      </div>

      {/* Visual Picker Modal */}
      {pickerTarget !== null && (
        <DocForgeVisualPickerModal
          open
          initialTab={pickerTarget.tab}
          initialQuery={
            doc.sections[pickerTarget.sectionIdx]?.visualQuery ||
            doc.sections[pickerTarget.sectionIdx]?.heading ||
            doc.title
          }
          initialChart={doc.sections[pickerTarget.sectionIdx]?.chart || null}
          authToken={authToken}
          isGuest={isGuest}
          onClose={() => setPickerTarget(null)}
          onSelectMedia={handleVisualPicked}
          onSaveChart={handleChartSaved}
        />
      )}
    </div>
  );
}
