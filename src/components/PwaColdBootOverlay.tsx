import { useEffect, useState } from 'react';
import { AstraLogo } from './AstraLogo';

const SESSION_KEY = 'astra_boot_shown';

interface PwaColdBootOverlayProps {
  disabled?: boolean;
}

/**
 * Ultra-crisp 0.8-second native-feel PWA cold-open boot animation.
 * Plays ONCE per fresh browser/PWA session via sessionStorage (`astra_boot_shown`),
 * even when the user is already authenticated, without interrupting reloads.
 */
export function PwaColdBootOverlay({ disabled = false }: PwaColdBootOverlayProps) {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>(() => {
    if (disabled || typeof window === 'undefined') return 'done';
    try {
      if (window.sessionStorage.getItem(SESSION_KEY) === '1') {
        return 'done';
      }
      window.sessionStorage.setItem(SESSION_KEY, '1');
      return 'visible';
    } catch {
      return 'done';
    }
  });

  useEffect(() => {
    if (phase === 'done') return;
    const fadeTimer = window.setTimeout(() => setPhase('fading'), 620);
    const doneTimer = window.setTimeout(() => setPhase('done'), 800);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[120] overflow-hidden bg-[#06070A] flex flex-col items-center justify-center transition-opacity duration-200 ease-out ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle Velvet Obsidian Radial Gold Halo */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(520px circle at 50% 48%, rgba(232,184,75,0.16), transparent 62%)',
        }}
      />

      {/* Diagonal Metallic Gold Light Sweep (0.72s) */}
      <div
        className="pwa-boot-sweep pointer-events-none absolute inset-y-[-25%] left-0 w-[44%] bg-gradient-to-r from-transparent via-[#F5D37E]/30 to-transparent blur-md"
      />

      {/* Pulsing Astra Sero Emblem */}
      <div className="relative flex flex-col items-center gap-3.5">
        <div className="relative flex items-center justify-center">
          <span className="pwa-logo-ring pointer-events-none absolute h-24 w-24 rounded-full border border-[#E8B84B]/55" />
          <div className="pwa-logo-pulse relative h-20 w-20 rounded-[24px] bg-[#0E1017]/90 border border-[#E8B84B]/45 shadow-[0_0_40px_rgba(232,184,75,0.28)] flex items-center justify-center">
            <AstraLogo size={54} />
          </div>
        </div>
        <div className="font-mono text-[10px] tracking-[0.34em] text-[#E8B84B]/90 uppercase">
          ASTRA SERO OS
        </div>
      </div>
    </div>
  );
}
