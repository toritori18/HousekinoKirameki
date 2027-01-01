/** jev の CPU の好み。席 1〜3 にこの順で割り当てる */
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

/**
 * 席の番号から好みを決める
 * @param seat - CPU の席の番号（1 始まり）
 * @returns 好み
 */
export function jevPreferenceOf(seat: number): JevPreference {
  return JEV_PREFERENCES[(seat - 1) % JEV_PREFERENCES.length];
}
