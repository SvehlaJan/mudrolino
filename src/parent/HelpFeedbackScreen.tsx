/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppScreen, BackButton, PageHeader, TopBar } from '../shared/ui';
import { useSafeBack } from '../shared/navigation/useSafeBack';
import { FeedbackForm } from './FeedbackForm';
import { useT } from '../shared/hooks/useT';

export function HelpFeedbackScreen() {
  const handleBack = useSafeBack('/settings');
  const t = useT();
  const helpContent = (
    <details data-testid="help-faq" className="rounded-2xl bg-bg-light p-3.5 text-sm">
      <summary className="cursor-pointer select-none font-bold text-text-main">
        {t('Rýchla pomoc a časté otázky')}
      </summary>
      <ul className="mt-2.5 list-disc space-y-2 pl-5 font-medium text-text-muted">
        <li>{t('Nepočujete zvuk na iPhone? Skontrolujte prepínač tichého režimu na boku telefónu a hlasitosť médií.')}</li>
        <li>{t('Pridanie na plochu: v Safari ťuknite na Zdieľať → Pridať na plochu, v Chrome na ⋮ → Pridať na plochu. Odkaz z chatu najprv otvorte v Safari alebo Chrome.')}</li>
        <li>{t('Offline režim: po prvom načítaní a pridaní na plochu fungujú hry aj bez internetu (3D medvedík sa zobrazí ako obrázok).')}</li>
        <li>{t('Záloha a prenos dát: vlastné slová a nahrávky zostávajú v zariadení. Prenesiete ich cez Aplikácia a vzhľad → Záloha.')}</li>
      </ul>
    </details>
  );
  return (
    <AppScreen mode="parent" height="viewport" scroll="vertical" maxWidth="narrow">
      <TopBar left={<BackButton onClick={handleBack} />} />
      <PageHeader title={t('Pomoc a spätná väzba')} />
      <FeedbackForm screen="help" helpContent={helpContent} />
    </AppScreen>
  );
}
