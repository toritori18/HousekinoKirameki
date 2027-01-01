import { COLORS, type Color, type GemCounts } from '@/types/game';

/**
 * コストに含まれる色を、必要な数が多い順に並べる。同じ数なら COLORS の順
 * @param cost - 色ごとのコスト
 * @returns 必要な数が 1 以上の色の一覧
 */
export function costColors(cost: GemCounts): Color[] {
  // filter が複製を作るので、sort は COLORS を書き換えない
  return COLORS.filter((color) => cost[color] > 0).sort((a, b) => cost[b] - cost[a]);
}
