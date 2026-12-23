import React, { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, RefreshCw, Share2, X } from 'lucide-react';
import { Button, Card, IconButton } from '../shared/ui';
import { pwaBrand } from './pwaConfig';
import { useT } from '../shared/hooks/useT';
import { usePwaInstall } from './usePwaInstall';

export interface PwaHomeControlProps {
  className?: string;
}

export function PwaHomeControl({ className }: PwaHomeControlProps) {
  const pwa = usePwaInstall();
  const t = useT();
  const app = { app: pwaBrand.shortName };
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [dismissedInAppNotice, setDismissedInAppNotice] = useState(false);

  const showUpdateBanner = pwa.updateStatus !== 'idle' || pwa.needRefresh;
  const isApplying = pwa.updateStatus === 'applying';
  const isInstallingOnly = pwa.updateStatus === 'installing' && !pwa.needRefresh;
  const showInAppNotice = pwa.isInAppBrowser && !dismissedInAppNotice && !showUpdateBanner;

  if (!pwa.canInstall && !showUpdateBanner && !pwa.offlineReady && !pwa.registrationError && !showIosHelp && !showInAppNotice) {
    return null;
  }

  const handleInstall = async () => {
    if (pwa.platform === 'chromium') {
      await pwa.promptInstall();
      return;
    }
    if (pwa.platform === 'ios') {
      setShowIosHelp((value) => !value);
    }
  };

  return (
    <div
      className={`fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-4 right-4 z-40 mx-auto max-w-sm space-y-2 sm:left-auto sm:right-6 sm:w-80 sm:max-w-none ${className ?? ''}`}
    >
      {showUpdateBanner && (
        <Card className="w-full !rounded-2xl !p-3 text-left !shadow-sm" data-testid="pwa-update-banner">
          <div className="flex items-start gap-2">
            <RefreshCw
              size={18}
              className={
                isApplying || isInstallingOnly
                  ? 'mt-1 shrink-0 animate-spin text-primary motion-reduce:animate-none'
                  : 'mt-1 shrink-0 text-primary'
              }
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-text-main">
                {isInstallingOnly || (isApplying && !pwa.needRefresh)
                  ? t('Nová verzia sa sťahuje…')
                  : t('Nová verzia je pripravená.')}
              </p>
              <div className="mt-2 flex gap-2">
                <Button
                  tone="primary"
                  size="parent"
                  density="compact"
                  disabled={isApplying}
                  onClick={() => void pwa.updateApp()}
                >
                  {isApplying ? t('Aktualizujem…') : t('Aktualizovať')}
                </Button>
                <Button tone="quiet" size="parent" density="compact" onClick={pwa.dismissUpdate}>
                  {t('Neskôr')}
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {pwa.offlineReady && !showUpdateBanner && (
        <Card className="w-full !rounded-2xl !p-3 text-left !shadow-sm">
          <div className="flex items-start gap-2">
            <CheckCircle2 size={18} className="mt-1 shrink-0 text-green-600" />
            <p className="min-w-0 flex-1 text-sm font-bold text-text-main">{t('{app} je pripravený aj offline.', app)}</p>
            <IconButton label={t('Zavrieť')} onClick={pwa.dismissOfflineReady} className="!h-8 !w-8 !bg-shadow/10 !shadow-none">
              <X size={16} />
            </IconButton>
          </div>
        </Card>
      )}

      {pwa.canInstall && !showUpdateBanner && (
        <button
          type="button"
          aria-label={t('Pridať {app}', app)}
          className="w-full rounded-2xl bg-white/95 p-3 text-left shadow-md ring-1 ring-shadow/10 backdrop-blur transition-transform active:scale-[0.98]"
          onClick={() => void handleInstall()}
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
              {pwa.platform === 'ios' ? <Share2 size={20} /> : <Download size={20} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold leading-tight text-text-main">{t('Pridať {app}', app)}</span>
              <span className="mt-1 block text-xs font-semibold leading-snug text-text-muted">
                {pwa.platform === 'ios' ? t('Zobraziť postup pridania na plochu.') : t('Uložiť aplikáciu na plochu a používať ju pohodlne.')}
              </span>
            </span>
          </div>
        </button>
      )}

      {showIosHelp && (
        <Card className="w-full !rounded-2xl !p-3 text-left !shadow-sm">
          <div className="flex items-start gap-2">
            <Share2 size={18} className="mt-1 shrink-0 text-accent-orange" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-text-main">{t('Na iPhone otvorte Zdieľať a zvoľte Pridať na plochu.')}</p>
              <button
                type="button"
                onClick={() => setShowIosHelp(false)}
                className="mt-2 text-sm font-bold text-text-muted active:opacity-60"
              >
                {t('Rozumiem')}
              </button>
            </div>
            <IconButton
              label={t('Zavrieť')}
              onClick={() => setShowIosHelp(false)}
              className="!h-8 !w-8 !bg-shadow/10 !shadow-none"
            >
              <X size={16} />
            </IconButton>
          </div>
        </Card>
      )}

      {showInAppNotice && (
        <Card className="w-full !rounded-2xl !p-3 text-left !shadow-sm" data-testid="pwa-in-app-banner">
          <div className="flex items-start gap-2">
            <ExternalLink size={18} className="mt-1 shrink-0 text-accent-orange" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-text-main">
                {pwa.isIos ? t('Otvorte v Safari') : t('Otvorte v prehliadači')}
              </p>
              <p className="mt-1 text-xs font-semibold leading-snug text-text-muted">
                {t('V tomto okne nejde aplikáciu pridať na plochu a dáta sa nemusia uložiť. Ťuknite na menu a zvoľte Otvoriť v prehliadači.')}
              </p>
            </div>
            <IconButton
              label={t('Zavrieť')}
              onClick={() => setDismissedInAppNotice(true)}
              className="!h-8 !w-8 !bg-shadow/10 !shadow-none"
            >
              <X size={16} />
            </IconButton>
          </div>
        </Card>
      )}

      {pwa.registrationError && (
        <Card className="w-full !rounded-2xl !p-3 text-left !shadow-sm">
          <p className="text-sm font-bold text-primary">{t('Offline režim sa nepodarilo pripraviť.')}</p>
        </Card>
      )}
    </div>
  );
}
