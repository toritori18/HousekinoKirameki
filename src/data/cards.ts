// 本プロジェクト独自のデータ。値の決め方は出典なし（requirements.md 4章の条件に従う）
import { COLORS, type Card, type Color, type GemCounts, type Tier } from '@/types/game';

/**
 * コストの形。cost は COLORS の並びで、カードの色から 0〜4 個先の色の順に個数を書く。
 * 先頭はカード自身の色。5番目の色の次は先頭の色に戻る
 */
interface CostShape {
  points: number;
  cost: readonly [number, number, number, number, number];
}

/**
 * 段ごとのコストの形。同じ形を5色すべてに当てはめるので、
 * 色ごとの枚数・点数の合計・コストの合計がそろう
 */
const SHAPES: Readonly<Record<Tier, readonly CostShape[]>> = {
  // 序盤に買うカード。自分の色はほぼ使わない
  1: [
    { points: 0, cost: [0, 2, 0, 1, 0] }, // 最安。1色を少し厚くする
    { points: 0, cost: [0, 0, 1, 0, 2] }, // 最安。上の形と違う色を使う
    { points: 0, cost: [0, 1, 1, 0, 1] }, // 最安。3色を1個ずつで集めやすい
    { points: 0, cost: [0, 0, 2, 2, 0] }, // 2色を同じ数ずつ
    { points: 0, cost: [0, 1, 0, 2, 1] }, // 3色に散らす
    { points: 0, cost: [0, 3, 0, 0, 1] }, // 1色に寄せる
    { points: 0, cost: [1, 0, 2, 0, 2] }, // 重め。自分の色のボーナスも生きる
    { points: 1, cost: [0, 0, 0, 4, 1] }, // 重く偏る代わりに1点
  ],
  // 中盤のカード。点数が高いほど重く、偏らせる
  2: [
    { points: 1, cost: [0, 2, 2, 1, 0] }, // 3色に広く、買いやすい
    { points: 1, cost: [2, 0, 0, 2, 2] }, // 自分の色を重ねて伸ばす
    { points: 2, cost: [0, 3, 0, 0, 3] }, // 2色を同じ数ずつ
    { points: 2, cost: [0, 0, 4, 1, 2] }, // 主となる1色を決める
    { points: 3, cost: [1, 0, 0, 6, 0] }, // ほぼ1色に集中する
    { points: 3, cost: [0, 5, 0, 3, 0] }, // 最も重い2色
  ],
  // 終盤のカード。ボーナスをためてから買う
  3: [
    { points: 3, cost: [0, 2, 2, 2, 2] }, // 自分以外の4色を広く持っていれば買える
    { points: 4, cost: [0, 0, 5, 0, 4] }, // 2色を深くためる
    { points: 4, cost: [3, 0, 3, 4, 0] }, // 3色を広く浅く集める
    { points: 5, cost: [3, 0, 0, 7, 0] }, // 1色を特に深く集める、最も高得点の大物
  ],
};

/**
 * コストの形を1色に当てはめてカードを作る
 * @param tier - 段
 * @param color - カードの色
 * @param shape - コストの形
 * @param index - 段の中の形の番号（0 始まり）
 * @returns カード
 */
function makeCard(tier: Tier, color: Color, shape: CostShape, index: number): Card {
  const cost: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, jet: 0 };
  // カードの色を起点に、形の個数を色へ順に割り当てる
  shape.cost.forEach((amount, offset) => {
    cost[COLORS[(COLORS.indexOf(color) + offset) % COLORS.length]] = amount;
  });
  return { id: `t${tier}-${color}-${index + 1}`, tier, color, points: shape.points, cost };
}

/** カードの一覧 */
// 段 → 色 → 形の順に展開し、すべての形を5色ぶん作る
export const CARDS: readonly Card[] = ([1, 2, 3] as const).flatMap((tier) =>
  COLORS.flatMap((color) => SHAPES[tier].map((shape, index) => makeCard(tier, color, shape, index)))
);
