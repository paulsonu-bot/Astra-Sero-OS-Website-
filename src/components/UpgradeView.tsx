import { Check, ChevronLeft, Star } from 'lucide-react';
import { Jan2027Countdown } from './Jan2027Countdown';
import type { WaitlistTarget } from './WaitlistModal';
import type { GovernanceConfig } from '../lib/types';

interface UpgradeViewProps {
  waitlistIds: string[];
  governance: GovernanceConfig;
  onOpenWaitlist: (target: WaitlistTarget) => void;
  onBack: () => void;
}

export function UpgradeView({
  waitlistIds,
  governance,
  onOpenWaitlist,
  onBack,
}: UpgradeViewProps) {
  const plans = [
    {
      id: 'plan-free',
      name: 'Astra Free',
      price: '₹0',
      cadence: '/month',
      tagline: 'For everyday thinkers and creators getting started.',
      current: true,
      featured: false,
      features: [
        `${governance.freeSparkLimit} Free Sparks / 6 Hours Shield across 5 live Astra NI engines`,
        'Astra Lens Vision, Daily Templates, War Room & 1→10 Multiplier',
        'Unlimited 25-Game Astra Spark Arcade, 0-Token Prompt Studio & Snippets',
        'Astra Cores Discovery Hub + Alight Motion .XML Studio + Astra Drop PNGs',
      ],
    },
    {
      id: 'plan-pro',
      name: 'Astra Pro',
      price: `₹${governance.proPriceInr}`,
      cadence: '/month',
      tagline: 'For power builders unlocking multi-provider Neural Intelligence.',
      current: false,
      featured: true,
      features: [
        'Astra Council & Multi-Engine Deep Synthesis Bridge',
        'Astra Velocity Ultra-Stream Auto-Routing & Priority 6h Shield Expansion',
        'Astra Flow & Scheduler Autonomous Background Tasks',
        'Priority Astra Motion & Astra Sonic Studio (10s Clips & Audio)',
      ],
    },
    {
      id: 'plan-ultra',
      name: 'Astra Ultra',
      price: `₹${governance.ultraPriceInr}`,
      cadence: '/month',
      tagline: 'For commanders & studios running full-scale production.',
      current: false,
      featured: false,
      features: [
        'Astra Council (All-Model Parallel Synthesis)',
        'Astra Cinema 4K Evidence Documentary Render Bridge',
        'Astra Live Hands-Free Camera & Screen Vision (Jan 2027 App)',
        'Neural Voice Cloning + Unlimited Cloud Vault Sync',
      ],
    },
  ];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-14 space-y-7">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back from Upgrade Neural Power"
          className="h-10 w-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 flex items-center justify-center astra-text-primary cursor-pointer"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div>
          <div className="font-mono text-[10px] tracking-[0.22em] astra-text-gold">
            ASTRA SERO MEMBERSHIP
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold astra-text-primary">
            Upgrade Neural Power
          </h1>
        </div>
      </div>

      <Jan2027Countdown
        onJoinWaitlist={() =>
          onOpenWaitlist({ id: 'jan-2027-android-os', label: 'Astra Sero Android OS (Jan 2027)' })
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const joined = waitlistIds.includes(plan.id);
          return (
            <article
              key={plan.id}
              className={`liquid-glass p-6 flex flex-col justify-between gap-6 ${
                plan.featured ? 'liquid-rim-gold' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold astra-text-primary">{plan.name}</h2>
                  {plan.featured && (
                    <span className="font-mono text-[10px] astra-text-gold flex items-center gap-1">
                      <Star className="h-3 w-3 fill-current" /> POPULAR
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs astra-text-secondary">{plan.tagline}</p>

                <div className="mt-5 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-bold astra-text-primary tabular-nums">
                    {plan.price}
                  </span>
                  <span className="text-xs astra-text-muted">{plan.cadence}</span>
                </div>

                <ul className="mt-6 space-y-3">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-xs astra-text-secondary">
                      <Check className="h-4 w-4 astra-text-gold shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {plan.current ? (
                <div className="h-11 rounded-[14px] bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 flex items-center justify-center text-xs font-semibold astra-text-primary">
                  Active Plan
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onOpenWaitlist({ id: plan.id, label: `${plan.name} (${plan.price}/mo)` })
                  }
                  className={`w-full h-11 rounded-[14px] text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer ${
                    joined
                      ? 'bg-[#D4AF7A]/20 border border-[#D4AF7A]/45 astra-text-gold'
                      : plan.featured
                        ? 'btn-metallic-gold'
                        : 'bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.09] dark:hover:bg-white/[0.11] border border-black/12 dark:border-white/14 astra-text-primary'
                  }`}
                >
                  {joined ? 'Waitlist Confirmed ✓' : 'Launching Soon — Join Waitlist'}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
