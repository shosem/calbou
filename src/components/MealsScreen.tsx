import { useMemo, useState } from 'react';
import { db, newId } from '../db';
import type { Category, MealEntry, MealItem, MyFood, MyFoodView } from '../types';
import { groupMyFoods, readMyFoodView } from '../lib/myFoods';
import { CATEGORIES, CATEGORY_LABEL, scaleItem, sumItems } from '../lib/calc';
import { addDays, toLocalDate } from '../lib/dates';
import type { AppData } from './useAppData';
import { ItemForm, blankItem } from './ItemForm';
import { NumField, f1, n0 } from './ui';
import { PfcRows } from './PfcRows';
import { CameraIcon, ChevronIcon } from './icons';
import { AiPanel, Review, type MealReview } from './AiPanel';
import { useConsume } from '../lib/aiTask';
import { Bar } from './ui';
import { PhotoRunner } from './PhotoRunner';
import { analyzeLabel } from '../lib/aiPrompts';
import type { LabelParse } from '../lib/sheet';

export async function addItemsToMeal(date: string, category: Category, items: MealItem[]) {
  await db.transaction('rw', db.meals, async () => {
    const found = await db.meals.where('date').equals(date).and((m) => m.category === category).first();
    if (found) await db.meals.update(found.id, { items: [...found.items, ...items] });
    else await db.meals.add({ id: newId(), date, category, items, createdAt: new Date().toISOString() });
  });
}
async function replaceItem(entry: MealEntry, idx: number, item: MealItem | null) {
  const items = entry.items.flatMap((x, i) => (i === idx ? (item ? [item] : []) : [x]));
  if (items.length === 0) await db.meals.delete(entry.id);
  else await db.meals.update(entry.id, { items });
}

export function MealsScreen({ data }: { data: AppData }) {
  const [date, setDate] = useState(toLocalDate());
  const [adding, setAdding] = useState<Category | null>(null);
  const [editing, setEditing] = useState<{ entry: MealEntry; idx: number } | null>(null);
  const [review, setReview] = useState<MealReview | null>(null);
  const [labelPrefill, setLabelPrefill] = useState<{ item: MealItem; unread: string[] } | null>(null);
  const entries = data.meals.filter((m) => m.date === date);

  // バックグラウンドで完了したAI結果を、確認画面として開く(バナーをタップしたとき)
  useConsume(['meal_photo', 'meal_text'], (t) => {
    const r = t.result as { items: MealItem[]; notes: string };
    const c = t.ctx as { date: string; category: Category; source: MealReview['source'] };
    setReview({ items: r.items, notes: r.notes, ...c });
  });
  useConsume(['label'], (t) => {
    const l = t.result as LabelParse;
    setLabelPrefill({ item: { ...blankItem(), name: l.name, amount: l.servingAmount, unit: l.servingUnit, caloriesKcal: l.caloriesKcal, proteinG: l.proteinG, fatG: l.fatG, carbsG: l.carbsG, fiberG: l.fiberG, saltG: l.saltG, source: 'ai_label' }, unread: l.unread });
  });

  if (review) {
    return <Review review={review} onCancel={() => setReview(null)}
      onSave={async (items) => { await addItemsToMeal(review.date, review.category, items); setDate(review.date); setReview(null); }} />;
  }
  if (labelPrefill) {
    return <div className="card"><MyFoodEditor initial={null} prefill={labelPrefill} onAiStarted={() => {}} onDone={() => setLabelPrefill(null)} /></div>;
  }
  if (adding) return <AddPanel data={data} date={date} category={adding} onClose={() => setAdding(null)} onAiStarted={() => setAdding(null)} onAdd={async (items) => { await addItemsToMeal(date, adding, items); setAdding(null); }} />;
  if (editing) {
    const { entry, idx } = editing;
    return (
      <div className="card">
        <h2>{CATEGORY_LABEL[entry.category]}の食品を編集</h2>
        <ItemForm initial={entry.items[idx]} submitLabel="保存" onCancel={() => setEditing(null)}
          onSubmit={async (it) => { await replaceItem(entry, idx, it); setEditing(null); }} />
        <button className="danger" style={{ width: '100%', marginTop: 12 }}
          onClick={async () => { if (confirm('この食品を削除しますか?')) { await replaceItem(entry, idx, null); setEditing(null); } }}>削除</button>
      </div>
    );
  }

  const total = sumItems(entries.flatMap((e) => e.items));
  return (
    <div>
      <h1>食事記録</h1>
      <div className="row card">
        <button className="sub fit" aria-label="前の日" onClick={() => setDate(addDays(date, -1))}><ChevronIcon dir="left" /></button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="sub fit" aria-label="次の日" onClick={() => setDate(addDays(date, 1))}><ChevronIcon dir="right" /></button>
      </div>
      <DaySummary total={total} targets={data.targets} />
      {CATEGORIES.map((c) => {
        const es = entries.filter((e) => e.category === c);
        const items = es.flatMap((e) => e.items.map((it, idx) => ({ e, it, idx })));
        const t = sumItems(items.map((x) => x.it));
        return (
          <div className="meal-sec" key={c}>
            <div className="meal-sec-head"><h2 style={{ margin: 0 }}>{CATEGORY_LABEL[c]} <span className="muted">{n0(t.caloriesKcal)}kcal</span></h2>
              <button className="link tight fit" onClick={() => setAdding(c)}>＋ 追加</button></div>
            <div>
              {items.map(({ e, it, idx }) => (
                <div className="item" key={e.id + idx} onClick={() => setEditing({ entry: e, idx })}>
                  <div>{it.name}<div className="muted">{f1(it.amount)}{it.unit}</div></div>
                  <div style={{ textAlign: 'right' }}>{n0(it.caloriesKcal)}kcal<div className="muted">P{f1(it.proteinG)} F{f1(it.fatG)} C{f1(it.carbsG)}</div></div>
                </div>
              ))}
            </div>
            {items.length === 0 && <p className="muted meal-empty">未記録</p>}
          </div>
        );
      })}
    </div>
  );
}

type Tab = 'manual' | 'photo' | 'text' | 'my' | 'history';

/** その日の摂取 / 目標。ホームと同じ行リスト形式(カロリー+PFC) */
function DaySummary({ total, targets }: { total: ReturnType<typeof sumItems>; targets: AppData['targets'] }) {
  if (!targets) return null;
  const remain = targets.calories - total.caloriesKcal;
  const over = remain < 0;
  return (
    <div>
      <div className="pfc-row">
        <div className="pfc-top">
          <span className="pfc-name">カロリー</span>
          <span className={`pfc-val${over ? ' is-over' : ''}`}>
            <b>{n0(total.caloriesKcal)}</b> / {n0(targets.calories)}kcal
            <span className="remain">{over ? '超過' : `あと ${n0(remain)}kcal`}</span>
          </span>
        </div>
        <Bar value={total.caloriesKcal} max={targets.calories} over={over} large />
      </div>
      <hr className="hairline" />
      <PfcRows total={total} targets={targets} />
    </div>
  );
}

function AddPanel({ data, date, category, onClose, onAdd, onAiStarted }: {
  data: AppData; date: string; category: Category; onClose: () => void; onAdd: (items: MealItem[]) => void; onAiStarted: () => void;
}) {
  const [tab, setTab] = useState<Tab>('manual');
  return (
    <div className="card">
      <div className="row between"><h2>{CATEGORY_LABEL[category]}に追加</h2><button className="sub small fit" onClick={onClose}>閉じる</button></div>
      <div className="tabs">
        {([['manual', '手入力'], ['photo', '写真AI'], ['text', '文章AI'], ['my', 'マイ食品'], ['history', '履歴']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? '' : 'sub'} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'manual' && <ItemForm initial={blankItem()} submitLabel="追加" showRescale={false} onCancel={onClose} onSubmit={(it) => onAdd([it])} />}
      {(tab === 'photo' || tab === 'text') && <AiPanel key={tab} mode={tab} date={date} category={category} onStarted={onAiStarted} onCancel={onClose} />}
      {tab === 'my' && <MyFoodPicker foods={data.myFoods} view={readMyFoodView(data.settings?.myFoodView)} onAdd={onAdd} onAiStarted={onAiStarted} />}
      {tab === 'history' && <HistoryPicker data={data} onPick={(it) => onAdd([it])} onAiStarted={onAiStarted} />}
    </div>
  );
}

const QTY = [0.5, 1, 1.5, 2, 3];
const myFoodItem = (f: MyFood, n: number): MealItem => ({
  ...scaleItem({ name: f.name, amount: f.servingAmount, unit: f.servingUnit, caloriesKcal: f.caloriesKcal, proteinG: f.proteinG, fatG: f.fatG, carbsG: f.carbsG, fiberG: f.fiberG, saltG: f.saltG, source: 'my_food' }, n),
  source: 'my_food',
});

/** 何回分の入力。空欄にして打ち替えられるよう、入力中の文字列を別に持つ */
function QtyField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input className="mf-qty-input" type="number" inputMode="decimal" step="any" aria-label="何回分"
      value={text ?? String(value)}
      onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); onChange(e.target.value === '' || Number.isNaN(n) ? 0 : n); }}
      onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); }}
      onBlur={() => setText(null)} />
  );
}

/** マイ食品を複数選んで、まとめて追加する。タップした順に番号が付き、その順で食事に入る */
function MyFoodPicker({ foods, view, onAdd, onAiStarted }: {
  foods: MyFood[]; view: MyFoodView; onAdd: (items: MealItem[]) => void; onAiStarted: () => void;
}) {
  const [picks, setPicks] = useState<{ id: string; n: number }[]>([]);
  const [edit, setEdit] = useState<MyFood | 'new' | null>(null);

  if (edit) return <MyFoodEditor initial={edit === 'new' ? null : edit} onAiStarted={onAiStarted} onDone={() => setEdit(null)} />;

  const byId = new Map(foods.map((f) => [f.id, f]));
  const live = picks.filter((p) => byId.has(p.id)); // 編集画面で削除されたものは外す
  const items = live.filter((p) => p.n > 0).map((p) => myFoodItem(byId.get(p.id)!, p.n));
  const total = sumItems(items);
  const groups = groupMyFoods(foods, view);
  const toggle = (id: string) => setPicks((ps) => ps.some((p) => p.id === id) ? ps.filter((p) => p.id !== id) : [...ps, { id, n: 1 }]);
  const setN = (id: string, n: number) => setPicks((ps) => ps.map((p) => (p.id === id ? { ...p, n } : p)));
  const saveView = (patch: Partial<MyFoodView>) => db.settings.update('main', { myFoodView: { ...view, ...patch } });
  const dirName = view.sort === 'created' ? (view.desc ? '新しい順' : '古い順') : (view.desc ? '降順' : '昇順');

  return (
    <div>
      <button className="sub small" onClick={() => setEdit('new')}>＋マイ食品を登録</button>
      {foods.length === 0 && <p className="muted">マイ食品はまだありません。</p>}
      {foods.length > 1 && (
        <div className="row mf-sort">
          <select aria-label="並び順" value={view.sort} onChange={(e) => saveView({ sort: e.target.value as MyFoodView['sort'] })}>
            <option value="created">登録順</option><option value="name">あいうえお順</option>
          </select>
          <button className="sub small fit mf-dir" aria-label={`並びの向き: ${dirName}(タップで逆にする)`} onClick={() => saveView({ desc: !view.desc })}>{view.desc ? '↓' : '↑'}</button>
        </div>
      )}
      {foods.length > 0 && <p className="muted mf-hint">タップで選択(複数可)。選んだ順に番号が付きます。</p>}
      {groups.map((g) => (
        <div key={g.key}>
          <h3>{g.title}</h3>
          {g.foods.map((f) => {
            const i = live.findIndex((p) => p.id === f.id);
            const p = i >= 0 ? live[i] : null;
            const it = p ? myFoodItem(f, p.n) : null;
            return (
              <div className={`mf-item${p ? ' is-picked' : ''}`} key={f.id}>
                <div className="mf-head">
                  <button className="mf-pick" aria-pressed={!!p} onClick={() => toggle(f.id)}>
                    <span className={`mf-num${p ? ' on' : ''}`} aria-hidden="true">{p ? i + 1 : ''}</span>
                    <span className="mf-body">{f.name}
                      <span className="muted">{f1(f.servingAmount)}{f.servingUnit} / {n0(f.caloriesKcal)}kcal P{f1(f.proteinG)} F{f1(f.fatG)} C{f1(f.carbsG)}</span>
                    </span>
                  </button>
                  <button className={`link tight fit mf-star${f.favorite ? ' on' : ''}`} aria-pressed={f.favorite === true}
                    aria-label={f.favorite ? 'お気に入りから外す' : 'お気に入りに追加'}
                    onClick={() => db.myFoods.update(f.id, { favorite: !f.favorite })}>{f.favorite ? '★' : '☆'}</button>
                  <button className="sub small fit" onClick={() => setEdit(f)}>編集</button>
                </div>
                {p && it && (
                  <div className="mf-qty">
                    <div className="row">
                      {QTY.map((q) => <button key={q} className={`small ${p.n === q ? '' : 'sub'}`} onClick={() => setN(f.id, q)}>{q}</button>)}
                      <QtyField value={p.n} onChange={(n) => setN(f.id, n)} />
                    </div>
                    <p className="muted">{f1(p.n)}回分 → {f1(it.amount)}{it.unit} / {n0(it.caloriesKcal)}kcal P{f1(it.proteinG)} F{f1(it.fatG)} C{f1(it.carbsG)}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {live.length > 0 && (
        <div className="row mf-footer">
          <button className="sub fit" onClick={() => setPicks([])}>解除</button>
          <button disabled={items.length === 0} onClick={() => onAdd(items)}>{items.length}件を追加(計 {n0(total.caloriesKcal)}kcal)</button>
        </div>
      )}
    </div>
  );
}

function MyFoodEditor({ initial, prefill, fromItem, onDone, onAiStarted }: {
  initial: MyFood | null; prefill?: { item: MealItem; unread: string[] }; fromItem?: MealItem; onDone: () => void; onAiStarted: () => void;
}) {
  const [category, setCategory] = useState<MyFood['category']>(initial?.category ?? 'food');
  const [scan, setScan] = useState(false);
  const scanned = prefill ?? null;
  if (scan) {
    return (
      <div>
        <h3>栄養成分表示を写真で読み取る</h3>
        <PhotoRunner notice="パッケージの栄養成分表示の部分を撮影してください。" kind="label" label="栄養成分表示を読み取り中" doneLabel="栄養成分表示の読み取りが完了しました" tab="meals"
          onCancel={() => setScan(false)} onStarted={() => { setScan(false); onDone(); onAiStarted(); }}
          run={(img) => analyzeLabel(db, img)} />
      </div>
    );
  }
  const item: MealItem = scanned ? scanned.item : fromItem ? { ...fromItem, source: 'manual' } : initial
    ? { ...blankItem(), name: initial.name, amount: initial.servingAmount, unit: initial.servingUnit, caloriesKcal: initial.caloriesKcal, proteinG: initial.proteinG, fatG: initial.fatG, carbsG: initial.carbsG, fiberG: initial.fiberG, saltG: initial.saltG }
    : { ...blankItem(), unit: 'g' };
  return (
    <div>
      <h3>{initial ? 'マイ食品を編集' : 'マイ食品を登録'}(量=1回分の量、栄養素はその量あたり)</h3>
      {fromItem && <p className="muted">履歴の内容をもとに登録します。名前や量は、修正してから保存できます。</p>}
      {!initial && !scanned && !fromItem && <button className="sub small" onClick={() => setScan(true)}><CameraIcon />栄養成分表示を写真で読み取る</button>}
      {scanned && <p className="warn">読み取り結果です。確認・修正して保存してください(保存するまで登録されません)。{scanned.unread.length > 0 && <> 読み取れませんでした: {scanned.unread.join('、')}(空欄または0です。手入力してください)</>}</p>}
      <label>カテゴリ</label>
      <select value={category} onChange={(e) => setCategory(e.target.value as MyFood['category'])}>
        <option value="food">食品</option><option value="supplement">プロテイン・サプリ</option>
      </select>
      <ItemForm key={scanned ? 'scanned' : 'init'} initial={item} submitLabel="保存" showRescale={false} onCancel={onDone}
        onSubmit={async (it) => {
          // 登録日時・お気に入りは、編集しても引き継ぐ
          const f: MyFood = { ...(initial ?? { createdAt: new Date().toISOString() }), id: initial?.id ?? newId(), name: it.name, category, servingAmount: it.amount, servingUnit: it.unit, caloriesKcal: it.caloriesKcal, proteinG: it.proteinG, fatG: it.fatG, carbsG: it.carbsG, fiberG: it.fiberG, saltG: it.saltG };
          await db.myFoods.put(f); onDone();
        }} />
      {initial && <button className="danger" style={{ width: '100%', marginTop: 8 }}
        onClick={async () => { if (confirm('削除しますか?')) { await db.myFoods.delete(initial.id); onDone(); } }}>削除</button>}
    </div>
  );
}

function HistoryPicker({ data, onPick, onAiStarted }: { data: AppData; onPick: (i: MealItem) => void; onAiStarted: () => void }) {
  const [q, setQ] = useState('');
  const [reg, setReg] = useState<MealItem | null>(null); // マイ食品として登録する履歴
  // 登録済み(名前・1回分の量・単位・カロリーが同じ)のマイ食品は、二重登録しない
  const registered = (it: MealItem) => data.myFoods.some((f) =>
    f.name === it.name && f.servingAmount === it.amount && f.servingUnit === it.unit && f.caloriesKcal === it.caloriesKcal);
  const list = useMemo(() => {
    const seen = new Set<string>();
    const out: MealItem[] = [];
    for (const m of [...data.meals].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))) {
      for (const it of m.items) {
        const key = `${it.name}|${it.amount}|${it.unit}|${it.caloriesKcal}`;
        if (seen.has(key)) continue;
        seen.add(key); out.push(it);
      }
    }
    return out.filter((i) => i.name.includes(q.trim())).slice(0, 50);
  }, [data.meals, q]);
  if (reg) return <MyFoodEditor initial={null} fromItem={reg} onAiStarted={onAiStarted} onDone={() => setReg(null)} />;
  return (
    <div>
      <input placeholder="食品名で検索" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.length === 0 && <p className="muted">該当する履歴がありません。</p>}
      {list.map((it, i) => (
        <div className="item" key={i} onClick={() => onPick({ ...it, source: 'history' })}>
          <div style={{ flex: 1 }}>{it.name}<div className="muted">{f1(it.amount)}{it.unit} / {Math.round(it.caloriesKcal)}kcal</div></div>
          {registered(it)
            ? <span className="muted">登録済み</span>
            : <button className="sub small fit" onClick={(e) => { e.stopPropagation(); setReg(it); }}>マイ食品へ</button>}
        </div>
      ))}
    </div>
  );
}
