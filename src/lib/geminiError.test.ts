import { describe, expect, it } from 'vitest';
import { httpErrorMessage } from './gemini';

describe('httpErrorMessage', () => {
  it('503は混雑・待機を案内し、アプリの不具合ではないと伝える', () => {
    const m = httpErrorMessage(503, 'The model is overloaded. Please try again later.');
    expect(m).toContain('混み合っている');
    expect(m).toContain('あなたの設定やアプリの不具合ではありません');
    expect(m).toContain('エラー 503');
  });
  it('キー不正(400 + API key)はキーの確認を案内する', () => {
    expect(httpErrorMessage(400, 'API key not valid. Please pass a valid API key.')).toContain('APIキーが正しくない');
  });
  it('401/403はキーの権限、404はモデル名を案内する', () => {
    expect(httpErrorMessage(403, 'denied')).toContain('APIキーが使えません');
    expect(httpErrorMessage(404, 'models/x is not found')).toContain('モデルが見つかりません');
  });
  it('英語の詳細は長すぎる場合に切り詰める', () => {
    expect(httpErrorMessage(500, 'x'.repeat(500)).length).toBeLessThan(400);
  });
});
