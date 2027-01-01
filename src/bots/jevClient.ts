// ブラウザから自分のサーバー（/api/jev）を呼び、JevBot の手を決める。API キーと jev の接続先はここでは扱わない
import { chooseJevAction, needsJudgment } from '@/bots/jevBot';
import { jevCandidates } from '@/bots/jevCandidates';
import { JEV_CLIENT_TIMEOUT_MS } from '@/bots/jevConstants';
import { JEV_FIT_MAX, type JevJudgment, type JevPreference } from '@/bots/jevTypes';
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
  if (typeof body !== 'object' || body === null || !('phase' in body) || !('fits' in body)) {
    return null;
  }
  const { phase, fits } = body;
  // phase は確率
  if (!inRange(phase, 1) || typeof fits !== 'object' || fits === null) {
    return null;
  }
  const record = fits as Record<string, unknown>;
  const entries = ids.map((id) => [id, record[id]] as const);
  // 求めた札の評価がすべてそろっていなければ使わない
  if (!entries.every((entry): entry is [string, number] => inRange(entry[1], JEV_FIT_MAX))) {
    return null;
  }
  return { phase, fits: Object.fromEntries(entries) };
}

/** jev の CPU の手を決めるのに使う値 */
export interface JevMoveOptions {
  view: PlayerView;
  legal: Action[];
  rng: Rng;
  preference: JevPreference;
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
  /** jev への問い合わせの結果。failed は HeuristicBot の手で代わりに打った、not-asked は聞いていない */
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
    // 失敗の応答は、本文を読まずに代わりの手にする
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
 * JevBot の1手を決める。最低の待ち時間は jev の応答と並行して待つ
 * @param options - 見える状態・合法手・乱数・好み・中断の合図・待ち時間
 * @returns 手。中断されたら null（乱数は進めない）
 */
export async function chooseJevMove(options: JevMoveOptions): Promise<JevMove | null> {
  const { view, legal, rng, signal, delayMs } = options;
  const asks = needsJudgment(view, legal);
  const [judgment] = await Promise.all([
    asks ? requestJudgment(options) : null,
    sleep(delayMs, signal),
  ]);
  // 古い局面の応答は捨てる。乱数を進めるのはこの後だけ
  if (signal.aborted) {
    return null;
  }
  return {
    action: chooseJevAction(view, legal, rng, judgment),
    jev: !asks ? 'not-asked' : judgment ? 'used' : 'failed',
  };
}
