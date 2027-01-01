import { describe, expect, it } from 'vitest';
import { applyAction, bonusOf, legalActions, scoreOf } from '@/engine';
import type { Card, GameState, PlayerState } from '@/types/game';
import { bonusCards, card, gems, makeState, player, tokens } from '@tests/engine/helpers';

const target = card('target', { points: 1, cost: gems({ sapphire: 3, emerald: 1 }) });

/**
 * 1段目の先頭を target にして、席 0 の持ち物を決めた状態を作る
 * @param owner - 席 0 のプレイヤー
 * @param first - 場の先頭のカード
 * @returns 状態
 */
function stateWith(owner: PlayerState, first: Card = target): GameState {
  const state = makeState({ players: [owner, player()] });
  state.board[0][0] = first;
  return state;
}

const buyFirst = { type: 'buy', source: 'board', tier: 1, slot: 0 } as const;

describe('購入', () => {
  it('払ったトークンは置き場に戻り、場が補充される', () => {
    const state = stateWith(player({ tokens: tokens({ sapphire: 4, emerald: 1 }) }));
    const next = applyAction(state, buyFirst);

    expect(next.players[0].tokens).toEqual(tokens({ sapphire: 1 }));
    expect(next.supply.sapphire).toBe(state.supply.sapphire + 3);
    expect(next.supply.emerald).toBe(state.supply.emerald + 1);
    expect(next.players[0].cards).toEqual([target]);
    expect(next.board[0][0]?.id).toBe('d1-0');
    expect(next.log[0].boughtCardId).toBe('target');
    expect(next.log[0].payment).toEqual(tokens({ sapphire: 3, emerald: 1 }));
    expect(scoreOf(next.players[0])).toBe(1);
    expect(bonusOf(next.players[0]).ruby).toBe(1);
  });

  it('ボーナスの分だけ割り引く', () => {
    const owner = player({
      tokens: tokens({ sapphire: 2, emerald: 1 }),
      cards: bonusCards('sapphire', 2),
    });
    const next = applyAction(stateWith(owner), buyFirst);

    expect(next.players[0].tokens).toEqual(tokens({ sapphire: 1 }));
    expect(next.log[0].payment).toEqual(tokens({ sapphire: 1, emerald: 1 }));
  });

  it('足りない分だけ虹石で払う', () => {
    const owner = player({ tokens: tokens({ sapphire: 1, emerald: 1, rainbow: 3 }) });
    const next = applyAction(stateWith(owner), buyFirst);

    expect(next.players[0].tokens).toEqual(tokens({ rainbow: 1 }));
    expect(next.supply.rainbow).toBe(7);
    expect(next.log[0].payment).toEqual(tokens({ sapphire: 1, emerald: 1, rainbow: 2 }));
  });

  it('虹石を足しても足りなければ買えない', () => {
    const state = stateWith(player({ tokens: tokens({ sapphire: 1, rainbow: 2 }) }));

    expect(legalActions(state)).not.toContainEqual(buyFirst);
    expect(() => applyAction(state, buyFirst)).toThrow(Error);
  });

  it('ボーナスだけで買える。余ったボーナスの分は返らない', () => {
    const owner = player({
      tokens: tokens({ ruby: 2 }),
      cards: [...bonusCards('sapphire', 4), ...bonusCards('emerald', 1)],
    });
    const state = stateWith(owner);
    const next = applyAction(state, buyFirst);

    expect(next.players[0].tokens).toEqual(tokens({ ruby: 2 }));
    expect(next.supply).toEqual(state.supply);
    expect(next.players[0].cards).toHaveLength(6);
    expect(next.log[0].payment).toEqual(tokens());
  });

  it('予約したカードを買える。場は変わらない', () => {
    const owner = player({
      tokens: tokens({ sapphire: 3, emerald: 1 }),
      reserved: [card('other', { cost: gems({ amethyst: 7 }) }), target],
    });
    const state = makeState({ players: [owner, player()] });
    const next = applyAction(state, { type: 'buy', source: 'reserved', index: 1 });

    expect(next.players[0].reserved.map((c) => c.id)).toEqual(['other']);
    expect(next.players[0].cards).toEqual([target]);
    expect(next.board).toEqual(state.board);
    expect(next.log[0].boughtCardId).toBe('target');
  });

  it('購入以外の記録には支払いが入らない', () => {
    const next = applyAction(makeState(), { type: 'reserveDeck', tier: 1 });

    expect(next.log[0]).not.toHaveProperty('payment');
  });

  it('山札が尽きた段で買うと、その枠は null になる', () => {
    const owner = player({ tokens: tokens({ sapphire: 3, emerald: 1 }) });
    const state = { ...stateWith(owner), decks: [[], [], []] };

    expect(applyAction(state, buyFirst).board[0][0]).toBeNull();
  });
});
