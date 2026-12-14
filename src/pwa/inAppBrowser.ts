/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const KNOWN_IN_APP_TOKEN =
  /\b(FBAN|FBAV|FB_IAB|Messenger|Instagram|WhatsApp|Slack|Teams|Line\/|MicroMessenger|Snapchat|LinkedInApp)\b/i;

/**
 * Detects embedded in-app WebViews (WhatsApp, Messenger, Slack, Instagram, etc.)
 * where PWA installation is unavailable and browser storage is isolated from
 * Safari/Chrome. Installed standalone PWAs on iOS omit `Safari/` from their UA
 * and must never be classified as in-app browsers.
 */
export function isInAppBrowser(userAgent: string, isStandalone = false): boolean {
  if (isStandalone) return false;
  if (KNOWN_IN_APP_TOKEN.test(userAgent)) return true;
  const isIosWebKit = /(iPhone|iPad|iPod)/i.test(userAgent) && /AppleWebKit/i.test(userAgent);
  return isIosWebKit && !/Safari|CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent);
}
