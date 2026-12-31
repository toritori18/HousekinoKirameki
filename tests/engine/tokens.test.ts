import { describe, expect, it } from 'vitest';
import { actionKey, applyAction, legalActions } from '@/engine';
import type { Action, GameState } from '@/types/game';
import { makeState, player, tokens } from '@tests/engine/helpers';

/**
 * 指定した種類の合法手を取り出す
 * @param state - 状態
 * @param type - 手の種類
 * @returns 合法手を表す文字列の一覧
 */
function keysOf(state: GameState, type: Action['type']): string[] {
  return legalActions(state)
    .filter((action) => action.type === type)
    .map(actionKey);
}

describe('異なる色の宝石を取る', () => {
  it('3色そろっていれば、3色の組だけを取れる', () => {
    const actions = legalActions(makeState()).filter((a) => a.type === 'takeDifferent');

    expect(actions).toHaveLength(10);
    expect(actions.every((a) => a.colors.length === 3)).toBe(true);
  });

  it('取った分だけ置き場から減り、手番が移る', () => {
    const next = applyAction(makeState(), {
      type: 'takeDifferent',
      colors: ['emerald', 'ruby', 'sapphire'],
    });

    expect(next.players[0].tokens).toEqual(tokens({ ruby: 1, sapphire: 1, emerald: 1 }));
    expect(next.supply).toEqual(
      tokens({ ruby: 3, sapphire: 3, emerald: 3, amethyst: 4, jet: 4, rainbow: 5 })
    );
    expect(next.currentPlayer).toBe(1);
    expect(next.turnCount).toBe(1);
  });

  it('置き場が2色なら、2色も1色も取れる', () => {
    const state = makeState({ supply: tokens({ ruby: 1, amethyst: 1, rainbow: 5 }) });

    expect(keysOf(state, 'takeDifferent')).toEqual([
      'takeDifferent:ruby,amethyst',
      'takeDifferent:ruby',
      'takeDifferent:amethyst',
    ]);
  });

  it('置き場が1色なら、1色だけ取れる', () => {
    const state = makeState({ supply: tokens({ emerald: 2 }) });

    expect(keysOf(state, 'takeDifferent')).toEqual(['takeDifferent:emerald']);
  });

  it('3色あるときは、2色だけ取る手は不正', () => {
    expect(() =>
      applyAction(makeState(), { type: 'takeDifferent', colors: ['ruby', 'sapphire'] })
    ).toThrow(Error);
  });

  it('同じ色を重ねる手は不正', () => {
    expect(() =>
      applyAction(makeState(), { type: 'takeDifferent', colors: ['ruby', 'ruby', 'amethyst'] })
    ).toThrow(Error);
  });
});

describe('同じ色の宝石を2つ取る', () => {
  it('置き場に4つ以上ある色だけ取れる', () => {
    const state = makeState({ supply: tokens({ ruby: 4, sapphire: 3, emerald: 5 }) });

    expect(keysOf(state, 'takeSame')).toEqual(['takeSame:ruby', 'takeSame:emerald']);
    expect(() => applyAction(state, { type: 'takeSame', color: 'sapphire' })).toThrow(Error);
  });

  it('2つ移る', () => {
    const next = applyAction(makeState(), { type: 'takeSame', color: 'amethyst' });

    expect(next.players[0].tokens.amethyst).toBe(2);
    expect(next.supply.amethyst).toBe(2);
  });
});

describe('虹石', () => {
  it('宝石を取る行動では取れない', () => {
    const state = makeState({ supply: tokens({ rainbow: 5 }) });

    expect(keysOf(state, 'takeDifferent')).toEqual([]);
    expect(keysOf(state, 'takeSame')).toEqual([]);
  });
});

describe('トークンの上限', () => {
  const nine = player({ tokens: tokens({ ruby: 3, sapphire: 3, emerald: 3 }) });

  it('10個を超えたら discard になり、持っている種類だけ戻せる', () => {
    const next = applyAction(makeState({ players: [nine, player()] }), {
      type: 'takeDifferent',
      colors: ['ruby', 'sapphire', 'emerald'],
    });

    expect(next.phase).toBe('discard');
    expect(next.currentPlayer).toBe(0);
    expect(legalActions(next).map(actionKey)).toEqual([
      'discard:ruby',
      'discard:sapphire',
      'discard:emerald',
    ]);
    expect(() => applyAction(next, { type: 'discard', token: 'amethyst' })).toThrow(Error);
  });

  it('1個ずつ戻し、10個になったら手番が移る', () => {
    let state = applyAction(makeState({ players: [nine, player()] }), {
      type: 'takeDifferent',
      colors: ['ruby', 'sapphire', 'emerald'],
    });
    state = applyAction(state, { type: 'discard', token: 'ruby' });

    expect(state.phase).toBe('discard');
    expect(state.turnCount).toBe(0);

    state = applyAction(state, { type: 'discard', token: 'ruby' });

    expect(state.phase).toBe('action');
    expect(state.currentPlayer).toBe(1);
    expect(state.players[0].tokens).toEqual(tokens({ ruby: 2, sapphire: 4, emerald: 4 }));
    expect(state.supply.ruby).toBe(5);
    expect(state.log).toHaveLength(3);
  });

  it('ちょうど10個なら戻さない', () => {
    const eight = player({ tokens: tokens({ ruby: 4, sapphire: 4 }) });
    const next = applyAction(makeState({ players: [eight, player()] }), {
      type: 'takeSame',
      color: 'amethyst',
    });

    expect(next.phase).toBe('action');
    expect(next.currentPlayer).toBe(1);
  });
});
