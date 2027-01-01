import { BOT_SEED_MASK, type Bot } from '@/bots/types';
import { legalActions } from '@/engine/actions';
import { applyAction } from '@/engine/apply';
import { getResult } from '@/engine/result';
import { createRng } from '@/engine/rng';
import { createGame } from '@/engine/setup';
import { getPlayerView } from '@/engine/view';
import type { Action, GameState, Ranking } from '@/types/game';

/** simulateGame の引数 */
export interface SimulateOptions {
  /** 席の順の CPU。数がそのまま対局の人数になる */
  bots: readonly Bot[];
  seed: number;
  /** 手番の上限（省略時は無し。テストで終わらない対局を打ち切るために使う） */
  maxTurns?: number;
  /** 手を適用する直前に呼ぶ（対局の途中の状態を集計するために使う）。状態は書き換えないこと */
  onAction?: (state: GameState, action: Action) => void;
}

/** simulateGame の結果 */
export interface SimulateResult {
  state: GameState;
  /** 順位（打ち切ったときは、その時点の順位） */
  result: Ranking[];
  /** 終わった手番の数 */
  turns: number;
  /** 手番の上限で打ち切ったら true */
  truncated: boolean;
}

/**
 * CPU 同士で1局を最後まで進める
 * @param options - CPU・シード・手番の上限・手を適用する直前の処理
 * @returns 最後の状態と順位
 * @throws Error - 人数が 2〜4 でないか、CPU が合法手でない手を返したとき
 */
export function simulateGame({
  bots,
  seed,
  maxTurns = Infinity,
  onAction,
}: SimulateOptions): SimulateResult {
  let state = createGame({ playerCount: bots.length, seed });
  const rng = createRng(seed ^ BOT_SEED_MASK);

  // discard などは手番の数が増えないので、手番の数で打ち切りを判定する
  while (state.phase !== 'ended' && state.turnCount < maxTurns) {
    const view = getPlayerView(state, state.currentPlayer);
    const action = bots[state.currentPlayer].chooseAction(view, legalActions(state), rng);
    onAction?.(state, action);
    state = applyAction(state, action);
  }

  return {
    state,
    result: getResult(state),
    turns: state.turnCount,
    truncated: state.phase !== 'ended',
  };
}
