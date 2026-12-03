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
  return (
    <AppScreen mode="parent" height="viewport" scroll="vertical" maxWidth="narrow">
      <TopBar left={<BackButton onClick={handleBack} />} />
      <PageHeader title={t('Pomoc a spätná väzba')} />
      <FeedbackForm screen="help" />
    </AppScreen>
  );
}
