import type { WorkBook } from 'xlsx';
import { getOrCreateClientId } from './storage';
import type { VaultItem } from './types';

export interface ParsedSpreadsheetResult {
  fileName: string;
  sheetNames: string[];
  totalRows: number;
  previewText: string;
}

function sanitizeDownloadBaseName(raw: string, fallback = 'astra-export'): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

/**
 * Extracts Markdown pipe tables into 2D arrays of cell strings.
 */
export function extractMarkdownTables(markdown: string): string[][][] {
  const lines = markdown.split(/\r?\n/);
  const tables: string[][][] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    const next = (lines[i + 1] ?? '').trim();
    if (
      line.includes('|') &&
      /^\|?[\s:-]+\|[\s|:-]*$/.test(next)
    ) {
      const parseRow = (rowLine: string): string[] =>
        rowLine
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.replace(/\*\*|__/g, '').trim());

      const rows: string[][] = [parseRow(line)];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|')) {
        const rowText = lines[i].trim();
        if (!rowText) break;
        rows.push(parseRow(rowText));
        i++;
      }
      if (rows.length >= 2) {
        tables.push(rows);
      }
      continue;
    }
    i++;
  }

  return tables;
}

/**
 * Converts a Markdown structured plan (headings + bullets/numbered rows) into tabular rows
 * when no explicit pipe table is present.
 */
export function extractStructuredPlanRows(markdown: string): string[][] {
  const rows: string[][] = [['Section', 'Item / Step', 'Details']];
  let currentSection = 'Overview';

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('```')) continue;

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      currentSection = headingMatch[1].replace(/\*\*|__/g, '').trim();
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      const clean = bulletMatch[1].replace(/\*\*|__/g, '').trim();
      const colonIdx = clean.indexOf(':');
      if (colonIdx > 1 && colonIdx < 60) {
        rows.push([
          currentSection,
          clean.slice(0, colonIdx).trim(),
          clean.slice(colonIdx + 1).trim(),
        ]);
      } else {
        rows.push([currentSection, clean, '']);
      }
    }
  }

  return rows;
}

/**
 * Builds a real XLSX workbook from Markdown tables or structured plans (loads `xlsx` dynamically on demand).
 */
export async function buildXlsxWorkbookFromMarkdown(
  markdown: string,
  title = 'Astra Export',
): Promise<WorkBook> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const tables = extractMarkdownTables(markdown);

  if (tables.length > 0) {
    tables.forEach((tableRows, idx) => {
      const ws = XLSX.utils.aoa_to_sheet(tableRows);
      const colWidths = (tableRows[0] ?? []).map((_, colIdx) => {
        const maxLen = tableRows.reduce(
          (best, row) => Math.max(best, String(row[colIdx] ?? '').length),
          10,
        );
        return { wch: Math.min(48, maxLen + 4) };
      });
      ws['!cols'] = colWidths;
      const sheetName = tables.length === 1 ? 'Table' : `Table_${idx + 1}`;
      XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    });
  } else {
    const planRows = extractStructuredPlanRows(markdown);
    const finalRows =
      planRows.length > 1
        ? planRows
        : [
            ['Title', 'Content'],
            [title, markdown.replace(/\*\*|__/g, '').trim().slice(0, 30000)],
          ];
    const ws = XLSX.utils.aoa_to_sheet(finalRows);
    ws['!cols'] = [{ wch: 24 }, { wch: 40 }, { wch: 52 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Astra_Plan');
  }

  return wb;
}

export async function exportMarkdownToXlsx(
  markdown: string,
  title = 'Astra_Spreadsheet',
): Promise<boolean> {
  try {
    const XLSX = await import('xlsx');
    const wb = await buildXlsxWorkbookFromMarkdown(markdown, title);
    const filename = formatExportFileName(title, 'xlsx');
    XLSX.writeFile(wb, filename);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parses an uploaded .xlsx, .xls, or .csv File into sheet metadata & clean Markdown context.
 */
export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheetResult> {
  const MAX_BYTES = 10 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    throw new Error('Spreadsheet must be under 10 MB.');
  }

  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetNames = wb.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error('No worksheets found inside spreadsheet.');
  }

  let totalRows = 0;
  const sections: string[] = [];

  for (const name of sheetNames.slice(0, 6)) {
    const sheet = wb.Sheets[name];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    const nonEmptyRows = rows.filter(
      (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''),
    );
    totalRows += nonEmptyRows.length;

    const sampleRows = nonEmptyRows.slice(0, 80);
    if (sampleRows.length === 0) {
      sections.push(`### Sheet: ${name}\n(Empty sheet)`);
      continue;
    }

    const colCount = Math.min(
      14,
      Math.max(...sampleRows.map((r) => (Array.isArray(r) ? r.length : 0)), 1),
    );
    const formatCell = (v: unknown) =>
      String(v ?? '')
        .replace(/\|/g, '/')
        .replace(/\r?\n/g, ' ')
        .trim()
        .slice(0, 80);

    const headerRow = Array.from({ length: colCount }, (_, c) =>
      formatCell(sampleRows[0]?.[c]) || `Col ${c + 1}`,
    );
    const mdLines = [
      `### Sheet: ${name} (${nonEmptyRows.length} rows)`,
      `| ${headerRow.join(' | ')} |`,
      `| ${headerRow.map(() => '---').join(' | ')} |`,
    ];

    for (const row of sampleRows.slice(1)) {
      const cells = Array.from({ length: colCount }, (_, c) => formatCell(row?.[c]));
      mdLines.push(`| ${cells.join(' | ')} |`);
    }
    if (nonEmptyRows.length > sampleRows.length) {
      mdLines.push(`*(Showing first ${sampleRows.length} of ${nonEmptyRows.length} rows)*`);
    }
    sections.push(mdLines.join('\n'));
  }

  return {
    fileName: file.name,
    sheetNames,
    totalRows,
    previewText: sections.join('\n\n').slice(0, 14000),
  };
}

/**
 * Splits a single-file Astra Lab HTML artifact into index.html, styles.css, script.js, and README.md
 */
export function splitAstraLabFiles(html: string): {
  indexHtml: string;
  stylesCss: string;
  scriptJs: string;
  readmeMd: string;
} {
  const styles: string[] = [];
  const scripts: string[] = [];

  let cleanedHtml = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_match, css: string) => {
    if (css.trim()) styles.push(css.trim());
    return '';
  });

  cleanedHtml = cleanedHtml.replace(
    /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi,
    (_match, js: string) => {
      if (js.trim()) scripts.push(js.trim());
      return '';
    },
  );

  const stylesCss =
    styles.length > 0
      ? styles.join('\n\n')
      : '/* Astra Lab Stylesheet */\nbody { margin: 0; font-family: system-ui, sans-serif; }\n';

  const scriptJs =
    scripts.length > 0
      ? scripts.join('\n\n')
      : '// Astra Lab Interactive Script\nconsole.log("Astra Lab project initialized.");\n';

  if (/<\/head>/i.test(cleanedHtml)) {
    cleanedHtml = cleanedHtml.replace(
      /<\/head>/i,
      '  <link rel="stylesheet" href="./styles.css" />\n</head>',
    );
  } else {
    cleanedHtml = `<link rel="stylesheet" href="./styles.css" />\n${cleanedHtml}`;
  }

  if (/<\/body>/i.test(cleanedHtml)) {
    cleanedHtml = cleanedHtml.replace(
      /<\/body>/i,
      '  <script src="./script.js"></script>\n</body>',
    );
  } else {
    cleanedHtml = `${cleanedHtml}\n<script src="./script.js"></script>\n`;
  }

  const readmeMd = [
    '# Astra Lab Web Project',
    '',
    'Generated inside **Astra Sero OS — Neural Intelligence Operating System**.',
    '',
    '## Included Files',
    '- `index.html` — Structured HTML5 entry point',
    '- `styles.css` — Extracted stylesheet',
    '- `script.js` — Extracted interactive JavaScript logic',
    '',
    '## Quick Run',
    'Open `index.html` directly in any modern browser or serve with any static server.',
    '',
  ].join('\n');

  return {
    indexHtml: cleanedHtml.trim() + '\n',
    stylesCss: stylesCss.trim() + '\n',
    scriptJs: scriptJs.trim() + '\n',
    readmeMd,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Bundles Astra Lab project into a downloadable .ZIP archive (loads `jszip` on demand).
 */
export async function downloadAstraLabZip(html: string, projectName = 'astra-lab-project'): Promise<boolean> {
  try {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const files = splitAstraLabFiles(html);
    zip.file('index.html', files.indexHtml);
    zip.file('styles.css', files.stylesCss);
    zip.file('script.js', files.scriptJs);
    zip.file('README.md', files.readmeMd);
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerBlobDownload(blob, `${sanitizeDownloadBaseName(projectName, 'astra-lab-project')}.zip`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Bundles selected (or all) Vault items into a categorized .ZIP archive (loads `jszip` on demand).
 */
export async function downloadVaultZip(items: VaultItem[], archiveName = 'astra-vault-bundle'): Promise<boolean> {
  try {
    if (items.length === 0) return false;
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const indexLines: string[] = [
      '# Astra Sero OS · Vault Export Bundle',
      '',
      `Exported ${items.length} item${items.length === 1 ? '' : 's'} on ${new Date().toISOString()}`,
      '',
    ];

    items.forEach((item, idx) => {
      const folder = item.category || 'Docs';
      const ext = item.category === 'Code' ? 'txt' : 'md';
      const safeTitle = sanitizeDownloadBaseName(item.title, `vault-item-${idx + 1}`);
      const filePath = `${folder}/${String(idx + 1).padStart(2, '0')}-${safeTitle}.${ext}`;
      const header = `# ${item.title}\nCategory: ${item.category}\nTags: ${item.tags.join(', ') || 'none'}\n\n`;
      zip.file(filePath, `${header}${item.content}\n`);
      indexLines.push(`- **${item.title}** (${item.category}) → \`${filePath}\``);
    });

    zip.file('README.md', indexLines.join('\n') + '\n');
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerBlobDownload(blob, `${sanitizeDownloadBaseName(archiveName, 'astra-vault-bundle')}.zip`);
    return true;
  } catch {
    return false;
  }
}

export function buildPdfQuickPrompt(
  action: 'summarize' | 'tables' | 'checklist' | 'qa',
  fileName: string,
): string {
  if (action === 'summarize') {
    return `Summarize the attached PDF "${fileName}" into a crisp executive brief with key findings, structure, and top takeaways.`;
  }
  if (action === 'tables') {
    return `Extract all key figures, dates, metrics, or structured information from "${fileName}" into clean Markdown tables ready for Excel export.`;
  }
  if (action === 'checklist') {
    return `Convert the actionable tasks, requirements, and next steps from "${fileName}" into a prioritized step-by-step checklist.`;
  }
  return `Read "${fileName}" carefully and tell me the 5 most important insights, then stay ready to answer my follow-up Q&A.`;
}

export type AstraExportType = 'pdf' | 'pptx' | 'xlsx' | 'html' | 'md';

export interface AstraExportSpec {
  type: AstraExportType;
  title: string;
  fileName: string;
  source: 'tag' | 'inferred';
}

export interface ParsedAstraExportResult {
  cleanContent: string;
  exports: AstraExportSpec[];
}

export function isErrorReplyContent(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed) return true;
  return (
    /^neural intelligence servers are experiencing high demand/i.test(trimmed) ||
    /^high traffic detected across neural intelligence/i.test(trimmed) ||
    /^neural intelligence engine is (?:momentarily busy|temporarily unavailable|not configured)/i.test(trimmed) ||
    /^neural intelligence could not complete this request/i.test(trimmed) ||
    /^connection interrupted while reaching the neural intelligence server/i.test(trimmed) ||
    /^###\s*6-hour free spark shield active/i.test(trimmed) ||
    /^authentication required/i.test(trimmed) ||
    /^your \d+ free guest sparks are complete/i.test(trimmed)
  );
}

function normalizeExportTypeToken(raw: string): AstraExportType | null {
  const token = raw.trim().toLowerCase().replace(/^\./, '');
  if (token === 'pdf' || token === 'doc' || token === 'docx' || token === 'document' || token === 'report') {
    return 'pdf';
  }
  if (
    token === 'pptx' ||
    token === 'ppt' ||
    token === 'powerpoint' ||
    token === 'slides' ||
    token === 'slide' ||
    token === 'deck' ||
    token === 'presentation'
  ) {
    return 'pptx';
  }
  if (
    token === 'xlsx' ||
    token === 'xls' ||
    token === 'excel' ||
    token === 'csv' ||
    token === 'sheet' ||
    token === 'spreadsheet'
  ) {
    return 'xlsx';
  }
  if (token === 'html' || token === 'htm') {
    return 'html';
  }
  if (token === 'md' || token === 'markdown') {
    return 'md';
  }
  return null;
}

export function formatExportFileName(rawTitle: string, type: AstraExportType): string {
  const withoutExt = rawTitle.replace(/\.(pdf|pptx|ppt|xlsx|xls|csv|html|htm|md|markdown|docx?)$/i, '');
  const cleaned = withoutExt
    .replace(/[/\\:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 52);
  const base =
    cleaned ||
    (type === 'xlsx' ? 'Astra_Spreadsheet' : type === 'pptx' ? 'Astra_Presentation' : 'Astra_Document');
  return `${base}.${type}`;
}

function inferTitleFromContentOrPrompt(cleanContent: string, userPrompt?: string): string {
  const headingMatch = cleanContent.match(/^#{1,3}\s+(.+)$/m);
  if (headingMatch?.[1]) {
    const cleanHeading = headingMatch[1]
      .replace(/\*\*|__|`|\[|\]/g, '')
      .replace(/^slide\s*\d+\s*[:.-]\s*/i, '')
      .trim()
      .slice(0, 48);
    if (cleanHeading.length >= 3) return cleanHeading;
  }
  if (userPrompt) {
    const trimmed = userPrompt
      .replace(
        /\b(please|can you|could you|create|make|generate|build|prepare|export|download|give me|a|an|the|for me|pdf|ppt|pptx|powerpoint|presentation|slide\s*deck|slides|excel|xlsx|spreadsheet|document|file)\b/gi,
        ' ',
      )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 44);
    if (trimmed.length >= 3) return trimmed;
  }
  return 'Astra_Document';
}

const ASTRA_EXPORT_TAG_REGEX = /`?\[ASTRA_EXPORT:\s*([^\]]+)\]`?/gi;
const ASTRA_MEDIA_TAG_REGEX = /`?\[ASTRA_MEDIA:\s*([^\]]+)\]`?/gi;

/**
 * Extracts `[ASTRA_MEDIA: q="..."]` search queries and returns cleaned Markdown without raw tags.
 */
export function parseAstraMediaQueries(content: string): {
  cleanContent: string;
  queries: string[];
} {
  const queries: string[] = [];
  const seen = new Set<string>();
  const matches = [...content.matchAll(ASTRA_MEDIA_TAG_REGEX)];
  for (const m of matches) {
    const body = (m[1] || '').trim();
    const qMatch = body.match(/\b(?:q|query)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\]\n]+))/i);
    const rawQ = (qMatch?.[1] || qMatch?.[2] || qMatch?.[3] || body)
      .replace(/^["']|["']$/g, '')
      .trim();
    if (rawQ && !seen.has(rawQ.toLowerCase())) {
      seen.add(rawQ.toLowerCase());
      queries.push(rawQ);
    }
  }
  const cleanContent = content
    .replace(ASTRA_MEDIA_TAG_REGEX, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return {
    cleanContent,
    queries: queries.slice(0, 3),
  };
}

/**
 * Parses and strips `[ASTRA_EXPORT: ...]` and `[ASTRA_MEDIA: ...]` tags
 * from assistant responses, with automatic fallback intent detection and strict error suppression.
 */
export function parseAstraExportMeta(
  content: string,
  userPrompt?: string,
  isError = false,
): ParsedAstraExportResult & { mediaQueries: string[] } {
  const foundSpecs: AstraExportSpec[] = [];
  const seenTypes = new Set<AstraExportType>();

  const matches = [...content.matchAll(ASTRA_EXPORT_TAG_REGEX)];
  const mediaParsed = parseAstraMediaQueries(content);
  const cleanContent = mediaParsed.cleanContent
    .replace(ASTRA_EXPORT_TAG_REGEX, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // NEVER attach downloadable PDF/PPTX/Excel cards to error or quota messages
  if (isError || isErrorReplyContent(cleanContent)) {
    return {
      cleanContent,
      exports: [],
      mediaQueries: [],
    };
  }

  for (const match of matches) {
    const body = match[1] ?? '';
    const typeMatch = body.match(/\btype\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s\]]+))/i);
    const titleMatch = body.match(/\btitle\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s\]]+))/i);

    const rawTypes = (typeMatch?.[1] || typeMatch?.[2] || typeMatch?.[3] || 'pdf')
      .split(/[|,/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const rawTitle =
      (titleMatch?.[1] || titleMatch?.[2] || titleMatch?.[3] || '').trim() ||
      inferTitleFromContentOrPrompt(cleanContent, userPrompt);

    for (const rawType of rawTypes) {
      const normalized = normalizeExportTypeToken(rawType);
      if (normalized && !seenTypes.has(normalized)) {
        seenTypes.add(normalized);
        foundSpecs.push({
          type: normalized,
          title: rawTitle,
          fileName: formatExportFileName(rawTitle, normalized),
          source: 'tag',
        });
      }
    }
  }

  // Fallback intent detection when user explicitly asked for a file and the model omitted the tag
  if (foundSpecs.length === 0 && userPrompt && cleanContent.length >= 80) {
    const prompt = userPrompt.trim();
    const hasActionIntent =
      /\b(create|make|generate|build|prepare|write|export|download|convert|turn|give\s+me|send\s+me|banao|bana\s+do|banado|chahiye|de\s+do)\b/i.test(
        prompt,
      );

    if (hasActionIntent) {
      const inferredTypes: AstraExportType[] = [];
      if (/\b(pdf|\.pdf)\b/i.test(prompt)) inferredTypes.push('pdf');
      if (/\b(ppt|pptx|\.pptx|powerpoint|slide\s*deck|slides|presentation)\b/i.test(prompt)) {
        inferredTypes.push('pptx');
      }
      if (/\b(excel|xlsx|\.xlsx|spreadsheet|csv\s+file|excel\s+sheet)\b/i.test(prompt)) {
        inferredTypes.push('xlsx');
      }
      if (/\b(html\s+file|\.html)\b/i.test(prompt)) {
        inferredTypes.push('html');
      }
      if (/\b(markdown\s+file|\.md\b)\b/i.test(prompt)) {
        inferredTypes.push('md');
      }
      if (
        inferredTypes.length === 0 &&
        /\b(document|report|resume|cv|invoice|proposal|handbook|brochure|study\s*notes|doc\s+file)\b/i.test(
          prompt,
        )
      ) {
        inferredTypes.push('pdf');
      }

      const derivedTitle = inferTitleFromContentOrPrompt(cleanContent, prompt);
      for (const type of inferredTypes) {
        if (!seenTypes.has(type)) {
          seenTypes.add(type);
          foundSpecs.push({
            type,
            title: derivedTitle,
            fileName: formatExportFileName(derivedTitle, type),
            source: 'inferred',
          });
        }
      }
    }
  }

  return {
    cleanContent,
    exports: foundSpecs,
    mediaQueries: mediaParsed.queries,
  };
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .trim();
}

function normalizePdfText(text: string): string {
  return stripInlineMarkdown(text)
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '-')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/✓|✔|✅/g, '[x]')
    .replace(/✗|✘|❌/g, '[ ]')
    .replace(/₹/g, 'INR ')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');
}

async function cropBottomRatioInBrowser(dataUrl: string, keepRatio = 0.88): Promise<string> {
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) return dataUrl;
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
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export interface ConceptPhotoItem {
  query: string;
  dataUrl: string;
  format: 'JPEG' | 'PNG';
  caption: string;
  source?: string;
}

const GENERIC_SECTION_REGEX =
  /^(?:slide\s*\d+|overview|conclusion|summary|introduction|intro|abstract|table\s+of\s+contents|references|appendix|notes|untitled|document|presentation|chat|astra\s+guide|astra\s+document)$/i;

export function extractConceptQueriesForTopic(
  markdown: string,
  title = '',
  count = 3,
): string[] {
  const mediaParsed = parseAstraMediaQueries(markdown);
  const queries: string[] = [];
  const seen = new Set<string>();

  const pushQuery = (raw: string) => {
    const clean = stripInlineMarkdown(raw)
      .replace(/^slide\s*\d+\s*[:.-]\s*/i, '')
      .replace(/[:;,.!?]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean.length < 3) return;
    if (GENERIC_SECTION_REGEX.test(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    queries.push(clean.slice(0, 80));
  };

  for (const explicit of mediaParsed.queries) {
    if (queries.length >= count) break;
    pushQuery(explicit);
  }

  const cleanTitle = stripInlineMarkdown(
    title.replace(/_/g, ' ').replace(/\.(pdf|pptx|md|html|xlsx)$/i, ''),
  ).trim();
  if (cleanTitle && !GENERIC_SECTION_REGEX.test(cleanTitle)) {
    pushQuery(cleanTitle);
  }

  const cleanBody = mediaParsed.cleanContent.replace(ASTRA_EXPORT_TAG_REGEX, '');
  const headings = Array.from(cleanBody.matchAll(/^#{1,4}\s+(.+)$/gm)).map((m) => m[1]);
  for (const h of headings) {
    if (queries.length >= count) break;
    const shortHeading = h.replace(/^[\d.)\s-]+/, '').trim();
    if (cleanTitle && !shortHeading.toLowerCase().includes(cleanTitle.toLowerCase().split(' ')[0] || '')) {
      pushQuery(`${shortHeading} ${cleanTitle.split(/\s+/).slice(0, 2).join(' ')}`.trim());
    } else {
      pushQuery(shortHeading);
    }
  }

  if (queries.length < count) {
    const boldTerms = Array.from(cleanBody.matchAll(/\*\*([^*\n]{3,38})\*\*/g)).map((m) => m[1]);
    for (const term of boldTerms) {
      if (queries.length >= count) break;
      const cleanTerm = term.replace(/[:;]+$/, '').trim();
      if (cleanTitle && !cleanTerm.toLowerCase().includes(cleanTitle.toLowerCase().split(' ')[0] || '')) {
        pushQuery(`${cleanTerm} ${cleanTitle.split(/\s+/).slice(0, 2).join(' ')}`.trim());
      } else {
        pushQuery(cleanTerm);
      }
    }
  }

  if (queries.length < count) {
    const firstSentence = cleanBody
      .replace(/^#{1,4}\s+/gm, '')
      .replace(/```[\s\S]*?```/g, '')
      .trim()
      .split(/[\n.!?]/)[0];
    if (firstSentence && firstSentence.trim().length >= 6) {
      pushQuery(firstSentence.trim().split(/\s+/).slice(0, 6).join(' '));
    }
  }

  return queries.slice(0, count);
}

async function normalizeDataUrlForJsPdf(
  dataUrl: string,
  hintFormat: 'JPEG' | 'PNG' = 'JPEG',
): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG' }> {
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return { dataUrl, format: hintFormat };
  }
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return { dataUrl, format: 'JPEG' };
  }
  if (dataUrl.startsWith('data:image/png')) {
    return { dataUrl, format: 'PNG' };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve({ dataUrl, format: hintFormat });
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, format: hintFormat });
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.9), format: 'JPEG' });
      } catch {
        resolve({ dataUrl, format: hintFormat });
      }
    };
    img.onerror = () => resolve({ dataUrl, format: hintFormat });
    img.src = dataUrl;
  });
}

async function fetchOneConceptPhoto(query: string): Promise<ConceptPhotoItem | null> {
  if (typeof window === 'undefined') return null;
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 32_000);
    const res = await fetch('/api/media/concept-photo', {
      method: 'POST',
      credentials: 'include',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      },
      body: JSON.stringify({ query, isGuest: true }),
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data?.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
      const cropped = data.needsBottomCrop
        ? await cropBottomRatioInBrowser(data.dataUrl, 0.88)
        : data.dataUrl;
      const hintFmt: 'JPEG' | 'PNG' = data.format === 'PNG' || cropped.includes('image/png') ? 'PNG' : 'JPEG';
      const normalized = await normalizeDataUrlForJsPdf(cropped, hintFmt);
      return {
        query,
        dataUrl: normalized.dataUrl,
        format: normalized.format,
        caption: String(data.caption || query).slice(0, 82),
        source: typeof data.source === 'string' ? data.source : undefined,
      };
    }
  } catch {
    // non-blocking optional illustration
  }
  return null;
}

export async function fetchConceptPhotosForTopic(
  markdown: string,
  title = '',
  count = 3,
): Promise<ConceptPhotoItem[]> {
  if (typeof window === 'undefined') return [];
  const queries = extractConceptQueriesForTopic(markdown, title, count);
  if (queries.length === 0) return [];
  const settled = await Promise.allSettled(queries.map((q) => fetchOneConceptPhoto(q)));
  const photos: ConceptPhotoItem[] = [];
  for (const entry of settled) {
    if (entry.status === 'fulfilled' && entry.value) {
      photos.push(entry.value);
    }
  }
  return photos;
}

/**
 * Generates and downloads a real formatted A4 binary `.pdf` document using jsPDF (loaded on demand),
 * ALWAYS embedding 2-3 verified concept photos with captions and clean automatic page breaks.
 */
export async function exportMarkdownToPdf(
  markdown: string,
  title = 'Document',
  preFetchedPhotos?: ConceptPhotoItem[],
): Promise<boolean> {
  try {
    const mediaParsed = parseAstraMediaQueries(markdown);
    const cleanSource = mediaParsed.cleanContent.replace(ASTRA_EXPORT_TAG_REGEX, '').trim();
    if (cleanSource.length < 10 || isErrorReplyContent(cleanSource)) {
      return false;
    }
    const { jsPDF } = await import('jspdf');
    const illustratedImages =
      preFetchedPhotos && preFetchedPhotos.length > 0
        ? preFetchedPhotos.slice(0, 3)
        : await fetchConceptPhotosForTopic(markdown, title, 3);

    const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginX = 44;
    const contentWidth = pageWidth - marginX * 2;
    const footerReserved = 42;
    const displayTitle = normalizePdfText(
      title.replace(/_/g, ' ').replace(/\.(pdf|pptx|md|html|xlsx)$/i, ''),
    ).trim() || 'Document Summary';

    // Clean Editorial Title Header (Zero Forced App Watermark)
    doc.setFillColor(247, 244, 236);
    doc.rect(0, 0, pageWidth, 82, 'F');
    doc.setFillColor(198, 139, 36);
    doc.rect(marginX, 74, contentWidth, 2.2, 'F');

    doc.setTextColor(23, 22, 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    const titleLines = doc.splitTextToSize(displayTitle, contentWidth).slice(0, 2) as string[];
    doc.text(titleLines, marginX, 42);

    let y = 104;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - footerReserved) {
        doc.addPage();
        y = 50;
      }
    };

    const embedConceptPhoto = (img: ConceptPhotoItem, maxW = 360) => {
      try {
        const imgW = Math.min(contentWidth, maxW);
        const imgH = Math.round((imgW * 9) / 16);
        ensureSpace(imgH + 36);
        doc.setDrawColor(198, 139, 36);
        doc.setLineWidth(1);
        doc.rect(marginX - 1, y - 1, imgW + 2, imgH + 2, 'S');
        doc.addImage(img.dataUrl, img.format, marginX, y, imgW, imgH, undefined, 'MEDIUM');
        y += imgH + 13;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        doc.setTextColor(107, 101, 92);
        const capLines = doc.splitTextToSize(normalizePdfText(img.caption || img.query), imgW).slice(0, 1) as string[];
        doc.text(capLines, marginX, y);
        y += 18;
      } catch {
        // ignore invalid image format safely
      }
    };

    if (illustratedImages.length > 0) {
      embedConceptPhoto(illustratedImages[0], 370);
    }

    const lines = cleanSource.split(/\r?\n/);
    const midLineIndex = Math.max(4, Math.floor(lines.length / 2));
    let embeddedMidPhoto = false;
    let i = 0;

    while (i < lines.length) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (!trimmed) {
        y += 6;
        i++;
        continue;
      }

      // Fenced Code Block
      if (trimmed.startsWith('```')) {
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing fence

        const wrappedCode = codeLines.flatMap((cl) =>
          doc.splitTextToSize(normalizePdfText(cl) || ' ', contentWidth - 20) as string[],
        );
        const boxHeight = Math.max(24, wrappedCode.length * 12 + 16);
        ensureSpace(Math.min(boxHeight, 120));

        doc.setFont('courier', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(34, 38, 48);

        const startY = y;
        const chunkLines: string[] = [];
        const flushCodeChunk = () => {
          if (chunkLines.length === 0) return;
          const h = chunkLines.length * 12 + 14;
          doc.setFillColor(244, 241, 233);
          doc.setDrawColor(212, 175, 122);
          doc.roundedRect(marginX, startY - 10, contentWidth, h, 4, 4, 'FD');
          doc.text(chunkLines, marginX + 10, startY + 2);
          y = startY + h + 4;
        };

        if (boxHeight < pageHeight - footerReserved - y) {
          chunkLines.push(...wrappedCode);
          flushCodeChunk();
        } else {
          for (const wl of wrappedCode) {
            ensureSpace(14);
            doc.text(wl, marginX + 10, y);
            y += 12;
          }
          y += 8;
        }
        continue;
      }

      // Markdown Pipe Table
      const nextTrimmed = (lines[i + 1] ?? '').trim();
      if (trimmed.includes('|') && /^\|?[\s:-]+\|[\s|:-]*$/.test(nextTrimmed)) {
        const parseRow = (rowLine: string): string[] =>
          rowLine
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => normalizePdfText(cell));

        const rows: string[][] = [parseRow(trimmed)];
        i += 2;
        while (i < lines.length && lines[i].trim().includes('|')) {
          const rText = lines[i].trim();
          if (!rText) break;
          rows.push(parseRow(rText));
          i++;
        }

        const colCount = Math.max(1, ...rows.map((r) => r.length));
        const colWidth = contentWidth / colCount;

        rows.forEach((row, rowIdx) => {
          const isHeader = rowIdx === 0;
          doc.setFont('helvetica', isHeader ? 'bold' : 'normal');
          doc.setFontSize(isHeader ? 9.5 : 9);

          const cellLines = Array.from({ length: colCount }, (_, c) =>
            doc.splitTextToSize(row[c] ?? '', Math.max(24, colWidth - 10)) as string[],
          );
          const maxCellLines = Math.max(1, ...cellLines.map((cl) => cl.length));
          const rowHeight = maxCellLines * 12 + 10;
          ensureSpace(rowHeight + 4);

          if (isHeader) {
            doc.setFillColor(242, 236, 223);
            doc.rect(marginX, y - 10, contentWidth, rowHeight, 'F');
          } else if (rowIdx % 2 === 0) {
            doc.setFillColor(251, 250, 247);
            doc.rect(marginX, y - 10, contentWidth, rowHeight, 'F');
          }

          doc.setDrawColor(216, 206, 186);
          doc.rect(marginX, y - 10, contentWidth, rowHeight, 'S');
          doc.setTextColor(isHeader ? 24 : 44, isHeader ? 27 : 48, isHeader ? 36 : 58);

          cellLines.forEach((cl, c) => {
            doc.text(cl, marginX + c * colWidth + 5, y + 2);
          });

          y += rowHeight;
        });

        y += 10;
        continue;
      }

      // Horizontal Rule
      if (/^[-*_]{3,}$/.test(trimmed)) {
        ensureSpace(14);
        doc.setDrawColor(212, 175, 122);
        doc.setLineWidth(0.7);
        doc.line(marginX, y, pageWidth - marginX, y);
        y += 14;
        i++;
        continue;
      }

      // Headings (#, ##, ###, ####)
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        if (!embeddedMidPhoto && illustratedImages.length > 1 && i >= midLineIndex) {
          embeddedMidPhoto = true;
          embedConceptPhoto(illustratedImages[1], 350);
        }
        const level = headingMatch[1].length;
        const text = normalizePdfText(headingMatch[2]);
        const fontSize = level === 1 ? 15.5 : level === 2 ? 13 : 11.2;
        const lineHeight = fontSize + 4;
        ensureSpace(lineHeight + 16);
        y += level <= 2 ? 8 : 4;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(fontSize);
        doc.setTextColor(20, 24, 34);
        const wrapped = doc.splitTextToSize(text, contentWidth) as string[];
        doc.text(wrapped, marginX, y);
        y += wrapped.length * lineHeight;

        if (level <= 2) {
          doc.setDrawColor(212, 175, 122);
          doc.setLineWidth(0.8);
          doc.line(marginX, y - 4, marginX + Math.min(contentWidth, 160), y - 4);
          y += 6;
        }
        i++;
        continue;
      }

      // Bullet or Numbered List Item
      const bulletMatch = trimmed.match(/^([-*•]|\d+[.)])\s+(.+)$/);
      if (bulletMatch) {
        const marker = /^\d/.test(bulletMatch[1]) ? bulletMatch[1] : '-';
        const itemText = normalizePdfText(bulletMatch[2]);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10.2);
        const wrapped = doc.splitTextToSize(itemText, contentWidth - 18) as string[];
        ensureSpace(wrapped.length * 14 + 4);

        doc.setTextColor(184, 134, 34);
        doc.setFont('helvetica', 'bold');
        doc.text(marker, marginX + 2, y);

        doc.setTextColor(36, 40, 50);
        doc.setFont('helvetica', 'normal');
        doc.text(wrapped, marginX + 18, y);
        y += wrapped.length * 14 + 3;
        i++;
        continue;
      }

      // Regular Paragraph
      const paraText = normalizePdfText(trimmed);
      if (paraText) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10.3);
        doc.setTextColor(36, 40, 50);
        const wrapped = doc.splitTextToSize(paraText, contentWidth) as string[];
        for (const wl of wrapped) {
          ensureSpace(15);
          doc.text(wl, marginX, y);
          y += 14.5;
        }
        y += 4;
      }
      i++;
    }

    if (!embeddedMidPhoto && illustratedImages.length > 1) {
      y += 6;
      embedConceptPhoto(illustratedImages[1], 350);
    }
    if (illustratedImages.length > 2) {
      y += 6;
      embedConceptPhoto(illustratedImages[2], 340);
    }

    // Add clean page footers on all pages (no app watermark)
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(224, 216, 200);
      doc.setLineWidth(0.5);
      doc.line(marginX, pageHeight - 30, pageWidth - marginX, pageHeight - 30);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(125, 118, 106);
      doc.text(displayTitle.slice(0, 56), marginX, pageHeight - 17);
      doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 17, {
        align: 'right',
      });
    }

    const fileName = formatExportFileName(title, 'pdf');
    doc.save(fileName);
    return true;
  } catch {
    return false;
  }
}

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates and downloads a standalone styled HTML document from Markdown content.
 */
export function exportMarkdownToHtmlFile(markdown: string, title = 'Astra_Document'): boolean {
  try {
    const safeTitle = escapeHtmlText(title.replace(/_/g, ' '));
    const lines = markdown.split(/\r?\n/);
    const htmlParts: string[] = [];

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const lvl = Math.min(4, hMatch[1].length);
        htmlParts.push(`<h${lvl}>${escapeHtmlText(stripInlineMarkdown(hMatch[2]))}</h${lvl}>`);
      } else if (/^([-*•]|\d+[.)])\s+/.test(line)) {
        const text = line.replace(/^([-*•]|\d+[.)])\s+/, '');
        htmlParts.push(`<li>${escapeHtmlText(stripInlineMarkdown(text))}</li>`);
      } else {
        htmlParts.push(`<p>${escapeHtmlText(stripInlineMarkdown(line))}</p>`);
      }
    }

    const docHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle}</title>
<style>
  body { margin: 0; padding: 40px 24px; background: #F7F4EC; color: #171614; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; line-height: 1.65; }
  .sheet { max-width: 820px; margin: 0 auto; background: #FFFDF8; border: 1px solid rgba(23, 22, 20, 0.08); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 50px rgba(15, 18, 28, 0.08); }
  .hero { background: #12151E; color: #F4F1EA; padding: 28px 34px; border-bottom: 3px solid #E8B84B; }
  .hero h1 { margin: 0; font-size: 24px; }
  .content { padding: 30px 34px; }
  h1, h2, h3, h4 { color: #171614; margin-top: 22px; }
  h2 { border-bottom: 1px solid rgba(198, 139, 36, 0.25); padding-bottom: 6px; }
  li { margin: 6px 0 6px 18px; }
</style>
</head>
<body>
  <article class="sheet">
    <header class="hero">
      <h1>${safeTitle}</h1>
    </header>
    <main class="content">
      ${htmlParts.join('\n      ')}
    </main>
  </article>
</body>
</html>`;

    const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, formatExportFileName(title, 'html'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Downloads clean Markdown content as a `.md` file.
 */
export function exportMarkdownToMdFile(markdown: string, title = 'Astra_Document'): boolean {
  try {
    const blob = new Blob([markdown.trim() + '\n'], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(blob, formatExportFileName(title, 'md'));
    return true;
  } catch {
    return false;
  }
}

export interface ParsedPptSlide {
  title: string;
  bullets: string[];
}

/**
 * Parses Markdown headings & bullets (or a fenced JSON slides block) into structured slides for `.pptx` export.
 */
export function parseSlidesFromMarkdown(
  markdown: string,
  fallbackTitle = 'Astra Presentation',
): ParsedPptSlide[] {
  const cleaned = markdown.replace(ASTRA_EXPORT_TAG_REGEX, '').trim();
  if (!cleaned) return [];

  // 1. Check for fenced JSON slides array if model provided one
  const jsonMatch = cleaned.match(/```json\s*([\s\S]*?)```/i);
  if (jsonMatch?.[1]) {
    try {
      const parsed = JSON.parse(jsonMatch[1]) as
        | { slides?: Array<{ title?: string; bullets?: string[]; points?: string[] }> }
        | Array<{ title?: string; bullets?: string[]; points?: string[] }>;
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.slides) ? parsed.slides : [];
      if (arr.length >= 2) {
        return arr.slice(0, 14).map((s, idx) => ({
          title: stripInlineMarkdown(String(s.title || `Slide ${idx + 1}`)).slice(0, 80),
          bullets: (Array.isArray(s.bullets) ? s.bullets : Array.isArray(s.points) ? s.points : [])
            .map((b) => stripInlineMarkdown(String(b)))
            .filter(Boolean)
            .slice(0, 6),
        }));
      }
    } catch {
      // fall through to Markdown parsing
    }
  }

  // 2. Parse Markdown headings + bullets / paragraphs
  const slides: ParsedPptSlide[] = [];
  let current: ParsedPptSlide | null = null;

  for (const rawLine of cleaned.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('```') || /^[-*_]{3,}$/.test(line)) continue;

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      const titleText = stripInlineMarkdown(headingMatch[1])
        .replace(/^slide\s*\d+\s*[:.-]\s*/i, '')
        .trim();
      if (current && current.bullets.length > 0) {
        slides.push(current);
      }
      current = { title: titleText || `Section ${slides.length + 1}`, bullets: [] };
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    const cleanText = stripInlineMarkdown(bulletMatch ? bulletMatch[1] : line);
    if (!cleanText || cleanText.length < 3) continue;

    if (!current) {
      current = { title: stripInlineMarkdown(fallbackTitle.replace(/_/g, ' ')), bullets: [] };
    }
    if (current.bullets.length < 6) {
      current.bullets.push(cleanText.slice(0, 200));
    } else {
      slides.push(current);
      current = { title: `${current.title} (Cont.)`, bullets: [cleanText.slice(0, 200)] };
    }
  }

  if (current && (current.bullets.length > 0 || slides.length === 0)) {
    slides.push(current);
  }

  return slides.slice(0, 14);
}

/**
 * Generates and downloads a watermark-free Velvet Obsidian + Metallic Gold PowerPoint `.pptx` file using `pptxgenjs` (loaded on demand),
 * embedding verified illustrations when `[ASTRA_MEDIA]` queries are present.
 */
export async function exportMarkdownToPptx(
  markdown: string,
  title = 'Presentation',
): Promise<boolean> {
  try {
    const mediaParsed = parseAstraMediaQueries(markdown);
    const cleanSource = mediaParsed.cleanContent.replace(ASTRA_EXPORT_TAG_REGEX, '').trim();
    if (cleanSource.length < 10 || isErrorReplyContent(cleanSource)) {
      return false;
    }
    const slides = parseSlidesFromMarkdown(cleanSource, title);
    if (slides.length === 0) return false;

    const illustratedImages = await fetchConceptPhotosForTopic(
      markdown,
      title,
      3,
    );

    const mod = await import('pptxgenjs');
    const PptxGenJS = mod.default;
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    pptx.title = title.replace(/_/g, ' ');

    const BG_HEX = '06070A';
    const CARD_HEX = '12151E';
    const GOLD_HEX = 'E8B84B';
    const TEXT_HEX = 'F4F1EA';
    const MUTED_HEX = '9CA3AF';

    const cleanDeckTitle =
      stripInlineMarkdown(title.replace(/_/g, ' ').replace(/\.(pptx|ppt|pdf|md)$/i, '')) ||
      'Presentation Deck';

    // Slide 1: Clean Title Cover Slide (Zero Forced Watermark)
    const cover = pptx.addSlide();
    cover.background = { color: BG_HEX };
    cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: '100%', h: 0.14, fill: { color: GOLD_HEX } });
    const coverImg = illustratedImages[0];
    cover.addText(cleanDeckTitle, {
      x: 0.85,
      y: 2.15,
      w: coverImg ? 6.8 : 11.5,
      h: 2.0,
      fontFace: 'Calibri',
      fontSize: 38,
      bold: true,
      color: TEXT_HEX,
      valign: 'top',
    });
    cover.addShape(pptx.ShapeType.rect, { x: 0.85, y: 4.35, w: 2.6, h: 0.06, fill: { color: GOLD_HEX } });
    cover.addText(`${slides.length} Structured Slides`, {
      x: 0.85,
      y: 4.65,
      w: 6.8,
      h: 0.4,
      fontFace: 'Calibri',
      fontSize: 14,
      color: MUTED_HEX,
    });
    if (coverImg?.dataUrl) {
      try {
        cover.addImage({
          data: coverImg.dataUrl,
          x: 8.05,
          y: 2.05,
          w: 4.5,
          h: 2.53,
        });
      } catch {
        // skip cover visual cleanly if invalid
      }
    }

    // Content Slides
    slides.forEach((slideData, idx) => {
      const slide = pptx.addSlide();
      slide.background = { color: BG_HEX };
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: '100%', h: 0.1, fill: { color: GOLD_HEX } });

      slide.addText(`SLIDE ${String(idx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`, {
        x: 0.8,
        y: 0.45,
        w: 4.5,
        h: 0.3,
        fontFace: 'Calibri',
        fontSize: 10,
        bold: true,
        color: GOLD_HEX,
        charSpacing: 2,
      });

      slide.addText(slideData.title, {
        x: 0.8,
        y: 0.82,
        w: 11.6,
        h: 0.78,
        fontFace: 'Calibri',
        fontSize: 26,
        bold: true,
        color: TEXT_HEX,
      });

      const slideImg =
        illustratedImages[idx] ||
        (idx === 2 && illustratedImages.length > 1 ? illustratedImages[1] : undefined);
      const hasImg = Boolean(slideImg?.dataUrl);

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.75,
        y: 1.72,
        w: hasImg ? 7.15 : 11.8,
        h: 4.95,
        fill: { color: CARD_HEX },
        line: { color: '3D3422', width: 1 },
      });

      const bulletRuns = (slideData.bullets.length > 0 ? slideData.bullets : ['Key insight summary.']).map(
        (b) => ({
          text: b,
          options: {
            bullet: { code: '25B8', color: GOLD_HEX },
            color: TEXT_HEX,
            fontSize: 16,
            fontFace: 'Calibri',
            paraSpaceAfter: 14,
          },
        }),
      );

      slide.addText(bulletRuns, {
        x: 1.05,
        y: 2.02,
        w: hasImg ? 6.6 : 11.2,
        h: 4.4,
        valign: 'top',
      });

      if (hasImg && slideImg) {
        try {
          slide.addImage({
            data: slideImg.dataUrl,
            x: 8.15,
            y: 2.0,
            w: 4.35,
            h: 2.45,
          });
          slide.addText(slideImg.caption.slice(0, 68), {
            x: 8.15,
            y: 4.55,
            w: 4.35,
            h: 0.55,
            fontFace: 'Calibri',
            fontSize: 10,
            italic: true,
            color: MUTED_HEX,
            valign: 'top',
          });
        } catch {
          // skip invalid image cleanly
        }
      }

      slide.addText(`${idx + 2}`, {
        x: 11.6,
        y: 6.95,
        w: 0.9,
        h: 0.28,
        align: 'right',
        fontFace: 'Calibri',
        fontSize: 10,
        bold: true,
        color: GOLD_HEX,
      });
    });

    const fileName = formatExportFileName(title, 'pptx');
    await pptx.writeFile({ fileName });
    return true;
  } catch {
    return false;
  }
}

/**
 * Executes a real 1-tap binary download for any parsed AstraExportSpec.
 */
export async function executeAstraExport(
  spec: AstraExportSpec,
  cleanMarkdown: string,
  preFetchedPhotos?: ConceptPhotoItem[],
): Promise<boolean> {
  if (spec.type === 'pdf') return exportMarkdownToPdf(cleanMarkdown, spec.title, preFetchedPhotos);
  if (spec.type === 'pptx') return exportMarkdownToPptx(cleanMarkdown, spec.title);
  if (spec.type === 'xlsx') return exportMarkdownToXlsx(cleanMarkdown, spec.title);
  if (spec.type === 'html') return exportMarkdownToHtmlFile(cleanMarkdown, spec.title);
  return exportMarkdownToMdFile(cleanMarkdown, spec.title);
}


