import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db, OperationType, syncGoogleUserProfile } from './firebase';
import type {
  AstraCore,
  ChatThread,
  KanbanCard,
  SparkSaveState,
  VaultItem,
  WorkspaceProject,
} from './types';

export type WorkspaceSliceId = 'chats' | 'projects' | 'kanban' | 'cores' | 'vault' | 'spark';

export const WORKSPACE_SLICES: WorkspaceSliceId[] = [
  'chats',
  'projects',
  'kanban',
  'cores',
  'vault',
  'spark',
];

export interface CloudWorkspaceSnapshot {
  chats?: ChatThread[];
  projects?: WorkspaceProject[];
  kanban?: KanbanCard[];
  cores?: AstraCore[];
  vault?: VaultItem[];
  spark?: SparkSaveState;
}

const existingSliceDocs = new Set<string>();
const lastSyncedSignatures = new Map<string, string>();
const ensuredUserProfiles = new Set<string>();

/**
 * Recursively strips `undefined` values so Firestore never rejects writes.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== undefined)
      .map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Compacts chat threads for Firestore (< 1MB document limit):
 * - Excludes Ghost Mode threads
 * - Strips heavy base64 image dataUrls from attachments
 * - Bounds thread count (<= 35) and messages per thread (<= 35)
 */
export function sanitizeThreadsForCloud(threads: ChatThread[]): ChatThread[] {
  return threads
    .filter((t) => !t.ghost)
    .slice(0, 35)
    .map((thread) =>
      stripUndefinedDeep({
        ...thread,
        title: String(thread.title || 'New NI Session').slice(0, 120),
        messages: (thread.messages || []).slice(-35).map((msg) => ({
          ...msg,
          content: String(msg.content || '').slice(0, 8000),
          attachments: (msg.attachments || []).slice(0, 4).map((att) => ({
            id: att.id,
            name: String(att.name || '').slice(0, 120),
            type: att.type,
            content: String(att.content || '').slice(0, 1200),
            mimeType: att.mimeType,
            // Never store raw base64 blobs inside Firestore documents
          })),
        })),
      }),
    );
}

export function sanitizeListForCloud<T>(items: T[], maxItems = 120): T[] {
  return items.slice(0, Math.min(250, maxItems)).map((item) => stripUndefinedDeep(item));
}

export function mergeByIdTimestamp<
  T extends { id: string; updatedAt?: number; createdAt?: number },
>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of remote) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  for (const item of local) {
    if (!item || typeof item.id !== 'string') continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      const localTs = item.updatedAt ?? item.createdAt ?? 0;
      const remoteTs = prev.updatedAt ?? prev.createdAt ?? 0;
      map.set(item.id, localTs >= remoteTs ? item : prev);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0),
  );
}

function clampLevel(a: number | undefined, b: number | undefined): number {
  const n1 = typeof a === 'number' && Number.isFinite(a) ? Math.floor(a) : 1;
  const n2 = typeof b === 'number' && Number.isFinite(b) ? Math.floor(b) : 1;
  return Math.max(1, Math.min(100, Math.max(n1, n2)));
}

export function mergeSparkStates(
  local: SparkSaveState,
  remote: Partial<SparkSaveState> | null | undefined,
): SparkSaveState {
  if (!remote || typeof remote !== 'object') return local;

  return {
    mirrorShiftLevel: clampLevel(local.mirrorShiftLevel, remote.mirrorShiftLevel),
    ruleBreakerLevel: clampLevel(local.ruleBreakerLevel, remote.ruleBreakerLevel),
    gravityFlipLevel: clampLevel(local.gravityFlipLevel, remote.gravityFlipLevel),
    cipherLockLevel: clampLevel(local.cipherLockLevel, remote.cipherLockLevel),
    shadowPathLevel: clampLevel(local.shadowPathLevel, remote.shadowPathLevel),
    colorParadoxLevel: clampLevel(local.colorParadoxLevel, remote.colorParadoxLevel),
    signalSplitLevel: clampLevel(local.signalSplitLevel, remote.signalSplitLevel),
    zeroSumGridLevel: clampLevel(local.zeroSumGridLevel, remote.zeroSumGridLevel),
    timeEchoLevel: clampLevel(local.timeEchoLevel, remote.timeEchoLevel),
    patternForgeLevel: clampLevel(local.patternForgeLevel, remote.patternForgeLevel),
    orbitalSyncLevel: clampLevel(local.orbitalSyncLevel, remote.orbitalSyncLevel),
    hexaChainLevel: clampLevel(local.hexaChainLevel, remote.hexaChainLevel),
    prismRicochetLevel: clampLevel(local.prismRicochetLevel, remote.prismRicochetLevel),
    circuitSurgeLevel: clampLevel(local.circuitSurgeLevel, remote.circuitSurgeLevel),
    mentalRiftLevel: clampLevel(local.mentalRiftLevel, remote.mentalRiftLevel),
    quantumSplitLevel: clampLevel(local.quantumSplitLevel, remote.quantumSplitLevel),
    nodeHackLevel: clampLevel(local.nodeHackLevel, remote.nodeHackLevel),
    chronoSliceLevel: clampLevel(local.chronoSliceLevel, remote.chronoSliceLevel),
    fluxBalanceLevel: clampLevel(local.fluxBalanceLevel, remote.fluxBalanceLevel),
    echoChordLevel: clampLevel(local.echoChordLevel, remote.echoChordLevel),
    vortexEscapeLevel: clampLevel(local.vortexEscapeLevel, remote.vortexEscapeLevel),
    logicGateLevel: clampLevel(local.logicGateLevel, remote.logicGateLevel),
    glyphShiftLevel: clampLevel(local.glyphShiftLevel, remote.glyphShiftLevel),
    pulseDodgeLevel: clampLevel(local.pulseDodgeLevel, remote.pulseDodgeLevel),
    chessBlitzLevel: clampLevel(local.chessBlitzLevel, remote.chessBlitzLevel),
    totalSolved: Math.max(local.totalSolved || 0, Number(remote.totalSolved) || 0),
    hardcoreMode: Boolean(local.hardcoreMode || remote.hardcoreMode),
    lastActiveGame: local.lastActiveGame || remote.lastActiveGame || 'mirror',
  };
}

function logSafeFirestoreIssue(error: unknown, operationType: OperationType, path: string): void {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
    },
  };
  // Never crash offline/emulator sessions; surface structured diagnostic quietly
  if (typeof console !== 'undefined') {
    console.warn('Astra Cloud Sync fallback to localStorage:', JSON.stringify(errInfo));
  }
}

export function subscribeFirebaseSyncUser(callback: (user: User | null) => void): () => void {
  try {
    return onAuthStateChanged(auth, (user) => {
      if (user && user.uid && user.emailVerified) {
        callback(user);
      } else {
        callback(null);
      }
    });
  } catch {
    callback(null);
    return () => {};
  }
}

async function ensureParentUserProfile(user: User, referralCode: string): Promise<boolean> {
  if (!user.uid || !user.emailVerified) return false;
  if (ensuredUserProfiles.has(user.uid)) return true;

  try {
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (userSnap.exists()) {
      ensuredUserProfiles.add(user.uid);
      return true;
    }
    await syncGoogleUserProfile(user, referralCode || 'ASTRA-0000');
    ensuredUserProfiles.add(user.uid);
    return true;
  } catch (err) {
    logSafeFirestoreIssue(err, OperationType.GET, `users/${user.uid}`);
    return false;
  }
}

/**
 * Pulls all 6 synced workspace slices from Cloud Firestore for the authenticated user.
 * Safe against offline / emulator / unverified states (returns null on failure).
 */
export async function pullUserWorkspaceFromCloud(
  user: User,
  referralCode: string,
): Promise<CloudWorkspaceSnapshot | null> {
  if (!user.uid || !user.emailVerified) return null;
  const ready = await ensureParentUserProfile(user, referralCode);
  if (!ready) return null;

  const snapshot: CloudWorkspaceSnapshot = {};
  let anyFound = false;

  await Promise.allSettled(
    WORKSPACE_SLICES.map(async (sliceId) => {
      const path = `users/${user.uid}/workspace/${sliceId}`;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid, 'workspace', sliceId));
        if (!snap.exists()) return;
        existingSliceDocs.add(`${user.uid}:${sliceId}`);
        const raw = snap.data() as {
          items?: unknown[];
          data?: Record<string, unknown>;
        };
        anyFound = true;
        if (sliceId === 'spark' && raw.data && typeof raw.data === 'object') {
          snapshot.spark = raw.data as unknown as SparkSaveState;
        } else if (Array.isArray(raw.items)) {
          if (sliceId === 'chats') snapshot.chats = raw.items as ChatThread[];
          else if (sliceId === 'projects') snapshot.projects = raw.items as WorkspaceProject[];
          else if (sliceId === 'kanban') snapshot.kanban = raw.items as KanbanCard[];
          else if (sliceId === 'cores') snapshot.cores = raw.items as AstraCore[];
          else if (sliceId === 'vault') snapshot.vault = raw.items as VaultItem[];
        }
      } catch (err) {
        logSafeFirestoreIssue(err, OperationType.GET, path);
      }
    }),
  );

  return anyFound ? snapshot : null;
}

/**
 * Writes a single workspace slice to Cloud Firestore under `/users/{uid}/workspace/{sliceId}`.
 * Skips no-op writes and wraps all operations in safe try/catch so offline sessions never crash.
 */
export async function pushWorkspaceSliceToCloud(
  user: User,
  referralCode: string,
  sliceId: WorkspaceSliceId,
  payload: { items?: unknown[]; data?: Record<string, unknown> },
): Promise<boolean> {
  if (!user.uid || !user.emailVerified) return false;
  if (auth.currentUser?.uid !== user.uid) return false;

  const safeItems = Array.isArray(payload.items) ? sanitizeListForCloud(payload.items, 120) : [];
  const safeData =
    payload.data && typeof payload.data === 'object'
      ? stripUndefinedDeep(payload.data)
      : {};

  const cacheKey = `${user.uid}:${sliceId}`;
  const signature = JSON.stringify({ items: safeItems, data: safeData });
  if (lastSyncedSignatures.get(cacheKey) === signature) {
    return true;
  }
  // Safety guard: keep every Firestore write comfortably below 750 KB
  if (signature.length > 750_000) {
    return false;
  }

  const ready = await ensureParentUserProfile(user, referralCode);
  if (!ready) return false;

  const docRef = doc(db, 'users', user.uid, 'workspace', sliceId);
  const path = `users/${user.uid}/workspace/${sliceId}`;

  try {
    if (existingSliceDocs.has(cacheKey)) {
      await updateDoc(docRef, {
        items: safeItems,
        data: safeData,
        schemaVersion: 1,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = await getDoc(docRef);
      if (existing.exists()) {
        existingSliceDocs.add(cacheKey);
        await updateDoc(docRef, {
          items: safeItems,
          data: safeData,
          schemaVersion: 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(docRef, {
          uid: user.uid,
          slice: sliceId,
          items: safeItems,
          data: safeData,
          schemaVersion: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        existingSliceDocs.add(cacheKey);
      }
    }
    lastSyncedSignatures.set(cacheKey, signature);
    return true;
  } catch (err) {
    logSafeFirestoreIssue(err, OperationType.WRITE, path);
    return false;
  }
}

export function resetCloudSyncMemory(): void {
  existingSliceDocs.clear();
  lastSyncedSignatures.clear();
  ensuredUserProfiles.clear();
}
