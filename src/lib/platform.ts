/**
 * iPhone/iPad では、Safariのタブとホーム画面アプリで保存領域が別になる。
 * ホーム画面アプリ以外で開かれたら、先へ進めず案内だけを出す。PC・Android などはそのまま使える。
 */
export type InstallGate = 'ok' | 'add_to_home' | 'open_in_safari';

export function installGate(ua: string, maxTouchPoints: number, standalone: boolean): InstallGate {
  const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1); // iPadOS は Mac を名乗る
  if (!isIos || standalone) return 'ok';
  // X・Facebook・Instagram・LINE などのアプリ内ブラウザ。「ホーム画面に追加」が使えない
  const inApp = /Twitter|FBAN|FBAV|Instagram|Line\//.test(ua) || !/Safari\//.test(ua);
  return inApp ? 'open_in_safari' : 'add_to_home';
}
