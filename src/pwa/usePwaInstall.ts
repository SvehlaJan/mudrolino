/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useContext } from 'react';
import { PwaContext, type PwaInstallPlatform, type PwaInstallState } from './PwaContext';
import type { PwaUpdateStatus } from './pwaUpdateTracker';

export type { PwaInstallPlatform, PwaInstallState, PwaUpdateStatus };

export function usePwaInstall(): PwaInstallState {
  const context = useContext(PwaContext);
  if (!context) {
    throw new Error('usePwaInstall must be used within PwaProvider');
  }
  return context;
}
