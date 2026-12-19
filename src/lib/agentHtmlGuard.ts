export interface HtmlQualityInspection {
  lineCount: number;
  scriptLineCount: number;
  hasScriptLogic: boolean;
  hasTodoStub: boolean;
  needsExpansion: boolean;
  reasons: string[];
}

const TAILWIND_CDN_SCRIPT = '<script src="https://cdn.tailwindcss.com"></script>';
const LUCIDE_CDN_SCRIPT = '<script src="https://unpkg.com/lucide@latest"></script>';
const FONTS_LINK_TAG =
  '<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap" rel="stylesheet" />';
const FONT_BASE_STYLE =
  '<style>body{font-family:"Inter","Noto Sans Devanagari",system-ui,-apple-system,sans-serif;}</style>';

/**
 * Ensures any extracted single-file HTML micro-app has Tailwind CSS CDN,
 * Lucide Icons UMD, Inter + Noto Sans Devanagari Google Fonts, and safe Lucide boot.
 */
export function ensureCompleteHtmlDocument(rawHtml: string): string {
  let html = String(rawHtml || '').trim();
  if (!html) return '';

  if (!/<html[\s>]/i.test(html)) {
    html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Interactive Micro-App</title>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen antialiased">
${html}
</body>
</html>`;
  } else if (!/<!doctype html>/i.test(html)) {
    html = `<!doctype html>\n${html}`;
  }

  // Ensure <head> exists
  if (!/<head[\s>]/i.test(html)) {
    html = html.replace(/<html([^>]*)>/i, '<html$1>\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n</head>');
  }

  const headInjections: string[] = [];
  if (!/fonts\.googleapis\.com[\s\S]*Noto\+Sans\+Devanagari/i.test(html)) {
    headInjections.push(FONTS_LINK_TAG);
    headInjections.push(FONT_BASE_STYLE);
  }
  if (!/cdn\.tailwindcss\.com/i.test(html)) {
    headInjections.push(TAILWIND_CDN_SCRIPT);
  }
  if (!/lucide/i.test(html)) {
    headInjections.push(LUCIDE_CDN_SCRIPT);
  }

  if (headInjections.length > 0) {
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `  ${headInjections.join('\n  ')}\n</head>`);
    } else {
      html = html.replace(/<head([^>]*)>/i, `<head$1>\n  ${headInjections.join('\n  ')}`);
    }
  }

  // Ensure Lucide icons initialize when data-lucide attributes exist
  if (/data-lucide=/i.test(html) && !/lucide\.createIcons/i.test(html)) {
    const bootScript =
      '<script>window.addEventListener("DOMContentLoaded",function(){if(window.lucide&&typeof window.lucide.createIcons==="function"){window.lucide.createIcons();}});</script>';
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `  ${bootScript}\n</body>`);
    } else {
      html = `${html}\n${bootScript}`;
    }
  }

  return html;
}

/**
 * Extracts a fenced ```html ... ``` or standalone HTML artifact and auto-injects CDN dependencies.
 */
export function extractHtmlArtifact(raw: string): string | null {
  const input = String(raw || '');
  const fencedMatches = Array.from(input.matchAll(/```(?:html)?\s*([\s\S]*?)```/gi))
    .map((m) => (m[1] || '').trim())
    .filter((block) => /<!doctype html|<html[\s>]|<body[\s>]|<div[\s>]|<main[\s>]|<section[\s>]/i.test(block));

  let candidate = '';
  if (fencedMatches.length > 0) {
    // Prefer the longest HTML block
    candidate = fencedMatches.sort((a, b) => b.length - a.length)[0];
  } else if (/<!doctype html|<html[\s>]|<body[\s>]/i.test(input)) {
    const docStart = input.search(/<!doctype html|<html[\s>]/i);
    candidate = (docStart >= 0 ? input.slice(docStart) : input).trim();
  }

  if (!candidate) return null;
  if (!/<!doctype html|<html[\s>]|<body[\s>]|<div[\s>]|<main[\s>]|<section[\s>]/i.test(candidate)) {
    return null;
  }

  return ensureCompleteHtmlDocument(candidate);
}

/**
 * Evaluates whether generated HTML satisfies the Agent Mode richness bar (>= 180 lines,
 * genuine interactive <script> logic, and zero // TODO placeholders).
 */
export function inspectHtmlQuality(html: string | null): HtmlQualityInspection {
  if (!html || !html.trim()) {
    return {
      lineCount: 0,
      scriptLineCount: 0,
      hasScriptLogic: false,
      hasTodoStub: false,
      needsExpansion: true,
      reasons: ['Missing runnable HTML artifact.'],
    };
  }

  const normalized = html.trim();
  const lineCount = normalized.split(/\r?\n/).length;

  // Gather inline <script> blocks (excluding external CDN src tags)
  const scriptBlocks = Array.from(
    normalized.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi),
  ).map((m) => (m[1] || '').trim());

  const combinedScript = scriptBlocks.join('\n').trim();
  const scriptLineCount = combinedScript
    ? combinedScript.split(/\r?\n/).filter((l) => l.trim().length > 0).length
    : 0;

  const hasInteractiveHooks =
    /addEventListener|getElementById|querySelector|localStorage|\bfunction\b|=>|onclick=|oninput=|onchange=/i.test(
      combinedScript,
    ) || /\b(?:onclick|oninput|onchange|onsubmit)=/i.test(normalized);

  const hasScriptLogic = scriptLineCount >= 12 && hasInteractiveHooks;
  const hasTodoStub = /\/\/\s*TODO\b|\/\*\s*TODO\b|placeholder implementation/i.test(normalized);

  const reasons: string[] = [];
  if (lineCount < 180) {
    reasons.push(`HTML is only ${lineCount} lines (requires >= 180 lines of complete UI + logic)`);
  }
  if (!hasScriptLogic) {
    reasons.push('Missing substantive interactive <script> state & event-handler logic');
  }
  if (hasTodoStub) {
    reasons.push('Contains unfinished TODO placeholder comments');
  }

  return {
    lineCount,
    scriptLineCount,
    hasScriptLogic,
    hasTodoStub,
    needsExpansion: reasons.length > 0,
    reasons,
  };
}
