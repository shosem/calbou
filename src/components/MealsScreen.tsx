import { useMemo, useState } from 'react';
import { db, newId } from '../db';
import type { Category, MealEntry, MealItem, MyFood } from '../types';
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
      {tab === 'my' && <MyFoodPicker foods={data.myFoods} onPick={(it) => onAdd([it])} onAiStarted={onAiStarted} />}
      {tab === 'history' && <HistoryPicker data={data} onPick={(it) => onAdd([it])} onAiStarted={onAiStarted} />}
    </div>
  );
}

function MyFoodPicker({ foods, onPick, onAiStarted }: { foods: MyFood[]; onPick: (i: MealItem) => void; onAiStarted: () => void }) {
  const [sel, setSel] = useState<MyFood | null>(null);
  const [n, setN] = useState(1);
  const [edit, setEdit] = useState<MyFood | 'new' | null>(null);

  if (edit) return <MyFoodEditor initial={edit === 'new' ? null : edit} onAiStarted={onAiStarted} onDone={() => setEdit(null)} />;
  if (sel) {
    const base: MealItem = { name: sel.name, amount: sel.servingAmount, unit: sel.servingUnit, caloriesKcal: sel.caloriesKcal, proteinG: sel.proteinG, fatG: sel.fatG, carbsG: sel.carbsG, fiberG: sel.fiberG, saltG: sel.saltG, source: 'my_food' };
    const it = { ...scaleItem(base, n), source: 'my_food' as const };
    return (
      <div>
        <h3>{sel.name}(1回分 {sel.servingAmount}{sel.servingUnit})</h3>
        <NumField label="何回分(人前・スクープ数など)" value={n} onChange={(v) => setN(v ?? 0)} />
        <div className="row" style={{ marginTop: 6 }}>
          {[0.5, 1, 1.5, 2, 3].map((q) => (
            <button key={q} className={`small ${n === q ? '' : 'sub'}`} onClick={() => setN(q)}>{q}</button>
          ))}
        </div>
        <p className="muted">→ {f1(it.amount)}{it.unit} / {it.caloriesKcal}kcal P{it.proteinG} F{it.fatG} C{it.carbsG}</p>
        <div className="row"><button className="sub" onClick={() => setSel(null)}>戻る</button><button disabled={n <= 0} onClick={() => onPick(it)}>追加</button></div>
      </div>
    );
  }
  return (
    <div>
      <button className="sub small" onClick={() => setEdit('new')}>＋マイ食品を登録</button>
      {foods.length === 0 && <p className="muted">マイ食品はまだありません。</p>}
      {(['food', 'supplement'] as const).map((cat) => {
        const list = foods.filter((f) => f.category === cat);
        if (!list.length) return null;
        return (
          <div key={cat}>
            <h3>{cat === 'food' ? '食品' : 'プロテイン・サプリ'}</h3>
            {list.map((f) => (
              <div className="item" key={f.id}>
                <div onClick={() => { setSel(f); setN(1); }} style={{ flex: 1 }}>{f.name}<div className="muted">{f.servingAmount}{f.servingUnit} / {f.caloriesKcal}kcal P{f.proteinG}</div></div>
                <button className="sub small fit" onClick={() => setEdit(f)}>編集</button>
              </div>
            ))}
          </div>
        );
      })}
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
          const f: MyFood = { id: initial?.id ?? newId(), name: it.name, category, servingAmount: it.amount, servingUnit: it.unit, caloriesKcal: it.caloriesKcal, proteinG: it.proteinG, fatG: it.fatG, carbsG: it.carbsG, fiberG: it.fiberG, saltG: it.saltG };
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
