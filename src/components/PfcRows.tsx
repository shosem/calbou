import { Bar, f1 } from './ui';

interface Pfc { proteinG: number; fatG: number; carbsG: number }

/**
 * たんぱく質・脂質・炭水化物の行リスト(ホームと食事タブで共通)。
 * 超過の色は目標の110%から。100〜110%は色を変えず「+Xg」。不足は色で表示しない。
 */
export function PfcRows({ total, targets }: { total: Pfc; targets: Pfc }) {
  const rows: [string, number, number][] = [
    ['たんぱく質', total.proteinG, targets.proteinG],
    ['脂質', total.fatG, targets.fatG],
    ['炭水化物', total.carbsG, targets.carbsG],
  ];
  return (
    <>
      {rows.map(([n, v, t]) => {
        const over = v > t * 1.1;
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
    </>
  );
}
