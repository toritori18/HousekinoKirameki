import { describe, expect, it } from 'vitest';
import { COLORS } from '@/types/game';
import { costColors } from '@/utils/cost';
import { gems } from '@tests/engine/helpers';

describe('costColors', () => {
  it('必要な数が多い順に並べ、0 の色は含めない', () => {
    expect(costColors(gems({ ruby: 1, emerald: 5, jet: 3 }))).toEqual(['emerald', 'jet', 'ruby']);
    expect(costColors(gems())).toEqual([]);
  });

  it('同じ数の色は COLORS の順に並べる', () => {
    const cost = gems({ jet: 2, amethyst: 3, sapphire: 2, ruby: 2 });

    expect(costColors(cost)).toEqual(['amethyst', 'ruby', 'sapphire', 'jet']);
  });

  it('COLORS は書き換えない', () => {
    const before = [...COLORS];

    costColors(gems({ ruby: 1, jet: 5 }));

    expect(COLORS).toEqual(before);
  });
});
