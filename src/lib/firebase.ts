import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const authPersistenceReady: Promise<void> =
  typeof window !== 'undefined'
    ? setPersistence(auth, browserLocalPersistence).catch((err) => {
        console.warn('Firebase auth persistence initialization warning:', err);
      })
    : Promise.resolve();

export const db =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export interface GoogleAuthPopupResult {
  status: 'success' | 'redirecting';
  user?: User;
  idToken?: string;
}

/**
 * Initiates genuine Firebase Google OAuth via signInWithPopup, falling back to
 * signInWithRedirect only when the browser blocks popups (e.g. strict mobile browsers).
 * Throws on cancellation or failure — NEVER grants access on error.
 */
export async function signInWithGoogleFirebase(): Promise<GoogleAuthPopupResult> {
  await authPersistenceReady;
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    const idToken = await credential.user.getIdToken(true);
    return { status: 'success', user: credential.user, idToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return { status: 'redirecting' };
    }
    throw err;
  }
}

/**
 * Checks if a mobile signInWithRedirect Google OAuth flow just returned.
 */
export async function consumeGoogleRedirectResult(): Promise<{
  user: User;
  idToken: string;
} | null> {
  await authPersistenceReady;
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    const idToken = await result.user.getIdToken(true);
    return { user: result.user, idToken };
  } catch {
    return null;
  }
}

export async function getActiveFirebaseIdToken(): Promise<string | null> {
  await authPersistenceReady;
  const current = auth.currentUser;
  if (!current || !current.emailVerified) return null;
  try {
    return await current.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Syncs verified Google user profile to Firestore using Split Collection PII isolation:
 * - /users/{uid}: non-PII public profile
 * - /users/{uid}/private/account: strictly owner-isolated email/provider PII
 */
export async function syncGoogleUserProfile(user: User, referralCode: string): Promise<void> {
  if (!user.uid || !user.email || !user.emailVerified) return;

  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'account');

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  const displayName = (user.displayName || user.email.split('@')[0] || 'Creator').slice(0, 80);
  const photoURL = user.photoURL ? user.photoURL.slice(0, 512) : undefined;
  const batch = writeBatch(db);

  if (!existingSnap.exists()) {
    const publicPayload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      referralCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL) {
      publicPayload.photoURL = photoURL;
    }
    batch.set(userRef, publicPayload);
    batch.set(privateRef, {
      uid: user.uid,
      email: user.email,
      provider: 'google',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    const publicUpdate: Record<string, unknown> = {
      displayName,
      updatedAt: serverTimestamp(),
    };
    if (photoURL) {
      publicUpdate.photoURL = photoURL;
    }
    batch.update(userRef, publicUpdate);
    batch.update(privateRef, {
      email: user.email,
      provider: 'google',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // ignore if no Firebase session active
  }
}
