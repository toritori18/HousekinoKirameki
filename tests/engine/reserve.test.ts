import { describe, expect, it } from 'vitest';
import { applyAction, legalActions } from '@/engine';
import { card, makeState, player, tokens } from '@tests/engine/helpers';

const threeReserved = player({ reserved: [card('r1'), card('r2'), card('r3')] });

describe('予約', () => {
  it('場から予約すると虹石を1つ取り、山札の一番上で補充する', () => {
    const next = applyAction(makeState(), { type: 'reserveBoard', tier: 2, slot: 1 });

    expect(next.players[0].reserved.map((c) => c.id)).toEqual(['b2-1']);
    expect(next.players[0].tokens.rainbow).toBe(1);
    expect(next.supply.rainbow).toBe(4);
    expect(next.board[1][1]?.id).toBe('d2-0');
    expect(next.decks[1].map((c) => c.id)).toEqual(['d2-1']);
  });

  it('山札の一番上を予約できる。場は変わらない', () => {
    const state = makeState();
    const next = applyAction(state, { type: 'reserveDeck', tier: 3 });

    expect(next.players[0].reserved.map((c) => c.id)).toEqual(['d3-0']);
    expect(next.board).toEqual(state.board);
    expect(next.decks[2]).toHaveLength(1);
    expect(next.log[0]).toEqual({ player: 0, action: { type: 'reserveDeck', tier: 3 } });
  });

  it('予約は3枚まで', () => {
    const state = makeState({ players: [threeReserved, player()] });
    const types = legalActions(state).map((a) => a.type);

    expect(types).not.toContain('reserveBoard');
    expect(types).not.toContain('reserveDeck');
    expect(() => applyAction(state, { type: 'reserveDeck', tier: 1 })).toThrow(Error);
  });

  it('山札が空の段の山札からは予約できない', () => {
    const state = makeState({ decks: [[], [card('d2', { tier: 2 })], []] });

    expect(legalActions(state).filter((a) => a.type === 'reserveDeck')).toEqual([
      { type: 'reserveDeck', tier: 2 },
    ]);
    expect(() => applyAction(state, { type: 'reserveDeck', tier: 1 })).toThrow(Error);
  });

  it('虹石が無くても予約できる', () => {
    const state = makeState({ supply: tokens({ ruby: 4 }) });
    const next = applyAction(state, { type: 'reserveBoard', tier: 1, slot: 0 });

    expect(next.players[0].reserved).toHaveLength(1);
    expect(next.players[0].tokens.rainbow).toBe(0);
    expect(next.supply.rainbow).toBe(0);
  });

  it('山札が尽きた枠は null になり、そこは予約できない', () => {
    const state = makeState({ decks: [[], [], []] });
    let next = applyAction(state, { type: 'reserveBoard', tier: 1, slot: 2 });

    expect(next.board[0][2]).toBeNull();
    expect(next.board[0]).toHaveLength(4);

    next = { ...next, currentPlayer: 0 };
    expect(() => applyAction(next, { type: 'reserveBoard', tier: 1, slot: 2 })).toThrow(Error);
  });
});
