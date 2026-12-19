# Security Summary

**Reviewed Files**: 19
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Permissive Login Bypass | `server.ts` | 661 | Any unregistered email and 6-character password was granted a `MEMBER` session without verifying an existing account or matching password. | High | Fixed | Replaced with strict persistent user registration (`INITIATE ASTRA`, min 8-char password + Terms) and strict sign-in (`ENTER ASTRA`) using salted `crypto.scryptSync` password hashing and `crypto.timingSafeEqual` verification. |
| Mock Google OAuth Bypass | `server.ts`, `src/components/BootAndAuth.tsx` | 575, 92 | Clicking "Continue with Google" sent `{ provider: "google" }` and immediately minted a fake `creator@astrasero.os` session with no real OAuth verification. | High | Fixed | Wired `Continue with Google` to real Firebase `signInWithPopup(auth, new GoogleAuthProvider())` (with mobile `signInWithRedirect` fallback) and added server-side `POST /api/auth/google` verifying the real Firebase ID token via `firebase-admin/auth` `verifyIdToken()` before issuing a session. |
| Hardcoded Privileged Credentials | `server.ts` | 602 | Hardcoded Admin and Developer email/password fallbacks existed in server source code outside production. | High | Fixed | Removed all hardcoded credentials from source code; `ADMIN` and `DEVELOPER` login now checks `ASTRA_ADMIN_EMAIL`, `ASTRA_ADMIN_PASSWORD`, `ASTRA_DEV_EMAIL`, and `ASTRA_DEV_PASSWORD` strictly from server `process.env` via `crypto.timingSafeEqual`. |
| Client-Side Role Spoofing (`localStorage`) | `src/App.tsx` | 114 | User sessions and roles (`role`, `actualRole`) were hydrated directly from `localStorage`, allowing anyone to edit `localStorage` to impersonate `ADMIN` in the UI. | High | Fixed | Switched to HMAC-SHA256 signed `HttpOnly; Secure; SameSite=None; Partitioned` session cookies verified on every load via `GET /api/auth/me`, purging legacy `localStorage` session records. |
| Unauthenticated NI Endpoint & Guest Cap Bypass | `server.ts` | 963 | Sending `isGuest: false` without a session cookie allowed unauthenticated callers to bypass the 3-prompt Guest cap and access Gemini endpoints directly. | High | Fixed | Updated `checkAndConsumeServerSpark` and added `requireAuthOrActiveGuest` so unauthenticated callers without explicit Guest Mode receive HTTP `401`, and Guest Mode is strictly capped at 3 prompts via a signed server-side guest cookie persisted to disk. |
| Cross-Site Mutation Protection (CSRF) | `server.ts` | 305 | Cookie-authenticated `POST` routes had no cross-site request origin or custom header verification. | Medium | Fixed | Added `csrfGuard` middleware verifying same-origin `Origin` or `X-Requested-With: AstraSeroOS` on all cookie-authenticated state-changing `/api/*` requests. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Storage | `server.ts` | Uses per-user 16-byte random salts with `crypto.scryptSync` (64-byte key) and `crypto.timingSafeEqual` comparisons plus dummy scrypt work on unknown emails. |
| Session Cookies | `server.ts` | Signs session payloads with HMAC-SHA256 using `process.env.ASTRA_SESSION_SECRET` (with random boot fallback) and sets `HttpOnly; Secure; SameSite=None; Partitioned`. |
| Google OAuth Verification | `server.ts`, `src/lib/firebase.ts` | Authenticates via real Firebase `GoogleAuthProvider`, cryptographically validates the ID token and `email_verified === true` on the server before minting a `MEMBER` session. |
| Firestore Access Control | `firestore.rules` | Enforces default-deny catch-all, split-collection PII isolation (`/users/{uid}/private/account`), verified-email owner checks, strict schema allowlists, immutable fields, and denies all client writes to `/admins`. |
| Dependency Audit | `package.json` | Ran `bun audit`; flagged transitive alerts are inside upstream SDK/build tooling (`@grpc/grpc-js` under Firebase SDKs and `glob`/`minimatch` under ESLint/PWA build tools), none of which expose untrusted input in runtime auth paths. |

## PoC Verification

### 1. Unregistered Email & Wrong Password Login Attempt
#### Summary
| Field | Value |
|---|---|
| Issue Type | Permissive Authentication Bypass |
| Impact | High |
| Affected File | `server.ts:699` |
| Test Scenario | `POST /api/auth/verify` with `{ "email": "ghost@example.com", "password": "wrongpassword123", "mode": "signin" }` |

#### How It Was Fixed
Removed the fallback branch that minted a `MEMBER` session for any valid email and 6-character password; sign-in now requires either a constant-time match against server environment Admin/Developer secrets or an existing salted `scryptSync` password match in the persistent user store.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `handleAuthVerify` (`server.ts:699`) | Enters strict sign-in branch |
| 2 | Checks env-configured Admin/Developer secrets (`server.ts:718-770`) | No match |
| 3 | Looks up `ghost@example.com` in `store.users` (`server.ts:775`) | Not found; runs `runDummyScrypt` and returns HTTP `401` `{ ok: false, error: "Invalid email or password" }` |

#### Conclusion
**Fix Verified** - Unregistered accounts and incorrect passwords are unconditionally rejected with HTTP `401` and no session cookie is issued.

---

### 2. Forged Mock Google Sign-In Payload
#### Summary
| Field | Value |
|---|---|
| Issue Type | OAuth Authentication Bypass |
| Impact | High |
| Affected File | `server.ts:703` & `server.ts:815` |
| Test Scenario | `POST /api/auth/verify` with `{ "provider": "google" }` and `POST /api/auth/google` with `{ "idToken": "forged.jwt.token", "agreedTerms": true }` |

#### How It Was Fixed
Blocked `{ provider: "google" }` on `/api/auth/verify` and required `/api/auth/google` to verify a genuine Firebase ID token via `firebase-admin/auth` `verifyIdToken()` before minting any session.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `{ provider: "google" }` hits `handleAuthVerify` (`server.ts:703`) | Immediately rejected with HTTP `400` |
| 2 | Forged token hits `handleAuthGoogle` (`server.ts:815`) | `firebaseAuth.verifyIdToken()` throws signature validation error |
| 3 | Catch handler executes (`server.ts:897`) | Returns HTTP `401` `{ ok: false, error: "Google Sign-In was cancelled or failed. Please try again." }` |

#### Conclusion
**Fix Verified** - Forged or missing Google OAuth tokens cannot obtain a session.

---

### 3. Client-Side `localStorage` Admin Role Spoofing
#### Summary
| Field | Value |
|---|---|
| Issue Type | Privilege Escalation via Client Storage |
| Impact | High |
| Affected File | `src/App.tsx:168` & `server.ts:340` |
| Test Scenario | Attacker writes `{"role":"ADMIN","actualRole":"ADMIN"}` to `localStorage["astra_sero_session_v1"]` and reloads the page or calls `GET /api/waitlist` |

#### How It Was Fixed
Removed reading sessions from `localStorage`, actively purged legacy `astra_sero_session_v1` entries on load, and hydrated session identity exclusively from `GET /api/auth/me` backed by an HMAC-SHA256 signed `HttpOnly` cookie. Admin routes independently verify `actualRole === 'ADMIN'` from the signed cookie via `requireAdmin`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Browser loads `App.tsx` (`src/App.tsx:171`) | Purges `astra_sero_session_v1` and calls `GET /api/auth/me` with `credentials: 'include'` |
| 2 | Server evaluates `getTokenFromRequest(req)` (`server.ts:288`) | No valid HMAC-signed `astra_session` cookie present |
| 3 | `/api/auth/me` returns `{ authenticated: false, session: null }`; `/api/waitlist` returns HTTP `403` | Attacker stays strictly on the Login Screen and cannot access Admin data |

#### Conclusion
**Fix Verified** - Editing `localStorage` cannot bypass authentication or escalate privileges to `ADMIN` or `DEVELOPER`.

---

### 4. Unauthenticated NI Chat / Guest 3-Spark Cap Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication & Quota Bypass |
| Impact | High |
| Affected File | `server.ts:227` & `server.ts:950` |
| Test Scenario | Unauthenticated caller sends `POST /api/ni/chat` with `{ "isGuest": false, "messages": [{"role":"user","content":"hi"}] }` or attempts a 4th prompt in Guest Mode |

#### How It Was Fixed
Updated `checkAndConsumeServerSpark` to return `{ allowed: false, authRequired: true }` (HTTP `401`) whenever no valid signed session exists and `isGuest` is false, and strictly persisted Guest usage against a signed `astra_guest` HTTP-only cookie + fingerprint key capped at 3 prompts.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `isGuest: false` request hits `/api/ni/chat` | `checkAndConsumeServerSpark` finds no signed session and returns `authRequired: true` (`server.ts:242`) -> HTTP `401` |
| 2 | Guest sends 4th prompt with `isGuest: true` | `getGuestSparksUsed(req)` returns `3 >= GUEST_LIMIT` (`server.ts:247`) -> HTTP `429` prompting verified login |

#### Conclusion
**Fix Verified** - Unauthenticated callers are hard-blocked and Guest Mode cannot exceed 3 prompts.
