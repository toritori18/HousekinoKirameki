import { describe, expect, it } from 'vitest';
import { COLORS, type Card } from '@/types/game';
import { groupCardsByColor } from '@/utils/acquired';
import { card } from '@tests/engine/helpers';

/**
 * 1色分のカードの ID を取り出す
 * @param cards - 取得カード
 * @param color - 取り出す色
 * @returns 並び順の ID
 */
function idsOf(cards: readonly Card[], color: Card['color']): string[] {
  return groupCardsByColor(cards)
    .filter((group) => group.color === color)
    .flatMap((group) => group.cards.map((item) => item.id));
}

describe('groupCardsByColor', () => {
  it('カードが無くても、5色を COLORS の順に返す', () => {
    expect(groupCardsByColor([])).toEqual(COLORS.map((color) => ({ color, cards: [] })));
  });

  it('色ごとに分ける', () => {
    const cards = [card('a', { color: 'jet' }), card('b'), card('c', { color: 'jet' })];

    expect(idsOf(cards, 'ruby')).toEqual(['b']);
    expect(idsOf(cards, 'jet')).toEqual(['a', 'c']);
    expect(idsOf(cards, 'sapphire')).toEqual([]);
  });

  it('点数の高い順に並べる（段より点数を優先する）', () => {
    const cards = [
      card('a', { points: 1, tier: 3 }),
      card('b', { points: 4, tier: 2 }),
      card('c', { points: 0, tier: 1 }),
    ];

    expect(idsOf(cards, 'ruby')).toEqual(['b', 'a', 'c']);
  });

  it('同点は段の高い順、段も同じなら ID 順に並べる', () => {
    const cards = [
      card('d', { points: 2, tier: 2 }),
      card('c', { points: 2, tier: 3 }),
      card('b', { points: 2, tier: 2 }),
    ];

    expect(idsOf(cards, 'ruby')).toEqual(['c', 'b', 'd']);
  });

  it('渡した配列は書き換えない', () => {
    const cards = [card('b'), card('a')];

    groupCardsByColor(cards);

    expect(cards.map((item) => item.id)).toEqual(['b', 'a']);
  });
});
