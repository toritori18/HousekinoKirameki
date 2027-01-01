import type { Action, GameState } from '@/types/game';
import { HUMAN_SEAT } from '@/types/ui';

/**
 * 手を適用したあとの「取る前に戻る」の戻り先を決める。
 * 戻れるのは、人間が宝石を取って上限を超え、戻すトークンを選んでいる間だけ。
 * 予約で超えたときは戻せない。予約すると補充や山札で新しいカードが見えるので、
 * 戻せると、隠れていた情報を見てからやり直せてしまうため
 * @param before - 手を適用する前の状態
 * @param action - 適用した手
 * @param after - 適用したあとの状態
 * @param current - これまでの戻り先
 * @returns 新しい戻り先。戻れないときは null
 */
export function nextUndoPoint(
  before: GameState,
  action: Action,
  after: GameState,
  current: GameState | null
): GameState | null {
  // CPU の手と、トークンを戻す必要がなくなった局面からは戻れない
  if (before.currentPlayer !== HUMAN_SEAT || after.phase !== 'discard') {
    return null;
  }
  // 手の種類で、戻り先を作る・保つ・捨てるが分かれる
  switch (action.type) {
    case 'takeDifferent':
    case 'takeSame':
      return before;
    case 'discard':
      return current;
    default:
      return null;
  }
}
