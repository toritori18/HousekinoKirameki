// 仮データ。PR 3 で独自データに置き換える
// 枚数は requirements.md の 4章に合わせ、条件（色と必要なボーナス）と点数の決め方は仮のもの（出典なし）
import { COLORS, type GemCounts, type Patron } from '@/types/game';

/** パトロンの点数 */
const PATRON_POINTS = 3;

/**
 * 連続する色を条件にした仮のパトロンを作る
 * @param start - 最初の色の番号
 * @param colorCount - 条件にする色の数
 * @param amount - 1色あたりの必要なボーナス
 * @returns パトロン
 */
function makePatron(start: number, colorCount: number, amount: number): Patron {
  const requirement: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, topaz: 0, amethyst: 0 };
  // 開始位置から順に、必要な色を埋める
  for (let i = 0; i < colorCount; i++) {
    requirement[COLORS[(start + i) % COLORS.length]] = amount;
  }
  return { id: `p${colorCount}-${start + 1}`, points: PATRON_POINTS, requirement };
}

/** パトロンの一覧（仮）。2色×4 と 3色×3 を5枚ずつ */
export const PATRONS: readonly Patron[] = [
  ...COLORS.map((_, start) => makePatron(start, 2, 4)),
  ...COLORS.map((_, start) => makePatron(start, 3, 3)),
];
