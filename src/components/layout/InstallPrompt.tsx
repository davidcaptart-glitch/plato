import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'plato:instalar-cerrado';

function isStandalone(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function InstallPrompt() {
  const { t } = useI18n();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIos, setShowIos] = useState(false);
  const [dismissed, setDismissed] = useState(() => isDismissed());

  const hidden = dismissed || isStandalone() || isInIframe();

  useEffect(() => {
    if (hidden) return;

    if (isIosDevice()) {
      setShowIos(true);
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setDismissed(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [hidden]);

  if (hidden || (!deferred && !showIos)) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === 'accepted') setDismissed(true);
  };

  return (
    <div
      role="region"
      aria-label={t('install.title')}
      className="mb-3 flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-white/95 px-3.5 py-2.5 shadow-sm"
    >
      <div className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-emerald-50 text-primary">
        <Smartphone className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-gray-900">{t('install.title')}</div>
        <p className="text-xs leading-snug text-gray-600">
          {showIos ? (
            <span className="inline-flex flex-wrap items-center gap-1">
              <span>{t('install.iosBefore')}</span>
              <Share className="inline h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{t('install.iosAfter')}</span>
            </span>
          ) : (
            t('install.body')
          )}
        </p>
      </div>
      {deferred && (
        <Button size="sm" onClick={install} className="h-8 flex-none px-3 text-xs">
          <Download className="h-3.5 w-3.5" />
          {t('install.btn')}
        </Button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label={t('install.dismiss')}
        className="flex h-7 w-7 flex-none items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
