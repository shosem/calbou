import { useEffect, useRef, useState } from 'react';
import { db, newId } from '../db';
import { buildBackup, clearAll, exportFile, parseBackup, restoreBackup } from '../lib/backup';
import { toLocalDateTime } from '../lib/dates';
import type { AppSettings } from '../types';
import type { AppData } from './useAppData';
import { ProfileGoalForm } from './ProfileGoalForm';
import { CONSENT_TEXT, useAiStatus } from './AiPanel';
import { KeyGuide, TermsBody, useKeyVersion } from './Guide';
import { ProposalHistory } from './ProposalCard';
import { AlertIcon } from './icons';
import { DAILY_AI_LIMIT, clearStopped } from '../lib/aiGuard';
import { GEMINI_MODEL, aiStore } from '../lib/gemini';
import { toLocalDate } from '../lib/dates';
import { backupDue } from '../lib/calc';
import { FAQ } from '../lib/faqText';

export async function saveSettings(s: AppSettings, weightKg: number, currentWeight: number | null) {
  await db.settings.put({ ...s, onboarded: true });
  if (currentWeight == null || Math.abs(currentWeight - weightKg) > 1e-9) {
    await db.body.add({ id: newId(), measuredAt: toLocalDateTime(), source: 'quick', weightKg, bodyFatPercent: null, bodyFatKg: null, muscleKg: null, skeletalMuscleKg: null, leanBodyMassKg: null, visceralFatLevel: null, bodyWaterL: null, bmi: null, bmrKcal: null });
  }
}

type Sub = 'profile' | 'goal' | 'adjust' | 'backup' | 'storage' | 'ai' | 'faq' | 'terms';
const TITLE: Record<Sub, string> = {
  profile: 'プロフィール', goal: '目標', adjust: '目標カロリーの調整', backup: 'バックアップ', storage: '保存領域',
  ai: 'AI機能', faq: 'よくある質問', terms: '利用規約・注意事項',
};

/** iOS設定風の1行。左に項目名、右に現在値と › */
function NavRow({ label, value, todo, onClick }: { label: string; value?: string; todo?: boolean; onClick: () => void }) {
  return (
    <button className="nav-row" onClick={onClick}>
      <span>{label}</span>
      {/* 未設定・未実施など「まだやることがある」状態だけ、黄色系のバッジにして目に入りやすくする */}
      <span className="nav-val">{todo ? <span className="badge-todo">{value}</span> : value}<span className="chev" aria-hidden="true">›</span></span>
    </button>
  );
}

export function SettingsScreen({ data, persisted, active }: { data: AppData; persisted: boolean | null; active: boolean }) {
  const { settings, latest } = data;
  const [sub, setSub] = useState<Sub | null>(null);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const keyVer = useKeyVersion();
  void keyVer; // ロック・解除・キー変更のたびに、一覧の現在値を更新する
  if (!settings) return null;

  const open = (s: Sub) => { setMsg(''); setSub(s); };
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
  const saveForm = async ({ settings: s, weightKg }: { settings: AppSettings; weightKg: number }) => {
    await saveSettings(s, weightKg, latest?.weightKg ?? null);
    setSub(null); setMsg('保存しました。');
  };

  // ---- サブ画面 ----
  if (sub) {
    return (
      <div>
        <button className="link back" onClick={() => { setSub(null); setMsg(''); }}>‹ 設定</button>
        <h1>{TITLE[sub]}</h1>
        {sub === 'profile' && <ProfileGoalForm only="profile" initial={settings} currentWeight={latest?.weightKg ?? null} submitLabel="保存" onSubmit={saveForm} />}
        {sub === 'goal' && <ProfileGoalForm only="goal" initial={settings} currentWeight={latest?.weightKg ?? null} submitLabel="保存" onSubmit={saveForm} />}
        {sub === 'adjust' && <ProposalHistory data={data} />}
        {sub === 'backup' && (
          <div className="card">
            {settings.lastBackupAt && backupDue(settings.lastBackupAt) && <p className="over" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600 }}>最後のバックアップから、時間が経っています。書き出しておくと安心です。</p>}
            <p className="muted" style={{ margin: '0 0 10px' }}>最終書き出し: {settings.lastBackupAt ? settings.lastBackupAt.replace('T', ' ').slice(0, 16) : '未実施'}(14日ごとを推奨)。APIキーはバックアップに含まれません。</p>
            <div className="row"><button onClick={doExport}>書き出し</button><button className="sub" onClick={() => fileRef.current?.click()}>読み込み</button></div>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
            {msg && <p className="soft">{msg}</p>}
          </div>
        )}
        {sub === 'storage' && (
          <div className="card">
            <div className="kv"><span>永続ストレージ</span><span>{persisted == null ? '確認中' : persisted ? '許可されています' : '許可されていません'}</span></div>
            {persisted === false && <p className="muted">ブラウザの判断でデータが消える可能性があります。定期的なバックアップをおすすめします。</p>}
            <p className="muted">データは端末内(IndexedDB)にのみ保存されます。Safariのタブとホーム画面アプリは、保存領域が別です。</p>
          </div>
        )}
        {sub === 'ai' && <AiSettings active={active} />}
        {sub === 'faq' && (
          <div>
            {FAQ.map((f) => (
              <details className="faq" key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
            ))}
          </div>
        )}
        {sub === 'terms' && <div className="card" style={{ paddingTop: 8 }}><TermsBody /></div>}
      </div>
    );
  }

  // ---- 一覧 ----
  const g = settings.goal;
  const aiState = aiStore.isLocked() ? 'ロック中' : !aiStore.getKey() ? '未設定' : aiStore.hasConsent() ? '設定済み' : '未同意';
  return (
    <div>
      <h1>設定</h1>
      {msg && <p className="soft">{msg}</p>}
      <div className="group-title">プロフィールと目標</div>
      <div className="group">
        <NavRow label="プロフィール" value="設定済み" onClick={() => open('profile')} />
        <NavRow label="目標" value="設定済み" onClick={() => open('goal')} />
        <NavRow label="目標カロリーの調整" value={`${g.calorieAdjustmentKcal >= 0 ? '+' : ''}${g.calorieAdjustmentKcal}kcal`} onClick={() => open('adjust')} />
      </div>
      <div className="group-title">データ</div>
      <div className="group">
        <NavRow label="バックアップ" value={!settings.lastBackupAt ? '未実施' : backupDue(settings.lastBackupAt) ? '要バックアップ' : `最終 ${settings.lastBackupAt.slice(5, 10).replace('-', '/')}`} todo={backupDue(settings.lastBackupAt)} onClick={() => open('backup')} />
        <NavRow label="保存領域" value={persisted == null ? '' : persisted ? '許可済み' : '未許可'} todo={persisted === false} onClick={() => open('storage')} />
      </div>
      <div className="group-title">AI</div>
      <div className="group">
        <NavRow label="AI機能" value={aiState} todo={aiState === '未設定' || aiState === '未同意'} onClick={() => open('ai')} />
      </div>
      <div className="group-title">情報</div>
      <div className="group">
        <NavRow label="よくある質問" onClick={() => open('faq')} />
        <NavRow label="利用規約・注意事項" onClick={() => open('terms')} />
      </div>
      <button className="danger-link"
        onClick={async () => { if (confirm('全データを消去します(APIキーも削除されます)。先にバックアップを取りましたか?') && confirm('本当に消去しますか?(元に戻せません)')) { await clearAll(db); aiStore.setKey(''); location.reload(); } }}>全データを消去</button>
    </div>
  );
}

function AiSettings({ active }: { active: boolean }) {
  const [key, setKey] = useState(''); // 新しいキーを入力するときだけ使う。保存済みのキーを欄に表示しない(モデル変更などで上書き・削除しないため)
  const [model, setModel] = useState(aiStore.getModelOverride());
  const [editingModel, setEditingModel] = useState(false);
  const [encEditing, setEncEditing] = useState(false); // 暗号化保存済みのとき、パスフレーズ入力欄を開いているか
  const [consent, setConsent] = useState(aiStore.hasConsent());
  const [note, setNote] = useState('');
  const [pass, setPass] = useState('');
  const [changing, setChanging] = useState(false); // 設定済みのキーを変更する入力欄を開いているか。画面を離れると破棄される
  const [busy, setBusy] = useState(false);
  const [, setRev] = useState(0);
  const refresh = () => setRev((n) => n + 1);
  useKeyVersion(); // 他の画面でロック解除・ロックされたときも表示を更新する
  // 設定タブを離れたら、入力途中のAPIキーを破棄する(タブは隠すだけで取り外さないため、ここで明示的に消す)
  useEffect(() => { if (!active) { setKey(''); setChanging(false); setEditingModel(false); setPass(''); setEncEditing(false); } }, [active]);
  const locked = aiStore.isLocked();
  const st = useAiStatus();
  return (
    <div>
      {/* 課金の注意は、折りたたまず常に表示する(無料で収める制約の中核) */}
      <div className="alert" role="note"><AlertIcon /><p>課金(Billing)を紐づけていないGoogle Cloudプロジェクトで発行したAPIキーを使ってください。請求アカウントを紐づけると、無料枠を超えた分が課金される可能性があります。</p></div>

      <div className="card" style={{ paddingTop: 14 }}>
        <h2>APIキー</h2>
        <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}><span>現在</span><span className={locked ? 'st-lock' : aiStore.getKey() ? 'st-on' : 'st-off'}>{locked ? 'ロック中' : aiStore.getKey() ? '設定済み' : '未設定'}</span></div>
        {locked ? (
          <>
            <p className="body-text">AI機能を使う・APIキーを変更するには、パスフレーズでロックを解除してください。</p>
            <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="パスフレーズ" />
            <button style={{ width: '100%', marginTop: 8 }} disabled={busy || !pass} onClick={async () => {
              setBusy(true);
              const ok = await aiStore.unlock(pass);
              setBusy(false);
              if (ok) { setPass(''); setNote('ロックを解除しました。'); } else setNote('パスフレーズが違います。');
              refresh();
            }}>{busy ? '解除中…' : 'ロック解除'}</button>
            <p className="muted" style={{ margin: '14px 0 0' }}>パスフレーズを忘れた場合は、キーを削除して再入力できます。</p>
            <button className="danger-link left" onClick={() => {
              if (!confirm('暗号化保存したAPIキーを削除します。パスフレーズを忘れた場合も、削除して入力し直せば再開できます。')) return;
              aiStore.setKey(''); setKey(''); setPass(''); setNote('APIキーを削除しました。'); refresh();
            }}>キーを削除</button>
          </>
        ) : aiStore.getKey() && !changing ? (
          // 設定済み: 入力欄は出さない。変更は新しいキーを反映するまで古いキーが残る。削除は確認のうえ
          <div className="row" style={{ marginTop: 4 }}>
            <button className="sub" onClick={() => { setKey(''); setChanging(true); }}>キーを変更</button>
            <button className="danger" onClick={() => {
              if (!confirm(aiStore.hasVault() ? 'APIキーを削除します。暗号化して保存したキーも消え、元に戻せません。削除しますか?' : 'APIキーを削除します。削除しますか?')) return;
              aiStore.setKey(''); setKey(''); setNote('APIキーを削除しました。'); refresh();
            }}>削除</button>
          </div>
        ) : (
          <>
            <label>{changing ? '新しいAPIキーを入力(バックアップには含まれません)' : 'APIキーを入力(バックアップには含まれません)'}</label>
            <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="AIza..." />
            <div className="row" style={{ marginTop: 8 }}>
              <button disabled={!key.trim()} onClick={() => {
                aiStore.setKey(key.trim()); setKey(''); setChanging(false);
                setNote(aiStore.hasVault()
                  ? 'キーを反映しました。暗号化保存したキーは更新されていません。キーを変えた場合は、下の「パスフレーズを変更」から、新しいキーを暗号化し直してください(同じパスフレーズでも構いません)。'
                  : 'キーを反映しました。キーは、アプリを閉じると消えます。残すには、下で「暗号化して保存」してください。');
                refresh();
              }}>キーを反映</button>
              {changing && <button className="sub" onClick={() => { setKey(''); setChanging(false); }}>キャンセル</button>}
            </div>
          </>
        )}
        <details className="fold">
          <summary>APIキーの取得・変更手順</summary>
          <KeyGuide />
        </details>
      </div>

      <div className="card">
        <h2>モデル</h2>
        <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}>
          <span>現在</span><span>{aiStore.getModelOverride() || `${GEMINI_MODEL}(既定)`}</span>
        </div>
        {!editingModel ? (
          <button className="sub" style={{ width: '100%' }} onClick={() => { setModel(aiStore.getModelOverride()); setEditingModel(true); }}>モデルを変更</button>
        ) : (
          <>
            <label>モデル名(空欄で保存すると既定値 {GEMINI_MODEL})。キーとは別に保存されます</label>
            <input value={model} onChange={(e) => setModel(e.target.value)} placeholder={GEMINI_MODEL} />
            <p className="muted" style={{ margin: '6px 0 0' }}>無料枠で使えないモデルを選ぶと、解析が失敗します。課金を有効にしたキーでは、料金が発生する場合があります。</p>
            <div className="row" style={{ marginTop: 8 }}>
              <button onClick={() => { aiStore.setModelOverride(model.trim()); setEditingModel(false); setNote('モデル名を保存しました。APIキーは変更していません。'); refresh(); }}>モデル名を保存</button>
              <button className="sub" onClick={() => setEditingModel(false)}>キャンセル</button>
            </div>
          </>
        )}
      </div>

      {!locked && (
        <div className="card">
          <h2>この端末に暗号化して保存(任意)</h2>
          {aiStore.hasLegacyPlain() && <p className="soft">APIキーが暗号化されずに保存されています。下で暗号化保存すると、平文は削除されます。</p>}
          <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}><span>状態</span><span>{aiStore.hasVault() ? '暗号化保存済み' : '保存していません'}</span></div>
          {aiStore.hasVault() && !encEditing ? (
            // 暗号化保存済み: パスフレーズの入力欄は出さない。キーやパスフレーズを変えたいときだけ「パスフレーズを変更」で開く
            <div className="row" style={{ marginTop: 4 }}>
              <button className="sub" onClick={() => { setPass(''); setEncEditing(true); }}>パスフレーズを変更</button>
              <button className="sub" onClick={() => { aiStore.lock(); setKey(''); refresh(); }}>今すぐロック</button>
            </div>
          ) : (
            <>
              <input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="パスフレーズ(8文字以上)" />
              <div className="row" style={{ marginTop: 8 }}>
                <button disabled={busy || pass.length < 8 || (!key.trim() && !aiStore.getKey())} onClick={async () => {
                  if (pass.length < 8) { setNote('パスフレーズは8文字以上にしてください。'); return; }
                  setBusy(true);
                  try {
                    if (key.trim()) aiStore.setKey(key.trim()); // 入力欄が空なら、いま使っているキーをそのまま保存する
                    await aiStore.saveEncrypted(pass);
                    setKey(''); setPass(''); setEncEditing(false); setNote('暗号化して保存しました。');
                  } catch (e) { setNote(`暗号化に失敗しました: ${(e as Error).message}`); }
                  setBusy(false); refresh();
                }}>{busy ? '処理中…' : '暗号化して保存'}</button>
                {encEditing && <button className="sub" onClick={() => { setPass(''); setEncEditing(false); }}>キャンセル</button>}
              </div>
            </>
          )}
          <details className="fold">
            <summary>暗号化保存について</summary>
            <p className="muted">パスフレーズで暗号化して保存します。暗号化が守るのは「保存されている間」だけで、アプリの使用中は守れません。10分以上アプリを離れて戻るとロックされ、パスフレーズが必要になります。パスフレーズを忘れると復元できないため、その場合はキーを削除して入力し直してください。</p>
          </details>
        </div>
      )}

      <div className="card">
        <h2>利用状況</h2>
        <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}><span>本日</span><span>{st.count} / {DAILY_AI_LIMIT} 回{st.stopped && <span className="over"> ・停止中</span>}</span></div>
        <p className="muted" style={{ margin: 0 }}>写真・文章・修正のすべてを数えます。</p>
        {st.stopped && <button className="sub small" style={{ marginTop: 8 }} onClick={async () => { await clearStopped(db, toLocalDate()); setNote('停止状態を解除しました。'); }}>停止状態を解除</button>}
        <details className="fold">
          <summary>上限と停止について</summary>
          <p className="muted">Google側の1日の上限は太平洋時間の0時にリセットされます(日本時間で冬は17時頃)。アプリが「本日は停止」でも、夕方以降にGoogle側の枠が回復している場合があります。その場合は「停止状態を解除」を使ってください。</p>
        </details>
      </div>

      <div className="card">
        <h2>データ送信への同意</h2>
        {/* 同意の本文は、同意ボタンを押す前に必ず見える状態にする(折りたたまない) */}
        <p className="muted" style={{ margin: '0 0 8px' }}>{CONSENT_TEXT}</p>
        <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}><span>現在</span><span>{consent ? '同意済み' : '未同意(AI機能は無効)'}</span></div>
        {consent
          ? <button className="sub small" onClick={() => { aiStore.setConsent(false); setConsent(false); }}>同意を取り消す</button>
          : <button onClick={() => { aiStore.setConsent(true); setConsent(true); setNote('同意しました。AI入力を、そのまま使えます。'); }}>上の内容に同意する</button>}
      </div>
      {note && <p className="soft">{note}</p>}
    </div>
  );
}
