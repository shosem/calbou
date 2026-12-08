import type { BodyComposition } from '../types';

/**
 * 筋肉量の表示規則(最新カード・履歴・グラフで共通)。
 * 骨格筋量があればそちらを使い、なければ筋肉量を使う。どちらを使ったかはラベルに出す。
 */
export function muscleOf(b: BodyComposition): { v: number; kind: 'skeletal' | 'total' } | null {
  if (b.skeletalMuscleKg != null) return { v: b.skeletalMuscleKg, kind: 'skeletal' };
  if (b.muscleKg != null) return { v: b.muscleKg, kind: 'total' };
  return null;
}

export const muscleLabel = (b: BodyComposition): string => (muscleOf(b)?.kind === 'skeletal' ? '骨格筋量' : '筋肉量');
