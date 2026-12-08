import { useState } from 'react';
import { compareMetric, metricSeries, type CompareMode } from '../lib/calc';
import { mmdd, toLocalDate } from '../lib/dates';
import type { BodyComposition } from '../types';
import type { AppData } from './useAppData';
import { f1 } from './ui';
import { muscleOf, muscleLabel } from '../lib/muscle';

const MODES: [CompareMode, string][] = [['prev', '前回'], ['avg7', '7日平均'], ['avg30', '1ヶ月平均']];
const METRICS: { key: string; label: string; unit: string; digits: number; get: (b: BodyComposition) => number | null }[] = [
  { key: 'w', label: '体重', unit: 'kg', digits: 1, get: (b) => b.weightKg },
  { key: 'bf', label: '体脂肪率', unit: '%', digits: 1, get: (b) => b.bodyFatPercent },
  { key: 'mu', label: '筋肉量', unit: 'kg', digits: 1, get: (b) => muscleOf(b)?.v ?? null },
  { key: 'bmr', label: '基礎代謝', unit: 'kcal', digits: 0, get: (b) => b.bmrKcal },
];

/** 今日(記録が無い項目は最新)の体組成と、前回 / 7日平均 / 1ヶ月平均との差 */
export function BodySummary({ data }: { data: AppData }) {
  const [mode, setMode] = useState<CompareMode>('prev');
  const today = toLocalDate();
  const fmt = (n: number, d: number) => (d === 0 ? String(Math.round(n)) : f1(n));
  const cells = METRICS.map((m) => ({ m, r: compareMetric(metricSeries(data.body, m.get), today, mode) }));
  const allToday = cells.some((c) => c.r.current) && cells.every((c) => !c.r.current || c.r.current.date === today);

  // 筋肉量は「骨格筋量があればそちら」。最新の記録がどちらかをラベルに出す(履歴・グラフとも同じ規則)
  const latestMuscleRec = [...data.body].sort((x, y) => y.measuredAt.localeCompare(x.measuredAt)).find((b) => muscleOf(b));

  return (
    <div className="card">
      <h2>{allToday ? '今日の体組成' : '最新の体組成'}</h2>
      <div className="seg" role="group" aria-label="比較の基準">
        {MODES.map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      <div className="stat-grid">
        {cells.map(({ m, r }) => {
          const calcBmr = m.key === 'bmr' && !r.current && data.targets;
          const label = m.key === 'mu' && latestMuscleRec ? muscleLabel(latestMuscleRec) : m.label;
          return (
            <div className="stat" key={m.key}>
              <div className="stat-label">{label}</div>
              {r.current ? (
                <>
                  <div className="stat-v">{fmt(r.current.v, m.digits)}<span className="unit">{m.unit}</span></div>
                  <div className="stat-sub">
                    {r.diff == null ? '比較対象なし'
                      : Math.abs(r.diff) < 0.5 * 10 ** -m.digits ? '±0'
                      : `${r.diff > 0 ? '+' : '−'}${fmt(Math.abs(r.diff), m.digits)}${m.unit}`}
                    {r.base != null && ` (基準 ${fmt(r.base, m.digits)})`}
                  </div>
                  <div className="stat-sub">{r.current.date === today ? '今日' : mmdd(r.current.date)}</div>
                </>
              ) : calcBmr ? (
                <>
                  <div className="stat-v">{data.targets!.bmr}<span className="unit">{m.unit}</span></div>
                  <div className="stat-sub">計算値(シート記載なし)</div>
                </>
              ) : <div className="stat-v dim">—</div>}
            </div>
          );
        })}
      </div>
      <div className="stat-note">平均は、測定日より前の7日間・30日間の記録から計算します。</div>
    </div>
  );
}
