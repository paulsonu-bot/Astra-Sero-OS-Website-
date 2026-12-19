import { useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck } from 'lucide-react';
import { verifyPinAgainstConfig, type PinLockConfig } from '../lib/pinLock';
import { AstraLogo } from './AstraLogo';

interface PinLockOverlayProps {
  config: PinLockConfig;
  onUnlock: () => void;
}

export function PinLockOverlay({ config, onUnlock }: PinLockOverlayProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  async function tryVerify(candidate: string) {
    const ok = await verifyPinAgainstConfig(candidate, config);
    if (ok) {
      setError(false);
      setDigits('');
      onUnlock();
    } else {
      setError(true);
      window.setTimeout(() => {
        setDigits('');
        setError(false);
      }, 420);
    }
  }

  function pushDigit(d: string) {
    if (digits.length >= 4) return;
    const next = `${digits}${d}`;
    setDigits(next);
    setError(false);
    if (next.length === 4) {
      void tryVerify(next);
    }
  }

  function popDigit() {
    setDigits((prev) => prev.slice(0, -1));
    setError(false);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (/^[0-9]$/.test(e.key)) {
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        popDigit();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Astra Sero 4-Digit PIN Lock"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/92 backdrop-blur-2xl p-4"
    >
      <div className="liquid-glass liquid-rim-gold w-full max-w-xs p-6 text-center space-y-6">
        <div className="flex flex-col items-center gap-2">
          <AstraLogo size={54} />
          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.22em] astra-text-gold">
            <Lock className="h-3 w-3" />
            <span>ASTRA PRIVACY LOCK</span>
          </div>
          <h2 className="font-display text-lg font-semibold astra-text-primary">
            Enter 4-Digit PIN
          </h2>
        </div>

        {/* 4 PIN Dots */}
        <div className="flex items-center justify-center gap-3.5 py-1">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-3.5 w-3.5 rounded-full border transition-all ${
                error
                  ? 'bg-red-500 border-red-400 scale-110'
                  : idx < digits.length
                    ? 'bg-[#E8B84B] border-[#E8B84B] shadow-[0_0_12px_rgba(232,184,75,0.65)] scale-110'
                    : 'bg-transparent border-white/25'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="text-xs text-red-400 font-medium">Incorrect PIN — try again</div>
        )}

        {/* Tactile Liquid Glass Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => pushDigit(n)}
              className="h-12 rounded-2xl bg-white/[0.06] hover:bg-[#D4AF7A]/20 border border-white/10 font-mono text-lg font-semibold text-white active:scale-95 transition cursor-pointer"
            >
              {n}
            </button>
          ))}
          <div className="h-12 flex items-center justify-center text-white/30">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <button
            type="button"
            onClick={() => pushDigit('0')}
            className="h-12 rounded-2xl bg-white/[0.06] hover:bg-[#D4AF7A]/20 border border-white/10 font-mono text-lg font-semibold text-white active:scale-95 transition cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={popDigit}
            aria-label="Delete digit"
            className="h-12 rounded-2xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-white/75 active:scale-95 transition cursor-pointer"
          >
            <Delete className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
