import { useState } from 'react';
import { ASTRA_ASSETS } from '../lib/constants';

interface AstraLogoProps {
  size?: number;
  className?: string;
  withShimmer?: boolean;
}

export function AstraLogo({ size = 56, className = '', withShimmer = false }: AstraLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-[22%] bg-[#06070A] ring-1 ring-[#D4AF7A]/25 shadow-[0_12px_36px_-10px_rgba(212,175,122,0.35)] flex items-center justify-center ${className}`}
    >
      {!imgError ? (
        <img
          src={ASTRA_ASSETS.logo}
          alt="Astra Sero Emblem"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover scale-[1.08]"
        />
      ) : (
        <svg
          viewBox="0 0 120 120"
          className="h-[82%] w-[82%]"
          aria-label="Astra Sero Metallic Emblem"
        >
          <defs>
            <linearGradient id="astraTitanium" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F5F7FA" />
              <stop offset="48%" stopColor="#A5AEBC" />
              <stop offset="100%" stopColor="#464E5C" />
            </linearGradient>
            <linearGradient id="astraGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F5D37E" />
              <stop offset="55%" stopColor="#D4AF7A" />
              <stop offset="100%" stopColor="#9C6F1E" />
            </linearGradient>
          </defs>
          <path
            d="M54 14 L84 74 L63 66 L54 106 L45 66 L24 74 Z"
            fill="url(#astraTitanium)"
            stroke="url(#astraGoldRim)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d="M84 18 L90 40 L110 46 L90 52 L84 74 L78 52 L58 46 L78 40 Z"
            fill="url(#astraTitanium)"
            stroke="url(#astraGoldRim)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {withShimmer && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full boot-sweep"
        />
      )}
    </div>
  );
}
