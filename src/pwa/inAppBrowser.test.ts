import { describe, expect, it } from 'vitest';
import { isInAppBrowser } from './inAppBrowser';

const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IOS_STANDALONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const IOS_CHROME_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP_SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

describe('isInAppBrowser', () => {
  it('allows standard browsers and installed iOS standalone PWAs', () => {
    expect(isInAppBrowser(IOS_SAFARI_UA, false)).toBe(false);
    expect(isInAppBrowser(IOS_STANDALONE_UA, true)).toBe(false);
    expect(isInAppBrowser(IOS_CHROME_UA, false)).toBe(false);
    expect(isInAppBrowser(ANDROID_CHROME_UA, false)).toBe(false);
    expect(isInAppBrowser(DESKTOP_SAFARI_UA, false)).toBe(false);
  });

  it('detects common messaging and social in-app WebViews', () => {
    expect(isInAppBrowser(`${IOS_SAFARI_UA} [FBAN/Messenger;FBAV/480.0.0]`, false)).toBe(true);
    expect(isInAppBrowser(`${ANDROID_CHROME_UA} [FB_IAB/FB4A;FBAV/480.0.0]`, false)).toBe(true);
    expect(isInAppBrowser(`${IOS_STANDALONE_UA} Instagram 350.0.0`, false)).toBe(true);
    expect(isInAppBrowser(`${IOS_SAFARI_UA} WhatsApp/2.24.20`, false)).toBe(true);
    expect(isInAppBrowser(`${ANDROID_CHROME_UA} Slack/24.11.10`, false)).toBe(true);
    expect(isInAppBrowser(`${ANDROID_CHROME_UA} Teams/1416`, false)).toBe(true);
  });

  it('detects generic iOS WKWebView when not running as standalone PWA', () => {
    expect(isInAppBrowser(IOS_STANDALONE_UA, false)).toBe(true);
  });
});
