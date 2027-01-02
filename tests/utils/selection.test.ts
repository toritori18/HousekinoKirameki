import { describe, expect, it } from 'vitest';
import { actionKey, legalActions } from '@/engine';
import type { Action, PlayerState, TokenCounts } from '@/types/game';
import type { CardTarget } from '@/types/ui';
import {
  buyAction,
  clickAction,
  isSelectionComplete,
  reserveAction,
  reservesWithoutRainbow,
  selectionToAction,
  toggleGem,
} from '@/utils/selection';
import { bonusCards, card, makeState, player, tokens } from '@tests/engine/helpers';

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

describe('clickAction', () => {
  // 場と予約のカードは、どれも蒼玉3で買える
  const board: CardTarget = { kind: 'board', tier: 1, slot: 0 };
  const deck: CardTarget = { kind: 'deck', tier: 2 };
  const reserved: CardTarget = { kind: 'reserved', index: 0 };

  /**
   * 手番の席の持ち物を決めて、クリックしたときの手を調べる
   * @param target - クリックする対象
   * @param owner - 手番の席の持ち物
   * @param reserving - 予約するカードを選んでいる最中か
   * @returns すぐ行う手。選択するだけなら null
   */
  function click(target: CardTarget, owner: PlayerState, reserving = false): Action | null {
    const state = makeState({ players: [owner, player()] });
    const keys = new Set(legalActions(state).map(actionKey));
    const clicked =
      target.kind === 'board'
        ? state.board[target.tier - 1][target.slot]
        : target.kind === 'reserved'
          ? owner.reserved[target.index]
          : null;
    return clickAction({
      target,
      card: clicked,
      player: owner,
      reserving,
      isLegal: (action) => action !== null && keys.has(actionKey(action)),
    });
  }

  const buyBoard = { type: 'buy', source: 'board', tier: 1, slot: 0 };
  const rich = player({ tokens: tokens({ sapphire: 3 }) });

  it('虹石なしで買えるカードは、すぐ買う', () => {
    expect(click(board, rich)).toEqual(buyBoard);
    expect(click(board, player({ cards: bonusCards('sapphire', 3) }))).toEqual(buyBoard);
  });

  it('虹石が必要なカード、買えないカード、山札は選択だけする', () => {
    expect(click(board, player({ tokens: tokens({ sapphire: 2, rainbow: 1 }) }))).toBeNull();
    expect(click(board, player())).toBeNull();
    expect(click(deck, rich)).toBeNull();
  });

  it('虹石なしで買える予約カードはすぐ買うが、予約するカードを選んでいる最中は選択だけする', () => {
    const owner = player({ tokens: tokens({ sapphire: 3 }), reserved: [card('r')] });
    const buy = { type: 'buy', source: 'reserved', index: 0 };

    expect(click(reserved, owner)).toEqual(buy);
    expect(click(reserved, owner, true)).toBeNull();
  });

  it('予約するカードを選んでいる最中は、買えるカードでも場と山札を予約する', () => {
    expect(click(board, rich, true)).toEqual({ type: 'reserveBoard', tier: 1, slot: 0 });
    expect(click(deck, rich, true)).toEqual({ type: 'reserveDeck', tier: 2 });
  });

  it('予約が3枚のときは予約しない', () => {
    const full = player({ reserved: [card('r1'), card('r2'), card('r3')] });

    expect(click(board, full, true)).toBeNull();
    expect(click(deck, full, true)).toBeNull();
  });
});

describe('reservesWithoutRainbow', () => {
  it('予約できて、置き場に虹石が無いときだけ知らせる', () => {
    expect(reservesWithoutRainbow(true, 0)).toBe(true);
    expect(reservesWithoutRainbow(true, 1)).toBe(false);
    expect(reservesWithoutRainbow(false, 0)).toBe(false);
  });
});
