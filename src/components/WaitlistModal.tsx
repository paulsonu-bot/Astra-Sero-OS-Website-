import { useEffect, useState, type FormEvent } from 'react';
import { Bell, CheckCircle2, Mail, User, X } from 'lucide-react';

export interface WaitlistTarget {
  id: string;
  label: string;
}

interface WaitlistModalProps {
  target: WaitlistTarget | null;
  defaultEmail?: string;
  defaultName?: string;
  onClose: () => void;
  onConfirmed: (targetId: string) => void;
}

export function WaitlistModal({
  target,
  defaultEmail = '',
  defaultName = '',
  onClose,
  onConfirmed,
}: WaitlistModalProps) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (target) {
      setName(defaultName);
      setEmail(defaultEmail && !defaultEmail.includes('://') && !defaultEmail.startsWith('guest@') ? defaultEmail : '');
      setError('');
      setDone(false);
    }
  }, [target, defaultEmail, defaultName]);

  if (!target) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setError('');
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({
          email: cleanEmail,
          name: name.trim(),
          targetId: target.id,
          targetLabel: target.label,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not save waitlist registration.');
        return;
      }
      setDone(true);
      onConfirmed(target.id);
    } catch {
      setError('Could not reach Astra Sero Waitlist server.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="liquid-glass liquid-rim-gold w-full max-w-md p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.2em] astra-text-gold mb-1">
              <Bell className="h-3.5 w-3.5" />
              <span>JAN 2027 APP &amp; PRO PRIORITY ACCESS</span>
            </div>
            <h2 id="waitlist-modal-title" className="font-display text-xl font-semibold astra-text-primary">
              Join Waitlist · {target.label}
            </h2>
            <p className="mt-1 text-xs astra-text-secondary">
              Reserve your Founder Early Adopter spot. Your registration is saved securely on Astra Sero servers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close waitlist modal"
            className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center astra-text-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="p-5 rounded-2xl bg-[#E8B84B]/12 border border-[#D4AF7A]/40 text-center space-y-3">
            <CheckCircle2 className="h-9 w-9 astra-text-gold mx-auto" />
            <div className="font-display text-base font-semibold astra-text-primary">
              You are on the Priority Waitlist
            </div>
            <p className="text-xs astra-text-secondary">
              We recorded <strong className="astra-text-primary">{email}</strong> for{' '}
              <strong className="astra-text-gold">{target.label}</strong>. You will be notified first at launch.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="btn-metallic-gold h-10 px-6 rounded-xl text-xs cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="wl-name" className="block text-xs font-medium astra-text-secondary mb-1">
                Your Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
                <input
                  id="wl-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Creator / Commander name"
                  className="astra-input w-full h-11 rounded-xl pl-9 pr-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="wl-email" className="block text-xs font-medium astra-text-secondary mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 astra-text-muted" />
                <input
                  id="wl-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="astra-input w-full h-11 rounded-xl pl-9 pr-3 text-sm"
                />
              </div>
            </div>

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
              disabled={submitting}
              className="btn-metallic-gold w-full h-11 rounded-xl text-xs font-display tracking-[0.14em] cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'RESERVING SPOT...' : 'CONFIRM PRIORITY WAITLIST'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
