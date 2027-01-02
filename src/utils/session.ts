import { applyAction } from '@/engine';
import type { GameState } from '@/types/game';
import type { GameLogMove } from '@/types/gameLog';
import { nextUndoPoint } from '@/utils/undo';

/** useGame の reducer が持つ値 */
export interface Session {
  game: GameState;
  /** 「取る前に戻る」の戻り先。戻れないときは null */
  undoPoint: GameState | null;
  /** 対局の記録に使う、打った順の手。game.log と1対1になる */
  moves: readonly GameLogMove[];
}

/** reducer に渡す操作。step は手を決めたときの記録の件数 */
export type Operation = ({ type: 'move'; step: number } & GameLogMove) | { type: 'undo' };

/**
 * 手の適用と取り消しを行う。手を決めたあとに状態が進んでいた場合は、二重に打たないように無視する
 * @param session - 今の値
 * @param operation - 操作
 * @returns 新しい値
 * @throws Error - 合法手でないとき
 */
export function gameReducer(session: Session, operation: Operation): Session {
  const { game, undoPoint, moves } = session;
  // 戻り先が無ければ何もしない（ボタンを続けて押しても1回分しか戻らない）
  if (operation.type === 'undo') {
    return undoPoint
      ? { game: undoPoint, undoPoint: null, moves: moves.slice(0, undoPoint.log.length) }
      : session;
  }
  // 同じ局面に向けた2つ目以降の手は捨てる
  if (operation.step !== game.log.length) {
    return session;
  }
  const { action, at, jev } = operation;
  const next = applyAction(game, action);
  return {
    game: next,
    undoPoint: nextUndoPoint(game, action, next, undoPoint),
    moves: [...moves, jev ? { action, at, jev } : { action, at }],
  };
}
