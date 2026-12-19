import { useState } from 'react';
import { ArrowRight, Cpu, Globe, Slash, Sparkles, X } from 'lucide-react';

interface OnboardingTourModalProps {
  open: boolean;
  onFinish: () => void;
  onTryFeature?: (action: 'cores' | 'slash' | 'polyglot') => void;
}

const SLIDES = [
  {
    id: 'cores' as const,
    icon: Cpu,
    kicker: 'SLIDE 1 OF 3 · SPECIALIST PERSONAS',
    title: 'Summon @AstraCores Instantly',
    description:
      'Type @ in NI Chat to attach specialist Neural Intelligence personas like @Architect, @Director, @Strategist, or @Sentinel to any conversation.',
    chip: '@Architect · @Director · @Strategist · @Sentinel',
  },
  {
    id: 'slash' as const,
    icon: Slash,
    kicker: 'SLIDE 2 OF 3 · INSTANT PROTOCOLS',
    title: 'Fire /SlashHacks in One Tap',
    description:
      'Start any message with /blueprint, /hook, /checklist, /eli5, or /roast to snap Neural Intelligence into structured, high-signal output formats.',
    chip: '/blueprint · /hook · /checklist · /verify',
  },
  {
    id: 'polyglot' as const,
    icon: Globe,
    kicker: 'SLIDE 3 OF 3 · 14 INDIAN LANGUAGES + ENGLISH',
    title: '🌐 3-Way Astra Polyglot',
    description:
      'Type or speak naturally in Hindi, Hinglish, Tamil, Bengali, Telugu, Marathi, or English — Astra mirrors your language automatically or translates on the fly.',
    chip: 'Input Language → Translate-to-Send → Output Reply',
  },
];

export function OnboardingTourModal({ open, onFinish, onTryFeature }: OnboardingTourModalProps) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const slide = SLIDES[step];
  const Icon = slide.icon;
  const isLast = step === SLIDES.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="liquid-glass liquid-rim-gold w-full max-w-md p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.2em] astra-text-gold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>5-SECOND OS TOUR</span>
          </div>
          <button
            type="button"
            onClick={onFinish}
            className="text-xs font-medium astra-text-muted hover:astra-text-primary flex items-center gap-1 cursor-pointer"
          >
            <span>Skip</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-5 rounded-[18px] bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 space-y-3">
          <div className="h-11 w-11 rounded-2xl bg-[#E8B84B]/16 border border-[#D4AF7A]/40 flex items-center justify-center astra-text-gold">
            <Icon className="h-5 w-5" />
          </div>
          <div className="font-mono text-[10px] tracking-[0.18em] astra-text-gold">
            {slide.kicker}
          </div>
          <h2 id="onboarding-tour-title" className="font-display text-xl font-semibold astra-text-primary">
            {slide.title}
          </h2>
          <p className="text-xs astra-text-secondary leading-relaxed">{slide.description}</p>
          <div className="pt-1 font-mono text-[11px] astra-text-gold bg-black/[0.04] dark:bg-black/40 border border-[#D4AF7A]/25 rounded-xl px-3 py-2">
            {slide.chip}
          </div>
        </div>

        {/* Step dots + Controls */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to tour slide ${idx + 1}`}
                onClick={() => setStep(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === step ? 'w-6 bg-[#E8B84B]' : 'w-2 bg-black/20 dark:bg-white/20'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {onTryFeature && (
              <button
                type="button"
                onClick={() => {
                  onTryFeature(slide.id);
                  onFinish();
                }}
                className="h-10 px-3.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.09] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/12 text-xs font-medium astra-text-primary cursor-pointer"
              >
                Try Now
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onFinish();
                } else {
                  setStep((v) => v + 1);
                }
              }}
              className="btn-metallic-gold h-10 px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span>{isLast ? 'Start Building' : 'Next'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
