import { useEffect, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Eye, EyeOff, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { AstraLogo } from './AstraLogo';
import { getGreetingForRole } from '../lib/storage';
import {
  consumeGoogleRedirectResult,
  signInWithGoogleFirebase,
  signOutFirebase,
  syncGoogleUserProfile,
} from '../lib/firebase';
import type { UserSession } from '../lib/types';

interface BootAndAuthProps {
  onAuthenticated: (session: UserSession, authToken: string | null) => void;
  onEnterGuestMode: () => Promise<string | null> | void;
  skipBoot?: boolean;
}

type AuthPhase = 'boot' | 'login' | 'unlock';
type AuthTabMode = 'signin' | 'signup';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function BootAndAuth({
  onAuthenticated,
  onEnterGuestMode,
  skipBoot = false,
}: BootAndAuthProps) {
  const [phase, setPhase] = useState<AuthPhase>(skipBoot ? 'login' : 'boot');
  const [authTab, setAuthTab] = useState<AuthTabMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [pendingSession, setPendingSession] = useState<UserSession | null>(null);
  const [pendingToken, setPendingToken] = useState<string | null>(null);

  function triggerAuthError(message: string) {
    setError(message);
    setShakeKey((k) => k + 1);
  }

  useEffect(() => {
    if (phase !== 'boot') return;
    const timer = window.setTimeout(() => {
      setPhase('login');
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Complete mobile signInWithRedirect Google OAuth flow if returning from Google redirect
  useEffect(() => {
    let active = true;
    consumeGoogleRedirectResult().then(async (redirectResult) => {
      if (!active || !redirectResult) return;
      setPhase('login');
      setGoogleLoading(true);
      try {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'AstraSeroOS',
          },
          body: JSON.stringify({
            idToken: redirectResult.idToken,
            agreedTerms: true,
          }),
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok || !data.session) {
          await signOutFirebase();
          triggerAuthError(
            data.error || 'Google Sign-In was cancelled or failed. Please try again.',
          );
          return;
        }
        const verifiedSession = data.session as UserSession;
        void syncGoogleUserProfile(
          redirectResult.user,
          verifiedSession.referralCode || 'ASTRA-0000',
        ).catch(() => {
          /* non-blocking profile sync */
        });
        setPendingSession(verifiedSession);
        setPendingToken(typeof data.authToken === 'string' ? data.authToken : null);
        setPhase('unlock');
      } catch {
        if (active) {
          await signOutFirebase();
          triggerAuthError('Google Sign-In was cancelled or failed. Please try again.');
        }
      } finally {
        if (active) setGoogleLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (phase !== 'unlock' || !pendingSession) return;
    const timer = window.setTimeout(() => {
      onAuthenticated(pendingSession, pendingToken);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [phase, pendingSession, pendingToken, onAuthenticated]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!agreedTerms) {
      triggerAuthError('Please agree to the Astra Sero Terms of Service & Privacy Policy to continue.');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      triggerAuthError('Please enter your email and password.');
      return;
    }

    if (authTab === 'signup') {
      if (!EMAIL_REGEX.test(cleanEmail)) {
        triggerAuthError('Please enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        triggerAuthError('Password must be at least 8 characters long.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = authTab === 'signup' ? '/api/auth/signup' : '/api/auth/verify';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          mode: authTab,
          agreedTerms: true,
          displayName: authTab === 'signup' ? displayName.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.session) {
        triggerAuthError(
          data.error ||
            (authTab === 'signup'
              ? 'Could not initiate your Astra account.'
              : 'Invalid email or password'),
        );
        return;
      }
      setPendingSession(data.session as UserSession);
      setPendingToken(typeof data.authToken === 'string' ? data.authToken : null);
      setPhase('unlock');
    } catch {
      triggerAuthError('Unable to reach Astra Sero authentication service.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleContinue() {
    setError('');
    if (!agreedTerms) {
      triggerAuthError('Please agree to the Astra Sero Terms of Service & Privacy Policy first.');
      return;
    }
    setGoogleLoading(true);
    try {
      const popupResult = await signInWithGoogleFirebase();
      if (popupResult.status === 'redirecting') {
        return;
      }
      if (!popupResult.idToken || !popupResult.user) {
        triggerAuthError('Google Sign-In was cancelled or failed. Please try again.');
        return;
      }

      const res = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({
          idToken: popupResult.idToken,
          agreedTerms: true,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok || !data.session) {
        await signOutFirebase();
        triggerAuthError(
          data.error || 'Google Sign-In was cancelled or failed. Please try again.',
        );
        return;
      }

      const verifiedSession = data.session as UserSession;
      void syncGoogleUserProfile(
        popupResult.user,
        verifiedSession.referralCode || 'ASTRA-0000',
      ).catch(() => {
        /* non-blocking profile sync */
      });

      setPendingSession(verifiedSession);
      setPendingToken(typeof data.authToken === 'string' ? data.authToken : null);
      setPhase('unlock');
    } catch {
      await signOutFirebase();
      triggerAuthError('Google Sign-In was cancelled or failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGuestClick() {
    setError('');
    const errMsg = await onEnterGuestMode();
    if (typeof errMsg === 'string' && errMsg.trim()) {
      triggerAuthError(errMsg);
    }
  }

  const greeting = pendingSession ? getGreetingForRole(pendingSession.role) : null;
  const busy = loading || googleLoading;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[var(--astra-bg)] astra-text-primary flex flex-col items-center justify-center px-4 py-10">
      <div className="astra-aura-bg" aria-hidden="true" />

      <AnimatePresence mode="wait">
        {phase === 'boot' && (
          <motion.div
            key="boot"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.45 }}
            className="relative z-10 flex flex-col items-center justify-center text-center select-none"
          >
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
              <div className="boot-sweep absolute -inset-y-24 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#E8B84B]/20 to-transparent blur-2xl" />
            </div>

            <motion.div
              initial={{ scale: 0.82, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            >
              <AstraLogo size={114} withShimmer />
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.38, duration: 0.6 }}
              className="mt-7 font-display text-2xl sm:text-3xl font-semibold tracking-[0.42em] astra-text-primary pl-[0.42em]"
            >
              ASTRA SERO
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.62, duration: 0.55 }}
              className="mt-2.5 font-mono text-xs tracking-[0.34em] astra-text-gold pl-[0.34em]"
            >
              NEURAL INTELLIGENCE OS
            </motion.p>
          </motion.div>
        )}

        {phase === 'login' && (
          <motion.main
            key="login"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[440px] flex flex-col items-center"
          >
            <div className="mb-6 flex flex-col items-center text-center">
              <AstraLogo size={72} />
              <h1 className="mt-4 font-display text-xl font-semibold tracking-[0.36em] astra-text-primary pl-[0.36em]">
                ASTRA SERO
              </h1>
              <p className="mt-1.5 font-mono text-[11px] tracking-[0.26em] astra-text-gold pl-[0.26em]">
                NEURAL INTELLIGENCE OS
              </p>
            </div>

            <div
              key={shakeKey > 0 ? `card-shake-${shakeKey}` : 'card-static'}
              className={`liquid-glass w-full p-6 sm:p-8 ${shakeKey > 0 ? 'astra-shake' : ''}`}
            >
              {/* Astra-Branded Auth Tabs: ENTER ASTRA / INITIATE ASTRA */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-[14px] bg-black/[0.05] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 mb-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'signin'}
                  onClick={() => {
                    setAuthTab('signin');
                    setError('');
                  }}
                  className={`h-10 rounded-[10px] font-display text-xs font-semibold tracking-[0.14em] transition-all cursor-pointer whitespace-nowrap ${
                    authTab === 'signin'
                      ? 'btn-metallic-gold'
                      : 'astra-text-muted hover:text-[var(--astra-text)]'
                  }`}
                >
                  ENTER ASTRA
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'signup'}
                  onClick={() => {
                    setAuthTab('signup');
                    setError('');
                  }}
                  className={`h-10 rounded-[10px] font-display text-xs font-semibold tracking-[0.14em] transition-all cursor-pointer whitespace-nowrap ${
                    authTab === 'signup'
                      ? 'btn-metallic-gold'
                      : 'astra-text-muted hover:text-[var(--astra-text)]'
                  }`}
                >
                  INITIATE ASTRA
                </button>
              </div>

              <div className="mb-5">
                <h2 className="font-display text-xl font-semibold astra-text-primary">
                  {authTab === 'signin' ? 'Welcome back' : 'Create your Astra identity'}
                </h2>
                <p className="mt-1 text-sm astra-text-muted">
                  {authTab === 'signin'
                    ? 'Enter your credentials to unlock your Neural Intelligence environment.'
                    : 'Initiate a fresh workspace with 30 Free Sparks and live Gemini engines.'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {authTab === 'signup' && (
                  <div>
                    <label
                      htmlFor="astra-name"
                      className="block text-xs font-medium astra-text-secondary mb-1.5"
                    >
                      Creator Name
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
                      <input
                        id="astra-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        className="astra-input w-full h-12 rounded-[14px] pl-10 pr-4 text-sm transition-colors"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="astra-email"
                    className="block text-xs font-medium astra-text-secondary mb-1.5"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
                    <input
                      id="astra-email"
                      type="text"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="astra-input w-full h-12 rounded-[14px] pl-10 pr-4 text-sm transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="astra-password"
                    className="block text-xs font-medium astra-text-secondary mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
                    <input
                      id="astra-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authTab === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        authTab === 'signup' ? 'Minimum 8 characters' : 'Enter your password'
                      }
                      className="astra-input w-full h-12 rounded-[14px] pl-10 pr-11 text-sm transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 flex items-center justify-center rounded-lg astra-text-muted hover:text-[var(--astra-text)] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-1">
                  <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      className="sr-only"
                      aria-label="I agree to Astra Sero Terms of Service & Privacy Policy"
                    />
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors ${
                        agreedTerms
                          ? 'bg-[#E8B84B] border-[#E8B84B] text-[#090A0D]'
                          : 'bg-transparent border-black/25 dark:border-white/25 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <span className="text-xs leading-relaxed astra-text-muted">
                      I agree to{' '}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="astra-text-gold underline underline-offset-2 font-medium"
                      >
                        Terms of Service
                      </a>{' '}
                      &amp;{' '}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="astra-text-gold underline underline-offset-2 font-medium"
                      >
                        Privacy Policy
                      </a>{' '}
                      (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.preventDefault();
                          setLegalOpen(true);
                        }}
                        className="astra-text-gold underline underline-offset-2 font-medium cursor-pointer"
                      >
                        Quick Summary
                      </button>
                      )
                    </span>
                  </label>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-[12px] border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-200"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-metallic-gold w-full h-12 rounded-[14px] text-xs font-display tracking-[0.16em] flex items-center justify-center disabled:opacity-60 cursor-pointer"
                >
                  {loading
                    ? 'AUTHENTICATING...'
                    : authTab === 'signin'
                      ? 'ENTER ASTRA'
                      : 'INITIATE ASTRA'}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
                <span className="text-[11px] font-mono astra-text-muted">OR</span>
                <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
              </div>

              <button
                type="button"
                onClick={handleGoogleContinue}
                disabled={busy}
                className="w-full h-12 rounded-[14px] bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/12 text-sm font-medium astra-text-primary flex items-center justify-center gap-2.5 transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                {googleLoading ? 'Verifying Google Account...' : 'Continue with Google'}
              </button>

              <button
                type="button"
                onClick={handleGuestClick}
                disabled={busy}
                className="mt-3 w-full h-11 rounded-[14px] bg-[#E8B84B]/10 hover:bg-[#E8B84B]/18 border border-[#D4AF7A]/35 text-xs font-medium astra-text-gold flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Try Guest Mode (3 Free Sparks)</span>
              </button>
            </div>

            <footer className="mt-7 flex flex-col items-center gap-2.5 text-center">
              <div
                role="status"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 font-mono text-[10px] text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                <span>All Systems Operational • v4.0</span>
              </div>
              <div className="flex items-center gap-3 font-mono text-[10px] tracking-[0.16em] astra-text-muted">
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:astra-text-gold underline underline-offset-2">
                  TERMS
                </a>
                <span>·</span>
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:astra-text-gold underline underline-offset-2">
                  PRIVACY
                </a>
                <span>·</span>
                <span>© 2026 ASTRA SERO</span>
              </div>
            </footer>
          </motion.main>
        )}

        {phase === 'unlock' && pendingSession && greeting && (
          <motion.div
            key="unlock"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex flex-col items-center justify-center text-center"
          >
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className="unlock-pulse-ring absolute h-28 w-28 rounded-full border border-[#D4AF7A]/55"
              />
              <div
                aria-hidden="true"
                className="unlock-pulse-ring absolute h-28 w-28 rounded-full border border-[#C6D0E0]/35 [animation-delay:0.5s]"
              />
              <AstraLogo size={92} />
            </div>

            <div className="mt-7 inline-flex items-center gap-2 rounded-full border border-[#E8B84B]/40 bg-[#E8B84B]/14 px-4 py-1.5 font-mono text-[11px] tracking-[0.22em] astra-text-gold">
              <ShieldCheck className="h-3.5 w-3.5" />
              ACCESS GRANTED • {pendingSession.role}
            </div>

            <h2 className="mt-4 font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
              {greeting.salutation}, {greeting.personaTitle}
            </h2>
            <p className="mt-1.5 text-sm astra-text-muted">
              Initializing your Neural Intelligence workspace...
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {legalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-lg max-h-[82vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
              <div>
                <h3 id="legal-modal-title" className="font-display text-lg font-semibold astra-text-primary">
                  Astra Sero Terms of Service &amp; Privacy Policy
                </h3>
                <p className="text-xs astra-text-muted">Effective 2026 • Astra Sero Neural Intelligence OS</p>
              </div>
              <button
                type="button"
                onClick={() => setLegalOpen(false)}
                aria-label="Close legal modal"
                className="h-10 w-10 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center astra-text-secondary transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5 space-y-4 text-sm astra-text-secondary leading-relaxed">
              <section>
                <h4 className="font-display font-semibold astra-text-primary mb-1">1. Neural Intelligence Workspace</h4>
                <p>
                  Astra Sero OS provides a unified Neural Intelligence (NI) workspace including NI Chat, Astra Cores,
                  War Room, 1→10 Multiplier, Focus HUD, Live Voice, Astra Lab, Astra Spark, and Vault.
                </p>
              </section>
              <section>
                <h4 className="font-display font-semibold astra-text-primary mb-1">2. Privacy &amp; Verified Accounts</h4>
                <p>
                  Account authentication uses salted cryptographic password hashing or verified Google OAuth sessions
                  with signed HTTP-only cookies. Ghost Mode chats stay in volatile memory only.
                </p>
              </section>
              <section>
                <h4 className="font-display font-semibold astra-text-primary mb-1">3. Responsible Use &amp; Exports</h4>
                <p>
                  You retain ownership of content authored and exported via Markdown, HTML, Slides, CSV, XML, Astra Drop
                  PNG, or Print-to-PDF.
                </p>
              </section>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-black/10 dark:border-white/10">
              <button
                type="button"
                onClick={() => setLegalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-medium astra-text-secondary hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setAgreedTerms(true);
                  setLegalOpen(false);
                }}
                className="btn-metallic-gold px-5 py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Accept &amp; Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
