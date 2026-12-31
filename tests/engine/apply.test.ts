import { describe, expect, it } from 'vitest';
import { applyAction, createGame, createRng, legalActions } from '@/engine';
import { TOKEN_TYPES } from '@/engine/constants';
import type { Action, GameState } from '@/types/game';
import { card, makeState, player, tokens } from '@tests/engine/helpers';

describe('applyAction', () => {
  it.each<Action>([
    { type: 'takeDifferent', colors: ['ruby', 'sapphire', 'emerald'] },
    { type: 'takeSame', color: 'ruby' },
    { type: 'reserveBoard', tier: 1, slot: 0 },
    { type: 'reserveDeck', tier: 2 },
    { type: 'buy', source: 'board', tier: 1, slot: 0 },
    { type: 'buy', source: 'reserved', index: 0 },
  ])('元の状態を変更しない: $type', (action) => {
    const owner = player({ tokens: tokens({ sapphire: 3 }), reserved: [card('r')] });
    const state = makeState({ players: [owner, player()] });
    const before = structuredClone(state);

    applyAction(state, action);

    expect(state).toEqual(before);
  });

  it.each<Action>([
    { type: 'reserveBoard', tier: 1, slot: 4 },
    { type: 'buy', source: 'reserved', index: 0 },
    { type: 'discard', token: 'ruby' },
    { type: 'choosePatron', patronId: 'none' },
  ])('不正な手は例外: $type', (action) => {
    expect(() => applyAction(makeState(), action)).toThrow(Error);
  });
});

/**
 * 置き場と全員の持つトークンの合計
 * @param state - 状態
 * @returns 合計
 */
function totalTokens(state: GameState): number {
  return [state.supply, ...state.players.map((p) => p.tokens)].reduce(
    (sum, counts) => sum + TOKEN_TYPES.reduce((s, token) => s + counts[token], 0),
    0
  );
}

/**
 * 場・山札・全員のカードの枚数の合計
 * @param state - 状態
 * @returns 合計
 */
function totalCards(state: GameState): number {
  const onBoard = state.board.flat().filter((c) => c !== null).length;
  const owned = state.players.reduce((sum, p) => sum + p.cards.length + p.reserved.length, 0);
  return onBoard + state.decks.flat().length + owned;
}

describe('合法手を選び続けた対局', () => {
  it.each([2, 3, 4])('%i人でトークンとカードの数が保たれる', (playerCount) => {
    const rng = createRng(playerCount);
    let state = createGame({ playerCount, seed: 100 + playerCount });
    const initialTokens = totalTokens(state);

    // 対局が終わるか、手数の上限に達するまで進める
    for (let step = 0; step < 3000 && state.phase !== 'ended'; step++) {
      const legal = legalActions(state);
      expect(legal.length).toBeGreaterThan(0);
      expect(legalActions(state)).toEqual(legal);
      // 対局を早く進めるため、買える手があればそれを優先する
      const buys = legal.filter((a) => a.type === 'buy');
      const choices = buys.length > 0 ? buys : legal;
      state = applyAction(state, choices[rng.int(choices.length)]);
      expect(totalTokens(state)).toBe(initialTokens);
      expect(totalCards(state)).toBe(90);
    }

    expect(state.phase).toBe('ended');
    expect(state.turnCount % playerCount).toBe(0);
  });
});
