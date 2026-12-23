/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createContext } from 'react';
import type { PwaUpdateStatus } from './pwaUpdateTracker';

export type PwaInstallPlatform = 'chromium' | 'ios' | 'unsupported';

export interface PwaInstallState {
  canInstall: boolean;
  isStandalone: boolean;
  isIos: boolean;
  isInAppBrowser: boolean;
  platform: PwaInstallPlatform;
  offlineReady: boolean;
  needRefresh: boolean;
  updateStatus: PwaUpdateStatus;
  registrationError: string | null;
  promptInstall(): Promise<void>;
  updateApp(): Promise<void>;
  dismissOfflineReady(): void;
  dismissUpdate(): void;
}

export const PwaContext = createContext<PwaInstallState | null>(null);
