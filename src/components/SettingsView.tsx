import { useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  Check,
  ChevronLeft,
  Copy,
  Fingerprint,
  Gift,
  KeyRound,
  Lock,
  LogOut,
  MessageSquareHeart,
  Moon,
  Share2,
  Sun,
  Trash2,
  Volume2,
} from 'lucide-react';
import { VOICE_PROFILES } from '../lib/constants';
import { isValidFourDigitPin, type PinLockConfig } from '../lib/pinLock';
import { speakWithAstraVoice, stopAstraVoice } from '../lib/voiceEngine';
import { analyzeNeuralTwinSamples, generateReferralCode } from '../lib/sparksShield';
import { AdminCommandConsole } from './AdminCommandConsole';
import { PWAInstallButton } from './PWAInstallButton';
import type {
  AppLanguage,
  AppSettings,
  AstraDropPayload,
  GovernanceConfig,
  NIPersonality,
  UserRole,
  UserSession,
} from '../lib/types';

interface SettingsViewProps {
  session: UserSession;
  effectiveRole: UserRole;
  authToken: string | null;
  governance: GovernanceConfig;
  onChangePreviewRole: (role: UserRole) => void;
  onGovernanceUpdated: (next: GovernanceConfig) => void;
  onTokenRefreshed: (token: string) => void;
  settings: AppSettings;
  onChangeSettings: (next: AppSettings) => void;
  onCreateDrop: (payload: AstraDropPayload) => void;
  onClearCache: () => void;
  onSignOut: () => void;
  onBack: () => void;
  pinConfig: PinLockConfig | null;
  onEnablePin: (pin: string) => Promise<void>;
  onDisablePin: () => void;
  onLockNow: () => void;
}

const PERSONALITIES: Array<{ id: NIPersonality; label: string; desc: string }> = [
  { id: 'executive', label: 'Executive Precision', desc: 'Crisp, decisive, high-signal answers.' },
  { id: 'architect', label: 'Systems Architect', desc: 'Structured trade-offs, diagrams & code.' },
  { id: 'creative', label: 'Editorial Storycraft', desc: 'Vivid cadence, hooks, and expressive prose.' },
  { id: 'socratic', label: 'Socratic Mentor', desc: 'Clear explanations with guided questions.' },
];

export function SettingsView({
  session,
  effectiveRole,
  authToken,
  governance,
  onChangePreviewRole,
  onGovernanceUpdated,
  onTokenRefreshed,
  settings,
  onChangeSettings,
  onCreateDrop,
  onClearCache,
  onSignOut,
  onBack,
  pinConfig,
  onEnablePin,
  onDisablePin,
  onLockNow,
}: SettingsViewProps) {
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [cacheCleared, setCacheCleared] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinNotice, setPinNotice] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  const referralCode = useMemo(
    () => session.referralCode || generateReferralCode(session.email),
    [session.email, session.referralCode],
  );
  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${referralCode}`
      : `https://astrasero.os/?ref=${referralCode}`;
  const whatsappShareText = encodeURIComponent(
    `Unlock Astra Sero OS — Neural Intelligence across English & 14 Indian languages. Use my Founder invite code ${referralCode}: ${inviteUrl}`,
  );

  const twinProfile = useMemo(
    () => analyzeNeuralTwinSamples(settings.neuralTwinSamples || ''),
    [settings.neuralTwinSamples],
  );

  function handleVoicePreview(voiceId: AppSettings['voiceId'], sampleLine: string) {
    if (previewingId === voiceId) {
      stopAstraVoice();
      setPreviewingId(null);
      return;
    }
    setPreviewingId(voiceId);
    speakWithAstraVoice(sampleLine, voiceId, settings.voiceLang, {
      onEnd: () => setPreviewingId(null),
      onError: () => setPreviewingId(null),
    });
  }

  function handleFeedbackSubmit(e: FormEvent) {
    e.preventDefault();
    if (!feedback.trim()) return;
    setFeedback('');
    setFeedbackSent(true);
    window.setTimeout(() => setFeedbackSent(false), 3000);
  }

  function handleClear() {
    onClearCache();
    setCacheCleared(true);
    window.setTimeout(() => setCacheCleared(false), 2600);
  }

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(`${inviteUrl}`);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore
    }
  }

  const emojiMoodLabel =
    settings.emojiMood <= 15
      ? 'Minimalist (Zero Emojis)'
      : settings.emojiMood <= 50
        ? 'Refined Accent'
        : settings.emojiMood <= 80
          ? 'Expressive'
          : 'Vibrant Energy';

  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-14 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back from Settings"
            className="h-10 w-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="font-mono text-[10px] tracking-[0.22em] astra-text-gold">
              SYSTEM CONFIGURATION · v3.7 DEC 8 LAUNCH
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
              Settings
            </h1>
          </div>
        </div>
        <PWAInstallButton />
      </div>

      {/* Complete Admin Command Console (ADMIN ONLY — strictly paulsonu063@gmail.com) */}
      {session.actualRole === 'ADMIN' && (
        <AdminCommandConsole
          effectiveRole={effectiveRole}
          authToken={authToken}
          governance={governance}
          onChangePreviewRole={onChangePreviewRole}
          onGovernanceUpdated={onGovernanceUpdated}
          onTokenRefreshed={onTokenRefreshed}
        />
      )}

      {/* Security · Optional Manual 4-Digit In-App PIN Lock (OFF by default) */}
      <section className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/38 flex items-center justify-center astra-text-gold">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold astra-text-primary">
                Security · Optional 4-Digit In-App PIN Lock
              </h2>
              <p className="text-xs astra-text-secondary">
                OFF by default. Enable a Liquid Glass 4-digit privacy lock screen when using shared devices.
              </p>
            </div>
          </div>

          <span className={pinConfig?.enabled ? 'badge-live' : 'badge-upcoming'}>
            {pinConfig?.enabled ? 'PIN LOCK ON' : 'OFF (DEFAULT)'}
          </span>
        </div>

        {pinConfig?.enabled ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onLockNow}
              className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock Screen Now</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDisablePin();
                setPinNotice('4-Digit PIN Lock disabled.');
                setPinError(null);
              }}
              className="h-9 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-semibold text-rose-600 dark:text-rose-200 cursor-pointer"
            >
              Disable PIN Lock
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPinError(null);
              setPinNotice(null);
              if (!isValidFourDigitPin(pinInput)) {
                setPinError('Please enter exactly 4 numeric digits (0–9).');
                return;
              }
              if (pinInput !== pinConfirm) {
                setPinError('PIN confirmation does not match.');
                return;
              }
              await onEnablePin(pinInput);
              setPinInput('');
              setPinConfirm('');
              setPinNotice('4-Digit PIN Lock enabled for this device ✓');
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="New 4-digit PIN"
              aria-label="New 4-digit PIN"
              className="h-10 rounded-xl astra-input px-3.5 font-mono text-xs sm:w-44"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Confirm 4-digit PIN"
              aria-label="Confirm 4-digit PIN"
              className="h-10 rounded-xl astra-input px-3.5 font-mono text-xs sm:w-44"
            />
            <button
              type="submit"
              className="btn-metallic-gold h-10 px-4 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Enable PIN Lock
            </button>
          </form>
        )}

        {pinError && <div className="text-xs text-red-500">{pinError}</div>}
        {pinNotice && <div className="text-xs astra-text-gold">{pinNotice}</div>}
      </section>

      {/* Invite & Earn — Viral ASTRA-XXXX Referral Engine + FOUNDER Titanium Badge */}
      <section className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#E8B84B]/16 border border-[#D4AF7A]/40 flex items-center justify-center astra-text-gold">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold astra-text-primary">
                Invite &amp; Earn · Viral Referral Engine
              </h2>
              <p className="text-xs astra-text-secondary">
                Share your personal Founder code to invite creators to Astra Sero OS.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#252A36] via-[#3A4152] to-[#252A36] border border-[#D4AF7A]/55 px-3.5 py-1.5 shadow-md">
            <Award className="h-3.5 w-3.5 text-[#F5D37E]" />
            <span className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#F5D37E]">
              FOUNDER • EARLY ADOPTER
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-[#D4AF7A]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] astra-text-muted">
              Your Unique Invite Code
            </div>
            <div className="mt-0.5 font-mono text-xl font-bold tracking-[0.14em] astra-text-gold">
              {referralCode}
            </div>
            <div className="mt-1 font-mono text-[11px] astra-text-muted truncate max-w-md">
              {inviteUrl}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="btn-metallic-gold h-9 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedInvite ? 'Copied Link!' : 'Copy Invite'}</span>
            </button>

            <a
              href={`https://wa.me/?text=${whatsappShareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-semibold text-emerald-700 dark:text-emerald-200 inline-flex items-center gap-1.5"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() =>
                onCreateDrop({
                  title: `FOUNDER • EARLY ADOPTER (${referralCode})`,
                  badge: 'ASTRA SERO FOUNDER PASS',
                  subtitle: `${session.displayName.toUpperCase()} · PUBLIC LAUNCH v2.0`,
                  body: `Join me inside Astra Sero OS — the flagship Neural Intelligence Operating System.\n\nInvite Code: ${referralCode}\nLink: ${inviteUrl}`,
                })
              }
              className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 text-xs astra-text-primary cursor-pointer"
            >
              Share Badge
            </button>
          </div>
        </div>
      </section>

      {/* Neural Twin Style Cloner */}
      <section className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#D4AF7A]/15 border border-[#D4AF7A]/35 flex items-center justify-center astra-text-gold">
              <Fingerprint className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold astra-text-primary">
                Neural Twin · Style Cloner
              </h2>
              <p className="text-xs astra-text-secondary">
                Paste 3–4 of your own past messages or posts so Neural Intelligence adapts to your authentic voice and rhythm.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(settings.neuralTwinEnabled)}
            onClick={() =>
              onChangeSettings({
                ...settings,
                neuralTwinEnabled: !settings.neuralTwinEnabled,
              })
            }
            className={`h-9 px-3.5 rounded-xl font-mono text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              settings.neuralTwinEnabled
                ? 'btn-metallic-gold'
                : 'bg-black/[0.05] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 astra-text-secondary'
            }`}
          >
            {settings.neuralTwinEnabled ? 'NEURAL TWIN ON' : 'OFF'}
          </button>
        </div>

        <textarea
          rows={4}
          aria-label="Neural Twin writing style samples"
          value={settings.neuralTwinSamples || ''}
          onChange={(e) =>
            onChangeSettings({
              ...settings,
              neuralTwinSamples: e.target.value,
            })
          }
          placeholder="Paste 3–4 of your own WhatsApp notes, LinkedIn posts, emails, or Hinglish messages (one per line)..."
          className="w-full rounded-2xl astra-input p-3.5 text-xs leading-relaxed"
        />

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] astra-text-muted">
          <span className="px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] astra-text-gold">
            Rhythm: {twinProfile.rhythmLabel}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05]">
            Samples: {twinProfile.sampleCount}
          </span>
          {twinProfile.avgWordsPerLine > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05]">
              ~{twinProfile.avgWordsPerLine} words/line
            </span>
          )}
          {twinProfile.usesHinglish && (
            <span className="px-2.5 py-1 rounded-lg bg-[#D4AF7A]/15 astra-text-gold">
              Hinglish Inflection Detected
            </span>
          )}
        </div>
      </section>

      {/* Luxury Dual Theme Selector */}
      <section className="liquid-glass p-5 sm:p-6 space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold astra-text-primary">
            Luxury Surface Theme
          </h2>
          <p className="text-xs astra-text-secondary">
            Switch instantly between Velvet Obsidian Dark Mode and Alabaster Pearl Light Mode.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => onChangeSettings({ ...settings, theme: 'dark' })}
            className={`p-4 rounded-[16px] border text-left transition-all cursor-pointer flex items-center gap-3 ${
              settings.theme === 'dark'
                ? 'bg-[#D4AF7A]/16 border-[#D4AF7A]/55'
                : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/[0.08]'
            }`}
          >
            <div className="h-10 w-10 rounded-xl bg-[#0A0C12] border border-[#D4AF7A]/40 flex items-center justify-center text-[#E8B84B] shrink-0">
              <Moon className="h-4 w-4" />
            </div>
            <div>
              <div className="font-display text-sm font-semibold astra-text-primary">
                Velvet Obsidian (Dark)
              </div>
              <div className="text-xs astra-text-muted">Deep obsidian glass &amp; warm brushed gold</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeSettings({ ...settings, theme: 'light' })}
            className={`p-4 rounded-[16px] border text-left transition-all cursor-pointer flex items-center gap-3 ${
              settings.theme === 'light'
                ? 'bg-[#D4AF7A]/16 border-[#D4AF7A]/55'
                : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/[0.08]'
            }`}
          >
            <div className="h-10 w-10 rounded-xl bg-[#F7F5F0] border border-[#B88622]/45 flex items-center justify-center text-[#B88622] shrink-0">
              <Sun className="h-4 w-4" />
            </div>
            <div>
              <div className="font-display text-sm font-semibold astra-text-primary">
                Alabaster Pearl (Light)
              </div>
              <div className="text-xs astra-text-muted">Warm ivory glass &amp; deep antique gold</div>
            </div>
          </button>
        </div>
      </section>

      {/* NI Personality & Tone + Emoji Mood Slider */}
      <section className="liquid-glass p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold astra-text-primary">
            NI Personality &amp; Tone
          </h2>
          <p className="text-xs astra-text-secondary">
            Calibrate how Astra Sero Neural Intelligence communicates across all sessions.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PERSONALITIES.map((p) => {
            const active = settings.personality === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeSettings({ ...settings, personality: p.id })}
                className={`p-3.5 rounded-[16px] border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4AF7A]/16 border-[#D4AF7A]/50'
                    : 'bg-black/[0.03] dark:bg-white/[0.03] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] border-black/10 dark:border-white/[0.08]'
                }`}
              >
                <div className="font-display text-sm font-semibold astra-text-primary">{p.label}</div>
                <div className="mt-1 text-xs astra-text-muted">{p.desc}</div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-black/8 dark:border-white/[0.07] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="emoji-mood-slider" className="font-medium astra-text-primary">
              Emoji Mood Slider
            </label>
            <span className="font-mono astra-text-gold tabular-nums">
              {settings.emojiMood}% · {emojiMoodLabel}
            </span>
          </div>
          <input
            id="emoji-mood-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.emojiMood}
            onChange={(e) =>
              onChangeSettings({ ...settings, emojiMood: Number(e.target.value) })
            }
            className="w-full accent-[#E8B84B] cursor-pointer"
          />
        </div>
      </section>

      {/* Distinct Male/Female Voice Picker */}
      <section className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold astra-text-primary">
              Distinct Voice Picker (Read Aloud &amp; Live Voice)
            </h2>
            <p className="text-xs astra-text-secondary">
              Calibrated Male &amp; Female browser speechSynthesis voices with dedicated pitch &amp; rate acoustics.
            </p>
          </div>
          <select
            aria-label="Voice accent locale"
            value={settings.voiceLang}
            onChange={(e) =>
              onChangeSettings({
                ...settings,
                voiceLang: e.target.value as AppSettings['voiceLang'],
              })
            }
            className="h-9 rounded-xl astra-input px-3 font-mono text-xs"
          >
            <option value="en-IN">en-IN (India English)</option>
            <option value="hi-IN">hi-IN (Hindi)</option>
            <option value="en-US">en-US (US English)</option>
            <option value="en-GB">en-GB (UK English)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {VOICE_PROFILES.map((vp) => {
            const selected = settings.voiceId === vp.id;
            const speaking = previewingId === vp.id;
            return (
              <div
                key={vp.id}
                className={`p-4 rounded-[16px] border flex flex-col justify-between gap-3 ${
                  selected
                    ? 'bg-[#D4AF7A]/14 border-[#D4AF7A]/50'
                    : 'bg-black/[0.03] dark:bg-white/[0.03] border-black/10 dark:border-white/[0.08]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold astra-text-primary">
                      {vp.name}
                    </span>
                    <span className="font-mono text-[10px] astra-text-gold tabular-nums">
                      pitch {vp.pitch} · rate {vp.rate}
                    </span>
                  </div>
                  <p className="mt-1 text-xs astra-text-secondary">{vp.description}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, voiceId: vp.id })}
                    className={`flex-1 h-9 rounded-xl text-xs font-medium cursor-pointer ${
                      selected
                        ? 'btn-metallic-gold'
                        : 'bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.09] dark:hover:bg-white/[0.1] astra-text-primary'
                    }`}
                  >
                    {selected ? 'Selected' : 'Select Voice'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVoicePreview(vp.id, vp.sampleLine)}
                    className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/10 dark:border-white/12 text-xs astra-text-gold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{speaking ? 'Stop' : 'Preview'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* App Language */}
      <section className="liquid-glass p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-base font-semibold astra-text-primary">Interface Language</h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'हिंदी' },
              { id: 'hinglish', label: 'Hinglish' },
            ] as Array<{ id: AppLanguage; label: string }>
          ).map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => onChangeSettings({ ...settings, appLanguage: lang.id })}
              className={`h-10 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                settings.appLanguage === lang.id
                  ? 'btn-metallic-gold'
                  : 'bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 astra-text-primary'
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </section>

      {/* Clear Cache & Feedback + Sign Out */}
      <section className="liquid-glass p-5 sm:p-6 space-y-5">
        <form onSubmit={handleFeedbackSubmit} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="h-4 w-4 astra-text-gold" />
            <h2 className="font-display text-base font-semibold astra-text-primary">
              Feedback &amp; Maintenance
            </h2>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Share a suggestion or report an issue for Astra Sero OS..."
              className="flex-1 h-10 rounded-xl astra-input px-3.5 text-xs"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] border border-black/10 dark:border-white/12 text-xs font-medium astra-text-primary cursor-pointer whitespace-nowrap"
            >
              Send Feedback
            </button>
          </div>
          {feedbackSent && (
            <div className="text-xs astra-text-gold flex items-center gap-1">
              <Check className="h-3.5 w-3.5" /> Thank you — feedback recorded for Astra Sero engineering.
            </div>
          )}
        </form>

        <div className="pt-4 border-t border-black/8 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleClear}
            className="h-10 px-4 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/12 text-xs astra-text-primary flex items-center gap-2 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5 astra-text-gold" />
            <span>{cacheCleared ? 'Workspace Cache Cleared ✓' : 'Clear Local Cache'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="h-10 px-5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-semibold text-rose-600 dark:text-rose-200 flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{session.isGuest ? 'Exit Guest Mode' : 'Sign Out'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
