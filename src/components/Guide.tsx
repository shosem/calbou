import { useState, useSyncExternalStore } from 'react';
import { aiStore, getKeyVersion, subscribeKey } from '../lib/gemini';
import { AI_STUDIO_URL, KEY_GUIDE_NOTES, KEY_STEPS, TERMS_CHECK_LABEL, TERMS_SECTIONS, termsStore } from '../lib/legalText';

/** APIキーの状態(ロック・解除・保存・削除)が変わったら、呼び出した画面を再描画する */
export const useKeyVersion = () => useSyncExternalStore(subscribeKey, getKeyVersion);

/** ロック中のAPIキーを、パスフレーズでその場で解除する(AI機能の画面・設定画面で共用) */
export function UnlockCard({ onCancel, extra }: { onCancel?: () => void; extra?: string }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    setBusy(true); setErr('');
    const ok = await aiStore.unlock(pass);
    setBusy(false);
    if (ok) setPass(''); else setErr('パスフレーズが違います。');
  };
  return (
    <div>
      <p className="warn">APIキーはロック中です。パスフレーズを入力すると、AI機能を使えます。{extra}</p>
      <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && pass && !busy) submit(); }} placeholder="パスフレーズ" />
      {err && <p className="over">{err}</p>}
      <div className="row" style={{ marginTop: 8 }}>
        {onCancel && <button className="sub" onClick={onCancel}>キャンセル</button>}
        <button disabled={busy || !pass} onClick={submit}>{busy ? '解除中…' : 'ロック解除'}</button>
      </div>
    </div>
  );
}

/** iPhone/iPad でホーム画面アプリ以外から開かれたときの案内(アプリは使えない) */
export function InstallScreen({ kind }: { kind: 'add_to_home' | 'open_in_safari' }) {
  return (
    <div className="app">
      <h1>筋トレ栄養管理</h1>
      <div className="card">
        {kind === 'open_in_safari' ? (
          <>
            <p style={{ marginTop: 0 }}><b>Safariで開き直してください。</b></p>
            <p>いま開いているのは、アプリ内のブラウザ(Xなど)です。画面のメニュー(共有や「…」)から、<b>「Safariで開く」</b>を選んでください。</p>
            <p>Safariで開いたら、共有ボタン →「ホーム画面に追加」を行い、ホーム画面のアイコンから起動します。</p>
          </>
        ) : (
          <>
            <p style={{ marginTop: 0 }}><b>ホーム画面に追加してから、開いてください。</b></p>
            <p>共有ボタン →「ホーム画面に追加」を選び、ホーム画面にできたアイコンから起動します。</p>
          </>
        )}
        <p className="muted">iPhoneでは、Safariのタブとホーム画面のアプリで、データの保存場所が別になります。記録が見えなくなるのを防ぐため、ホーム画面のアプリだけで使う形にしています。</p>
      </div>
    </div>
  );
}

/** 規約・注意事項の本文(同意ボタンなし。設定画面からの再読にも使う) */
export function TermsBody() {
  return (
    <div style={{ fontSize: 13, lineHeight: 1.7 }}>
      {TERMS_SECTIONS.map((s) => (
        <div key={s.title} style={{ marginBottom: 14 }}>
          <h3 style={{ margin: '0 0 4px', color: 'inherit', fontSize: 14 }}>{s.title}</h3>
          {s.body.map((p, i) => <p key={i} style={{ margin: '0 0 6px' }}>{p}</p>)}
        </div>
      ))}
    </div>
  );
}

/** 初回・規約更新時の同意画面。同意するまで先へ進めない */
export function TermsScreen({ onAccept }: { onAccept: () => void }) {
  const [checked, setChecked] = useState(false);
  return (
    // 本文だけをスクロールさせ、同意の欄は常に画面下に表示する
    <div className="app" style={{ display: 'flex', flexDirection: 'column', height: '100dvh', boxSizing: 'border-box', paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
      <h1>ご利用にあたって</h1>
      <div className="card" style={{ flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}><TermsBody /></div>
      <div className="card" style={{ flexShrink: 0 }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, color: 'inherit' }}>
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ width: 'auto', marginTop: 3 }} />
          <span>{TERMS_CHECK_LABEL}</span>
        </label>
        <button style={{ width: '100%', marginTop: 12 }} disabled={!checked} onClick={() => { termsStore.accept(); onAccept(); }}>同意して進む</button>
      </div>
    </div>
  );
}

/** APIキーの取得・変更手順(設定画面と初期設定で共用) */
export function KeyGuide() {
  return (
    <div>
      <ol style={{ paddingLeft: 20, margin: '4px 0' }}>
        {KEY_STEPS.map((s, i) => {
          const [before, after] = s.split('{link}');
          return (
            <li key={i} style={{ margin: '6px 0' }}>
              {before}
              {after !== undefined && <a href={AI_STUDIO_URL} target="_blank" rel="noopener noreferrer">aistudio.google.com</a>}
              {after}
            </li>
          );
        })}
      </ol>
      {KEY_GUIDE_NOTES.map((n, i) => <p key={i} className="muted">{n}</p>)}
    </div>
  );
}

/** 初期設定の途中で挟む、APIキーの手順と入力(あとで設定する場合はスキップできる) */
export function KeyStep({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState('');
  return (
    <div>
      <h1>AI機能の準備(任意)</h1>
      <div className="card">
        <p style={{ marginTop: 0 }}>写真や文章から食事を解析するAI機能を使うには、ご自身のGemini APIキーが必要です。</p>
        <KeyGuide />
      </div>
      <div className="card">
        <label>APIキー(この端末内にのみ保存。あとから設定画面でも変更・暗号化保存できます)</label>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="AIza..." />
        <div className="row" style={{ marginTop: 8 }}>
          <button className="sub" onClick={onDone}>あとで設定する</button>
          <button disabled={!key.trim()} onClick={() => { aiStore.setKey(key.trim()); onDone(); }}>使う(この起動中のみ)</button>
        </div>
        <p className="muted">ここで入力したキーは、アプリを閉じると消えます。残したい場合は、初期設定のあとに、設定画面の「暗号化して保存」を行ってください。</p>
      </div>
    </div>
  );
}
