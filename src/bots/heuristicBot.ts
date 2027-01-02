// 判断の順番と評価式は本プロジェクトで決めたもの（docs/design.md 7章。出典なし）
import type { Bot } from '@/bots/types';
import { WINNING_SCORE } from '@/engine/constants';
import { bonusOf, scoreOf } from '@/engine/result';
import type { Rng } from '@/engine/rng';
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
export const BUY_POINT_WEIGHT = 3;
/** 目標のカードの評価での、パトロンへの寄与の重み */
export const TARGET_PATRON_WEIGHT = 0.5;
/** 0点でパトロンに寄与しないカードも、評価が 0 にならないようにする値 */
export const BASE_VALUE = 1;
export const TARGET_BASE_VALUE = 0.5;
/** 相手がいまの持ち物で買える（先に買われそうな）場のカードの、目標の評価に掛ける値（独自の値。出典なし） */
export const RIVAL_FACTOR = 0.5;
/** 置き場の残りでまかなえない宝石1個を、目標の評価の分母に足す重み（独自の値。出典なし） */
export const BLOCKED_GEM_WEIGHT = 1;
/** 早めに予約するカードの、点数の下限（独自の値。出典なし） */
export const EARLY_RESERVE_MIN_POINTS = 3;
/** 早めに予約するカードの、自分の不足数の上限（独自の値。出典なし） */
export const EARLY_RESERVE_MAX_SHORTFALL = 3;

/** 買う手 */
export type BuyAction = Extract<Action, { type: 'buy' }>;

/**
 * 評価が最大の要素を返す。同じ評価なら並びが先のもの
 * @param items - 候補
 * @param evaluate - 評価（大きいほどよい）。-Infinity より大きい値を返すこと（それ以下の要素は選ばれない）
 * @returns 最大の要素。候補が無ければ undefined
 */
export function maxBy<T>(items: readonly T[], evaluate: (item: T) => number): T | undefined {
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
 * その手で取れる宝石の数
 * @param action - 手
 * @returns 数。宝石を取る手でなければ 0
 */
function gemsTaken(action: Action): number {
  // 宝石を取る手だけを数える
  switch (action.type) {
    case 'takeDifferent':
      return action.colors.length;
    case 'takeSame':
      return 2;
    default:
      return 0;
  }
}

/**
 * 評価が最大の取り方のうち、取れる個数が最も多いものから1つを、乱数で選ぶ
 * （CPU 同士が同じ手に重ならないようにする）
 * @param actions - 宝石を取る手の候補
 * @param evaluate - 評価（大きいほどよい）
 * @param rng - 乱数
 * @returns 手。候補が無ければ、乱数を進めずに undefined
 */
function randomBestTake(
  actions: readonly Action[],
  evaluate: (action: Action) => number,
  rng: Rng
): Action | undefined {
  // 選ぶ手が無いのに乱数を進めないようにする
  if (actions.length === 0) {
    return undefined;
  }
  const maxValue = Math.max(...actions.map(evaluate));
  const best = actions.filter((action) => evaluate(action) === maxValue);
  // 評価が同じなら、少なく取る手は損なので外す（takeMost は評価が個数なので、ここでは何も外れない）
  const maxGems = Math.max(...best.map(gemsTaken));
  const largest = best.filter((action) => gemsTaken(action) === maxGems);
  return largest[rng.int(largest.length)];
}

/**
 * 色ごとの、買うために足りない宝石の数（虹石は考えない）
 * @param player - 買うプレイヤー
 * @param card - カード
 * @returns 色ごとの足りない数
 */
export function missingGems(player: PlayerViewPlayer, card: Card): GemCounts {
  const bonus = bonusOf(player);
  const missing: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, jet: 0 };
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
export function shortfall(player: PlayerViewPlayer, card: Card): number {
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
export function scoreAfterBuy(view: PlayerView, player: PlayerViewPlayer, card: Card): number {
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
export function patronContribution(view: PlayerView, color: Color): number {
  const bonus = bonusOf(view.players[view.me]);
  return view.patrons.filter((patron) => bonus[color] < patron.requirement[color]).length;
}

/**
 * 買う手が指すカード
 * @param view - 見える状態
 * @param action - 買う手
 * @returns カード
 * @throws Error - 手が指す位置にカードが無いとき
 */
export function cardOfBuy(view: PlayerView, action: BuyAction): Card {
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
export function winningBuy(view: PlayerView, legal: Action[]): Action | undefined {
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
 * 自分の次の手番までに手番が来る相手
 * @param view - 見える状態
 * @returns 相手の一覧
 */
function rivalsOf(view: PlayerView): PlayerViewPlayer[] {
  return view.players.filter((_, i) => i !== view.me && hasNextTurn(view, i));
}

/**
 * 相手の誰かが、いまの持ち物でそのカードを買えるか（自分の次の手番までに買われそうか）
 * @param view - 見える状態
 * @param card - 場のカード
 * @returns 買える相手がいれば true
 */
export function canRivalBuy(view: PlayerView, card: Card): boolean {
  return rivalsOf(view).some((rival) => shortfall(rival, card) === 0);
}

/**
 * 足りない宝石のうち、置き場の残りと持っている虹石ではまかなえない数
 * @param view - 見える状態
 * @param card - カード
 * @returns 自分がいまの置き場からは集められない数
 */
export function blockedGems(view: PlayerView, card: Card): number {
  const me = view.players[view.me];
  const missing = missingGems(me, card);
  const total = COLORS.reduce(
    (sum, color) => sum + Math.max(0, missing[color] - view.supply[color]),
    0
  );
  return Math.max(0, total - me.tokens.rainbow);
}

/**
 * 競争を考えない、目標としての評価。点数などの価値を、集める手間で割る
 * @param view - 見える状態
 * @param card - カード
 * @returns 評価（0 より大きい）
 */
export function soloTargetScore(view: PlayerView, card: Card): number {
  const value =
    card.points + patronContribution(view, card.color) * TARGET_PATRON_WEIGHT + TARGET_BASE_VALUE;
  const effort =
    shortfall(view.players[view.me], card) + blockedGems(view, card) * BLOCKED_GEM_WEIGHT;
  return value / (effort + 1);
}

/**
 * 場のカードと、自分の予約カード
 * @param view - 見える状態
 * @returns 目標にできるカード
 */
export function targetCandidates(view: PlayerView): Card[] {
  return [...view.board.flat(), ...(view.players[view.me].reserved ?? [])].filter(
    (card): card is Card => card !== null
  );
}

/**
 * 目標のカードを決める。場と自分の予約から、相手に先に買われそうかも含めた評価が最大のもの
 * @param view - 見える状態
 * @returns 目標のカード。場にも予約にもカードが無ければ undefined
 */
export function findTarget(view: PlayerView): Card | undefined {
  const reservedIds = new Set(view.players[view.me].reserved?.map((card) => card.id));
  return maxBy(targetCandidates(view), (card) => {
    // 自分の予約カードは、相手に取られない
    const contested = !reservedIds.has(card.id) && canRivalBuy(view, card);
    return soloTargetScore(view, card) * (contested ? RIVAL_FACTOR : 1);
  });
}

/**
 * 2. ほかのプレイヤーが次の手番で買うと勝利の点数に届くカードを、予約して妨害する
 * @param view - 見える状態
 * @param legal - 合法手（予約の上限に達していれば、予約の手は含まれない）
 * @returns 手。当てはまらなければ undefined
 */
export function blockingReserve(view: PlayerView, legal: Action[]): Action | undefined {
  const opponents = rivalsOf(view);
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
 * 買うカードの価値
 * @param view - 見える状態
 * @param card - カード
 * @returns 価値（大きいほどよい）
 */
export function buyValue(view: PlayerView, card: Card): number {
  return card.points * BUY_POINT_WEIGHT + patronContribution(view, card.color) + BASE_VALUE;
}

/**
 * 3. 買えるカードのうち、価値が最大のものを買う
 * @param view - 見える状態
 * @param legal - 合法手
 * @returns 手。当てはまらなければ undefined
 */
function bestBuy(view: PlayerView, legal: Action[]): Action | undefined {
  const buys = legal.filter((action): action is BuyAction => action.type === 'buy');
  return maxBy(buys, (action) => buyValue(view, cardOfBuy(view, action)));
}

/**
 * 予約してまで残したいカードか（点数が高く、自分もあと少しで買えて、相手に買われそう）
 * @param view - 見える状態
 * @param card - カード
 * @returns 当てはまれば true
 */
export function worthReservingEarly(view: PlayerView, card: Card): boolean {
  return (
    card.points >= EARLY_RESERVE_MIN_POINTS &&
    shortfall(view.players[view.me], card) <= EARLY_RESERVE_MAX_SHORTFALL &&
    canRivalBuy(view, card)
  );
}

/**
 * 4. 競争を考えなければ目標になるカードが、相手に次の手番で買われそうなら、先に予約する。
 * 点数が高く、自分もあと少しで買えるカードに限る
 * @param view - 見える状態
 * @param legal - 合法手（予約の上限に達していれば、予約の手は含まれない）
 * @returns 手。当てはまらなければ undefined
 */
function earlyReserve(view: PlayerView, legal: Action[]): Action | undefined {
  const wanted = maxBy(targetCandidates(view), (card) => soloTargetScore(view, card));
  // 予約してまで残したいカードでなければ、宝石を取る
  if (!wanted || !worthReservingEarly(view, wanted)) {
    return undefined;
  }
  // 自分の予約カードは場に無いので、ここでは手が見つからない
  return reserveTarget(view, legal, wanted);
}

/**
 * 5. 目標に足りない色を最も多く含む取り方を選ぶ
 * @param view - 見える状態
 * @param legal - 合法手
 * @param target - 目標のカード
 * @param rng - 乱数（足りない色の数と取れる個数が同じ取り方から選ぶ）
 * @returns 手。足りない色を取れなければ undefined
 */
export function takeForTarget(
  view: PlayerView,
  legal: Action[],
  target: Card,
  rng: Rng
): Action | undefined {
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
  return randomBestTake(
    legal.filter((action) => useful(action) > 0),
    useful,
    rng
  );
}

/**
 * 6. 目標のカードが場にあれば予約する
 * @param view - 見える状態
 * @param legal - 合法手
 * @param target - 目標のカード
 * @returns 手。予約できなければ undefined
 */
export function reserveTarget(view: PlayerView, legal: Action[], target: Card): Action | undefined {
  return legal.find(
    (action) =>
      action.type === 'reserveBoard' && view.board[action.tier - 1][action.slot]?.id === target.id
  );
}

/**
 * 7. 宝石をいちばん多く取れる手を選ぶ
 * @param legal - 合法手
 * @param rng - 乱数（同じ数の取り方から選ぶ）
 * @returns 手。宝石を取る手が無ければ undefined
 */
export function takeMost(legal: Action[], rng: Rng): Action | undefined {
  return randomBestTake(
    legal.filter((action) => gemsTaken(action) > 0),
    gemsTaken,
    rng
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
 * @param rng - 乱数
 * @returns 手
 */
function chooseTurnAction(view: PlayerView, legal: Action[], rng: Rng): Action {
  const buyOrReserve =
    winningBuy(view, legal) ??
    blockingReserve(view, legal) ??
    bestBuy(view, legal) ??
    earlyReserve(view, legal);
  // 買う手か、相手より先に予約する手があれば、それを選ぶ
  if (buyOrReserve) {
    return buyOrReserve;
  }
  const target = findTarget(view);
  const forTarget =
    target && (takeForTarget(view, legal, target, rng) ?? reserveTarget(view, legal, target));
  return forTarget ?? takeMost(legal, rng) ?? legal[0];
}

/** ルールベースの CPU。乱数は、同じ評価の宝石の取り方から1つ選ぶときだけ使う */
export const heuristicBot: Bot = {
  name: 'heuristic',
  chooseAction: (view, legal, rng) => {
    // 段階ごとに選び方が異なる
    switch (view.phase) {
      case 'discard':
        return chooseDiscard(view, legal);
      case 'choosePatron':
        return choosePatron(view, legal);
      default:
        return chooseTurnAction(view, legal, rng);
    }
  },
};
