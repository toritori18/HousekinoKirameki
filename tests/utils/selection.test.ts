import { describe, expect, it } from 'vitest';
import { buyAction, reserveAction, selectionToAction, toggleGem } from '@/utils/selection';

describe('toggleGem', () => {
  it('1色だけの選択で2つ取れるときは、もう一度押すと2つになり、さらに押すと解除される', () => {
    expect(toggleGem([], 'ruby', true)).toEqual(['ruby']);
    expect(toggleGem(['ruby'], 'ruby', true)).toEqual(['ruby', 'ruby']);
    expect(toggleGem(['ruby', 'ruby'], 'ruby', true)).toEqual([]);
  });

  it('2つ取れないときは、もう一度押すと解除される', () => {
    expect(toggleGem(['ruby'], 'ruby', false)).toEqual([]);
    expect(toggleGem(['ruby', 'amethyst'], 'ruby', true)).toEqual(['amethyst']);
  });
});

describe('toggleGem の上限', () => {
  it('手にならない選び方になる色は足さない', () => {
    expect(toggleGem(['ruby', 'amethyst', 'emerald'], 'sapphire', true)).toEqual([
      'ruby',
      'amethyst',
      'emerald',
    ]);
    expect(toggleGem(['ruby', 'ruby'], 'amethyst', true)).toEqual(['ruby', 'ruby']);
  });
});

describe('selectionToAction', () => {
  it('選び方に応じた手を返す', () => {
    expect(selectionToAction([])).toBeNull();
    expect(selectionToAction(['ruby', 'ruby'])).toEqual({ type: 'takeSame', color: 'ruby' });
    expect(selectionToAction(['ruby', 'amethyst'])).toEqual({
      type: 'takeDifferent',
      colors: ['ruby', 'amethyst'],
    });
    expect(selectionToAction(['ruby', 'amethyst', 'emerald', 'sapphire'])).toBeNull();
  });
});

describe('buyAction・reserveAction', () => {
  it('山札は買えず、予約中のカードは予約できない', () => {
    expect(buyAction({ kind: 'deck', tier: 1 })).toBeNull();
    expect(reserveAction({ kind: 'reserved', index: 0 })).toBeNull();
    expect(reserveAction({ kind: 'deck', tier: 2 })).toEqual({ type: 'reserveDeck', tier: 2 });
  });
});
