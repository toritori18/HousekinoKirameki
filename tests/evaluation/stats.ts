// CPU 同士の対局の結果を集計する純粋な関数
import type { BotKind } from '@/bots';
import { findTarget } from '@/bots/heuristicBot';
import { getPlayerView } from '@/engine/view';
import type { Card, GameState, LogEntry, Ranking, Tier } from '@/types/game';

/** 集計に使う、1局の終局の状態の項目 */
export type FinalState = Pick<
  GameState,
  'firstPlayer' | 'turnCount' | 'players' | 'decks' | 'patrons' | 'log'
>;

/** 序盤として分けて数える、最初の周の数（暫定値。出典なし） */
export const OPENING_ROUNDS = 2;

/** 1局の記録 */
export interface GameRecord {
  /** 席の順の CPU の種類 */
  kinds: readonly BotKind[];
  state: FinalState;
  result: readonly Ranking[];
  /**
   * HeuristicBot が場のカードを目標にして行動を選んだ回数（offered）と、
   * そのうち目標がほかの席と同じだった回数（taken）
   */
  sharedTargets?: Tally;
  /** sharedTargets のうち、最初の OPENING_ROUNDS 周の分 */
  openingSharedTargets?: Tally;
}

/** CPU の種類ごとの1位の数 */
export interface FirstPlaceCount {
  /** 対局ごとの席の数 */
  seats: number;
  /** その種類の席が単独1位だった対局の数 */
  soloGames: number;
  /** その種類の席が同率1位に含まれた対局の数 */
  tiedGames: number;
  /** 同率1位になった、その種類の席の延べ数 */
  tiedSeats: number;
}

/** 手番の周の数のまとめ */
export interface RoundSummary {
  average: number;
  min: number;
  max: number;
}

/** 得点の出どころごとの合計 */
export interface PointsBreakdown {
  tiers: Record<Tier, number>;
  patrons: number;
}

/** 分子と分母 */
export interface Tally {
  /** 買われた（獲得された）回数 */
  taken: number;
  /** 場に出るなどして、対象になった回数 */
  offered: number;
}

/** 1人が打った手のうち、数えるもの */
export interface ActionCounts {
  reserveBoard: number;
  reserveDeck: number;
  buyReserved: number;
  pass: number;
  discard: number;
}

/**
 * CPU の種類ごとに、単独1位と同率1位を数える
 * @param games - 対局の記録（どの対局も、種類ごとの席の数は同じであること）
 * @returns 種類ごとの数。対局に出ていない種類は含まない
 */
export function countFirstPlaces(
  games: readonly Pick<GameRecord, 'kinds' | 'result'>[]
): Partial<Record<BotKind, FirstPlaceCount>> {
  const counts: Partial<Record<BotKind, FirstPlaceCount>> = {};
  // 対局ごとに、1位の席の種類を数える
  for (const { kinds, result } of games) {
    const winners = result.filter((entry) => entry.rank === 1).map((entry) => kinds[entry.player]);
    // 出ている種類をすべて対象にする（1位が無い種類も 0 で残す）
    for (const kind of new Set(kinds)) {
      const count = (counts[kind] ??= {
        seats: kinds.filter((other) => other === kind).length,
        soloGames: 0,
        tiedGames: 0,
        tiedSeats: 0,
      });
      const winningSeats = winners.filter((winner) => winner === kind).length;
      // この種類が1位にいない対局は数えない
      if (winningSeats === 0) {
        continue;
      }
      // 1位が1人だけなら単独、複数なら同率
      if (winners.length === 1) {
        count.soloGames += 1;
      } else {
        count.tiedGames += 1;
        count.tiedSeats += winningSeats;
      }
    }
  }
  return counts;
}

/**
 * 先手から数えた手番順ごとの1位率。同率は1位の人数で割って分ける
 * @param games - 対局の記録（1局以上で、人数はすべて同じであること）
 * @returns 手番順（添字 0 が先手）ごとの1位率
 */
export function winRateByTurnOrder(
  games: readonly { state: Pick<FinalState, 'firstPlayer'>; result: readonly Ranking[] }[]
): number[] {
  const shares = Array.from({ length: games[0]?.result.length ?? 0 }, () => 0);
  // 対局ごとに、1位の分け前を手番順の位置に足す
  for (const { state, result } of games) {
    const winners = result.filter((entry) => entry.rank === 1);
    // 同率の1位は、1勝を人数で分ける
    for (const winner of winners) {
      const order = (winner.player - state.firstPlayer + result.length) % result.length;
      shares[order] += 1 / winners.length;
    }
  }
  return shares.map((share) => share / games.length);
}

/**
 * 割合の標準誤差（二項分布の標準誤差。出典なし）
 * @param p - 割合
 * @param n - 試行の数
 * @returns sqrt(p(1-p)/n)
 */
export function standardError(p: number, n: number): number {
  return Math.sqrt((p * (1 - p)) / n);
}

/**
 * 終局までの周の数（手番の数 ÷ 人数）の平均・最小・最大
 * @param games - 対局の記録（1局以上）
 * @returns 周の数のまとめ
 */
export function summarizeRounds(
  games: readonly { state: Pick<FinalState, 'turnCount' | 'players'> }[]
): RoundSummary {
  const rounds = games.map(({ state }) => state.turnCount / state.players.length);
  return {
    average: rounds.reduce((sum, value) => sum + value, 0) / rounds.length,
    min: Math.min(...rounds),
    max: Math.max(...rounds),
  };
}

/**
 * 全員の得点を、カードの段とパトロンに分けて合計する
 * @param games - 対局の記録
 * @returns 出どころごとの点数の合計
 */
export function breakdownPoints(
  games: readonly { state: Pick<FinalState, 'players'> }[]
): PointsBreakdown {
  const total: PointsBreakdown = { tiers: { 1: 0, 2: 0, 3: 0 }, patrons: 0 };
  // 全対局の全員の持ち物を足していく
  for (const player of games.flatMap(({ state }) => state.players)) {
    // カードの点数は段ごとに分ける
    for (const card of player.cards) {
      total.tiers[card.tier] += card.points;
    }
    // パトロンの点数はまとめる
    for (const patron of player.patrons) {
      total.patrons += patron.points;
    }
  }
  return total;
}

/**
 * カードごとに、買われた回数と、場に出たか予約された回数を数える。
 * 終局時の山札に残っていないカードを、場に出たか予約されたとみなす
 * @param games - 対局の記録
 * @param cards - 対局で使ったカードの一覧
 * @returns カードの ID ごとの数
 */
export function tallyCards(
  games: readonly { state: Pick<FinalState, 'players' | 'decks'> }[],
  cards: readonly Card[]
): Map<string, Tally> {
  const tallies = new Map<string, Tally>(cards.map((card) => [card.id, { taken: 0, offered: 0 }]));
  // 対局ごとに、山札の残りと購入を調べる
  for (const { state } of games) {
    const inDeck = new Set(state.decks.flat().map((card) => card.id));
    const bought = new Set(state.players.flatMap((player) => player.cards.map((card) => card.id)));
    // 全カードについて、分母と分子を足す
    for (const [id, tally] of tallies) {
      tally.offered += inDeck.has(id) ? 0 : 1;
      tally.taken += bought.has(id) ? 1 : 0;
    }
  }
  return tallies;
}

/**
 * カードごとの数を、指定した分け方でまとめる
 * @param tallies - カードの ID ごとの数
 * @param cards - カードの一覧
 * @param keyOf - カードが属する組の名前
 * @returns 組の名前ごとの合計（cards に現れた順）
 */
export function groupTallies(
  tallies: ReadonlyMap<string, Tally>,
  cards: readonly Card[],
  keyOf: (card: Card) => string
): Map<string, Tally> {
  const groups = new Map<string, Tally>();
  // カードを1枚ずつ、属する組に足す
  for (const card of cards) {
    const key = keyOf(card);
    const group = groups.get(key) ?? { taken: 0, offered: 0 };
    group.taken += tallies.get(card.id)?.taken ?? 0;
    group.offered += tallies.get(card.id)?.offered ?? 0;
    groups.set(key, group);
  }
  return groups;
}

/**
 * カードの形の名前。ID `t{段}-{色}-{番号}` から色を除いたもの
 * @param card - カード
 * @returns `t{段}-{番号}`
 */
export function shapeKeyOf(card: Card): string {
  const [tier, , index] = card.id.split('-');
  return `${tier}-${index}`;
}

/**
 * パトロンごとに、公開された回数と獲得された回数を数える。
 * 公開された分は、終局時に残った分と獲得された分の合計
 * @param games - 対局の記録
 * @returns パトロンの ID ごとの数
 */
export function tallyPatrons(
  games: readonly { state: Pick<FinalState, 'players' | 'patrons'> }[]
): Map<string, Tally> {
  const tallies = new Map<string, Tally>();
  /** そのパトロンの数。初めてなら作る */
  const tallyOf = (id: string): Tally => {
    const tally = tallies.get(id) ?? { taken: 0, offered: 0 };
    tallies.set(id, tally);
    return tally;
  };
  // 対局ごとに、残ったパトロンと獲得されたパトロンを数える
  for (const { state } of games) {
    // 残った分は公開だけ
    for (const patron of state.patrons) {
      tallyOf(patron.id).offered += 1;
    }
    // 獲得された分は公開と獲得の両方
    for (const patron of state.players.flatMap((player) => player.patrons)) {
      const tally = tallyOf(patron.id);
      tally.offered += 1;
      tally.taken += 1;
    }
  }
  return tallies;
}

/**
 * CPU の種類ごとに、1席の1局あたりの手の回数の平均を出す
 * @param games - 対局の記録
 * @returns 種類ごとの平均。対局に出ていない種類は含まない
 */
export function averageActions(
  games: readonly { kinds: readonly BotKind[]; state: Pick<FinalState, 'log'> }[]
): Partial<Record<BotKind, ActionCounts>> {
  const totals: Partial<Record<BotKind, ActionCounts>> = {};
  const seats: Partial<Record<BotKind, number>> = {};
  /** その種類の合計。初めてなら作る */
  const totalOf = (kind: BotKind): ActionCounts =>
    (totals[kind] ??= { reserveBoard: 0, reserveDeck: 0, buyReserved: 0, pass: 0, discard: 0 });
  // 対局ごとに、席の数と手の回数を足す
  for (const { kinds, state } of games) {
    // 手が1回も無い種類も 0 で残すため、席を先に数える
    for (const kind of kinds) {
      totalOf(kind);
      seats[kind] = (seats[kind] ?? 0) + 1;
    }
    // 記録から、数える対象の手を拾う
    for (const { player, action } of state.log) {
      const total = totalOf(kinds[player]);
      // 予約・予約カードの購入・パス・トークンを戻す手だけを数える
      switch (action.type) {
        case 'reserveBoard':
        case 'reserveDeck':
        case 'pass':
        case 'discard':
          total[action.type] += 1;
          break;
        case 'buy':
          total.buyReserved += action.source === 'reserved' ? 1 : 0;
          break;
      }
    }
  }
  // 合計を、その種類が座った席の延べ数で割る
  for (const [kind, total] of Object.entries(totals) as [BotKind, ActionCounts][]) {
    // 項目ごとに平均にする
    for (const key of Object.keys(total) as (keyof ActionCounts)[]) {
      total[key] /= seats[kind] ?? 1;
    }
  }
  return totals;
}

/**
 * その席の目標のカードが場にあり、ほかの席が自分の視点で選ぶ目標と同じか
 * @param state - 手を選ぶ時点の状態
 * @param seat - 手を選ぶ席
 * @param others - 比べる席（HeuristicBot のほかの席）
 * @returns 1つ以上の席と同じなら true、どの席とも違えば false。その席の目標が場のカードでなければ null
 */
export function sharesBoardTarget(
  state: GameState,
  seat: number,
  others: readonly number[]
): boolean | null {
  /** その席が目標にするカードの ID */
  const targetId = (player: number) => findTarget(getPlayerView(state, player))?.id;
  const id = targetId(seat);
  // 予約したカードは本人にしか見えず、重なりようが無いので、数える対象にしない
  if (!state.board.flat().some((card) => card !== null && card.id === id)) {
    return null;
  }
  return others.some((other) => targetId(other) === id);
}

/**
 * 直前に手を選んだ、別の席の HeuristicBot と同じ宝石の取り方をした数を数える。
 * トークンを戻す手とパトロンを選ぶ手は、直前の手に数えない。直前の手も宝石を取る手のときだけ比べる
 * @param games - 対局の記録
 * @param rounds - 数える最初の周の数（省略時は対局の全体）
 * @returns offered は宝石を取る手どうしを比べた数、taken はそのうち同じ取り方だった数
 */
export function tallyRepeatedTakes(
  games: readonly { kinds: readonly BotKind[]; state: Pick<FinalState, 'log'> }[],
  rounds = Infinity
): Tally {
  const tally: Tally = { taken: 0, offered: 0 };
  /** 宝石を取る手か */
  const isTake = ({ type }: LogEntry['action']) => type === 'takeDifferent' || type === 'takeSame';
  // 対局ごとに、HeuristicBot の手を順に比べる
  for (const { kinds, state } of games) {
    // 1回の手番の行動は1つなので、戻す手とパトロンを除いた記録の数が手番の数になる
    const turns = state.log
      .filter(({ action }) => action.type !== 'discard' && action.type !== 'choosePatron')
      .slice(0, rounds * kinds.length)
      .filter(({ player }) => kinds[player] === 'heuristic');
    // 1つ前の手と組にして比べる
    for (let i = 1; i < turns.length; i++) {
      const { player, action } = turns[i];
      const previous = turns[i - 1];
      // 取り方どうしだけを比べる。自分の手どうしは比べない（HeuristicBot が1体の編成）
      if (!isTake(action) || !isTake(previous.action) || previous.player === player) {
        continue;
      }
      tally.offered += 1;
      // 取り方の色の並びは合法手で決まっているので、手をそのまま比べられる
      tally.taken += JSON.stringify(previous.action) === JSON.stringify(action) ? 1 : 0;
    }
  }
  return tally;
}
