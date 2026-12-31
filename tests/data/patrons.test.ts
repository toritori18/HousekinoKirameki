import { describe, expect, it } from 'vitest';
import { PATRON_LOOKS } from '@/data/patronPortraits';
import { PATRONS } from '@/data/patrons';
import { COLORS } from '@/types/game';

describe('パトロンのデータ', () => {
  it('10枚あり、ID が重複しない', () => {
    expect(PATRONS).toHaveLength(10);
    expect(new Set(PATRONS.map((p) => p.id)).size).toBe(10);
  });

  it('条件は「2色 × 4」か「3色 × 3」で、点数は3点', () => {
    // 1枚ずつ条件の形を確かめる
    for (const p of PATRONS) {
      const amounts = COLORS.map((color) => p.requirement[color]).filter((n) => n !== 0);

      expect([
        [4, 4],
        [3, 3, 3],
      ]).toContainEqual(amounts);
      expect(p.points).toBe(3);
    }
  });

  it.each([
    { colorCount: 2, amount: 4, appearances: 2 },
    { colorCount: 3, amount: 3, appearances: 3 },
  ])(
    '$colorCount色 × $amount は5枚で、各色が$appearances回登場する',
    ({ colorCount, amount, appearances }) => {
      const group = PATRONS.filter(
        (p) => COLORS.filter((color) => p.requirement[color] === amount).length === colorCount
      );

      expect(group).toHaveLength(5);
      // 色ごとに、この形の条件に登場する回数を確かめる
      for (const color of COLORS) {
        expect(group.filter((p) => p.requirement[color] > 0)).toHaveLength(appearances);
      }
    }
  );

  it('ID は p- に続けて、条件の色を COLORS の順に並べた形', () => {
    // 1枚ずつ ID を条件から組み立てて比べる
    for (const p of PATRONS) {
      const colors = COLORS.filter((color) => p.requirement[color] > 0);

      expect(p.id).toBe(`p-${colors.join('-')}`);
    }
  });

  it('すべてのパトロンに、ほかと違うイラストがある', () => {
    expect(Object.keys(PATRON_LOOKS).sort()).toEqual(PATRONS.map((p) => p.id).sort());

    const looks = Object.values(PATRON_LOOKS).map((look) => JSON.stringify(look));

    expect(new Set(looks).size).toBe(PATRONS.length);
  });

  it('同じ条件のパトロンが無い', () => {
    const keys = PATRONS.map((p) => COLORS.map((color) => p.requirement[color]).join(','));

    expect(new Set(keys).size).toBe(PATRONS.length);
  });
});
