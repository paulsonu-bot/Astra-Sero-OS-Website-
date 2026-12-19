interface AstraModuleFallbackProps {
  label?: string;
  compact?: boolean;
}

export function AstraModuleFallback({
  label = 'Loading Astra Module',
  compact = false,
}: AstraModuleFallbackProps) {
  return (
    <div
      className={`w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 ${
        compact ? 'py-6' : 'pt-8 pb-24'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="liquid-glass relative overflow-hidden p-6 sm:p-8 space-y-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[#E8B84B]/12 to-transparent animate-[astra-light-sweep_1.25s_ease-in-out_infinite]"
        />
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2.5 flex-1">
            <div className="h-3 w-36 rounded-full bg-[#D4AF7A]/25 animate-pulse" />
            <div className="h-7 w-64 max-w-[75%] rounded-xl bg-black/8 dark:bg-white/10 animate-pulse" />
          </div>
          <span className="font-mono text-[10px] tracking-[0.22em] uppercase astra-text-gold">
            {label}…
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="h-28 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/6 dark:border-white/[0.06] animate-pulse" />
          <div className="h-28 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/6 dark:border-white/[0.06] animate-pulse" />
          <div className="h-28 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/6 dark:border-white/[0.06] animate-pulse hidden md:block" />
        </div>
      </div>
    </div>
  );
}
