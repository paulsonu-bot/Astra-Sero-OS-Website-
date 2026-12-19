import type { SparkLedger, WaitlistRecord } from './types';

export const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
export const GUEST_FREE_SPARKS = 3;

export interface SparkShieldStatus {
  used: number;
  remaining: number;
  limit: number;
  resetInMs: number;
  resetLabel: string;
  isDepleted: boolean;
}

export function pruneSparkLedger(ledger: SparkLedger, now = Date.now()): SparkLedger {
  const cutoff = now - SIX_HOURS_MS;
  return {
    timestamps: ledger.timestamps.filter((t) => typeof t === 'number' && t > cutoff).sort((a, b) => a - b),
  };
}

export function formatResetCountdown(ms: number): string {
  if (ms <= 0) return 'Ready now';
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

export function getSparkShieldStatus(
  ledger: SparkLedger,
  limit = 30,
  now = Date.now(),
): SparkShieldStatus {
  const safeLimit = Math.max(1, Math.min(500, Math.round(limit)));
  const cleaned = pruneSparkLedger(ledger, now);
  const used = cleaned.timestamps.length;
  const remaining = Math.max(0, safeLimit - used);
  const oldest = cleaned.timestamps[0];
  const resetInMs = oldest ? Math.max(0, oldest + SIX_HOURS_MS - now) : 0;

  return {
    used,
    remaining,
    limit: safeLimit,
    resetInMs,
    resetLabel: oldest ? `Resets in ${formatResetCountdown(resetInMs)}` : 'Full 6h window ready',
    isDepleted: remaining <= 0,
  };
}

export function recordSparkUsage(ledger: SparkLedger, now = Date.now()): SparkLedger {
  const cleaned = pruneSparkLedger(ledger, now);
  return {
    timestamps: [...cleaned.timestamps, now],
  };
}

export function resolveSparkConsumption(
  prevRemaining: number,
  serverRemaining?: number | null,
  limit = GUEST_FREE_SPARKS,
): number {
  const safeLimit = Math.max(1, Math.round(limit));
  const localRemaining = Math.max(0, Math.min(safeLimit, Math.round(prevRemaining) - 1));
  if (typeof serverRemaining === 'number' && Number.isFinite(serverRemaining)) {
    const safeServer = Math.max(0, Math.min(safeLimit, Math.round(serverRemaining)));
    return Math.min(localRemaining, safeServer);
  }
  return localRemaining;
}

export const consumeSpark = resolveSparkConsumption;

export function resolveRestoredGuestSparks(
  persistedRemaining: number,
  serverRemaining?: number | null,
  limit = GUEST_FREE_SPARKS,
): number {
  const safeLimit = Math.max(1, Math.round(limit));
  const safePersisted = Math.max(0, Math.min(safeLimit, Math.round(persistedRemaining)));
  if (typeof serverRemaining === 'number' && Number.isFinite(serverRemaining)) {
    const safeServer = Math.max(0, Math.min(safeLimit, Math.round(serverRemaining)));
    return Math.min(safePersisted, safeServer);
  }
  return safePersisted;
}

export function generateReferralCode(seed: string): string {
  const normalized = (seed || 'creator@astrasero.os').trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  let n = hash >>> 0;
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length) || ((hash >>> (i * 5)) + i * 7);
  }
  return `ASTRA-${suffix}`;
}

export interface LocalPromptSpec {
  goal: string;
  tone: string;
  audience: string;
  format: string;
  topic: string;
  language?: string;
}

export function assembleLocalPrompt(spec: LocalPromptSpec): string {
  const cleanTopic = spec.topic.trim() || '[Insert your exact topic, link, or context here]';
  const langLine =
    spec.language && spec.language !== 'Mirror User Language'
      ? `\n- Output Language: Write naturally in ${spec.language}.`
      : '';

  return [
    `Act as a world-class specialist focused on: ${spec.goal}.`,
    '',
    `### Objective`,
    `${cleanTopic}`,
    '',
    `### Calibration`,
    `- Tone & Voice: ${spec.tone}`,
    `- Target Audience: ${spec.audience}`,
    `- Deliverable Format: ${spec.format}${langLine}`,
    '',
    `### Execution Rules`,
    `1. Lead immediately with high-signal insights — zero filler or generic preambles.`,
    `2. Use crisp Markdown structure (headings, scannable bullets, and concrete examples).`,
    `3. End with 3 immediate next steps the reader can execute today.`,
  ].join('\n');
}

export interface NeuralTwinProfile {
  sampleCount: number;
  avgWordsPerLine: number;
  rhythmLabel: string;
  usesHinglish: boolean;
  usesBullets: boolean;
}

export function analyzeNeuralTwinSamples(raw: string): NeuralTwinProfile {
  const lines = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 8);

  if (lines.length === 0) {
    return {
      sampleCount: 0,
      avgWordsPerLine: 0,
      rhythmLabel: 'Awaiting samples',
      usesHinglish: false,
      usesBullets: false,
    };
  }

  const totalWords = lines.reduce((acc, l) => acc + l.split(/\s+/).length, 0);
  const avgWordsPerLine = Math.round(totalWords / lines.length);
  const usesHinglish = /\b(bhai|yaar|karo|hai|nahi|kya|bilkul|samajh|dekho|bohot|chalo)\b/i.test(raw);
  const usesBullets = /(^|\n)\s*([-*•]|\d+\.)\s+/m.test(raw);
  const rhythmLabel =
    avgWordsPerLine <= 12
      ? 'Punchy & Direct'
      : avgWordsPerLine <= 24
        ? 'Balanced Editorial'
        : 'Deep Narrative';

  return {
    sampleCount: lines.length,
    avgWordsPerLine,
    rhythmLabel,
    usesHinglish,
    usesBullets,
  };
}

export function buildNeuralTwinDirective(enabled: boolean, samples: string): string {
  const clean = samples.trim();
  if (!enabled || clean.length < 15) return '';
  const profile = analyzeNeuralTwinSamples(clean);
  return [
    'NEURAL TWIN STYLE CLONER ACTIVE: Mirror the user’s authentic voice, cadence, sentence length, vocabulary, and formatting habits shown in the writing samples below.',
    `Detected rhythm: ${profile.rhythmLabel} (~${profile.avgWordsPerLine} words/line)${profile.usesHinglish ? ', comfortable with natural Hinglish inflection' : ''}.`,
    `USER WRITING SAMPLES:\n"""\n${clean.slice(0, 1800)}\n"""`,
  ].join('\n');
}

export function sanitizeCsvCell(value: string): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildWaitlistCsv(records: WaitlistRecord[]): string {
  const header = 'ID,Name,Email,Target,Timestamp';
  const rows = records.map((r) =>
    [
      sanitizeCsvCell(r.id),
      sanitizeCsvCell(r.name),
      sanitizeCsvCell(r.email),
      sanitizeCsvCell(r.targetLabel || r.targetId),
      sanitizeCsvCell(new Date(r.createdAt).toISOString()),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}
