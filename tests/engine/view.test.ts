import { describe, expect, it } from 'vitest';
import { applyAction, getPlayerView } from '@/engine';
import { card, makeState, player, tokens } from '@tests/engine/helpers';

const state = makeState({
  players: [
    player({ reserved: [card('mine')], tokens: tokens({ ruby: 1 }) }),
    player({ reserved: [card('secret-1'), card('secret-2')], cards: [card('open')] }),
  ],
});

describe('getPlayerView', () => {
  it('自分の予約は中身まで、ほかの人の予約は枚数だけ見える', () => {
    const view = getPlayerView(state, 0);

    expect(view.me).toBe(0);
    expect(view.players[0].reserved?.map((c) => c.id)).toEqual(['mine']);
    expect(view.players[1].reserved).toBeNull();
    expect(view.players[1].reservedCount).toBe(2);
    expect(JSON.stringify(view)).not.toContain('secret');
  });

  it('山札は枚数だけ見える', () => {
    const view = getPlayerView(state, 1);

    expect(view.deckCounts).toEqual([2, 2, 2]);
    expect('decks' in view).toBe(false);
    expect(JSON.stringify(view)).not.toContain('d1-0');
  });

  it('場・置き場・買ったカード・トークンはそのまま見える', () => {
    const view = getPlayerView(state, 0);

    expect(view.board).toEqual(state.board);
    expect(view.supply).toEqual(state.supply);
    expect(view.players[1].cards).toEqual(state.players[1].cards);
    expect(view.players[0].tokens).toEqual(state.players[0].tokens);
  });

  it('見える状態を書き換えても、元の状態は変わらない', () => {
    const view = getPlayerView(state, 0);
    view.supply.ruby = 0;
    view.board[0][0] = null;

    expect(state.supply.ruby).toBe(4);
    expect(state.board[0][0]).not.toBeNull();
  });

  it('他人の場からの予約は、記録に段だけが残り枠は分からない', () => {
    const next = applyAction(makeState(), { type: 'reserveBoard', tier: 2, slot: 1 });
    const view = getPlayerView(next, 1);

    expect(view.log).toEqual([{ player: 0, action: { type: 'reserveBoard', tier: 2 } }]);
    expect(view.log[0].action).not.toHaveProperty('slot');
    expect(next.log[0].action).toHaveProperty('slot', 1);
  });

  it('自分の場からの予約は、記録に枠も残る', () => {
    const next = applyAction(makeState(), { type: 'reserveBoard', tier: 2, slot: 1 });

    expect(getPlayerView(next, 0).log[0].action).toEqual({
      type: 'reserveBoard',
      tier: 2,
      slot: 1,
    });
  });

  it('他人の購入で支払ったトークンは、記録に残って見える', () => {
    const buyer = player({ tokens: tokens({ sapphire: 3 }) });
    const next = applyAction(makeState({ players: [buyer, player()] }), {
      type: 'buy',
      source: 'board',
      tier: 1,
      slot: 0,
    });

    expect(getPlayerView(next, 1).log[0].payment).toEqual(tokens({ sapphire: 3 }));
  });

  it('席の番号が範囲外なら例外', () => {
    expect(() => getPlayerView(state, 2)).toThrow(Error);
  });
});
