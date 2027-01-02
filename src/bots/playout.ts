// 先読みの試し打ち用の軽い盤面。札を数値の組にして、記録も複製もせずに終局まで書き換えて進める。
// ルールはエンジンと同じ。打ち方は、勝てる購入と勝ちの妨害を先に行い、あとは札を評価して買うか
// 宝石を集めるかを決める。評価式は本プロジェクトで決め、係数は自動対局で調整した（出典なし）
import { LOOKAHEAD, PLAYOUT_POLICY } from '@/bots/jevConstants';
import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import { TAKE_DIFFERENT_COUNT } from '@/engine/actions';
import {
  BOARD_SLOTS_PER_TIER,
  MAX_RESERVED,
  MAX_TOKENS,
  TAKE_SAME_MIN_SUPPLY,
  WINNING_SCORE,
} from '@/engine/constants';
import { bonusOf, scoreOf } from '@/engine/result';
import type { Rng } from '@/engine/rng';
import { COLORS, type Card, type GameState, type TokenCounts } from '@/types/game';

/** 宝石の色の数。色は COLORS の番号で扱う */
const GEM_COLORS = COLORS.length;
/** トークンの並びでの虹石の番号 */
const RAINBOW = GEM_COLORS;

/** 1手番で相手の点数が増える最大（札1枚とパトロン1枚）。これで届かない相手は、妨害を調べない */
const MAX_GAIN =
  Math.max(...CARDS.map((card) => card.points)) +
  Math.max(...PATRONS.map((patron) => patron.points));

/** 軽い盤面の札 */
export interface SimCard {
  /** 色の番号ごとのコスト */
  readonly cost: readonly number[];
  readonly color: number;
  readonly points: number;
}

/** 軽い盤面のプレイヤー */
export interface SimPlayer {
  /** 色の番号ごとの数。末尾は虹石 */
  tokens: number[];
  /** 色の番号ごとの、買った札の枚数 */
  bonus: number[];
  points: number;
  cardCount: number;
  reserved: SimCard[];
}

/** 軽い盤面 */
export interface SimState {
  players: SimPlayer[];
  /** 色の番号ごとの数。末尾は虹石 */
  supply: number[];
  /** 段の順に並べた場。空の枠は null */
  board: (SimCard | null)[];
  /** [段-1] の山札（書き換えない） */
  decks: readonly (readonly SimCard[])[];
  /** [段-1] の、次に引く山札の位置 */
  drawn: number[];
  patrons: { requirement: readonly number[]; points: number }[];
  firstPlayer: number;
  currentPlayer: number;
  finalRound: boolean;
  turnCount: number;
  ended: boolean;
}

/** 同じ札を何度も変換しないための控え */
const simCards = new WeakMap<Card, SimCard>();

/**
 * 札を軽い盤面の形にする
 * @param card - カード
 * @returns 軽い盤面の札
 */
function toSimCard(card: Card): SimCard {
  let sim = simCards.get(card);
  // 初めての札だけ変換する
  if (!sim) {
    sim = {
      cost: COLORS.map((color) => card.cost[color]),
      color: COLORS.indexOf(card.color),
      points: card.points,
    };
    simCards.set(card, sim);
  }
  return sim;
}

/**
 * トークンの数を、色の番号の順の配列にする
 * @param tokens - トークンの数
 * @returns 配列（末尾は虹石）
 */
function toSimTokens(tokens: TokenCounts): number[] {
  return [...COLORS.map((color) => tokens[color]), tokens.rainbow];
}

/**
 * 対局の状態を軽い盤面にする
 * @param state - 手番の区切り（phase が action か ended）の状態
 * @returns 軽い盤面（元の状態とは切り離したもの）
 */
export function toSimState(state: GameState): SimState {
  return {
    players: state.players.map((player) => {
      const bonus = bonusOf(player);
      return {
        tokens: toSimTokens(player.tokens),
        bonus: COLORS.map((color) => bonus[color]),
        points: scoreOf(player),
        cardCount: player.cards.length,
        reserved: player.reserved.map(toSimCard),
      };
    }),
    supply: toSimTokens(state.supply),
    board: state.board.flatMap((row) => row.map((card) => card && toSimCard(card))),
    decks: state.decks.map((deck) => deck.map(toSimCard)),
    drawn: state.decks.map(() => 0),
    patrons: state.patrons.map((patron) => ({
      requirement: COLORS.map((color) => patron.requirement[color]),
      points: patron.points,
    })),
    firstPlayer: state.firstPlayer,
    currentPlayer: state.currentPlayer,
    finalRound: state.finalRound,
    turnCount: state.turnCount,
    ended: state.phase === 'ended',
  };
}

/**
 * 場と予約を通した番号の札。場の枠の番号の後ろに、予約が続く
 * @param sim - 盤面
 * @param player - 予約の持ち主
 * @param index - 通しの番号
 * @returns 札。空の枠なら null
 */
function cardAt(sim: SimState, player: SimPlayer, index: number): SimCard | null {
  return index < sim.board.length ? sim.board[index] : player.reserved[index - sim.board.length];
}

/**
 * 不足数を数える
 * @param player - 買うプレイヤー
 * @param card - 札
 * @returns 不足数（虹石で埋められる分を引いた数）
 */
function shortfallOf(player: SimPlayer, card: SimCard): number {
  let total = -player.tokens[RAINBOW];
  // 色ごとの不足を積み上げる
  for (let color = 0; color < GEM_COLORS; color++) {
    const missing = card.cost[color] - player.bonus[color] - player.tokens[color];
    // 足りない色だけを数える
    if (missing > 0) {
      total += missing;
    }
  }
  return total > 0 ? total : 0;
}

/**
 * 札を買った直後の点数を調べる
 * @param sim - 盤面
 * @param player - 買うプレイヤー
 * @param card - 買う札
 * @returns 買った直後の点数（受け取るパトロンを含む）
 */
function scoreAfter(sim: SimState, player: SimPlayer, card: SimCard): number {
  let patronPoints = 0;
  // 買ったあとに条件を満たすパトロンのうち、点数が最大のもの
  for (const patron of sim.patrons) {
    let met = true;
    // 全色の条件を満たすか
    for (let color = 0; color < GEM_COLORS && met; color++) {
      met = player.bonus[color] + (color === card.color ? 1 : 0) >= patron.requirement[color];
    }
    // より点の高いパトロン
    if (met && patron.points > patronPoints) {
      patronPoints = patron.points;
    }
  }
  return player.points + card.points + patronPoints;
}

/**
 * 次の手番までに手番が来る相手かを調べる
 * @param sim - 盤面
 * @param seat - 席の番号
 * @returns 手番のプレイヤーの次の手番までに手番が来る相手なら true
 */
function isRival(sim: SimState, seat: number): boolean {
  const count = sim.players.length;
  const order = (other: number) => (other - sim.firstPlayer + count) % count;
  return seat !== sim.currentPlayer && (!sim.finalRound || order(seat) > order(sim.currentPlayer));
}

/**
 * 場の枠を、山札の次の札で補充する
 * @param sim - 盤面
 * @param slot - 通しの枠の番号
 */
function refill(sim: SimState, slot: number): void {
  const tier = Math.floor(slot / BOARD_SLOTS_PER_TIER);
  const deck = sim.decks[tier];
  sim.board[slot] = sim.drawn[tier] < deck.length ? deck[sim.drawn[tier]++] : null;
}

/**
 * 場の札を予約する
 * @param sim - 盤面
 * @param slot - 通しの枠の番号
 */
function reserveAt(sim: SimState, slot: number): void {
  const player = sim.players[sim.currentPlayer];
  const card = sim.board[slot];
  // 空の枠は予約しない
  if (!card) {
    return;
  }
  player.reserved.push(card);
  refill(sim, slot);
  // 虹石が残っていれば1つ取る
  if (sim.supply[RAINBOW] > 0) {
    sim.supply[RAINBOW]--;
    player.tokens[RAINBOW]++;
  }
}

/**
 * 札を買う
 * @param sim - 盤面
 * @param index - 場と予約の通しの番号（支払える札）
 * @throws Error - その番号に札が無いとき
 */
function buyAt(sim: SimState, index: number): void {
  const player = sim.players[sim.currentPlayer];
  const card = cardAt(sim, player, index);
  // 支払える札を渡されるので通常は起きないが、型を絞り込むために確かめる
  if (!card) {
    throw new Error(`札がありません: ${index}`);
  }
  // 色ごとに宝石で払い、足りない分を虹石で払う
  for (let color = 0; color < GEM_COLORS; color++) {
    const need = Math.max(0, card.cost[color] - player.bonus[color]);
    const paid = Math.min(need, player.tokens[color]);
    player.tokens[color] -= paid;
    sim.supply[color] += paid;
    player.tokens[RAINBOW] -= need - paid;
    sim.supply[RAINBOW] += need - paid;
  }
  // 場の札は補充し、予約の札は手元から除く
  if (index < sim.board.length) {
    refill(sim, index);
  } else {
    player.reserved.splice(index - sim.board.length, 1);
  }
  player.bonus[card.color]++;
  player.points += card.points;
  player.cardCount++;
}

/**
 * 買うと勝利の点数に届く札のうち、点数の最も高いものを探す
 * @param sim - 盤面
 * @returns 場と予約の通しの番号。無ければ -1
 */
function findWinningBuy(sim: SimState): number {
  const player = sim.players[sim.currentPlayer];
  let winning = -1;
  let winningPoints = -1;
  // 支払える札を調べる
  for (let i = 0; i < sim.board.length + player.reserved.length; i++) {
    const card = cardAt(sim, player, i);
    // 支払えて、より点が高く、勝利の点数に届く札
    if (
      card &&
      shortfallOf(player, card) === 0 &&
      card.points > winningPoints &&
      scoreAfter(sim, player, card) >= WINNING_SCORE
    ) {
      winning = i;
      winningPoints = card.points;
    }
  }
  return winning;
}

/**
 * 相手が次の手番で勝利の点数に届く場の札を探す
 * @param sim - 盤面
 * @returns 予約して妨害する枠の番号。無ければ -1
 */
function findBlockingSlot(sim: SimState): number {
  // 予約の上限
  if (sim.players[sim.currentPlayer].reserved.length >= MAX_RESERVED) {
    return -1;
  }
  let slot = -1;
  let highest = 0;
  // 勝ちに届きうる相手だけを調べる
  for (let seat = 0; seat < sim.players.length; seat++) {
    const rival = sim.players[seat];
    // 届かない相手と、手番の来ない相手は除く
    if (rival.points < WINNING_SCORE - MAX_GAIN || !isRival(sim, seat)) {
      continue;
    }
    // 相手がいま買える場の札
    for (let i = 0; i < sim.board.length; i++) {
      const card = sim.board[i];
      // 支払える札だけが脅威になる
      if (card && shortfallOf(rival, card) === 0) {
        const score = scoreAfter(sim, rival, card);
        // より高い点数に届く札
        if (score >= WINNING_SCORE && score > highest) {
          slot = i;
          highest = score;
        }
      }
    }
  }
  return slot;
}

/**
 * 相手に先に買われそうかを調べる
 * @param sim - 盤面
 * @param card - 場の札
 * @returns 相手の誰かがいま買えるなら true
 */
function canRivalBuyCard(sim: SimState, card: SimCard): boolean {
  // 手番の来る相手を調べる
  for (let seat = 0; seat < sim.players.length; seat++) {
    // 支払える相手がいる
    if (isRival(sim, seat) && shortfallOf(sim.players[seat], card) === 0) {
      return true;
    }
  }
  return false;
}

/** 評価の作業用。色の番号ごとの、その色のボーナスがパトロンに近づく度合い */
const patronPull = new Float64Array(GEM_COLORS);
/** 評価の作業用。色の番号ごとの、その色のボーナスがほかの得点札に使える度合い */
const pointUse = new Float64Array(GEM_COLORS);

/**
 * 色ごとのボーナスの値打ちを見積もって、作業用の配列に入れる。
 * パトロンと得点札の点数を、そこまでに足りないボーナス（札はコスト）の数で割って足す
 * @param sim - 盤面
 * @param player - 手番のプレイヤー
 */
function estimateColorValues(sim: SimState, player: SimPlayer): void {
  patronPull.fill(0);
  pointUse.fill(0);
  // パトロンごとに、条件に足りない色へ点数を配る
  for (const { requirement, points } of sim.patrons) {
    let missing = 0;
    // 足りないボーナスの合計
    for (let color = 0; color < GEM_COLORS; color++) {
      missing += Math.max(0, requirement[color] - player.bonus[color]);
    }
    // 足りない色に足す
    for (let color = 0; color < GEM_COLORS; color++) {
      // まだ足りない色
      if (player.bonus[color] < requirement[color]) {
        patronPull[color] += points / missing;
      }
    }
  }
  // 得点のある場と予約の札ごとに、割引が効く色へ点数を配る
  for (let i = 0; i < sim.board.length + player.reserved.length; i++) {
    const card = cardAt(sim, player, i);
    // 空の枠と0点の札は数えない
    if (!card || card.points === 0) {
      continue;
    }
    const cost = payOf(player, card);
    // 支払いの要らない札には、割引が効かない
    if (cost === 0) {
      continue;
    }
    // 割引がまだ効く色に足す
    for (let color = 0; color < GEM_COLORS; color++) {
      // コストがボーナスより多い色
      if (card.cost[color] > player.bonus[color]) {
        pointUse[color] += card.points / cost;
      }
    }
  }
}

/**
 * ボーナスで割り引いたあとの、支払う数を数える
 * @param player - 買うプレイヤー
 * @param card - 札
 * @returns 支払う宝石と虹石の合計
 */
function payOf(player: SimPlayer, card: SimCard): number {
  let total = 0;
  // 色ごとの支払いを積み上げる
  for (let color = 0; color < GEM_COLORS; color++) {
    total += Math.max(0, card.cost[color] - player.bonus[color]);
  }
  return total;
}

/**
 * 足りない宝石のうち、置き場の残りと持っている虹石ではまかなえない数を数える
 * @param sim - 盤面
 * @param player - 買うプレイヤー
 * @param card - 札
 * @returns いまの置き場からは集められない数
 */
function blockedOf(sim: SimState, player: SimPlayer, card: SimCard): number {
  let total = -player.tokens[RAINBOW];
  // 置き場の残りより多く足りない分を積み上げる
  for (let color = 0; color < GEM_COLORS; color++) {
    const missing = card.cost[color] - player.bonus[color] - player.tokens[color];
    // 足りない色のうち、置き場で足りない分
    if (missing > 0 && missing > sim.supply[color]) {
      total += missing - sim.supply[color];
    }
  }
  return total > 0 ? total : 0;
}

/**
 * 札の値打ちを調べる（集める手間は含まない）。estimateColorValues のあとに呼ぶ
 * @param player - 手番のプレイヤー
 * @param card - 札
 * @param pointWeight - 点数の重み
 * @returns 値打ち（0 より大きい）
 */
function cardWorth(player: SimPlayer, card: SimCard, pointWeight: number): number {
  const { baseValue, patronWeight, pointUseWeight, gemCost, minValue } = PLAYOUT_POLICY;
  return Math.max(
    minValue,
    card.points * pointWeight +
      baseValue +
      patronWeight * patronPull[card.color] +
      pointUseWeight * pointUse[card.color] -
      gemCost * payOf(player, card)
  );
}

/** 札を選んだ結果。番号は場と予約の通しの番号で、無ければ -1 */
interface Plan {
  /** 今買う札 */
  buy: number;
  /** 早めに予約する場の枠 */
  early: number;
  /** 宝石を集める札 */
  target: number;
}

/**
 * 今すぐ買うか、早めに予約するか、宝石を集めるかを札の評価で決める
 * @param sim - 盤面
 * @returns 選んだ札
 */
function planTurn(sim: SimState): Plan {
  const player = sim.players[sim.currentPlayer];
  const {
    latePointWeight,
    effortOffset,
    effortExponent,
    blockedWeight,
    rivalFactor,
    earlyReserveMinPoints,
    earlyReserveMaxShortfall,
    buyableFactor,
  } = PLAYOUT_POLICY;
  let topPoints = 0;
  // 対局の進み具合は、いちばん高い点数で測る
  for (const { points } of sim.players) {
    topPoints = Math.max(topPoints, points);
  }
  const pointWeight = 1 + (latePointWeight * topPoints) / WINNING_SCORE;
  estimateColorValues(sim, player);

  let buy = -1;
  let buyScore = -Infinity;
  let target = -1;
  let targetScore = -Infinity;
  let solo = -1;
  let soloScore = -Infinity;
  let soloContested = false;
  // 買える札の1番目と、集める札の1番目（競争を考えるものと考えないもの）を同時に探す
  for (let i = 0; i < sim.board.length + player.reserved.length; i++) {
    const card = cardAt(sim, player, i);
    // 空の枠
    if (!card) {
      continue;
    }
    const worth = cardWorth(player, card, pointWeight);
    const short = shortfallOf(player, card);
    // すぐ買える札は、手間が無いものとして比べる
    if (short === 0) {
      const score = (worth * buyableFactor) / Math.pow(effortOffset, effortExponent);
      // より評価の高い、買える札
      if (score > buyScore) {
        buyScore = score;
        buy = i;
      }
      continue;
    }
    const effort = short + blockedOf(sim, player, card) * blockedWeight;
    const score = worth / Math.pow(effort + effortOffset, effortExponent);
    // どちらの1番目にもならない札は、相手を調べない
    if (score <= targetScore && score <= soloScore) {
      continue;
    }
    // 予約の札は相手に取られない
    const contested = i < sim.board.length && canRivalBuyCard(sim, card);
    // 競争を考えない1番目
    if (score > soloScore) {
      soloScore = score;
      solo = i;
      soloContested = contested;
    }
    const adjusted = contested ? score * rivalFactor : score;
    // 競争を考えた1番目
    if (adjusted > targetScore) {
      targetScore = adjusted;
      target = i;
    }
  }

  // 集める札より評価が低くなければ、買う
  if (buy >= 0 && buyScore >= targetScore) {
    return { buy, early: -1, target: -1 };
  }
  // 相手に取られそうな場の札は、点があり、あと少しで買えるなら先に予約する
  const wanted = soloContested ? sim.board[solo] : null;
  const early =
    wanted &&
    player.reserved.length < MAX_RESERVED &&
    wanted.points >= earlyReserveMinPoints &&
    shortfallOf(player, wanted) <= earlyReserveMaxShortfall
      ? solo
      : -1;
  return { buy: -1, early, target };
}

/**
 * 目標の札に合わせて宝石を取る。足りない色が無ければ、目標が場にあれば予約する
 * @param sim - 盤面
 * @param index - 目標の通しの番号（無ければ -1）
 * @param card - 目標の札
 * @param rng - 乱数
 */
function takeGems(sim: SimState, index: number, card: SimCard | null, rng: Rng): void {
  const player = sim.players[sim.currentPlayer];
  const needed: number[] = [];
  const others: number[] = [];
  let missingColors = 0;
  let lastMissing = -1;
  let lastAmount = 0;
  // 置き場にある色を、目標に足りる色とそれ以外に分ける
  for (let color = 0; color < GEM_COLORS; color++) {
    const need = card ? card.cost[color] - player.bonus[color] - player.tokens[color] : 0;
    // 足りない色を覚える
    if (need > 0) {
      missingColors++;
      lastMissing = color;
      lastAmount = need;
    }
    // 置き場にある色だけが取れる
    if (sim.supply[color] > 0) {
      (need > 0 ? needed : others).push(color);
    }
  }
  // 足りないのが1色で2個以上なら、同じ色を2つ取る
  if (missingColors === 1 && lastAmount >= 2 && sim.supply[lastMissing] >= TAKE_SAME_MIN_SUPPLY) {
    sim.supply[lastMissing] -= 2;
    player.tokens[lastMissing] += 2;
    return;
  }
  // 足りる色が置き場に無ければ、場の目標を予約する
  if (
    needed.length === 0 &&
    index >= 0 &&
    index < sim.board.length &&
    player.reserved.length < MAX_RESERVED
  ) {
    reserveAt(sim, index);
    return;
  }
  // 足りる色を優先して、異なる色を取る
  for (let i = 0; i < TAKE_DIFFERENT_COUNT; i++) {
    const pool = needed.length > 0 ? needed : others;
    // 取れる色が尽きた
    if (pool.length === 0) {
      break;
    }
    const [color] = pool.splice(Math.floor(rng.next() * pool.length), 1);
    sim.supply[color]--;
    player.tokens[color]++;
  }
}

/**
 * 上限を超えたトークンを戻す。目標に要らない色、余りの多い色、持っている数の多い色の順で、虹石は最後
 * @param sim - 盤面
 * @param target - 目標の札（無ければ null）
 */
function discardExcess(sim: SimState, target: SimCard | null): void {
  const player = sim.players[sim.currentPlayer];
  let total = 0;
  // 持っている数の合計
  for (const count of player.tokens) {
    total += count;
  }
  // 上限まで1つずつ戻す
  for (; total > MAX_TOKENS; total--) {
    let token: number = RAINBOW;
    let highest = -Infinity;
    // 戻す優先度の最も高い色
    for (let color = 0; color < GEM_COLORS; color++) {
      const held = player.tokens[color];
      // 持っていない色は戻せない
      if (held === 0) {
        continue;
      }
      const need = target ? Math.max(0, target.cost[color] - player.bonus[color]) : 0;
      // 3つの順位を1つの数にまとめる（持てる数より大きい桁で区切る）
      const priority = (need === 0 ? 10000 : 0) + (held - need) * 100 + held;
      // より先に戻す色
      if (priority > highest) {
        highest = priority;
        token = color;
      }
    }
    player.tokens[token]--;
    sim.supply[token]++;
  }
}

/**
 * 条件を満たすパトロンのうち、点数が最大のものを1枚受け取る
 * @param sim - 盤面
 */
function receivePatron(sim: SimState): void {
  const player = sim.players[sim.currentPlayer];
  let chosen = -1;
  // 全色の条件を満たすパトロンを探す
  for (let i = 0; i < sim.patrons.length; i++) {
    const { requirement, points } = sim.patrons[i];
    // 条件を満たし、より点が高い
    if (
      requirement.every((need, color) => player.bonus[color] >= need) &&
      (chosen < 0 || points > sim.patrons[chosen].points)
    ) {
      chosen = i;
    }
  }
  // 受け取れるパトロンがある
  if (chosen >= 0) {
    player.points += sim.patrons[chosen].points;
    sim.patrons.splice(chosen, 1);
  }
}

/**
 * 手番の行動を1つ行う
 * @param sim - 盤面
 * @param rng - 乱数
 * @returns 宝石を集めている目標の札（戻すトークンを選ぶのに使う）。無ければ null
 */
function act(sim: SimState, rng: Rng): SimCard | null {
  const winning = findWinningBuy(sim);
  // 勝てる購入
  if (winning >= 0) {
    buyAt(sim, winning);
    return null;
  }
  const blocking = findBlockingSlot(sim);
  // 勝ちの妨害
  if (blocking >= 0) {
    reserveAt(sim, blocking);
    return null;
  }
  const { buy, early, target } = planTurn(sim);
  // いちばん評価の高い札が、いま買える
  if (buy >= 0) {
    buyAt(sim, buy);
    return null;
  }
  // 相手より先に予約する
  if (early >= 0) {
    reserveAt(sim, early);
    return null;
  }
  // 予約で場が補充される前に、目標の札を控える
  const card = target < 0 ? null : cardAt(sim, sim.players[sim.currentPlayer], target);
  takeGems(sim, target, card, rng);
  return card;
}

/**
 * 1手番を進める（盤面を書き換える）
 * @param sim - 終わっていない盤面
 * @param rng - 乱数
 */
export function playTurn(sim: SimState, rng: Rng): void {
  const target = act(sim, rng);
  discardExcess(sim, target);
  receivePatron(sim);
  // 勝利の点数に届いたら、全員の手番の回数がそろうまでで終わる
  if (sim.players[sim.currentPlayer].points >= WINNING_SCORE) {
    sim.finalRound = true;
  }
  sim.turnCount++;
  sim.currentPlayer = (sim.currentPlayer + 1) % sim.players.length;
  sim.ended = sim.finalRound && sim.currentPlayer === sim.firstPlayer;
}

/**
 * 終局まで進める（盤面を書き換える）。終わらない盤面は、始めてから上限の手番数で打ち切る
 * @param sim - 盤面
 * @param rng - 乱数
 */
export function playToEnd(sim: SimState, rng: Rng): void {
  // 対局が長引いた局面からでも先を読めるように、上限は開始時点から数える
  const limit = sim.turnCount + LOOKAHEAD.maxTurns;
  // 終局か打ち切りまで
  while (!sim.ended && sim.turnCount < limit) {
    playTurn(sim, rng);
  }
}

/**
 * 盤面の評価値。勝ち（同着は人数で割る）に、点差を少しだけ足す
 * @param sim - 盤面
 * @param me - 評価する席の番号
 * @returns 評価値（大きいほどよい）
 */
export function evaluate(sim: SimState, me: number): number {
  const mine = sim.players[me];
  let beaten = false;
  let tied = 1;
  let bestRival = -Infinity;
  // 相手と比べる。同点は買った札の少ない方が上
  for (let seat = 0; seat < sim.players.length; seat++) {
    // 自分は除く
    if (seat === me) {
      continue;
    }
    const { points, cardCount } = sim.players[seat];
    bestRival = Math.max(bestRival, points);
    // 自分より上の相手がいる
    if (points > mine.points || (points === mine.points && cardCount < mine.cardCount)) {
      beaten = true;
    } else if (points === mine.points && cardCount === mine.cardCount) {
      tied++;
    }
  }
  const { marginWeight, marginCap } = LOOKAHEAD;
  const margin = Math.max(-marginCap, Math.min(marginCap, mine.points - bestRival));
  return (beaten ? 0 : 1 / tied) + marginWeight * margin;
}
