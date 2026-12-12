import { describe, expect, it } from 'vitest';
import type { MyFood } from '../types';
import { DEFAULT_MYFOOD_VIEW, groupMyFoods, readMyFoodView, sortMyFoods } from './myFoods';

const food = (name: string, p: Partial<MyFood> = {}): MyFood => ({
  id: name, name, category: 'food', servingAmount: 100, servingUnit: 'g',
  caloriesKcal: 100, proteinG: 1, fatG: 1, carbsG: 1, fiberG: null, saltG: null, ...p,
});
const names = (fs: MyFood[]) => fs.map((f) => f.name);

describe('sortMyFoods', () => {
  const foods = [
    food('ささみ', { createdAt: '2026-12-02T00:00:00Z' }),
    food('あじ', { createdAt: '2026-12-03T00:00:00Z' }),
    food('ごはん'), // 登録日時なし(古いデータ)
    food('うどん', { createdAt: '2026-12-01T00:00:00Z' }),
  ];
  it('登録順(古い順)。登録日時のないものは最も古い扱い', () => {
    expect(names(sortMyFoods(foods, DEFAULT_MYFOOD_VIEW))).toEqual(['ごはん', 'うどん', 'ささみ', 'あじ']);
  });
  it('登録順(新しい順)', () => {
    expect(names(sortMyFoods(foods, { ...DEFAULT_MYFOOD_VIEW, desc: true }))).toEqual(['あじ', 'ささみ', 'うどん', 'ごはん']);
  });
  it('あいうえお順と、その逆', () => {
    expect(names(sortMyFoods(foods, { ...DEFAULT_MYFOOD_VIEW, sort: 'name' }))).toEqual(['あじ', 'うどん', 'ごはん', 'ささみ']);
    expect(names(sortMyFoods(foods, { ...DEFAULT_MYFOOD_VIEW, sort: 'name', desc: true }))).toEqual(['ささみ', 'ごはん', 'うどん', 'あじ']);
  });
  it('元の配列を変えない', () => {
    const before = names(foods);
    sortMyFoods(foods, { ...DEFAULT_MYFOOD_VIEW, sort: 'name' });
    expect(names(foods)).toEqual(before);
  });
});

describe('groupMyFoods', () => {
  const foods = [
    food('米', { createdAt: '1' }),
    food('ホエイ', { category: 'supplement', createdAt: '2' }),
    food('卵', { favorite: true, createdAt: '3' }),
  ];
  it('お気に入り→食品→プロテイン・サプリ。お気に入りは元のグループに出さない', () => {
    const g = groupMyFoods(foods, DEFAULT_MYFOOD_VIEW);
    expect(g.map((x) => [x.key, names(x.foods)])).toEqual([['favorite', ['卵']], ['food', ['米']], ['supplement', ['ホエイ']]]);
  });
  it('空のグループ(お気に入りなし)は返さない', () => {
    expect(groupMyFoods([foods[0]], DEFAULT_MYFOOD_VIEW).map((x) => x.key)).toEqual(['food']);
  });
});

describe('readMyFoodView', () => {
  it('不正な値・未設定は既定値にする', () => {
    expect(readMyFoodView(undefined)).toEqual(DEFAULT_MYFOOD_VIEW);
    expect(readMyFoodView({ sort: 'x', desc: 'yes' })).toEqual(DEFAULT_MYFOOD_VIEW);
    expect(readMyFoodView({ sort: 'name', desc: true })).toEqual({ sort: 'name', desc: true });
  });
});
