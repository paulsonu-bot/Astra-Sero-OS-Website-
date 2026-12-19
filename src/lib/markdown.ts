import type { ChecklistEntry, ChatThread } from './types';

export type ContentBlock =
  | { type: 'code'; language: string; content: string; isPromptBlock: boolean }
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'paragraph'; text: string };

export function parseMessageBlocks(markdown: string): ContentBlock[] {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const blocks: ContentBlock[] = [];
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      const proseChunk = normalized.slice(lastIndex, match.index);
      blocks.push(...parseProseChunk(proseChunk));
    }
    const lang = (match[1] || 'text').trim().toLowerCase();
    const codeBody = match[2].replace(/\n$/, '');
    const isPromptBlock = lang === 'prompt' || lang === 'template' || lang === 'script';
    blocks.push({
      type: 'code',
      language: lang || 'code',
      content: codeBody,
      isPromptBlock,
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < normalized.length) {
    blocks.push(...parseProseChunk(normalized.slice(lastIndex)));
  }

  return blocks;
}

function parseProseChunk(chunk: string): ContentBlock[] {
  const out: ContentBlock[] = [];
  const lines = chunk.split('\n');
  let paragraphLines: string[] = [];
  let listItems: string[] = [];
  let listOrdered = false;

  const flushParagraph = () => {
    const text = paragraphLines.join('\n').trim();
    if (text) out.push({ type: 'paragraph', text });
    paragraphLines = [];
  };

  const flushList = () => {
    if (listItems.length > 0) {
      out.push({ type: 'list', ordered: listOrdered, items: [...listItems] });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      out.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2].trim(),
      });
      continue;
    }

    const unorderedMatch = line.match(/^[-*•]\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (unorderedMatch) {
      flushParagraph();
      if (listItems.length > 0 && listOrdered) flushList();
      listOrdered = false;
      listItems.push(unorderedMatch[1].trim());
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      if (listItems.length > 0 && !listOrdered) flushList();
      listOrdered = true;
      listItems.push(orderedMatch[1].trim());
      continue;
    }

    flushList();
    paragraphLines.push(rawLine);
  }

  flushParagraph();
  flushList();
  return out;
}

export function extractChecklistFromText(text: string): ChecklistEntry[] {
  const lines = text
    .replace(/```[\s\S]*?```/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const items: string[] = [];
  for (const line of lines) {
    const bullet = line.match(/^(?:[-*•]|\d+\.)\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (bullet && bullet[1].trim().length > 2) {
      items.push(bullet[1].replace(/\*\*/g, '').trim());
    }
  }

  if (items.length === 0) {
    const sentences = text
      .replace(/```[\s\S]*?```/g, '')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.replace(/[#*`]/g, '').trim())
      .filter((s) => s.length > 10)
      .slice(0, 6);
    items.push(...sentences);
  }

  return items.slice(0, 12).map((item, idx) => ({
    id: `chk-${Date.now()}-${idx}`,
    text: item,
    done: false,
  }));
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportThreadAsMarkdown(thread: ChatThread): string {
  const header = `# ${thread.title}\n\n_Exported from Astra Sero OS — Neural Intelligence_\n\n---\n\n`;
  const body = thread.messages
    .map((m) => {
      const speaker = m.role === 'user' ? 'User' : `Astra Sero (${m.modelName || 'Neural Intelligence'})`;
      return `### ${speaker}\n\n${m.content}`;
    })
    .join('\n\n---\n\n');
  return header + body;
}

export function exportThreadAsHtml(thread: ChatThread): string {
  const items = thread.messages
    .map((m) => {
      const label =
        m.role === 'user' ? 'User' : `Astra Sero · ${m.modelName || 'Neural Intelligence'}`;
      return `<section class="msg ${m.role}"><h3>${escapeHtml(label)}</h3><pre>${escapeHtml(m.content)}</pre></section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(thread.title)} — Astra Sero OS</title>
  <style>
    body { background: #06070A; color: #F4F5F8; font-family: Inter, system-ui, sans-serif; max-width: 820px; margin: 40px auto; padding: 0 24px; line-height: 1.6; }
    h1 { font-family: 'Space Grotesk', sans-serif; color: #E8B84B; margin-bottom: 4px; }
    .meta { color: #9BA3B4; font-size: 13px; margin-bottom: 32px; }
    .msg { background: rgba(20,22,29,0.85); border: 1px solid rgba(212,175,122,0.22); border-radius: 18px; padding: 20px; margin-bottom: 18px; }
    .msg h3 { margin: 0 0 10px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.12em; color: #D4AF7A; }
    .msg pre { white-space: pre-wrap; font-family: inherit; margin: 0; }
  </style>
</head>
<body>
  <h1>${escapeHtml(thread.title)}</h1>
  <div class="meta">Exported from Astra Sero OS · Neural Intelligence</div>
  ${items}
</body>
</html>`;
}

/**
 * Exports a conversation or structured text into an interactive keyboard-navigable HTML Slide Deck.
 */
export function exportThreadAsSlideDeckHtml(thread: ChatThread): string {
  const slides: Array<{ kicker: string; heading: string; body: string }> = [
    {
      kicker: 'ASTRA SERO OS · NEURAL INTELLIGENCE DECK',
      heading: thread.title,
      body: `Generated presentation deck containing ${thread.messages.length} session insights.`,
    },
  ];

  thread.messages.forEach((m, idx) => {
    const cleanBody = m.content.replace(/[*#`]/g, '').trim();
    const parts = cleanBody.split(/\n\n+/).filter(Boolean);
    slides.push({
      kicker: m.role === 'user' ? `PROMPT ${idx + 1}` : `NEURAL INTELLIGENCE · ${m.modelName || 'ASTRA SERO'}`,
      heading: parts[0]?.slice(0, 90) || `Insight ${idx + 1}`,
      body: parts.slice(1).join('\n\n') || cleanBody,
    });
  });

  const slideMarkup = slides
    .map(
      (s, i) => `
      <section class="slide ${i === 0 ? 'active' : ''}" data-index="${i}">
        <div class="kicker">${escapeHtml(s.kicker)}</div>
        <h1>${escapeHtml(s.heading)}</h1>
        <div class="body">${escapeHtml(s.body)}</div>
        <div class="footer">Slide ${i + 1} / ${slides.length} · Use ← / → Arrow Keys</div>
      </section>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(thread.title)} — Astra Sero Slides</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #06070A; color: #F4F5F8; font-family: Inter, system-ui, sans-serif; height: 100vh; display: grid; place-items: center; overflow: hidden; }
    .slide { display: none; width: min(980px, 92vw); min-height: 72vh; padding: 48px 56px; border-radius: 26px; background: radial-gradient(circle at 18% 15%, rgba(232,184,75,0.14), transparent 55%), rgba(20,22,29,0.88); border: 1px solid rgba(212,175,122,0.3); flex-direction: column; justify-content: space-between; }
    .slide.active { display: flex; }
    .kicker { font-family: ui-monospace, monospace; font-size: 12px; letter-spacing: 0.24em; color: #E8B84B; }
    h1 { font-size: clamp(26px, 3.6vw, 44px); margin: 18px 0; line-height: 1.18; }
    .body { font-size: 17px; line-height: 1.7; color: #D4DCEB; white-space: pre-wrap; max-height: 44vh; overflow-y: auto; }
    .footer { margin-top: 24px; font-family: ui-monospace, monospace; font-size: 12px; color: #8D96AA; display: flex; justify-content: space-between; }
    .nav { position: fixed; bottom: 20px; display: flex; gap: 12px; }
    button { background: linear-gradient(135deg, #F0C866, #C6922B); color: #090A0D; border: 0; padding: 10px 18px; border-radius: 12px; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  ${slideMarkup}
  <div class="nav">
    <button onclick="step(-1)">← Previous</button>
    <button onclick="step(1)">Next →</button>
  </div>
  <script>
    const slides = [...document.querySelectorAll('.slide')];
    let cur = 0;
    function show(n) {
      slides[cur].classList.remove('active');
      cur = (n + slides.length) % slides.length;
      slides[cur].classList.add('active');
    }
    function step(d) { show(cur + d); }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
  </script>
</body>
</html>`;
}

/**
 * Exports a conversation or structured records as Excel-compatible UTF-8 CSV.
 */
export function exportThreadAsCsv(thread: ChatThread): string {
  const escCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const rows: string[] = ['Index,Speaker,Model,Timestamp,Content'];
  thread.messages.forEach((m, idx) => {
    rows.push(
      [
        String(idx + 1),
        escCsv(m.role === 'user' ? 'User' : 'Astra Sero NI'),
        escCsv(m.modelName || 'Neural Intelligence'),
        escCsv(new Date(m.createdAt).toISOString()),
        escCsv(m.content),
      ].join(','),
    );
  });
  return '\uFEFF' + rows.join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Formats an NI Chat response cleanly for native Web Share API or clipboard sharing,
 * stripping raw markdown emphasis markers and appending the official Astra Sero OS credit.
 */
export function formatAstraShareText(rawContent: string, title?: string): string {
  const cleaned = rawContent
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const header = title && title.trim() ? `${title.trim()}\n\n` : '';
  return `${header}${cleaned}\n\n— Generated via Astra Sero OS`;
}

function repairLineOrCellBold(unit: string): string {
  // 1. Normalize glued openers followed by spaces/text (e.g. "Approximately** 15 million**")
  let out = unit.replace(
    /([A-Za-z0-9\u00C0-\u024F\u0900-\u097F])\*\*[ \t]*([^*\n]+?)[ \t]*\*\*/g,
    '$1 **$2**',
  );

  // 2. Trim accidental inner whitespace inside ** ... ** pairs so "** Ceres**" becomes "**Ceres**"
  out = out.replace(/\*\*[ \t]*([^*\n]+?)[ \t]*\*\*/g, (_m, inner: string) => {
    const trimmed = inner.trim();
    return trimmed ? `**${trimmed}**` : '';
  });

  // 3. Remove genuinely standalone whitespace-only ** tokens (surrounded by spaces or line edges)
  out = out.replace(/(^|[ \t])\*\*(?=[ \t]|$)/g, '$1');

  // Ensure CommonMark right-flanking works when punctuation inside bold touches adjacent text (e.g. **Kuiper Belt:**An)
  out = out.replace(
    /\*\*([^*\n]*?[:.,)!?;])\*\*(?=[A-Za-z0-9\u00C0-\u024F\u0900-\u097F])/g,
    '**$1** ',
  );
  // Ensure closing ** followed directly by alphanumeric gets clean spacing
  out = out.replace(
    /\*\*([^*\n]+?)\*\*(?=[A-Za-z0-9])/g,
    '**$1** ',
  );

  // If the line/cell has an odd number of ** tokens, repair unclosed colon lead-ins or strip orphan **
  const countBoldTokens = (s: string) => (s.match(/\*\*/g) || []).length;
  if (countBoldTokens(out) % 2 === 1) {
    // Pattern: "- **Title: rest of line" -> "- **Title:** rest of line"
    const colonLead = out.match(/^(\s*(?:[-*•]|\d+[.)])?\s*)\*\*([^*\n:]{2,48}):\s+(.+)$/);
    if (colonLead && !colonLead[3].includes('**')) {
      out = `${colonLead[1]}**${colonLead[2].trim()}:** ${colonLead[3]}`;
    }
  }
  if (countBoldTokens(out) % 2 === 1) {
    const firstIdx = out.indexOf('**');
    const lastIdx = out.lastIndexOf('**');
    if (firstIdx !== -1 && firstIdx === lastIdx) {
      out = out.slice(0, lastIdx) + out.slice(lastIdx + 2);
    } else if (lastIdx !== -1) {
      out = out.slice(0, lastIdx) + out.slice(lastIdx + 2);
    }
  }
  return out;
}

/**
 * Normalizes Markdown **bold** spans across paragraphs, bullet lists, and pipe tables
 * outside fenced and inline code blocks so CommonMark never leaks raw ** asterisks.
 */
export function normalizeMarkdownBold(markdown: string): string {
  if (!markdown || !markdown.includes('**')) return markdown;
  return markdown
    .split(/(```[\s\S]*?```)/g)
    .map((segment, idx) => {
      if (idx % 2 === 1) return segment;
      const inlineTokens: string[] = [];
      const protectedSegment = segment.replace(/`[^`\n]+`/g, (match) => {
        const token = `\u0000CODE_${inlineTokens.length}\u0000`;
        inlineTokens.push(match);
        return token;
      });

      const repaired = protectedSegment
        .split('\n')
        .map((line) => {
          if (line.includes('|') && line.trim().startsWith('|')) {
            return line
              .split('|')
              .map((cell) => repairLineOrCellBold(cell))
              .join('|');
          }
          return repairLineOrCellBold(line);
        })
        .join('\n');

      return repaired.replace(/\u0000CODE_(\d+)\u0000/g, (_m, i) => inlineTokens[Number(i)] ?? '');
    })
    .join('');
}


