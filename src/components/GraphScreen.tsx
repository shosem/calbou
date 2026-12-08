import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { dailyWeights, movingAverage7, weeklyCalorieAverages } from '../lib/calc';
import { diffDays, mmdd, toLocalDate } from '../lib/dates';
import type { AppData } from './useAppData';
import { f1, n0 } from './ui';
import { muscleLabel, muscleOf } from '../lib/muscle';

const H = 200;
// グラフの色(Recharts は属性で色を受け取るため、styles.css のトークンと同じ値をここに置く)
// 緑=通常、橙=目標超過のみ、グレー=補助(実測値・目標ライン・目盛り)
const C = { green: '#177245', orange: '#D96C00', gray: '#6E767C', light: '#C9CED1', line: '#ECECEA' };
const AXIS = { fontSize: 11, stroke: C.gray, tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid vertical={false} stroke={C.line} />;
const tip = { contentStyle: { fontSize: 12, borderRadius: 8, border: `1px solid ${C.line}`, boxShadow: 'none' } };
const NEED2 = <p className="muted" style={{ margin: 0 }}>記録が2件以上で表示されます</p>;
const niceMax = (v: number) => Math.max(500, Math.ceil(v / 500) * 500);

export function GraphScreen({ data }: { data: AppData }) {
  const { settings, latest, targets } = data;
  if (!settings || !latest || !targets) return null;
  const w = movingAverage7(dailyWeights(data.body)).map((d) => ({ date: mmdd(d.date), 体重: d.weightKg, '7日平均': d.ma7 }));
  const bf = data.body.filter((b) => b.bodyFatPercent != null).sort((a, b) => a.measuredAt.localeCompare(b.measuredAt))
    .map((b) => ({ date: mmdd(b.measuredAt), 体脂肪率: b.bodyFatPercent }));
  const mu = data.body.filter((b) => muscleOf(b)).sort((a, b) => a.measuredAt.localeCompare(b.measuredAt))
    .map((b) => ({ date: mmdd(b.measuredAt), 筋肉量: muscleOf(b)!.v }));
  const latestMu = [...data.body].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt)).find((b) => muscleOf(b));
  const weeks = weeklyCalorieAverages(data.meals).slice(-12).map((x) => ({
    week: mmdd(x.weekStart), 平均kcal: x.avgKcal, days: x.days, reference: x.reference,
  }));
  const calMax = niceMax(Math.max(targets.calories, ...weeks.map((x) => x.平均kcal)));
  const calTicks = Array.from({ length: calMax / 500 + 1 }, (_, i) => i * 500);
  const g = settings.goal;
  const lastFat = [...data.body].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt)).find((b) => b.bodyFatPercent != null);
  const daysLeft = diffDays(toLocalDate(), g.targetDate);

  return (
    <div>
      <h1>グラフ</h1>
      <div className="card">
        <h2>目標までの残り</h2>
        <div className="kv"><span>体重</span><span>{f1(latest.weightKg)} → {g.targetWeightKg}kg <span className="muted">(差 {f1(g.targetWeightKg - latest.weightKg)}kg)</span></span></div>
        <div className="kv"><span>体脂肪率</span><span>{lastFat ? <>{f1(lastFat.bodyFatPercent!)} → {g.targetBodyFatPercent}% <span className="muted">(差 {f1(g.targetBodyFatPercent - lastFat.bodyFatPercent!)}pt)</span></> : <span className="muted">記録なし</span>}</span></div>
        <div className="kv"><span>残り日数</span><span className={daysLeft < 0 ? 'over' : ''}>{daysLeft >= 0 ? `${daysLeft}日` : `期限を${-daysLeft}日超過`}</span></div>
      </div>
      <div className="card">
        <h2>体重の推移</h2>
        {w.length < 2 ? NEED2 : (
          <ResponsiveContainer width="100%" height={H}><LineChart data={w}>
            {grid}<XAxis dataKey="date" {...AXIS} /><YAxis domain={['auto', 'auto']} width={36} {...AXIS} />
            <Tooltip {...tip} /><Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine y={g.targetWeightKg} stroke={C.gray} strokeDasharray="4 4" label={{ value: '目標', fill: C.gray, fontSize: 11, position: 'insideTopRight' }} />
            <Line dataKey="体重" stroke={C.light} strokeWidth={1.5} dot={{ r: 2.5, fill: C.light, stroke: 'none' }} />
            <Line dataKey="7日平均" stroke={C.green} strokeWidth={2.5} dot={false} />
          </LineChart></ResponsiveContainer>
        )}
      </div>
      <div className="card">
        <h2>体脂肪率</h2>
        {bf.length < 2 ? NEED2 : (
          <ResponsiveContainer width="100%" height={H}><LineChart data={bf}>
            {grid}<XAxis dataKey="date" {...AXIS} /><YAxis domain={['auto', 'auto']} width={36} {...AXIS} />
            <Tooltip {...tip} />
            <ReferenceLine y={g.targetBodyFatPercent} stroke={C.gray} strokeDasharray="4 4" label={{ value: '目標', fill: C.gray, fontSize: 11, position: 'insideTopRight' }} />
            <Line dataKey="体脂肪率" stroke={C.green} strokeWidth={2.5} dot={{ r: 2.5, fill: C.green, stroke: 'none' }} />
          </LineChart></ResponsiveContainer>
        )}
      </div>
      <div className="card">
        <h2>{latestMu ? muscleLabel(latestMu) : '筋肉量'}</h2>
        {mu.length < 2 ? NEED2 : (
          <ResponsiveContainer width="100%" height={H}><LineChart data={mu}>
            {grid}<XAxis dataKey="date" {...AXIS} /><YAxis domain={['auto', 'auto']} width={36} {...AXIS} />
            <Tooltip {...tip} /><Line dataKey="筋肉量" stroke={C.green} strokeWidth={2.5} dot={{ r: 2.5, fill: C.green, stroke: 'none' }} />
          </LineChart></ResponsiveContainer>
        )}
      </div>
      <div className="card">
        <h2>週ごとの平均摂取カロリー</h2>
        <p className="muted" style={{ margin: '0 0 8px' }}>食事が記録された日だけで平均(未記録日は含めません)。点線は目標 {n0(targets.calories)}kcal。</p>
        {weeks.length === 0 ? <p className="muted">食事記録がありません。</p> : (
          <>
            <ResponsiveContainer width="100%" height={H}><BarChart data={weeks}>
              {grid}<XAxis dataKey="week" {...AXIS} /><YAxis domain={[0, calMax]} ticks={calTicks} width={42} {...AXIS} />
              <Tooltip {...tip} />
              <ReferenceLine y={targets.calories} stroke={C.gray} strokeDasharray="4 4" />
              <Bar dataKey="平均kcal" radius={[3, 3, 0, 0]}>
                {weeks.map((x) => <Cell key={x.week} fill={x.平均kcal > targets.calories ? C.orange : C.green} />)}
              </Bar>
            </BarChart></ResponsiveContainer>
            {[...weeks].reverse().map((x) => (
              <div className="item" key={x.week}>
                <span>{x.week}〜 {x.days}日分の平均{x.reference && <span className="muted">(参考値)</span>}</span>
                <span className={x.平均kcal > targets.calories ? 'over' : ''}>{n0(x.平均kcal)}kcal({Math.round((x.平均kcal / targets.calories) * 100)}%)</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
