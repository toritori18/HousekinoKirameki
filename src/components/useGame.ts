import { useEffect, useMemo, useReducer, useState } from 'react';
import { BOT_SEED_MASK, createBot } from '@/bots';
import {
  CPU_DELAY_MS,
  GAME_PLAYER_COUNT,
  actionKey,
  applyAction,
  createGame,
  createRng,
  getPlayerView,
  getResult,
  legalActions,
} from '@/engine';
import type { Action, GameState, PlayerView, Ranking } from '@/types/game';
import { HUMAN_SEAT, type GameConfig } from '@/types/ui';

/** reducer に渡す手。step は手を決めたときの記録の件数 */
interface Move {
  step: number;
  action: Action;
}

/**
 * 手を適用する。手を決めたあとに状態が進んでいた場合は、二重に打たないように無視する
 * @param state - 今の状態
 * @param move - 手
 * @returns 新しい状態
 * @throws Error - 合法手でないとき
 */
function gameReducer(state: GameState, { step, action }: Move): GameState {
  // 同じ局面に向けた2つ目以降の手は捨てる
  if (step !== state.log.length) {
    return state;
  }
  return applyAction(state, action);
}

/** 画面に渡す情報。山札の中身などが漏れないように、対局の状態そのものは渡さない */
interface Game {
  /** 人間の席から見える状態 */
  view: PlayerView;
  /** 人間の合法手の actionKey。人間の手番でなければ空 */
  legalKeys: ReadonlySet<string>;
  /** 順位。対局が終わるまでは null */
  result: Ranking[] | null;
  /** 人間の手を適用する */
  act: (action: Action) => void;
}

/**
 * 対局の状態を持ち、CPU の手番を1手ずつ進める
 * @param config - CPU の強さとシード。途中で変えるときは、コンポーネントを作り直す
 * @returns 画面に必要な情報と、人間の手を適用する関数
 */
export function useGame({ botKinds, seed }: GameConfig): Game {
  const [state, dispatch] = useReducer(gameReducer, seed, (initialSeed) =>
    createGame({ playerCount: GAME_PLAYER_COUNT, seed: initialSeed })
  );
  // 対局の間、同じ乱数列を使い続ける
  const [rng] = useState(() => createRng(seed ^ BOT_SEED_MASK));

  useEffect(() => {
    // 対局の終了後と人間の手番では、CPU は動かない
    if (state.phase === 'ended' || state.currentPlayer === HUMAN_SEAT) {
      return;
    }
    // 乱数を進めるのはタイマーの中だけにする（effect や reducer が2回走っても乱数列がずれない）
    const timer = setTimeout(() => {
      const bot = createBot(botKinds[state.currentPlayer - 1]);
      const view = getPlayerView(state, state.currentPlayer);
      dispatch({
        step: state.log.length,
        action: bot.chooseAction(view, legalActions(state), rng),
      });
    }, CPU_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, botKinds, rng]);

  const view = useMemo(() => getPlayerView(state, HUMAN_SEAT), [state]);
  const legalKeys = useMemo(
    () => new Set(state.currentPlayer === HUMAN_SEAT ? legalActions(state).map(actionKey) : []),
    [state]
  );

  return {
    view,
    legalKeys,
    result: state.phase === 'ended' ? getResult(state) : null,
    act: (action: Action) => dispatch({ step: state.log.length, action }),
  };
}
