import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { BOT_SEED_MASK, createBot } from '@/bots';
import { chooseJevMove } from '@/bots/jevClient';
import { jevPreferenceOf, lookaheadSeedOf } from '@/bots/jevTypes';
import { nextFallbackSeats } from '@/utils/fallback';
import {
  CPU_DELAY_MS,
  GAME_PLAYER_COUNT,
  actionKey,
  createGame,
  createRng,
  getPlayerView,
  getResult,
  legalActions,
} from '@/engine';
import type { Action, PlayerView, Ranking } from '@/types/game';
import { HUMAN_SEAT, type GameConfig } from '@/types/ui';
import { gameLogNotice, saveGameLog } from '@/utils/gameLog';
import { gameReducer, type Session } from '@/utils/session';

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
  /** 対局の記録を保存した結果の知らせ。対局中と保存を待つ間は空文字 */
  logNotice: string;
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
    moves: [],
  }));
  const state = session.game;
  // 対局の間、同じ乱数列を使い続ける
  const [rng] = useState(() => createRng(seed ^ BOT_SEED_MASK));
  const [fallbackSeats, setFallbackSeats] = useState<readonly number[]>([]);
  const [startedAt] = useState(() => Date.now());
  /** 対局の記録の保存の結果。終わるまでは null */
  const [savedLog, setSavedLog] = useState<{ file: string | null } | null>(null);
  /**
   * 対局の開始からの経過ミリ秒（端末の時計が戻っても負にしない）
   * @returns 経過ミリ秒
   */
  const elapsed = useCallback(() => Math.max(0, Date.now() - startedAt), [startedAt]);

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
        dispatch({
          type: 'move',
          step: state.log.length,
          action: move.action,
          at: elapsed(),
          jev: move.jev,
        });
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
        at: elapsed(),
      });
    }, CPU_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, botKinds, seed, rng, elapsed]);

  const ended = state.phase === 'ended';
  const { moves } = session;
  // 終局したら記録を送る。同じ対局を2回送っても、サーバーは同じファイルに書く
  useEffect(() => {
    // 途中の対局は保存しない
    if (!ended) {
      return;
    }
    // 画面を離れた後の応答は無視する（送信は中断しない）
    let active = true;
    void saveGameLog({ seed, botKinds, startedAt, moves }).then((file) => {
      // まだこの対局の画面にいるときだけ知らせる
      if (active) {
        setSavedLog({ file });
      }
    });
    return () => {
      active = false;
    };
  }, [ended, seed, botKinds, startedAt, moves]);

  const view = useMemo(() => getPlayerView(state, HUMAN_SEAT), [state]);
  const legalKeys = useMemo(
    () => new Set(state.currentPlayer === HUMAN_SEAT ? legalActions(state).map(actionKey) : []),
    [state]
  );

  return {
    view,
    legalKeys,
    result: state.phase === 'ended' ? getResult(state) : null,
    act: (action: Action) =>
      dispatch({ type: 'move', step: state.log.length, action, at: elapsed() }),
    canUndo: session.undoPoint !== null,
    undo: () => dispatch({ type: 'undo' }),
    fallbackSeats,
    logNotice: savedLog ? gameLogNotice(savedLog.file) : '',
  };
}
