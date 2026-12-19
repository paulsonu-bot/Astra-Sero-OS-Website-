export interface ScriptTimingStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  slowSeconds: number; // ~115 wpm
  normalSeconds: number; // ~145 wpm
  fastSeconds: number; // ~175 wpm
  slowLabel: string;
  normalLabel: string;
  fastLabel: string;
}

export function formatMinutesSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function analyzeScriptSpeakingTime(text: string): ScriptTimingStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s+/g, '').length;
  const sentences = trimmed
    ? trimmed.split(/[.!?।\n]+/).map((s) => s.trim()).filter(Boolean).length
    : 0;
  const paragraphs = trimmed
    ? trimmed.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).length
    : 0;

  const slowSeconds = Math.round((words / 115) * 60);
  const normalSeconds = Math.round((words / 145) * 60);
  const fastSeconds = Math.round((words / 175) * 60);

  return {
    words,
    characters,
    charactersNoSpaces,
    sentences,
    paragraphs,
    slowSeconds,
    normalSeconds,
    fastSeconds,
    slowLabel: formatMinutesSeconds(slowSeconds),
    normalLabel: formatMinutesSeconds(normalSeconds),
    fastLabel: formatMinutesSeconds(fastSeconds),
  };
}

export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous?: boolean;
}

export interface GeneratedPasswordResult {
  password: string;
  entropyBits: number;
  strengthLabel: 'Weak' | 'Fair' | 'Strong' | 'Elite';
}

function secureRandomIndex(max: number): number {
  if (max <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / max) * max;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % max;
  }
  return Math.floor(Math.random() * max);
}

export function generateStrongPassword(opts: PasswordOptions): GeneratedPasswordResult {
  const length = Math.max(8, Math.min(64, Math.round(opts.length || 16)));
  let upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let lower = 'abcdefghijklmnopqrstuvwxyz';
  let nums = '0123456789';
  const syms = '!@#$%^&*()-_=+[]{}|;:,.?';

  if (opts.excludeAmbiguous) {
    upper = upper.replace(/[IO]/g, '');
    lower = lower.replace(/[lo]/g, '');
    nums = nums.replace(/[01]/g, '');
  }

  const pools: string[] = [];
  if (opts.uppercase) pools.push(upper);
  if (opts.lowercase) pools.push(lower);
  if (opts.numbers) pools.push(nums);
  if (opts.symbols) pools.push(syms);
  if (pools.length === 0) pools.push(lower);

  const combined = pools.join('');
  const chars: string[] = [];

  // Guarantee at least 1 char from each selected pool
  for (const pool of pools) {
    if (chars.length < length) {
      chars.push(pool[secureRandomIndex(pool.length)]);
    }
  }
  while (chars.length < length) {
    chars.push(combined[secureRandomIndex(combined.length)]);
  }

  // Fisher-Yates shuffle with cryptographic randomness
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  const entropyBits = Math.round(length * Math.log2(Math.max(2, combined.length)));
  const strengthLabel: GeneratedPasswordResult['strengthLabel'] =
    entropyBits >= 96 ? 'Elite' : entropyBits >= 68 ? 'Strong' : entropyBits >= 48 ? 'Fair' : 'Weak';

  return {
    password: chars.join(''),
    entropyBits,
    strengthLabel,
  };
}

export interface DiffEntry {
  type: 'same' | 'added' | 'removed';
  leftLine?: number;
  rightLine?: number;
  text: string;
}

export interface DiffResult {
  entries: DiffEntry[];
  added: number;
  removed: number;
  unchanged: number;
}

export function computeLineDiff(leftText: string, rightText: string): DiffResult {
  const a = leftText === '' ? [] : leftText.split(/\r?\n/);
  const b = rightText === '' ? [] : rightText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Guard against huge inputs by capping DP matrix cleanly
  if (m * n > 250_000) {
    const maxLen = Math.max(m, n);
    const entries: DiffEntry[] = [];
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        entries.push({ type: 'same', leftLine: i + 1, rightLine: i + 1, text: a[i] });
        unchanged++;
      } else {
        if (i < m) {
          entries.push({ type: 'removed', leftLine: i + 1, text: a[i] });
          removed++;
        }
        if (i < n) {
          entries.push({ type: 'added', rightLine: i + 1, text: b[i] });
          added++;
        }
      }
    }
    return { entries, added, removed, unchanged };
  }

  // Standard LCS dynamic programming table
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const entries: DiffEntry[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      entries.push({ type: 'same', leftLine: i + 1, rightLine: j + 1, text: a[i] });
      unchanged++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      entries.push({ type: 'removed', leftLine: i + 1, text: a[i] });
      removed++;
      i++;
    } else {
      entries.push({ type: 'added', rightLine: j + 1, text: b[j] });
      added++;
      j++;
    }
  }
  while (i < m) {
    entries.push({ type: 'removed', leftLine: i + 1, text: a[i] });
    removed++;
    i++;
  }
  while (j < n) {
    entries.push({ type: 'added', rightLine: j + 1, text: b[j] });
    added++;
    j++;
  }

  return { entries, added, removed, unchanged };
}

export interface ExtractedSwatch {
  hex: string;
  rgb: string;
  hsl: string;
  percentage: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsl(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function extractDominantColorsFromPixels(
  rgba: Uint8ClampedArray,
  maxColors = 6,
): ExtractedSwatch[] {
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  let total = 0;

  // Sample every 4th pixel for speed on large images
  for (let i = 0; i < rgba.length; i += 16) {
    const a = rgba[i + 3];
    if (a < 128) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const qr = Math.round(r / 24) * 24;
    const qg = Math.round(g / 24) * 24;
    const qb = Math.round(b / 24) * 24;
    const key = `${qr},${qg},${qb}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.count += 1;
    } else {
      buckets.set(key, { r, g, b, count: 1 });
    }
    total++;
  }

  if (total === 0) return [];

  const sorted = Array.from(buckets.values()).sort((x, y) => y.count - x.count);
  const picked: Array<{ r: number; g: number; b: number; count: number }> = [];

  for (const item of sorted) {
    const ar = item.r / item.count;
    const ag = item.g / item.count;
    const ab = item.b / item.count;
    const tooClose = picked.some((p) => {
      const pr = p.r / p.count;
      const pg = p.g / p.count;
      const pb = p.b / p.count;
      return Math.hypot(ar - pr, ag - pg, ab - pb) < 42;
    });
    if (!tooClose) {
      picked.push(item);
      if (picked.length >= maxColors) break;
    }
  }

  return picked.map((p) => {
    const r = Math.round(p.r / p.count);
    const g = Math.round(p.g / p.count);
    const b = Math.round(p.b / p.count);
    return {
      hex: rgbToHex(r, g, b),
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: rgbToHsl(r, g, b),
      percentage: Math.max(1, Math.round((p.count / total) * 100)),
    };
  });
}

export function pxToRem(px: number, basePx = 16): number {
  if (!Number.isFinite(px) || !Number.isFinite(basePx) || basePx <= 0) return 0;
  return Number((px / basePx).toFixed(4));
}

export function remToPx(rem: number, basePx = 16): number {
  if (!Number.isFinite(rem) || !Number.isFinite(basePx) || basePx <= 0) return 0;
  return Number((rem * basePx).toFixed(2));
}

export function calculateAspectHeight(width: number, ratioW: number, ratioH: number): number {
  if (!Number.isFinite(width) || ratioW <= 0 || ratioH <= 0) return 0;
  return Math.round((width * ratioH) / ratioW);
}

export function convertStorageSize(
  value: number,
  fromUnit: 'KB' | 'MB' | 'GB' | 'TB',
): Record<'KB' | 'MB' | 'GB' | 'TB', number> {
  const safe = Number.isFinite(value) && value >= 0 ? value : 0;
  const factors: Record<'KB' | 'MB' | 'GB' | 'TB', number> = {
    KB: 1,
    MB: 1024,
    GB: 1024 * 1024,
    TB: 1024 * 1024 * 1024,
  };
  const inKb = safe * factors[fromUnit];
  return {
    KB: Number((inKb / factors.KB).toFixed(2)),
    MB: Number((inKb / factors.MB).toFixed(4)),
    GB: Number((inKb / factors.GB).toFixed(6)),
    TB: Number((inKb / factors.TB).toFixed(8)),
  };
}

export function framesToTimecode(totalFrames: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps || 30));
  const safeFrames = Math.max(0, Math.round(totalFrames || 0));
  const frames = safeFrames % safeFps;
  const totalSec = Math.floor(safeFrames / safeFps);
  const secs = totalSec % 60;
  const mins = Math.floor(totalSec / 60) % 60;
  const hrs = Math.floor(totalSec / 3600);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function timecodeToFrames(timecode: string, fps: number): number {
  const safeFps = Math.max(1, Math.round(fps || 30));
  const parts = timecode
    .trim()
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  const [h, m, s, f] = parts;
  return ((h * 3600 + m * 60 + s) * safeFps) + Math.min(safeFps - 1, f);
}
