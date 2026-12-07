import { useRef, useState } from 'react';
import { db, newId } from '../db';
import { buildBackup, clearAll, exportFile, parseBackup, restoreBackup } from '../lib/backup';
import { toLocalDateTime } from '../lib/dates';
import type { AppSettings } from '../types';
import type { AppData } from './useAppData';
import { ProfileGoalForm } from './ProfileGoalForm';
import { f1 } from './ui';
import { CONSENT_TEXT, useAiStatus } from './AiPanel';
import { KeyGuide, TermsBody, useKeyVersion } from './Guide';
import { ProposalHistory } from './ProposalCard';
import { DAILY_AI_LIMIT, clearStopped } from '../lib/aiGuard';
import { GEMINI_MODEL, aiStore } from '../lib/gemini';
import { toLocalDate } from '../lib/dates';

export async function saveSettings(s: AppSettings, weightKg: number, currentWeight: number | null) {
  await db.settings.put({ ...s, onboarded: true });
  if (currentWeight == null || Math.abs(currentWeight - weightKg) > 1e-9) {
    await db.body.add({ id: newId(), measuredAt: toLocalDateTime(), source: 'quick', weightKg, bodyFatPercent: null, bodyFatKg: null, muscleKg: null, skeletalMuscleKg: null, leanBodyMassKg: null, visceralFatLevel: null, bodyWaterL: null, bmi: null, bmrKcal: null });
  }
}

export function SettingsScreen({ data, persisted }: { data: AppData; persisted: boolean | null }) {
  const { settings, latest } = data;
  const [msg, setMsg] = useState('');
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!settings) return null;

  const doExport = async () => {
    const r = await exportFile(await buildBackup(db));
    if (r !== 'cancelled') {
      await db.settings.update('main', { lastBackupAt: new Date().toISOString() });
      setMsg(r === 'shared' ? '共有シートから保存先(iCloud Drive 等)を選んでください。' : 'ファイルをダウンロードしました。');
    }
  };
  const doImport = async (f: File) => {
    try {
      const b = parseBackup(await f.text());
      if (!confirm('現在のデータはすべて置き換えられます。読み込みますか?')) return;
      await restoreBackup(db, b);
      setMsg('読み込みが完了しました。');
    } catch (e) { setMsg(`読み込みに失敗: ${(e as Error).message}`); }
  };

  return (
    <div>
      <h1>設定</h1>
      <p className="muted">目標カロリー補正(承認済みの提案の累計): {settings.goal.calorieAdjustmentKcal >= 0 ? '+' : ''}{settings.goal.calorieAdjustmentKcal}kcal</p>
      <ProfileGoalForm key={settings.id + (saved ? 's' : '')} initial={settings} currentWeight={latest?.weightKg ?? null} submitLabel="設定を保存"
        onSubmit={async ({ settings: s, weightKg }) => { await saveSettings(s, weightKg, latest?.weightKg ?? null); setSaved((x) => !x); setMsg('保存しました。'); }} />

      <ProposalHistory data={data} />

      <div className="card">
        <h2>バックアップ</h2>
        <p className="muted">最終書き出し: {settings.lastBackupAt ? settings.lastBackupAt.replace('T', ' ').slice(0, 16) : '未実施'}(14日ごとを推奨)。APIキーはバックアップに含まれません。</p>
        <div className="row"><button onClick={doExport}>書き出し</button><button className="sub" onClick={() => fileRef.current?.click()}>読み込み</button></div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
        <button className="danger" style={{ width: '100%', marginTop: 12 }}
          onClick={async () => { if (confirm('全データを消去します(APIキーも削除されます)。先にバックアップを取りましたか?') && confirm('本当に消去しますか?(元に戻せません)')) { await clearAll(db); aiStore.setKey(''); location.reload(); } }}>全データを消去</button>
      </div>

      <div className="card">
        <h2>保存領域</h2>
        <p className="muted">永続ストレージ: {persisted == null ? '確認中' : persisted ? '許可されています' : '許可されていません(ブラウザの判断で消える可能性があります。定期バックアップを推奨)'}</p>
        <p className="muted">データは端末内(IndexedDB)にのみ保存されます。Safariのタブとホーム画面アプリは保存領域が別です。</p>
      </div>

      <AiSettings />
      <div className="card">
        <details>
          <summary>利用規約・注意事項</summary>
          <TermsBody />
        </details>
      </div>
      {msg && <p className="warn">{msg}</p>}
    </div>
  );
}

function AiSettings() {
  const [key, setKey] = useState(''); // 新しいキーを入力するときだけ使う。保存済みのキーを欄に表示しない(モデル変更などで上書き・削除しないため)
  const [model, setModel] = useState(aiStore.getModelOverride());
  const [consent, setConsent] = useState(aiStore.hasConsent());
  const [note, setNote] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [, setRev] = useState(0);
  const refresh = () => setRev((n) => n + 1);
  useKeyVersion(); // 他の画面でロック解除・ロックされたときも表示を更新する
  const locked = aiStore.isLocked();
  const st = useAiStatus();
  return (
    <div className="card">
      <h2>AI機能(Gemini 無料枠)</h2>
      <p className="muted">AI解析は、<b>課金(Billing)を有効化していないGoogle Cloudプロジェクト</b>で発行したAPIキーで使ってください。請求アカウントを紐づけると、無料枠を超えた分が課金される可能性があります。</p>
      <details style={{ margin: '8px 0' }}>
        <summary>APIキーの取得・変更手順</summary>
        <KeyGuide />
      </details>
      {locked ? (
        <>
          <p className="warn">APIキーは暗号化して保存されています(ロック中)。パスフレーズを入力すると使えます。</p>
          <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="パスフレーズ" />
          <div className="row" style={{ marginTop: 8 }}>
            <button disabled={busy || !pass} onClick={async () => {
              setBusy(true);
              const ok = await aiStore.unlock(pass);
              setBusy(false);
              if (ok) { setPass(''); setNote('ロックを解除しました。'); } else setNote('パスフレーズが違います。');
              refresh();
            }}>{busy ? '解除中…' : 'ロック解除'}</button>
            <button className="danger" onClick={() => {
              if (!confirm('暗号化保存したAPIキーを削除します。パスフレーズを忘れた場合も、削除して入力し直せば再開できます。')) return;
              aiStore.setKey(''); setKey(''); setPass(''); setNote('APIキーを削除しました。'); refresh();
            }}>キー削除</button>
          </div>
        </>
      ) : (
        <>
          <label>APIキー(バックアップには含まれません)。現在: {aiStore.getKey() ? '設定済み' : '未設定'}</label>
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)}
            placeholder={aiStore.getKey() ? '変更する場合だけ、新しいキーを入力' : 'AIza...'} />
        </>
      )}
      <label>モデル名(空欄なら既定値 {GEMINI_MODEL})。キーとは別に保存されます</label>
      <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={GEMINI_MODEL} />
      <button className="sub" style={{ width: '100%', marginTop: 8 }} onClick={() => { aiStore.setModelOverride(model.trim()); setNote('モデル名を保存しました。APIキーは変更していません。'); refresh(); }}>モデル名を保存</button>
      {!locked && (
        <>
          <div className="row" style={{ marginTop: 8 }}>
            <button disabled={!key.trim()} onClick={() => {
              aiStore.setKey(key.trim()); setKey('');
              setNote(aiStore.hasVault()
                ? 'キーを反映しました。暗号化保存したキーは更新されていません。キーを変えた場合は、下で「暗号化して保存」をやり直してください。'
                : 'キーを反映しました。キーは、アプリを閉じると消えます。残すには、下で「暗号化して保存」してください。');
              refresh();
            }}>キーを反映</button>
            <button className="danger" onClick={() => { aiStore.setKey(''); setKey(''); setNote('APIキーを削除しました。'); refresh(); }}>キー削除</button>
          </div>
          <h3>この端末に暗号化して保存(任意)</h3>
          {aiStore.hasLegacyPlain() && <p className="warn">APIキーが暗号化されずに保存されています。下で暗号化保存すると、平文は削除されます。</p>}
          {aiStore.hasVault() && <p className="muted">暗号化保存済みです。</p>}
          <p className="muted">パスフレーズで暗号化して保存します(8文字以上)。暗号化が守るのは「保存されている間」だけで、アプリの使用中は守れません。10分以上アプリを離れて戻るとロックされ、パスフレーズが必要になります。パスフレーズを忘れると復元できないため、その場合はキーを削除して入力し直してください。</p>
          <input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="パスフレーズ" />
          <div className="row" style={{ marginTop: 8 }}>
            <button disabled={busy || (!key.trim() && !aiStore.getKey())} onClick={async () => {
              if (pass.length < 8) { setNote('パスフレーズは8文字以上にしてください。'); return; }
              setBusy(true);
              try {
                if (key.trim()) aiStore.setKey(key.trim()); // 入力欄が空なら、いま使っているキーをそのまま保存する
                await aiStore.saveEncrypted(pass);
                setKey(''); setPass(''); setNote('暗号化して保存しました。');
              } catch (e) { setNote(`暗号化に失敗しました: ${(e as Error).message}`); }
              setBusy(false); refresh();
            }}>{busy ? '処理中…' : '暗号化して保存'}</button>
            {aiStore.hasVault() && <button className="sub" onClick={() => { aiStore.lock(); setKey(''); refresh(); }}>今すぐロック</button>}
          </div>
        </>
      )}
      <h3>利用状況</h3>
      <p>本日 {st.count}/{DAILY_AI_LIMIT} 回(写真・文章・修正のすべてを数えます){st.stopped && <span className="over"> ・停止中</span>}</p>
      {st.stopped && <button className="sub small" onClick={async () => { await clearStopped(db, toLocalDate()); setNote('停止状態を解除しました。'); }}>停止状態を解除</button>}
      <p className="muted">Google側の1日の上限は太平洋時間の0時にリセットされます(日本時間で冬は17時頃)。アプリが「本日は停止」でも、夕方以降にGoogle側の枠が回復している場合があります。その場合は「停止状態を解除」を使ってください。</p>
      <h3>データ送信への同意</h3>
      <p className="muted">{CONSENT_TEXT}</p>
      <p className="muted">現在: {consent ? '同意済み' : '未同意(AI機能は無効)'}</p>
      {consent
        ? <button className="sub small" onClick={() => { aiStore.setConsent(false); setConsent(false); }}>同意を取り消す</button>
        : <button onClick={() => { aiStore.setConsent(true); setConsent(true); setNote('同意しました。AI入力を、そのまま使えます。'); }}>上の内容に同意する</button>}
      {note && <p className="warn">{note}</p>}
    </div>
  );
}
