import { describe, expect, it } from 'vitest';
import { installGate } from './platform';

const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const X_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.0';
const IPAD_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const MAC_SAFARI = IPAD_SAFARI;
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

describe('installGate', () => {
  it('iPhoneのSafariタブは「ホーム画面に追加」を案内する', () => expect(installGate(SAFARI_IPHONE, 5, false)).toBe('add_to_home'));
  it('ホーム画面アプリとして開いていれば通す', () => expect(installGate(SAFARI_IPHONE, 5, true)).toBe('ok'));
  it('Xのアプリ内ブラウザは「Safariで開く」を案内する', () => expect(installGate(X_IPHONE, 5, false)).toBe('open_in_safari'));
  it('iPadOS(Macを名乗る)も対象にする', () => expect(installGate(IPAD_SAFARI, 5, false)).toBe('add_to_home'));
  it('PCのMac(タッチなし)・Androidは通す', () => {
    expect(installGate(MAC_SAFARI, 0, false)).toBe('ok');
    expect(installGate(ANDROID, 5, false)).toBe('ok');
  });
});
