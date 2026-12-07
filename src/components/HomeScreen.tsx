import { useState } from 'react';
import { db, newId } from '../db';
import { CATEGORIES, CATEGORY_LABEL, backupDue, sumEntries, sumItems } from '../lib/calc';
import { toLocalDate, toLocalDateTime } from '../lib/dates';
import { DAILY_AI_LIMIT } from '../lib/aiGuard';
import { aiUnavailableReason } from '../lib/gemini';
import type { AppData } from './useAppData';
import { Bar, NumField, f1 } from './ui';
import { ProposalRow } from './ProposalCard';
import { useAiStatus } from './AiPanel';
import { useKeyVersion } from './Guide';

const n0 = (n: number) => Math.round(n).toLocaleString('ja-JP');
const WEEK = '日月火水木金土';

/** ヘッダー右の、AIの状態(キー未設定・未同意なら「AI未設定」と分かるようにする) */
function AiStatus() {
  useKeyVersion();
  const st = useAiStatus();
  const why = aiUnavailableReason();
  if (why === 'locked') return <span className="ai off">AI ロック中</span>;
  if (why) return <span className="ai off">AI未設定</span>;
  if (st.stopped) return <span className="ai off">AI解析 停止中</span>;
  return <span className="ai">AI解析 残り {Math.max(0, DAILY_AI_LIMIT - st.count)}回</span>;
}

export function HomeScreen({ data, go }: { data: AppData; go: (t: 'meals' | 'settings') => void }) {
  const { settings, targets, latest } = data;
  const [w, setW] = useState<number | null>(null);
  const [weighing, setWeighing] = useState(false);
  const today = toLocalDate();
  const now = new Date();
  const entries = data.meals.filter((m) => m.date === today);
  const total = sumEntries(entries);
  if (!settings || !targets || !latest) return null;
  const remain = targets.calories - total.caloriesKcal;
  const sorted = [...data.body].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));
  const latestFat = sorted.find((b) => b.bodyFatPercent != null);

  const rows: [string, number, number][] = [
    ['たんぱく質', total.proteinG, targets.proteinG],
    ['脂質', total.fatG, targets.fatG],
    ['炭水化物', total.carbsG, targets.carbsG],
  ];
  const saltOver = total.saltG > targets.saltG;

  const saveWeight = async () => {
    await db.body.add({ id: newId(), measuredAt: toLocalDateTime(), source: 'quick', weightKg: w!, bodyFatPercent: null, bodyFatKg: null, muscleKg: null, skeletalMuscleKg: null, leanBodyMassKg: null, visceralFatLevel: null, bodyWaterL: null, bmi: null, bmrKcal: null });
    setW(null); setWeighing(false);
  };

  return (
    <div>
      <div className="head">
        <span className="date">{now.getMonth() + 1}月{now.getDate()}日（{WEEK[now.getDay()]}）</span>
        <AiStatus />
      </div>

      {backupDue(settings.lastBackupAt) && (
        <>
          <div className="action-row">
            <span>バックアップの時期です <span className="muted">(最終 {settings.lastBackupAt ? settings.lastBackupAt.slice(0, 10) : '未実施'})</span></span>
            <button className="link" onClick={() => go('settings')}>書き出す ›</button>
          </div>
          <hr className="hairline" style={{ marginBottom: 14 }} />
        </>
      )}

      <div className="kcal-label">{remain >= 0 ? '残りカロリー' : '目標を超過'}</div>
      <div className={`big ${remain < 0 ? 'over' : ''}`}>{n0(Math.abs(remain))}<span className="unit">kcal{remain < 0 ? ' 超過' : ''}</span></div>
      <Bar value={total.caloriesKcal} max={targets.calories} over={remain < 0} large />
      <div className="kcal-note">摂取 {n0(total.caloriesKcal)} / 目標 {n0(targets.calories)} kcal</div>

      <hr className="hairline" />
      {rows.map(([n, v, t]) => {
        const over = v > t * 1.1; // 超過の色は目標の110%から(カロリーは100%)。不足は色で表示しない
        return (
          <div key={n}>
            <div className="pfc-row">
              <div className="pfc-top">
                <span className="pfc-name">{n}</span>
                <span className={`pfc-val${over ? ' is-over' : ''}`}>
                  <b>{f1(v)}</b> / {f1(t)}g
                  <span className="remain">{over ? '超過' : v > t ? `+${f1(v - t)}g` : `あと ${f1(t - v)}g`}</span>
                </span>
              </div>
              <Bar value={v} max={t} over={over} />
            </div>
            <hr className="hairline" />
          </div>
        );
      })}
      <div className="micro">
        食物繊維 {f1(total.fiberG)} / {f1(targets.fiberG)}g ・ <span className={saltOver ? 'over' : ''}>塩分 {f1(total.saltG)} / {f1(targets.saltG)}g{saltOver ? ' 超過' : ''}</span>
      </div>

      <ProposalRow data={data} />

      <hr className="hairline" />
      <div className="meals-head">
        <h2 style={{ margin: 0 }}>今日の食事</h2>
        <button className="link" onClick={() => go('meals')}>＋ 記録</button>
      </div>
      {CATEGORIES.map((c, i) => {
        const items = entries.filter((e) => e.category === c).flatMap((e) => e.items);
        return (
          <div key={c}>
            {i > 0 && <hr className="hairline" />}
            <div className="meal">
              <div className="meal-top">
                <span className="meal-name">{CATEGORY_LABEL[c]}</span>
                {items.length > 0
                  ? <span className="meal-kcal">{n0(sumItems(items).caloriesKcal)}<span className="unit">kcal</span></span>
                  : <span className="muted">未記録</span>}
              </div>
              {items.length > 0 && <div className="meal-items">{items.map((it) => it.name).join('、')}</div>}
            </div>
          </div>
        );
      })}

      <hr className="hairline" />
      <div className="action-row">
        <span>体重 {f1(latest.weightKg)} kg <span className="muted">（{latest.measuredAt.slice(5, 10).replace('-', '/')}）</span></span>
        <button className="link" onClick={() => setWeighing((x) => !x)}>記録 ›</button>
      </div>
      {weighing && (
        <div className="soft">
          <NumField label="体重(kg)" value={w} nullable onChange={setW} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="sub" onClick={() => { setW(null); setWeighing(false); }}>キャンセル</button>
            <button disabled={!w || w <= 0} onClick={saveWeight}>保存</button>
          </div>
        </div>
      )}
      <div className="micro" style={{ paddingTop: 0 }}>
        {latestFat ? `体脂肪率 ${f1(latestFat.bodyFatPercent!)}% ・ ` : ''}基礎代謝 {n0(targets.bmr)}kcal ・ TDEE {n0(targets.tdee)}kcal
      </div>
    </div>
  );
}
