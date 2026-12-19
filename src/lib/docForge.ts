export type DocForgeFormat = 'pdf' | 'pptx' | 'docx' | 'xlsx' | 'flashcard';

export type DocForgeTemplateId =
  | 'study-notes'
  | 'lecture-ppt'
  | 'shop-bill'
  | 'resume-cv'
  | 'business-proposal'
  | 'cheat-sheet'
  | 'data-tracker'
  | 'official-letter'
  | 'custom';

export type DocForgeThemeId =
  | 'minimal-light'
  | 'velvet-obsidian'
  | 'warm-gold'
  | 'academic-clean';

export type DocForgeImageDensity = 'text-only' | 'balanced' | 'visual-heavy';
export type DocForgeFontScale = 'compact' | 'standard' | 'large';
export type DocForgeTone = 'Professional' | 'Academic' | 'Concise' | 'Creative' | 'Conversational';
export type DocForgeLanguage = 'English' | 'Hindi' | 'Hinglish' | 'Bilingual';

export interface DocForgeThemePalette {
  id: DocForgeThemeId;
  label: string;
  isDark: boolean;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  tableHeaderBg: string;
  calloutBg: string;
  defaultAccent: string;
}

export const DOC_FORGE_THEMES: Record<DocForgeThemeId, DocForgeThemePalette> = {
  'minimal-light': {
    id: 'minimal-light',
    label: 'Minimal Light',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F8FAFC',
    text: '#111827',
    muted: '#4B5563',
    border: '#E2E8F0',
    tableHeaderBg: '#F1F5F9',
    calloutBg: '#F8FAFC',
    defaultAccent: '#1E293B',
  },
  'velvet-obsidian': {
    id: 'velvet-obsidian',
    label: 'Velvet Obsidian',
    isDark: true,
    bg: '#090B10',
    surface: '#121621',
    text: '#F4F1EA',
    muted: '#B8B2A6',
    border: '#272D3D',
    tableHeaderBg: '#191E2B',
    calloutBg: '#151926',
    defaultAccent: '#E8B84B',
  },
  'warm-gold': {
    id: 'warm-gold',
    label: 'Warm Gold Editorial',
    isDark: false,
    bg: '#FCF9F2',
    surface: '#F7F1E3',
    text: '#1C1917',
    muted: '#57534E',
    border: '#E5DCC8',
    tableHeaderBg: '#F2E9D5',
    calloutBg: '#FBF5E6',
    defaultAccent: '#C68B24',
  },
  'academic-clean': {
    id: 'academic-clean',
    label: 'Academic Clean',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F8FAFC',
    text: '#0F172A',
    muted: '#475569',
    border: '#CBD5E1',
    tableHeaderBg: '#EFF6FF',
    calloutBg: '#F0F9FF',
    defaultAccent: '#1E3A8A',
  },
};

export const DOC_FORGE_FORMATS: Array<{
  id: DocForgeFormat;
  label: string;
  ext: string;
  desc: string;
}> = [
  { id: 'pdf', label: 'Print-Ready PDF', ext: 'A4 PDF', desc: 'Devanagari & English vector print' },
  { id: 'pptx', label: 'PowerPoint', ext: '.PPTX', desc: 'Editable slides, photos, GIFs & charts' },
  { id: 'docx', label: 'Word Doc', ext: '.DOCX', desc: 'Editable sections, tables & visuals' },
  { id: 'xlsx', label: 'Spreadsheet', ext: '.XLSX / .CSV', desc: 'Clean multi-sheet tabular export' },
  { id: 'flashcard', label: 'Flashcard PNG', ext: 'HD PNG', desc: 'Shareable watermark-free note cards' },
];

export interface DocForgeTemplateMeta {
  id: DocForgeTemplateId;
  title: string;
  shortDesc: string;
  defaultPages: number;
  defaultFormat: DocForgeFormat;
  placeholder: string;
  samplePrompt: string;
}

export const DOC_FORGE_TEMPLATES: DocForgeTemplateMeta[] = [
  {
    id: 'study-notes',
    title: 'Study Notes',
    shortDesc: 'Visual explanations, formulas & takeaways',
    defaultPages: 4,
    defaultFormat: 'pdf',
    placeholder:
      'e.g., Solar System planets & Kepler laws class notes with real NASA concepts, distance table & key exam points...',
    samplePrompt:
      'Photosynthesis & Cellular Respiration comprehensive biology study notes with light/dark reactions, comparison table, and visual diagrams.',
  },
  {
    id: 'lecture-ppt',
    title: 'Lecture PPT',
    shortDesc: 'Slide-by-slide visual presentation deck',
    defaultPages: 6,
    defaultFormat: 'pptx',
    placeholder:
      'e.g., ISRO Chandrayaan-3 mission overview presentation with timeline, lander specs, and mission milestones...',
    samplePrompt:
      'Renewable Energy Growth in India — 6-slide presentation covering Solar Parks, Wind Capacity, Battery Storage, and 2030 targets with charts.',
  },
  {
    id: 'shop-bill',
    title: 'Shop Invoice / Quote',
    shortDesc: 'GST or Non-GST itemized Indian billing',
    defaultPages: 1,
    defaultFormat: 'pdf',
    placeholder:
      'e.g., 4x Crompton Fan @ ₹2,150, 6x LED Tube @ ₹240, Installation ₹850 for customer Ramesh Verma...',
    samplePrompt:
      'Customer Ramesh Verma ke liye quotation banao: 4x Crompton Ceiling Fan @ ₹2,150, 6x Havells LED Tube 20W @ ₹240, Wiring Installation Charges ₹850.',
  },
  {
    id: 'resume-cv',
    title: 'Resume / CV',
    shortDesc: 'ATS-friendly career & project profile',
    defaultPages: 1,
    defaultFormat: 'docx',
    placeholder:
      'e.g., Full-Stack React & Node Engineer resume for Aarav Sharma, 3 years experience, FinTech projects...',
    samplePrompt:
      'ATS-friendly Resume for Priya Nair, Product Operations Lead with 4 years scaling SaaS onboarding, SQL analytics, and cross-functional launches.',
  },
  {
    id: 'business-proposal',
    title: 'Client Proposal',
    shortDesc: 'Scope, deliverables table & milestone quote',
    defaultPages: 4,
    defaultFormat: 'pdf',
    placeholder:
      'e.g., 4-week website redesign & social media proposal for a boutique brand with milestone pricing...',
    samplePrompt:
      '4-week e-commerce storefront & digital branding proposal for a heritage crafts brand with milestone schedule and ₹48,000 fee breakdown.',
  },
  {
    id: 'cheat-sheet',
    title: 'Cheat Sheet',
    shortDesc: 'High-density rules, shortcuts & quick tables',
    defaultPages: 2,
    defaultFormat: 'pdf',
    placeholder:
      'e.g., SQL Joins & Pandas quick-reference cheat sheet with crisp syntax examples...',
    samplePrompt:
      'Indian Income Tax FY 2025-26 New vs Old Regime comparison cheat sheet with tax slabs, standard deduction, and deduction eligibility table.',
  },
  {
    id: 'data-tracker',
    title: 'Data Table / Tracker',
    shortDesc: 'Structured tables + bar/line/pie charts',
    defaultPages: 3,
    defaultFormat: 'xlsx',
    placeholder:
      'e.g., Monthly personal expense & SIP savings tracker with category targets and visual breakdown...',
    samplePrompt:
      'Q1-Q4 Small Business Revenue, Operating Expense & Net Margin tracker with regional breakdown table and quarterly bar chart.',
  },
  {
    id: 'official-letter',
    title: 'Official Letter',
    shortDesc: 'Formal Indian bank, office or school letter',
    defaultPages: 1,
    defaultFormat: 'docx',
    placeholder:
      'e.g., Bank KYC update application / School leave application / Rental NOC letter in Hindi or English...',
    samplePrompt:
      'बैंक शाखा प्रबंधक को अपने बचत खाते में मोबाइल नंबर और KYC अपडेट करने के लिए औपचारिक हिंदी आवेदन पत्र लिखें।',
  },
  {
    id: 'custom',
    title: 'Custom Document',
    shortDesc: 'Any itinerary, handbook, checklist or report',
    defaultPages: 4,
    defaultFormat: 'pdf',
    placeholder:
      'Describe any PDF, PPTX, Word Doc, Excel sheet, or Flashcard deck in English, Hindi, or Hinglish...',
    samplePrompt:
      '3-day Jaipur & Pushkar heritage family weekend itinerary with daily schedule, budget estimate table, and travel checklist.',
  },
];

export interface DocForgeMetaItem {
  label: string;
  value: string;
}

export interface DocForgeMediaItem {
  id: string;
  dataUrl: string;
  caption?: string;
  source?: string;
  isGif?: boolean;
}

export interface DocForgeChartData {
  type: 'bar' | 'line' | 'pie';
  title: string;
  labels: string[];
  values: number[];
  unit?: string;
}

export interface DocForgeCallout {
  label: string;
  text: string;
}

export interface DocForgeSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets: string[];
  visualQuery?: string;
  images: DocForgeMediaItem[];
  chart?: DocForgeChartData | null;
  callout?: DocForgeCallout | null;
}

export interface DocForgeTable {
  caption?: string;
  columns: string[];
  rows: string[][];
}

export interface DocForgeTotals {
  subtotal?: string;
  taxLabel?: string;
  taxAmount?: string;
  grandTotal?: string;
  amountInWords?: string;
}

export interface DocForgeDocument {
  templateId: DocForgeTemplateId;
  format?: DocForgeFormat;
  language?: string;
  tone?: string;
  theme: DocForgeThemeId;
  accentHex: string;
  fontScale: DocForgeFontScale;
  badge?: string;
  title: string;
  subtitle?: string;
  organizationHeader?: string;
  gstNumber?: string;
  documentNumber?: string;
  dateText?: string;
  headerMeta: DocForgeMetaItem[];
  sections: DocForgeSection[];
  tables: DocForgeTable[];
  callouts: DocForgeCallout[];
  totals?: DocForgeTotals;
  takeaways: string[];
  footerNote?: string;
}

export interface DocForgeFlashcard {
  id: string;
  index: number;
  total: number;
  kicker: string;
  title: string;
  points: string[];
  summary: string;
  imageDataUrl?: string;
  authorLine?: string;
}

export function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createBlankDocForgeSection(index = 1): DocForgeSection {
  return {
    id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    heading: `Section ${index}`,
    paragraphs: ['Click to edit section summary or explanation.'],
    bullets: ['Key takeaway or point'],
    visualQuery: '',
    images: [],
    chart: null,
    callout: null,
  };
}

export function stripWatermarkText(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  if (/astra\s*sero|(?:generated|powered|created|made)\s+(?:with|by)\s+astra/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function normalizeDocForgeDocument(
  raw: Partial<DocForgeDocument> | null | undefined,
  fallbackTemplate: DocForgeTemplateId = 'custom',
): DocForgeDocument {
  const safeTemplate = DOC_FORGE_TEMPLATES.some((t) => t.id === raw?.templateId)
    ? (raw!.templateId as DocForgeTemplateId)
    : fallbackTemplate;
  const safeTheme: DocForgeThemeId =
    raw?.theme && raw.theme in DOC_FORGE_THEMES
      ? (raw.theme as DocForgeThemeId)
      : 'minimal-light';
  const palette = DOC_FORGE_THEMES[safeTheme];
  const safeAccent =
    typeof raw?.accentHex === 'string' && /^#[0-9a-f]{3,8}$/i.test(raw.accentHex.trim())
      ? raw.accentHex.trim()
      : palette.defaultAccent;
  const safeFontScale: DocForgeFontScale =
    raw?.fontScale === 'compact' || raw?.fontScale === 'large' ? raw.fontScale : 'standard';

  const headerMeta = Array.isArray(raw?.headerMeta)
    ? raw.headerMeta
        .filter((m) => m && (m.label || m.value))
        .map((m) => ({
          label: String(m.label ?? '').trim(),
          value: String(m.value ?? '').trim(),
        }))
        .slice(0, 12)
    : [];

  const sections: DocForgeSection[] = Array.isArray(raw?.sections)
    ? raw.sections
        .filter(
          (s) =>
            s &&
            (s.heading ||
              (Array.isArray(s.paragraphs) && s.paragraphs.length > 0) ||
              (Array.isArray(s.bullets) && s.bullets.length > 0) ||
              (Array.isArray(s.images) && s.images.length > 0) ||
              Boolean(s.chart)),
        )
        .map((s, idx) => {
          const images: DocForgeMediaItem[] = Array.isArray(s.images)
            ? s.images
                .filter((im) => im && typeof im.dataUrl === 'string' && im.dataUrl.startsWith('data:image/'))
                .map((im, imIdx) => ({
                  id: im.id || `img-${idx}-${imIdx}`,
                  dataUrl: im.dataUrl,
                  caption: im.caption ? String(im.caption).trim() : undefined,
                  source: im.source ? String(im.source).trim() : undefined,
                  isGif: Boolean(im.isGif || im.dataUrl.startsWith('data:image/gif')),
                }))
            : [];
          const rawChart = s.chart;
          const chart: DocForgeChartData | null =
            rawChart &&
            Array.isArray(rawChart.labels) &&
            Array.isArray(rawChart.values) &&
            rawChart.labels.length >= 2
              ? {
                  type:
                    rawChart.type === 'line' || rawChart.type === 'pie' ? rawChart.type : 'bar',
                  title: String(rawChart.title ?? 'Chart').trim() || 'Chart',
                  labels: rawChart.labels.slice(0, 8).map((l) => String(l ?? '').trim()),
                  values: rawChart.values
                    .slice(0, 8)
                    .map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)),
                  unit: rawChart.unit ? String(rawChart.unit).trim() : undefined,
                }
              : null;
          const callout =
            s.callout && (s.callout.label || s.callout.text)
              ? {
                  label: String(s.callout.label ?? '').trim(),
                  text: String(s.callout.text ?? '').trim(),
                }
              : null;
          return {
            id: typeof s.id === 'string' && s.id ? s.id : `sec-${Date.now()}-${idx}`,
            heading: String(s.heading ?? '').trim(),
            paragraphs: Array.isArray(s.paragraphs)
              ? s.paragraphs.map((p) => String(p ?? '').trim()).filter(Boolean)
              : [],
            bullets: Array.isArray(s.bullets)
              ? s.bullets.map((b) => String(b ?? '').trim()).filter(Boolean)
              : [],
            visualQuery: typeof s.visualQuery === 'string' ? s.visualQuery.trim() : '',
            images,
            chart,
            callout,
          };
        })
    : [];

  const tables = Array.isArray(raw?.tables)
    ? raw.tables
        .filter((t) => t && Array.isArray(t.columns) && t.columns.length > 0)
        .map((t) => {
          const cols = t.columns.map((c) => String(c ?? '').trim());
          const rows = Array.isArray(t.rows)
            ? t.rows.map((r) =>
                Array.isArray(r) ? cols.map((_, idx) => String(r[idx] ?? '').trim()) : [],
              )
            : [];
          return {
            caption: t.caption ? String(t.caption).trim() : undefined,
            columns: cols,
            rows,
          };
        })
    : [];

  const callouts = Array.isArray(raw?.callouts)
    ? raw.callouts
        .filter((c) => c && (c.label || c.text))
        .map((c) => ({
          label: String(c.label ?? '').trim(),
          text: String(c.text ?? '').trim(),
        }))
    : [];

  const totals =
    raw?.totals &&
    (raw.totals.subtotal ||
      raw.totals.taxAmount ||
      raw.totals.grandTotal ||
      raw.totals.amountInWords)
      ? {
          subtotal: raw.totals.subtotal ? String(raw.totals.subtotal).trim() : undefined,
          taxLabel: raw.totals.taxLabel ? String(raw.totals.taxLabel).trim() : undefined,
          taxAmount: raw.totals.taxAmount ? String(raw.totals.taxAmount).trim() : undefined,
          grandTotal: raw.totals.grandTotal ? String(raw.totals.grandTotal).trim() : undefined,
          amountInWords: raw.totals.amountInWords
            ? String(raw.totals.amountInWords).trim()
            : undefined,
        }
      : undefined;

  const takeaways = Array.isArray(raw?.takeaways)
    ? raw.takeaways.map((t) => String(t ?? '').trim()).filter(Boolean).slice(0, 8)
    : [];

  return {
    templateId: safeTemplate,
    format: raw?.format,
    language: raw?.language ? String(raw.language).trim() : 'English',
    tone: raw?.tone ? String(raw.tone).trim() : 'Professional',
    theme: safeTheme,
    accentHex: safeAccent,
    fontScale: safeFontScale,
    badge: raw?.badge ? String(raw.badge).trim() : undefined,
    title: String(raw?.title ?? 'Untitled Document').trim() || 'Untitled Document',
    subtitle: raw?.subtitle ? String(raw.subtitle).trim() : undefined,
    organizationHeader: raw?.organizationHeader
      ? String(raw.organizationHeader).trim()
      : undefined,
    gstNumber: raw?.gstNumber ? String(raw.gstNumber).trim() : undefined,
    documentNumber: raw?.documentNumber ? String(raw.documentNumber).trim() : undefined,
    dateText: raw?.dateText ? String(raw.dateText).trim() : undefined,
    headerMeta,
    sections,
    tables,
    callouts,
    totals,
    takeaways,
    footerNote: stripWatermarkText(raw?.footerNote),
  };
}

export function renderChartSvg(
  chart: DocForgeChartData,
  palette: DocForgeThemePalette,
  accentHex: string,
): string {
  const safeTitle = escapeHtml(chart.title || 'Data Chart');
  const labels = chart.labels.slice(0, 8);
  const values = chart.values.slice(0, 8).map((v) => (Number.isFinite(v) ? v : 0));
  if (labels.length === 0 || values.length === 0) return '';

  const W = 520;
  const H = 220;
  const padL = 48;
  const padR = 20;
  const padT = 36;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(1, ...values.map((v) => Math.abs(v)));
  const seriesColors = [accentHex, '#0F766E', '#D97706', '#2563EB', '#7C3AED', '#DC2626', '#059669', '#475569'];

  let bodySvg = '';

  if (chart.type === 'pie') {
    const cx = 140;
    const cy = 122;
    const r = 68;
    const total = Math.max(
      1,
      values.reduce((acc, v) => acc + Math.max(0, v), 0),
    );
    let angle = -Math.PI / 2;
    values.forEach((val, idx) => {
      const slice = (Math.max(0, val) / total) * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(angle + slice);
      const y2 = cy + r * Math.sin(angle + slice);
      const largeArc = slice > Math.PI ? 1 : 0;
      const color = seriesColors[idx % seriesColors.length];
      if (slice >= Math.PI * 1.999) {
        bodySvg += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" />`;
      } else if (slice > 0.01) {
        bodySvg += `<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${color}" stroke="${palette.bg}" stroke-width="1.5" />`;
      }
      const ly = 54 + idx * 20;
      const pct = Math.round((Math.max(0, val) / total) * 100);
      bodySvg += `<rect x="242" y="${ly - 9}" width="10" height="10" rx="2" fill="${color}" />`;
      bodySvg += `<text x="258" y="${ly}" font-size="10.5" fill="${palette.text}" font-family="Plus Jakarta Sans, Inter, Noto Sans Devanagari, sans-serif">${escapeHtml(labels[idx] || '')} (${val}${chart.unit ? ' ' + escapeHtml(chart.unit) : ''} · ${pct}%)</text>`;
      angle += slice;
    });
  } else if (chart.type === 'line') {
    const stepX = labels.length > 1 ? plotW / (labels.length - 1) : plotW;
    const pts = values.map((v, i) => {
      const x = padL + i * stepX;
      const y = padT + plotH - (Math.max(0, v) / maxVal) * plotH;
      return { x, y, v };
    });
    for (let g = 0; g <= 3; g++) {
      const gy = padT + (plotH * g) / 3;
      bodySvg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="${palette.border}" stroke-dasharray="3 3" />`;
    }
    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    bodySvg += `<polyline fill="none" stroke="${accentHex}" stroke-width="2.5" points="${poly}" />`;
    pts.forEach((p, idx) => {
      bodySvg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="${accentHex}" stroke="${palette.bg}" stroke-width="1.5" />`;
      bodySvg += `<text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${palette.text}">${p.v}</text>`;
      bodySvg += `<text x="${p.x.toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="9.5" fill="${palette.muted}">${escapeHtml((labels[idx] || '').slice(0, 12))}</text>`;
    });
  } else {
    // Bar chart
    for (let g = 0; g <= 3; g++) {
      const gy = padT + (plotH * g) / 3;
      bodySvg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="${palette.border}" stroke-dasharray="3 3" />`;
    }
    const slotW = plotW / labels.length;
    const barW = Math.min(42, slotW * 0.56);
    values.forEach((v, idx) => {
      const barH = Math.max(2, (Math.max(0, v) / maxVal) * plotH);
      const x = padL + idx * slotW + (slotW - barW) / 2;
      const y = padT + plotH - barH;
      const color = idx % 2 === 0 ? accentHex : seriesColors[(idx + 1) % seriesColors.length];
      bodySvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${color}" />`;
      bodySvg += `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${palette.text}">${v}</text>`;
      bodySvg += `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="9.5" fill="${palette.muted}">${escapeHtml((labels[idx] || '').slice(0, 12))}</text>`;
    });
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:100%;height:auto;display:block;background:${palette.surface};border:1px solid ${palette.border};border-radius:8px;">
    <text x="16" y="22" font-size="11.5" font-weight="700" fill="${palette.text}" font-family="Plus Jakarta Sans, Inter, Noto Sans Devanagari, sans-serif">${safeTitle}${chart.unit ? ` (${escapeHtml(chart.unit)})` : ''}</text>
    ${bodySvg}
  </svg>`;
}

export function renderDocForgeHtml(doc: DocForgeDocument): string {
  const palette = DOC_FORGE_THEMES[doc.theme] || DOC_FORGE_THEMES['minimal-light'];
  const accent = doc.accentHex || palette.defaultAccent;
  const baseFontPt = doc.fontScale === 'compact' ? 9.5 : doc.fontScale === 'large' ? 11.5 : 10.5;
  const headingScale = doc.fontScale === 'compact' ? 0.92 : doc.fontScale === 'large' ? 1.12 : 1;

  const safeTitle = escapeHtml(doc.title);
  const safeSubtitle = doc.subtitle ? escapeHtml(doc.subtitle) : '';
  const safeOrg = doc.organizationHeader ? escapeHtml(doc.organizationHeader) : '';
  const safeGst = doc.gstNumber ? escapeHtml(doc.gstNumber) : '';
  const safeDocNo = doc.documentNumber ? escapeHtml(doc.documentNumber) : '';
  const safeDate = doc.dateText ? escapeHtml(doc.dateText) : '';
  const safeBadge = doc.badge ? escapeHtml(doc.badge) : '';
  const cleanFooter = stripWatermarkText(doc.footerNote);

  const metaHtml =
    doc.headerMeta.length > 0
      ? `<div class="df-meta-grid">
          ${doc.headerMeta
            .map(
              (m) => `
            <div class="df-meta-cell">
              <div class="df-meta-label">${escapeHtml(m.label)}</div>
              <div class="df-meta-val">${escapeHtml(m.value)}</div>
            </div>`,
            )
            .join('')}
        </div>`
      : '';

  const sectionsHtml = doc.sections
    .map((sec) => {
      const imagesHtml =
        sec.images && sec.images.length > 0
          ? `<div class="df-media-grid ${sec.images.length === 1 ? 'df-media-single' : ''}">
              ${sec.images
                .map(
                  (im) => `<figure class="df-figure">
                    <img src="${im.dataUrl}" alt="${escapeHtml(im.caption || sec.heading)}" />
                    ${im.caption ? `<figcaption>${escapeHtml(im.caption)}</figcaption>` : ''}
                  </figure>`,
                )
                .join('')}
            </div>`
          : '';

      const chartHtml = sec.chart
        ? `<div class="df-chart-wrap">${renderChartSvg(sec.chart, palette, accent)}</div>`
        : '';

      const calloutHtml =
        sec.callout && (sec.callout.label || sec.callout.text)
          ? `<aside class="df-callout">
              ${sec.callout.label ? `<div class="df-callout-label">${escapeHtml(sec.callout.label)}</div>` : ''}
              <div class="df-callout-text">${escapeHtml(sec.callout.text)}</div>
            </aside>`
          : '';

      return `
      <section class="df-section">
        ${sec.heading ? `<h2 class="df-h2">${escapeHtml(sec.heading)}</h2>` : ''}
        ${sec.paragraphs.map((p) => `<p class="df-p">${escapeHtml(p)}</p>`).join('')}
        ${
          sec.bullets.length > 0
            ? `<ul class="df-ul">${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
            : ''
        }
        ${imagesHtml}
        ${chartHtml}
        ${calloutHtml}
      </section>`;
    })
    .join('');

  const tablesHtml = doc.tables
    .map(
      (tbl) => `
      <div class="df-table-wrap">
        ${tbl.caption ? `<div class="df-table-caption">${escapeHtml(tbl.caption)}</div>` : ''}
        <table class="df-table">
          <thead>
            <tr>
              ${tbl.columns.map((col) => `<th>${escapeHtml(col)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${tbl.rows
              .map(
                (row) => `
              <tr>
                ${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>`,
    )
    .join('');

  const totalsHtml = doc.totals
    ? `<div class="df-totals-box">
        ${
          doc.totals.subtotal
            ? `<div class="df-total-row"><span>Subtotal</span><span class="df-num">${escapeHtml(doc.totals.subtotal)}</span></div>`
            : ''
        }
        ${
          doc.totals.taxAmount
            ? `<div class="df-total-row"><span>${escapeHtml(doc.totals.taxLabel || 'Tax / GST')}</span><span class="df-num">${escapeHtml(doc.totals.taxAmount)}</span></div>`
            : ''
        }
        ${
          doc.totals.grandTotal
            ? `<div class="df-total-row df-total-grand"><span>Grand Total</span><span class="df-num">${escapeHtml(doc.totals.grandTotal)}</span></div>`
            : ''
        }
        ${
          doc.totals.amountInWords
            ? `<div class="df-words">In Words: ${escapeHtml(doc.totals.amountInWords)}</div>`
            : ''
        }
      </div>`
    : '';

  const calloutsHtml = doc.callouts
    .map(
      (c) => `
      <aside class="df-callout">
        ${c.label ? `<div class="df-callout-label">${escapeHtml(c.label)}</div>` : ''}
        <div class="df-callout-text">${escapeHtml(c.text)}</div>
      </aside>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 15mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: ${palette.bg};
      color: ${palette.text};
      font-family: "Inter", "Noto Sans Devanagari", system-ui, -apple-system, sans-serif;
      font-size: ${baseFontPt}pt;
      line-height: 1.55;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .df-sheet {
      width: 100%;
      max-width: 180mm;
      margin: 0 auto;
    }
    .df-header {
      border-bottom: 2px solid ${accent};
      padding-bottom: 10px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .df-header-left { flex: 1; min-width: 0; }
    .df-org {
      font-size: ${(12.5 * headingScale).toFixed(1)}pt;
      font-weight: 700;
      color: ${palette.text};
      margin-bottom: 2px;
      overflow-wrap: anywhere;
    }
    .df-gst {
      font-family: "JetBrains Mono", monospace;
      font-size: 8.5pt;
      color: ${palette.muted};
      margin-bottom: 5px;
    }
    .df-kicker {
      font-family: "JetBrains Mono", monospace;
      font-size: 8pt;
      font-weight: 600;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: ${accent};
      margin-bottom: 4px;
    }
    .df-title {
      margin: 0;
      font-size: ${(18 * headingScale).toFixed(1)}pt;
      font-weight: 700;
      line-height: 1.24;
      color: ${palette.text};
      overflow-wrap: anywhere;
    }
    .df-subtitle {
      margin: 4px 0 0;
      font-size: ${(10 * headingScale).toFixed(1)}pt;
      color: ${palette.muted};
      overflow-wrap: anywhere;
    }
    .df-header-right {
      text-align: right;
      font-size: 9pt;
      color: ${palette.muted};
      flex-shrink: 0;
    }
    .df-meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 14px;
      background: ${palette.surface};
      border: 1px solid ${palette.border};
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .df-meta-label {
      font-size: 7.5pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: ${palette.muted};
    }
    .df-meta-val {
      font-size: 9.5pt;
      font-weight: 600;
      color: ${palette.text};
      overflow-wrap: anywhere;
    }
    .df-section {
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid ${palette.border};
      break-inside: avoid;
    }
    .df-h2 {
      margin: 0 0 6px;
      font-size: ${(12 * headingScale).toFixed(1)}pt;
      font-weight: 700;
      color: ${palette.text};
      overflow-wrap: anywhere;
    }
    .df-p {
      margin: 0 0 6px;
      color: ${palette.text};
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    .df-ul {
      margin: 4px 0 6px;
      padding-left: 18px;
    }
    .df-ul li {
      margin-bottom: 4px;
      color: ${palette.text};
      overflow-wrap: anywhere;
    }
    .df-media-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-top: 8px;
      break-inside: avoid;
    }
    .df-media-grid.df-media-single {
      grid-template-columns: minmax(0, 1fr);
    }
    .df-figure {
      margin: 0;
      background: ${palette.surface};
      border: 1px solid ${palette.border};
      border-radius: 6px;
      padding: 6px;
      break-inside: avoid;
    }
    .df-figure img {
      display: block;
      width: 100%;
      max-height: 62mm;
      object-fit: cover;
      border-radius: 4px;
    }
    .df-figure figcaption {
      margin-top: 4px;
      font-size: 8pt;
      color: ${palette.muted};
      overflow-wrap: anywhere;
    }
    .df-chart-wrap {
      margin-top: 8px;
      break-inside: avoid;
    }
    .df-table-wrap {
      margin: 12px 0;
      break-inside: avoid;
    }
    .df-table-caption {
      font-size: 9.5pt;
      font-weight: 700;
      margin-bottom: 5px;
      color: ${palette.text};
    }
    .df-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.2pt;
    }
    .df-table th {
      background: ${palette.tableHeaderBg};
      color: ${palette.text};
      font-weight: 700;
      text-align: left;
      padding: 7px 8px;
      border: 1px solid ${palette.border};
    }
    .df-table td {
      padding: 6.5px 8px;
      border: 1px solid ${palette.border};
      vertical-align: top;
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }
    .df-totals-box {
      margin-top: 10px;
      margin-left: auto;
      width: 100%;
      max-width: 78mm;
      border: 1px solid ${palette.border};
      border-radius: 6px;
      background: ${palette.surface};
      padding: 9px 12px;
      break-inside: avoid;
    }
    .df-total-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 9.5pt;
      padding: 2.5px 0;
    }
    .df-total-grand {
      margin-top: 4px;
      padding-top: 5px;
      border-top: 1.5px solid ${accent};
      font-size: 11pt;
      font-weight: 700;
      color: ${palette.text};
    }
    .df-num { font-variant-numeric: tabular-nums; font-weight: 600; }
    .df-words {
      margin-top: 6px;
      padding-top: 5px;
      border-top: 1px dashed ${palette.border};
      font-size: 8.5pt;
      color: ${palette.muted};
      overflow-wrap: anywhere;
    }
    .df-callout {
      margin: 10px 0;
      padding: 9px 12px;
      background: ${palette.calloutBg};
      border: 1px solid ${palette.border};
      border-radius: 6px;
      break-inside: avoid;
    }
    .df-callout-label {
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: ${accent};
      margin-bottom: 3px;
    }
    .df-callout-text {
      font-size: 9.5pt;
      color: ${palette.text};
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    .df-footer {
      margin-top: 16px;
      padding-top: 8px;
      border-top: 1px solid ${palette.border};
      font-size: 8.2pt;
      color: ${palette.muted};
      break-inside: avoid;
    }
  </style>
</head>
<body>
  <article class="df-sheet">
    <header class="df-header">
      <div class="df-header-left">
        ${safeBadge ? `<div class="df-kicker">${safeBadge}</div>` : ''}
        ${safeOrg ? `<div class="df-org">${safeOrg}</div>` : ''}
        ${safeGst ? `<div class="df-gst">GSTIN: ${safeGst}</div>` : ''}
        <h1 class="df-title">${safeTitle}</h1>
        ${safeSubtitle ? `<p class="df-subtitle">${safeSubtitle}</p>` : ''}
      </div>
      ${
        safeDocNo || safeDate
          ? `<div class="df-header-right">
              ${safeDocNo ? `<div><strong>Ref:</strong> ${safeDocNo}</div>` : ''}
              ${safeDate ? `<div><strong>Date:</strong> ${safeDate}</div>` : ''}
            </div>`
          : ''
      }
    </header>
    ${metaHtml}
    ${sectionsHtml}
    ${tablesHtml}
    ${totalsHtml}
    ${calloutsHtml}
    ${cleanFooter ? `<footer class="df-footer">${escapeHtml(cleanFooter)}</footer>` : ''}
  </article>
</body>
</html>`;
}

export function docForgeToPlainText(doc: DocForgeDocument): string {
  const lines: string[] = [];
  if (doc.organizationHeader) lines.push(doc.organizationHeader);
  if (doc.gstNumber) lines.push(`GSTIN: ${doc.gstNumber}`);
  lines.push(doc.title);
  if (doc.subtitle) lines.push(doc.subtitle);
  if (doc.dateText) lines.push(`Date: ${doc.dateText}`);
  if (doc.documentNumber) lines.push(`Ref: ${doc.documentNumber}`);
  lines.push('');

  for (const m of doc.headerMeta) {
    lines.push(`${m.label}: ${m.value}`);
  }
  if (doc.headerMeta.length > 0) lines.push('');

  for (const s of doc.sections) {
    if (s.heading) lines.push(`## ${s.heading}`);
    for (const p of s.paragraphs) lines.push(p);
    for (const b of s.bullets) lines.push(`- ${b}`);
    if (s.callout) lines.push(`[${s.callout.label || 'Note'}] ${s.callout.text}`);
    lines.push('');
  }

  for (const t of doc.tables) {
    if (t.caption) lines.push(t.caption);
    lines.push(t.columns.join(' | '));
    for (const r of t.rows) lines.push(r.join(' | '));
    lines.push('');
  }

  if (doc.totals) {
    if (doc.totals.subtotal) lines.push(`Subtotal: ${doc.totals.subtotal}`);
    if (doc.totals.taxAmount) {
      lines.push(`${doc.totals.taxLabel || 'GST'}: ${doc.totals.taxAmount}`);
    }
    if (doc.totals.grandTotal) lines.push(`Grand Total: ${doc.totals.grandTotal}`);
    if (doc.totals.amountInWords) lines.push(`In Words: ${doc.totals.amountInWords}`);
    lines.push('');
  }

  for (const c of doc.callouts) {
    lines.push(`[${c.label || 'Note'}] ${c.text}`);
  }
  const cleanFooter = stripWatermarkText(doc.footerNote);
  if (cleanFooter) {
    lines.push('');
    lines.push(cleanFooter);
  }
  return lines.join('\n').trim();
}

export function buildFlashcardsFromDoc(doc: DocForgeDocument): DocForgeFlashcard[] {
  const authorLine = doc.organizationHeader || undefined;
  const cards: DocForgeFlashcard[] = [];

  if (doc.sections.length > 0) {
    doc.sections.slice(0, 12).forEach((sec, idx) => {
      cards.push({
        id: `fc-${sec.id}`,
        index: idx + 1,
        total: Math.min(12, doc.sections.length),
        kicker: doc.title,
        title: sec.heading || `Key Card ${idx + 1}`,
        points: sec.bullets.slice(0, 5),
        summary: sec.paragraphs[0] || sec.callout?.text || '',
        imageDataUrl: sec.images[0]?.dataUrl,
        authorLine,
      });
    });
  }

  if (doc.takeaways.length > 0) {
    cards.unshift({
      id: 'fc-takeaways',
      index: 1,
      total: cards.length + 1,
      kicker: doc.badge || 'KEY TAKEAWAYS',
      title: doc.title,
      points: doc.takeaways.slice(0, 5),
      summary: doc.subtitle || '',
      imageDataUrl: doc.sections.find((s) => s.images[0])?.images[0]?.dataUrl,
      authorLine,
    });
  }

  const total = cards.length;
  return cards.map((c, idx) => ({ ...c, index: idx + 1, total }));
}
