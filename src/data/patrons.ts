// 本プロジェクト独自のデータ。値の決め方は出典なし（requirements.md 4章の条件に従う）
import { COLORS, type GemCounts, type Patron } from '@/types/game';

/** パトロンの点数 */
const PATRON_POINTS = 3;

/**
 * パトロンを作る。ID は条件の色を COLORS の順に並べて作る
 * @param counts - 条件にする色と必要なボーナス
 * @returns パトロン
 */
function patron(counts: Partial<GemCounts>): Patron {
  const requirement = { ruby: 0, sapphire: 0, emerald: 0, topaz: 0, amethyst: 0, ...counts };
  const id = ['p', ...COLORS.filter((color) => requirement[color] > 0)].join('-');
  return { id, points: PATRON_POINTS, requirement };
}

/** パトロンの一覧。各色は 2色の条件に2回、3色の条件に3回登場する */
export const PATRONS: readonly Patron[] = [
  // 2色 × 4。COLORS の並びで1つ飛ばしの2色
  patron({ ruby: 4, emerald: 4 }),
  patron({ sapphire: 4, topaz: 4 }),
  patron({ emerald: 4, amethyst: 4 }),
  patron({ topaz: 4, ruby: 4 }),
  patron({ amethyst: 4, sapphire: 4 }),
  // 3色 × 3。COLORS の並びで隣り合う3色
  patron({ ruby: 3, sapphire: 3, emerald: 3 }),
  patron({ sapphire: 3, emerald: 3, topaz: 3 }),
  patron({ emerald: 3, topaz: 3, amethyst: 3 }),
  patron({ topaz: 3, amethyst: 3, ruby: 3 }),
  patron({ amethyst: 3, ruby: 3, sapphire: 3 }),
];
