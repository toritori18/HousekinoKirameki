import { describe, expect, it } from 'vitest';
import { CARDS } from '@/data/cards';
import { COLORS } from '@/types/game';

describe('カードのデータ', () => {
  it.each([
    { tier: 1, count: 40, cost: [3, 5], points: [0, 1] },
    { tier: 2, count: 30, cost: [5, 8], points: [1, 3] },
    { tier: 3, count: 20, cost: [7, 14], points: [3, 5] },
  ])(
    '$tier段目は $count 枚で色ごとに同数、コストと点数は範囲内',
    ({ tier, count, cost, points }) => {
      const cards = CARDS.filter((c) => c.tier === tier);

      expect(cards).toHaveLength(count);
      // 色ごとの枚数がそろう
      for (const color of COLORS) {
        expect(cards.filter((c) => c.color === color)).toHaveLength(count / 5);
      }
      // 1枚ずつ範囲を確かめる
      for (const c of cards) {
        const total = COLORS.reduce((sum, color) => sum + c.cost[color], 0);
        expect(total).toBeGreaterThanOrEqual(cost[0]);
        expect(total).toBeLessThanOrEqual(cost[1]);
        expect(c.points).toBeGreaterThanOrEqual(points[0]);
        expect(c.points).toBeLessThanOrEqual(points[1]);
      }
    }
  );

  it('全部で90枚あり、ID が重複しない', () => {
    expect(CARDS).toHaveLength(90);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(90);
  });
});
