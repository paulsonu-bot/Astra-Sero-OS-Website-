import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

const LAUNCH_TARGET_MS = new Date('2027-01-01T00:00:00Z').getTime();

function computeRemaining() {
  const diff = Math.max(0, LAUNCH_TARGET_MS - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds };
}

export function Jan2027Countdown({ onJoinWaitlist }: { onJoinWaitlist?: () => void }) {
  const [rem, setRem] = useState(computeRemaining);

  useEffect(() => {
    const id = window.setInterval(() => setRem(computeRemaining()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section
      aria-label="Astra Sero Android OS Launch Countdown"
      className="liquid-glass liquid-rim-gold px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="h-10 w-10 rounded-xl bg-[#E8B84B]/16 border border-[#B88622]/40 flex items-center justify-center astra-text-gold shrink-0">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] font-semibold tracking-[0.2em] astra-text-gold">
              ASTRA SERO ANDROID OS • LAUNCHING JAN 2027
            </span>
            <span className="badge-upcoming px-2 py-0.5 rounded-md font-mono text-[9px] font-semibold">
              UPCOMING • JAN 2027 APP
            </span>
          </div>
          <p className="mt-0.5 text-xs astra-text-muted truncate">
            Astra Cinema 4K, Astra Nano Offline, Astra Flow, Astra Media Studio &amp; Multi-Model Pro Suite.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
          {[
            { v: rem.days, l: 'D' },
            { v: rem.hours, l: 'H' },
            { v: rem.minutes, l: 'M' },
            { v: rem.seconds, l: 'S' },
          ].map((unit) => (
            <div
              key={unit.l}
              className="px-2.5 py-1.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-center min-w-[44px]"
            >
              <span className="font-semibold astra-text-primary">
                {String(unit.v).padStart(2, '0')}
              </span>
              <span className="ml-0.5 text-[10px] astra-text-gold">{unit.l}</span>
            </div>
          ))}
        </div>

        {onJoinWaitlist && (
          <button
            type="button"
            onClick={onJoinWaitlist}
            className="btn-metallic-gold h-9 px-3.5 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
          >
            Join Waitlist
          </button>
        )}
      </div>
    </section>
  );
}
