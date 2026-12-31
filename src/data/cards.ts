// 仮データ。PR 3 で独自データに置き換える
// 枚数は requirements.md の 4章に合わせ、コストと点数の割り振り方は仮のもの（出典なし）
import { COLORS, type Card, type Color, type GemCounts, type Tier } from '@/types/game';

/** 段ごとの生成条件 */
interface TierSpec {
  tier: Tier;
  perColor: number;
  minCost: number;
  maxCost: number;
  minPoints: number;
  maxPoints: number;
  /** コストを割り振る色の数 */
  spread: number;
}

/**
 * 段ごとの生成条件の値。コストの合計と点数は、番号に応じて最小値から最大値までを順に使う。
 * 3段目は1色4枚なので、コストの合計は 7〜10 までになる
 */
const TIER_SPECS: readonly TierSpec[] = [
  { tier: 1, perColor: 8, minCost: 3, maxCost: 5, minPoints: 0, maxPoints: 1, spread: 3 },
  { tier: 2, perColor: 6, minCost: 5, maxCost: 8, minPoints: 1, maxPoints: 3, spread: 3 },
  { tier: 3, perColor: 4, minCost: 7, maxCost: 14, minPoints: 3, maxPoints: 5, spread: 4 },
];

/**
 * 仮のカードを1枚作る。色をずらすだけなので、5色の点数とコストの合計はそろう
 * @param spec - 段の生成条件
 * @param color - カードの色
 * @param index - 同じ段・同じ色の中の番号（0 始まり）
 * @returns カード
 */
function makeCard(spec: TierSpec, color: Color, index: number): Card {
  const cost: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, topaz: 0, amethyst: 0 };
  const total = spec.minCost + (index % (spec.maxCost - spec.minCost + 1));
  // 自分以外の色に、コストを1つずつ順に割り振る
  for (let unit = 0; unit < total; unit++) {
    const offset = 1 + ((index + (unit % spec.spread)) % (COLORS.length - 1));
    cost[COLORS[(COLORS.indexOf(color) + offset) % COLORS.length]] += 1;
  }
  return {
    id: `t${spec.tier}-${color}-${index + 1}`,
    tier: spec.tier,
    color,
    points: spec.minPoints + (index % (spec.maxPoints - spec.minPoints + 1)),
    cost,
  };
}

/** カードの一覧（仮） */
export const CARDS: readonly Card[] = TIER_SPECS.flatMap((spec) =>
  COLORS.flatMap((color) =>
    Array.from({ length: spec.perColor }, (_, index) => makeCard(spec, color, index))
  )
);
