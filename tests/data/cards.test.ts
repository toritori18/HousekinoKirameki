import { describe, expect, it } from 'vitest';
import { CARDS } from '@/data/cards';
import { COLORS, type Card } from '@/types/game';

/**
 * コストの合計
 * @param card - カード
 * @returns 合計
 */
function totalCost(card: Card): number {
  return COLORS.reduce((sum, color) => sum + card.cost[color], 0);
}

describe('カードのデータ', () => {
  describe.each([
    { tier: 1, count: 40, cost: [3, 5], points: [0, 1] },
    { tier: 2, count: 30, cost: [5, 8], points: [1, 3] },
    { tier: 3, count: 20, cost: [7, 14], points: [3, 5] },
  ])('$tier段目', ({ tier, count, cost, points }) => {
    const cards = CARDS.filter((c) => c.tier === tier);
    const byColor = COLORS.map((color) => cards.filter((c) => c.color === color));

    it(`${count}枚で、色ごとに同数`, () => {
      expect(cards).toHaveLength(count);
      expect(byColor.map((group) => group.length)).toEqual(COLORS.map(() => count / 5));
    });

    it('コストの合計と点数が範囲内', () => {
      // 1枚ずつ範囲を確かめる
      for (const c of cards) {
        expect(totalCost(c)).toBeGreaterThanOrEqual(cost[0]);
        expect(totalCost(c)).toBeLessThanOrEqual(cost[1]);
        expect(c.points).toBeGreaterThanOrEqual(points[0]);
        expect(c.points).toBeLessThanOrEqual(points[1]);
      }
    });

    it('色ごとの点数の合計とコストの合計がそろっている', () => {
      const pointSums = byColor.map((group) => group.reduce((sum, c) => sum + c.points, 0));
      const costSums = byColor.map((group) => group.reduce((sum, c) => sum + totalCost(c), 0));

      expect(new Set(pointSums).size).toBe(1);
      expect(new Set(costSums).size).toBe(1);
    });

    it('各宝石色が要求される総量がそろっている', () => {
      const demands = COLORS.map((color) => cards.reduce((sum, c) => sum + c.cost[color], 0));

      expect(new Set(demands).size).toBe(1);
    });
  });

  it('3段目のコストの合計の平均は 10.75', () => {
    const totals = CARDS.filter((c) => c.tier === 3).map(totalCost);

    expect(totals.reduce((sum, n) => sum + n, 0) / totals.length).toBe(10.75);
  });

  it('コストの各値は 0 以上の整数', () => {
    const amounts = CARDS.flatMap((c) => COLORS.map((color) => c.cost[color]));

    expect(amounts.every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
  });

  it('ID は t{段}-{色}-{番号} の形で、段と色がカードの値と一致する', () => {
    // 1枚ずつ ID の中身を確かめる
    for (const c of CARDS) {
      expect(c.id).toMatch(new RegExp(`^t${c.tier}-${c.color}-[1-9]\\d*$`));
    }
  });

  it('全部で90枚あり、ID が重複しない', () => {
    expect(CARDS).toHaveLength(90);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(90);
  });
});
