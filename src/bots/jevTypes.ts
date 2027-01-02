import { createRng } from '@/engine/rng';

/** jev の CPU の好み */
export const JEV_PREFERENCES = ['points', 'patron', 'disrupt'] as const;

/** jev の CPU の好み */
export type JevPreference = (typeof JEV_PREFERENCES)[number];

/** jev の評価値。サーバーが検査して返す */
export interface JevJudgment {
  /** 今は点を取りに行く局面である確率（0〜1） */
  phase: number;
  /** カード ID ごとの、今ねらう価値（0〜3） */
  fits: Readonly<Record<string, number>>;
}

/** fit の段階の最大値（段階は 0〜3） */
export const JEV_FIT_MAX = 3;

/** 好みの割り当てに使う乱数のシードを、対局と CPU の手の乱数からずらす定数（任意の値。出典なし） */
const JEV_PREFERENCE_SEED_MASK = 0x2c1b3a6d;

/**
 * 対局のシードと席の番号から好みを決める。席ごとに独立に選ぶので、同じ対局で重なることもある
 * @param seed - 対局のシード
 * @param seat - CPU の席の番号（1〜3）
 * @returns 好み
 */
export function jevPreferenceOf(seed: number, seat: number): JevPreference {
  const rng = createRng(seed ^ JEV_PREFERENCE_SEED_MASK);
  // 席の番号の順に乱数を引き、その席の分を使う
  let index = rng.int(JEV_PREFERENCES.length);
  for (let i = 1; i < seat; i++) {
    index = rng.int(JEV_PREFERENCES.length);
  }
  return JEV_PREFERENCES[index];
}
