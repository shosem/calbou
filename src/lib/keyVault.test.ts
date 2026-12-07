import { beforeEach, describe, expect, it } from 'vitest';
import { decryptKey, encryptKey } from './keyVault';
import { aiStore, aiUnavailableReason, subscribeKey } from './gemini';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
};
const FAST = 1000; // テストでは反復回数を下げる(本番は600,000)

describe('keyVault', () => {
  it('正しいパスフレーズで往復できる', async () => {
    const v = await encryptKey('AIza-secret', 'correct horse', FAST);
    expect(await decryptKey(v, 'correct horse')).toBe('AIza-secret');
  });
  it('誤ったパスフレーズは失敗する', async () => {
    const v = await encryptKey('AIza-secret', 'correct horse', FAST);
    expect(await decryptKey(v, 'wrong')).toBeNull();
  });
  it('暗号文が改ざんされると失敗する', async () => {
    const v = await encryptKey('AIza-secret', 'pw', FAST);
    const bad = { ...v, ct: v.ct.slice(0, -4) + (v.ct.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
    expect(await decryptKey(bad, 'pw')).toBeNull();
  });
  it('毎回 salt と IV が変わり、平文を含まない', async () => {
    const a = await encryptKey('AIza-secret', 'pw', FAST);
    const b = await encryptKey('AIza-secret', 'pw', FAST);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(JSON.stringify(a)).not.toContain('AIza-secret');
  });
  it('本番の反復回数は 600,000 回', async () => {
    const { PBKDF2_ITERATIONS } = await import('./keyVault');
    expect(PBKDF2_ITERATIONS).toBe(600_000);
  });
});

describe('aiStore の暗号化保存', () => {
  beforeEach(() => { mem.clear(); aiStore.setKey(''); aiStore.setConsent(true); });

  it('旧版の平文キーは「保存」だけでは消えない', () => {
    mem.set('calbou.ai.key', 'old');
    aiStore.setKey('new');
    expect(mem.get('calbou.ai.key')).toBe('new');
    expect(aiStore.hasLegacyPlain()).toBe(true);
  });
  it('暗号化保存すると平文が消え、ロック→解除できる', async () => {
    aiStore.setKey('k1');
    await aiStore.saveEncrypted('passphrase1');
    expect(aiStore.hasLegacyPlain()).toBe(false);
    expect([...mem.values()].join('')).not.toContain('k1');
    aiStore.lock();
    expect(aiStore.isLocked()).toBe(true);
    expect(aiUnavailableReason()).toBe('locked');
    expect(await aiStore.unlock('bad-pass')).toBe(false);
    expect(await aiStore.unlock('passphrase1')).toBe(true);
    expect(aiStore.getKey()).toBe('k1');
  });
  it('暗号化保存が無いときは lock してもキーを消さない', () => {
    aiStore.setKey('k2');
    aiStore.lock();
    expect(aiStore.getKey()).toBe('k2');
  });
  it('ロック・解除・削除で画面へ通知される', async () => {
    let n = 0;
    const off = subscribeKey(() => n++);
    aiStore.setKey('k4'); // +1
    await aiStore.saveEncrypted('passphrase1'); // +1
    aiStore.lock(); // +1
    await aiStore.unlock('passphrase1'); // +1
    aiStore.setKey(''); // +1
    off();
    expect(n).toBe(5);
    aiStore.setKey('x');
    expect(n).toBe(5); // 購読解除後は増えない
  });
  it('setKey("") で暗号化保存も削除される', async () => {
    aiStore.setKey('k3');
    await aiStore.saveEncrypted('passphrase1');
    aiStore.setKey('');
    expect(aiStore.hasVault()).toBe(false);
    expect(aiStore.getKey()).toBe('');
  });
});
