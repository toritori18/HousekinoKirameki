import { describe, expect, it } from 'vitest';
import { actionKey, applyAction, legalActions, scoreOf } from '@/engine';
import { bonusCards, makeState, patron, player, tokens } from '@tests/engine/helpers';

const first = patron('first', { ruby: 3 });
const second = patron('second', { sapphire: 3 });
const far = patron('far', { amethyst: 3 });

describe('パトロン', () => {
  it('条件を満たすのが1枚なら自動で受け取る', () => {
    const owner = player({ cards: bonusCards('ruby', 3) });
    const state = makeState({ players: [owner, player()], patrons: [first, far] });
    const next = applyAction(state, { type: 'takeSame', color: 'ruby' });

    expect(next.players[0].patrons).toEqual([first]);
    expect(next.patrons).toEqual([far]);
    expect(next.log[0].patronId).toBe('first');
    expect(next.currentPlayer).toBe(1);
    expect(scoreOf(next.players[0])).toBe(3);
  });

  it('複数なら選ぶ。受け取るのは1手番に1枚まで', () => {
    const owner = player({
      cards: [...bonusCards('ruby', 3), ...bonusCards('sapphire', 3)],
    });
    const state = makeState({ players: [owner, player()], patrons: [first, second, far] });
    const choosing = applyAction(state, { type: 'takeSame', color: 'ruby' });

    expect(choosing.phase).toBe('choosePatron');
    expect(choosing.currentPlayer).toBe(0);
    expect(legalActions(choosing).map(actionKey)).toEqual([
      'choosePatron:first',
      'choosePatron:second',
    ]);
    expect(() => applyAction(choosing, { type: 'choosePatron', patronId: 'far' })).toThrow(Error);

    const next = applyAction(choosing, { type: 'choosePatron', patronId: 'second' });

    expect(next.players[0].patrons).toEqual([second]);
    expect(next.patrons).toEqual([first, far]);
    expect(next.patronChoices).toEqual([]);
    expect(next.phase).toBe('action');
    expect(next.currentPlayer).toBe(1);
    expect(next.log[1].patronId).toBe('second');
  });

  it('トークンを戻したあとに受け取る', () => {
    const owner = player({
      tokens: tokens({ ruby: 4, sapphire: 4, emerald: 2 }),
      cards: bonusCards('ruby', 3),
    });
    const state = makeState({ players: [owner, player()], patrons: [first] });
    const discarding = applyAction(state, { type: 'takeSame', color: 'amethyst' });

    expect(discarding.players[0].patrons).toEqual([]);
    expect(discarding.phase).toBe('discard');

    const once = applyAction(discarding, { type: 'discard', token: 'ruby' });
    const next = applyAction(once, { type: 'discard', token: 'ruby' });

    expect(next.players[0].patrons).toEqual([first]);
    expect(next.log[2].patronId).toBe('first');
  });
});
