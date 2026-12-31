import type { Ranking } from '@/types/game';

/**
 * ほかに同じ点数のプレイヤーがいるかを調べる（終了画面で、買ったカードの枚数も出すかの判定）
 * @param ranking - 全員の順位
 * @param entry - 調べるプレイヤー
 * @returns 同点のプレイヤーがいれば true
 */
export function hasSameScore(ranking: readonly Ranking[], entry: Ranking): boolean {
  return ranking.some((other) => other.player !== entry.player && other.score === entry.score);
}
