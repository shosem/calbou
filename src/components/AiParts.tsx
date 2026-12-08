import { useEffect, useState } from 'react';
import { aiStore } from '../lib/gemini';
import { KeyGuide, useKeyVersion } from './Guide';

/**
 * AI機能の部品。設定画面と初回フローで共用する(同じ保存先・同じ状態管理を使い、表示が食い違わないようにする)。
 * キーの扱いは従来どおり: 入力欄は常に空から始まる/保存済みのキーを画面に出さない/タブを離れたら入力を破棄する。
 */
interface PartProps {
  /** 設定タブが表示中か。false になったら、入力中のキー・パスフレーズを破棄する(タブは隠すだけで取り外さないため) */
  active?: boolean;
  onNote: (msg: string) => void;
}

export function KeyCard({ active = true, onNote, showGuide = true, reflectedNote }: PartProps & { showGuide?: boolean; reflectedNote?: string }) {
  const [key, setKey] = useState(''); // 新しいキーを入力するときだけ使う。保存済みのキーを欄に表示しない
  const [changing, setChanging] = useState(false); // 設定済みのキーを変更する入力欄を開いているか
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  useKeyVersion();
  useEffect(() => { if (!active) { setKey(''); setChanging(false); setPass(''); } }, [active]);
  const locked = aiStore.isLocked();
  const has = !!aiStore.getKey();

  return (
    <div className="card" style={{ paddingTop: 14 }}>
      <h2>APIキー</h2>
      <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}><span>現在</span><span className={locked ? 'st-lock' : has ? 'st-on' : 'st-off'}>{locked ? 'ロック中' : has ? '設定済み' : '未設定'}</span></div>
      {locked ? (
        <>
          <p className="body-text">AI機能を使う・APIキーを変更するには、パスフレーズでロックを解除してください。</p>
          <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="パスフレーズ" />
          <button style={{ width: '100%', marginTop: 8 }} disabled={busy || !pass} onClick={async () => {
            setBusy(true);
            const ok = await aiStore.unlock(pass);
            setBusy(false);
            if (ok) { setPass(''); onNote('ロックを解除しました。'); } else onNote('パスフレーズが違います。');
          }}>{busy ? '解除中…' : 'ロック解除'}</button>
          <p className="muted" style={{ margin: '14px 0 0' }}>パスフレーズを忘れた場合は、キーを削除して再入力できます。</p>
          <button className="danger-link left" onClick={() => {
            if (!confirm('暗号化保存したAPIキーを削除します。パスフレーズを忘れた場合も、削除して入力し直せば再開できます。')) return;
            aiStore.setKey(''); setKey(''); setPass(''); onNote('APIキーを削除しました。');
          }}>キーを削除</button>
        </>
      ) : has && !changing ? (
        // 設定済み: 入力欄は出さない。変更は、新しいキーを反映するまで古いキーが残る。削除は確認のうえ
        <div className="row" style={{ marginTop: 4 }}>
          <button className="sub" onClick={() => { setKey(''); setChanging(true); }}>キーを変更</button>
          <button className="danger" onClick={() => {
            if (!confirm(aiStore.hasVault() ? 'APIキーを削除します。暗号化して保存したキーも消え、元に戻せません。削除しますか?' : 'APIキーを削除します。削除しますか?')) return;
            aiStore.setKey(''); setKey(''); onNote('APIキーを削除しました。');
          }}>削除</button>
        </div>
      ) : (
        <>
          <label>{changing ? '新しいAPIキーを入力(バックアップには含まれません)' : 'APIキーを入力(バックアップには含まれません)'}</label>
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="AIza..." />
          <div className="row" style={{ marginTop: 8 }}>
            <button disabled={!key.trim()} onClick={() => {
              aiStore.setKey(key.trim()); setKey(''); setChanging(false);
              // 初回フローでは、反映の事実だけを伝える(消えることの説明は、次の保存の画面で強く出す)
              onNote(reflectedNote ?? (aiStore.hasVault()
                ? 'キーを反映しました。暗号化保存したキーは更新されていません。キーを変えた場合は、「パスフレーズを変更」から、新しいキーを暗号化し直してください(同じパスフレーズでも構いません)。'
                : 'キーを反映しました。キーは、アプリを閉じると消えます。残すには、「暗号化して保存」してください。'));
            }}>キーを反映</button>
            {changing && <button className="sub" onClick={() => { setKey(''); setChanging(false); }}>キャンセル</button>}
          </div>
        </>
      )}
      {showGuide && (
        <details className="fold">
          <summary>APIキーの取得・変更手順</summary>
          <KeyGuide />
        </details>
      )}
    </div>
  );
}

/** 暗号化して保存(任意)。キーを反映してから使う(入力欄のキーを、ここで直接保存はしない) */
export function EncryptCard({ active = true, onNote, onSaved, saveLabel = '暗号化して保存' }: PartProps & { onSaved?: () => void; saveLabel?: string }) {
  const [pass, setPass] = useState('');
  const [encEditing, setEncEditing] = useState(false); // 暗号化保存済みのとき、パスフレーズ入力欄を開いているか
  const [busy, setBusy] = useState(false);
  useKeyVersion();
  useEffect(() => { if (!active) { setPass(''); setEncEditing(false); } }, [active]);
  if (aiStore.isLocked()) return null;
  const has = !!aiStore.getKey();

  return (
    <div className="card">
      <h2>この端末に暗号化して保存(任意)</h2>
      {aiStore.hasLegacyPlain() && <p className="soft">APIキーが暗号化されずに保存されています。下で暗号化保存すると、平文は削除されます。</p>}
      <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}><span>状態</span><span>{aiStore.hasVault() ? '暗号化保存済み' : '保存していません'}</span></div>
      {aiStore.hasVault() && !encEditing ? (
        // 暗号化保存済み: パスフレーズの入力欄は出さない。キーやパスフレーズを変えたいときだけ「パスフレーズを変更」で開く
        <div className="row" style={{ marginTop: 4 }}>
          <button className="sub" onClick={() => { setPass(''); setEncEditing(true); }}>パスフレーズを変更</button>
          <button className="sub" onClick={() => { aiStore.lock(); onNote('ロックしました。'); }}>今すぐロック</button>
        </div>
      ) : (
        <>
          {!has && <p className="muted" style={{ margin: '0 0 8px' }}>先に、APIキーを反映してください。</p>}
          <input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="パスフレーズ(8文字以上)" />
          <div className="row" style={{ marginTop: 8 }}>
            <button disabled={busy || pass.length < 8 || !has} onClick={async () => {
              setBusy(true);
              try {
                await aiStore.saveEncrypted(pass);
                setPass(''); setEncEditing(false); onNote('暗号化して保存しました。');
                onSaved?.();
              } catch (e) { onNote(`暗号化に失敗しました: ${(e as Error).message}`); }
              setBusy(false);
            }}>{busy ? '処理中…' : saveLabel}</button>
            {encEditing && <button className="sub" onClick={() => { setPass(''); setEncEditing(false); }}>キャンセル</button>}
          </div>
        </>
      )}
      <details className="fold">
        <summary>暗号化保存について</summary>
        <p className="muted">パスフレーズで暗号化して保存します。暗号化が守るのは「保存されている間」だけで、アプリの使用中は守れません。10分以上アプリを離れて戻るとロックされ、パスフレーズが必要になります。パスフレーズを忘れると復元できないため、その場合はキーを削除して入力し直してください。</p>
      </details>
    </div>
  );
}
