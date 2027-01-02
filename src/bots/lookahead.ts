// JevBot の先読み。見えない札をランダムに作り直して候補の手を試し打ちし、見込みの低い手から外す。
// 候補の絞り方は本プロジェクトで決めたもの（出典なし）。使う情報は PlayerView だけで、
// 打ち切りは時間ではなく回数にして、同じシードなら同じ結果にする
import { heuristicBot } from '@/bots/heuristicBot';
import { LOOKAHEAD } from '@/bots/jevConstants';
import { evaluate, playToEnd, toSimState } from '@/bots/playout';
import { CARDS } from '@/data/cards';
import { legalActions } from '@/engine/actions';
import { applyAction } from '@/engine/apply';
import { TIERS } from '@/engine/constants';
import { createRng, shuffle, type Rng } from '@/engine/rng';
import { getPlayerView } from '@/engine/view';
import type { Action, Card, GameState, PlayerView } from '@/types/game';

/** 先読みで評価した手 */
export interface ScoredAction {
  action: Action;
  /** 試し打ちの評価値の平均 */
  value: number;
}

/** 先読みの引数 */
export interface LookaheadOptions {
  /** 作り直しと試し打ちの乱数のシード（対局の乱数は使わない） */
  seed: number;
  /** 試し打ちの延べ回数の上限（省略時は LOOKAHEAD.budget） */
  budget?: number;
}

/** 候補の手ごとの試し打ちの記録 */
interface Candidate {
  action: Action;
  /** 試し打ちの評価値（回の順。候補の間で同じ位置は同じ作り直し） */
  values: number[];
  /** values の合計 */
  sum: number;
}

/** 手を外すかの判定で、浮動小数の誤差を許す幅 */
const FLOAT_TOLERANCE = 1e-9;

/**
 * 見えない札（山札と相手の予約）を、見える情報だけからランダムに作り直す。
 * 段ごとに、どこにも見えていない札のうち山札の残り枚数を山札にし、残りを相手の予約に配る
 * @param view - 見える状態
 * @param rng - 乱数
 * @returns 作り直した対局の状態（記録は空）
 */
export function determinize(view: PlayerView, rng: Rng): GameState {
  const seen = new Set(
    [
      ...view.board.flat(),
      ...view.players.flatMap((player) => [...player.cards, ...(player.reserved ?? [])]),
    ].map((card) => card?.id)
  );
  const decks: Card[][] = [];
  const leftover: Card[] = [];
  // 段ごとに、見えていない札を山札と予約に分ける
  for (const tier of TIERS) {
    const unseen = shuffle(
      CARDS.filter((card) => card.tier === tier && !seen.has(card.id)),
      rng
    );
    decks.push(unseen.slice(0, view.deckCounts[tier - 1]));
    leftover.push(...unseen.slice(view.deckCounts[tier - 1]));
  }
  const hidden = shuffle(leftover, rng);
  return {
    playerCount: view.playerCount,
    players: view.players.map(({ tokens, cards, patrons, reserved, reservedCount }) => ({
      tokens,
      cards,
      patrons,
      reserved: reserved ?? hidden.splice(0, reservedCount),
    })),
    supply: view.supply,
    board: view.board,
    decks,
    patrons: view.patrons,
    firstPlayer: view.firstPlayer,
    currentPlayer: view.currentPlayer,
    phase: view.phase,
    patronChoices: view.patronChoices,
    finalRound: view.finalRound,
    turnCount: view.turnCount,
    log: [],
  };
}

/**
 * 先読みする手。山札からの予約と、少なく取る手は除く
 * @param legal - 合法手
 * @returns 候補。すべて除かれる場合は合法手のまま
 */
function candidateActions(legal: Action[]): Action[] {
  const mostColors = Math.max(
    0,
    ...legal.map((action) => (action.type === 'takeDifferent' ? action.colors.length : 0))
  );
  const candidates = legal.filter(
    (action) =>
      action.type !== 'reserveDeck' &&
      (action.type !== 'takeDifferent' || action.colors.length === mostColors)
  );
  return candidates.length > 0 ? candidates : legal;
}

/**
 * 候補の手を打って、終局まで試し打ちする
 * @param state - 作り直した状態
 * @param action - 候補の手
 * @param me - 自分の席
 * @param seed - この回の乱数のシード（候補の間で同じにする）
 * @returns 評価値
 */
function tryAction(state: GameState, action: Action, me: number, seed: number): number {
  const rng = createRng(seed);
  let next = applyAction(state, action);
  // 自分の手番の続き（トークンを戻す・パトロンを選ぶ）は、エンジンで進める
  while (next.phase === 'discard' || next.phase === 'choosePatron') {
    const view = getPlayerView(next, next.currentPlayer);
    next = applyAction(next, heuristicBot.chooseAction(view, legalActions(next), rng));
  }
  const sim = toSimState(next);
  playToEnd(sim, rng);
  return evaluate(sim, me);
}

/**
 * 残った候補すべてを、同じ作り直し・同じ乱数で LOOKAHEAD.roundSamples 回ずつ試し打ちする
 * @param view - 手番のプレイヤーから見える状態
 * @param candidates - 残った候補（記録を書き足す）
 * @param rng - 作り直しとシードを引く乱数
 */
function* playRound(view: PlayerView, candidates: Candidate[], rng: Rng): Generator<void, void> {
  // 決めた回数を打つ
  for (let i = 0; i < LOOKAHEAD.roundSamples; i++) {
    const state = determinize(view, rng);
    const playoutSeed = rng.int(2 ** 31) + 1;
    // 候補ごとに試し打ちする
    for (const candidate of candidates) {
      const value = tryAction(state, candidate.action, view.me, playoutSeed);
      candidate.values.push(value);
      candidate.sum += value;
      yield;
    }
  }
}

/**
 * 1位の手より見込みが低いと言えるかを、同じ回どうしの差（対の差）で調べる
 * @param best - 合計が最大の候補
 * @param other - 比べる候補（試し打ちの回数は best と同じで2以上）
 * @returns 差の平均が、標準誤差の LOOKAHEAD.dropStandardErrors 倍を超えれば true
 */
function isClearlyWorse(best: Candidate, other: Candidate): boolean {
  const n = best.values.length;
  const mean = (best.sum - other.sum) / n;
  let squares = 0;
  // 差の平均からのずれを足し込む
  for (let i = 0; i < n; i++) {
    squares += (best.values[i] - other.values[i] - mean) ** 2;
  }
  const standardError = Math.sqrt(squares / n / (n - 1));
  return mean > LOOKAHEAD.dropStandardErrors * standardError + FLOAT_TOLERANCE;
}

/**
 * 見込みの低い候補を外す
 * @param candidates - 候補（1つ以上）
 * @returns 残る候補（順番は変えない）
 */
function dropWeak(candidates: Candidate[]): Candidate[] {
  // 合計が同じなら、先の手を1位にする
  const best = candidates.reduce((top, next) => (next.sum > top.sum ? next : top));
  return candidates.filter((candidate) => !isClearlyWorse(best, candidate));
}

/**
 * 先読みの本体。1回の試し打ちごとに yield するので、呼び出し側が途中で止めたり待ったりできる。
 * 残った候補を同じ作り直し・同じ乱数で比べながら外し、1手になるか延べ回数が上限に達したら終える
 * @param view - 手番のプレイヤーから見える状態（phase は action）
 * @param legal - 合法手（1つ以上）
 * @param options - シードと回数の上限
 * @returns 残った手（評価値の高い順）。候補が最初から1手なら、試し打ちせず value は 0
 */
function* lookaheadSteps(
  view: PlayerView,
  legal: Action[],
  { seed, budget = LOOKAHEAD.budget }: LookaheadOptions
): Generator<void, ScoredAction[]> {
  const rng = createRng(seed);
  let candidates: Candidate[] = candidateActions(legal).map((action) => ({
    action,
    values: [],
    sum: 0,
  }));
  let played = 0;
  // 比べる相手が無くなるか、上限に達するまで
  while (candidates.length > 1 && played < budget) {
    yield* playRound(view, candidates, rng);
    played += LOOKAHEAD.roundSamples * candidates.length;
    // 回数が少ないうちは、差を判定しない
    if (candidates[0].values.length >= LOOKAHEAD.minSamples) {
      candidates = dropWeak(candidates);
    }
  }
  // 残った候補の回数は同じなので、合計の順が平均の順になる
  return candidates
    .sort((a, b) => b.sum - a.sum)
    .map(({ action, values, sum }) => ({ action, value: sum / Math.max(1, values.length) }));
}

/**
 * 先読みを一度に計算する（テストと対局のシミュレーション用）
 * @param view - 手番のプレイヤーから見える状態（phase は action）
 * @param legal - 合法手（1つ以上）
 * @param options - シードと回数の上限
 * @returns 残った手（評価値の高い順）
 */
export function lookahead(
  view: PlayerView,
  legal: Action[],
  options: LookaheadOptions
): ScoredAction[] {
  const steps = lookaheadSteps(view, legal, options);
  let step = steps.next();
  // 終わるまで進める
  while (!step.done) {
    step = steps.next();
  }
  return step.value;
}

/**
 * 画面を固めないように、一定の時間ごとに処理を返しながら先読みする。結果は lookahead と同じ
 * @param view - 手番のプレイヤーから見える状態（phase は action）
 * @param legal - 合法手（1つ以上）
 * @param options - シード・回数の上限・中断の合図
 * @returns 残った手（評価値の高い順）。中断されたら null
 */
export async function lookaheadAsync(
  view: PlayerView,
  legal: Action[],
  options: LookaheadOptions & { signal: AbortSignal }
): Promise<ScoredAction[] | null> {
  const { signal } = options;
  const steps = lookaheadSteps(view, legal, options);
  let resumedAt = performance.now();
  // 中断されるまで進める
  while (!signal.aborted) {
    const step = steps.next();
    // 計算が終わった
    if (step.done) {
      return step.value;
    }
    // 続けて計算した時間が長くなったら、画面の処理に譲る
    if (performance.now() - resumedAt >= LOOKAHEAD.yieldMs) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      resumedAt = performance.now();
    }
  }
  return null;
}
