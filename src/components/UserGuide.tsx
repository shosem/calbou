import { USER_GUIDE } from '../lib/guideText';
import { BILLING_NOTE } from '../lib/legalText';
import { KeyGuide } from './Guide';
import { AlertIcon } from './icons';

/** 設定 > 情報 > 使い方ガイド。キー取得の手順は、初回フローと同じ部品(KeyGuide)を使う */
export function UserGuide({ onRerunSetup }: { onRerunSetup: () => void }) {
  return (
    <div>
      {USER_GUIDE.map((c) => (
        <div className="card" key={c.title} style={{ paddingTop: 16 }}>
          <h2>{c.title}</h2>
          {c.paragraphs?.map((p, i) => (
            <p key={i} className="body-text">{p.head && <b>{p.head}:</b>} {p.text}</p>
          ))}
          {c.keyGuide && (
            <>
              <div className="alert" role="note" style={{ margin: '0 0 8px' }}><AlertIcon /><p>{BILLING_NOTE}</p></div>
              <KeyGuide />
            </>
          )}
        </div>
      ))}
      <div className="card">
        <h2>初期設定をやり直す</h2>
        <p className="body-text">最初の設定(プロフィール・目標・AI機能の準備)の画面を、もう一度表示します。入力済みの内容は、そのまま表示され、変更しなければ変わりません。</p>
        <button className="sub" style={{ width: '100%' }} onClick={onRerunSetup}>初期設定をやり直す</button>
      </div>
    </div>
  );
}
