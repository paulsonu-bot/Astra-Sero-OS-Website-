import type { UserSession } from './types';

export type AuthCheckOutcome =
  | {
      status: 'authenticated';
      session: UserSession;
      authToken: string | null;
      guestSparksRemaining?: number;
    }
  | {
      status: 'unauthenticated';
      guestSparksRemaining?: number;
    }
  | {
      status: 'invalid_signature';
      guestSparksRemaining?: number;
    }
  | {
      status: 'transient_error';
    };

export function isTransientAuthStatus(httpStatus: number): boolean {
  return httpStatus === 502 || httpStatus === 503 || httpStatus === 504 || httpStatus >= 500;
}

export interface VerifyAuthOptions {
  token?: string | null;
  clientId: string;
  maxRetries?: number;
  retryDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  signal?: AbortSignal;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Verifies `/api/auth/me` via both HttpOnly cookie and optional `astra_auth_token` Bearer header.
 * Retries up to 2 times (1.5s delay) on network hiccups or Cloud Run cold-start 502/503/504
 * responses, and signals `invalid_signature` ONLY on a confirmed HTTP 401.
 */
export async function verifyAuthSessionWithRetry({
  token = null,
  clientId,
  maxRetries = 2,
  retryDelayMs = 1500,
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
  signal,
}: VerifyAuthOptions): Promise<AuthCheckOutcome> {
  const totalAttempts = 1 + Math.max(0, maxRetries);

  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    if (signal?.aborted) {
      return { status: 'transient_error' };
    }

    try {
      const headers: Record<string, string> = {
        'X-Astra-Client-Id': clientId,
        'X-Requested-With': 'AstraSeroOS',
      };
      if (token && token.trim().length > 0) {
        headers.Authorization = `Bearer ${token.trim()}`;
      }

      const res = await fetchImpl('/api/auth/me', {
        method: 'GET',
        credentials: 'include',
        headers,
        signal,
      });

      if (res.status === 401) {
        let guestRemaining: number | undefined;
        try {
          const errBody = (await res.json()) as { guestSparksRemaining?: unknown };
          if (typeof errBody?.guestSparksRemaining === 'number') {
            guestRemaining = errBody.guestSparksRemaining;
          }
        } catch {
          // ignore body parse failure on 401
        }
        return {
          status: 'invalid_signature',
          guestSparksRemaining: guestRemaining,
        };
      }

      if (isTransientAuthStatus(res.status)) {
        if (attempt < totalAttempts - 1) {
          await sleepImpl(retryDelayMs);
          continue;
        }
        return { status: 'transient_error' };
      }

      if (!res.ok) {
        return { status: 'unauthenticated' };
      }

      const data = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        session?: UserSession | null;
        authToken?: string | null;
        guestSparksRemaining?: number;
      };

      const guestSparksRemaining =
        typeof data?.guestSparksRemaining === 'number' ? data.guestSparksRemaining : undefined;

      if (data?.ok && data.authenticated && data.session) {
        return {
          status: 'authenticated',
          session: data.session,
          authToken: typeof data.authToken === 'string' && data.authToken ? data.authToken : token,
          guestSparksRemaining,
        };
      }

      return {
        status: 'unauthenticated',
        guestSparksRemaining,
      };
    } catch {
      if (signal?.aborted) {
        return { status: 'transient_error' };
      }
      if (attempt < totalAttempts - 1) {
        await sleepImpl(retryDelayMs);
        continue;
      }
      return { status: 'transient_error' };
    }
  }

  return { status: 'transient_error' };
}
