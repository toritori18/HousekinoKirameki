import { createRng } from '@/engine/rng';

/** jev の CPU の好み */
export const JEV_PREFERENCES = ['points', 'patron', 'disrupt'] as const;

/** jev の CPU の好み */
export type JevPreference = (typeof JEV_PREFERENCES)[number];

/** jev の評価値。サーバーが検査して返す */
export interface JevJudgment {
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

/** 先読みの乱数のシードを、対局と CPU の手の乱数からずらす定数（任意の値。出典なし） */
const LOOKAHEAD_SEED_MASK = 0x6a09e667;

/** 手番の数を32ビット全体に散らすために掛ける奇数（任意の値。出典なし） */
const LOOKAHEAD_SEED_MULTIPLIER = 2654435761;

/**
 * 対局のシードと手番の数から、先読みの乱数のシードを作る。
 * 小さい値が続くシードは乱数の最初の出力が偏るので、手番の数を散らしてから混ぜる
 * @param seed - 対局のシード
 * @param turnCount - 終わった手番の数
 * @returns 32ビット符号なし整数
 */
export function lookaheadSeedOf(seed: number, turnCount: number): number {
  return (seed ^ LOOKAHEAD_SEED_MASK ^ Math.imul(turnCount + 1, LOOKAHEAD_SEED_MULTIPLIER)) >>> 0;
}
