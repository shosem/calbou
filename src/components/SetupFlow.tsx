import { useRef, useState } from 'react';
import type { AppSettings } from '../types';
import { db } from '../db';
import { parseBackup, restoreBackup } from '../lib/backup';
import { SETUP } from '../lib/guideText';
import { BILLING_NOTE } from '../lib/legalText';
import { aiStore } from '../lib/gemini';
import { ProfileGoalForm } from './ProfileGoalForm';
import { saveSettings } from './SettingsScreen';
import { EncryptCard, KeyCard } from './AiParts';
import { KeyGuide, useKeyVersion } from './Guide';
import { AlertIcon } from './icons';

type Step = 'welcome' | 'profile' | 'key' | 'save' | 'done';
const NUM: Record<Step, number> = { welcome: 1, profile: 2, key: 3, save: 3, done: 4 };

/**
 * 初回セットアップ(画面1〜4)。規約の同意画面(必須・スキップ不可)の後に表示する。
 * 入力・保存は設定画面と同じ部品(ProfileGoalForm / KeyCard / EncryptCard)を使う。
 * スキップできるのは AI機能の準備(画面3)だけ。プロフィールは入力しないと先へ進めない。
 */
export function SetupFlow({ initial, currentWeight, allowRestore, onFinish }: {
  initial: AppSettings; currentWeight: number | null; allowRestore: boolean; onFinish: () => void;
}) {
  const [step, setStep] = useState<Step>('welcome');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useKeyVersion();
  const hasKey = !!aiStore.getKey();

  const restore = async (f: File) => {
    try {
      const b = parseBackup(await f.text());
      await restoreBackup(db, b);
      onFinish(); // 読み込めたらフローを終える(機種変更・再インストールした既存ユーザー向け)
    } catch (e) { setMsg(`読み込みに失敗: ${(e as Error).message}`); }
  };

  return (
    <div>
      <div className="muted" style={{ marginBottom: 4 }}>ステップ {NUM[step]} / 4</div>

      {step === 'welcome' && (
        <>
          <h1>{SETUP.welcomeTitle}</h1>
          <ul className="flow-list">{SETUP.welcomeLines.map((l) => <li key={l}>{l}</li>)}</ul>
          <div className="soft"><b>{SETUP.welcomeCostTitle}</b><br />{SETUP.welcomeCost}</div>
          <button style={{ width: '100%', marginTop: 16 }} onClick={() => setStep('profile')}>設定を始める</button>
          {allowRestore && (
            <>
              <button className="sub" style={{ width: '100%', marginTop: 8 }} onClick={() => fileRef.current?.click()}>バックアップから復元する</button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = ''; }} />
              {msg && <p className="soft">{msg}</p>}
            </>
          )}
        </>
      )}

      {step === 'profile' && (
        <>
          <h1>{SETUP.profileTitle}</h1>
          <p className="body-text">{SETUP.profileBody}</p>
          <ProfileGoalForm initial={initial} currentWeight={currentWeight} submitLabel="次へ"
            onSubmit={async ({ settings, weightKg }) => { await saveSettings(settings, weightKg, currentWeight); setStep('key'); }} />
        </>
      )}

      {step === 'key' && (
        <>
          <h1>{SETUP.aiTitle}</h1>
          <p className="body-text" style={{ marginBottom: 2 }}>{SETUP.aiSend}</p>
          <p className="muted" style={{ margin: 0 }}>{SETUP.aiOptional}</p>
          <h2 style={{ marginTop: 20 }}>{SETUP.keyTitle}</h2>
          <p className="body-text">{SETUP.keyBody}</p>
          <div className="alert" role="note" style={{ margin: '0 0 8px' }}><AlertIcon /><p>{BILLING_NOTE}</p></div>
          <KeyGuide compact />
          <a className="btn-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio を開く</a>
          <KeyCard onNote={setNote} showGuide={false} reflectedNote={SETUP.keyReflected} />
          {note && <p className="soft">{note}</p>}
          {/* 「キーを反映」(緑のソリッド)と見分けがつくよう、「次へ」は枠線だけのボタンにする */}
          <button className="sub" style={{ width: '100%', marginTop: 8 }} disabled={!hasKey} onClick={() => { setNote(''); setStep('save'); }}>次へ</button>
          <button className="link" style={{ width: '100%', justifyContent: 'center' }} onClick={() => { setNote(''); setStep('done'); }}>後で設定する</button>
        </>
      )}

      {step === 'save' && (
        <>
          <h1>{SETUP.saveTitle}</h1>
          <div className="alert" role="note" style={{ margin: '0 0 12px' }}><AlertIcon /><p><b>{SETUP.saveWarnHead}</b><br />{SETUP.saveWarnBody}</p></div>
          <p className="body-text">{SETUP.saveBody}</p>
          <EncryptCard saveLabel="このパスフレーズで暗号化" onNote={setNote} onSaved={() => { setNote(''); setStep('done'); }} />
          {note && <p className="soft">{note}</p>}
          <button className="link" style={{ width: '100%', justifyContent: 'center' }} onClick={() => { setNote(''); setStep('done'); }}>
            {aiStore.hasVault() ? '次へ' : '保存しないで次へ'}
          </button>
        </>
      )}

      {step === 'done' && (
        <>
          <h1>{SETUP.doneTitle}</h1>
          <ul className="flow-list">{SETUP.doneLines.map((l) => <li key={l}>{l}</li>)}</ul>
          <button style={{ width: '100%', marginTop: 16 }} onClick={onFinish}>使い始める</button>
        </>
      )}
    </div>
  );
}
