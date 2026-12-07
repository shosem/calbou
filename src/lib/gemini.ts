import type { AppDb } from '../db';
import { markStopped, reserveCall } from './aiGuard';
import { toLocalDate } from './dates';
import { decryptKey, encryptKey, type VaultData } from './keyVault';

/** 使用モデル名(1か所で管理)。設定画面の上書き値が優先される。未設定なら "__SET_ME__" にしてAIを無効化する */
export const GEMINI_MODEL = 'gemini-3.5-flash';
const UNSET = '__SET_ME__';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

// APIキー・モデル上書き・同意は localStorage にのみ保存(バックアップ対象外)
const K_KEY = 'calbou.ai.key';
const K_MODEL = 'calbou.ai.model';
const K_CONSENT = 'calbou.ai.consent';

const K_VAULT = 'calbou.ai.keyvault'; // パスフレーズで暗号化したAPIキー(salt/IV/暗号文のみ)
let memKey = ''; // ロック解除済みのキー。メモリ上にのみ存在する

// キーの状態(ロック・解除・保存・削除)が変わったことを、画面側へ知らせる(useSyncExternalStore 用)
const keyListeners = new Set<() => void>();
let keyVersion = 0;
const bump = () => { keyVersion++; keyListeners.forEach((l) => l()); };
export const subscribeKey = (l: () => void) => { keyListeners.add(l); return () => void keyListeners.delete(l); };
export const getKeyVersion = () => keyVersion;

export const aiStore = {
  /** 解除済みキー(メモリ)を優先。無ければ旧版の平文キー(暗号化保存するまで残る) */
  getKey: () => memKey || (localStorage.getItem(K_KEY) ?? ''),
  /** 空文字なら、メモリ・平文・暗号化保存のすべてを削除する */
  setKey: (v: string) => {
    memKey = v;
    if (!v) { localStorage.removeItem(K_KEY); localStorage.removeItem(K_VAULT); bump(); return; }
    if (localStorage.getItem(K_KEY) !== null) localStorage.setItem(K_KEY, v); // 旧版の平文キーは暗号化保存まで従来どおり更新
    bump();
  },
  hasVault: () => localStorage.getItem(K_VAULT) !== null,
  hasLegacyPlain: () => localStorage.getItem(K_KEY) !== null,
  isLocked: () => localStorage.getItem(K_VAULT) !== null && !memKey && localStorage.getItem(K_KEY) === null,
  /** 現在のキーを暗号化して保存し、旧版の平文キーを削除する */
  saveEncrypted: async (pass: string) => {
    const key = aiStore.getKey().trim();
    if (!key) throw new Error('APIキーが未入力です');
    localStorage.setItem(K_VAULT, JSON.stringify(await encryptKey(key, pass)));
    localStorage.removeItem(K_KEY);
    memKey = key;
    bump();
  },
  /** パスフレーズが正しければメモリにキーを読み込んで true */
  unlock: async (pass: string) => {
    let vault: VaultData;
    try { vault = JSON.parse(localStorage.getItem(K_VAULT) ?? ''); } catch { return false; }
    const key = await decryptKey(vault, pass);
    if (key === null) return false;
    memKey = key;
    bump();
    return true;
  },
  /** 暗号化保存がある場合のみメモリのキーを消す(保存が無いと復元できないため) */
  lock: () => { if (localStorage.getItem(K_VAULT) !== null) { memKey = ''; bump(); } },
  getModelOverride: () => localStorage.getItem(K_MODEL) ?? '',
  setModelOverride: (v: string) => (v ? localStorage.setItem(K_MODEL, v) : localStorage.removeItem(K_MODEL)),
  hasConsent: () => localStorage.getItem(K_CONSENT) === '1',
  setConsent: (v: boolean) => { if (v) localStorage.setItem(K_CONSENT, '1'); else localStorage.removeItem(K_CONSENT); bump(); },
};
export const effectiveModel = () => aiStore.getModelOverride().trim() || GEMINI_MODEL;

export type AiErrorKind = 'disabled' | 'limit' | 'stopped' | 'quota' | 'network' | 'http' | 'blocked' | 'bad_response';
export class AiError extends Error {
  constructor(public kind: AiErrorKind, message: string) { super(message); }
}

/**
 * 画面を離れて一定時間後に戻ったとき、暗号化保存があればロック状態にする(再びパスフレーズが必要)。
 * 裏にいる間はJSが止まるためタイマーでは消せない。戻った時点で判定する(「メモリから消去」とは表現しない)。
 */
export function installAutoLock(minutes = 10) {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > minutes * 60_000) aiStore.lock();
  });
}

export type Unavailable = 'locked' | 'no_key' | 'no_model' | 'no_consent';
export function aiUnavailableReason(): Unavailable | null {
  if (aiStore.isLocked()) return 'locked';
  if (!aiStore.getKey().trim()) return 'no_key';
  if (effectiveModel() === UNSET) return 'no_model';
  if (!aiStore.hasConsent()) return 'no_consent';
  return null;
}

/** HTTPエラーを、利用者が次に何をすればよいか分かる日本語にする。Google側の英語の詳細は末尾に小さく添える */
export function httpErrorMessage(status: number, detail: string): string {
  const d = detail.toLowerCase();
  let main: string;
  if (status >= 500) {
    main = 'Google側のAIサーバーが混み合っているか、一時的に使えない状態です(あなたの設定やアプリの不具合ではありません)。しばらく待ってから、もう一度試してください。続く場合は、設定画面でモデル名を変えると通ることがあります。';
  } else if (status === 400 && (d.includes('api key') || d.includes('api_key'))) {
    main = 'APIキーが正しくないようです。設定画面で、キーを確認してください。';
  } else if (status === 401 || status === 403) {
    main = 'APIキーが使えません(無効、または権限や地域の制限の可能性があります)。設定画面でキーを確認し、必要ならAI Studioで新しいキーを発行してください。';
  } else if (status === 404) {
    main = 'モデルが見つかりません。設定画面のモデル名を確認してください(空欄にすると既定のモデルを使います)。';
  } else if (status === 400) {
    main = 'AIに送った内容が受け付けられませんでした。写真や文章を変えて、もう一度試してください。';
  } else {
    main = 'AIの呼び出しに失敗しました。';
  }
  return `${main}${FALLBACK_HINT}(エラー ${status}${detail ? `: ${detail.slice(0, 120)}` : ''})`;
}

export const FALLBACK_HINT ='手入力・マイ食品・履歴コピーで記録を続けられます。';

export interface GeminiRequest {
  system: string;
  text: string;
  image?: { mimeType: string; data: string }; // メモリ上のbase64のみ。保存しない
  schema: object;
}

/**
 * すべてのAI呼び出し(写真・文章・文章修正・シート・成分表示)はこの1関数を通り、必ず1回として数える。
 * 429は自動リトライせず、その日は停止扱いにする。
 */
export async function callGemini(
  db: AppDb, req: GeminiRequest,
  opts: { fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<unknown> {
  const why = aiUnavailableReason();
  if (why) throw new AiError('disabled', 'AI機能が無効です(APIキー・モデル名・同意を確認してください)。');
  const date = toLocalDate(opts.now);
  const g = await reserveCall(db, date);
  if (!g.ok) {
    throw new AiError(g.reason, g.reason === 'limit'
      ? `本日の上限に達しました。${FALLBACK_HINT}` : `本日はAI解析を停止中です。${FALLBACK_HINT}`);
  }

  const parts: unknown[] = [{ text: req.text }];
  if (req.image) parts.push({ inlineData: { mimeType: req.image.mimeType, data: req.image.data } });
  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: req.schema,
      thinkingConfig: { thinkingLevel: 'LOW' }, // minimal は一部モデルで非対応のため LOW 固定
    },
  };

  let res: Response;
  try {
    res = await (opts.fetchImpl ?? fetch)(`${ENDPOINT}/${encodeURIComponent(effectiveModel())}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiStore.getKey().trim() }, // キーはURLに載せない
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new AiError('network', `通信に失敗しました。${FALLBACK_HINT}`);
  }

  if (res.status === 429) {
    await markStopped(db, date);
    throw new AiError('quota', `無料枠の上限に達しました。本日のAI解析は停止します。${FALLBACK_HINT}`);
  }
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json())?.error?.message ?? ''; } catch { /* ignore */ }
    throw new AiError('http', httpErrorMessage(res.status, detail));
  }

  let json: any;
  try { json = await res.json(); } catch { throw new AiError('bad_response', 'AIの応答を読み取れませんでした。'); }
  if (json?.promptFeedback?.blockReason) throw new AiError('blocked', 'AIが内容を処理できませんでした(安全性の制限)。');
  const text = (json?.candidates?.[0]?.content?.parts as { text?: string; thought?: boolean }[] | undefined)
    ?.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('');
  if (!text) throw new AiError('bad_response', 'AIの応答が空でした。もう一度試すか、手入力してください。');
  try { return JSON.parse(text); } catch { throw new AiError('bad_response', 'AIの応答がJSONではありませんでした。'); }
}
