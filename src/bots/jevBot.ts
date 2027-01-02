// JevBot: 先読みで残った手のうち、評価が僅差のものだけを jev の評価値で入れ替える。
// 判断の組み立ては本プロジェクトで決めたもの（出典なし）
import {
  blockingReserve,
  cardOfBuy,
  heuristicBot,
  maxBy,
  shortfall,
  winningBuy,
} from '@/bots/heuristicBot';
import { jevCandidates } from '@/bots/jevCandidates';
import { JEV_THRESHOLDS, LOOKAHEAD } from '@/bots/jevConstants';
import type { JevJudgment } from '@/bots/jevTypes';
import type { ScoredAction } from '@/bots/lookahead';
import type { Rng } from '@/engine/rng';
import type { Action, PlayerView, TokenCounts } from '@/types/game';

/** 評価の差を比べるときの、浮動小数点の誤差の許容（2.3 - 2.0 が 0.3 未満にならないようにする） */
const FLOAT_TOLERANCE = 1e-9;

/**
 * この局面で jev に聞く（先読みする）かを調べる。勝てる購入・勝ちの妨害・discard・choosePatron・
 * 手が1つだけのときは、コードだけで決まるので聞かない
 * @param view - 手番のプレイヤーから見える状態
 * @param legal - 合法手
 * @returns 聞くなら true
 */
export function needsJudgment(view: PlayerView, legal: Action[]): boolean {
  return (
    view.phase === 'action' &&
    legal.length > 1 &&
    !winningBuy(view, legal) &&
    !blockingReserve(view, legal) &&
    jevCandidates(view).length > 0
  );
}

/**
 * 手の fit。札を買う手と場の札の予約はその札の評価、宝石を取る手は、
 * その取り方で不足数が減る候補の札の評価の最大
 * @param view - 見える状態
 * @param action - 手
 * @param fits - カード ID ごとの評価
 * @returns 評価。対応する札が無ければ undefined
 */
function fitOfAction(
  view: PlayerView,
  action: Action,
  fits: JevJudgment['fits']
): number | undefined {
  /** 宝石を取ったあと、不足数が減る候補の札の評価の最大 */
  const fitOfGems = (gained: Partial<TokenCounts>): number | undefined => {
    const me = view.players[view.me];
    const tokens = { ...me.tokens };
    // 取る宝石を持ち物に足す
    for (const [token, count] of Object.entries(gained) as [keyof TokenCounts, number][]) {
      tokens[token] += count;
    }
    const values = jevCandidates(view)
      .filter((card) => shortfall({ ...me, tokens }, card) < shortfall(me, card))
      .map((card) => fits[card.id])
      .filter((fit) => fit !== undefined);
    return values.length > 0 ? Math.max(...values) : undefined;
  };

  // 手の種類ごとに、対応する札が異なる
  switch (action.type) {
    case 'buy':
      return fits[cardOfBuy(view, action).id];
    case 'reserveBoard': {
      const card = view.board[action.tier - 1][action.slot];
      return card ? fits[card.id] : undefined;
    }
    case 'takeDifferent':
      return fitOfGems(Object.fromEntries(action.colors.map((color) => [color, 1])));
    case 'takeSame':
      return fitOfGems({ [action.color]: 2 });
    default:
      return undefined;
  }
}

/**
 * 先読みで残った手から1つ選ぶ。1位と僅差の手のうち、1位より fit がはっきり高いものがあれば替える
 * @param view - 見える状態
 * @param finalists - 先読みで残った手（評価値の高い順。1つ以上）
 * @param fits - カード ID ごとの評価
 * @returns 手。1位の fit が無ければ1位の手
 */
export function chooseFinalist(
  view: PlayerView,
  finalists: readonly ScoredAction[],
  fits: JevJudgment['fits']
): Action {
  const [top] = finalists;
  const topFit = fitOfAction(view, top.action, fits);
  // 1位の評価が無ければ、比べられないので変えない
  if (topFit === undefined) {
    return top.action;
  }
  const closeValue = top.value - LOOKAHEAD.closeGap - FLOAT_TOLERANCE;
  const better = finalists.flatMap(({ action, value }) => {
    const fit = value >= closeValue ? fitOfAction(view, action, fits) : undefined;
    // 僅差で、fit の差がしきい値以上の手だけを残す
    return fit !== undefined && fit - topFit >= JEV_THRESHOLDS.scoreGap - FLOAT_TOLERANCE
      ? [{ action, fit }]
      : [];
  });
  return maxBy(better, (item) => item.fit)?.action ?? top.action;
}

/**
 * JevBot の1手を選ぶ。聞かない局面は HeuristicBot、jev の評価が無いときは先読み1位の手
 * @param view - 手番のプレイヤーから見える状態
 * @param legal - 合法手
 * @param rng - 対局の乱数（HeuristicBot の手で打つときだけ進む）
 * @param finalists - 先読みで残った手。聞かない局面では null
 * @param judgment - jev の評価値。使わないときは null
 * @returns legal の中の1手
 */
export function chooseJevAction(
  view: PlayerView,
  legal: Action[],
  rng: Rng,
  finalists: readonly ScoredAction[] | null,
  judgment: JevJudgment | null
): Action {
  // 聞かない局面で値を渡されても使わない
  if (!finalists?.length || !needsJudgment(view, legal)) {
    return heuristicBot.chooseAction(view, legal, rng);
  }
  return judgment ? chooseFinalist(view, finalists, judgment.fits) : finalists[0].action;
}
