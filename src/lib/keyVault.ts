/**
 * APIキーのパスフレーズ暗号化(Web Crypto)。保存中(at rest)のみを守る。
 * PBKDF2-HMAC-SHA256(600,000回) → AES-GCM 256bit。salt 16B / IV 12B は毎回ランダム。
 * パスフレーズ自体は保存しない。誤ったパスフレーズ・改ざんは AES-GCM の認証で復号失敗になる。
 */
export interface VaultData {
  v: 1;
  iter: number;
  salt: string; // base64
  iv: string; // base64
  ct: string; // base64
}

export const PBKDF2_ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(pass: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function encryptKey(plain: string, pass: string, iter = PBKDF2_ITERATIONS): Promise<VaultData> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, iter);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(plain)));
  return { v: 1, iter, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}

/** パスフレーズが違う/データ破損の場合は null */
export async function decryptKey(vault: VaultData, pass: string): Promise<string | null> {
  try {
    if (vault.v !== 1) return null;
    const key = await deriveKey(pass, fromB64(vault.salt), vault.iter);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(vault.iv) as BufferSource }, key, fromB64(vault.ct) as BufferSource);
    return dec.decode(pt);
  } catch {
    return null;
  }
}
