import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Module-level shared store so late-mounted views (e.g. Settings) still receive the captured browser event
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
let listenersInitialized = false;
const promptSubscribers = new Set<() => void>();

function notifyPromptSubscribers() {
  for (const fn of promptSubscribers) {
    fn();
  }
}

function initGlobalPwaListeners() {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  sharedIsInstalled =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptSubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    notifyPromptSubscribers();
  });
}

if (typeof window !== 'undefined') {
  initGlobalPwaListeners();
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    initGlobalPwaListeners();
    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const update = () => setTick((n) => n + 1);
    promptSubscribers.add(update);
    return () => {
      promptSubscribers.delete(update);
    };
  }, []);

  async function install() {
    if (!sharedDeferredPrompt) return false;
    try {
      await sharedDeferredPrompt.prompt();
      const { outcome } = await sharedDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        sharedIsInstalled = true;
        sharedDeferredPrompt = null;
        notifyPromptSubscribers();
        return true;
      }
    } catch {
      // ignore cancelled/unsupported prompt
    }
    return false;
  }

  return {
    isInstallable: Boolean(sharedDeferredPrompt),
    isInstalled: sharedIsInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    const up = () => setIsOnline(true);
    const down = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOnline(false);
      }
    };
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  return isOnline;
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [showIOSHint, setShowIOSHint] = useState(false);

  // Hide cleanly when already running in standalone installed PWA mode
  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'w-full h-9 px-3 rounded-xl bg-[#E8B84B]/14 hover:bg-[#E8B84B]/24 border border-[#B88622]/40 astra-text-gold text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap'
            : 'btn-metallic-gold h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>Install Astra Sero OS</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <div className={compact ? 'space-y-1.5' : 'flex flex-col items-end gap-1.5'}>
        <button
          type="button"
          onClick={() => setShowIOSHint((v) => !v)}
          className={
            compact
              ? 'w-full h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/12 astra-text-primary text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap'
              : 'h-10 px-4 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/12 astra-text-primary text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap'
          }
        >
          <Smartphone className="h-3.5 w-3.5 astra-text-gold shrink-0" />
          <span>Install Astra Sero OS</span>
        </button>
        {showIOSHint && (
          <p className="text-[11px] astra-text-secondary bg-black/[0.04] dark:bg-white/[0.05] border border-[#D4AF7A]/30 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 leading-snug">
            <Share className="h-3 w-3 astra-text-gold shrink-0" />
            <span>
              Safari: Tap <strong className="astra-text-primary">Share</strong> then{' '}
              <strong className="astra-text-primary">Add to Home Screen</strong>.
            </span>
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          compact
            ? 'w-full h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/12 astra-text-primary text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap'
            : 'h-10 px-4 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/12 astra-text-primary text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="h-3.5 w-3.5 astra-text-gold shrink-0" />
        <span>Install Astra Sero OS</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 id="pwa-guide-title" className="font-display text-base font-semibold astra-text-primary">
                Install Astra Sero OS
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="h-8 w-8 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-center astra-text-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs astra-text-secondary leading-relaxed">
              <p>
                <strong className="astra-text-primary">Chrome / Edge / Android:</strong> Click the install icon in the address bar or open browser menu{' '}
                <span className="font-mono astra-text-gold">⋮</span> →{' '}
                <strong className="astra-text-primary">Install Astra Sero OS</strong>.
              </p>
              <p>
                <strong className="astra-text-primary">iOS Safari:</strong> Tap{' '}
                <strong className="astra-text-primary">Share</strong> then{' '}
                <strong className="astra-text-primary">Add to Home Screen</strong>.
              </p>
              <p className="font-mono text-[11px] astra-text-gold">
                Launches full-screen with Velvet Obsidian chrome and offline caching.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-metallic-gold w-full h-10 rounded-xl text-xs cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const [offlineEventActive, setOfflineEventActive] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handleOffline = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setOfflineEventActive(true);
        setDismissed(false);
      }
    };
    const handleOnline = () => {
      setOfflineEventActive(false);
      setDismissed(false);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (
    !offlineEventActive ||
    dismissed ||
    typeof navigator === 'undefined' ||
    navigator.onLine !== false
  ) {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed top-16 right-4 z-50 flex items-center gap-2.5 rounded-xl bg-[#14161D]/95 border border-[#E8B84B]/50 px-3.5 py-2 text-xs font-medium text-[#F5D37E] shadow-xl backdrop-blur-md max-w-[calc(100vw-2rem)]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline Mode — Prompt Studio, Snippets Vault &amp; Astra Spark remain live.</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss offline notice"
        className="ml-1 h-5 w-5 rounded-md hover:bg-white/10 flex items-center justify-center text-[#F5D37E] cursor-pointer shrink-0"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}


