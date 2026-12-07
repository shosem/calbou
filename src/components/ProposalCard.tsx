import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from '../db';
import { REVIEW_INTERVAL_DAYS, approveProposal, evaluateAdjustment, rejectProposal, reviewDue, saveEvaluation, type Evaluation } from '../lib/proposal';
import { toLocalDate } from '../lib/dates';
import type { AppData } from './useAppData';

const sign = (n: number) => `${n > 0 ? '+' : ''}${n}`;
const useHistory = () => useLiveQuery(() => db.proposals.orderBy('createdAt').reverse().toArray(), []);

/**
 * ホームに出す、目標カロリー調整提案の1行。提案のみ行い、承認するまで目標値は変えない。
 * - 保留中の提案がある間は、判定日かどうかに関わらず常に表示する(承認・却下の操作つき)
 * - 判定日のときだけ「進捗の判定日です」の行を表示。それ以外は何も出さない
 */
export function ProposalRow({ data }: { data: AppData }) {
  const history = useHistory();
  const [result, setResult] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);
  if (!history || !data.settings) return null;

  const pending = history.find((h) => h.status === 'pending');
  const due = reviewDue(history);

  const run = async () => {
    setBusy(true);
    try {
      const ev = evaluateAdjustment({ mode: data.settings!.goal.mode, today: toLocalDate(), body: data.body, meals: data.meals });
      setResult(ev);
      await saveEvaluation(db, ev, newId());
    } finally { setBusy(false); }
  };

  if (pending) {
    return (
      <>
        <hr className="hairline" />
        <div className="prop">
          <div className="row between"><b>目標カロリーの調整提案</b><b className="fit">{sign(pending.deltaKcal)}kcal</b></div>
          <div className="muted" style={{ marginTop: 4 }}>{pending.reason}</div>
          <div className="muted">承認するまで目標カロリーは変わりません。</div>
          <div className="row">
            <button className="sub" onClick={() => rejectProposal(db, pending.id)}>却下</button>
            <button onClick={() => approveProposal(db, pending.id)}>承認して反映</button>
          </div>
        </div>
      </>
    );
  }

  if (!due && !result) return null;
  return (
    <>
      <hr className="hairline" />
      {result?.status === 'none' && (
        <div className="action-row">
          <span className="muted">提案なし: {result.reason}</span>
          <button className="link" onClick={() => setResult(null)}>閉じる ›</button>
        </div>
      )}
      {result?.status === 'insufficient' && (
        <div className="soft">
          判定に必要な記録が足りません。{result.missing.map((m, i) => <div key={i}>・{m}</div>)}
          <button className="link" onClick={() => setResult(null)}>閉じる ›</button>
        </div>
      )}
      {!result && due && (
        <div className="action-row">
          <span>進捗の判定日です</span>
          <button className="link" disabled={busy} onClick={run}>進捗を判定 ›</button>
        </div>
      )}
    </>
  );
}

/** 設定画面の「目標カロリーの調整」。判定のしくみの説明、次回の判定日、提案の履歴 */
export function ProposalHistory({ data }: { data: AppData }) {
  const history = useHistory();
  if (!history || !data.settings) return null;
  const due = reviewDue(history);
  const last = history[0];
  const nextDate = last ? new Date(new Date(last.createdAt).getTime() + REVIEW_INTERVAL_DAYS * 86400000) : null;
  return (
    <div className="card">
      <h2>目標カロリーの調整</h2>
      <p className="muted" style={{ margin: '0 0 4px' }}>2週間ごとに進捗を判定し、変更を提案します。承認するまで目標カロリーは変わりません。</p>
      <p className="muted" style={{ margin: 0 }}>
        現在の補正 {sign(data.settings.goal.calorieAdjustmentKcal)}kcal ・ {due ? '判定の時期です(ホームから判定できます)' : `次回の判定は ${nextDate ? toLocalDate(nextDate) : '—'} 以降`}
      </p>
      {history.length > 0 && (
        <details style={{ marginTop: 8 }}>
          <summary className="muted">提案履歴</summary>
          {history.slice(0, 10).map((h) => (
            <div className="item" key={h.id}>
              <div>{h.createdAt.slice(0, 10)}<div className="muted">{h.reason}</div></div>
              <div className="fit" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                {h.deltaKcal === 0 ? '提案なし' : `${sign(h.deltaKcal)}kcal`}
                <div className="muted">{h.deltaKcal === 0 ? '' : { pending: '保留中', approved: '承認', rejected: '却下' }[h.status]}</div>
              </div>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
