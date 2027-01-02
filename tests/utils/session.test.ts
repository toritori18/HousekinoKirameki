import { describe, expect, it } from 'vitest';
import type { Action } from '@/types/game';
import { gameReducer, type Session } from '@/utils/session';
import { makeState, player, tokens } from '@tests/engine/helpers';

const take: Action = { type: 'takeDifferent', colors: ['ruby', 'sapphire', 'emerald'] };
const discard: Action = { type: 'discard', token: 'jet' };

/** 人間（席0）が宝石を取ると上限を超える状態 */
const start = (): Session => ({
  game: makeState({ players: [player({ tokens: tokens({ jet: 9 }) }), player()] }),
  undoPoint: null,
  moves: [],
});

/**
 * 今の局面に手を打つ
 * @param session - 今の値
 * @param action - 手
 * @param at - 経過ミリ秒
 * @returns 新しい値
 */
const move = (session: Session, action: Action, at: number): Session =>
  gameReducer(session, { type: 'move', step: session.game.log.length, action, at });

describe('gameReducer の手の記録', () => {
  it('打った手を、経過時間と jev の値と一緒に残す', () => {
    const next = gameReducer(start(), {
      type: 'move',
      step: 0,
      action: take,
      at: 5,
      jev: 'failed',
    });

    expect(next.moves).toEqual([{ action: take, at: 5, jev: 'failed' }]);
    expect(next.moves).toHaveLength(next.game.log.length);
  });

  it('同じ局面に向けた2つ目の手は、記録にも残さない', () => {
    const once = move(start(), take, 5);

    expect(gameReducer(once, { type: 'move', step: 0, action: take, at: 6 })).toBe(once);
  });

  it('取る前に戻ると、取る手と戻す手の記録も消える', () => {
    const over = move(move(start(), take, 5), discard, 6);
    expect(over.moves).toHaveLength(2);

    const undone = gameReducer(over, { type: 'undo' });
    expect(undone.moves).toEqual([]);
    expect(undone.game.log).toEqual([]);

    const again = move(undone, take, 9);
    expect(again.moves).toEqual([{ action: take, at: 9 }]);
    expect(again.moves).toHaveLength(again.game.log.length);
  });
});
