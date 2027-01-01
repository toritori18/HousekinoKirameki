import { describe, expect, it } from 'vitest';
import { applyAction } from '@/engine';
import type { Action, GameState, TokenCounts } from '@/types/game';
import { nextUndoPoint } from '@/utils/undo';
import { makeState, player, tokens } from '@tests/engine/helpers';

const take: Action = { type: 'takeDifferent', colors: ['ruby', 'sapphire', 'emerald'] };
const discard: Action = { type: 'discard', token: 'jet' };

/**
 * 手番の席だけがトークンを持つ状態を作る
 * @param owned - 手番の席が持つトークン
 * @param seat - 手番の席
 * @returns 状態
 */
function stateWith(owned: Partial<TokenCounts>, seat = 0): GameState {
  const players = [player(), player()];
  players[seat] = player({ tokens: tokens(owned) });
  return makeState({ players, currentPlayer: seat });
}

describe('nextUndoPoint', () => {
  const before = stateWith({ jet: 9 });
  const over = applyAction(before, take);

  it('宝石を取って上限を超えたら、取る前が戻り先になる', () => {
    expect(over.phase).toBe('discard');
    expect(nextUndoPoint(before, take, over, null)).toBe(before);
  });

  it('同じ色を2つ取って超えたときも、取る前が戻り先になる', () => {
    const action: Action = { type: 'takeSame', color: 'ruby' };

    expect(nextUndoPoint(before, action, applyAction(before, action), null)).toBe(before);
  });

  it('戻している途中は戻り先を保ち、戻し終わると無くなる', () => {
    const first = applyAction(over, discard);
    const second = applyAction(first, discard);

    expect(first.phase).toBe('discard');
    expect(nextUndoPoint(over, discard, first, before)).toBe(before);
    expect(second.phase).toBe('action');
    expect(nextUndoPoint(first, discard, second, before)).toBeNull();
  });

  it('上限を超えない獲得には戻り先が無い', () => {
    const small = stateWith({ jet: 7 });

    expect(nextUndoPoint(small, take, applyAction(small, take), null)).toBeNull();
  });

  it('予約で超えたときは戻れない', () => {
    const full = stateWith({ jet: 10 });
    const action: Action = { type: 'reserveBoard', tier: 1, slot: 0 };
    const after = applyAction(full, action);

    expect(after.phase).toBe('discard');
    expect(nextUndoPoint(full, action, after, null)).toBeNull();
  });

  it('CPU の手には戻り先が無い', () => {
    const cpu = stateWith({ jet: 9 }, 1);
    const after = applyAction(cpu, take);

    expect(after.phase).toBe('discard');
    expect(nextUndoPoint(cpu, take, after, null)).toBeNull();
  });
});
