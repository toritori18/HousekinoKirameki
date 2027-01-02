// ブラウザから自分のサーバー（/api/jev）を呼び、JevBot の手を決める。API キーと jev の接続先はここでは扱わない
import { heuristicBot } from '@/bots/heuristicBot';
import { chooseJevAction, needsJudgment } from '@/bots/jevBot';
import { jevCandidates } from '@/bots/jevCandidates';
import { JEV_CLIENT_TIMEOUT_MS } from '@/bots/jevConstants';
import { JEV_FIT_MAX, type JevJudgment, type JevPreference } from '@/bots/jevTypes';
import { lookaheadAsync, type ScoredAction } from '@/bots/lookahead';
import type { Rng } from '@/engine/rng';
import type { Action, PlayerView } from '@/types/game';

/**
 * 値が範囲内の数かを調べる
 * @param value - 調べる値
 * @param max - 上限
 * @returns 0 以上 max 以下の数なら true
 */
function inRange(value: unknown, max: number): value is number {
  return typeof value === 'number' && value >= 0 && value <= max;
}

/**
 * サーバーの応答を評価値として読む
 * @param body - 応答の本文
 * @param ids - 評価を求めたカードの ID
 * @returns 評価値。形や範囲が違えば null
 */
function parseJudgment(body: unknown, ids: readonly string[]): JevJudgment | null {
  // オブジェクトでなければ読めない
  if (typeof body !== 'object' || body === null || !('fits' in body)) {
    return null;
  }
  const { fits } = body;
  // 評価はカード ID ごとの組
  if (typeof fits !== 'object' || fits === null) {
    return null;
  }
  const record = fits as Record<string, unknown>;
  const entries = ids.map((id) => [id, record[id]] as const);
  // 求めた札の評価がすべてそろっていなければ使わない
  if (!entries.every((entry): entry is [string, number] => inRange(entry[1], JEV_FIT_MAX))) {
    return null;
  }
  return { fits: Object.fromEntries(entries) };
}

/** jev の CPU の手を決めるのに使う値 */
export interface JevMoveOptions {
  view: PlayerView;
  legal: Action[];
  rng: Rng;
  preference: JevPreference;
  /** 先読みの乱数のシード */
  lookaheadSeed: number;
  /** 先読みの試し打ちの延べ回数の上限（省略時は LOOKAHEAD.budget。テストで小さくする） */
  budget?: number;
  /** 局面が変わったとき・対局をやめたときに中断する */
  signal: AbortSignal;
  /** 手を打つまでの最低の待ち時間（ミリ秒） */
  delayMs: number;
  /** テストで差し替える */
  fetcher?: typeof fetch;
}

/** jev の CPU が決めた手 */
export interface JevMove {
  action: Action;
  /** jev への問い合わせの結果。failed は jev の判断を使わずに打った、not-asked は聞いていない */
  jev: 'used' | 'failed' | 'not-asked';
}

/**
 * /api/jev に評価値を聞く
 * @param options - 見える状態・好み・中断の合図
 * @returns 評価値。失敗したら null
 */
async function requestJudgment({
  view,
  preference,
  signal,
  fetcher = fetch,
}: JevMoveOptions): Promise<JevJudgment | null> {
  try {
    const response = await fetcher('/api/jev', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // 行動の記録は判断に使わないので送らない（対局が長くなっても本文が大きくならない）
      body: JSON.stringify({ view: { ...view, log: [] }, preference }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(JEV_CLIENT_TIMEOUT_MS)]),
    });
    // 失敗の応答は、本文を読まずに失敗にする
    if (!response.ok) {
      return null;
    }
    const ids = jevCandidates(view).map((card) => card.id);
    return parseJudgment(await response.json(), ids);
  } catch {
    // 通信の失敗・時間切れ・中断・JSON でない応答
    return null;
  }
}

/**
 * 待ち時間。中断されたら、すぐに終える
 * @param ms - ミリ秒
 * @param signal - 中断の合図
 * @returns 待ち終わりか中断で解決する Promise
 */
function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

/**
 * 手を選ぶ。先読みや選び方が例外を投げても対局が止まらないように、HeuristicBot の手で打つ
 * @param options - 見える状態・合法手・乱数
 * @param finalists - 先読みで残った手。聞かない局面では null、先読みの失敗は 'error'
 * @param judgment - jev の評価値。使わないときは null
 * @returns 手と、失敗したかどうか
 */
function decide(
  { view, legal, rng }: JevMoveOptions,
  finalists: ScoredAction[] | null | 'error',
  judgment: JevJudgment | null
): { action: Action; failed: boolean } {
  // 先読みに失敗していなければ、その結果で選ぶ
  if (finalists !== 'error') {
    try {
      return { action: chooseJevAction(view, legal, rng, finalists, judgment), failed: false };
    } catch (error) {
      console.error('jev の CPU の手を選べませんでした', error);
    }
  }
  return { action: heuristicBot.chooseAction(view, legal, rng), failed: true };
}

/**
 * JevBot の1手を決める。jev への問い合わせ・先読み・最低の待ち時間は並行して進める
 * @param options - 見える状態・合法手・乱数・好み・先読みのシードと回数・中断の合図・待ち時間
 * @returns 手。中断されたら null（乱数は進めない）
 */
export async function chooseJevMove(options: JevMoveOptions): Promise<JevMove | null> {
  const { view, legal, signal, delayMs, lookaheadSeed: seed, budget } = options;
  const asks = needsJudgment(view, legal);
  const [judgment, finalists] = await Promise.all([
    asks ? requestJudgment(options) : null,
    asks
      ? lookaheadAsync(view, legal, { seed, budget, signal }).catch((error: unknown) => {
          console.error('jev の CPU の先読みに失敗しました', error);
          return 'error' as const;
        })
      : null,
    sleep(delayMs, signal),
  ]);
  // 古い局面の応答は捨てる。乱数を進めるのはこの後だけ
  if (signal.aborted) {
    return null;
  }
  const { action, failed } = decide(options, finalists, judgment);
  return {
    action,
    jev: failed ? 'failed' : !asks ? 'not-asked' : judgment ? 'used' : 'failed',
  };
}
