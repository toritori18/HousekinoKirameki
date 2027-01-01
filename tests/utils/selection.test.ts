import { describe, expect, it } from 'vitest';
import { actionKey, legalActions } from '@/engine';
import type { Action, TokenCounts } from '@/types/game';
import {
  buyAction,
  isSelectionComplete,
  reserveAction,
  selectionToAction,
  toggleGem,
} from '@/utils/selection';
import { makeState, tokens } from '@tests/engine/helpers';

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

/**
 * 置き場がその状態のときの、エンジンの合法手で判定する関数を作る
 * @param supply - 宝石置き場（指定しない色は 0）
 * @returns 手が合法かを調べる関数
 */
function legalWith(supply: Partial<TokenCounts>): (action: Action | null) => boolean {
  const keys = new Set(legalActions(makeState({ supply: tokens(supply) })).map(actionKey));
  return (action) => action !== null && keys.has(actionKey(action));
}

describe('isSelectionComplete', () => {
  it('置き場に3色あれば、違う色3つか同じ色2つで完成する', () => {
    const isLegal = legalWith({ ruby: 4, sapphire: 4, emerald: 4 });
    expect(isSelectionComplete([], isLegal)).toBe(false);
    expect(isSelectionComplete(['ruby'], isLegal)).toBe(false);
    expect(isSelectionComplete(['ruby', 'sapphire'], isLegal)).toBe(false);
    expect(isSelectionComplete(['emerald', 'ruby', 'sapphire'], isLegal)).toBe(true);
    expect(isSelectionComplete(['ruby', 'ruby'], isLegal)).toBe(true);
  });

  it('置き場が2色だけなら、1色では「取る」で確定でき、2色を選んだ時点で完成する', () => {
    const isLegal = legalWith({ ruby: 1, sapphire: 1 });
    expect(isLegal(selectionToAction(['ruby']))).toBe(true);
    expect(isSelectionComplete(['ruby'], isLegal)).toBe(false);
    expect(isSelectionComplete(['sapphire', 'ruby'], isLegal)).toBe(true);
  });

  it('置き場が1色だけで2つ取れるときは、1つでは「取る」で確定でき、2つで完成する', () => {
    const isLegal = legalWith({ ruby: 4 });
    expect(isLegal(selectionToAction(['ruby']))).toBe(true);
    expect(isSelectionComplete(['ruby'], isLegal)).toBe(false);
    expect(isSelectionComplete(['ruby', 'ruby'], isLegal)).toBe(true);
  });

  it('置き場が1色だけで2つ取れないときは、1つで完成する', () => {
    expect(isSelectionComplete(['ruby'], legalWith({ ruby: 1 }))).toBe(true);
  });
});

describe('buyAction・reserveAction', () => {
  it('山札は買えず、予約中のカードは予約できない', () => {
    expect(buyAction({ kind: 'deck', tier: 1 })).toBeNull();
    expect(reserveAction({ kind: 'reserved', index: 0 })).toBeNull();
    expect(reserveAction({ kind: 'deck', tier: 2 })).toEqual({ type: 'reserveDeck', tier: 2 });
  });
});
