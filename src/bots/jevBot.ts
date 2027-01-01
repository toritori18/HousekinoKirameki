// JevBot: jev の評価値で、HeuristicBot の順位を変える。判断の組み立ては本プロジェクトで決めたもの（docs/design.md。出典なし）
import {
  RIVAL_FACTOR,
  blockingReserve,
  buyValue,
  canRivalBuy,
  cardOfBuy,
  heuristicBot,
  maxBy,
  reserveTarget,
  soloTargetScore,
  takeForTarget,
  takeMost,
  targetCandidates,
  winningBuy,
  worthReservingEarly,
  type BuyAction,
} from '@/bots/heuristicBot';
import { jevCandidates } from '@/bots/jevCandidates';
import { JEV_THRESHOLDS } from '@/bots/jevConstants';
import type { JevJudgment } from '@/bots/jevTypes';
import type { Rng } from '@/engine/rng';
import type { Action, Card, PlayerView } from '@/types/game';

/** score の差を比べるときの、浮動小数点の誤差の許容（2.3 - 2.0 が 0.3 未満にならないようにする） */
const FLOAT_TOLERANCE = 1e-9;

/**
 * この局面で jev に聞くかを調べる。勝てる購入・勝ちの妨害・discard・choosePatron・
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
 * phase の判断に合わせて、札の点数を重くまたは軽くする
 * @param card - カード
 * @param phase - 点を取る局面である確率
 * @returns 点数を重み付けしたカード。判断なしなら元のカード
 */
function weighPoints(card: Card, phase: number): Card {
  const { phaseYes, phaseNo, scorePointWeight, buildPointWeight } = JEV_THRESHOLDS;
  // どちらとも言えない確率では、重みを変えない
  if (phase >= phaseNo && phase <= phaseYes) {
    return card;
  }
  return {
    ...card,
    points: card.points * (phase > phaseYes ? scorePointWeight : buildPointWeight),
  };
}

/**
 * HeuristicBot の順位の1番目を、fit がはっきり高い候補があれば入れ替える
 * @param items - 候補
 * @param cardOf - 候補が指すカード
 * @param base - HeuristicBot の順位の1番目
 * @param fits - カード ID ごとの評価
 * @returns 選んだ候補
 */
function preferByFit<T>(
  items: readonly T[],
  cardOf: (item: T) => Card,
  base: T,
  fits: JevJudgment['fits']
): T {
  const baseFit = fits[cardOf(base).id];
  // 1番目の評価が無ければ、比べられないので変えない
  if (baseFit === undefined) {
    return base;
  }
  const better = items.filter(
    (item) =>
      (fits[cardOf(item).id] ?? -Infinity) - baseFit >= JEV_THRESHOLDS.scoreGap - FLOAT_TOLERANCE
  );
  return maxBy(better, (item) => fits[cardOf(item).id]) ?? base;
}

/**
 * jev の評価値を使って1手を選ぶ。評価が無い（失敗した・聞かない局面）ときは HeuristicBot の手
 * @param view - 手番のプレイヤーから見える状態
 * @param legal - 合法手
 * @param rng - 乱数
 * @param judgment - jev の評価値。使わないときは null
 * @returns legal の中の1手
 */
export function chooseJevAction(
  view: PlayerView,
  legal: Action[],
  rng: Rng,
  judgment: JevJudgment | null
): Action {
  // 聞かない局面で値を渡されても使わない
  if (!judgment || !needsJudgment(view, legal)) {
    return heuristicBot.chooseAction(view, legal, rng);
  }
  const { phase, fits } = judgment;
  const itself = (card: Card): Card => card;

  const buys = legal.filter((action): action is BuyAction => action.type === 'buy');
  const bestBuyAction = maxBy(buys, (action) =>
    buyValue(view, weighPoints(cardOfBuy(view, action), phase))
  );
  // 買えるカードがあれば、その中から選ぶ
  if (bestBuyAction) {
    return preferByFit(buys, (action) => cardOfBuy(view, action), bestBuyAction, fits);
  }

  const cards = targetCandidates(view);
  const reservedIds = new Set(view.players[view.me].reserved?.map((card) => card.id));
  /** 競争を考えない目標の評価 */
  const solo = (card: Card): number => soloTargetScore(view, weighPoints(card, phase));
  /** 相手に先に買われそうかも含めた目標の評価 */
  const contested = (card: Card): number =>
    solo(card) * (!reservedIds.has(card.id) && canRivalBuy(view, card) ? RIVAL_FACTOR : 1);

  const soloBest = maxBy(cards, solo);
  const wanted = soloBest && preferByFit(cards, itself, soloBest, fits);
  const early =
    wanted && worthReservingEarly(view, wanted) ? reserveTarget(view, legal, wanted) : undefined;
  // 相手より先に残したいカードがあれば予約する
  if (early) {
    return early;
  }

  const best = maxBy(cards, contested);
  const target = best && preferByFit(cards, itself, best, fits);
  const forTarget =
    target && (takeForTarget(view, legal, target, rng) ?? reserveTarget(view, legal, target));
  return forTarget ?? takeMost(legal, rng) ?? legal[0];
}
