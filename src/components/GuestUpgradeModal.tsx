import { useState, type FormEvent } from 'react';
import { Check, Lock, Mail, Sparkles, User, X } from 'lucide-react';
import {
  signInWithGoogleFirebase,
  signOutFirebase,
  syncGoogleUserProfile,
} from '../lib/firebase';
import type { UserSession } from '../lib/types';

interface GuestUpgradeModalProps {
  open: boolean;
  reason?: string;
  onClose: () => void;
  onUpgraded: (session: UserSession, authToken: string | null) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function GuestUpgradeModal({
  open,
  reason,
  onClose,
  onUpgraded,
}: GuestUpgradeModalProps) {
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  if (!open) return null;

  function triggerError(msg: string) {
    setError(msg);
    setShakeKey((k) => k + 1);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!agreedTerms) {
      triggerError('Please agree to the Astra Sero Terms of Service & Privacy Policy first.');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      triggerError('Please enter your email and password.');
      return;
    }

    if (mode === 'signup') {
      if (!EMAIL_REGEX.test(cleanEmail)) {
        triggerError('Please enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        triggerError('Password must be at least 8 characters long.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/verify';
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
          mode,
          agreedTerms: true,
          displayName: mode === 'signup' ? displayName.trim() || undefined : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.session) {
        triggerError(
          data.error ||
            (mode === 'signup'
              ? 'Could not initiate your Astra account.'
              : 'Invalid email or password'),
        );
        return;
      }
      onUpgraded(data.session as UserSession, typeof data.authToken === 'string' ? data.authToken : null);
    } catch {
      triggerError('Unable to reach Astra Sero authentication service.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError('');
    if (!agreedTerms) {
      triggerError('Please agree to the Astra Sero Terms of Service & Privacy Policy first.');
      return;
    }
    setGoogleLoading(true);
    try {
      const popupResult = await signInWithGoogleFirebase();
      if (popupResult.status === 'redirecting') return;
      if (!popupResult.idToken || !popupResult.user) {
        triggerError('Google Sign-In was cancelled or failed. Please try again.');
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
        triggerError(data.error || 'Google Sign-In was cancelled or failed. Please try again.');
        return;
      }

      const verifiedSession = data.session as UserSession;
      void syncGoogleUserProfile(
        popupResult.user,
        verifiedSession.referralCode || 'ASTRA-0000',
      ).catch(() => {
        /* non-blocking */
      });

      onUpgraded(verifiedSession, typeof data.authToken === 'string' ? data.authToken : null);
    } catch {
      await signOutFirebase();
      triggerError('Google Sign-In was cancelled or failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }

  const busy = loading || googleLoading;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-upgrade-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div
        key={shakeKey > 0 ? `guest-shake-${shakeKey}` : 'guest-static'}
        className={`liquid-glass liquid-rim-gold w-full max-w-md p-6 space-y-5 ${shakeKey > 0 ? 'astra-shake' : ''}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.2em] astra-text-gold mb-1">
              <Sparkles className="h-3.5 w-3.5" />
              <span>KEEP YOUR GUEST CHATS</span>
            </div>
            <h2 id="guest-upgrade-title" className="font-display text-xl font-semibold astra-text-primary">
              {mode === 'signup' ? 'INITIATE ASTRA' : 'ENTER ASTRA'}
            </h2>
            <p className="mt-1 text-xs astra-text-secondary leading-relaxed">
              {reason ||
                'Sign in or initiate a verified account to unlock 30 Free Sparks every 6 hours and keep your guest conversation.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center astra-text-muted hover:astra-text-primary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[12px] bg-black/[0.05] dark:bg-white/[0.04] border border-black/10 dark:border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`h-9 rounded-[9px] font-display text-[11px] font-semibold tracking-[0.14em] transition-all cursor-pointer ${
              mode === 'signup' ? 'btn-metallic-gold' : 'astra-text-muted'
            }`}
          >
            INITIATE ASTRA
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError('');
            }}
            className={`h-9 rounded-[9px] font-display text-[11px] font-semibold tracking-[0.14em] transition-all cursor-pointer ${
              mode === 'signin' ? 'btn-metallic-gold' : 'astra-text-muted'
            }`}
          >
            ENTER ASTRA
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {mode === 'signup' && (
            <div>
              <label htmlFor="guest-up-name" className="block text-xs font-medium astra-text-secondary mb-1">
                Creator Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
                <input
                  id="guest-up-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="astra-input w-full h-11 rounded-xl pl-9 pr-3 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="guest-up-email" className="block text-xs font-medium astra-text-secondary mb-1">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
              <input
                id="guest-up-email"
                type="text"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="astra-input w-full h-11 rounded-xl pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="guest-up-pass" className="block text-xs font-medium astra-text-secondary mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
              <input
                id="guest-up-pass"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Minimum 8 characters' : 'Enter your password'}
                className="astra-input w-full h-11 rounded-xl pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
            <input
              type="checkbox"
              checked={agreedTerms}
              onChange={(e) => setAgreedTerms(e.target.checked)}
              className="sr-only"
              aria-label="I agree to Astra Sero Terms of Service & Privacy Policy"
            />
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                agreedTerms
                  ? 'bg-[#E8B84B] border-[#E8B84B] text-[#090A0D]'
                  : 'bg-transparent border-black/25 dark:border-white/25 text-transparent'
              }`}
            >
              <Check className="h-3 w-3 stroke-[3]" />
            </span>
            <span className="text-[11px] leading-relaxed astra-text-muted">
              I agree to Astra Sero Terms of Service &amp; Privacy Policy
            </span>
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-metallic-gold w-full h-11 rounded-xl text-xs font-display tracking-[0.16em] cursor-pointer disabled:opacity-60"
          >
            {loading
              ? 'AUTHENTICATING...'
              : mode === 'signup'
                ? 'INITIATE ASTRA & SAVE CHAT'
                : 'ENTER ASTRA & SAVE CHAT'}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          <span className="text-[10px] font-mono astra-text-muted">OR</span>
          <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={busy}
          className="w-full h-11 rounded-xl bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/12 text-xs font-medium astra-text-primary flex items-center justify-center gap-2 transition-all active:scale-[0.97] cursor-pointer disabled:opacity-60"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
            />
          </svg>
          {googleLoading ? 'Verifying Google Account...' : 'Continue with Google'}
        </button>
      </div>
    </div>
  );
}
