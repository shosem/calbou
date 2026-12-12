import type { MyFood, MyFoodView } from '../types';

export const DEFAULT_MYFOOD_VIEW: MyFoodView = { sort: 'created', desc: false };

/** 保存値(インポートしたデータを含む)を信頼せず、既定値で補う */
export function readMyFoodView(v: unknown): MyFoodView {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof MyFoodView, unknown>>;
  return {
    sort: o.sort === 'name' ? 'name' : 'created',
    desc: o.desc === true,
  };
}

// 漢字は読みでは並ばない(端末の日本語照合順。かな・カタカナは五十音順)
const collator = new Intl.Collator('ja');
const byName = (a: MyFood, b: MyFood) => collator.compare(a.name, b.name);
/** 登録日時のない古いデータは '' として、いちばん古い扱いにする */
const created = (f: MyFood) => (typeof f.createdAt === 'string' ? f.createdAt : '');

export function sortMyFoods(foods: MyFood[], view: MyFoodView): MyFood[] {
  const dir = view.desc ? -1 : 1;
  return [...foods].sort((a, b) => view.sort === 'name'
    ? dir * byName(a, b)
    : dir * created(a).localeCompare(created(b)) || byName(a, b));
}

export type MyFoodGroupKey = 'favorite' | 'food' | 'supplement';
export interface MyFoodGroup { key: MyFoodGroupKey; title: string; foods: MyFood[] }

/** お気に入り → 食品 → プロテイン・サプリ の順。空のグループは返さない */
export function groupMyFoods(foods: MyFood[], view: MyFoodView): MyFoodGroup[] {
  const sorted = sortMyFoods(foods, view);
  const fav = (f: MyFood) => f.favorite === true;
  const cats: MyFood['category'][] = ['food', 'supplement'];
  const groups: MyFoodGroup[] = [
    { key: 'favorite', title: 'お気に入り', foods: sorted.filter(fav) },
    ...cats.map((c) => ({
      key: c, title: c === 'food' ? '食品' : 'プロテイン・サプリ',
      foods: sorted.filter((f) => !fav(f) && f.category === c),
    })),
  ];
  return groups.filter((g) => g.foods.length > 0);
}
