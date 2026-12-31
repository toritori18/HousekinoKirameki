// 判断の順番と評価式は本プロジェクトで決めたもの（docs/design.md 7章。出典なし）
import type { Bot } from '@/bots/types';
import { WINNING_SCORE } from '@/engine/constants';
import { bonusOf, scoreOf } from '@/engine/result';
import {
  COLORS,
  type Action,
  type Card,
  type Color,
  type GemCounts,
  type PlayerView,
  type PlayerViewPlayer,
} from '@/types/game';

/** 買うカードの価値での、点数の重み */
const BUY_POINT_WEIGHT = 3;
/** 目標のカードの評価での、パトロンへの寄与の重み */
const TARGET_PATRON_WEIGHT = 0.5;
/** 0点でパトロンに寄与しないカードも、評価が 0 にならないようにする値 */
const BASE_VALUE = 1;
const TARGET_BASE_VALUE = 0.5;

/** 買う手 */
type BuyAction = Extract<Action, { type: 'buy' }>;

/**
 * 評価が最大の要素を返す。同じ評価なら並びが先のもの
 * @param items - 候補
 * @param evaluate - 評価（大きいほどよい）。-Infinity より大きい値を返すこと（それ以下の要素は選ばれない）
 * @returns 最大の要素。候補が無ければ undefined
 */
function maxBy<T>(items: readonly T[], evaluate: (item: T) => number): T | undefined {
  let best: T | undefined;
  let bestValue = -Infinity;
  // 厳密に大きいときだけ入れ替えて、同じ評価では先のものを残す
  for (const item of items) {
    const value = evaluate(item);
    // より評価の高い候補が見つかった
    if (value > bestValue) {
      best = item;
      bestValue = value;
    }
  }
  return best;
}

/**
 * 色ごとの、買うために足りない宝石の数（虹石は考えない）
 * @param player - 買うプレイヤー
 * @param card - カード
 * @returns 色ごとの足りない数
 */
function missingGems(player: PlayerViewPlayer, card: Card): GemCounts {
  const bonus = bonusOf(player);
  const missing: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, topaz: 0, amethyst: 0 };
  // ボーナスと持っている宝石を引いた残りが足りない分
  for (const color of COLORS) {
    missing[color] = Math.max(0, card.cost[color] - bonus[color] - player.tokens[color]);
  }
  return missing;
}

/**
 * 不足数（虹石で埋められる分を引いた、足りない宝石の合計）。0 なら買える
 * @param player - 買うプレイヤー
 * @param card - カード
 * @returns 不足数
 */
function shortfall(player: PlayerViewPlayer, card: Card): number {
  const missing = missingGems(player, card);
  const total = COLORS.reduce((sum, color) => sum + missing[color], 0);
  return Math.max(0, total - player.tokens.rainbow);
}

/**
 * カードを買った直後の点数。条件を満たすパトロンは手番の終わりに1枚受け取るので、それも数える
 * @param view - 見える状態
 * @param player - 買うプレイヤー
 * @param card - 買うカード
 * @returns 点数
 */
function scoreAfterBuy(view: PlayerView, player: PlayerViewPlayer, card: Card): number {
  const bonus = bonusOf({ cards: [...player.cards, card] });
  const patronPoints = view.patrons
    .filter((patron) => COLORS.every((color) => bonus[color] >= patron.requirement[color]))
    .map((patron) => patron.points);
  return scoreOf(player) + card.points + Math.max(0, ...patronPoints);
}

/**
 * パトロンへの寄与（その色のボーナスがまだ足りないパトロンの数）
 * @param view - 見える状態
 * @param color - 色
 * @returns パトロンの数
 */
function patronContribution(view: PlayerView, color: Color): number {
  const bonus = bonusOf(view.players[view.me]);
  return view.patrons.filter((patron) => bonus[color] < patron.requirement[color]).length;
}

/**
 * 目標のカードを決める。場と自分の予約から、点数などを不足数で割った値が最大のもの
 * @param view - 見える状態
 * @returns 目標のカード。場にも予約にもカードが無ければ undefined
 */
function findTarget(view: PlayerView): Card | undefined {
  const me = view.players[view.me];
  const candidates = [...view.board.flat(), ...(me.reserved ?? [])].filter(
    (card): card is Card => card !== null
  );
  return maxBy(candidates, (card) => {
    const value =
      card.points + patronContribution(view, card.color) * TARGET_PATRON_WEIGHT + TARGET_BASE_VALUE;
    return value / (shortfall(me, card) + 1);
  });
}

/**
 * 買う手が指すカード
 * @param view - 見える状態
 * @param action - 買う手
 * @returns カード
 * @throws Error - 手が指す位置にカードが無いとき
 */
function cardOfBuy(view: PlayerView, action: BuyAction): Card {
  const card =
    action.source === 'board'
      ? view.board[action.tier - 1][action.slot]
      : view.players[view.me].reserved?.[action.index];
  // 合法手を渡されていれば起きないが、型を絞り込むために確かめる
  if (!card) {
    throw new Error('買う手が指す位置にカードがありません');
  }
  return card;
}

/**
 * 1. 買うと勝利の点数に届くカードのうち、点数の高いものを買う
 * @param view - 見える状態
 * @param legal - 合法手
 * @returns 手。当てはまらなければ undefined
 */
function winningBuy(view: PlayerView, legal: Action[]): Action | undefined {
  const me = view.players[view.me];
  const winners = legal.filter(
    (action): action is BuyAction =>
      action.type === 'buy' && scoreAfterBuy(view, me, cardOfBuy(view, action)) >= WINNING_SCORE
  );
  return maxBy(winners, (action) => cardOfBuy(view, action).points);
}

/**
 * そのプレイヤーに、この対局でもう一度手番が来るか
 * @param view - 見える状態
 * @param player - 席の番号
 * @returns 手番が来るなら true
 */
function hasNextTurn(view: PlayerView, player: number): boolean {
  /** 先手を 0 番目としたときの、席の手番の順番 */
  const order = (seat: number) => (seat - view.firstPlayer + view.playerCount) % view.playerCount;
  // 最後の周では、自分より後の順番のプレイヤーにしか手番が来ない
  return !view.finalRound || order(player) > order(view.me);
}

/**
 * 2. ほかのプレイヤーが次の手番で買うと勝利の点数に届くカードを、予約して妨害する
 * @param view - 見える状態
 * @param legal - 合法手（予約の上限に達していれば、予約の手は含まれない）
 * @returns 手。当てはまらなければ undefined
 */
function blockingReserve(view: PlayerView, legal: Action[]): Action | undefined {
  const opponents = view.players.filter((_, i) => i !== view.me && hasNextTurn(view, i));
  /** そのカードの購入で相手が届く点数のうち最大のもの。勝利の点数に届かないカードは 0 */
  const threat = (card: Card): number =>
    Math.max(
      0,
      ...opponents
        .filter((opponent) => shortfall(opponent, card) === 0)
        .map((opponent) => scoreAfterBuy(view, opponent, card))
        .filter((score) => score >= WINNING_SCORE)
    );
  const blocks = legal.flatMap((action) => {
    // 場のカードの予約だけが妨害になる
    if (action.type !== 'reserveBoard') {
      return [];
    }
    const card = view.board[action.tier - 1][action.slot];
    const score = card ? threat(card) : 0;
    return score > 0 ? [{ action, score }] : [];
  });
  return maxBy(blocks, (block) => block.score)?.action;
}

/**
 * 3. 買えるカードのうち、価値が最大のものを買う
 * @param view - 見える状態
 * @param legal - 合法手
 * @returns 手。当てはまらなければ undefined
 */
function bestBuy(view: PlayerView, legal: Action[]): Action | undefined {
  const buys = legal.filter((action): action is BuyAction => action.type === 'buy');
  return maxBy(buys, (action) => {
    const card = cardOfBuy(view, action);
    return card.points * BUY_POINT_WEIGHT + patronContribution(view, card.color) + BASE_VALUE;
  });
}

/**
 * 4. 目標に足りない色を最も多く含む取り方を選ぶ
 * @param view - 見える状態
 * @param legal - 合法手
 * @param target - 目標のカード
 * @returns 手。足りない色を取れなければ undefined
 */
function takeForTarget(view: PlayerView, legal: Action[], target: Card): Action | undefined {
  const missing = missingGems(view.players[view.me], target);
  const missingColors = COLORS.filter((color) => missing[color] > 0);
  // 足りないのが1色で2個以上なら、同じ色を2つ取るのが早い
  if (missingColors.length === 1 && missing[missingColors[0]] >= 2) {
    const same = legal.find(
      (action) => action.type === 'takeSame' && action.color === missingColors[0]
    );
    // 置き場の個数が足りず2つ取れないときは、下の取り方から選ぶ
    if (same) {
      return same;
    }
  }
  /** 取り方に含まれる、足りない色の数 */
  const useful = (action: Action): number => {
    // 宝石を取る手だけを数える
    switch (action.type) {
      case 'takeDifferent':
        return action.colors.filter((color) => missing[color] > 0).length;
      case 'takeSame':
        return missing[action.color] > 0 ? 1 : 0;
      default:
        return 0;
    }
  };
  return maxBy(
    legal.filter((action) => useful(action) > 0),
    useful
  );
}

/**
 * 5. 目標のカードが場にあれば予約する
 * @param view - 見える状態
 * @param legal - 合法手
 * @param target - 目標のカード
 * @returns 手。予約できなければ undefined
 */
function reserveTarget(view: PlayerView, legal: Action[], target: Card): Action | undefined {
  return legal.find(
    (action) =>
      action.type === 'reserveBoard' && view.board[action.tier - 1][action.slot]?.id === target.id
  );
}

/**
 * 6. 宝石をいちばん多く取れる手を選ぶ
 * @param legal - 合法手
 * @returns 手。宝石を取る手が無ければ undefined
 */
function takeMost(legal: Action[]): Action | undefined {
  /** その手で取れる宝石の数 */
  const count = (action: Action): number => {
    // 宝石を取る手だけを数える
    switch (action.type) {
      case 'takeDifferent':
        return action.colors.length;
      case 'takeSame':
        return 2;
      default:
        return 0;
    }
  };
  return maxBy(
    legal.filter((action) => count(action) > 0),
    count
  );
}

/**
 * 戻すトークンを選ぶ。目標に要らない色、余りの多い色、持っている数の多い色の順で優先し、
 * 虹石は最後に戻す
 * @param view - 見える状態
 * @param legal - 合法手（discard）
 * @returns 手
 */
function chooseDiscard(view: PlayerView, legal: Action[]): Action {
  const me = view.players[view.me];
  const bonus = bonusOf(me);
  const target = findTarget(view);
  /** 戻す優先度。大きいほど先に戻し、配列の前の値ほど重い */
  const priority = (action: Action): number[] => {
    // 虹石はどの宝石よりも後にする
    if (action.type !== 'discard' || action.token === 'rainbow') {
      return [-Infinity, 0, 0];
    }
    const color = action.token;
    const need = target ? Math.max(0, target.cost[color] - bonus[color]) : 0;
    return [need === 0 ? 1 : 0, me.tokens[color] - need, me.tokens[color]];
  };
  const sorted = [...legal].sort((a, b) => {
    const pa = priority(a);
    const pb = priority(b);
    const i = pa.findIndex((value, index) => value !== pb[index]);
    return i < 0 ? 0 : pb[i] - pa[i];
  });
  return sorted[0];
}

/**
 * 受け取るパトロンを選ぶ。点数の高いもの、同じなら ID の順で先のもの
 * @param view - 見える状態
 * @param legal - 合法手（choosePatron）
 * @returns 手
 */
function choosePatron(view: PlayerView, legal: Action[]): Action {
  /** ID が指すパトロンの点数 */
  const points = (id: string) => view.patrons.find((patron) => patron.id === id)?.points ?? 0;
  const sorted = [...legal].sort((a, b) => {
    // このフェーズの合法手は choosePatron だけだが、型を絞り込むために確かめる
    if (a.type !== 'choosePatron' || b.type !== 'choosePatron') {
      return 0;
    }
    // 環境で順番が変わらないように、ID は localeCompare ではなく文字コードで比べる
    return points(b.patronId) - points(a.patronId) || (a.patronId < b.patronId ? -1 : 1);
  });
  return sorted[0];
}

/**
 * 手番の行動を、判断の順に選ぶ
 * @param view - 見える状態
 * @param legal - 合法手
 * @returns 手
 */
function chooseTurnAction(view: PlayerView, legal: Action[]): Action {
  const buyOrBlock =
    winningBuy(view, legal) ?? blockingReserve(view, legal) ?? bestBuy(view, legal);
  // 買うか妨害する手があれば、それを選ぶ
  if (buyOrBlock) {
    return buyOrBlock;
  }
  const target = findTarget(view);
  const forTarget =
    target && (takeForTarget(view, legal, target) ?? reserveTarget(view, legal, target));
  return forTarget ?? takeMost(legal) ?? legal[0];
}

/** ルールベースの CPU。乱数は使わない */
export const heuristicBot: Bot = {
  name: 'heuristic',
  chooseAction: (view, legal) => {
    // 段階ごとに選び方が異なる
    switch (view.phase) {
      case 'discard':
        return chooseDiscard(view, legal);
      case 'choosePatron':
        return choosePatron(view, legal);
      default:
        return chooseTurnAction(view, legal);
    }
  },
};
