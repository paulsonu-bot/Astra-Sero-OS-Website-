import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { AstraLogo } from './AstraLogo';

interface LegalPageProps {
  mode: 'terms' | 'privacy';
  onBackToApp: () => void;
}

const TERMS_SECTIONS = [
  {
    title: '1. Acceptance of Terms',
    body: 'By accessing or using Astra Sero OS ("Astra Sero"), including NI Chat, Agent Mode, Studio workspaces, Astra Vault, and Astra Spark, you agree to be bound by these Terms of Service and our Privacy Policy. If you do not agree, please discontinue use immediately.',
  },
  {
    title: '2. Description of Service',
    body: 'Astra Sero OS is a multi-modal Neural Intelligence (NI) workspace offering structured conversation, autonomous workflow synthesis, visual/video/audio composition tools, real-time document conversion (PDF, PPTX, XLSX, HTML), and interactive cognitive training modules.',
  },
  {
    title: '3. Account Integrity & Role Authorization',
    body: 'User accounts are provisioned cleanly under standard MEMBER access. Administrative command consoles, server diagnostics, and billing governance remain strictly restricted to verified owner credentials. You are responsible for safeguarding your account credentials and session security.',
  },
  {
    title: '4. User Content Ownership & Intellectual Property',
    body: 'You retain 100% ownership and full intellectual property rights over all prompts you submit and all generated artifacts, exported documents (PDF, PPTX, Excel, HTML, Code), visuals, audio tracks, and notes produced using your workspace.',
  },
  {
    title: '5. Acceptable Use Policy',
    body: 'You agree not to use Astra Sero OS for unlawful activity, automated credential harvesting, unauthorized network probing, distribution of malware, harassment, or generation of non-consensual or deceptive content intended to harm third parties.',
  },
  {
    title: '6. Fair API Usage & Spark Shield Quotas',
    body: 'Free Member and Guest tiers include rolling 6-hour Spark Shield allocations to preserve fast response reliability across all active users. Automated scraping, key-bypass attempts, or abusive traffic bursts may trigger temporary throttling.',
  },
  {
    title: '7. Third-Party Integrations & Open Media',
    body: 'Optional integrations including Google Sign-In, YouTube Creator Audit, Wikimedia Commons, Openverse, and Astra Vault Google Drive indexes operate subject to their respective provider terms and license attributions.',
  },
  {
    title: '8. Service Availability & Updates',
    body: 'We continuously enhance Astra Sero OS, add Neural Intelligence engines, and update Studio tools. Features labeled BETA or UPCOMING may evolve without prior notice.',
  },
  {
    title: '9. Limitation of Liability',
    body: 'Astra Sero OS is provided on an "as-is" and "as-available" basis. Generated technical, financial, legal, medical, or academic outputs should be independently reviewed before high-stakes reliance.',
  },
  {
    title: '10. Governing Law & Jurisdiction (India)',
    body: 'These Terms are governed by and construed in accordance with the laws of India, without regard to conflict-of-law principles. Any disputes arising from these Terms shall be subject to the exclusive jurisdiction of competent courts in India.',
  },
];

const PRIVACY_SECTIONS = [
  {
    title: '1. Data We Collect',
    body: 'We collect only the information required to run your workspace: your email address and display name upon sign-in, encrypted password hashes (for email auth), and workspace items you actively create inside authenticated sessions.',
  },
  {
    title: '2. Zero-Sale & Strict Confidentiality Guarantee',
    body: 'Astra Sero OS never sells, rents, or trades your personal information, prompt history, uploaded documents, or creator analytics to data brokers, advertisers, or third-party marketing networks.',
  },
  {
    title: '3. Google Authentication & Signed HTTP-Only Sessions',
    body: 'Google Sign-In verification validates identity tokens strictly on the server and issues signed, HTTP-only session cookies alongside verified workspace profiles. Admin authorization is verified strictly server-side.',
  },
  {
    title: '4. Local Storage, Offline Cache & Ghost Mode',
    body: 'Workspace settings, Astra Spark game progress, offline drafts, and PWA shell assets are stored locally in your browser via localStorage and Workbox cache for sub-second loading and offline resilience. Ghost Mode conversations remain purely in volatile memory and are discarded when closed.',
  },
  {
    title: '5. Server Processing & Security Redaction',
    body: 'Server-side engine keys remain strictly in protected environment secrets and are never exposed to client browsers. Diagnostic logs automatically redact tokens, API keys, and sensitive headers.',
  },
  {
    title: '6. Data Retention & 1-Tap Account Deletion',
    body: 'You can clear local workspace caches anytime in Settings or request permanent removal of your account record and synced cloud workspace data.',
  },
  {
    title: '7. Contact & Policy Updates',
    body: 'Updates to this Privacy Policy take effect upon publication on this page. For privacy inquiries or deletion requests, reach the Astra Sero OS administrator through your verified workspace support channel.',
  },
];

export function LegalPage({ mode, onBackToApp }: LegalPageProps) {
  const isTerms = mode === 'terms';
  const sections = isTerms ? TERMS_SECTIONS : PRIVACY_SECTIONS;

  return (
    <div className="relative min-h-screen bg-[var(--astra-bg)] astra-text-primary">
      <div className="astra-aura-bg" aria-hidden="true" />

      <header className="sticky top-0 z-30 astra-surface-topbar border-b border-[var(--astra-border)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AstraLogo size={34} />
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold tracking-[0.14em] astra-text-primary truncate">
                ASTRA SERO OS LEGAL
              </div>
              <div className="font-mono text-[10px] astra-text-gold tracking-[0.18em]">
                {isTerms ? 'TERMS OF SERVICE' : 'PRIVACY POLICY'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={isTerms ? '/privacy' : '/terms'}
              className="h-9 px-3 rounded-xl border border-[var(--astra-border)] bg-black/[0.03] dark:bg-white/[0.04] text-xs font-medium astra-text-secondary hover:astra-text-primary flex items-center gap-1.5"
            >
              {isTerms ? <Lock className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              <span>{isTerms ? 'Privacy Policy' : 'Terms of Service'}</span>
            </a>
            <button
              type="button"
              onClick={onBackToApp}
              className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to App</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="liquid-glass p-6 sm:p-8 space-y-3">
          <div className="font-mono text-[11px] tracking-[0.22em] astra-text-gold uppercase">
            OFFICIAL DOCUMENTATION · EFFECTIVE 2026
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            {isTerms ? 'Astra Sero OS — Terms of Service' : 'Astra Sero OS — Privacy Policy'}
          </h1>
          <p className="text-sm astra-text-secondary leading-relaxed max-w-2xl">
            {isTerms
              ? 'Clear, transparent operating terms governing your Neural Intelligence workspace, ownership of created files, fair API usage, and Indian governing law.'
              : 'Transparent privacy commitments explaining minimal data collection, zero data resale, signed HTTP-only security, and full user control.'}
          </p>
        </div>

        <div className="space-y-4">
          {sections.map((sec) => (
            <section key={sec.title} className="liquid-glass-subtle p-5 sm:p-6 space-y-2">
              <h2 className="font-display text-base sm:text-lg font-semibold astra-text-primary">
                {sec.title}
              </h2>
              <p className="text-sm leading-relaxed astra-text-secondary">{sec.body}</p>
            </section>
          ))}
        </div>

        <footer className="pt-4 pb-8 flex flex-wrap items-center justify-between gap-3 text-xs astra-text-muted font-mono">
          <span>© 2026 ASTRA SERO OS · NEURAL INTELLIGENCE</span>
          <div className="flex items-center gap-4">
            <a href="/terms" className="hover:astra-text-gold underline underline-offset-2">
              Terms
            </a>
            <a href="/privacy" className="hover:astra-text-gold underline underline-offset-2">
              Privacy
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
