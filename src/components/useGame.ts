import { useEffect, useMemo, useReducer, useState } from 'react';
import { BOT_SEED_MASK, createBot } from '@/bots';
import { chooseJevMove } from '@/bots/jevClient';
import { jevPreferenceOf, lookaheadSeedOf } from '@/bots/jevTypes';
import { nextFallbackSeats } from '@/utils/fallback';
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
import { nextUndoPoint } from '@/utils/undo';

/** reducer が持つ値 */
interface Session {
  game: GameState;
  /** 「取る前に戻る」の戻り先。戻れないときは null */
  undoPoint: GameState | null;
}

/** reducer に渡す操作。step は手を決めたときの記録の件数 */
type Operation = { type: 'move'; step: number; action: Action } | { type: 'undo' };

/**
 * 手の適用と取り消しを行う。手を決めたあとに状態が進んでいた場合は、二重に打たないように無視する
 * @param session - 今の値
 * @param operation - 操作
 * @returns 新しい値
 * @throws Error - 合法手でないとき
 */
function gameReducer(session: Session, operation: Operation): Session {
  const { game, undoPoint } = session;
  // 戻り先が無ければ何もしない（ボタンを続けて押しても1回分しか戻らない）
  if (operation.type === 'undo') {
    return undoPoint ? { game: undoPoint, undoPoint: null } : session;
  }
  // 同じ局面に向けた2つ目以降の手は捨てる
  if (operation.step !== game.log.length) {
    return session;
  }
  const next = applyAction(game, operation.action);
  return { game: next, undoPoint: nextUndoPoint(game, operation.action, next, undoPoint) };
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
  /** 宝石を取る前に戻れるなら true */
  canUndo: boolean;
  /** 宝石を取る前に戻る */
  undo: () => void;
  /** jev への直近の問い合わせや手の計算が失敗して、jev の判断を使わずに打った CPU の席 */
  fallbackSeats: readonly number[];
}

/**
 * 対局の状態を持ち、CPU の手番を1手ずつ進める
 * @param config - CPU の強さとシード。途中で変えるときは、コンポーネントを作り直す
 * @returns 画面に必要な情報と、人間の手を適用する関数
 */
export function useGame({ botKinds, seed }: GameConfig): Game {
  const [session, dispatch] = useReducer(gameReducer, seed, (initialSeed): Session => ({
    game: createGame({ playerCount: GAME_PLAYER_COUNT, seed: initialSeed }),
    undoPoint: null,
  }));
  const state = session.game;
  // 対局の間、同じ乱数列を使い続ける
  const [rng] = useState(() => createRng(seed ^ BOT_SEED_MASK));
  const [fallbackSeats, setFallbackSeats] = useState<readonly number[]>([]);

  useEffect(() => {
    // 対局の終了後と人間の手番では、CPU は動かない
    if (state.phase === 'ended' || state.currentPlayer === HUMAN_SEAT) {
      return;
    }
    const seat = state.currentPlayer;
    const kind = botKinds[seat - 1];
    // jev は応答を待つ。局面が変わるか画面を離れたら中断し、古い応答は捨てる
    if (kind === 'jev') {
      const controller = new AbortController();
      const play = async () => {
        const move = await chooseJevMove({
          view: getPlayerView(state, seat),
          legal: legalActions(state),
          rng,
          preference: jevPreferenceOf(seed, seat),
          lookaheadSeed: lookaheadSeedOf(seed, state.turnCount),
          signal: controller.signal,
          delayMs: CPU_DELAY_MS,
        });
        // 中断された
        if (!move) {
          return;
        }
        setFallbackSeats((seats) => nextFallbackSeats(seats, seat, move.jev));
        dispatch({ type: 'move', step: state.log.length, action: move.action });
      };
      void play();
      return () => controller.abort();
    }
    // 乱数を進めるのはタイマーの中だけにする（effect や reducer が2回走っても乱数列がずれない）
    const timer = setTimeout(() => {
      const view = getPlayerView(state, seat);
      dispatch({
        type: 'move',
        step: state.log.length,
        action: createBot(kind).chooseAction(view, legalActions(state), rng),
      });
    }, CPU_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, botKinds, seed, rng]);

  const view = useMemo(() => getPlayerView(state, HUMAN_SEAT), [state]);
  const legalKeys = useMemo(
    () => new Set(state.currentPlayer === HUMAN_SEAT ? legalActions(state).map(actionKey) : []),
    [state]
  );

  return {
    view,
    legalKeys,
    result: state.phase === 'ended' ? getResult(state) : null,
    act: (action: Action) => dispatch({ type: 'move', step: state.log.length, action }),
    canUndo: session.undoPoint !== null,
    undo: () => dispatch({ type: 'undo' }),
    fallbackSeats,
  };
}
