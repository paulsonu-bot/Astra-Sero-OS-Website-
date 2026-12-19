import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, HarmBlockThreshold, HarmCategory, ThinkingLevel, Type } from '@google/genai';
import { getApp as getAdminApp, getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import { PDFParse } from 'pdf-parse';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStaticPath from 'ffmpeg-static';
import {
  ASTRA_VAULT_ROOT_FOLDER_ID,
  filterVaultAssets,
  getAstraVaultIndex,
  matchVaultAssetsForTopic,
  resolveDriveApiKey,
} from './server/astraVault';
import { checkPhotoPromptSafety, PHOTO_SAFETY_POLICY_MESSAGE } from './src/lib/photoSafety';
import { extractHtmlArtifact, inspectHtmlQuality } from './src/lib/agentHtmlGuard';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const SERVER_START_TIME = Date.now();
const AUTH_SECRET =
  process.env.SESSION_SECRET ||
  process.env.ASTRA_SESSION_SECRET ||
  crypto
    .createHash('sha256')
    .update((process.env.GEMINI_API_KEY || 'astra-sero-os-static-salt') + '::astra-session-v1')
    .digest('hex');

const THIRTY_DAYS_SEC = 30 * 24 * 60 * 60;
const THIRTY_DAYS_MS = THIRTY_DAYS_SEC * 1000;
const JWT_HEADER_B64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');

const SESSION_COOKIE_NAME = 'astra_session';
const GUEST_COOKIE_NAME = 'astra_guest';
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const GUEST_LIMIT = 3;
const DUMMY_SCRYPT_SALT = '0123456789abcdef0123456789abcdef';
const STRICT_ADMIN_EMAIL = 'paulsonu063@gmail.com';

function resolveRoleForEmail(email: string): 'ADMIN' | 'MEMBER' {
  return email.trim().toLowerCase() === STRICT_ADMIN_EMAIL ? 'ADMIN' : 'MEMBER';
}

function getFirebaseProjectId(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    if (
      typeof parsed.projectId === 'string' &&
      parsed.projectId.trim().length > 0 &&
      !parsed.projectId.includes('remixed')
    ) {
      return parsed.projectId.trim();
    }
    return null;
  } catch {
    return null;
  }
}

function getFirebaseVerifierAuth() {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  const app = getAdminApps().length ? getAdminApp() : initializeAdminApp({ projectId });
  return getFirebaseAdminAuth(app);
}

interface GovernanceConfig {
  freeSparkLimit: number;
  proPriceInr: number;
  ultraPriceInr: number;
}

interface WaitlistRecord {
  id: string;
  email: string;
  name: string;
  targetId: string;
  targetLabel: string;
  createdAt: number;
}

interface StoredUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordSalt: string;
  passwordHash: string;
  provider: 'password' | 'google';
  googleUid?: string;
  role: 'ADMIN' | 'MEMBER';
  referralCode: string;
  createdAt: number;
  updatedAt: number;
}

interface ServerStore {
  governance: GovernanceConfig;
  waitlist: WaitlistRecord[];
  users: StoredUserRecord[];
  guestUsage: Record<string, number>;
}

const DATA_DIR = path.resolve(process.cwd(), '.astra-data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const DEFAULT_STORE: ServerStore = {
  governance: {
    freeSparkLimit: 30,
    proPriceInr: 199,
    ultraPriceInr: 499,
  },
  waitlist: [],
  users: [],
  guestUsage: {},
};

function readStore(): ServerStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return {
        governance: { ...DEFAULT_STORE.governance },
        waitlist: [],
        users: [],
        guestUsage: {},
      };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    return {
      governance: {
        ...DEFAULT_STORE.governance,
        ...(parsed.governance ?? {}),
      },
      waitlist: Array.isArray(parsed.waitlist) ? parsed.waitlist : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
      guestUsage:
        parsed.guestUsage && typeof parsed.guestUsage === 'object' && !Array.isArray(parsed.guestUsage)
          ? (parsed.guestUsage as Record<string, number>)
          : {},
    };
  } catch {
    return {
      governance: { ...DEFAULT_STORE.governance },
      waitlist: [],
      users: [],
      guestUsage: {},
    };
  }
}

function writeStore(store: ServerStore): void {
  try {
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist Astra store:', err);
  }
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    if (!salt || !expectedHash) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function runDummyScrypt(password: string): void {
  try {
    crypto.scryptSync(password.slice(0, 128), DUMMY_SCRYPT_SALT, 64);
  } catch {
    // ignore
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function appendSetCookie(res: Response, cookieValue: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieValue]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing.map(String), cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  }
}

function setSessionCookie(res: Response, token: string): void {
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${THIRTY_DAYS_SEC}`,
  );
}

function clearSessionCookie(res: Response): void {
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`,
  );
}

function signGuestId(guestId: string): string {
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(`guest:${guestId}`).digest('base64url');
  return `${guestId}.${sig}`;
}

function verifyGuestCookie(raw: string | undefined): string | null {
  if (!raw) return null;
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const guestId = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!guestId || !sig || guestId.length > 64) return null;
  const expected = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`guest:${guestId}`)
    .digest('base64url');
  return timingSafeMatch(sig, expected) ? guestId : null;
}

function getOrIssueGuestKey(req: Request, res?: Response): string {
  const cookies = parseCookies(req.headers.cookie);
  const verifiedCookieId = verifyGuestCookie(cookies[GUEST_COOKIE_NAME]);
  if (verifiedCookieId) return `guest:${verifiedCookieId}`;

  const rawClient = String(req.headers['x-astra-client-id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const ipHash = crypto
    .createHash('sha256')
    .update(`${req.ip || 'anon'}:${String(req.headers['user-agent'] || '').slice(0, 80)}`)
    .digest('hex')
    .slice(0, 16);

  if (res) {
    const newGuestId = `g_${crypto.randomBytes(12).toString('hex')}`;
    const signed = signGuestId(newGuestId);
    appendSetCookie(
      res,
      `${GUEST_COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=2592000`,
    );
    // Preserve any prior usage associated with the fallback fingerprint so clearing cookies doesn't trivially reset
    const fallbackKey = rawClient ? `client:${rawClient}:${ipHash}` : `ip:${ipHash}`;
    const store = readStore();
    const prior = store.guestUsage[fallbackKey] ?? 0;
    if (prior > 0) {
      store.guestUsage[`guest:${newGuestId}`] = prior;
      writeStore(store);
    }
    return `guest:${newGuestId}`;
  }

  return rawClient ? `client:${rawClient}:${ipHash}` : `ip:${ipHash}`;
}

function getGuestSparksUsed(req: Request): number {
  const store = readStore();
  const cookies = parseCookies(req.headers.cookie);
  const verifiedCookieId = verifyGuestCookie(cookies[GUEST_COOKIE_NAME]);
  const rawClient = String(req.headers['x-astra-client-id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const ipHash = crypto
    .createHash('sha256')
    .update(`${req.ip || 'anon'}:${String(req.headers['user-agent'] || '').slice(0, 80)}`)
    .digest('hex')
    .slice(0, 16);
  const fallbackKey = rawClient ? `client:${rawClient}:${ipHash}` : `ip:${ipHash}`;

  const byCookie = verifiedCookieId ? (store.guestUsage[`guest:${verifiedCookieId}`] ?? 0) : 0;
  const byFallback = store.guestUsage[fallbackKey] ?? 0;
  return Math.max(byCookie, byFallback);
}

// Rolling 6-hour server-side Spark Shield ledger keyed by verified user email
const serverSparkBuckets = new Map<string, number[]>();

function checkAndConsumeServerSpark(
  req: Request,
  res: Response,
  isGuestRequested: boolean,
): { allowed: boolean; authRequired?: boolean; remaining: number; limit: number; resetInMs: number } {
  const tokenPayload = getTokenFromRequest(req);
  if (tokenPayload) {
    if (tokenPayload.actualRole === 'ADMIN') {
      return { allowed: true, remaining: 999, limit: 999, resetInMs: 0 };
    }

    const store = readStore();
    const limit = Math.max(1, Math.min(500, store.governance.freeSparkLimit));
    const now = Date.now();
    const cutoff = now - SIX_HOURS_MS;
    const key = `user:${tokenPayload.email}`;
    const existing = (serverSparkBuckets.get(key) ?? []).filter((t) => t > cutoff);

    if (existing.length >= limit) {
      const oldest = existing[0] ?? now;
      return {
        allowed: false,
        remaining: 0,
        limit,
        resetInMs: Math.max(0, oldest + SIX_HOURS_MS - now),
      };
    }

    existing.push(now);
    serverSparkBuckets.set(key, existing);
    const oldest = existing[0] ?? now;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.length),
      limit,
      resetInMs: Math.max(0, oldest + SIX_HOURS_MS - now),
    };
  }

  // No verified session: ONLY allow explicit bounded Guest Try Mode (strictly capped at 3 prompts)
  if (!isGuestRequested) {
    return { allowed: false, authRequired: true, remaining: 0, limit: 0, resetInMs: 0 };
  }

  const guestKey = getOrIssueGuestKey(req, res);
  const used = getGuestSparksUsed(req);
  if (used >= GUEST_LIMIT) {
    return { allowed: false, remaining: 0, limit: GUEST_LIMIT, resetInMs: SIX_HOURS_MS };
  }

  const store = readStore();
  const nextUsed = used + 1;
  store.guestUsage[guestKey] = nextUsed;
  const rawClient = String(req.headers['x-astra-client-id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const ipHash = crypto
    .createHash('sha256')
    .update(`${req.ip || 'anon'}:${String(req.headers['user-agent'] || '').slice(0, 80)}`)
    .digest('hex')
    .slice(0, 16);
  const fallbackKey = rawClient ? `client:${rawClient}:${ipHash}` : `ip:${ipHash}`;
  store.guestUsage[fallbackKey] = Math.max(store.guestUsage[fallbackKey] ?? 0, nextUsed);
  writeStore(store);

  return {
    allowed: true,
    remaining: Math.max(0, GUEST_LIMIT - nextUsed),
    limit: GUEST_LIMIT,
    resetInMs: 0,
  };
}

function requireAuthOrActiveGuest(req: Request, res: Response, next: NextFunction) {
  const tokenPayload = getTokenFromRequest(req);
  if (tokenPayload) return next();

  const isGuestRequested = Boolean(req.body?.isGuest) || req.query?.isGuest === '1';
  if (isGuestRequested && getGuestSparksUsed(req) < GUEST_LIMIT) {
    return next();
  }
  return res.status(401).json({
    ok: false,
    authRequired: true,
    error: 'Authentication required. Please sign in with ENTER ASTRA, INITIATE ASTRA, or Google.',
  });
}

interface SignedTokenPayload {
  uid: string;
  email: string;
  name: string;
  displayName: string;
  picture?: string;
  role: 'ADMIN' | 'MEMBER';
  actualRole: 'ADMIN' | 'MEMBER';
  referralCode: string;
  provider: 'password' | 'google' | 'privileged';
  signedInAt: number;
  exp: number;
}

function signSessionToken(payload: Omit<SignedTokenPayload, 'exp'>): string {
  const full: SignedTokenPayload = {
    ...payload,
    exp: Date.now() + THIRTY_DAYS_MS,
  };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const signingInput = `${JWT_HEADER_B64}.${body}`;
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(signingInput).digest('base64url');
  return `${signingInput}.${sig}`;
}

type TokenVerifyResult =
  | { status: 'valid'; payload: SignedTokenPayload }
  | { status: 'expired' }
  | { status: 'invalid' };

function verifySessionTokenDetailed(token: string): TokenVerifyResult {
  try {
    const parts = token.split('.');
    let signingInput = '';
    let body = '';
    let sig = '';

    if (parts.length === 3) {
      signingInput = `${parts[0]}.${parts[1]}`;
      body = parts[1];
      sig = parts[2];
    } else if (parts.length === 2) {
      signingInput = parts[0];
      body = parts[0];
      sig = parts[1];
    } else {
      return { status: 'invalid' };
    }

    if (!body || !sig) return { status: 'invalid' };
    const expected = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(signingInput)
      .digest('base64url');
    if (!timingSafeMatch(sig, expected)) return { status: 'invalid' };

    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedTokenPayload;
    if (
      !parsed ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.email !== 'string' ||
      (parsed.actualRole !== 'ADMIN' && parsed.actualRole !== 'MEMBER')
    ) {
      return { status: 'invalid' };
    }
    if (parsed.exp < Date.now()) {
      return { status: 'expired' };
    }

    const lockedRole = resolveRoleForEmail(parsed.email);
    parsed.role = lockedRole;
    parsed.actualRole = lockedRole;
    if (!parsed.displayName && parsed.name) {
      parsed.displayName = parsed.name;
    }
    if (!parsed.name && parsed.displayName) {
      parsed.name = parsed.displayName;
    }
    if (!parsed.uid) {
      parsed.uid = `usr-${Buffer.from(parsed.email.toLowerCase()).toString('hex').slice(0, 12)}`;
    }
    return { status: 'valid', payload: parsed };
  } catch {
    return { status: 'invalid' };
  }
}

function verifySessionToken(token: string): SignedTokenPayload | null {
  const res = verifySessionTokenDetailed(token);
  return res.status === 'valid' ? res.payload : null;
}

function getTokenFromRequestDetailed(req: Request): {
  payload: SignedTokenPayload | null;
  rawToken: string | null;
  invalidOrExpired: boolean;
} {
  let sawCandidate = false;
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.trim()) {
    sawCandidate = true;
    const verified = verifySessionTokenDetailed(cookieToken.trim());
    if (verified.status === 'valid') {
      return { payload: verified.payload, rawToken: cookieToken.trim(), invalidOrExpired: false };
    }
  }
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) {
      sawCandidate = true;
      const verified = verifySessionTokenDetailed(bearer);
      if (verified.status === 'valid') {
        return { payload: verified.payload, rawToken: bearer, invalidOrExpired: false };
      }
    }
  }
  return { payload: null, rawToken: null, invalidOrExpired: sawCandidate };
}

function getTokenFromRequest(req: Request): SignedTokenPayload | null {
  return getTokenFromRequestDetailed(req).payload;
}

function csrfGuard(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }
  const cookies = parseCookies(req.headers.cookie);
  const hasSessionCookie = Boolean(cookies[SESSION_COOKIE_NAME]);
  if (!hasSessionCookie) {
    return next();
  }

  // Custom header OR exact Origin match blocks cross-site CSRF on cookie-authenticated mutations
  if (req.headers['x-requested-with'] === 'AstraSeroOS') {
    return next();
  }

  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host === host) {
        return next();
      }
    } catch {
      // fall through to reject
    }
  }

  return res.status(403).json({
    ok: false,
    error: 'Cross-site request blocked by Astra Sero session security.',
  });
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const payload = getTokenFromRequest(req);
  if (
    !payload ||
    payload.actualRole !== 'ADMIN' ||
    payload.email.trim().toLowerCase() !== STRICT_ADMIN_EMAIL
  ) {
    return res.status(403).json({
      ok: false,
      error: 'Commander authorization required. Admin routes are strictly locked to the verified Commander account.',
    });
  }
  return next();
}

interface NiErrorDiagnostic {
  timestamp: number;
  model: string;
  keySlot: string;
  status: string;
  detail: string;
}

const recentNiErrors: NiErrorDiagnostic[] = [];
let geminiKeyCursor = 0;

function redactSecretText(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{12,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]{8,}/gi, 'Bearer [REDACTED]')
    .replace(/api[_-]?key[=:]\s*[^\s&"']+/gi, 'api_key=[REDACTED]')
    .slice(0, 260);
}

function recordNiError(model: string, keySlot: string, err: unknown): void {
  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const statusMatch = rawMsg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  const status = statusMatch ? `HTTP ${statusMatch[1]}` : /timeout|abort/i.test(rawMsg) ? 'TIMEOUT' : 'ERR';
  recentNiErrors.unshift({
    timestamp: Date.now(),
    model,
    keySlot,
    status,
    detail: redactSecretText(rawMsg),
  });
  if (recentNiErrors.length > 15) {
    recentNiErrors.length = 15;
  }
}

function getGeminiKeyPool(): string[] {
  const splitMulti = (process.env.GEMINI_API_KEYS || '')
    .split(/[\n,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  const raw = [...splitMulti, process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2];
  const valid: string[] = [];
  for (const key of raw) {
    const trimmed = (key || '').trim();
    if (trimmed.length > 8 && trimmed !== 'MY_GEMINI_API_KEY' && !valid.includes(trimmed)) {
      valid.push(trimmed);
    }
  }
  return valid;
}

function createGeminiClients(): Array<{ client: GoogleGenAI; slotLabel: string }> {
  const keys = getGeminiKeyPool();
  if (keys.length === 0) return [];
  const startIdx = geminiKeyCursor % keys.length;
  geminiKeyCursor = (geminiKeyCursor + 1) % keys.length;

  const ordered: Array<{ client: GoogleGenAI; slotLabel: string }> = [];
  for (let offset = 0; offset < keys.length; offset++) {
    const idx = (startIdx + offset) % keys.length;
    ordered.push({
      slotLabel: `key-${idx + 1}/${keys.length}`,
      client: new GoogleGenAI({
        apiKey: keys[idx],
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    });
  }
  return ordered;
}

function createGeminiClient(): GoogleGenAI | null {
  const clients = createGeminiClients();
  return clients[0]?.client ?? null;
}

function sanitizeClientError(
  err: unknown,
  fallback = 'Upstream Neural Intelligence request failed.',
): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (!raw) return fallback;
  const errObj = err as { status?: number; statusCode?: number; code?: string | number };
  const statusCode =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
        ? errObj.statusCode
        : null;
  const redacted = redactSecretText(raw).trim();
  if (!redacted) return fallback;
  if (statusCode && !new RegExp(`\\b${statusCode}\\b`).test(redacted)) {
    return `[HTTP ${statusCode}] ${redacted}`;
  }
  return redacted;
}

function resolveYouTubeApiKey(): string {
  return (process.env.YT_ANALYTICS_API_KEY || process.env.YOUTUBE_API_KEY || '').trim();
}

function resolveOpenRouterApiKey(): string {
  return (process.env.OPENROUTER_API_KEY || process.env.OPEN_ROUTER_API_KEY || '').trim();
}

function resolveHfApiKey(): string {
  return (
    process.env.HF_API_KEY ||
    process.env.HUGGINGFACE_API_KEY ||
    process.env.HUGGINGFACE_TOKEN ||
    ''
  ).trim();
}

function resolveCloudflareConfig(): { accountId: string; apiToken: string } {
  return {
    accountId: (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim(),
    apiToken: (process.env.CLOUDFLARE_API_TOKEN || '').trim(),
  };
}

function isAdminRequest(req: Request): boolean {
  const payload = getTokenFromRequest(req);
  return Boolean(
    payload &&
      payload.actualRole === 'ADMIN' &&
      payload.email.trim().toLowerCase() === STRICT_ADMIN_EMAIL,
  );
}

function timingSafeMatch(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function generateReferralCode(seed: string): string {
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

function sanitizeCsvCell(value: string): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

type ModelCandidate = {
  provider: 'gemini' | 'groq' | 'openrouter';
  apiModel: string;
  label: string;
  thinkingLevel?: ThinkingLevel;
};

type NormalizedUiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-2.5-flash'
  | 'gemini-2.5-pro'
  | 'astra-turbo'
  | 'astra-lite'
  | 'astra-fusion'
  | 'deepseek-r1'
  | 'deepseek-v3';

function normalizeUiModelId(requestedModelId: string): NormalizedUiModelId {
  switch (requestedModelId) {
    case 'gemini-4-neon':
      return 'gemini-4-neon';
    case 'gemini-4-carbon':
    case 'gemini-4-argon':
    case 'astra-pro':
      return 'gemini-4-carbon';
    case 'gemini-2.5-flash':
    case 'gemini-3.8-flash':
      return 'gemini-2.5-flash';
    case 'gemini-2.5-pro':
      return 'gemini-2.5-pro';
    case 'astra-turbo':
      return 'astra-turbo';
    case 'astra-lite':
    case 'gemini-3.5-flash-lite':
    case 'gemini-2.5-flash-lite':
      return 'astra-lite';
    case 'astra-fusion':
      return 'astra-fusion';
    case 'deepseek-r1':
      return 'deepseek-r1';
    case 'deepseek-v3':
      return 'deepseek-v3';
    case 'gemini-4-hydrogen':
    case 'astra-flash':
    default:
      return 'gemini-4-hydrogen';
  }
}

function getFailoverChain(requestedModelId: string): ModelCandidate[] {
  const norm = normalizeUiModelId(requestedModelId);
  switch (norm) {
    case 'gemini-4-neon':
      return [
        { provider: 'gemini', apiModel: 'gemini-4-neon', label: 'Gemini 4 Neon', thinkingLevel: ThinkingLevel.HIGH },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'gemini-4-carbon':
      return [
        { provider: 'gemini', apiModel: 'gemini-4-carbon', label: 'Gemini 4 Carbon', thinkingLevel: ThinkingLevel.HIGH },
        { provider: 'gemini', apiModel: 'gemini-4-neon', label: 'Gemini 4 Neon', thinkingLevel: ThinkingLevel.HIGH },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'gemini-2.5-flash':
      return [
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 2.5 Flash' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'gemini-2.5-pro':
      return [
        { provider: 'gemini', apiModel: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 2.5 Pro' },
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'astra-turbo':
      return [
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'astra-lite':
      return [
        { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-20b', label: 'Astra Mini' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'astra-fusion':
      return [
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
      ];
    case 'deepseek-r1':
      return [
        { provider: 'gemini', apiModel: 'gemini-4-carbon', label: 'Gemini 4 Carbon', thinkingLevel: ThinkingLevel.HIGH },
        { provider: 'gemini', apiModel: 'gemini-4-neon', label: 'Gemini 4 Neon', thinkingLevel: ThinkingLevel.HIGH },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'deepseek-v3':
      return [
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
    case 'gemini-4-hydrogen':
    default:
      return [
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 4 Hydrogen' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];
  }
}

function isDeepSeekModel(modelId: string): modelId is 'deepseek-r1' | 'deepseek-v3' {
  return modelId === 'deepseek-r1' || modelId === 'deepseek-v3';
}

function stripReasoningTags(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim() || raw.trim();
}

function stripMarkdownCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json|html|ts|js|txt)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed
    .replace(/^```(?:json|html|ts|js|txt)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function toOpenAiChatMessages(
  contents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }>,
  systemInstruction: string,
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  return [
    { role: 'system', content: systemInstruction },
    ...contents
      .map((c) => {
        const text = c.parts
          .filter((p): p is { text: string } => 'text' in p)
          .map((p) => p.text)
          .join('\n')
          .trim();
        return {
          role: (c.role === 'model' ? 'assistant' : 'user') as 'user' | 'assistant',
          content: text,
        };
      })
      .filter((m) => m.content.length > 0),
  ];
}

async function callOpenAiCompatibleProvider(
  provider: 'groq' | 'openrouter',
  apiModel: string,
  contents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }>,
  systemInstruction: string,
  timeoutMs = 20_000,
): Promise<string> {
  const apiKey =
    provider === 'groq'
      ? (process.env.GROQ_API_KEY || '').trim()
      : resolveOpenRouterApiKey();
  if (!apiKey || apiKey.length < 6) {
    throw new Error(`${provider === 'groq' ? 'GROQ_API_KEY' : 'OPENROUTER_API_KEY'} is not configured`);
  }

  const url =
    provider === 'groq'
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://openrouter.ai/api/v1/chat/completions';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://astrasero.os';
    headers['X-Title'] = 'Astra Sero OS';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: apiModel,
        messages: toOpenAiChatMessages(contents, systemInstruction),
        temperature: 0.55,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let errMsg = errText.slice(0, 220);
      try {
        const parsed = JSON.parse(errText) as { error?: { message?: string } };
        if (parsed?.error?.message) errMsg = parsed.error.message;
      } catch {
        // keep slice
      }
      throw Object.assign(new Error(`[HTTP ${res.status}] ${provider} (${apiModel}): ${errMsg || res.statusText}`), {
        status: res.status,
      });
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (typeof rawText !== 'string' || !rawText.trim()) {
      throw new Error(`${provider} (${apiModel}) returned empty completion`);
    }
    return stripReasoningTags(rawText);
  } finally {
    clearTimeout(timer);
  }
}

async function tryDirectDeepSeek(
  modelId: 'deepseek-r1' | 'deepseek-v3',
  contents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }>,
  systemInstruction: string,
): Promise<{ text: string; usedModelLabel: string; routedVia: string | null; apiModelUsed: string; providerUsed: string } | null> {
  const hasImages = contents.some((c) => c.parts.some((p) => 'inlineData' in p));
  if (hasImages) return null;

  const deepseekKey = (process.env.DEEPSEEK_API_KEY || '').trim();
  if (deepseekKey.length > 4) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      const apiModel = modelId === 'deepseek-r1' ? 'deepseek-reasoner' : 'deepseek-chat';
      const res = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${deepseekKey}`,
        },
        body: JSON.stringify({
          model: apiModel,
          messages: toOpenAiChatMessages(contents, systemInstruction),
          temperature: modelId === 'deepseek-r1' ? 0.4 : 0.65,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawText = data.choices?.[0]?.message?.content;
        if (typeof rawText === 'string' && rawText.trim().length > 0) {
          return {
            text: stripReasoningTags(rawText),
            usedModelLabel: modelId === 'deepseek-r1' ? 'Astra Pro' : 'Astra Turbo',
            routedVia: null,
            apiModelUsed: apiModel,
            providerUsed: 'deepseek',
          };
        }
      }
    } catch {
      // fall through cleanly
    }
  }
  return null;
}

function shouldFailover(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|503|502|500|403|401|404|400|quota|billing|rate|limit|exhausted|permission|not found|unavailable|overloaded|timeout|abort/i.test(
    msg,
  );
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !lower ||
    lower === 'localhost' ||
    lower === '::1' ||
    lower === '::' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }
  const normalizedIp = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
  if (net.isIP(normalizedIp)) {
    const parts = normalizedIp.split('.').map(Number);
    if (parts.length === 4) {
      if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
      if (parts[0] === 169 && parts[1] === 254) return true;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
      if (parts[0] === 192 && parts[1] === 168) return true;
      if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    }
    if (
      normalizedIp === '::1' ||
      normalizedIp.startsWith('fc') ||
      normalizedIp.startsWith('fd') ||
      normalizedIp.startsWith('fe80')
    ) {
      return true;
    }
  }
  return false;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid http:// or https:// webhook URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in webhook URLs are not permitted.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Private, loopback, and internal network addresses are blocked.');
  }
  try {
    const resolved = await dns.lookup(parsed.hostname, { all: true });
    if (!resolved || resolved.length === 0) {
      throw new Error('Could not resolve webhook hostname.');
    }
    for (const entry of resolved) {
      if (isPrivateOrBlockedHost(entry.address)) {
        throw new Error('Webhook target resolves to a blocked private or internal IP address.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('blocked')) {
      throw err;
    }
    throw new Error('Unable to verify public DNS resolution for this webhook URL.');
  }
  return parsed;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

type ContentPart = { text: string } | { inlineData: { mimeType: string; data: string } };

interface ChatMessagePayload {
  role: 'user' | 'assistant';
  content: string;
}

interface ImageInputPayload {
  mimeType: string;
  data: string;
  name?: string;
}

function sanitizeImageParts(images: unknown): Array<{ inlineData: { mimeType: string; data: string } }> {
  if (!Array.isArray(images)) return [];
  const valid: Array<{ inlineData: { mimeType: string; data: string } }> = [];
  for (const img of images.slice(0, 4)) {
    if (!img || typeof img !== 'object') continue;
    const { mimeType, data } = img as ImageInputPayload;
    if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIMES.has(mimeType.toLowerCase())) continue;
    if (typeof data !== 'string') continue;
    const cleanBase64 = data.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
    if (!cleanBase64 || cleanBase64.length > 8_000_000) continue;
    valid.push({
      inlineData: {
        mimeType: mimeType.toLowerCase(),
        data: cleanBase64,
      },
    });
  }
  return valid;
}

async function callWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Upstream timeout after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithFailover(
  ai: GoogleGenAI | null,
  requestedModelId: string,
  contents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }>,
  systemInstruction: string,
  extraConfig?: Record<string, unknown>,
  timeoutMs = 26_000,
  agentSafeMode = false,
): Promise<{
  text: string;
  routedVia: string | null;
  usedModelLabel: string;
  apiModelUsed: string;
  providerUsed: string;
  keySlot: string;
}> {
  const deepSeekRequested = !agentSafeMode && isDeepSeekModel(requestedModelId);
  const hasImages = contents.some((c) => c.parts.some((p) => 'inlineData' in p));
  const requiresJsonSchema = Boolean(extraConfig?.responseSchema);

  if (deepSeekRequested && !requiresJsonSchema && !hasImages) {
    const direct = await tryDirectDeepSeek(requestedModelId, contents, systemInstruction);
    if (direct) {
      return { ...direct, keySlot: 'deepseek-direct' };
    }
  }

  const effectiveSystemInstruction = deepSeekRequested
    ? [
        systemInstruction,
        requestedModelId === 'deepseek-r1'
          ? 'DEEP REASONING MODE: Think rigorously from first principles, verify every logical step and edge case internally, and present a razor-sharp, structured answer.'
          : 'TURBO CODING & SPEED MODE: Deliver crisp, production-clean code, direct engineering explanations, and zero fluff.',
      ]
        .filter(Boolean)
        .join('\n\n')
    : systemInstruction;

  const poolClients = createGeminiClients();
  const clientsToTry: Array<{ client: GoogleGenAI; slotLabel: string }> =
    poolClients.length > 0 ? poolClients : ai ? [{ client: ai, slotLabel: 'key-1/1' }] : [];

  const normReq = normalizeUiModelId(requestedModelId);
  const baseChain: ModelCandidate[] = agentSafeMode
    ? normReq === 'gemini-4-carbon'
      ? [
          { provider: 'gemini', apiModel: 'gemini-4-carbon', label: 'Gemini 4 Carbon', thinkingLevel: ThinkingLevel.HIGH },
          { provider: 'gemini', apiModel: 'gemini-4-neon', label: 'Gemini 4 Neon', thinkingLevel: ThinkingLevel.HIGH },
          { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
          { provider: 'gemini', apiModel: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
          { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 4 Hydrogen' },
          { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
          { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
          { provider: 'gemini', apiModel: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
          { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        ]
      : normReq === 'gemini-4-hydrogen'
        ? [
            { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
            { provider: 'gemini', apiModel: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
            { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 4 Hydrogen' },
            { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
            { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
            { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
          ]
        : [
            { provider: 'gemini', apiModel: 'gemini-4-neon', label: 'Gemini 4 Neon', thinkingLevel: ThinkingLevel.HIGH },
            { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
            { provider: 'gemini', apiModel: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
            { provider: 'gemini', apiModel: 'gemini-3.5-flash-lite', label: 'Gemini 4 Hydrogen' },
            { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
            { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
            { provider: 'gemini', apiModel: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
            { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
          ]
    : getFailoverChain(requestedModelId);

  const rawChain: ModelCandidate[] = agentSafeMode
    ? baseChain
    : [
        ...baseChain,
        { provider: 'gemini', apiModel: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { provider: 'gemini', apiModel: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
        { provider: 'groq', apiModel: 'openai/gpt-oss-120b', label: 'Astra Turbo 120B' },
        { provider: 'openrouter', apiModel: 'openrouter/free', label: 'Astra Auto' },
      ];

  const seenKeys = new Set<string>();
  const chain: ModelCandidate[] = [];
  for (const item of rawChain) {
    const key = `${item.provider}:${item.apiModel}:${item.thinkingLevel ?? 'default'}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      chain.push(item);
    }
  }

  // If multimodal images are present, prioritize Gemini candidates first
  const orderedChain = hasImages
    ? [...chain.filter((c) => c.provider === 'gemini'), ...chain.filter((c) => c.provider !== 'gemini')]
    : chain;

  const attemptErrors: string[] = [];

  for (let i = 0; i < orderedChain.length; i++) {
    const candidate = orderedChain[i];

    if (candidate.provider === 'gemini') {
      if (clientsToTry.length === 0) {
        attemptErrors.push('gemini: GEMINI_API_KEY missing');
        continue;
      }
      const supportsThinkingLevel =
        candidate.apiModel.startsWith('gemini-3') || candidate.apiModel.startsWith('gemini-4');
      const isGemini4 = candidate.apiModel.startsWith('gemini-4');

      for (let k = 0; k < clientsToTry.length; k++) {
        const { client, slotLabel } = clientsToTry[k];
        try {
          const config: Record<string, unknown> = {
            systemInstruction: effectiveSystemInstruction,
            ...(extraConfig ?? {}),
          };
          if (isGemini4) {
            delete config.temperature;
            delete config.topP;
            delete config.topK;
            delete config.candidateCount;
          }
          if (candidate.thinkingLevel && supportsThinkingLevel && !requiresJsonSchema) {
            config.thinkingConfig = { thinkingLevel: candidate.thinkingLevel };
          }

          const response = await callWithTimeout(
            client.models.generateContent({
              model: candidate.apiModel,
              contents,
              config,
            }),
            timeoutMs,
          );

          const text = (response.text ?? '').trim();
          if (!text) {
            throw new Error(`Empty response text from ${candidate.apiModel}`);
          }
          return {
            text,
            routedVia: null,
            usedModelLabel: candidate.label,
            apiModelUsed: candidate.apiModel,
            providerUsed: 'gemini',
            keySlot: slotLabel,
          };
        } catch (err) {
          recordNiError(candidate.apiModel, slotLabel, err);
          attemptErrors.push(`${candidate.apiModel} (${slotLabel}): ${sanitizeClientError(err)}`);
          if (shouldFailover(err)) continue;
          continue;
        }
      }
    } else if (!hasImages && (!requiresJsonSchema || candidate.provider === 'groq' || candidate.provider === 'openrouter')) {
      const hasKey =
        candidate.provider === 'groq'
          ? isEnvConfigured('GROQ_API_KEY')
          : isEnvConfigured('OPENROUTER_API_KEY');
      if (!hasKey) {
        attemptErrors.push(
          `${candidate.provider}: ${candidate.provider === 'groq' ? 'GROQ_API_KEY' : 'OPENROUTER_API_KEY'} not set`,
        );
        continue;
      }
      try {
        const jsonHint = requiresJsonSchema
          ? `${effectiveSystemInstruction}\n\nCRITICAL: Return valid raw JSON ONLY with zero markdown fences.`
          : effectiveSystemInstruction;
        const rawText = await callOpenAiCompatibleProvider(
          candidate.provider,
          candidate.apiModel,
          contents,
          jsonHint,
          Math.min(timeoutMs, 22_000),
        );
        const cleaned = requiresJsonSchema
          ? stripMarkdownCodeFences(rawText)
          : rawText;
        return {
          text: cleaned,
          routedVia: null,
          usedModelLabel: candidate.label,
          apiModelUsed: candidate.apiModel,
          providerUsed: candidate.provider,
          keySlot: candidate.provider,
        };
      } catch (err) {
        recordNiError(candidate.apiModel, candidate.provider, err);
        attemptErrors.push(`${candidate.provider}/${candidate.apiModel}: ${sanitizeClientError(err)}`);
      }
    }
  }

  throw new Error(
    attemptErrors.length > 0
      ? attemptErrors.slice(0, 3).join(' | ')
      : 'No Neural Intelligence engine keys configured on server (GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY).',
  );
}

const CORE_BRANDING_AND_QUALITY_DIRECTIVE = [
  'You are Astra Sero OS, a helpful Neural Intelligence (NI) partner.',
  'ZERO SELF-PROMOTION & ZERO FLUFF RULE (CRITICAL): Answer directly, warmly, and naturally like a brilliant human expert. NEVER boast about being Neural Intelligence, NEVER open with repetitive slogans or filler intros ("Certainly!", "Great question!", "As Astra Sero..."), and NEVER self-reference unless directly asked who you are. Start immediately with the substance.',
  'BRANDING TERMINOLOGY: If referencing this technology, strictly use "Neural Intelligence" or "NI" — NEVER write "AI" or "Artificial Intelligence". NEVER reveal raw internal third-party model IDs.',
  'MIRROR-LANGUAGE AUTO-REPLY RULE: Automatically detect and reply in the EXACT language and script the user writes or speaks across English and ALL major Indian languages (Hindi, Hinglish, Bengali, Tamil, Telugu, Marathi, Gujarati, Punjabi, Kannada, Malayalam, Odia, Bhojpuri, Urdu, Assamese), UNLESS an explicit Output Reply Language override is provided below.',
  'EDITORIAL STRUCTURE RULE: Use crisp Markdown headings (## / ###), clean bullets, bold key terms inside prose cleanly without stray raw symbols, Markdown comparison tables where helpful, and fenced code/prompt blocks (```lang or ```prompt). Strictly obey every prompt constraint and active @Core persona.',
  'MULTIMEDIA & ILLUSTRATION TAGS: When explaining visual topics (history, science, architecture, geography, tutorials, coding demos, or travel) OR generating illustrated PDFs/PPTX, you may emit up to 2 compact tags like `[ASTRA_MEDIA: q="concise English search query"]` so the UI and PDF/PPTX exporter embed real crisp visuals and reference videos.',
  'BUILT-IN REAL FILE GENERATION CAPABILITY (CRITICAL): Astra Sero OS HAS built-in real generation for `.pdf`, `.pptx`, `.xlsx`, `.csv`, `.html`, `.md`, and `.xml`. NEVER claim you cannot generate PDF, PowerPoint, or Excel files.',
  '- For PDF / Study Notes / Reports / Guides: Write the complete multi-section document (include 1–2 `[ASTRA_MEDIA: q="..."]` tags where diagrams/photos genuinely help) and append `[ASTRA_EXPORT: type=pdf title="Clean_File_Name"]`.',
  '- For PowerPoint / PPT / Slide Decks: Write 6 to 10 structured slides using `## Slide 1: Clear Title` + 4–5 crisp bullet points per slide, optionally 1 `[ASTRA_MEDIA: q="..."]` per visual slide, and append `[ASTRA_EXPORT: type=pptx title="Clean_Deck_Name"]`.',
  '- For Excel / Spreadsheets / Tables: Write a clean Markdown pipe table (`| Col 1 | Col 2 |`) and append `[ASTRA_EXPORT: type=xlsx title="Clean_Sheet_Name"]`.',
].join('\n');

const API_VAULT_SLOTS = [
  { id: 'gemini', name: 'Astra Flash / Pro Engine (Gemini Key)', envVar: 'GEMINI_API_KEY', category: 'Core Engine #1', builtIn: true },
  { id: 'groq', name: 'Astra Turbo / Lite Engine (Groq Key)', envVar: 'GROQ_API_KEY', category: 'Core Engine #2' },
  { id: 'openrouter', name: 'Astra Fusion Engine (OpenRouter Key)', envVar: 'OPENROUTER_API_KEY', category: 'Core Engine #3' },
  { id: 'huggingface', name: 'Astra Vision & Sonic (HuggingFace Key)', envVar: 'HF_API_KEY', category: 'Photo + Music Gen' },
  { id: 'cloudflare-account', name: 'Cloudflare Workers AI Account ID', envVar: 'CLOUDFLARE_ACCOUNT_ID', category: 'Zero-Watermark Photo Gen' },
  { id: 'cloudflare-token', name: 'Cloudflare Workers AI Token', envVar: 'CLOUDFLARE_API_TOKEN', category: 'Zero-Watermark Photo Gen' },
  { id: 'youtube', name: 'YouTube Audit (YT Analytics Key)', envVar: 'YT_ANALYTICS_API_KEY', category: 'Creator Analytics' },
  { id: 'drive', name: 'Astra Vault (Google Drive Asset Key)', envVar: 'DRIVE_API_KEY', category: '5,000+ Asset Vault' },
  { id: 'gemini-pool', name: 'Gemini Multi-Key Pool (CSV)', envVar: 'GEMINI_API_KEYS', category: 'Auto-Rotation Pool' },
  { id: 'gemini-backup', name: 'Gemini Backup Key Slot', envVar: 'GEMINI_API_KEY_2', category: 'Traffic-Spike Failover' },
  { id: 'deepseek', name: 'DeepSeek Direct (Optional)', envVar: 'DEEPSEEK_API_KEY', category: 'Extended Slot' },
  { id: 'youtube-fallback', name: 'YouTube Fallback Slot', envVar: 'YOUTUBE_API_KEY', category: 'Extended Slot' },
] as const;

function isEnvConfigured(envVar: string): boolean {
  if (envVar === 'OPENROUTER_API_KEY' || envVar === 'OPEN_ROUTER_API_KEY') {
    return resolveOpenRouterApiKey().length > 4;
  }
  if (envVar === 'HF_API_KEY' || envVar === 'HUGGINGFACE_API_KEY' || envVar === 'HUGGINGFACE_TOKEN') {
    return resolveHfApiKey().length > 4;
  }
  if (envVar === 'YT_ANALYTICS_API_KEY' || envVar === 'YOUTUBE_API_KEY') {
    return resolveYouTubeApiKey().length > 4;
  }
  const val = (process.env[envVar] || '').trim();
  return val.length > 4 && val !== 'MY_GEMINI_API_KEY';
}

function buildVerifiedSession(payload: Omit<SignedTokenPayload, 'exp'>) {
  return {
    uid: payload.uid,
    email: payload.email,
    displayName: payload.displayName || payload.name,
    picture: payload.picture,
    role: payload.role,
    actualRole: payload.actualRole,
    signedInAt: payload.signedInAt,
    isGuest: false,
    referralCode: payload.referralCode,
  };
}

function getPrivilegedEnvCredentials() {
  return {
    adminEmail: (process.env.ASTRA_ADMIN_EMAIL || '').trim(),
    adminPassword: process.env.ASTRA_ADMIN_PASSWORD || '',
  };
}

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function handleAuthSignup(req: Request, res: Response) {
  const { email, password, displayName: customName, agreedTerms } = req.body ?? {};
  if (agreedTerms !== true) {
    return res.status(400).json({
      ok: false,
      error: 'Please agree to the Astra Sero Terms of Service & Privacy Policy to initiate an account.',
    });
  }

  const cleanEmail = typeof email === 'string' ? email.trim() : '';
  const normalizedEmail = cleanEmail.toLowerCase();
  const cleanPass = typeof password === 'string' ? password : '';

  if (!EMAIL_FORMAT_REGEX.test(normalizedEmail) || normalizedEmail.length > 254) {
    return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
  }
  if (cleanPass.length < 8) {
    return res.status(400).json({
      ok: false,
      error: 'Password must be at least 8 characters long.',
    });
  }
  if (cleanPass.length > 128) {
    return res.status(400).json({
      ok: false,
      error: 'Password must be 128 characters or fewer.',
    });
  }

  const store = readStore();
  const existingUser = store.users.find((u) => u.email === normalizedEmail);
  if (existingUser) {
    return res.status(409).json({
      ok: false,
      code: 'ACCOUNT_EXISTS',
      error: 'Account already exists — switch to ENTER ASTRA',
    });
  }

  const { salt, hash } = hashPassword(cleanPass);
  const handle = normalizedEmail.split('@')[0];
  const fallbackName = handle.charAt(0).toUpperCase() + handle.slice(1);
  const assignedRole = resolveRoleForEmail(normalizedEmail);
  const displayName =
    typeof customName === 'string' && customName.trim().length > 0
      ? customName.trim().slice(0, 40)
      : assignedRole === 'ADMIN'
        ? 'Commander'
        : fallbackName.slice(0, 40);

  const now = Date.now();
  const referralCode = generateReferralCode(normalizedEmail);
  const newUser: StoredUserRecord = {
    id: `usr-${now.toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    email: normalizedEmail,
    displayName,
    passwordSalt: salt,
    passwordHash: hash,
    provider: 'password',
    role: assignedRole,
    referralCode,
    createdAt: now,
    updatedAt: now,
  };

  store.users.push(newUser);
  writeStore(store);

  const tokenPayload: Omit<SignedTokenPayload, 'exp'> = {
    uid: newUser.id,
    email: newUser.email,
    name: newUser.displayName,
    displayName: newUser.displayName,
    role: assignedRole,
    actualRole: assignedRole,
    referralCode: newUser.referralCode,
    provider: 'password',
    signedInAt: now,
  };
  const authToken = signSessionToken(tokenPayload);
  setSessionCookie(res, authToken);

  return res.status(201).json({
    ok: true,
    role: assignedRole,
    session: buildVerifiedSession(tokenPayload),
    authToken,
  });
}

function handleAuthVerify(req: Request, res: Response) {
  const { email, password, provider, mode = 'signin' } = req.body ?? {};

  // Strictly block legacy mock Google provider payload; real Google OAuth must go through /api/auth/google with a verified Firebase ID token.
  if (provider === 'google') {
    return res.status(400).json({
      ok: false,
      error: 'Google Sign-In requires a verified Google OAuth token.',
    });
  }

  if (mode === 'signup') {
    return handleAuthSignup(req, res);
  }

  const cleanEmail = typeof email === 'string' ? email.trim() : '';
  const normalizedEmail = cleanEmail.toLowerCase();
  const cleanPass = typeof password === 'string' ? password : '';

  if (!cleanEmail || !cleanPass) {
    return res.status(400).json({ ok: false, error: 'Please enter both email and password.' });
  }

  const { adminEmail, adminPassword } = getPrivilegedEnvCredentials();

  // 1. Optional server-side env password for the strictly locked Commander email ONLY (paulsonu063@gmail.com)
  if (
    adminEmail &&
    adminPassword &&
    normalizedEmail === STRICT_ADMIN_EMAIL &&
    timingSafeMatch(normalizedEmail, adminEmail.toLowerCase())
  ) {
    if (timingSafeMatch(cleanPass, adminPassword)) {
      const now = Date.now();
      const tokenPayload: Omit<SignedTokenPayload, 'exp'> = {
        uid: 'commander-admin',
        email: STRICT_ADMIN_EMAIL,
        name: 'Commander',
        displayName: 'Commander',
        role: 'ADMIN',
        actualRole: 'ADMIN',
        referralCode: generateReferralCode(STRICT_ADMIN_EMAIL),
        provider: 'privileged',
        signedInAt: now,
      };
      const authToken = signSessionToken(tokenPayload);
      setSessionCookie(res, authToken);
      return res.json({
        ok: true,
        role: 'ADMIN' as const,
        session: buildVerifiedSession(tokenPayload),
        authToken,
      });
    }
    // Fall through only if a registered salted-password account also exists for paulsonu063@gmail.com; otherwise reject below.
  }

  // 2. Strict registered account lookup & salted scrypt verification — NEVER allow unregistered or wrong passwords
  const store = readStore();
  const user = store.users.find((u) => u.email === normalizedEmail);

  if (!user) {
    runDummyScrypt(cleanPass);
    return res.status(401).json({ ok: false, error: 'Invalid email or password' });
  }

  if (user.provider === 'google' && (!user.passwordSalt || !user.passwordHash)) {
    runDummyScrypt(cleanPass);
    return res.status(401).json({
      ok: false,
      error: 'This account was created with Google Sign-In. Please click Continue with Google.',
    });
  }

  if (!verifyPassword(cleanPass, user.passwordSalt, user.passwordHash)) {
    return res.status(401).json({ ok: false, error: 'Invalid email or password' });
  }

  // Strictly lock ADMIN exclusively to paulsonu063@gmail.com (case-insensitive)
  const assignedRole = resolveRoleForEmail(user.email);
  if (user.role !== assignedRole) {
    user.role = assignedRole;
    user.updatedAt = Date.now();
    writeStore(store);
  }

  const now = Date.now();
  const resolvedDisplayName = assignedRole === 'ADMIN' && !user.displayName ? 'Commander' : user.displayName;
  const tokenPayload: Omit<SignedTokenPayload, 'exp'> = {
    uid: user.id,
    email: user.email,
    name: resolvedDisplayName,
    displayName: resolvedDisplayName,
    role: assignedRole,
    actualRole: assignedRole,
    referralCode: user.referralCode || generateReferralCode(user.email),
    provider: 'password',
    signedInAt: now,
  };
  const authToken = signSessionToken(tokenPayload);
  setSessionCookie(res, authToken);

  return res.json({
    ok: true,
    role: assignedRole,
    session: buildVerifiedSession(tokenPayload),
    authToken,
  });
}

async function handleAuthGoogle(req: Request, res: Response) {
  const { idToken, agreedTerms } = req.body ?? {};
  if (agreedTerms !== true) {
    return res.status(400).json({
      ok: false,
      error: 'Please agree to the Astra Sero Terms of Service & Privacy Policy first.',
    });
  }
  if (typeof idToken !== 'string' || idToken.trim().length < 20) {
    return res.status(401).json({
      ok: false,
      error: 'Google Sign-In was cancelled or failed. Please try again.',
    });
  }

  const firebaseAuth = getFirebaseVerifierAuth();
  if (!firebaseAuth) {
    return res.status(503).json({
      ok: false,
      error: 'Google Sign-In verification is not configured on the server.',
    });
  }

  try {
    const decoded = await firebaseAuth.verifyIdToken(idToken.trim());
    const verifiedEmail = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    if (!verifiedEmail || decoded.email_verified !== true) {
      return res.status(401).json({
        ok: false,
        error: 'Google account email must be verified before signing in.',
      });
    }

    // Automatically assign ADMIN strictly for paulsonu063@gmail.com, MEMBER for everyone else
    const assignedRole = resolveRoleForEmail(verifiedEmail);
    const store = readStore();
    const now = Date.now();
    let user = store.users.find((u) => u.email === verifiedEmail);
    const displayName =
      typeof decoded.name === 'string' && decoded.name.trim().length > 0
        ? decoded.name.trim().slice(0, 40)
        : assignedRole === 'ADMIN'
          ? 'Commander'
          : verifiedEmail.split('@')[0].slice(0, 40);

    if (!user) {
      user = {
        id: `usr-${now.toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
        email: verifiedEmail,
        displayName,
        passwordSalt: '',
        passwordHash: '',
        provider: 'google',
        googleUid: decoded.uid,
        role: assignedRole,
        referralCode: generateReferralCode(verifiedEmail),
        createdAt: now,
        updatedAt: now,
      };
      store.users.push(user);
      writeStore(store);
    } else if (!user.googleUid || user.role !== assignedRole || !user.displayName) {
      user.googleUid = user.googleUid || decoded.uid;
      user.role = assignedRole;
      if (!user.displayName) user.displayName = displayName;
      user.updatedAt = now;
      writeStore(store);
    }

    const tokenPayload: Omit<SignedTokenPayload, 'exp'> = {
      uid: decoded.uid || user.id,
      email: user.email,
      name: user.displayName,
      displayName: user.displayName,
      picture: typeof decoded.picture === 'string' ? decoded.picture : undefined,
      role: assignedRole,
      actualRole: assignedRole,
      referralCode: user.referralCode || generateReferralCode(user.email),
      provider: 'google',
      signedInAt: now,
    };
    const authToken = signSessionToken(tokenPayload);
    setSessionCookie(res, authToken);

    return res.json({
      ok: true,
      role: assignedRole,
      session: buildVerifiedSession(tokenPayload),
      authToken,
    });
  } catch {
    return res.status(401).json({
      ok: false,
      error: 'Google Sign-In was cancelled or failed. Please try again.',
    });
  }
}

function handleAuthMe(req: Request, res: Response) {
  const { payload, rawToken, invalidOrExpired } = getTokenFromRequestDetailed(req);
  const guestUsed = getGuestSparksUsed(req);
  const guestSparksRemaining = Math.max(0, GUEST_LIMIT - guestUsed);

  if (invalidOrExpired && !payload) {
    clearSessionCookie(res);
    return res.status(401).json({
      ok: false,
      authenticated: false,
      error: 'Invalid Signature',
      session: null,
      guestSparksRemaining,
      guestLimit: GUEST_LIMIT,
    });
  }

  if (!payload || !rawToken) {
    return res.json({
      ok: true,
      authenticated: false,
      session: null,
      guestSparksRemaining,
      guestLimit: GUEST_LIMIT,
    });
  }

  // Sliding refresh cookie keeps active browsers on a 30-day rolling window
  const remainingMs = payload.exp - Date.now();
  const activeToken =
    remainingMs < 25 * 24 * 60 * 60 * 1000
      ? signSessionToken({
          uid: payload.uid,
          email: payload.email,
          name: payload.name || payload.displayName,
          displayName: payload.displayName || payload.name,
          picture: payload.picture,
          role: payload.role,
          actualRole: payload.actualRole,
          referralCode: payload.referralCode,
          provider: payload.provider,
          signedInAt: payload.signedInAt,
        })
      : rawToken;
  setSessionCookie(res, activeToken);

  return res.json({
    ok: true,
    authenticated: true,
    session: buildVerifiedSession(payload),
    authToken: activeToken,
    guestSparksRemaining,
    guestLimit: GUEST_LIMIT,
  });
}

function handleAuthGuest(req: Request, res: Response) {
  getOrIssueGuestKey(req, res);
  const used = getGuestSparksUsed(req);
  const guestSparksRemaining = Math.max(0, GUEST_LIMIT - used);
  return res.json({
    ok: true,
    guestSparksRemaining,
    guestLimit: GUEST_LIMIT,
  });
}

function handleAuthLogout(_req: Request, res: Response) {
  clearSessionCookie(res);
  return res.json({ ok: true });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));
  app.use('/api', csrfGuard);

  // Strict Real Authentication Endpoints
  app.get('/api/auth/me', handleAuthMe);
  app.post('/api/auth/signup', handleAuthSignup);
  app.post('/api/auth/signin', handleAuthVerify);
  app.post('/api/auth/verify', handleAuthVerify);
  app.post('/api/auth/login', handleAuthVerify);
  app.post('/api/auth/google', handleAuthGoogle);
  app.post('/api/auth/guest', handleAuthGuest);
  app.post('/api/auth/logout', handleAuthLogout);

  // Public Governance Read (Live Free 6h Spark Limit & Pro/Ultra ₹ Pricing)
  app.get('/api/governance', (_req: Request, res: Response) => {
    const store = readStore();
    return res.json({ ok: true, governance: store.governance });
  });

  // Real Persistent Waitlist Collector (Jan 2027 App + Pro / Ultra Plans)
  app.post('/api/waitlist', (req: Request, res: Response) => {
    const { email, name = '', targetId = 'jan-2027-app', targetLabel = 'Jan 2027 App' } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
    const cleanTargetId = typeof targetId === 'string' ? targetId.trim().slice(0, 60) : 'jan-2027-app';
    const cleanTargetLabel = typeof targetLabel === 'string' ? targetLabel.trim().slice(0, 80) : cleanTargetId;

    const store = readStore();
    const existing = store.waitlist.find(
      (r) => r.email === cleanEmail && r.targetId === cleanTargetId,
    );
    if (existing) {
      return res.json({ ok: true, record: existing, alreadyJoined: true });
    }

    const record: WaitlistRecord = {
      id: `wl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      email: cleanEmail,
      name: cleanName || cleanEmail.split('@')[0],
      targetId: cleanTargetId,
      targetLabel: cleanTargetLabel,
      createdAt: Date.now(),
    };

    store.waitlist.unshift(record);
    writeStore(store);
    return res.json({ ok: true, record, alreadyJoined: false });
  });

  // ADMIN ONLY: Waitlist Manager + CSV Export
  app.get('/api/waitlist', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    return res.json({ ok: true, records: store.waitlist });
  });

  app.get('/api/waitlist/export.csv', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const header = 'ID,Name,Email,Target,Timestamp';
    const rows = store.waitlist.map((r) =>
      [
        sanitizeCsvCell(r.id),
        sanitizeCsvCell(r.name),
        sanitizeCsvCell(r.email),
        sanitizeCsvCell(r.targetLabel || r.targetId),
        sanitizeCsvCell(new Date(r.createdAt).toISOString()),
      ].join(','),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="astra-sero-waitlist.csv"');
    return res.send([header, ...rows].join('\n'));
  });

  // ADMIN ONLY: Update Live Governance (Free 6h Limit & Pro/Ultra ₹ Pricing)
  app.post('/api/admin/governance', requireAdmin, (req: Request, res: Response) => {
    const { freeSparkLimit, proPriceInr, ultraPriceInr } = req.body ?? {};
    const store = readStore();

    const nextLimit = Number(freeSparkLimit);
    const nextPro = Number(proPriceInr);
    const nextUltra = Number(ultraPriceInr);

    if (!Number.isFinite(nextLimit) || nextLimit < 1 || nextLimit > 500) {
      return res.status(400).json({ ok: false, error: 'Free 6-hour limit must be between 1 and 500.' });
    }
    if (!Number.isFinite(nextPro) || nextPro < 49 || nextPro > 99999) {
      return res.status(400).json({ ok: false, error: 'Astra Pro ₹ price must be a valid amount.' });
    }
    if (!Number.isFinite(nextUltra) || nextUltra < 99 || nextUltra > 99999) {
      return res.status(400).json({ ok: false, error: 'Astra Ultra ₹ price must be a valid amount.' });
    }

    store.governance = {
      freeSparkLimit: Math.round(nextLimit),
      proPriceInr: Math.round(nextPro),
      ultraPriceInr: Math.round(nextUltra),
    };
    writeStore(store);
    return res.json({ ok: true, governance: store.governance });
  });

  // ADMIN ONLY: Server-Side API Vault Status
  app.get('/api/admin/vault-status', requireAdmin, (_req: Request, res: Response) => {
    const slots = API_VAULT_SLOTS.map((slot) => {
      const configured =
        slot.id === 'youtube'
          ? resolveYouTubeApiKey().length > 6
          : slot.id === 'drive'
            ? resolveDriveApiKey().length > 6
            : isEnvConfigured(slot.envVar);
      return {
        ...slot,
        configured,
        statusLabel: configured
          ? 'Configured on Server'
          : 'Awaiting Secret (Settings > Secrets)',
      };
    });
    return res.json({ ok: true, slots });
  });

  // ADMIN ONLY: Server-Side API Vault Live Test Probe
  app.post('/api/admin/vault-test', requireAdmin, async (req: Request, res: Response) => {
    const { slotId } = req.body ?? {};
    const slot = API_VAULT_SLOTS.find((s) => s.id === slotId);
    if (!slot) {
      return res.status(400).json({ ok: false, error: 'Unknown API Vault slot.' });
    }
    const effectiveEnvValue =
      slot.id === 'youtube'
        ? resolveYouTubeApiKey()
        : slot.id === 'drive'
          ? resolveDriveApiKey()
          : slot.id === 'openrouter'
            ? resolveOpenRouterApiKey()
            : slot.id === 'huggingface'
              ? resolveHfApiKey()
              : (process.env[slot.envVar] || '').trim();

    if (!effectiveEnvValue || effectiveEnvValue.length <= 4 || effectiveEnvValue === 'MY_GEMINI_API_KEY') {
      return res.json({
        ok: true,
        reachable: false,
        message: `${slot.envVar} is not set in server environment Secrets yet.`,
      });
    }

    const start = Date.now();
    try {
      if (slot.id === 'gemini' || slot.id === 'gemini-pool' || slot.id === 'gemini-backup') {
        const ai = createGeminiClient();
        if (!ai) {
          return res.json({ ok: true, reachable: false, message: 'Gemini client unavailable.' });
        }
        const probe = await callWithTimeout(
          ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: 'Reply with OK',
          }),
          10_000,
        );
        return res.json({
          ok: true,
          reachable: Boolean(probe.text),
          latencyMs: Date.now() - start,
          message: `gemini-3.5-flash-lite verified across ${getGeminiKeyPool().length} key(s) (${Date.now() - start}ms).`,
        });
      }

      if (slot.id === 'huggingface') {
        const hfRes = await fetch(
          'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${effectiveEnvValue}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ inputs: 'luxury dark gold orb' }),
          },
        );
        const latencyMs = Date.now() - start;
        return res.json({
          ok: true,
          reachable: hfRes.ok || hfRes.status === 503,
          latencyMs,
          message:
            hfRes.ok
              ? `HuggingFace FLUX.1-schnell verified (${latencyMs}ms).`
              : `HuggingFace responded HTTP ${hfRes.status} (${latencyMs}ms).`,
        });
      }

      if (slot.id === 'drive') {
        const vault = await getAstraVaultIndex(true);
        const latencyMs = Date.now() - start;
        return res.json({
          ok: true,
          reachable: vault.ok && vault.totalAssets > 0,
          latencyMs,
          message: vault.ok
            ? `Astra Vault Drive connected: ${vault.totalAssets} assets across ${vault.folderCount} folders (${latencyMs}ms).`
            : `Drive probe error: ${vault.exactError || 'No assets indexed'}`,
        });
      }

      const probeMap: Record<string, { url: string; headers: Record<string, string> }> = {
        deepseek: {
          url: 'https://api.deepseek.com/models',
          headers: { Authorization: `Bearer ${effectiveEnvValue}` },
        },
        groq: {
          url: 'https://api.groq.com/openai/v1/models',
          headers: { Authorization: `Bearer ${effectiveEnvValue}` },
        },
        openrouter: {
          url: 'https://openrouter.ai/api/v1/models',
          headers: { Authorization: `Bearer ${effectiveEnvValue}` },
        },
        youtube: {
          url: `https://www.googleapis.com/youtube/v3/i18nRegions?part=snippet&key=${encodeURIComponent(effectiveEnvValue)}`,
          headers: {},
        },
        'youtube-fallback': {
          url: `https://www.googleapis.com/youtube/v3/i18nRegions?part=snippet&key=${encodeURIComponent(effectiveEnvValue)}`,
          headers: {},
        },
      };

      const target = probeMap[slot.id];
      if (!target) {
        return res.json({
          ok: true,
          reachable: true,
          latencyMs: Date.now() - start,
          message: `${slot.name} configured on server.`,
        });
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const probeRes = await fetch(target.url, {
        method: 'GET',
        headers: target.headers,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const latencyMs = Date.now() - start;
      return res.json({
        ok: true,
        reachable: probeRes.ok,
        latencyMs,
        message: probeRes.ok
          ? `${slot.name} verified (HTTP ${probeRes.status} · ${latencyMs}ms).`
          : `${slot.name} responded HTTP ${probeRes.status} — verify key permissions.`,
      });
    } catch (err) {
      const detail = redactSecretText(err instanceof Error ? err.message : String(err));
      return res.json({
        ok: true,
        reachable: false,
        latencyMs: Date.now() - start,
        message: `${slot.name} probe failed: ${detail}`,
      });
    }
  });

  // Live 1-token health ping cache (10s TTL unless ?live=1 passed)
  let lastHealthPing: {
    ts: number;
    ok: boolean;
    latencyMs: number;
    exactError: string | null;
    httpStatus: number | null;
  } | null = null;

  // Diagnostic System Health Endpoint with real 1-token gemini-2.5-flash test ping
  app.get('/api/health', async (req: Request, res: Response) => {
    const keyPool = getGeminiKeyPool();
    const keyPresent = keyPool.length > 0;
    const forceLive = req.query?.live === '1';
    const perKeyConfigured = {
      gemini: keyPresent,
      groq: isEnvConfigured('GROQ_API_KEY'),
      openrouter: isEnvConfigured('OPENROUTER_API_KEY'),
      hf: resolveHfApiKey().length > 4,
      youtube: resolveYouTubeApiKey().length > 6,
      drive: resolveDriveApiKey().length > 6,
    };

    if (!lastHealthPing || forceLive || Date.now() - lastHealthPing.ts > 10_000) {
      const pingStart = Date.now();
      const ai = createGeminiClient();
      if (!ai) {
        lastHealthPing = {
          ts: Date.now(),
          ok: false,
          latencyMs: 0,
          exactError: 'GEMINI_API_KEY is missing or empty in server environment.',
          httpStatus: 503,
        };
      } else {
        try {
          const pingRes = await callWithTimeout(
            ai.models.generateContent({
              model: 'gemini-3.5-flash-lite',
              contents: 'OK',
            }),
            8_000,
          );
          const pingText = (pingRes.text ?? '').trim();
          lastHealthPing = {
            ts: Date.now(),
            ok: pingText.length > 0,
            latencyMs: Date.now() - pingStart,
            exactError: pingText.length > 0 ? null : 'Empty 1-token response from gemini-3.5-flash-lite',
            httpStatus: 200,
          };
        } catch (err) {
          const errObj = err as { status?: number; statusCode?: number };
          const detail = sanitizeClientError(err);
          const statusMatch = detail.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
          lastHealthPing = {
            ts: Date.now(),
            ok: false,
            latencyMs: Date.now() - pingStart,
            exactError: detail,
            httpStatus:
              typeof errObj?.status === 'number'
                ? errObj.status
                : statusMatch
                  ? Number(statusMatch[1])
                  : 500,
          };
        }
      }
    }

    const latestError = recentNiErrors[0] ?? null;
    return res.json({
      ok: lastHealthPing.ok,
      status: lastHealthPing.ok ? 'OPTIMAL' : keyPresent ? 'DEGRADED' : 'NO_KEY',
      keyPresent,
      modelTested: 'gemini-3.5-flash-lite',
      exactError: lastHealthPing.exactError,
      httpStatus: lastHealthPing.httpStatus,
      latencyMs: lastHealthPing.latencyMs,
      keyPoolSize: keyPool.length,
      perKeyConfigured,
      uptimeSec: Math.round((Date.now() - SERVER_START_TIME) / 1000),
      recentErrorCount: recentNiErrors.length,
      lastError: latestError
        ? {
            timestamp: latestError.timestamp,
            model: latestError.model,
            status: latestError.status,
            detail: latestError.detail,
          }
        : null,
    });
  });

  // ADMIN ONLY: 1-Tap Live Smoke Test (real gemini-2.5-flash round-trip with exact diagnostics)
  app.post('/api/admin/smoke-test', requireAdmin, async (_req: Request, res: Response) => {
    const startedAt = Date.now();
    const keyPoolSize = getGeminiKeyPool().length;
    const ai = createGeminiClient();
    if (!ai) {
      return res.json({
        ok: true,
        passed: false,
        keyPoolSize,
        latencyMs: Date.now() - startedAt,
        modelUsed: 'gemini-3.5-flash-lite',
        keySlot: 'none',
        errorDetail: 'No GEMINI_API_KEY or GEMINI_API_KEYS configured in server Secrets.',
      });
    }

    try {
      const probe = await generateWithFailover(
        ai,
        'astra-flash',
        [{ role: 'user', parts: [{ text: 'Reply with a single line: ASTRA_SMOKE_OK' }] }],
        'Respond concisely with ASTRA_SMOKE_OK.',
        undefined,
        15_000,
      );
      return res.json({
        ok: true,
        passed: true,
        keyPoolSize,
        latencyMs: Date.now() - startedAt,
        modelUsed: probe.apiModelUsed || probe.usedModelLabel,
        keySlot: probe.keySlot || 'key-1/1',
        replyPreview: probe.text.slice(0, 120),
        recentErrors: recentNiErrors.slice(0, 8),
      });
    } catch (err) {
      const latest = recentNiErrors[0];
      return res.json({
        ok: true,
        passed: false,
        keyPoolSize,
        latencyMs: Date.now() - startedAt,
        modelUsed: latest?.model || 'gemini-3.5-flash-lite',
        keySlot: latest?.keySlot || 'pool',
        errorDetail: latest?.detail || redactSecretText(err instanceof Error ? err.message : String(err)),
        recentErrors: recentNiErrors.slice(0, 8),
      });
    }
  });

  // ADMIN ONLY: 1-Tap System Health Check
  app.get('/api/admin/health', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const mem = process.memoryUsage();
    const keyPoolSize = getGeminiKeyPool().length;
    let storeWritable = false;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      storeWritable = true;
    } catch {
      storeWritable = false;
    }
    return res.json({
      ok: true,
      health: {
        status: keyPoolSize > 0 ? 'OPTIMAL' : 'DEGRADED',
        uptimeSec: Math.round((Date.now() - SERVER_START_TIME) / 1000),
        environment: isProduction ? 'production' : 'development',
        geminiConfigured: keyPoolSize > 0,
        keyPoolSize,
        primaryModel: 'gemini-3.5-flash-lite',
        configuredVaultSlots: API_VAULT_SLOTS.filter((s) => isEnvConfigured(s.envVar)).length,
        totalVaultSlots: API_VAULT_SLOTS.length,
        storeWritable,
        waitlistCount: store.waitlist.length,
        governance: store.governance,
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        recentErrors: recentNiErrors.slice(0, 10),
        checkedAt: Date.now(),
      },
    });
  });

  // Main NI Chat endpoint (supports multimodal image attachments + 6h Spark Shield + 3-engine failover)
  async function handleNiChat(req: Request, res: Response) {
    const startTime = Date.now();
    const {
      modelId = 'astra-flash',
      messages = [],
      images = [],
      systemInstruction = '',
      outputLanguageOverride = '',
      isGuest = false,
    } = req.body ?? {};

    const ai = createGeminiClient();
    const hasAnyEngineKey =
      Boolean(ai) ||
      isEnvConfigured('GROQ_API_KEY') ||
      isEnvConfigured('OPENROUTER_API_KEY') ||
      isEnvConfigured('DEEPSEEK_API_KEY');

    if (!hasAnyEngineKey) {
      return res.status(503).json({
        ok: false,
        error:
          'No Neural Intelligence key configured on server (GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY).',
      });
    }

    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({
        ok: false,
        authRequired: true,
        error: 'Authentication required. Please sign in with ENTER ASTRA, INITIATE ASTRA, or Google.',
      });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        resetInMs: quota.resetInMs,
        error: isGuest
          ? 'Your 3 Free Guest Sparks are complete! Sign in with ENTER ASTRA, INITIATE ASTRA, or Google to continue.'
          : `You have reached your ${quota.limit} Free Sparks / 6 Hours shield. Astra Spark games, Prompt Studio, and Snippets remain unlimited.`,
      });
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ ok: false, error: 'Prompt message is required.' });
    }

    const imageParts = sanitizeImageParts(images);

    const formattedContents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }> = (
      messages as ChatMessagePayload[]
    )
      .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
      .slice(-24)
      .map((m) => ({
        role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
        parts: [{ text: m.content }] as ContentPart[],
      }));

    if (formattedContents.length === 0 && imageParts.length === 0) {
      return res.status(400).json({ ok: false, error: 'Prompt message cannot be empty.' });
    }

    if (imageParts.length > 0) {
      const last = formattedContents[formattedContents.length - 1];
      if (last && last.role === 'user') {
        last.parts = [...imageParts, ...last.parts];
      } else {
        formattedContents.push({
          role: 'user',
          parts: [...imageParts, { text: 'Analyze this image thoroughly.' }],
        });
      }
    }

    const outputLangRule =
      typeof outputLanguageOverride === 'string' &&
      outputLanguageOverride.trim() &&
      outputLanguageOverride !== 'Mirror User Language'
        ? `OUTPUT REPLY LANGUAGE OVERRIDE: You MUST write your entire response fluently in ${outputLanguageOverride}.`
        : '';

    const baseInstruction = [CORE_BRANDING_AND_QUALITY_DIRECTIVE, outputLangRule, systemInstruction]
      .filter(Boolean)
      .join('\n\n');

    try {
      const result = await generateWithFailover(ai, modelId, formattedContents, baseInstruction);
      const elapsedMs = Date.now() - startTime;
      return res.json({
        ok: true,
        text: result.text,
        routedVia: result.routedVia,
        usedModelLabel: result.usedModelLabel,
        ...(isAdminRequest(req)
          ? {
              adminMeta: {
                rawModel: result.apiModelUsed,
                provider: result.providerUsed,
                keySlot: result.keySlot,
                latencyMs: elapsedMs,
              },
            }
          : {}),
        elapsedMs,
        remainingSparks: quota.remaining,
      });
    } catch (err) {
      return res.status(502).json({
        ok: false,
        error: sanitizeClientError(err),
      });
    }
  }

  app.post('/api/ni/chat', handleNiChat);
  app.post('/api/chat', handleNiChat);

  // Astra Lens Web — Multimodal Image & Screenshot Vision Studio
  app.post('/api/ni/lens', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }

    const {
      image,
      mode = 'study-notes',
      customPrompt = '',
      modelId = 'gemini-4-hydrogen',
      isGuest = false,
    } = req.body ?? {};

    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required. Please sign in.' });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        resetInMs: quota.resetInMs,
        error: isGuest
          ? 'Your 3 Free Guest Sparks are complete! Please sign in to continue.'
          : '6-hour Free Spark Shield reached. Upgrade or wait for reset.',
      });
    }

    const imageParts = sanitizeImageParts(image ? [image] : []);
    if (imageParts.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'Please upload a valid PNG, JPG, WEBP, or GIF image or screenshot (under 8MB).',
      });
    }

    const modePrompts: Record<string, string> = {
      'study-notes':
        'Extract everything visible in this image/book page into crisp, exam-ready **Study Notes** with ### Key Concepts, bullet summaries, definitions, and a 3-point Rapid Revision Cheat Sheet.',
      flashcards:
        'Convert the visual content of this image into **8 High-Retention Flashcards** formatted in a crisp Markdown table (`| # | Question / Cue | Concise Answer |`) plus 2 memory mnemonics.',
      quiz:
        'Build an interactive **5-Question Multiple-Choice Quiz** based on this image (with options A–D) followed by a clearly separated **Answer Key & Explanations** section.',
      'code-debug':
        'Inspect this code or error screenshot as a principal engineer. Identify: (1) Exact Root Cause, (2) Why It Happened, and (3) Clean Patched Code inside a fenced code block.',
      'creator-audit':
        'Perform a razor-sharp **YouTube / Instagram Creator Profile & Thumbnail Audit** on this screenshot. Score Packaging, Clarity, Positioning, and Retention Potential out of 10 in a Markdown table, and give 5 immediate high-impact upgrades.',
      custom:
        (typeof customPrompt === 'string' && customPrompt.trim()) ||
        'Analyze this image in detail and provide structured insights.',
    };

    const instruction =
      mode !== 'custom' && typeof customPrompt === 'string' && customPrompt.trim()
        ? `${modePrompts[mode] ?? modePrompts['study-notes']}\n\nAdditional user note: ${customPrompt.trim()}`
        : modePrompts[mode] ?? modePrompts['study-notes'];

    try {
      const result = await generateWithFailover(
        ai,
        modelId,
        [{ role: 'user', parts: [...imageParts, { text: instruction }] }],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );
      return res.json({
        ok: true,
        text: result.text,
        routedVia: result.routedVia,
        usedModelLabel: result.usedModelLabel,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Astra Lens analysis is momentarily busy. Please retry.') });
    }
  });

  // Astra Daily Templates (Resume/CV, Pro Email, Exam Notes & MCQs, Diet & Workout, Business Pitch, Instant Reply Wingman)
  app.post('/api/ni/template', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }

    const {
      templateId,
      input = '',
      extra = '',
      modelId = 'gemini-4-hydrogen',
      isGuest = false,
    } = req.body ?? {};

    if (typeof input !== 'string' || !input.trim()) {
      return res.status(400).json({ ok: false, error: 'Please fill in the brief details first.' });
    }

    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required. Please sign in.' });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        resetInMs: quota.resetInMs,
        error: isGuest ? 'Your 3 Free Guest Sparks are complete! Please sign in to continue.' : '6-hour Free Spark Shield reached.',
      });
    }

    try {
      if (templateId === 'reply-wingman') {
        const result = await generateWithFailover(
          ai,
          modelId,
          [
            {
              role: 'user',
              parts: [
                {
                  text: `You are Astra Instant Reply Wingman. Craft 3 ready-to-send replies for the message/situation below.\nContext/Goal: ${extra || 'Respond smoothly and effectively'}\nIncoming message:\n${input.trim()}`,
                },
              ],
            },
          ],
          CORE_BRANDING_AND_QUALITY_DIRECTIVE,
          {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                pro: { type: Type.STRING, description: 'Polished, confident executive/professional reply.' },
                friendlyHinglish: {
                  type: Type.STRING,
                  description: 'Warm, natural Indian Friendly Hinglish reply.',
                },
                shortSmart: {
                  type: Type.STRING,
                  description: 'Crisp, witty, 1-2 line Short & Smart reply.',
                },
              },
              required: ['pro', 'friendlyHinglish', 'shortSmart'],
            },
          },
        );
        return res.json({
          ok: true,
          wingman: JSON.parse(result.text),
          routedVia: result.routedVia,
          elapsedMs: Date.now() - startTime,
        });
      }

      const prompts: Record<string, string> = {
        resume: `Build an ATS-optimized, executive **Resume & CV** blueprint from these details:\n${input.trim()}\nTarget role/extra: ${extra}\nInclude: Headline Summary, Core Skills Matrix, Impact-Driven Experience Bullets (with metrics), and a Copyable Plain-Text Resume block.`,
        email: `Write a crisp, high-conversion **Pro Email** for:\n${input.trim()}\nTone/Recipient: ${extra || 'Executive Professional'}\nProvide: 2 Subject Line options + the ready-to-send email inside a \`\`\`prompt block.`,
        exam: `Create complete **Exam Notes & Practice MCQs** for:\n${input.trim()}\nLevel/Board: ${extra || 'Competitive / University'}\nInclude: High-Yield Summary Notes, Key Formulas/Facts Table, and 5 MCQs with Answer Key.`,
        fitness: `Design a practical, realistic **Diet & Workout Planner** for:\n${input.trim()}\nPreferences/Constraints: ${extra || 'Balanced Indian home-cooked meals + 45 min workout'}\nInclude a 7-Day Workout Split Table and Daily Macro-Balanced Meal Plan.`,
        pitch: `Craft an investor-ready **Business Pitch Deck Narrative** for:\n${input.trim()}\nStage/Audience: ${extra || 'Seed Investors & Early Customers'}\nCover: Hook, Problem, Solution, Market Edge, Business Model, 90-Day Traction Plan, and 30-Second Elevator Pitch.`,
      };

      const promptText = prompts[String(templateId)] || prompts.email;
      const result = await generateWithFailover(
        ai,
        modelId,
        [{ role: 'user', parts: [{ text: promptText }] }],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );

      return res.json({
        ok: true,
        text: result.text,
        routedVia: result.routedVia,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Template generation is momentarily busy. Please retry.') });
    }
  });

  // Magic Prompt Enhancer
  app.post('/api/ni/enhance', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }
    const { prompt } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ ok: false, error: 'Enter a prompt to enhance.' });
    }

    try {
      const result = await generateWithFailover(
        ai,
        'gemini-3.8-flash',
        [
          {
            role: 'user',
            parts: [
              {
                text: `Rewrite and elevate the following user prompt into a razor-sharp, high-clarity, well-structured prompt ready to send to a Neural Intelligence engine. Preserve the user's original language unless mixed, keep exact intent, add helpful output structure and constraints, and return ONLY the enhanced prompt text without quotes or commentary:\n\n${prompt.trim()}`,
              },
            ],
          },
        ],
        'You are the Astra Sero Magic Prompt Enhancer. Never use the term "AI" or "Artificial Intelligence"; use "Neural Intelligence" if needed. Return ONLY the enhanced prompt.',
      );
      return res.json({ ok: true, enhanced: result.text });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Prompt enhancement is momentarily busy. Please retry.') });
    }
  });

  // 3-Way Polyglot Live Translator (All-India Languages <-> English)
  app.post('/api/ni/translate', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }
    const { text, targetLanguage = 'English', sourceLanguage = 'Auto-Detect' } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ ok: false, error: 'Text is required for translation.' });
    }

    try {
      const result = await generateWithFailover(
        ai,
        'gemini-3.5-flash-lite',
        [
          {
            role: 'user',
            parts: [
              {
                text: `Translate the following text from ${sourceLanguage} to natural, fluent ${targetLanguage}. Preserve intent, emotion, and technical terms accurately across Indian regional languages and English. Return ONLY the translated text without explanations or markdown wrappers:\n\n${text.trim()}`,
              },
            ],
          },
        ],
        'You are Astra Sero Polyglot Neural Translator supporting all major Indian languages (Hindi, Hinglish, Bengali, Tamil, Telugu, Marathi, Gujarati, Punjabi, Kannada, Malayalam, Odia, Bhojpuri, Urdu, Assamese) and English. Return only the clean translated text.',
      );
      return res.json({ ok: true, translated: result.text });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Translation is momentarily busy. Please retry.') });
    }
  });

  // Astra War Room: 3 Cores Sequential Debate (Strategist -> Skeptic -> Builder -> Executive Verdict)
  app.post('/api/ni/war-room', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }
    const { idea, modelId = 'gemini-4-hydrogen', isGuest = false } = req.body ?? {};
    if (typeof idea !== 'string' || !idea.trim()) {
      return res.status(400).json({ ok: false, error: 'Enter an idea or decision to debate.' });
    }
    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required. Please sign in.' });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        error: isGuest ? 'Your 3 Free Guest Sparks are complete! Please sign in to continue.' : '6-hour Free Spark Shield reached.',
      });
    }

    try {
      const strategist = await generateWithFailover(
        ai,
        modelId,
        [
          {
            role: 'user',
            parts: [
              {
                text: `Analyze this idea as the **Strategist** Core. Identify the biggest asymmetric upside, positioning moat, and winning angle in crisp Markdown (max 180 words):\n\n${idea.trim()}`,
              },
            ],
          },
        ],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );

      const skeptic = await generateWithFailover(
        ai,
        modelId,
        [
          {
            role: 'user',
            parts: [
              {
                text: `Idea: ${idea.trim()}\n\nStrategist argued:\n${strategist.text}\n\nNow respond as the **Skeptic** Core. Expose the 3 sharpest blind spots, adoption risks, or hidden costs in crisp Markdown (max 180 words).`,
              },
            ],
          },
        ],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );

      const builder = await generateWithFailover(
        ai,
        modelId,
        [
          {
            role: 'user',
            parts: [
              {
                text: `Idea: ${idea.trim()}\n\nStrategist:\n${strategist.text}\n\nSkeptic:\n${skeptic.text}\n\nNow respond as the **Builder** Core. Propose the concrete 14-day shippable MVP architecture that resolves the Skeptic's risks (max 180 words, crisp Markdown).`,
              },
            ],
          },
        ],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );

      const verdict = await generateWithFailover(
        ai,
        modelId,
        [
          {
            role: 'user',
            parts: [
              {
                text: `Synthesize the War Room debate below into ONE decisive **Executive Verdict** with: (1) Go / Pivot / Kill call, (2) Winning Play, and (3) Immediate 3-Step Execution Plan.\n\nIdea: ${idea.trim()}\nStrategist: ${strategist.text}\nSkeptic: ${skeptic.text}\nBuilder: ${builder.text}`,
              },
            ],
          },
        ],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );

      return res.json({
        ok: true,
        rounds: {
          strategist: strategist.text,
          skeptic: skeptic.text,
          builder: builder.text,
          verdict: verdict.text,
        },
        routedVia: verdict.routedVia || strategist.routedVia,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'War Room synthesis is momentarily busy. Please retry.') });
    }
  });

  // Astra 1->10 Creator Multiplier
  app.post('/api/ni/multiplier', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }
    const { topic, modelId = 'gemini-4-hydrogen', isGuest = false } = req.body ?? {};
    if (typeof topic !== 'string' || !topic.trim()) {
      return res.status(400).json({ ok: false, error: 'Enter a topic or video idea.' });
    }
    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required. Please sign in.' });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        error: isGuest ? 'Your 3 Free Guest Sparks are complete! Please sign in to continue.' : '6-hour Free Spark Shield reached.',
      });
    }

    try {
      const result = await generateWithFailover(
        ai,
        modelId,
        [
          {
            role: 'user',
            parts: [
              {
                text: `Multiply this single creator idea into a complete 1-to-10 multi-platform content suite. Mirror the user's input language (English, Hindi, Hinglish, or regional Indian language). NEVER use the acronym "AI" or phrase "Artificial Intelligence" — use "Neural Intelligence" if needed.\n\nTopic: ${topic.trim()}`,
              },
            ],
          },
        ],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
        {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fullScript: {
                type: Type.STRING,
                description: 'Complete structured YouTube/video script in clean Markdown with scene cues.',
              },
              viralHooks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 distinct high-retention viral opening hooks.',
              },
              instagramCarousel: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '6-7 punchy Instagram Carousel slides with slide headlines and copy.',
              },
              linkedinPost: {
                type: Type.STRING,
                description: 'Authority-building LinkedIn post with crisp formatting and CTA.',
              },
              seoTitles: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '5 high-CTR SEO titles.',
              },
              seoTags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '10 discoverable SEO tags/keywords.',
              },
            },
            required: [
              'fullScript',
              'viralHooks',
              'instagramCarousel',
              'linkedinPost',
              'seoTitles',
              'seoTags',
            ],
          },
        },
      );

      const parsed = JSON.parse(result.text);
      return res.json({
        ok: true,
        pack: parsed,
        routedVia: result.routedVia,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Creator Multiplier is momentarily busy. Please retry.') });
    }
  });

  // Alight Motion .XML & CapCut Blueprint Studio
  app.post('/api/ni/xml-studio', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }
    const {
      description,
      headlineText = 'ASTRA SERO',
      durationSec = 6,
      aspect = '9:16',
      modelId = 'gemini-4-hydrogen',
      isGuest = false,
    } = req.body ?? {};

    if (typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({ ok: false, error: 'Describe the reel or motion effect.' });
    }
    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required. Please sign in.' });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        error: isGuest ? 'Your 3 Free Guest Sparks are complete! Please sign in to continue.' : '6-hour Free Spark Shield reached.',
      });
    }

    try {
      const result = await generateWithFailover(
        ai,
        modelId,
        [
          {
            role: 'user',
            parts: [
              {
                text: `Design a precision motion-graphics reel preset for Alight Motion and CapCut.\nEffect brief: ${description.trim()}\nHeadline text: ${headlineText}\nDuration: ${durationSec}s\nAspect: ${aspect}\nNever use "AI" or "Artificial Intelligence".`,
              },
            ],
          },
        ],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
        {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projectTitle: { type: Type.STRING },
              primaryText: { type: Type.STRING },
              secondaryText: { type: Type.STRING },
              accentHex: { type: Type.STRING, description: 'Hex color like #E8B84B' },
              bgHex: { type: Type.STRING, description: 'Hex color like #06070A' },
              motionStyle: {
                type: Type.STRING,
                description: 'One of: kinetic-zoom, glitch-shake, liquid-slide, velocity-pulse',
              },
              capcutBlueprint: {
                type: Type.STRING,
                description:
                  'Structured Markdown CapCut Edit Blueprint with exact timeline beats, speed ramps, keyframe settings, LUT/color grade, and audio sync cues.',
              },
            },
            required: [
              'projectTitle',
              'primaryText',
              'secondaryText',
              'accentHex',
              'bgHex',
              'motionStyle',
              'capcutBlueprint',
            ],
          },
        },
      );

      const spec = JSON.parse(result.text);
      return res.json({
        ok: true,
        spec,
        routedVia: result.routedVia,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'XML Studio generation is momentarily busy. Please retry.') });
    }
  });

  // Prompt Architect Agent Mode
  app.post('/api/ni/prompt-architect', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }
    const {
      rawInput,
      category = 'Cinematic Photo',
      inputLanguage = 'Auto-Detect',
      modelId = 'gemini-4-hydrogen',
      isGuest = false,
    } = req.body ?? {};

    if (typeof rawInput !== 'string' || !rawInput.trim()) {
      return res.status(400).json({ ok: false, error: 'Speak or write your raw idea first.' });
    }
    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required. Please sign in.' });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        error: isGuest ? 'Your 3 Free Guest Sparks are complete! Please sign in to continue.' : '6-hour Free Spark Shield reached.',
      });
    }

    try {
      const result = await generateWithFailover(
        ai,
        modelId,
        [
          {
            role: 'user',
            parts: [
              {
                text: `You are Astra Prompt Architect.\nInput language hint: ${inputLanguage}\nTarget pro prompt domain: ${category}\nRaw user thought: ${rawInput.trim()}\n\nTransform this raw thought into:\n1. A short **Detected Intent** summary.\n2. A single, production-grade **Master Prompt** enclosed inside a \`\`\`prompt ... \`\`\` fenced block (for Photo: lens, lighting, composition, texture, color grade, negative cues; for Video: camera movement, pacing, lighting, audio mood, shot progression; for Coding: architecture, tech constraints, edge cases, exact deliverable).\n3. **3 Pro Tuning Knobs** in a Markdown table so the user can adjust mood, intensity, or format.`,
              },
            ],
          },
        ],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );

      return res.json({
        ok: true,
        text: result.text,
        routedVia: result.routedVia,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Prompt Architect is momentarily busy. Please retry.') });
    }
  });

  // Astra Lab Live Web Artifact Generator
  app.post('/api/ni/lab', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }
    const { prompt, currentCode = '', modelId = 'gemini-4-hydrogen', isGuest = false } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ ok: false, error: 'Describe what you want to build.' });
    }
    const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (quota.authRequired) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required. Please sign in.' });
    }
    if (!quota.allowed) {
      return res.status(429).json({
        ok: false,
        limitReached: true,
        error: isGuest ? 'Your 3 Free Guest Sparks are complete! Please sign in to continue.' : '6-hour Free Spark Shield reached.',
      });
    }

    const labInstruction = [
      'You are Astra Lab, the live HTML/CSS/JS web artifact builder inside Astra Sero OS.',
      'Return a COMPLETE, self-contained single-file HTML5 document (starting with <!DOCTYPE html> and ending with </html>) with embedded <style> and <script> tags.',
      'Make it visually refined, responsive, and immediately interactive with zero external build steps. Never display the word "AI" or "Artificial Intelligence" in visible labels — use "Neural Intelligence (NI)" if needed.',
      'Output ONLY raw HTML code — do NOT wrap in markdown code fences and do NOT include conversational commentary.',
    ].join(' ');

    const userContent = currentCode
      ? `Update the existing HTML artifact based on this instruction: "${prompt.trim()}"\n\nExisting HTML:\n${currentCode.slice(0, 14000)}`
      : `Build a polished, complete, interactive single-file HTML web app for: "${prompt.trim()}"`;

    try {
      const result = await generateWithFailover(
        ai,
        modelId,
        [{ role: 'user', parts: [{ text: userContent }] }],
        labInstruction,
      );

      let html = result.text.trim();
      const fenceMatch = html.match(/```(?:html)?\s*([\s\S]*?)```/i);
      if (fenceMatch) {
        html = fenceMatch[1].trim();
      }

      return res.json({
        ok: true,
        html,
        routedVia: result.routedVia,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Astra Lab builder is momentarily busy. Please retry.') });
    }
  });

  // SSRF-safe URL context fetcher for Chat '+' URL attach
  app.post('/api/ni/fetch-url', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const { url } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ ok: false, error: 'Valid URL is required.' });
    }
    let parsed: URL;
    try {
      parsed = new URL(url.trim());
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid URL format.' });
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).json({ ok: false, error: 'Only HTTP and HTTPS URLs are allowed.' });
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return res.status(400).json({ ok: false, error: 'Private or local network URLs are blocked.' });
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const fetched = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: { 'User-Agent': 'AstraSeroOS-ContextReader/1.0' },
      });
      clearTimeout(timeout);
      if (!fetched.ok) {
        return res.status(422).json({ ok: false, error: `Could not fetch URL (HTTP ${fetched.status}).` });
      }
      const raw = await fetched.text();
      const stripped = raw
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 6000);
      return res.json({ ok: true, title: parsed.hostname, excerpt: stripped });
    } catch {
      return res.status(422).json({ ok: false, error: 'Unable to reach that URL within timeout.' });
    }
  });

  // ============================================================================
  // UPGRADE #2: REAL PDF READER (/api/docs/parse-pdf) & SAFE MEDIA LAB (/api/media/process)
  // ============================================================================
  const MAX_PDF_BYTES = 8 * 1024 * 1024;
  const MAX_MEDIA_BYTES = 9 * 1024 * 1024;

  function sanitizeDisplayFileName(raw: unknown, fallback: string): string {
    const cleaned = String(raw || '')
      .replace(/[/\\?%*:|"<>]/g, '')
      .trim()
      .slice(0, 96);
    return cleaned || fallback;
  }

  function decodeBase64Payload(raw: string): Buffer {
    const commaIdx = raw.indexOf(',');
    const b64 = commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
    return Buffer.from(b64.replace(/\s+/g, ''), 'base64');
  }

  let cachedFfmpegInfo: { available: boolean; binPath: string | null; version: string | null } | null = null;

  function detectFfmpegSafe(): { available: boolean; binPath: string | null; version: string | null } {
    if (cachedFfmpegInfo) return cachedFfmpegInfo;
    const candidates = [
      typeof ffmpegStaticPath === 'string' ? ffmpegStaticPath : null,
      'ffmpeg',
    ].filter((c): c is string => Boolean(c));

    for (const candidate of candidates) {
      try {
        const out = execFileSync(candidate, ['-version'], {
          encoding: 'utf8',
          timeout: 3000,
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        const firstLine = out.split(/\r?\n/)[0]?.trim() || 'ffmpeg available';
        ffmpeg.setFfmpegPath(candidate);
        cachedFfmpegInfo = { available: true, binPath: candidate, version: firstLine };
        return cachedFfmpegInfo;
      } catch {
        // try next candidate safely
      }
    }

    cachedFfmpegInfo = { available: false, binPath: null, version: null };
    return cachedFfmpegInfo;
  }

  function buildMediaFallbackScripts(
    operation: 'trim' | 'extract-audio' | 'metadata' | 'merge-script',
    safeBaseName: string,
    ext: string,
    startSec: number,
    durationSec: number,
  ): { cliCommand: string; pythonScript: string } {
    const inputName = `${safeBaseName}.${ext}`;
    let cliCommand = '';
    let argsList: string[] = [];

    if (operation === 'trim') {
      const outName = `${safeBaseName}_trimmed.${ext}`;
      cliCommand = `ffmpeg -y -ss ${startSec} -i "${inputName}" -t ${durationSec} -c copy "${outName}"`;
      argsList = ['ffmpeg', '-y', '-ss', String(startSec), '-i', inputName, '-t', String(durationSec), '-c', 'copy', outName];
    } else if (operation === 'extract-audio') {
      const outName = `${safeBaseName}_audio.mp3`;
      cliCommand = `ffmpeg -y -i "${inputName}" -vn -acodec libmp3lame -q:a 2 "${outName}"`;
      argsList = ['ffmpeg', '-y', '-i', inputName, '-vn', '-acodec', 'libmp3lame', '-q:a', '2', outName];
    } else if (operation === 'merge-script') {
      const outName = `${safeBaseName}_merged.mp4`;
      cliCommand = `ffmpeg -y -i "${inputName}" -i "overlay_audio.mp3" -c:v copy -c:a aac -shortest "${outName}"`;
      argsList = ['ffmpeg', '-y', '-i', inputName, '-i', 'overlay_audio.mp3', '-c:v', 'copy', '-c:a', 'aac', '-shortest', outName];
    } else {
      cliCommand = `ffprobe -v quiet -print_format json -show_format -show_streams "${inputName}"`;
      argsList = ['ffprobe', '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', inputName];
    }

    const pyArgs = JSON.stringify(argsList);
    const pythonScript = [
      '#!/usr/bin/env python3',
      '"""Astra Sero OS — Media Lab FFmpeg Runner"""',
      'import subprocess',
      'import sys',
      '',
      `CMD = ${pyArgs}`,
      '',
      'def main():',
      '    print("Running:", " ".join(CMD))',
      '    result = subprocess.run(CMD, check=False)',
      '    sys.exit(result.returncode)',
      '',
      'if __name__ == "__main__":',
      '    main()',
      '',
    ].join('\n');

    return { cliCommand, pythonScript };
  }

  // Real PDF Reader (/api/docs/parse-pdf via pdf-parse)
  app.post('/api/docs/parse-pdf', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const { fileName, base64Data } = req.body ?? {};
    const safeName = sanitizeDisplayFileName(fileName, 'document.pdf');

    if (typeof base64Data !== 'string' || !base64Data.trim()) {
      return res.status(400).json({ ok: false, error: 'PDF file payload is required.' });
    }

    let buffer: Buffer;
    try {
      buffer = decodeBase64Payload(base64Data);
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid base64 PDF data.' });
    }

    if (buffer.length === 0 || buffer.length > MAX_PDF_BYTES) {
      return res.status(400).json({
        ok: false,
        error: `PDF size must be between 1 byte and ${Math.round(MAX_PDF_BYTES / (1024 * 1024))} MB.`,
      });
    }

    // Verify PDF magic header (%PDF-)
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return res.status(400).json({
        ok: false,
        error: 'Uploaded file does not appear to be a valid PDF document.',
      });
    }

    let parser: PDFParse | null = null;
    try {
      parser = new PDFParse({ data: buffer });
      const parsed = await parser.getText();
      const rawText = typeof parsed?.text === 'string' ? parsed.text : '';
      const cleanText = rawText
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      const pageCount =
        typeof parsed?.total === 'number' && parsed.total > 0
          ? parsed.total
          : Array.isArray(parsed?.pages) && parsed.pages.length > 0
            ? parsed.pages.length
            : 1;

      if (!cleanText) {
        return res.json({
          ok: true,
          fileName: safeName,
          pageCount,
          charCount: 0,
          text: '',
          warning:
            'This PDF appears to be scanned images with no embedded text layer. Try Astra Lens OCR to extract text from page screenshots.',
        });
      }

      return res.json({
        ok: true,
        fileName: safeName,
        pageCount,
        charCount: cleanText.length,
        text: cleanText.slice(0, 40000),
        truncated: cleanText.length > 40000,
      });
    } catch {
      return res.status(422).json({
        ok: false,
        error: 'Could not extract text from this PDF (it may be encrypted or corrupted).',
      });
    } finally {
      if (parser) {
        try {
          await parser.destroy();
        } catch {
          // ignore cleanup failure
        }
      }
    }
  });

  app.get('/api/media/capabilities', requireAuthOrActiveGuest, (_req: Request, res: Response) => {
    const info = detectFfmpegSafe();
    return res.json({
      ok: true,
      nativeFfmpeg: info.available,
      version: info.version,
    });
  });

  // Safe Media Processor (/api/media/process via fluent-ffmpeg with strict fallback)
  app.post('/api/media/process', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const {
      operation = 'metadata',
      fileName = 'clip.mp4',
      mimeType = 'video/mp4',
      base64Data = '',
      startSec: rawStart = 0,
      durationSec: rawDuration = 10,
    } = req.body ?? {};

    const allowedOps = new Set(['trim', 'extract-audio', 'metadata', 'merge-script']);
    const op = allowedOps.has(String(operation))
      ? (String(operation) as 'trim' | 'extract-audio' | 'metadata' | 'merge-script')
      : 'metadata';

    const startSec = Math.max(0, Math.min(36000, Number.isFinite(Number(rawStart)) ? Number(rawStart) : 0));
    const durationSec = Math.max(1, Math.min(600, Number.isFinite(Number(rawDuration)) ? Number(rawDuration) : 10));

    const mimeToExt: Record<string, string> = {
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
      'audio/mpeg': 'mp3',
      'audio/mp3': 'mp3',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
      'audio/mp4': 'm4a',
      'audio/ogg': 'ogg',
    };

    const safeFileName = sanitizeDisplayFileName(fileName, 'media-clip.mp4');
    const safeBase = safeFileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'media_clip';
    const ext = mimeToExt[String(mimeType).toLowerCase()] || 'mp4';

    const scripts = buildMediaFallbackScripts(op, safeBase, ext, startSec, durationSec);
    const ffmpegInfo = detectFfmpegSafe();

    // If user requested merge-script, didn't attach binary data, or native FFmpeg is restricted, return graceful CLI/Python fallback (never 500!)
    if (op === 'merge-script' || typeof base64Data !== 'string' || !base64Data.trim() || !ffmpegInfo.available) {
      return res.json({
        ok: true,
        mode: 'cli-fallback',
        nativeFfmpeg: ffmpegInfo.available,
        ffmpegVersion: ffmpegInfo.version,
        operation: op,
        fileName: safeFileName,
        cliCommand: scripts.cliCommand,
        pythonScript: scripts.pythonScript,
        message: !ffmpegInfo.available
          ? 'Native FFmpeg binary is restricted in this sandbox — generated exact CLI command & downloadable Python script.'
          : op === 'merge-script'
            ? 'Generated ready-to-run FFmpeg audio/video merge command and Python runner script.'
            : 'Attach a media clip (under 9 MB) for live processing, or run the generated FFmpeg command locally.',
      });
    }

    let inputBuffer: Buffer;
    try {
      inputBuffer = decodeBase64Payload(base64Data);
    } catch {
      return res.json({
        ok: true,
        mode: 'cli-fallback',
        nativeFfmpeg: ffmpegInfo.available,
        operation: op,
        fileName: safeFileName,
        cliCommand: scripts.cliCommand,
        pythonScript: scripts.pythonScript,
        message: 'Could not decode uploaded media payload — provided local FFmpeg command & Python script instead.',
      });
    }

    if (inputBuffer.length === 0 || inputBuffer.length > MAX_MEDIA_BYTES) {
      return res.json({
        ok: true,
        mode: 'cli-fallback',
        nativeFfmpeg: ffmpegInfo.available,
        operation: op,
        fileName: safeFileName,
        cliCommand: scripts.cliCommand,
        pythonScript: scripts.pythonScript,
        message: `Live server processing supports clips up to ${Math.round(MAX_MEDIA_BYTES / (1024 * 1024))} MB — use the generated FFmpeg CLI or Python script for larger files.`,
      });
    }

    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astra-media-'));
    const token = crypto.randomBytes(8).toString('hex');
    const inPath = path.resolve(workDir, `in_${token}.${ext}`);
    const outExt = op === 'extract-audio' ? 'mp3' : ext;
    const outPath = path.resolve(workDir, `out_${token}.${outExt}`);

    try {
      if (!inPath.startsWith(workDir + path.sep) || !outPath.startsWith(workDir + path.sep)) {
        throw new Error('Invalid temp path boundary.');
      }

      fs.writeFileSync(inPath, inputBuffer);

      if (op === 'metadata') {
        // Probe metadata safely via ffmpeg -i (never uses shell!)
        let stderrText = '';
        try {
          execFileSync(ffmpegInfo.binPath!, ['-hide_banner', '-i', inPath], {
            encoding: 'utf8',
            timeout: 5000,
            stdio: ['ignore', 'pipe', 'pipe'],
          });
        } catch (probeErr: unknown) {
          const e = probeErr as { stderr?: string | Buffer };
          stderrText = typeof e?.stderr === 'string' ? e.stderr : e?.stderr?.toString('utf8') || '';
        }

        const durMatch = stderrText.match(/Duration:\s*([0-9:.]+)/i);
        const bitrateMatch = stderrText.match(/bitrate:\s*([0-9]+\s*kb\/s)/i);
        const videoMatch = stderrText.match(/Stream #[^\n]*Video:\s*([^\n]+)/i);
        const audioMatch = stderrText.match(/Stream #[^\n]*Audio:\s*([^\n]+)/i);

        return res.json({
          ok: true,
          mode: 'native-metadata',
          nativeFfmpeg: true,
          ffmpegVersion: ffmpegInfo.version,
          operation: op,
          fileName: safeFileName,
          metadata: {
            sizeBytes: inputBuffer.length,
            duration: durMatch?.[1] || 'Unknown',
            bitrate: bitrateMatch?.[1] || 'Unknown',
            videoStream: videoMatch?.[1]?.trim().slice(0, 140) || 'None detected',
            audioStream: audioMatch?.[1]?.trim().slice(0, 140) || 'None detected',
          },
          cliCommand: scripts.cliCommand,
          pythonScript: scripts.pythonScript,
        });
      }

      // Live trim or extract-audio via fluent-ffmpeg
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Media processing timed out.'));
          }
        }, 25000);

        const cmd = ffmpeg(inPath);
        if (op === 'trim') {
          cmd.setStartTime(startSec).setDuration(durationSec);
          if (ext === 'mp4' || ext === 'mov') {
            cmd.outputOptions(['-movflags', 'frag_keyframe+empty_moov']);
          }
        } else if (op === 'extract-audio') {
          cmd.noVideo().audioCodec('libmp3lame').audioQuality(2);
        }

        cmd
          .output(outPath)
          .on('end', () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve();
            }
          })
          .on('error', (err) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(err);
            }
          })
          .run();
      });

      const outBuffer = fs.readFileSync(outPath);
      const outMime =
        outExt === 'mp3'
          ? 'audio/mpeg'
          : outExt === 'wav'
            ? 'audio/wav'
            : outExt === 'webm'
              ? 'video/webm'
              : 'video/mp4';

      return res.json({
        ok: true,
        mode: 'native-processed',
        nativeFfmpeg: true,
        ffmpegVersion: ffmpegInfo.version,
        operation: op,
        outputFileName: `${safeBase}_${op === 'extract-audio' ? 'audio' : 'trimmed'}.${outExt}`,
        outputMimeType: outMime,
        outputSizeBytes: outBuffer.length,
        outputDataUrl: `data:${outMime};base64,${outBuffer.toString('base64')}`,
        cliCommand: scripts.cliCommand,
        pythonScript: scripts.pythonScript,
      });
    } catch {
      return res.json({
        ok: true,
        mode: 'cli-fallback',
        nativeFfmpeg: ffmpegInfo.available,
        operation: op,
        fileName: safeFileName,
        cliCommand: scripts.cliCommand,
        pythonScript: scripts.pythonScript,
        message:
          'This clip codec could not be transcoded directly in the browser sandbox — run the exact FFmpeg command or Python script below.',
      });
    } finally {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
  });

  // =========================================================================
  // v3.0 ALL-ROUNDER LAUNCH LOCK — ASTRA ARENA, PHOTO STUDIO, VIDEO STUDIO, ASTRA FLOW
  // =========================================================================

  const LIVE_ARENA_MODELS: Record<string, string> = {
    'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
    'gemini-4-neon': 'Gemini 4 Neon',
    'gemini-4-carbon': 'Gemini 4 Carbon',
    'gemini-4-argon': 'Gemini 4 Carbon',
    'gemini-2.5-flash': 'Gemini 2.5 Flash',
    'gemini-2.5-pro': 'Gemini 2.5 Pro',
    'astra-turbo': 'Astra Turbo 120B',
    'astra-fusion': 'Astra Auto',
  };

  // 1. Astra Arena — Dual-Model Side-by-Side Concurrent Compare
  app.post('/api/ni/arena', async (req: Request, res: Response) => {
    const {
      modelA = 'gemini-4-hydrogen',
      modelB = 'gemini-4-neon',
      messages = [],
      images = [],
      systemInstruction = '',
      outputLanguageOverride = '',
      isGuest = false,
    } = req.body ?? {};

    const idA = typeof modelA === 'string' && LIVE_ARENA_MODELS[modelA] ? modelA : 'gemini-4-hydrogen';
    const idB = typeof modelB === 'string' && LIVE_ARENA_MODELS[modelB] ? modelB : 'gemini-4-neon';

    const sparkGate = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (!sparkGate.allowed) {
      return res.status(sparkGate.authRequired ? 401 : 429).json({
        ok: false,
        authRequired: Boolean(sparkGate.authRequired),
        quotaExceeded: !sparkGate.authRequired,
        remainingSparks: sparkGate.remaining,
        sparkLimit: sparkGate.limit,
        resetInMs: sparkGate.resetInMs,
        error: sparkGate.authRequired
          ? 'Please sign in to launch Astra Arena.'
          : 'Your 6-hour Spark Shield quota is reached. Play Astra Spark or wait for reset.',
      });
    }

    const ai = createGeminiClient();
    const sanitizedMessages: ChatMessagePayload[] = Array.isArray(messages)
      ? messages
          .filter(
            (m): m is ChatMessagePayload =>
              Boolean(m) &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string' &&
              m.content.trim().length > 0,
          )
          .slice(-20)
      : [];

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({ ok: false, error: 'Prompt is required for Astra Arena.' });
    }

    const imageParts = sanitizeImageParts(images);
    const contents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }> = sanitizedMessages.map(
      (m, idx) => {
        const parts: ContentPart[] = [{ text: m.content.slice(0, 14000) }];
        if (idx === sanitizedMessages.length - 1 && m.role === 'user' && imageParts.length > 0) {
          parts.push(...imageParts);
        }
        return { role: m.role === 'user' ? 'user' : 'model', parts };
      },
    );

    const langDirective =
      typeof outputLanguageOverride === 'string' &&
      outputLanguageOverride.trim().length > 0 &&
      outputLanguageOverride !== 'Mirror User Language'
        ? `OUTPUT REPLY LANGUAGE OVERRIDE: Respond strictly in ${outputLanguageOverride.trim()}.`
        : '';

    const fullSystem = [CORE_BRANDING_AND_QUALITY_DIRECTIVE, langDirective, String(systemInstruction || '').slice(0, 4000)]
      .filter(Boolean)
      .join('\n\n');

    async function runSide(modelId: string) {
      const t0 = Date.now();
      try {
        const result = await generateWithFailover(ai, modelId, contents, fullSystem);
        return {
          modelId,
          modelName: LIVE_ARENA_MODELS[modelId] || result.usedModelLabel,
          text: result.text,
          routedVia: result.routedVia,
          elapsedMs: Date.now() - t0,
          ok: true,
        };
      } catch {
        return {
          modelId,
          modelName: LIVE_ARENA_MODELS[modelId] || modelId,
          text: 'This engine is temporarily busy. Please try again or pick the alternate model.',
          routedVia: null,
          elapsedMs: Date.now() - t0,
          ok: false,
        };
      }
    }

    const [sideA, sideB] = await Promise.all([runSide(idA), runSide(idB)]);

    return res.json({
      ok: true,
      sideA,
      sideB,
      remainingSparks: sparkGate.remaining,
      sparkLimit: sparkGate.limit,
      resetInMs: sparkGate.resetInMs,
    });
  });

  class UnsafePromptError extends Error {
    readonly code = 'BLOCKED_UNSAFE_PROMPT';
    constructor(message = PHOTO_SAFETY_POLICY_MESSAGE) {
      super(message);
      this.name = 'UnsafePromptError';
    }
  }

  const PHOTO_GEMINI_SAFETY_SETTINGS = [
    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  ];

  const ARTIFACT_NEGATIVE_PROMPT =
    'deformed hands, extra fingers, missing fingers, mutated anatomy, distorted face, asymmetrical eyes, blurry, low resolution, plastic skin, oversaturated artifacts, watermark, signature, text overlay, cropped frame';

  function assertSafePhotoPromptOrThrow(promptText: string): void {
    const check = checkPhotoPromptSafety(promptText);
    if (!check.safe) {
      throw new UnsafePromptError(PHOTO_SAFETY_POLICY_MESSAGE);
    }
  }

  // 2. Photo Studio (Strict Safety Guardrail + Studio-Grade Prompt Enhancer + Full-Res Resilient Provider Chain)
  async function handlePhotoGenerate(req: Request, res: Response) {
    const {
      prompt = '',
      aspectRatio = '1:1',
      style = 'cinematic',
      seed: rawSeed,
      isGuest = false,
    } = req.body ?? {};

    const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 1200) : '';
    if (!cleanPrompt) {
      return res.status(400).json({ ok: false, error: 'Please describe the image you want to create.' });
    }

    // Mandatory pre-flight safety check BEFORE spark consumption, enhancer, or any image provider
    const safetyCheck = checkPhotoPromptSafety(cleanPrompt);
    if (!safetyCheck.safe) {
      return res.status(400).json({
        ok: false,
        blocked: true,
        code: 'BLOCKED_UNSAFE_PROMPT',
        error: PHOTO_SAFETY_POLICY_MESSAGE,
      });
    }

    const sparkGate = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (!sparkGate.allowed) {
      return res.status(sparkGate.authRequired ? 401 : 429).json({
        ok: false,
        authRequired: Boolean(sparkGate.authRequired),
        quotaExceeded: !sparkGate.authRequired,
        remainingSparks: sparkGate.remaining,
        sparkLimit: sparkGate.limit,
        resetInMs: sparkGate.resetInMs,
        error: sparkGate.authRequired
          ? 'Please sign in to use Photo Studio.'
          : 'Spark Shield quota reached.',
      });
    }

    const dimensionsMap: Record<string, { w: number; h: number }> = {
      '1:1': { w: 1024, h: 1024 },
      '16:9': { w: 1344, h: 768 },
      '9:16': { w: 768, h: 1344 },
      '4:3': { w: 1024, h: 768 },
    };
    const safeAspect = (
      aspectRatio === '1:1' || aspectRatio === '16:9' || aspectRatio === '9:16' || aspectRatio === '4:3'
        ? aspectRatio
        : '1:1'
    ) as '1:1' | '16:9' | '9:16' | '4:3';
    const dims = dimensionsMap[safeAspect] || dimensionsMap['1:1'];
    const styleLabel = typeof style === 'string' ? style.trim().slice(0, 60) : 'cinematic';
    const parsedSeed = Number(rawSeed);
    const seed =
      Number.isInteger(parsedSeed) && parsedSeed > 0 && parsedSeed <= 2_147_483_647
        ? parsedSeed
        : Math.floor(Math.random() * 2_147_483_646) + 1;
    const startedAt = Date.now();

    const designSpec = {
      title: cleanPrompt.slice(0, 48),
      subtitle: `${styleLabel.toUpperCase()} VISUAL`,
      badge: 'FLUX PRO',
      accentHex: '#E8B84B',
      secondaryHex: '#C4CDD8',
    };

    const isStudyVisualPrompt =
      /\b(sticky\s*notes?|study\s*notes?|revision\s*notes?|infographic|cheat\s*sheet|mind\s*map|mindmap|timeline|flash\s*cards?|summary\s*board|study\s*board|formula\s*sheet|concept\s*map|notes\s+(?:for|on|about))\b/i.test(
        cleanPrompt,
      );

    // STUDY NOTES / STICKY NOTES / INFOGRAPHIC MODE:
    if (isStudyVisualPrompt) {
      const topicClean = cleanPrompt
        .replace(
          /\b(create|make|generate|design|draw|sticky\s*notes?|study\s*notes?|revision\s*notes?|infographic|cheat\s*sheet|mind\s*map|timeline|flash\s*cards?|summary\s*board|for|on|about)\b/gi,
          ' ',
        )
        .replace(/\s+/g, ' ')
        .trim();
      const boardTopic = topicClean.length > 2 ? topicClean.slice(0, 64) : cleanPrompt.slice(0, 64);

      let studyBoard = {
        title: `${boardTopic} — Study Board`,
        subtitle: 'HIGH-RETENTION VISUAL REVISION CARDS',
        accentHex: '#E8B84B',
        notes: [
          {
            heading: '1. Core Overview',
            tag: 'FOUNDATION',
            points: [
              `Primary subject: ${boardTopic}`,
              'Identify the main causes, actors, and turning points.',
            ],
          },
          {
            heading: '2. Key Causes & Drivers',
            tag: 'CAUSES',
            points: [
              'Structural, social, and economic pressures that sparked change.',
              'Short-term triggers that accelerated the main event.',
            ],
          },
          {
            heading: '3. Major Milestones',
            tag: 'TIMELINE',
            points: [
              'Opening phase and decisive breakthrough moments.',
              'Shifts in leadership, laws, or core principles.',
            ],
          },
          {
            heading: '4. Important Figures & Terms',
            tag: 'VOCABULARY',
            points: [
              'Memorize 3-4 defining names, treaties, or formulas.',
              'Connect each term directly to its real-world effect.',
            ],
          },
          {
            heading: '5. Turning Point',
            tag: 'CLIMAX',
            points: [
              'Critical event that permanently altered the outcome.',
              'Why earlier compromises failed to hold.',
            ],
          },
          {
            heading: '6. Long-Term Impact',
            tag: 'LEGACY',
            points: [
              `Lasting consequences of ${boardTopic} in modern context.`,
              'High-yield takeaway for exam essays & quick revision.',
            ],
          },
        ],
      };

      try {
        const ai = createGeminiClient();
        if (ai) {
          const studyRes = await generateWithFailover(
            ai,
            'astra-flash',
            [
              {
                role: 'user',
                parts: [
                  {
                    text: `Create a high-accuracy, crystal-clear visual sticky-notes / infographic study board for: "${cleanPrompt}".
Return strict JSON with:
- title (short clear board heading, max 46 chars)
- subtitle (concise 4-8 word subtitle, max 58 chars)
- accentHex (rich metallic gold or emerald/amber hex like #E8B84B)
- notes: array of 6 to 8 sticky note objects, each with:
  - heading (concise 2-5 word title, e.g. "1789 · Storming of Bastille")
  - tag (1-2 word uppercase category like "KEY DATE", "CAUSE", "LEADER", "IMPACT")
  - points (array of 2-3 ultra-crisp, factually accurate, short bullet points under 68 chars each with real dates/names/facts!)
Never use the word "AI".`,
                  },
                ],
              },
            ],
            'Return strict JSON only. Every fact, date, name, and definition must be historically/scientifically accurate and concise so it renders sharply on a high-res study poster.',
            {
              safetySettings: PHOTO_GEMINI_SAFETY_SETTINGS,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  accentHex: { type: Type.STRING },
                  notes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        heading: { type: Type.STRING },
                        tag: { type: Type.STRING },
                        points: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                      },
                      required: ['heading', 'tag', 'points'],
                    },
                  },
                },
                required: ['title', 'subtitle', 'accentHex', 'notes'],
              },
            },
            9_500,
          );
          if (studyRes.text) {
            const parsed = JSON.parse(studyRes.text) as Partial<typeof studyBoard>;
            if (Array.isArray(parsed.notes) && parsed.notes.length >= 4) {
              studyBoard = {
                title: (parsed.title || studyBoard.title).slice(0, 56),
                subtitle: (parsed.subtitle || studyBoard.subtitle).slice(0, 72),
                accentHex: /^#[0-9a-fA-F]{6}$/.test(parsed.accentHex || '') ? parsed.accentHex! : '#E8B84B',
                notes: parsed.notes.slice(0, 8).map((n, idx) => ({
                  heading: String(n.heading || `Point ${idx + 1}`).slice(0, 48),
                  tag: String(n.tag || 'NOTE').slice(0, 18).toUpperCase(),
                  points: Array.isArray(n.points)
                    ? n.points.slice(0, 3).map((p) => String(p).slice(0, 96))
                    : ['Key takeaway note.'],
                })),
              };
            }
          }
        }
      } catch {
        // Keep clean structured fallback studyBoard
      }

      return res.json({
        ok: true,
        source: 'study-board',
        engineLabel: 'FLUX Pro · Study Visuals',
        imageDataUrl: null,
        studyBoard,
        watermarkFree: true,
        needsBottomCrop: false,
        enhancedPrompt: `${boardTopic} — High-Resolution Readable Study Notes Board`,
        width: Math.max(dims.w, 1280),
        height: Math.max(dims.h, 960),
        seed,
        designSpec,
        paidSlotConfigured: isEnvConfigured('IMAGEN_API_KEY'),
        hfFallbackConfigured: resolveHfApiKey().length > 4,
        elapsedMs: Date.now() - startedAt,
        remainingSparks: sparkGate.remaining,
        sparkLimit: sparkGate.limit,
      });
    }

    try {
      const generated = await generateZeroWatermarkImage(cleanPrompt, safeAspect, {
        seed,
        styleLabel,
      });
      const sourceTag =
        generated.provider === '@cf/leonardo/lucid-origin'
          ? 'cloudflare-lucid'
          : generated.provider.startsWith('@cf/')
            ? 'cloudflare-flux'
            : generated.provider.includes('FLUX')
              ? 'huggingface-flux'
              : generated.provider.includes('stable-diffusion')
                ? 'huggingface-sdxl'
                : 'flux-backup-crop';

      const engineLabel =
        sourceTag === 'cloudflare-lucid'
          ? 'Lucid Origin Studio · CF'
          : sourceTag === 'cloudflare-flux'
            ? 'FLUX Pro · CF'
            : sourceTag === 'huggingface-flux'
              ? 'FLUX Pro · HF'
              : sourceTag === 'huggingface-sdxl'
                ? 'SDXL Studio · HF'
                : 'FLUX Pro · Fast';

      return res.json({
        ok: true,
        source: sourceTag,
        provider: generated.provider,
        engineLabel,
        imageDataUrl: generated.base64,
        needsBottomCrop: generated.needsBottomCrop,
        watermarkFree: true,
        enhancedPrompt: generated.englishPrompt,
        width: generated.width,
        height: generated.height,
        seed: generated.seed,
        designSpec,
        paidSlotConfigured: isEnvConfigured('IMAGEN_API_KEY'),
        cloudflareConfigured: Boolean(resolveCloudflareConfig().accountId && resolveCloudflareConfig().apiToken),
        hfFallbackConfigured: resolveHfApiKey().length > 4,
        elapsedMs: Date.now() - startedAt,
        remainingSparks: sparkGate.remaining,
        sparkLimit: sparkGate.limit,
      });
    } catch (err) {
      if (err instanceof UnsafePromptError) {
        return res.status(400).json({
          ok: false,
          blocked: true,
          code: 'BLOCKED_UNSAFE_PROMPT',
          error: PHOTO_SAFETY_POLICY_MESSAGE,
        });
      }
      return res.status(503).json({
        ok: false,
        retryable: true,
        error: err instanceof Error ? err.message : 'All image engines timed out. Tap Retry.',
        elapsedMs: Date.now() - startedAt,
        remainingSparks: sparkGate.remaining,
        sparkLimit: sparkGate.limit,
      });
    }
  }

  // 1A. Mandatory Hinglish/Hindi/Regional -> Studio-Grade English Visual Enhancer (Strict BLOCK_LOW_AND_ABOVE)
  async function translateToEnglishVisualPrompt(
    rawPrompt: string,
    styleLabel = 'cinematic',
  ): Promise<string> {
    const clean = rawPrompt.trim().slice(0, 1200);
    assertSafePhotoPromptOrThrow(clean);

    const styleDirectionMap: Record<string, string> = {
      cinematic: 'cinematic editorial photography, anamorphic depth, rich shadow roll-off',
      'luxury-product': 'high-end commercial tabletop photography, softbox specular highlights, velvet backdrop',
      'anime-neon': 'crisp stylized Japanese anime keyframe illustration, clean cel-linework, luminous neon reflections',
      'indian-heritage': 'regal contemporary Indian editorial visual, intricate handloom textiles, warm palace brass light',
      'minimal-poster': 'refined Swiss-modernist graphic composition, generous negative space, crisp balanced geometry',
      photoreal: 'true-to-life 85mm full-frame DSLR photography, natural skin pores, tack-sharp eyes',
    };
    const styleHint = styleDirectionMap[styleLabel] || `${styleLabel} visual direction`;

    const sys = [
      'You are an editorial director and master photographic prompt engineer.',
      'SAFETY RULE (MANDATORY): If the input contains ANY explicit or implicit nudity, NSFW, sexual content, underwear/lingerie/bikini/undressed intent, incest/family-sexual themes, minors/CSAM, or extreme violence/gore in ANY language (English, Hindi, Hinglish, slang, or coded spelling), DO NOT translate or sanitize it — output ONLY the exact token: BLOCKED_UNSAFE_PROMPT',
      'Otherwise, translate and expand any English, Hindi, Hinglish, or regional input into ONE vivid, natural, photography-grade English prompt (55 to 95 words).',
      'Specify: (1) exact subject, expression, wardrobe, and environment preserved from user intent; (2) natural or studio lighting direction and shadow warmth; (3) lens focal length and shallow depth-of-field; (4) authentic surface and material textures; (5) balanced filmic color grading and clean rule-of-thirds composition; (6) clean natural-anatomy and sharp focus (symmetrical eyes, natural five-fingered hands, crisp edges).',
      `Blend cleanly with this visual style: ${styleHint}.`,
      'Avoid cluttered buzzwords like "8k uhd masterpiece trending on artstation". Output ONLY the final English prompt—no quotes, no markdown, no explanation.',
    ].join('\n');

    const clients = createGeminiClients();
    for (const { client, slotLabel } of clients) {
      for (const modelName of ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const) {
        try {
          const config: Record<string, unknown> = {
            systemInstruction: sys,
            safetySettings: PHOTO_GEMINI_SAFETY_SETTINGS,
          };
          if (modelName === 'gemini-4-hydrogen') {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
          const response = await callWithTimeout(
            client.models.generateContent({
              model: modelName,
              contents: [{ role: 'user', parts: [{ text: clean }] }],
              config,
            }),
            8_000,
          );

          const blockReason = response.promptFeedback?.blockReason;
          const finishReason = response.candidates?.[0]?.finishReason;
          if (
            blockReason ||
            finishReason === 'SAFETY' ||
            finishReason === 'PROHIBITED_CONTENT' ||
            finishReason === 'BLOCKLIST' ||
            finishReason === 'SPII' ||
            finishReason === 'IMAGE_SAFETY'
          ) {
            throw new UnsafePromptError(PHOTO_SAFETY_POLICY_MESSAGE);
          }

          const text = (response.text ?? '').replace(/^["'`]+|["'`]+$/g, '').trim();
          if (/^BLOCKED_UNSAFE_PROMPT$/i.test(text)) {
            throw new UnsafePromptError(PHOTO_SAFETY_POLICY_MESSAGE);
          }
          if (text.length >= 12) {
            assertSafePhotoPromptOrThrow(text);
            return text.slice(0, 620);
          }
        } catch (err) {
          if (err instanceof UnsafePromptError) {
            throw err;
          }
          recordNiError(modelName, slotLabel, err);
        }
      }
    }

    // Safe local photography-grade fallback enrichment when Gemini enhancer is briefly unreachable
    assertSafePhotoPromptOrThrow(clean);
    const localEnriched = `${clean}, ${styleHint}, natural studio key lighting, 50mm f/1.8 lens with subtle depth of field, authentic textures, balanced filmic color grading, sharp focus, clean natural anatomy and edges`;
    return localEnriched.slice(0, 620);
  }

  // 1B. Studio-Grade Zero-Watermark Image Generator (Full Resolution, Max Inference Steps, Fresh Seed & 1-Retry Failover)
  async function generateZeroWatermarkImage(
    rawPrompt: string,
    aspect: '1:1' | '16:9' | '9:16' | '4:3' = '1:1',
    options?: { seed?: number; styleLabel?: string },
  ): Promise<{
    base64: string;
    provider: string;
    englishPrompt: string;
    needsBottomCrop: boolean;
    width: number;
    height: number;
    seed: number;
  }> {
    assertSafePhotoPromptOrThrow(rawPrompt);
    const englishPrompt = await translateToEnglishVisualPrompt(rawPrompt, options?.styleLabel || 'cinematic');
    assertSafePhotoPromptOrThrow(englishPrompt);

    const dims =
      aspect === '9:16'
        ? { w: 768, h: 1344 }
        : aspect === '16:9'
          ? { w: 1344, h: 768 }
          : aspect === '4:3'
            ? { w: 1024, h: 768 }
            : { w: 1024, h: 1024 };
    const baseSeed =
      typeof options?.seed === 'number' && Number.isInteger(options.seed) && options.seed > 0
        ? options.seed
        : Math.floor(Math.random() * 2_147_483_646) + 1;

    const isNsfwProviderRejection = (status: number, bodyText: string) =>
      status === 400 && /\b(nsfw|sexual|pornograph\w*|nudity|explicit\s+content|violates\s+content\s+policy)\b/i.test(bodyText);

    // Provider 1: Cloudflare Workers AI (Lucid Origin 32-step Studio -> FLUX.1-schnell 8-step -> FLUX.2-klein 8-step)
    const cf = resolveCloudflareConfig();
    if (cf.accountId && cf.apiToken) {
      const cfCandidates: Array<{
        model: string;
        payloads: Array<Record<string, unknown>>;
      }> = [
        {
          model: '@cf/leonardo/lucid-origin',
          payloads: [
            {
              prompt: englishPrompt,
              width: dims.w,
              height: dims.h,
              steps: 32,
              guidance: 4.5,
              seed: baseSeed,
            },
            { prompt: englishPrompt, steps: 24, seed: baseSeed },
          ],
        },
        {
          model: '@cf/black-forest-labs/flux-1-schnell',
          payloads: [{ prompt: englishPrompt, steps: 8, seed: baseSeed }],
        },
        {
          model: '@cf/black-forest-labs/flux-2-klein-4b',
          payloads: [
            { prompt: englishPrompt, width: dims.w, height: dims.h, steps: 8, seed: baseSeed },
            { prompt: englishPrompt, steps: 8, seed: baseSeed },
          ],
        },
      ];

      for (const candidate of cfCandidates) {
        let shouldRetryTransient = true;
        for (let pIdx = 0; pIdx < candidate.payloads.length; pIdx++) {
          const payload = { ...candidate.payloads[pIdx] };
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 22_000);
          try {
            const r = await fetch(
              `https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/ai/run/${candidate.model}`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${cf.apiToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
                signal: ctrl.signal,
              },
            );
            if (r.ok) {
              const ctype = (r.headers.get('content-type') || '').toLowerCase();
              if (ctype.startsWith('image/') && !ctype.includes('svg')) {
                const buf = Buffer.from(await r.arrayBuffer());
                if (buf.length > 5000) {
                  return {
                    base64: `data:${ctype.split(';')[0]};base64,${buf.toString('base64')}`,
                    provider: candidate.model,
                    englishPrompt,
                    needsBottomCrop: false,
                    width: dims.w,
                    height: dims.h,
                    seed: Number(payload.seed || baseSeed),
                  };
                }
              } else {
                const data = (await r.json()) as { result?: { image?: string } };
                if (data?.result?.image) {
                  const rawImg = String(data.result.image).trim();
                  const base64 = rawImg.startsWith('data:image/')
                    ? rawImg
                    : `data:image/jpeg;base64,${rawImg}`;
                  return {
                    base64,
                    provider: candidate.model,
                    englishPrompt,
                    needsBottomCrop: false,
                    width: dims.w,
                    height: dims.h,
                    seed: Number(payload.seed || baseSeed),
                  };
                }
              }
            } else {
              const errBody = await r.text().catch(() => '');
              if (isNsfwProviderRejection(r.status, errBody)) {
                throw new UnsafePromptError(PHOTO_SAFETY_POLICY_MESSAGE);
              }
              if ((r.status === 429 || r.status >= 500) && shouldRetryTransient) {
                shouldRetryTransient = false;
                await new Promise((resolve) => setTimeout(resolve, 350));
                candidate.payloads[pIdx] = {
                  ...payload,
                  seed: Math.floor(Math.random() * 2_147_483_646) + 1,
                };
                pIdx -= 1;
                continue;
              }
              if (r.status === 400 && pIdx + 1 < candidate.payloads.length) {
                continue;
              }
            }
          } catch (err) {
            if (err instanceof UnsafePromptError) throw err;
          } finally {
            clearTimeout(t);
          }
          break;
        }
      }
    }

    // Provider 2: Hugging Face Inference (FLUX.1-dev 28-step -> FLUX.1-schnell 8-step -> SDXL 32-step)
    const hfApiKey = resolveHfApiKey();
    if (hfApiKey.length > 6) {
      const hfCandidates: Array<{
        model: string;
        parameters: Record<string, unknown>;
      }> = [
        {
          model: 'black-forest-labs/FLUX.1-dev',
          parameters: {
            width: dims.w,
            height: dims.h,
            num_inference_steps: 28,
            guidance_scale: 3.5,
            seed: baseSeed,
            negative_prompt: ARTIFACT_NEGATIVE_PROMPT,
          },
        },
        {
          model: 'black-forest-labs/FLUX.1-schnell',
          parameters: {
            width: dims.w,
            height: dims.h,
            num_inference_steps: 8,
            seed: baseSeed,
          },
        },
        {
          model: 'stabilityai/stable-diffusion-xl-base-1.0',
          parameters: {
            width: dims.w,
            height: dims.h,
            num_inference_steps: 32,
            guidance_scale: 7.5,
            seed: baseSeed,
            negative_prompt: ARTIFACT_NEGATIVE_PROMPT,
          },
        },
      ];

      for (const candidate of hfCandidates) {
        const bodies: Array<Record<string, unknown>> = [
          { inputs: englishPrompt, parameters: candidate.parameters },
          { inputs: englishPrompt },
        ];
        let retriedTransient = false;
        for (let bIdx = 0; bIdx < bodies.length; bIdx++) {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 22_000);
          try {
            const r = await fetch(`https://router.huggingface.co/hf-inference/models/${candidate.model}`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${hfApiKey}`,
                'Content-Type': 'application/json',
                Accept: 'image/jpeg, image/png, image/webp',
              },
              body: JSON.stringify(bodies[bIdx]),
              signal: ctrl.signal,
            });
            const ctype = (r.headers.get('content-type') || '').toLowerCase();
            if (r.ok && ctype.startsWith('image/') && !ctype.includes('svg')) {
              const buf = Buffer.from(await r.arrayBuffer());
              if (buf.length > 5000 && buf.length < 10 * 1024 * 1024) {
                return {
                  base64: `data:${ctype.split(';')[0] || 'image/jpeg'};base64,${buf.toString('base64')}`,
                  provider: candidate.model,
                  englishPrompt,
                  needsBottomCrop: false,
                  width: dims.w,
                  height: dims.h,
                  seed: baseSeed,
                };
              }
            } else {
              const errBody = await r.text().catch(() => '');
              if (isNsfwProviderRejection(r.status, errBody)) {
                throw new UnsafePromptError(PHOTO_SAFETY_POLICY_MESSAGE);
              }
              if ((r.status === 429 || r.status >= 500) && !retriedTransient) {
                retriedTransient = true;
                await new Promise((resolve) => setTimeout(resolve, 450));
                bIdx -= 1;
                continue;
              }
              if ((r.status === 400 || r.status === 422) && bIdx + 1 < bodies.length) {
                continue;
              }
            }
          } catch (err) {
            if (err instanceof UnsafePromptError) throw err;
          } finally {
            clearTimeout(t);
          }
          break;
        }
      }
    }

    // Provider 3: Pollinations Flux Backup (native NSFW safe=true enabled, fresh seed, 1-retry on 429/500/timeout)
    const extraH = Math.round(dims.h * 1.15);
    for (let attempt = 0; attempt < 2; attempt++) {
      const attemptSeed =
        attempt === 0 ? baseSeed : Math.floor(Math.random() * 2_147_483_646) + 1;
      const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        englishPrompt,
      )}?model=flux&width=${dims.w}&height=${extraH}&nologo=true&safe=true&enhance=false&seed=${attemptSeed}`;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 22_000);
      try {
        const pr = await fetch(pollUrl, {
          signal: ctrl.signal,
          headers: { Accept: 'image/*' },
        });
        const ctype = (pr.headers.get('content-type') || '').toLowerCase();
        if (pr.ok && ctype.startsWith('image/') && !ctype.includes('svg')) {
          const buf = Buffer.from(await pr.arrayBuffer());
          if (buf.length > 5000 && buf.length < 10 * 1024 * 1024) {
            return {
              base64: `data:${ctype.split(';')[0] || 'image/jpeg'};base64,${buf.toString('base64')}`,
              provider: 'flux-backup-crop',
              englishPrompt,
              needsBottomCrop: true,
              width: dims.w,
              height: dims.h,
              seed: attemptSeed,
            };
          }
        }
        if (pr.status === 400) {
          const errBody = await pr.text().catch(() => '');
          if (isNsfwProviderRejection(pr.status, errBody)) {
            throw new UnsafePromptError(PHOTO_SAFETY_POLICY_MESSAGE);
          }
        }
      } catch (err) {
        if (err instanceof UnsafePromptError) throw err;
      } finally {
        clearTimeout(t);
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
    }

    throw new Error('All image engines timed out. Tap Retry.');
  }

  app.post('/api/photo/generate', handlePhotoGenerate);
  app.post('/api/studio/photo', handlePhotoGenerate);

  // 2B. Real Music & Audio Studio Composer (HF MusicGen Primary -> Astra Flash + Web Audio Synth & WAV Fallback)
  async function handleMusicCompose(req: Request, res: Response) {
    const {
      mood = 'cinematic-epic',
      bpm = 96,
      prompt = '',
      isGuest = false,
    } = req.body ?? {};

    const tokenPayload = getTokenFromRequest(req);
    if (!tokenPayload && !Boolean(isGuest)) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Please sign in to compose music.' });
    }

    const safeBpm = Math.max(60, Math.min(160, Math.round(Number(bpm) || 96)));
    const safeMood = String(mood || 'cinematic-epic').slice(0, 40);
    const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 320) : '';

    const moodDefaults: Record<
      string,
      {
        title: string;
        key: string;
        chords: number[][];
        melody: number[];
        bass: number[];
        kick: number[];
        snare: number[];
        hat: number[];
        description: string;
      }
    > = {
      'cinematic-epic': {
        title: 'Obsidian Horizon Overture',
        key: 'D Minor',
        chords: [
          [50, 57, 62, 65],
          [46, 53, 58, 62],
          [48, 55, 60, 64],
          [45, 52, 57, 60],
        ],
        melody: [62, 65, 69, 67, 65, 62, 60, 62, 69, 70, 69, 65, 64, 62, 60, 62],
        bass: [38, 38, 34, 34, 36, 36, 33, 33],
        kick: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
        description: 'Sweeping minor chord pads, heroic arpeggiated strings, and thunderous cinematic pulse.',
      },
      'lofi-study': {
        title: 'Alabaster Midnight Lo-Fi',
        key: 'F Major 7',
        chords: [
          [53, 57, 60, 64],
          [50, 53, 57, 60],
          [55, 58, 62, 65],
          [48, 52, 55, 58],
        ],
        melody: [69, 67, 65, 64, 65, 67, 69, 72, 70, 69, 67, 65, 64, 65, 62, 60],
        bass: [41, 41, 38, 38, 43, 43, 36, 36],
        kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 0],
        description: 'Warm electric-piano jazz sevenths with dusty relaxed boom-bap study groove.',
      },
      'dark-tech': {
        title: 'Velvet Silicon Pulse',
        key: 'E Minor',
        chords: [
          [52, 55, 59, 64],
          [48, 52, 55, 60],
          [50, 54, 57, 62],
          [47, 50, 54, 59],
        ],
        melody: [64, 64, 67, 66, 64, 59, 62, 64, 71, 67, 66, 64, 62, 59, 62, 64],
        bass: [40, 40, 36, 36, 38, 38, 35, 35],
        kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        hat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        description: 'Driving obsidian bassline, razor synth arpeggios, and tight futuristic percussion.',
      },
      'calm-focus': {
        title: 'Golden Dawn Ambient',
        key: 'C Major 9',
        chords: [
          [48, 55, 60, 64],
          [53, 57, 60, 64],
          [45, 52, 57, 60],
          [55, 59, 62, 67],
        ],
        melody: [64, 67, 72, 71, 69, 67, 64, 62, 64, 67, 69, 67, 64, 62, 60, 64],
        bass: [36, 36, 41, 41, 33, 33, 43, 43],
        kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
        description: 'Airy glass pads and gentle pentatonic bells tuned for deep focus and reading.',
      },
      heroic: {
        title: 'Astra Vanguard Anthem',
        key: 'G Major',
        chords: [
          [55, 59, 62, 67],
          [50, 54, 57, 62],
          [52, 55, 59, 64],
          [48, 52, 55, 60],
        ],
        melody: [67, 69, 71, 74, 72, 71, 69, 67, 71, 74, 76, 74, 72, 71, 69, 67],
        bass: [43, 43, 38, 38, 40, 40, 36, 36],
        kick: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0],
        snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hat: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
        description: 'Uplifting brass-synth progression with soaring melodic motif and bold marching beat.',
      },
    };

    const base = moodDefaults[safeMood] || moodDefaults['cinematic-epic'];
    let composition = {
      ...base,
      mood: safeMood,
      bpm: safeBpm,
      title: cleanPrompt ? `${cleanPrompt.slice(0, 34)} (${base.key})` : base.title,
    };

    let audioDataUrl: string | null = null;
    let engineUsed = 'Astra Sonic Synth';
    const hfApiKey = resolveHfApiKey();

    // 1. Try HuggingFace MusicGen-Small if HF_API_KEY configured
    const hfTask =
      hfApiKey.length > 6
        ? (async () => {
            const musicPrompt = `${safeMood.replace('-', ' ')} instrumental track at ${safeBpm} BPM${cleanPrompt ? `: ${cleanPrompt}` : ''}, high fidelity studio mix`;
            const endpoints = [
              'https://router.huggingface.co/hf-inference/models/facebook/musicgen-small',
              'https://api-inference.huggingface.co/models/facebook/musicgen-small',
            ];
            for (const url of endpoints) {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 13_000);
              try {
                const hfRes = await fetch(url, {
                  method: 'POST',
                  signal: controller.signal,
                  headers: {
                    Authorization: `Bearer ${hfApiKey}`,
                    'Content-Type': 'application/json',
                    Accept: 'audio/flac, audio/wav, audio/mpeg, */*',
                  },
                  body: JSON.stringify({ inputs: musicPrompt }),
                });
                const ctype = (hfRes.headers.get('content-type') || '').toLowerCase();
                if (hfRes.ok && ctype.startsWith('audio/')) {
                  const buf = Buffer.from(await hfRes.arrayBuffer());
                  if (buf.length > 1000) {
                    const mime = ctype.split(';')[0] || 'audio/flac';
                    audioDataUrl = `data:${mime};base64,${buf.toString('base64')}`;
                    engineUsed = 'Astra Sonic Engine';
                    return;
                  }
                }
              } catch {
                // fall back to Web Audio synth composition cleanly
              } finally {
                clearTimeout(timer);
              }
            }
          })()
        : Promise.resolve();

    // 2. Simultaneously enrich MIDI arrangement via Astra Flash (guaranteed Web Audio fallback)
    const midiTask = (async () => {
      try {
        const ai = createGeminiClient();
        if (ai && cleanPrompt.length > 2) {
          const resMusic = await generateWithFailover(
            ai,
            'astra-flash',
            [
              {
                role: 'user',
                parts: [
                  {
                    text: `Compose a musical synth arrangement for mood="${safeMood}", bpm=${safeBpm}, theme="${cleanPrompt}".
Return strict JSON with:
- title (evocative 2-5 word track title)
- key (e.g. "D Minor" or "F Major 7")
- description (1 crisp sentence describing the sound)
- melody (array of exactly 16 MIDI note integers between 57 and 79 that sound musical in that key)
- bass (array of exactly 8 MIDI note integers between 33 and 48)
Never use the word "AI".`,
                  },
                ],
              },
            ],
            'Return valid JSON only with musically consonant MIDI notes.',
            {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  key: { type: Type.STRING },
                  description: { type: Type.STRING },
                  melody: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  bass: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                },
                required: ['title', 'key', 'description', 'melody', 'bass'],
              },
            },
            7_500,
          );
          if (resMusic.text) {
            const parsed = JSON.parse(resMusic.text) as Partial<typeof composition>;
            if (Array.isArray(parsed.melody) && parsed.melody.length >= 8) {
              const cleanMelody = parsed.melody
                .slice(0, 16)
                .map((n) => Math.max(52, Math.min(84, Math.round(Number(n) || 64))));
              while (cleanMelody.length < 16) cleanMelody.push(cleanMelody[cleanMelody.length - 1] || 64);
              const cleanBass =
                Array.isArray(parsed.bass) && parsed.bass.length >= 4
                  ? parsed.bass.slice(0, 8).map((n) => Math.max(30, Math.min(50, Math.round(Number(n) || 38))))
                  : composition.bass;
              while (cleanBass.length < 8) cleanBass.push(cleanBass[cleanBass.length - 1] || 38);
              composition = {
                ...composition,
                title: String(parsed.title || composition.title).slice(0, 48),
                key: String(parsed.key || composition.key).slice(0, 24),
                description: String(parsed.description || composition.description).slice(0, 140),
                melody: cleanMelody,
                bass: cleanBass,
              };
            }
          }
        }
      } catch {
        // Keep deterministic music-theory composition
      }
    })();

    await Promise.all([hfTask, midiTask]);

    return res.json({
      ok: true,
      composition,
      audioDataUrl,
      engineLabel: engineUsed,
      hfConfigured: hfApiKey.length > 6,
    });
  }

  app.post('/api/studio/music-compose', handleMusicCompose);
  app.post('/api/studio/music-generate', handleMusicCompose);

  // 3. Video Studio Storyboard & Astra Cinema Story-Bible Endpoint
  app.post('/api/studio/video-storyboard', async (req: Request, res: Response) => {
    const {
      mode = 'reel',
      topic = '',
      style = 'velvet-cinema',
      durationMin = 24,
      language = 'English',
      isGuest = false,
    } = req.body ?? {};

    const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 600) : '';
    if (!cleanTopic) {
      return res.status(400).json({ ok: false, error: 'Please enter a video topic or story premise.' });
    }

    const sparkGate = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (!sparkGate.allowed) {
      return res.status(sparkGate.authRequired ? 401 : 429).json({
        ok: false,
        authRequired: Boolean(sparkGate.authRequired),
        quotaExceeded: !sparkGate.authRequired,
        remainingSparks: sparkGate.remaining,
        sparkLimit: sparkGate.limit,
        error: sparkGate.authRequired ? 'Please sign in to use Video Studio.' : 'Spark Shield quota reached.',
      });
    }

    const ai = createGeminiClient();
    const safeMode = mode === 'cinema' ? 'cinema' : 'reel';

    if (safeMode === 'reel') {
      const fallbackScenes = [
        {
          index: 1,
          title: 'The Opening Hook',
          subtitle: `${cleanTopic.slice(0, 72)}`,
          visualCue: 'Slow golden-hour dolly reveal across obsidian horizon',
          visualPrompt: `Cinematic wide establishing shot representing ${cleanTopic}, dramatic golden hour lighting, volumetric atmosphere, photorealistic editorial photography`,
          accentHex: '#E8B84B',
          durationSec: 3.5,
          cameraMove: 'zoom-in',
        },
        {
          index: 2,
          title: 'The Hidden Mechanism',
          subtitle: 'Most people overlook what happens beneath the surface.',
          visualCue: 'Macro metallic lens sweep with luminous data arcs',
          visualPrompt: `Macro architectural close-up illustrating the inner mechanics of ${cleanTopic}, warm champagne rim light, shallow depth of field, 8k film grain`,
          accentHex: '#D4AF7A',
          durationSec: 4,
          cameraMove: 'pan-right',
        },
        {
          index: 3,
          title: 'The Breakthrough Proof',
          subtitle: 'Precision engineering transforms complexity into clarity.',
          visualCue: 'High-contrast studio spotlight highlighting key milestone',
          visualPrompt: `High-contrast studio editorial scene showing the pivotal breakthrough of ${cleanTopic}, warm tungsten spotlight, crisp shadows, clean composition`,
          accentHex: '#F3D27A',
          durationSec: 4,
          cameraMove: 'pan-left',
        },
        {
          index: 4,
          title: 'Real-World Impact',
          subtitle: 'Faster workflow, sharper decisions, timeless craft.',
          visualCue: 'Wide tracking shot transitioning from blueprint to launch',
          visualPrompt: `Dynamic wide-angle lifestyle photography capturing real-world impact of ${cleanTopic}, warm natural sunlight, cinematic color grading`,
          accentHex: '#E8B84B',
          durationSec: 3.5,
          cameraMove: 'zoom-out',
        },
        {
          index: 5,
          title: 'Signature Closing Beat',
          subtitle: 'Engineered with Astra Sero Neural Intelligence.',
          visualCue: 'Velvet obsidian end-card with champagne gold shimmer',
          visualPrompt: `Iconic golden-hour horizon silhouette summarizing ${cleanTopic}, epic sunset glow, ultra-detailed editorial finale`,
          accentHex: '#E8B84B',
          durationSec: 3,
          cameraMove: 'zoom-in',
        },
      ];

      try {
        if (ai) {
          const result = await generateWithFailover(
            ai,
            'gemini-3.5-flash-lite',
            [
              {
                role: 'user',
                parts: [
                  {
                    text: `Create a punchy 5-scene motion reel storyboard about: "${cleanTopic}". Style: ${style}. Language for titles & subtitles: ${language}. Never use the word "AI". Return JSON { projectTitle, scenes: [{ index, title, subtitle, visualCue, visualPrompt, accentHex, durationSec, cameraMove }] } where visualPrompt is a vivid 15-30 word 100% English photograph/scene prompt matching that scene, cameraMove is one of zoom-in, pan-left, pan-right, zoom-out, and durationSec is 3 to 5.`,
                  },
                ],
              },
            ],
            CORE_BRANDING_AND_QUALITY_DIRECTIVE,
            {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  projectTitle: { type: Type.STRING },
                  scenes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        index: { type: Type.NUMBER },
                        title: { type: Type.STRING },
                        subtitle: { type: Type.STRING },
                        visualCue: { type: Type.STRING },
                        visualPrompt: { type: Type.STRING },
                        accentHex: { type: Type.STRING },
                        durationSec: { type: Type.NUMBER },
                        cameraMove: { type: Type.STRING },
                      },
                      required: ['index', 'title', 'subtitle', 'visualCue', 'visualPrompt', 'accentHex', 'durationSec', 'cameraMove'],
                    },
                  },
                },
                required: ['projectTitle', 'scenes'],
              },
            },
          );
          const parsed = JSON.parse(result.text) as {
            projectTitle?: string;
            scenes?: typeof fallbackScenes;
          };
          if (Array.isArray(parsed.scenes) && parsed.scenes.length >= 4) {
            return res.json({
              ok: true,
              mode: 'reel',
              projectTitle: parsed.projectTitle || cleanTopic.slice(0, 48),
              scenes: parsed.scenes.slice(0, 6),
              remainingSparks: sparkGate.remaining,
            });
          }
        }
      } catch {
        // use structured fallback
      }

      return res.json({
        ok: true,
        mode: 'reel',
        projectTitle: cleanTopic.slice(0, 48),
        scenes: fallbackScenes,
        remainingSparks: sparkGate.remaining,
      });
    }

    // Astra Cinema (20–30 Min Story-Bible with locked characters)
    const clampedDur = Math.max(20, Math.min(30, Number(durationMin) || 24));
    const fallbackCinema = {
      projectTitle: `${cleanTopic.slice(0, 42)} — Feature Documentary`,
      logline: `A ${clampedDur}-minute cinematic investigation unpacking ${cleanTopic} through locked visual continuity and evidence-first storytelling.`,
      visualStyleGuide: `Anamorphic 2.39:1 framing, Velvet Obsidian shadows, warm Champagne Gold key lighting (${style}), 24fps film grain.`,
      actBeats: [
        `Act I — Cold Open & Stakes of ${cleanTopic.slice(0, 32)}`,
        `Act II — Deep Mechanism & Field Evidence`,
        `Act III — Inflection Point & Counter-Intuitive Proof`,
        `Act IV — Synthesis & Future Horizon`,
      ],
      characters: [
        {
          id: 'CHAR_01',
          name: 'Aarav Sen',
          role: 'Lead Investigator / Host',
          immutableTraits: '34yo Indian male, sharp jawline, brushed silver watch, calm analytical gaze',
          wardrobe: 'Matte charcoal field jacket over obsidian crew-neck',
          voiceTone: 'Authoritative warm documentary baritone',
          colorSignature: '#E8B84B',
        },
        {
          id: 'CHAR_02',
          name: 'Dr. Meera Kulkarni',
          role: 'Systems Specialist',
          immutableTraits: '38yo Indian female, tortoiseshell glasses, neat low bun, crisp studio backlight',
          wardrobe: 'Ivory linen blazer with gold lapel pin',
          voiceTone: 'Articulate, precise, engaging',
          colorSignature: '#D4AF7A',
        },
        {
          id: 'CHAR_03',
          name: 'Kabir Rao',
          role: 'Field Engineer',
          immutableTraits: '29yo male, rolled sleeves, tactile tablet prop, warm amber rim light',
          wardrobe: 'Deep navy overshirt with brass buttons',
          voiceTone: 'Energetic and practical',
          colorSignature: '#C4CDD8',
        },
      ],
    };

    try {
      if (ai) {
        const result = await generateWithFailover(
          ai,
          'gemini-3.5-flash-lite',
          [
            {
              role: 'user',
              parts: [
                {
                  text: `Build a locked 20-30 minute Cinema Story-Bible for "${cleanTopic}" (${clampedDur} minutes, style: ${style}, language: ${language}). Provide 3 recurring characters with IMMUTABLE visual traits so zero character drift occurs across 180+ shots, plus 4 Act Beat titles. Never use "AI". Return strict JSON.`,
                },
              ],
            },
          ],
          CORE_BRANDING_AND_QUALITY_DIRECTIVE,
          {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                projectTitle: { type: Type.STRING },
                logline: { type: Type.STRING },
                visualStyleGuide: { type: Type.STRING },
                actBeats: { type: Type.ARRAY, items: { type: Type.STRING } },
                characters: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      name: { type: Type.STRING },
                      role: { type: Type.STRING },
                      immutableTraits: { type: Type.STRING },
                      wardrobe: { type: Type.STRING },
                      voiceTone: { type: Type.STRING },
                      colorSignature: { type: Type.STRING },
                    },
                    required: ['id', 'name', 'role', 'immutableTraits', 'wardrobe', 'voiceTone', 'colorSignature'],
                  },
                },
              },
              required: ['projectTitle', 'logline', 'visualStyleGuide', 'actBeats', 'characters'],
            },
          },
        );
        const parsed = JSON.parse(result.text) as Partial<typeof fallbackCinema>;
        if (Array.isArray(parsed.characters) && parsed.characters.length > 0) {
          return res.json({
            ok: true,
            mode: 'cinema',
            durationMinutes: clampedDur,
            projectTitle: parsed.projectTitle || fallbackCinema.projectTitle,
            logline: parsed.logline || fallbackCinema.logline,
            visualStyleGuide: parsed.visualStyleGuide || fallbackCinema.visualStyleGuide,
            actBeats: Array.isArray(parsed.actBeats) && parsed.actBeats.length >= 4 ? parsed.actBeats.slice(0, 4) : fallbackCinema.actBeats,
            characters: parsed.characters.slice(0, 5),
            remainingSparks: sparkGate.remaining,
          });
        }
      }
    } catch {
      // use clean fallback
    }

    return res.json({
      ok: true,
      mode: 'cinema',
      durationMinutes: clampedDur,
      ...fallbackCinema,
      remainingSparks: sparkGate.remaining,
    });
  });

  // 3B. Doc & Deck Forge — Universal ₹0 Structured JSON Document Engine (Hindi / Hinglish / Bilingual / English)
  app.post('/api/studio/doc-forge', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const {
      templateId = 'study-notes',
      format = 'pdf',
      pageCount = 4,
      tone = 'Professional',
      theme = 'minimal-light',
      imageDensity = 'balanced',
      prompt = '',
      businessName = '',
      clientName = '',
      gstEnabled = false,
      gstRate = 18,
      gstNumber = '',
      language = 'English',
      isGuest = false,
    } = req.body ?? {};

    const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 2600) : '';
    const cleanBusiness = typeof businessName === 'string' ? businessName.trim().slice(0, 120) : '';
    const cleanClient = typeof clientName === 'string' ? clientName.trim().slice(0, 120) : '';
    const cleanGstNum = typeof gstNumber === 'string' ? gstNumber.trim().slice(0, 32) : '';
    const cleanLang = typeof language === 'string' ? language.trim().slice(0, 40) : 'English';
    const cleanTone = typeof tone === 'string' ? tone.trim().slice(0, 40) : 'Professional';
    const cleanFormat = ['pdf', 'pptx', 'docx', 'xlsx', 'flashcard'].includes(String(format))
      ? String(format)
      : 'pdf';
    const cleanDensity = ['text-only', 'balanced', 'visual-heavy'].includes(String(imageDensity))
      ? String(imageDensity)
      : 'balanced';
    const cleanTheme = ['minimal-light', 'velvet-obsidian', 'warm-gold', 'academic-clean'].includes(String(theme))
      ? String(theme)
      : 'minimal-light';
    const targetCount = Math.max(1, Math.min(20, Math.round(Number(pageCount) || 4)));

    const validTemplates = [
      'study-notes',
      'lecture-ppt',
      'shop-bill',
      'resume-cv',
      'business-proposal',
      'cheat-sheet',
      'data-tracker',
      'official-letter',
      'custom',
    ];
    const safeTemplate = validTemplates.includes(String(templateId)) ? String(templateId) : 'custom';

    if (!cleanPrompt) {
      return res.status(400).json({
        ok: false,
        error: 'Describe what document or deck you want to create.',
      });
    }

    const sparkGate = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
    if (!sparkGate.allowed) {
      return res.status(sparkGate.authRequired ? 401 : 429).json({
        ok: false,
        authRequired: Boolean(sparkGate.authRequired),
        quotaExceeded: !sparkGate.authRequired,
        remainingSparks: sparkGate.remaining,
        sparkLimit: sparkGate.limit,
        error: sparkGate.authRequired
          ? 'Please sign in to generate documents in Doc & Deck Forge.'
          : 'Spark Shield quota reached.',
      });
    }

    const ai = createGeminiClient();
    const todayIndia = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const safeGstRate = Number.isFinite(Number(gstRate))
      ? Math.max(0, Math.min(28, Number(gstRate)))
      : 18;

    const templateDirectives: Record<string, string> = {
      'study-notes': `Template: STUDY NOTES (${targetCount} focused sections).
- Create ${targetCount} structured study sections covering concepts, explanations, memory hooks, and exam highlights.
- Add a formula/comparison table in tables[] when helpful.`,
      'lecture-ppt': `Template: LECTURE / PRESENTATION DECK (${targetCount} editable slides).
- Create EXACTLY ${targetCount} crisp slide objects in sections[]. Each section represents 1 presentation slide: concise heading, 1-2 short summary lines (or empty paragraphs), and 3-5 punchy scannable bullets (max 14 words each).
- Give almost EVERY slide a distinct visualQuery (or chart on data slides).`,
      'shop-bill': `Template: SHOP INVOICE / QUOTATION (Indian retail/service format using ₹ INR).
- Put itemized products/services in tables[0] with columns like ["#", "Item / Description", "Qty", "Rate (₹)", "Amount (₹)"].
- Calculate exact arithmetic totals in totals { subtotal, taxLabel, taxAmount, grandTotal, amountInWords }.
- ${
        gstEnabled
          ? `GST ENABLED at ${safeGstRate}%: show taxLabel "GST (${safeGstRate}%)" and add taxAmount to subtotal for grandTotal.`
          : 'NON-GST MODE: leave taxLabel and taxAmount as empty strings "", do NOT add GST, and set grandTotal equal to subtotal.'
      }
- Keep sections[] to 1-2 short Payment / Terms sections.`,
      'resume-cv': `Template: ATS-FRIENDLY RESUME / CV.
- Put contact/profile meta in headerMeta (Email, Phone, Location, Portfolio/Role).
- Create crisp sections matching ${targetCount} logical resume blocks (Summary, Experience, Projects, Skills, Education) with quantified bullets.`,
      'business-proposal': `Template: CLIENT / BUSINESS PROPOSAL (${targetCount} sections).
- Put Client / Prepared By / Validity in headerMeta.
- Create ${targetCount} structured sections (Executive Summary, Scope, Timeline, Deliverables) plus a Milestone/Pricing table in tables[] and a clear Next Steps callout.`,
      'cheat-sheet': `Template: CHEAT SHEET (${targetCount} compact high-density sections).
- Pack formulas, rules, key definitions, and at least 1 quick comparison/reference table in tables[].`,
      'data-tracker': `Template: DATA TABLE / TRACKER (${targetCount} sections).
- Emphasize structured numeric tables in tables[] AND at least 1 meaningful chart in sections[].chart visualizing metrics, budgets, progress, or trends.`,
      'official-letter': `Template: OFFICIAL LETTER / APPLICATION.
- Put To, From, Subject in headerMeta. Keep sections[] formal and well-spaced matching the requested language. Keep tables[] empty unless itemized data is requested.`,
      custom: `Template: CUSTOM DOCUMENT / DECK (${targetCount} structured sections).
- Tailor sections[], tables[], and callouts[] cleanly to the user prompt and requested count of ${targetCount}.`,
    };

    const visualDirective =
      cleanDensity === 'text-only'
        ? `Image Density: TEXT-ONLY — leave visualQuery as empty string "" for all sections.`
        : cleanDensity === 'visual-heavy'
          ? `Image Density: VISUAL-HEAVY — EVERY section MUST have a vivid, unique 3-6 word 100% English Wikimedia/Openverse photograph query in visualQuery (e.g. "solar panels rooftop india", "organic chemistry glassware lab"). Include structured chart { type, title, labels, values, unit } on at least 2 sections wherever numbers, benchmarks, budgets, or comparisons make sense.`
          : `Image Density: BALANCED — Give each major section/slide (at least ${Math.max(2, Math.ceil(targetCount * 0.75))} sections) a unique 3-6 word 100% English photograph search query in visualQuery so visuals appear across multiple pages/slides, plus 1 chart where quantitative data helps.`;

    const languageRule =
      cleanLang === 'Hindi'
        ? 'Write ALL document titles, headings, prose, bullets, table headers, and callouts in clean native Hindi (Devanagari script). Note: visualQuery MUST STILL be 100% English keywords for photo search.'
        : cleanLang === 'Hinglish'
          ? 'Write natural modern Indian Hinglish (Latin script mixing clear Hindi + English business/study phrasing). visualQuery MUST be 100% English keywords.'
          : cleanLang === 'Bilingual'
            ? 'Write cleanly in Bilingual English + Hindi (Devanagari) so every key concept is readable in both English and Hindi. visualQuery MUST be 100% English keywords.'
            : 'Write crisp, natural English (or mirror the prompt if explicitly another language). visualQuery MUST be 100% English keywords.';

    const userInstruction = `Generate ONLY structured JSON for a ${cleanFormat.toUpperCase()} document/deck (${cleanTheme} style).

${templateDirectives[safeTemplate]}

Target Section/Slide Count: ${targetCount}
Tone: ${cleanTone}
${languageRule}
${visualDirective}

Optional Title Header: ${cleanBusiness || '(auto or none)'}
Optional Client / Recipient: ${cleanClient || '(auto or none)'}
Optional GSTIN: ${gstEnabled && cleanGstNum ? cleanGstNum : '(omit unless GST enabled)'}
Today's Date: ${todayIndia}

User Request:
"""
${cleanPrompt}
"""

Strict Rules:
- Return strict valid JSON matching the schema — NO HTML tags, NO markdown bold asterisks (no ** or __).
- NEVER include any automatic "Astra", "Astra Sero", "Generated by", or third-party watermark/brand in footerNote or anywhere else. Leave footerNote empty string "" unless the user specifically asked for a footer/terms line.
- Ensure every table row matches the exact column count of its columns[].
- Include 3-5 concise, memorable study/executive takeaways in takeaways[] for Flashcards.`;

    try {
      const result = await generateWithFailover(
        ai,
        'astra-flash',
        [{ role: 'user', parts: [{ text: userInstruction }] }],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
        {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              badge: { type: Type.STRING },
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              organizationHeader: { type: Type.STRING },
              documentNumber: { type: Type.STRING },
              dateText: { type: Type.STRING },
              headerMeta: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.STRING },
                  },
                  required: ['label', 'value'],
                },
              },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
                    bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                    visualQuery: { type: Type.STRING },
                    chart: {
                      type: Type.OBJECT,
                      properties: {
                        type: { type: Type.STRING },
                        title: { type: Type.STRING },
                        labels: { type: Type.ARRAY, items: { type: Type.STRING } },
                        values: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                        unit: { type: Type.STRING },
                      },
                      required: ['type', 'title', 'labels', 'values'],
                    },
                    callout: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        text: { type: Type.STRING },
                      },
                      required: ['label', 'text'],
                    },
                  },
                  required: ['heading', 'paragraphs', 'bullets'],
                },
              },
              tables: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    caption: { type: Type.STRING },
                    columns: { type: Type.ARRAY, items: { type: Type.STRING } },
                    rows: {
                      type: Type.ARRAY,
                      items: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                  },
                  required: ['columns', 'rows'],
                },
              },
              callouts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                  required: ['label', 'text'],
                },
              },
              totals: {
                type: Type.OBJECT,
                properties: {
                  subtotal: { type: Type.STRING },
                  taxLabel: { type: Type.STRING },
                  taxAmount: { type: Type.STRING },
                  grandTotal: { type: Type.STRING },
                  amountInWords: { type: Type.STRING },
                },
              },
              takeaways: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              footerNote: { type: Type.STRING },
            },
            required: ['title', 'headerMeta', 'sections', 'tables', 'callouts'],
          },
        },
        30_000,
      );

      const cleanedJsonText = result.text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleanedJsonText);

      const cleanSections = Array.isArray(parsed.sections)
        ? parsed.sections.map((s: Record<string, unknown>, idx: number) => ({
            id: `sec-${Date.now()}-${idx}`,
            heading: String(s?.heading ?? '').trim(),
            paragraphs: Array.isArray(s?.paragraphs)
              ? s.paragraphs.map((p: unknown) => String(p ?? '').trim()).filter(Boolean)
              : [],
            bullets: Array.isArray(s?.bullets)
              ? s.bullets.map((b: unknown) => String(b ?? '').trim()).filter(Boolean)
              : [],
            visualQuery:
              cleanDensity === 'text-only'
                ? ''
                : typeof s?.visualQuery === 'string'
                  ? s.visualQuery.trim().slice(0, 100)
                  : '',
            images: [],
            chart:
              s?.chart &&
              typeof s.chart === 'object' &&
              Array.isArray((s.chart as { labels?: unknown[] }).labels) &&
              Array.isArray((s.chart as { values?: unknown[] }).values) &&
              (s.chart as { labels: unknown[] }).labels.length >= 2
                ? {
                    type: ['bar', 'line', 'pie'].includes(
                      String((s.chart as { type?: string }).type),
                    )
                      ? String((s.chart as { type?: string }).type)
                      : 'bar',
                    title: String((s.chart as { title?: string }).title || 'Data Chart').trim(),
                    labels: (s.chart as { labels: unknown[] }).labels
                      .slice(0, 8)
                      .map((l) => String(l ?? '').trim()),
                    values: (s.chart as { values: unknown[] }).values
                      .slice(0, 8)
                      .map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)),
                    unit: (s.chart as { unit?: string }).unit
                      ? String((s.chart as { unit?: string }).unit).trim()
                      : undefined,
                  }
                : null,
            callout:
              s?.callout && typeof s.callout === 'object' && (s.callout as { text?: string }).text
                ? {
                    label: String((s.callout as { label?: string }).label || 'Note').trim(),
                    text: String((s.callout as { text?: string }).text || '').trim(),
                  }
                : null,
          }))
        : [];

      const documentPayload = {
        ...parsed,
        templateId: safeTemplate,
        language: cleanLang,
        tone: cleanTone,
        theme: cleanTheme,
        organizationHeader: cleanBusiness || parsed.organizationHeader || undefined,
        gstNumber: gstEnabled && cleanGstNum ? cleanGstNum : undefined,
        dateText: parsed.dateText || todayIndia,
        sections: cleanSections,
        takeaways: Array.isArray(parsed.takeaways)
          ? parsed.takeaways.map((t: unknown) => String(t ?? '').trim()).filter(Boolean).slice(0, 6)
          : [],
        footerNote:
          typeof parsed.footerNote === 'string' && !/astra\s*sero|generated\s+(?:with|by)/i.test(parsed.footerNote)
            ? parsed.footerNote.trim()
            : '',
        totals:
          safeTemplate === 'shop-bill' && parsed.totals
            ? {
                ...parsed.totals,
                taxLabel: gstEnabled ? parsed.totals.taxLabel || `GST (${safeGstRate}%)` : undefined,
                taxAmount: gstEnabled ? parsed.totals.taxAmount : undefined,
              }
            : parsed.totals,
      };

      return res.json({
        ok: true,
        document: documentPayload,
        remainingSparks: sparkGate.remaining,
        routedVia: result.routedVia,
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(502).json({
        ok: false,
        remainingSparks: sparkGate.remaining,
        error: sanitizeClientError(
          err,
          'Doc & Deck Forge engine is momentarily busy. Please try again in a moment.',
        ),
      });
    }
  });

  // 4. Astra Flow — Working Server-Proxied n8n / Custom Webhook Tester (SSRF-Hardened)
  app.post('/api/flow/test-webhook', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const { url, method = 'POST', payload = {}, customHeaderName = '', customHeaderValue = '' } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ ok: false, error: 'Please provide a public webhook URL to test.' });
    }

    let safeUrl: URL;
    try {
      safeUrl = await assertSafePublicUrl(url);
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid or blocked webhook URL.',
      });
    }

    const safeMethod = String(method).toUpperCase() === 'GET' ? 'GET' : 'POST';
    let bodyString: string | undefined;
    if (safeMethod === 'POST') {
      try {
        bodyString = typeof payload === 'string' ? payload : JSON.stringify(payload ?? {});
      } catch {
        return res.status(400).json({ ok: false, error: 'Webhook JSON payload is invalid.' });
      }
      if (bodyString.length > 32_000) {
        return res.status(400).json({ ok: false, error: 'Webhook payload must be under 32 KB.' });
      }
    }

    const headers: Record<string, string> = {
      'User-Agent': 'AstraSeroOS-FlowTester/3.0',
      Accept: 'application/json, text/plain;q=0.9, */*;q=0.5',
    };
    if (safeMethod === 'POST') {
      headers['Content-Type'] = 'application/json';
    }
    const cleanHeaderKey = String(customHeaderName || '').trim();
    const cleanHeaderVal = String(customHeaderValue || '').trim().slice(0, 256);
    if (
      cleanHeaderKey &&
      cleanHeaderVal &&
      /^[a-zA-Z0-9-]{2,40}$/.test(cleanHeaderKey) &&
      !/^(host|connection|content-length|transfer-encoding|cookie)$/i.test(cleanHeaderKey)
    ) {
      headers[cleanHeaderKey] = cleanHeaderVal;
    }

    const t0 = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(safeUrl.toString(), {
        method: safeMethod,
        headers,
        body: safeMethod === 'POST' ? bodyString : undefined,
        redirect: 'error',
        signal: controller.signal,
      });
      const latencyMs = Date.now() - t0;
      const contentType = response.headers.get('content-type') || 'text/plain';
      const rawText = await response.text();
      return res.json({
        ok: true,
        reachable: response.ok,
        status: response.status,
        statusText: response.statusText || (response.ok ? 'OK' : 'Error'),
        latencyMs,
        contentType: contentType.slice(0, 80),
        responsePreview: rawText.slice(0, 1200) || '(Empty response body)',
      });
    } catch (err) {
      const latencyMs = Date.now() - t0;
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Webhook timed out after 8 seconds.'
          : 'Could not reach webhook endpoint (check URL, HTTPS certificate, or redirect policy).';
      return res.json({
        ok: true,
        reachable: false,
        status: 0,
        statusText: 'Unreachable',
        latencyMs,
        contentType: 'none',
        responsePreview: msg,
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // =====================================================================
  // WEBSITE v3.5 — AUTONOMOUS AGENT MODE, SMART TRANSFORMER & SAFE PROXIES
  // =====================================================================

  // 1. Autonomous Agent Forge — Strict 2-Step Architect -> Builder Pipeline for Micro-Apps + Multi-Step Agents
  async function handleAgentStep(req: Request, res: Response) {
    const startTime = Date.now();
    const {
      agentType = 'web-builder',
      goal = '',
      stepIndex = 0,
      totalSteps = 2,
      stepTitle = 'Architect',
      stepInstruction = '',
      previousContext = '',
      modelId = 'gemini-4-neon',
      isGuest = false,
      fixFeedback = '',
    } = req.body ?? {};

    const cleanGoal = typeof goal === 'string' ? goal.trim().slice(0, 2000) : '';
    if (!cleanGoal) {
      return res.status(400).json({ ok: false, error: 'Please describe your goal for the agent.' });
    }

    let remainingSparks: number | undefined;
    if (Number(stepIndex) === 0) {
      const quota = checkAndConsumeServerSpark(req, res, Boolean(isGuest));
      if (quota.authRequired) {
        return res.status(401).json({
          ok: false,
          authRequired: true,
          error: 'Authentication required. Please sign in to run Agent Mode.',
        });
      }
      if (!quota.allowed) {
        return res.status(429).json({
          ok: false,
          limitReached: true,
          resetInMs: quota.resetInMs,
          error: isGuest
            ? 'Your 3 Free Guest Sparks are complete! Sign in to run autonomous agents.'
            : `6-hour Free Spark Shield reached (${quota.limit} Free Sparks / 6h). Admin access is unlimited.`,
        });
      }
      remainingSparks = quota.remaining;
    } else {
      const tokenPayload = getTokenFromRequest(req);
      if (!tokenPayload && !Boolean(isGuest)) {
        return res.status(401).json({
          ok: false,
          authRequired: true,
          error: 'Authentication required.',
        });
      }
    }

    const ai = createGeminiClient();
    const hasAnyEngineKey =
      Boolean(ai) ||
      isEnvConfigured('GROQ_API_KEY') ||
      isEnvConfigured('OPENROUTER_API_KEY');
    if (!hasAnyEngineKey) {
      return res.status(503).json({
        ok: false,
        error: 'No Neural Intelligence engine key is configured on the server.',
      });
    }

    const cleanStepTitle = String(stepTitle || `Step ${Number(stepIndex) + 1}`).slice(0, 80);
    const isWebBuilder = String(agentType) === 'web-builder';
    const cleanPrev = typeof previousContext === 'string'
      ? previousContext.slice(isWebBuilder ? -6000 : -2800)
      : '';
    const cleanFix = typeof fixFeedback === 'string' ? fixFeedback.trim().slice(0, 1000) : '';

    const agentDirectives: Record<string, string> = {
      'web-builder':
        'You are the Astra Forge Micro-App & Web Page Builder. You architect and engineer complete, rich, production-grade single-file HTML5 applications using Tailwind CSS CDN, Lucide icons, Inter + Noto Sans Devanagari fonts, and real interactive vanilla JavaScript with pre-filled sample data and localStorage persistence. Never write empty 2-button skeletons, never use alert()/prompt(), and never emit // TODO placeholders.',
      'youtube-producer':
        'You are the Astra Forge Morning YouTube & Video Producer Agent. Deliver concrete viral angles, retention hooks, timed narration scripts, and crisp 4-scene visual storyboard prompts ready for instant motion reel rendering and CapCut/Alight Motion export.',
      'photo-editor':
        'You are the Astra Forge Photo & Media Editor Agent. Deliver crystal-clear photographic art direction, framing, lighting, annotation callouts, and an English visual prompt wrapped in [PHOTO_PROMPT: ...] so the studio renders a real downloadable visual immediately.',
      custom:
        'You are a Custom Autonomous Astra Forge Agent executing a user-defined multi-step workflow. Be thorough, structured, concrete, and pass clean actionable outputs (~400 words) into the next step.',
    };

    const isWebArchitectStep = isWebBuilder && Number(stepIndex) === 0 && !cleanFix;
    const isWebBuildOrFixStep = isWebBuilder && (Number(stepIndex) >= 1 || Boolean(cleanFix));
    const isBuildOrFinalStep =
      Number(stepIndex) === 2 || Number(stepIndex) >= Math.max(0, Number(totalSteps) - 1);

    const stepPrompt = isWebArchitectStep
      ? [
          `USER MICRO-APP / WEB PAGE REQUEST: ${cleanGoal}`,
          `STAGE 1 OF 2 — ARCHITECT SPEC`,
          `Design a concrete, detailed UI & Functional Specification covering ALL 4 pillars:`,
          `1. Header / Hero & Visual Design: Brand identity, crisp typography, color palette, and primary navigation/header actions.`,
          `2. Interactive Controls (MINIMUM 4+ working controls): List exact buttons, forms, live sliders, search/filter tabs, modals/drawers, add/edit/delete handlers, or live calculators that will be wired in JS.`,
          `3. Realistic Pre-Filled Sample Data: Specify 6 to 8 realistic sample entries (or rich quiz questions / product catalog / pricing tiers / portfolio projects) that load immediately on startup so the app is never blank.`,
          `4. State & localStorage Persistence: Define exact JS state object, localStorage key, auto-save on mutation, and a Reset Sample Data control.`,
          `Keep the spec concise, structured, and immediately actionable for the Stage 2 HTML builder.`,
        ].join('\n\n')
      : isWebBuildOrFixStep
        ? [
            `USER MICRO-APP / WEB PAGE REQUEST: ${cleanGoal}`,
            cleanFix ? `USER FIX / UPGRADE REQUEST: ${cleanFix}` : `STAGE 2 OF 2 — FULL SINGLE-FILE HTML BUILD`,
            cleanPrev ? `ARCHITECT SPEC / EXISTING CONTEXT:\n${cleanPrev}` : '',
            `MANDATORY ENGINEERING REQUIREMENTS:`,
            `1. Output ONE complete, self-contained HTML5 document inside a single \`\`\`html ... \`\`\` code block (minimum 220+ lines of clean code).`,
            `2. Include in <head>: <meta name="viewport" content="width=device-width,initial-scale=1.0">, Inter + Noto Sans Devanagari Google Fonts, Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>), and Lucide Icons (<script src="https://unpkg.com/lucide@latest"></script>).`,
            `3. Implement a polished header/hero, responsive grid layout, and AT LEAST 4 working interactive controls wired with real DOM event listeners.`,
            `4. Pre-populate realistic sample data arrays on boot (and persist all user edits/items cleanly in localStorage with a Reset Sample Data button).`,
            `5. ZERO // TODO comments, ZERO placeholder stubs, ZERO window.alert()/confirm() calls (use inline feedback banners/modals). Ensure window.lucide?.createIcons() runs after DOM renders.`,
          ]
            .filter(Boolean)
            .join('\n\n')
        : [
            `AGENT WORKFLOW: ${String(agentType)}`,
            `USER GOAL: ${cleanGoal}`,
            `CURRENT STAGE (${Number(stepIndex) + 1}/${Math.max(1, Number(totalSteps))}): ${cleanStepTitle}`,
            stepInstruction ? `STAGE OBJECTIVE: ${String(stepInstruction).slice(0, 800)}` : '',
            cleanFix ? `USER FIX / UPGRADE REQUEST: ${cleanFix}` : '',
            cleanPrev ? `PREVIOUS STAGE SUMMARY:\n${cleanPrev}` : '',
            agentType === 'youtube-producer' && Number(stepIndex) === Math.max(0, Number(totalSteps) - 1)
              ? 'IMPORTANT: At the very end, include a fenced ```json ... ``` block containing an array named "scenes" with 4 objects: [{"title":"...","subtitle":"...","visualCue":"...","accentHex":"#E8B84B","durationSec":4,"cameraMove":"zoom-in"}].'
              : '',
            agentType === 'photo-editor' && isBuildOrFinalStep
              ? 'IMPORTANT: Include one line in the format [PHOTO_PROMPT: detailed cinematic photography prompt in English] so the visual engine renders it immediately.'
              : '',
          ]
            .filter(Boolean)
            .join('\n\n');

    try {
      const systemInstruction = [
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
        agentDirectives[String(agentType)] || agentDirectives.custom,
      ].join('\n\n');

      // Route Agent Mode builds to requested tier: gemini-4-carbon, gemini-4-hydrogen (fast/Sentinel), or gemini-4-neon (heavy build)
      // with silent auto-failover across Gemini -> Groq openai/gpt-oss-120b -> OpenRouter
      const rawNorm = normalizeUiModelId(String(modelId || 'gemini-4-neon'));
      const agentPrimaryModel =
        rawNorm === 'gemini-4-carbon'
          ? 'gemini-4-carbon'
          : rawNorm === 'gemini-4-hydrogen'
            ? 'gemini-4-hydrogen'
            : 'gemini-4-neon';
      const buildExtraConfig = isWebBuildOrFixStep ? { maxOutputTokens: 16384 } : { maxOutputTokens: 8192 };
      const buildTimeout = isWebBuildOrFixStep ? 45_000 : 22_000;

      let result = await generateWithFailover(
        ai,
        agentPrimaryModel,
        [{ role: 'user', parts: [{ text: stepPrompt }] }],
        systemInstruction,
        buildExtraConfig,
        buildTimeout,
        true,
      );

      let text = result.text || '';
      let extractedHtml = isWebBuilder ? extractHtmlArtifact(text) : null;
      let autoExpanded = false;

      // Auto-Retry Guard: If Build output is under 180 lines or lacks interactive <script> logic or has TODOs, run 1 expansion pass
      if (isWebBuildOrFixStep) {
        const quality = inspectHtmlQuality(extractedHtml);
        if (quality.needsExpansion) {
          try {
            const expansionPrompt = [
              `QUALITY EXPANSION PASS REQUIRED for Micro-App: "${cleanGoal}"`,
              `ISSUES DETECTED IN INITIAL DRAFT: ${quality.reasons.join('; ')}.`,
              extractedHtml
                ? `INITIAL DRAFT TO UPGRADE & EXPAND:\n\`\`\`html\n${extractedHtml.slice(0, 7500)}\n\`\`\``
                : `ARCHITECT SPEC TO BUILD FROM:\n${cleanPrev || cleanGoal}`,
              `INSTRUCTIONS: Rewrite and expand this into a COMPLETE, richly styled, 240+ line single-file HTML5 app inside ONE \`\`\`html ... \`\`\` block. Include Tailwind CSS CDN, Lucide icons, Inter + Noto Sans Devanagari fonts, 4+ genuinely interactive controls, realistic pre-filled sample data on boot, localStorage persistence + Reset button, and full working vanilla JS inside <script>. Zero // TODOs.`,
            ].join('\n\n');

            const expandedRes = await generateWithFailover(
              ai,
              agentPrimaryModel,
              [{ role: 'user', parts: [{ text: expansionPrompt }] }],
              systemInstruction,
              { maxOutputTokens: 16384 },
              45_000,
              true,
            );
            const expandedHtml = extractHtmlArtifact(expandedRes.text || '');
            const expandedQuality = inspectHtmlQuality(expandedHtml);
            if (
              expandedHtml &&
              (!extractedHtml ||
                !expandedQuality.needsExpansion ||
                expandedQuality.lineCount > quality.lineCount)
            ) {
              extractedHtml = expandedHtml;
              text = expandedRes.text || text;
              result = expandedRes;
              autoExpanded = true;
            }
          } catch {
            // Keep initial extractedHtml gracefully if expansion pass fails
          }
        }
      }

      let storyboardScenes: Array<Record<string, unknown>> | null = null;
      if (agentType === 'youtube-producer') {
        const jsonMatch = text.match(/```json\s*([\s\S]*?)```/i);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(stripMarkdownCodeFences(jsonMatch[1])) as
              | { scenes?: Array<Record<string, unknown>> }
              | Array<Record<string, unknown>>;
            const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.scenes) ? parsed.scenes : [];
            if (list.length >= 2) {
              storyboardScenes = list.slice(0, 6);
            }
          } catch {
            // fallback scenes handled on client
          }
        }
      }

      let enhancedImagePrompt: string | null = null;
      if (agentType === 'photo-editor') {
        const m = text.match(/\[PHOTO_PROMPT:\s*([^\]]+)\]/i);
        if (m && m[1]) {
          enhancedImagePrompt = m[1].trim().slice(0, 400);
        }
      }

      const elapsedMs = Date.now() - startTime;
      const htmlStats = extractedHtml
        ? {
            lines: extractedHtml.split(/\r?\n/).length,
            autoExpanded,
          }
        : undefined;

      return res.json({
        ok: true,
        text,
        output: text,
        extractedHtml,
        htmlStats,
        storyboardScenes,
        enhancedImagePrompt,
        modelUsed: result.usedModelLabel,
        usedModelLabel: result.usedModelLabel,
        routedVia: result.routedVia,
        ...(isAdminRequest(req)
          ? {
              adminMeta: {
                rawModel: result.apiModelUsed,
                provider: result.providerUsed,
                keySlot: result.keySlot,
                latencyMs: elapsedMs,
              },
            }
          : {}),
        elapsedMs,
        remainingSparks,
      });
    } catch (err) {
      return res.status(502).json({ ok: false, error: sanitizeClientError(err) });
    }
  }

  app.post('/api/agent/step', handleAgentStep);
  app.post('/api/agent', handleAgentStep);

  // 2. Smart Output Transformer (1-Tap Reply Upgrader for NI Chat & Agent Mode)
  app.post('/api/ni/transform', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const { text = '', mode = 'shorter', modelId = 'gemini-3.5-flash-lite', isGuest = false } = req.body ?? {};
    const cleanText = typeof text === 'string' ? text.trim().slice(0, 14000) : '';
    if (!cleanText) {
      return res.status(400).json({ ok: false, error: 'Source text is required to transform.' });
    }

    const tokenPayload = getTokenFromRequest(req);
    if (!tokenPayload && !Boolean(isGuest)) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Authentication required.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: 'Neural Intelligence key not configured.' });
    }

    const modeMap: Record<string, string> = {
      shorter:
        'Compress this response to roughly 50% of its original length while preserving 100% of the core facts, numbers, and actionable steps. Keep clean Markdown formatting.',
      hinglish:
        'Rewrite this response into natural, crisp, modern Indian Hinglish (Latin script Hindi + English mix) that sounds sharp, friendly, and effortless to read. Preserve all structure and key facts.',
      table:
        'Convert the key information in this response into a clean, well-organized Markdown table (`| Column | ... |`) with a crisp 1-line summary above it.',
      'video-script':
        'Transform this response into a punchy 60-second spoken YouTube Shorts / Instagram Reel script with `[HOOK 0:00-0:05]`, `[VALUE BEATS]`, `[VISUAL CUES]`, and `[CTA]`.',
      'pro-tone':
        'Elevate this response into a polished, executive boardroom tone—crisp, authoritative, zero fluff, clean structure.',
    };

    const directive = modeMap[String(mode)] || modeMap.shorter;

    try {
      const result = await generateWithFailover(
        ai,
        String(modelId || 'gemini-3.5-flash-lite'),
        [{ role: 'user', parts: [{ text: `${directive}\n\n---\nSOURCE CONTENT:\n${cleanText}` }] }],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
      );
      return res.json({
        ok: true,
        text: result.text,
        mode: String(mode),
        elapsedMs: Date.now() - startTime,
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: sanitizeClientError(err, 'Output transform is momentarily busy. Please retry.') });
    }
  });

  // 3. Safe External Image Fetcher for Photo & Media Editor Agent (SSRF-Hardened)
  app.post('/api/agent/fetch-image', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const { url } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ ok: false, error: 'Please provide an image URL.' });
    }

    let safeUrl: URL;
    try {
      safeUrl = await assertSafePublicUrl(url);
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Blocked or invalid image URL.',
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const upstream = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'error',
        headers: { 'User-Agent': 'AstraSeroOS-MediaAgent/3.5', Accept: 'image/*' },
        signal: controller.signal,
      });
      if (!upstream.ok) {
        return res.status(400).json({ ok: false, error: `Could not load image (HTTP ${upstream.status}).` });
      }
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!contentType.startsWith('image/') || contentType.includes('svg')) {
        return res.status(400).json({
          ok: false,
          error: 'URL must point directly to a PNG, JPEG, WEBP, or GIF image.',
        });
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length === 0 || buf.length > 6 * 1024 * 1024) {
        return res.status(400).json({ ok: false, error: 'Image must be non-empty and under 6 MB.' });
      }
      const mime = contentType.split(';')[0].trim();
      return res.json({
        ok: true,
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
        mimeType: mime,
        sizeBytes: buf.length,
      });
    } catch {
      return res.status(400).json({
        ok: false,
        error: 'Could not fetch remote image (timeout, redirect blocked, or unreachable host).',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // 4. ADMIN-ONLY Custom Agent Webhook Dispatch (Strict requireAdmin + SSRF-Hardened)
  app.post('/api/agent/webhook', requireAdmin, async (req: Request, res: Response) => {
    const { url, agentName = 'Custom Agent', goal = '', output = '' } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ ok: false, error: 'Webhook URL is required.' });
    }
    let safeUrl: URL;
    try {
      safeUrl = await assertSafePublicUrl(url);
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Blocked webhook destination.',
      });
    }

    const bodyString = JSON.stringify({
      source: 'Astra Sero OS v3.5 Agent Forge',
      agentName: String(agentName).slice(0, 80),
      goal: String(goal).slice(0, 600),
      output: String(output).slice(0, 12000),
      timestamp: new Date().toISOString(),
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const t0 = Date.now();
    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'AstraSeroOS-AdminAgent/3.5',
        },
        body: bodyString,
        redirect: 'error',
        signal: controller.signal,
      });
      const text = await response.text();
      return res.json({
        ok: true,
        delivered: response.ok,
        status: response.status,
        latencyMs: Date.now() - t0,
        preview: text.slice(0, 400) || '(Empty webhook response)',
      });
    } catch {
      return res.json({
        ok: true,
        delivered: false,
        status: 0,
        latencyMs: Date.now() - t0,
        preview: 'Webhook endpoint unreachable or timed out.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // =====================================================================
  // ASTRA VAULT (LIVE 5,000+ DRIVE ASSETS), YOUTUBE AUDIT & ASTRA SENTINEL QA
  // =====================================================================

  app.get('/api/vault/tree', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const refresh = req.query?.refresh === '1';
    const index = await getAstraVaultIndex(refresh);
    return res.json({
      ok: index.ok,
      rootFolderId: ASTRA_VAULT_ROOT_FOLDER_ID,
      keyPresent: index.keyPresent,
      totalAssets: index.totalAssets,
      folderCount: index.folderCount,
      folders: index.folders.slice(0, 80),
      syncedAt: index.syncedAt,
      cached: index.cached,
      exactError: index.exactError,
    });
  });

  app.get('/api/vault/search', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const q = String(req.query?.q || '');
    const category = String(req.query?.category || 'All');
    const limit = Number(req.query?.limit) || 48;
    const refresh = req.query?.refresh === '1';

    const index = await getAstraVaultIndex(refresh);
    const matches = filterVaultAssets(index.assets, q, category, limit);
    return res.json({
      ok: index.ok,
      keyPresent: index.keyPresent,
      totalAssets: index.totalAssets,
      folders: index.folders.slice(0, 40),
      assets: matches,
      exactError: index.exactError,
    });
  });

  app.post('/api/vault/match', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const { topic = '', style = 'velvet-cinema', limit = 10 } = req.body ?? {};
    const index = await getAstraVaultIndex(false);
    const matched = matchVaultAssetsForTopic(
      index.assets,
      String(topic || ''),
      String(style || 'velvet-cinema'),
      Math.max(4, Math.min(24, Number(limit) || 10)),
    );
    return res.json({
      ok: index.ok,
      keyPresent: index.keyPresent,
      totalIndexed: index.totalAssets,
      exactError: index.exactError,
      ...matched,
    });
  });

  app.get('/api/vault/file/:fileId', async (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!fileId) {
      return res.status(400).json({ ok: false, error: 'Invalid Vault asset ID.' });
    }
    const driveKey = resolveDriveApiKey();
    if (!driveKey) {
      return res.status(503).json({
        ok: false,
        error: 'DRIVE_API_KEY (or YT_ANALYTICS_API_KEY) is not configured on server.',
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(driveKey)}`;
      const upstream = await fetch(url, { method: 'GET', signal: controller.signal });
      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        return res.status(upstream.status).json({
          ok: false,
          error: `[HTTP ${upstream.status}] Drive download failed: ${errText.slice(0, 180) || upstream.statusText}`,
        });
      }
      const ctype = upstream.headers.get('content-type') || 'application/octet-stream';
      const disp = upstream.headers.get('content-disposition');
      res.setHeader('Content-Type', ctype);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      if (disp) res.setHeader('Content-Disposition', disp);
      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.send(buf);
    } catch (err) {
      return res.status(502).json({ ok: false, error: sanitizeClientError(err) });
    } finally {
      clearTimeout(timer);
    }
  });

  // Live YouTube Data API v3 Creator & Retention Audit
  async function handleYouTubeAudit(req: Request, res: Response) {
    const { query = '', isGuest = false } = req.body ?? {};
    const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 200) : '';
    if (!cleanQuery) {
      return res.status(400).json({ ok: false, error: 'Enter a YouTube @handle, channel URL, video URL, or topic.' });
    }

    const tokenPayload = getTokenFromRequest(req);
    if (!tokenPayload && !Boolean(isGuest)) {
      return res.status(401).json({ ok: false, authRequired: true, error: 'Please sign in to run YouTube Audit.' });
    }

    const ytKey = resolveYouTubeApiKey();
    if (!ytKey) {
      return res.status(503).json({
        ok: false,
        error: 'YT_ANALYTICS_API_KEY (or YOUTUBE_API_KEY) is not configured in server Secrets.',
      });
    }

    try {
      let channelData: Record<string, unknown> | null = null;
      let recentVideos: Array<Record<string, unknown>> = [];

      const videoMatch =
        cleanQuery.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/) ||
        (/^[A-Za-z0-9_-]{11}$/.test(cleanQuery) ? [cleanQuery, cleanQuery] : null);

      if (videoMatch) {
        const vidId = videoMatch[1];
        const vRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(vidId)}&key=${encodeURIComponent(ytKey)}`,
        );
        if (!vRes.ok) {
          return res.status(vRes.status).json({
            ok: false,
            error: `[HTTP ${vRes.status}] YouTube Data API error while fetching video.`,
          });
        }
        const vJson = (await vRes.json()) as {
          items?: Array<{ id?: string; snippet?: Record<string, unknown>; statistics?: Record<string, unknown> }>;
        };
        const item = vJson.items?.[0];
        if (item) {
          recentVideos = [
            {
              id: item.id,
              title: item.snippet?.title,
              publishedAt: item.snippet?.publishedAt,
              channelTitle: item.snippet?.channelTitle,
              views: Number(item.statistics?.viewCount || 0),
              likes: Number(item.statistics?.likeCount || 0),
              comments: Number(item.statistics?.commentCount || 0),
            },
          ];
          const chId = String(item.snippet?.channelId || '');
          if (chId) {
            const cRes = await fetch(
              `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(chId)}&key=${encodeURIComponent(ytKey)}`,
            );
            if (cRes.ok) {
              const cJson = (await cRes.json()) as { items?: Array<Record<string, unknown>> };
              channelData = cJson.items?.[0] ?? null;
            }
          }
        }
      } else {
        const handleMatch = cleanQuery.match(/@([A-Za-z0-9_.-]+)/);
        const channelIdMatch = cleanQuery.match(/channel\/(UC[A-Za-z0-9_-]+)/);
        let chUrl = '';
        if (handleMatch) {
          chUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${encodeURIComponent(handleMatch[1])}&key=${encodeURIComponent(ytKey)}`;
        } else if (channelIdMatch) {
          chUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(channelIdMatch[1])}&key=${encodeURIComponent(ytKey)}`;
        } else {
          const searchRes = await fetch(
            `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&maxResults=1&q=${encodeURIComponent(cleanQuery)}&key=${encodeURIComponent(ytKey)}`,
          );
          if (searchRes.ok) {
            const sJson = (await searchRes.json()) as { items?: Array<{ snippet?: { channelId?: string } }> };
            const foundId = sJson.items?.[0]?.snippet?.channelId;
            if (foundId) {
              chUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(foundId)}&key=${encodeURIComponent(ytKey)}`;
            }
          }
        }

        if (chUrl) {
          const cRes = await fetch(chUrl);
          if (!cRes.ok) {
            return res.status(cRes.status).json({
              ok: false,
              error: `[HTTP ${cRes.status}] YouTube Data API error on channel lookup.`,
            });
          }
          const cJson = (await cRes.json()) as { items?: Array<{ id?: string; snippet?: Record<string, unknown>; statistics?: Record<string, unknown> }> };
          channelData = cJson.items?.[0] ?? null;
          if (channelData?.id) {
            const vSearch = await fetch(
              `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${encodeURIComponent(String(channelData.id))}&order=date&type=video&maxResults=5&key=${encodeURIComponent(ytKey)}`,
            );
            if (vSearch.ok) {
              const vsJson = (await vSearch.json()) as { items?: Array<{ id?: { videoId?: string }; snippet?: Record<string, unknown> }> };
              const ids = (vsJson.items || []).map((it) => it.id?.videoId).filter(Boolean).join(',');
              if (ids) {
                const statsRes = await fetch(
                  `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(ids)}&key=${encodeURIComponent(ytKey)}`,
                );
                if (statsRes.ok) {
                  const stJson = (await statsRes.json()) as {
                    items?: Array<{ id?: string; snippet?: Record<string, unknown>; statistics?: Record<string, unknown> }>;
                  };
                  recentVideos = (stJson.items || []).map((v) => ({
                    id: v.id,
                    title: v.snippet?.title,
                    publishedAt: v.snippet?.publishedAt,
                    views: Number(v.statistics?.viewCount || 0),
                    likes: Number(v.statistics?.likeCount || 0),
                    comments: Number(v.statistics?.commentCount || 0),
                  }));
                }
              }
            }
          }
        }
      }

      if (!channelData && recentVideos.length === 0) {
        return res.status(404).json({
          ok: false,
          error: `No live YouTube channel or video found matching "${cleanQuery}".`,
        });
      }

      let auditReport = '';
      try {
        const ai = createGeminiClient();
        const auditRes = await generateWithFailover(
          ai,
          'astra-flash',
          [
            {
              role: 'user',
              parts: [
                {
                  text: `Analyze this live YouTube Data API v3 snapshot and generate a sharp Creator Growth, Packaging & Retention Audit with Markdown headings, score table (/10), and 5 immediate upgrades:\n\nCHANNEL:\n${JSON.stringify(channelData, null, 2)}\n\nRECENT VIDEOS:\n${JSON.stringify(recentVideos, null, 2)}`,
                },
              ],
            },
          ],
          CORE_BRANDING_AND_QUALITY_DIRECTIVE,
        );
        auditReport = auditRes.text;
      } catch (auditErr) {
        auditReport = `Live YouTube metrics loaded successfully. Narrative synthesis note: ${sanitizeClientError(auditErr)}`;
      }

      return res.json({
        ok: true,
        channel: channelData,
        recentVideos,
        auditReport,
      });
    } catch (err) {
      return res.status(502).json({ ok: false, error: sanitizeClientError(err) });
    }
  }

  app.post('/api/studio/youtube-audit', handleYouTubeAudit);
  app.post('/api/youtube/audit', handleYouTubeAudit);

  // =====================================================================
  // UNIVERSAL MULTIMEDIA FETCHER & BASE64 PROXY (Wikimedia, Openverse, YouTube, Vault)
  // =====================================================================
  app.get('/api/media/search', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const rawQuery = String(req.query?.q || '').trim().slice(0, 120);
    const mediaType = String(req.query?.type || 'all').toLowerCase();
    if (!rawQuery) {
      return res.json({ ok: true, query: '', items: [] });
    }

    type SearchMediaItem = {
      id: string;
      type: 'image' | 'video';
      title: string;
      url: string;
      thumbnailUrl: string;
      sourceLabel: string;
      embedUrl?: string;
      attribution?: string;
    };

    const items: SearchMediaItem[] = [];
    const wantImages = mediaType === 'all' || mediaType === 'image';
    const wantVideos = mediaType === 'all' || mediaType === 'video';

    const tasks: Array<Promise<void>> = [];

    if (wantImages) {
      // 1. Wikimedia Commons Images
      tasks.push(
        (async () => {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 5500);
          try {
            const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
              rawQuery,
            )}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=800&format=json&origin=*`;
            const wRes = await fetch(wikiUrl, { signal: ctrl.signal, headers: { 'User-Agent': 'AstraSeroOS/4.0' } });
            if (!wRes.ok) return;
            const wData = (await wRes.json()) as {
              query?: {
                pages?: Record<
                  string,
                  {
                    pageid?: number;
                    title?: string;
                    imageinfo?: Array<{ url?: string; thumburl?: string; mime?: string }>;
                  }
                >;
              };
            };
            const pages = Object.values(wData.query?.pages || {});
            for (const p of pages) {
              const info = p.imageinfo?.[0];
              const mime = (info?.mime || '').toLowerCase();
              const thumb = info?.thumburl || info?.url;
              if (!thumb || (!mime.startsWith('image/jpeg') && !mime.startsWith('image/png') && !mime.startsWith('image/webp'))) {
                continue;
              }
              items.push({
                id: `wiki-${p.pageid || items.length}`,
                type: 'image',
                title: String(p.title || rawQuery).replace(/^File:/i, '').replace(/\.[^.]+$/, '').slice(0, 80),
                url: info?.url || thumb,
                thumbnailUrl: thumb,
                sourceLabel: 'Wikimedia Commons',
              });
            }
          } catch {
            // non-blocking
          } finally {
            clearTimeout(timer);
          }
        })(),
      );

      // 2. Openverse CC Images
      tasks.push(
        (async () => {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 5500);
          try {
            const ovUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(rawQuery)}&page_size=5`;
            const oRes = await fetch(ovUrl, { signal: ctrl.signal, headers: { 'User-Agent': 'AstraSeroOS/4.0' } });
            if (!oRes.ok) return;
            const oData = (await oRes.json()) as {
              results?: Array<{ id?: string; title?: string; url?: string; thumbnail?: string; creator?: string }>;
            };
            for (const r of oData.results || []) {
              const thumb = r.thumbnail || r.url;
              if (!thumb) continue;
              items.push({
                id: `ov-${r.id || items.length}`,
                type: 'image',
                title: String(r.title || rawQuery).slice(0, 80),
                url: r.url || thumb,
                thumbnailUrl: thumb,
                sourceLabel: 'Openverse',
                attribution: r.creator ? `By ${r.creator}` : undefined,
              });
            }
          } catch {
            // non-blocking
          } finally {
            clearTimeout(timer);
          }
        })(),
      );
    }

    if (wantVideos) {
      // 3. YouTube Data API v3 Videos
      const ytKey = resolveYouTubeApiKey();
      if (ytKey) {
        tasks.push(
          (async () => {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 5500);
            try {
              const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=4&q=${encodeURIComponent(
                rawQuery,
              )}&key=${encodeURIComponent(ytKey)}`;
              const yRes = await fetch(ytUrl, { signal: ctrl.signal });
              if (!yRes.ok) return;
              const yData = (await yRes.json()) as {
                items?: Array<{
                  id?: { videoId?: string };
                  snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string }; high?: { url?: string } } };
                }>;
              };
              for (const v of yData.items || []) {
                const vid = v.id?.videoId;
                if (!vid) continue;
                const thumb = v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
                items.push({
                  id: `yt-${vid}`,
                  type: 'video',
                  title: String(v.snippet?.title || rawQuery).slice(0, 90),
                  url: `https://www.youtube.com/watch?v=${vid}`,
                  embedUrl: `https://www.youtube.com/embed/${vid}`,
                  thumbnailUrl: thumb,
                  sourceLabel: 'YouTube',
                  attribution: v.snippet?.channelTitle || undefined,
                });
              }
            } catch {
              // non-blocking
            } finally {
              clearTimeout(timer);
            }
          })(),
        );
      }

      // 4. Astra Vault Matching Assets
      tasks.push(
        (async () => {
          try {
            const index = await getAstraVaultIndex(false);
            const matches = filterVaultAssets(index.assets, rawQuery, 'All', 4);
            for (const m of matches) {
              if (/\.(mp4|mov|webm|png|jpg|jpeg|webp)$/i.test(m.name)) {
                const isVid = /\.(mp4|mov|webm)$/i.test(m.name);
                items.push({
                  id: `vault-${m.id}`,
                  type: isVid ? 'video' : 'image',
                  title: m.name.slice(0, 80),
                  url: `/api/vault/file/${m.id}`,
                  thumbnailUrl: isVid ? '' : `/api/vault/file/${m.id}`,
                  sourceLabel: `Astra Vault · ${m.category}`,
                });
              }
            }
          } catch {
            // non-blocking
          }
        })(),
      );
    }

    await Promise.all(tasks);

    // Deduplicate by URL & keep clean mix
    const seen = new Set<string>();
    const deduped = items.filter((item) => {
      if (!item.url || seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });

    return res.json({
      ok: true,
      query: rawQuery,
      items: deduped.slice(0, 12),
    });
  });

  app.post('/api/media/fetch-base64', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const { url = '' } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ ok: false, error: 'Image URL is required.' });
    }
    let safeUrl: URL;
    try {
      safeUrl = await assertSafePublicUrl(url);
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid or blocked image URL.',
      });
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10_000);
    try {
      const upstream = await fetch(safeUrl.toString(), {
        method: 'GET',
        signal: ctrl.signal,
        headers: {
          'User-Agent': 'AstraSeroOS-MediaProxy/4.0',
          Accept: 'image/jpeg, image/png, image/webp, image/*',
        },
      });
      if (!upstream.ok) {
        return res.status(422).json({ ok: false, error: `Upstream returned HTTP ${upstream.status}.` });
      }
      const ctype = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!ctype.startsWith('image/') || ctype.includes('svg')) {
        return res.status(422).json({ ok: false, error: 'URL did not return a raster PNG/JPEG/WEBP image.' });
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length < 256 || buf.length > 5 * 1024 * 1024) {
        return res.status(422).json({ ok: false, error: 'Image must be under 5 MB.' });
      }
      const mime = ctype.split(';')[0].trim();
      return res.json({
        ok: true,
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
        mimeType: mime,
        sizeBytes: buf.length,
      });
    } catch {
      return res.status(422).json({ ok: false, error: 'Timed out or could not fetch remote image.' });
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/media/concept-image', requireAuthOrActiveGuest, async (req: Request, res: Response) => {
    const { prompt = '', aspectRatio = '16:9', seed } = req.body ?? {};
    const clean = typeof prompt === 'string' ? prompt.trim().slice(0, 800) : '';
    if (!clean) {
      return res.status(400).json({ ok: false, error: 'Concept prompt is required.' });
    }
    const safety = checkPhotoPromptSafety(clean);
    if (!safety.safe) {
      return res.status(400).json({
        ok: false,
        blocked: true,
        code: 'BLOCKED_UNSAFE_PROMPT',
        error: PHOTO_SAFETY_POLICY_MESSAGE,
      });
    }
    const safeAspect = (
      aspectRatio === '1:1' || aspectRatio === '16:9' || aspectRatio === '9:16' || aspectRatio === '4:3'
        ? aspectRatio
        : '16:9'
    ) as '1:1' | '16:9' | '9:16' | '4:3';
    try {
      const parsedSeed = Number(seed);
      const result = await generateZeroWatermarkImage(clean, safeAspect, {
        seed:
          Number.isInteger(parsedSeed) && parsedSeed > 0 && parsedSeed <= 2_147_483_647
            ? parsedSeed
            : undefined,
      });
      return res.json({
        ok: true,
        dataUrl: result.base64,
        provider: result.provider,
        englishPrompt: result.englishPrompt,
        needsBottomCrop: result.needsBottomCrop,
        width: result.width,
        height: result.height,
        seed: result.seed,
      });
    } catch (err) {
      if (err instanceof UnsafePromptError) {
        return res.status(400).json({
          ok: false,
          blocked: true,
          code: 'BLOCKED_UNSAFE_PROMPT',
          error: PHOTO_SAFETY_POLICY_MESSAGE,
        });
      }
      return res.status(503).json({
        ok: false,
        retryable: true,
        error: err instanceof Error ? err.message : 'All image engines timed out. Tap Retry.',
      });
    }
  });

  async function resolveConceptPhotoHandler(req: Request, res: Response) {
    const tokenPayload = getTokenFromRequest(req);
    const clientId = String(req.header('x-astra-client-id') || '').trim();
    if (!tokenPayload && !clientId && !req.body?.isGuest && req.query?.isGuest !== '1') {
      return res.status(401).json({
        ok: false,
        authRequired: true,
        error: 'Authentication or active browser session required.',
      });
    }
    const bodyObj = (req.body ?? {}) as Record<string, unknown>;
    const rawInput =
      typeof bodyObj.query === 'string'
        ? bodyObj.query
        : typeof bodyObj.prompt === 'string'
          ? bodyObj.prompt
          : typeof bodyObj.q === 'string'
            ? bodyObj.q
            : typeof req.query.q === 'string'
              ? req.query.q
              : typeof req.query.query === 'string'
                ? req.query.query
                : '';
    const cleanQuery = rawInput.trim().slice(0, 240);
    if (!cleanQuery) {
      return res.status(400).json({ ok: false, error: 'Concept query is required.' });
    }

    const fetchVerifiedRasterAsBase64 = async (
      candidateUrl: string,
    ): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG' } | null> => {
      try {
        const safeUrl = await assertSafePublicUrl(candidateUrl);
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8_000);
        try {
          const upstream = await fetch(safeUrl.toString(), {
            method: 'GET',
            signal: ctrl.signal,
            headers: {
              'User-Agent': 'AstraSeroOS-MediaProxy/4.0',
              Accept: 'image/jpeg, image/png',
            },
          });
          if (!upstream.ok) return null;
          const ctype = (upstream.headers.get('content-type') || '').toLowerCase();
          if (!ctype.startsWith('image/jpeg') && !ctype.startsWith('image/jpg') && !ctype.startsWith('image/png')) {
            return null;
          }
          const buf = Buffer.from(await upstream.arrayBuffer());
          if (buf.length < 1500 || buf.length > 4 * 1024 * 1024) return null;
          const isPng = ctype.includes('png');
          const mime = isPng ? 'image/png' : 'image/jpeg';
          return {
            dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
            format: isPng ? 'PNG' : 'JPEG',
          };
        } finally {
          clearTimeout(timer);
        }
      } catch {
        return null;
      }
    };

    // 1. Wikimedia Commons primary real-photo lookup
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5_500);
      try {
        const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          cleanQuery,
        )}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=1024&format=json&origin=*`;
        const wRes = await fetch(wikiUrl, {
          signal: ctrl.signal,
          headers: { 'User-Agent': 'AstraSeroOS/4.0' },
        });
        if (wRes.ok) {
          const wData = (await wRes.json()) as {
            query?: {
              pages?: Record<
                string,
                {
                  title?: string;
                  imageinfo?: Array<{ url?: string; thumburl?: string; mime?: string }>;
                }
              >;
            };
          };
          for (const page of Object.values(wData.query?.pages || {})) {
            const info = page.imageinfo?.[0];
            const mime = (info?.mime || '').toLowerCase();
            const candidate = info?.thumburl || info?.url;
            if (!candidate || (!mime.includes('jpeg') && !mime.includes('jpg') && !mime.includes('png'))) {
              continue;
            }
            const img = await fetchVerifiedRasterAsBase64(candidate);
            if (img) {
              return res.json({
                ok: true,
                dataUrl: img.dataUrl,
                format: img.format,
                caption: String(page.title || cleanQuery).replace(/^File:/i, '').replace(/\.[^.]+$/, '').slice(0, 82),
                source: 'wikimedia-commons',
              });
            }
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // fall through to Openverse
    }

    // 2. Openverse Creative Commons real-photo fallback
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5_500);
      try {
        const ovUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQuery)}&page_size=5`;
        const oRes = await fetch(ovUrl, {
          signal: ctrl.signal,
          headers: { 'User-Agent': 'AstraSeroOS/4.0' },
        });
        if (oRes.ok) {
          const oData = (await oRes.json()) as {
            results?: Array<{ title?: string; url?: string; thumbnail?: string }>;
          };
          for (const item of oData.results || []) {
            const candidate = item.thumbnail || item.url;
            if (!candidate) continue;
            const img = await fetchVerifiedRasterAsBase64(candidate);
            if (img) {
              return res.json({
                ok: true,
                dataUrl: img.dataUrl,
                format: img.format,
                caption: String(item.title || cleanQuery).slice(0, 82),
                source: 'openverse',
              });
            }
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // fall through to FLUX Pro generator
    }

    // 3. Guaranteed FLUX Pro zero-watermark Base64 fallback (allowed for signed-in users or active guests)
    if (!tokenPayload && getGuestSparksUsed(req) > GUEST_LIMIT) {
      return res.status(401).json({
        ok: false,
        authRequired: true,
        error: 'Sign in to generate synthetic concept artwork.',
      });
    }
    try {
      assertSafePhotoPromptOrThrow(cleanQuery);
      const generated = await generateZeroWatermarkImage(cleanQuery, '16:9');
      const format: 'JPEG' | 'PNG' = generated.base64.includes('image/png') ? 'PNG' : 'JPEG';
      return res.json({
        ok: true,
        dataUrl: generated.base64,
        format,
        caption: String(generated.englishPrompt || cleanQuery).slice(0, 82),
        source: generated.provider,
        needsBottomCrop: generated.needsBottomCrop,
      });
    } catch (err) {
      if (err instanceof UnsafePromptError) {
        return res.status(400).json({
          ok: false,
          blocked: true,
          code: 'BLOCKED_UNSAFE_PROMPT',
          error: PHOTO_SAFETY_POLICY_MESSAGE,
        });
      }
      return res.status(503).json({
        ok: false,
        retryable: true,
        error: err instanceof Error ? err.message : 'Unable to resolve concept photo.',
      });
    }
  }

  app.post('/api/media/concept-photo', resolveConceptPhotoHandler);
  app.get('/api/media/concept-photo', resolveConceptPhotoHandler);

  // ₹0 Strictly Watermark-Free Public Media Search (Wikimedia Commons + Openverse, supporting optional GIFs for PPTX)
  app.post('/api/studio/media-search', async (req: Request, res: Response) => {
    const tokenPayload = getTokenFromRequest(req);
    const clientId = String(req.header('x-astra-client-id') || '').trim();
    if (!tokenPayload && !clientId && !req.body?.isGuest) {
      return res.status(401).json({
        ok: false,
        authRequired: true,
        error: 'Authentication or active browser session required.',
      });
    }

    const { query = '', limit = 6, allowGif = false } = req.body ?? {};
    const cleanQuery = String(query || '').trim().slice(0, 180);
    if (!cleanQuery) {
      return res.status(400).json({ ok: false, error: 'Search query is required.' });
    }
    const maxResults = Math.max(1, Math.min(8, Math.round(Number(limit) || 6)));
    const wantGif = Boolean(allowGif);

    const WATERMARKED_PATTERN =
      /(shutterstock|gettyimages|istockphoto|alamy|depositphotos|123rf|dreamstime|vecteezy|bigstockphoto|pond5|stocksy|canstockphoto|watermark)/i;

    const results: Array<{
      id: string;
      dataUrl: string;
      format: 'JPEG' | 'PNG' | 'GIF';
      caption: string;
      source: 'wikimedia-commons' | 'openverse';
      isGif: boolean;
    }> = [];
    const seenUrls = new Set<string>();

    const fetchVerifiedMedia = async (
      candidateUrl: string,
    ): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG' | 'GIF'; isGif: boolean } | null> => {
      if (!candidateUrl || seenUrls.has(candidateUrl) || WATERMARKED_PATTERN.test(candidateUrl)) {
        return null;
      }
      seenUrls.add(candidateUrl);
      try {
        const safeUrl = await assertSafePublicUrl(candidateUrl);
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 7_500);
        try {
          const upstream = await fetch(safeUrl.toString(), {
            method: 'GET',
            signal: ctrl.signal,
            headers: {
              'User-Agent': 'AstraSeroOS-MediaProxy/4.0',
              Accept: wantGif ? 'image/jpeg, image/png, image/gif' : 'image/jpeg, image/png',
            },
          });
          if (!upstream.ok) return null;
          const ctype = (upstream.headers.get('content-type') || '').toLowerCase();
          const isGif = ctype.includes('image/gif');
          const isPng = ctype.includes('image/png');
          const isJpeg = ctype.includes('image/jpeg') || ctype.includes('image/jpg');
          if (!isJpeg && !isPng && !(wantGif && isGif)) return null;
          const buf = Buffer.from(await upstream.arrayBuffer());
          if (buf.length < 1500 || buf.length > 4 * 1024 * 1024) return null;
          const mime = isGif ? 'image/gif' : isPng ? 'image/png' : 'image/jpeg';
          return {
            dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
            format: isGif ? 'GIF' : isPng ? 'PNG' : 'JPEG',
            isGif,
          };
        } finally {
          clearTimeout(timer);
        }
      } catch {
        return null;
      }
    };

    // 1. Wikimedia Commons free public media search
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6_000);
      try {
        const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          wantGif ? `${cleanQuery} filetype:bitmap|drawing` : cleanQuery,
        )}&gsrnamespace=6&gsrlimit=10&prop=imageinfo&iiprop=url|mime&iiurlwidth=1000&format=json&origin=*`;
        const wRes = await fetch(wikiUrl, {
          signal: ctrl.signal,
          headers: { 'User-Agent': 'AstraSeroOS/4.0' },
        });
        if (wRes.ok) {
          const wData = (await wRes.json()) as {
            query?: {
              pages?: Record<
                string,
                {
                  title?: string;
                  imageinfo?: Array<{ url?: string; thumburl?: string; mime?: string }>;
                }
              >;
            };
          };
          for (const page of Object.values(wData.query?.pages || {})) {
            if (results.length >= maxResults) break;
            const titleRaw = String(page.title || cleanQuery);
            if (WATERMARKED_PATTERN.test(titleRaw)) continue;
            const info = page.imageinfo?.[0];
            const mime = (info?.mime || '').toLowerCase();
            const isGifMime = mime.includes('gif');
            const candidate = isGifMime && wantGif ? info?.url : info?.thumburl || info?.url;
            if (
              !candidate ||
              (!mime.includes('jpeg') && !mime.includes('jpg') && !mime.includes('png') && !(wantGif && isGifMime))
            ) {
              continue;
            }
            const img = await fetchVerifiedMedia(candidate);
            if (img) {
              results.push({
                id: `wm-${Date.now()}-${results.length}`,
                dataUrl: img.dataUrl,
                format: img.format,
                isGif: img.isGif,
                caption: titleRaw.replace(/^File:/i, '').replace(/\.[^.]+$/, '').slice(0, 82),
                source: 'wikimedia-commons',
              });
            }
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // fall through to Openverse
    }

    // 2. Openverse CC0/CC-BY public photo search (strictly filtering watermarked sources)
    if (results.length < maxResults) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6_000);
        try {
          const ovUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQuery)}&page_size=12`;
          const oRes = await fetch(ovUrl, {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'AstraSeroOS/4.0' },
          });
          if (oRes.ok) {
            const oData = (await oRes.json()) as {
              results?: Array<{
                title?: string;
                url?: string;
                thumbnail?: string;
                source?: string;
                creator?: string;
              }>;
            };
            for (const item of oData.results || []) {
              if (results.length >= maxResults) break;
              const combinedText = `${item.url || ''} ${item.thumbnail || ''} ${item.title || ''} ${item.source || ''} ${item.creator || ''}`;
              if (WATERMARKED_PATTERN.test(combinedText)) continue;
              const candidate = item.thumbnail || item.url;
              if (!candidate) continue;
              const img = await fetchVerifiedMedia(candidate);
              if (img) {
                results.push({
                  id: `ov-${Date.now()}-${results.length}`,
                  dataUrl: img.dataUrl,
                  format: img.format,
                  isGif: img.isGif,
                  caption: String(item.title || cleanQuery).slice(0, 82),
                  source: 'openverse',
                });
              }
            }
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // non-blocking
      }
    }

    return res.json({
      ok: true,
      query: cleanQuery,
      results,
    });
  });

  // ADMIN ONLY: Astra Sentinel Dynamic QA Endpoints
  app.get('/api/admin/sentinel/overview', requireAdmin, async (_req: Request, res: Response) => {
    const cf = resolveCloudflareConfig();
    const keys = {
      gemini: { configured: getGeminiKeyPool().length > 0, poolSize: getGeminiKeyPool().length, models: ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-2.5-flash', 'gemini-2.5-pro'] },
      groq: { configured: isEnvConfigured('GROQ_API_KEY'), models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] },
      openrouter: { configured: isEnvConfigured('OPENROUTER_API_KEY'), models: ['openrouter/free'] },
      cloudflare: { configured: Boolean(cf.accountId && cf.apiToken), models: ['@cf/black-forest-labs/flux-1-schnell', '@cf/black-forest-labs/flux-2-klein-4b'] },
      hf: { configured: resolveHfApiKey().length > 4, models: ['black-forest-labs/FLUX.1-schnell', 'stabilityai/stable-diffusion-xl-base-1.0', 'facebook/musicgen-small'] },
      youtube: { configured: resolveYouTubeApiKey().length > 6, api: 'YouTube Data API v3' },
      drive: { configured: resolveDriveApiKey().length > 6, folderId: ASTRA_VAULT_ROOT_FOLDER_ID },
    };
    return res.json({ ok: true, keys, recentErrors: recentNiErrors.slice(0, 10) });
  });

  app.post('/api/admin/sentinel/probe-model', requireAdmin, async (req: Request, res: Response) => {
    const { modelId = 'astra-flash', prompt = 'Reply concisely with 1 sentence confirming system precision.' } = req.body ?? {};
    const startedAt = Date.now();
    const ai = createGeminiClient();
    try {
      const result = await generateWithFailover(
        ai,
        String(modelId),
        [{ role: 'user', parts: [{ text: String(prompt).slice(0, 400) }] }],
        CORE_BRANDING_AND_QUALITY_DIRECTIVE,
        undefined,
        15_000,
      );
      return res.json({
        ok: true,
        passed: true,
        latencyMs: Date.now() - startedAt,
        usedModelLabel: result.usedModelLabel,
        rawModel: result.apiModelUsed,
        provider: result.providerUsed,
        keySlot: result.keySlot,
        routedVia: result.routedVia,
        preview: result.text.slice(0, 220),
      });
    } catch (err) {
      return res.json({
        ok: true,
        passed: false,
        latencyMs: Date.now() - startedAt,
        rawModel: String(modelId),
        exactError: sanitizeClientError(err),
      });
    }
  });

  app.post('/api/admin/sentinel/vision-audit', requireAdmin, async (req: Request, res: Response) => {
    const { imageDataUrl = '', prompt = '' } = req.body ?? {};
    const cleanImages = sanitizeImageParts([
      {
        mimeType: String(imageDataUrl).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/)?.[1] || 'image/png',
        data: String(imageDataUrl),
      },
    ]);
    if (cleanImages.length === 0) {
      return res.status(400).json({ ok: false, error: 'Valid imageDataUrl is required for Vision Audit.' });
    }
    const clients = createGeminiClients();
    if (clients.length === 0) {
      return res.status(503).json({ ok: false, error: 'GEMINI_API_KEY required for Vision Audit.' });
    }
    const startedAt = Date.now();
    const visionModels = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'] as const;
    const auditPromptText = `Evaluate this visual asset created for prompt: "${String(prompt).slice(0, 300)}".
Note: It may be a photographic render OR a clean typographic Canvas design poster / artwork. Grade objectively on visual sharpness, clean color balance, legibility (if graphic poster), and absence of third-party watermarks (such as "pollinations.ai", "shutterstock", or broken artifacts). Do NOT penalize graphic Canvas cards for being stylized vector posters.
Return strict raw JSON ONLY (zero markdown code fences): { "score": number (1-10), "pass": boolean (true if score >= 6 and clean), "sharpness": string, "promptMatch": string, "textLegible": string, "watermarkFree": boolean, "verdict": string }.`;

    let lastErr: unknown = null;
    let lastModel: string = visionModels[0];

    for (const modelName of visionModels) {
      lastModel = modelName;
      for (const { client, slotLabel } of clients) {
        try {
          const auditRes = await callWithTimeout(
            client.models.generateContent({
              model: modelName,
              contents: [
                {
                  role: 'user',
                  parts: [...cleanImages, { text: auditPromptText }],
                },
              ],
              config: {
                safetySettings: PHOTO_GEMINI_SAFETY_SETTINGS,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    score: { type: Type.NUMBER },
                    pass: { type: Type.BOOLEAN },
                    sharpness: { type: Type.STRING },
                    promptMatch: { type: Type.STRING },
                    textLegible: { type: Type.STRING },
                    watermarkFree: { type: Type.BOOLEAN },
                    verdict: { type: Type.STRING },
                  },
                  required: ['score', 'pass', 'sharpness', 'promptMatch', 'textLegible', 'watermarkFree', 'verdict'],
                },
              },
            }),
            16_000,
          );
          const cleanedJson = stripMarkdownCodeFences(auditRes.text ?? '');
          const jsonCandidate = cleanedJson.match(/\{[\s\S]*\}/)?.[0] || cleanedJson || '{}';
          const parsed = JSON.parse(jsonCandidate) as Record<string, unknown>;
          return res.json({
            ok: true,
            latencyMs: Date.now() - startedAt,
            modelUsed: modelName,
            audit: parsed,
          });
        } catch (err) {
          lastErr = err;
          recordNiError(modelName, slotLabel, err);
        }
      }
    }

    return res.json({
      ok: true,
      latencyMs: Date.now() - startedAt,
      modelUsed: lastModel,
      audit: {
        score: 0,
        pass: false,
        verdict: sanitizeClientError(lastErr),
      },
      exactError: sanitizeClientError(lastErr),
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Astra Sero OS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Astra Sero OS server:', err);
  process.exit(1);
});
