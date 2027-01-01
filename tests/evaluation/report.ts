// 集計の結果を Markdown にする。2回実行して同じ内容になるように、日時などは入れない
import {
  averageActions,
  breakdownPoints,
  countFirstPlaces,
  groupTallies,
  shapeKeyOf,
  standardError,
  summarizeRounds,
  tallyCards,
  tallyPatrons,
  tallyRepeatedTakes,
  winRateByTurnOrder,
  OPENING_ROUNDS,
  type GameRecord,
  type Tally,
} from '@tests/evaluation/stats';
import type { BotKind } from '@/bots';
import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import { TIERS } from '@/engine/constants';
import { COLORS, type Card } from '@/types/game';

/** 表に出す CPU の種類の順 */
const KINDS: readonly BotKind[] = ['heuristic', 'random'];

/** 1つの編成の評価の条件と結果 */
export interface Evaluation {
  /** HeuristicBot の数（残りは RandomBot） */
  heuristicCount: number;
  playerCount: number;
  /** 打ち切らずに終わった対局 */
  games: readonly GameRecord[];
  /** 打ち切って集計から除いた対局の数 */
  truncatedCount: number;
}

/**
 * 割合を百分率の文字列にする
 * @param value - 割合
 * @returns 小数第1位までの百分率
 */
function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/**
 * 分子と分母を、表の3列（率・分子・分母）にする
 * @param tally - 分子と分母
 * @returns 列の値。分母が 0 のときの率は「-」
 */
function tallyCells({ taken, offered }: Tally): string[] {
  return [offered > 0 ? percent(taken / offered) : '-', String(taken), String(offered)];
}

/**
 * Markdown の表を作る
 * @param header - 見出し
 * @param rows - 行
 * @returns 表
 */
function table(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

/**
 * 1位率の表
 * @param games - 対局の記録
 * @returns 表
 */
function firstPlaceTable(games: readonly GameRecord[]): string {
  const counts = countFirstPlaces(games);
  const rows = KINDS.flatMap((kind) => {
    const count = counts[kind];
    // 出ていない種類の行は作らない
    if (!count) {
      return [];
    }
    const seatGames = games.length * count.seats;
    return [
      [
        kind,
        String(count.seats),
        percent(count.soloGames / games.length),
        percent(count.tiedGames / games.length),
        percent(count.soloGames / seatGames),
        percent(count.tiedSeats / seatGames),
      ],
    ];
  });
  return table(
    ['CPU', '席数', '単独1位', '同率1位', '単独1位（1席あたり）', '同率1位（1席あたり）'],
    rows
  );
}

/**
 * 手番順ごとの1位率の表
 * @param games - 対局の記録
 * @param withError - 標準誤差の列を出すなら true
 * @returns 表
 */
function turnOrderTable(games: readonly GameRecord[], withError: boolean): string {
  const rows = winRateByTurnOrder(games).map((rate, order) => [
    `${order + 1}番手`,
    percent(rate),
    ...(withError ? [percent(standardError(rate, games.length))] : []),
  ]);
  return table(['手番順', '1位率', ...(withError ? ['標準誤差'] : [])], rows);
}

/**
 * 対局の長さと点数のまとめの表
 * @param games - 対局の記録
 * @returns 表
 */
function summaryTable(games: readonly GameRecord[]): string {
  const rounds = summarizeRounds(games);
  const winningScore =
    games.reduce(
      (sum, game) => sum + (game.result.find((entry) => entry.rank === 1)?.score ?? 0),
      0
    ) / games.length;
  const players = games.flatMap((game) => game.state.players);
  const cardCount = players.reduce((sum, player) => sum + player.cards.length, 0) / players.length;
  return table(
    ['項目', '値'],
    [
      ['周の数の平均', rounds.average.toFixed(2)],
      ['周の数の最小', String(rounds.min)],
      ['周の数の最大', String(rounds.max)],
      ['1位の点数の平均', winningScore.toFixed(2)],
      ['1人あたりの購入枚数の平均', cardCount.toFixed(2)],
    ]
  );
}

/**
 * 得点の内訳の表
 * @param games - 対局の記録
 * @returns 表
 */
function breakdownTable(games: readonly GameRecord[]): string {
  const { tiers, patrons } = breakdownPoints(games);
  const total = TIERS.reduce((sum, tier) => sum + tiers[tier], patrons);
  return table(
    ['出どころ', '割合'],
    [
      ...TIERS.map((tier) => [`${tier}段`, percent(tiers[tier] / total)]),
      ['パトロン', percent(patrons / total)],
    ]
  );
}

/**
 * 段ごと・色ごと・形ごとの購入率の表
 * @param games - 対局の記録
 * @returns 見出しと表
 */
function cardSections(games: readonly GameRecord[]): string[] {
  const tallies = tallyCards(games, CARDS);
  const header = ['購入率', '購入', '場に出た・予約'];
  /** 分け方ごとの表の行 */
  const rows = (keyOf: (card: Card) => string, extra: (key: string) => string[] = () => []) =>
    [...groupTallies(tallies, CARDS, keyOf)].map(([key, tally]) => [
      key,
      ...extra(key),
      ...tallyCells(tally),
    ]);
  /** 形の名前から、コストの合計と点数を引く（同じ形なら色が違っても同じ） */
  const shapeInfo = (key: string): string[] => {
    const card = CARDS.find((candidate) => shapeKeyOf(candidate) === key);
    // 形の名前はカードから作っているので通常は起きないが、型を絞り込むために確かめる
    if (!card) {
      throw new Error(`形がありません: ${key}`);
    }
    return [String(COLORS.reduce((sum, color) => sum + card.cost[color], 0)), String(card.points)];
  };
  return [
    '### 段ごと',
    table(
      ['段', ...header],
      rows((card) => `${card.tier}段`)
    ),
    '### 色ごと',
    table(
      ['色', ...header],
      rows((card) => card.color)
    ),
    '### 形ごと',
    table(['形', 'コスト合計', '点数', ...header], rows(shapeKeyOf, shapeInfo)),
  ];
}

/**
 * パトロンごとの獲得率の表
 * @param games - 対局の記録
 * @returns 表
 */
function patronTable(games: readonly GameRecord[]): string {
  const tallies = tallyPatrons(games);
  const rows = PATRONS.map((patron) => [
    patron.id,
    ...tallyCells(tallies.get(patron.id) ?? { taken: 0, offered: 0 }),
  ]);
  return table(['パトロン', '獲得率', '獲得', '公開'], rows);
}

/**
 * 予約などの回数の表
 * @param games - 対局の記録
 * @returns 表
 */
function actionTable(games: readonly GameRecord[]): string {
  const averages = averageActions(games);
  const rows = KINDS.flatMap((kind) => {
    const average = averages[kind];
    // 出ていない種類の行は作らない
    if (!average) {
      return [];
    }
    const { reserveBoard, reserveDeck, buyReserved, pass, discard } = average;
    return [
      [kind, ...[reserveBoard, reserveDeck, buyReserved, pass, discard].map((v) => v.toFixed(2))],
    ];
  });
  return table(
    ['CPU', '予約（場）', '予約（山札）', '予約カードの購入', 'パス', '戻したトークン'],
    rows
  );
}

/**
 * HeuristicBot 同士の動きの重なりの表
 * @param games - 対局の記録
 * @returns 表
 */
function overlapTable(games: readonly GameRecord[]): string {
  /** 対局ごとの数を足し合わせる */
  const total = (tallyOf: (game: GameRecord) => Tally | undefined): Tally =>
    games.reduce(
      (sum, game) => ({
        taken: sum.taken + (tallyOf(game)?.taken ?? 0),
        offered: sum.offered + (tallyOf(game)?.offered ?? 0),
      }),
      { taken: 0, offered: 0 }
    );
  const targets = total((game) => game.sharedTargets);
  const openingTargets = total((game) => game.openingSharedTargets);
  const opening = `最初の${OPENING_ROUNDS}周`;
  return table(
    ['項目', '割合', '該当', '対象'],
    [
      ['ほかの HeuristicBot と同じ場のカードを目標にした', ...tallyCells(targets)],
      ['直前の HeuristicBot と同じ宝石の取り方をした', ...tallyCells(tallyRepeatedTakes(games))],
      [`${opening}: 同じ場のカードを目標にした`, ...tallyCells(openingTargets)],
      [
        `${opening}: 直前と同じ宝石の取り方をした`,
        ...tallyCells(tallyRepeatedTakes(games, OPENING_ROUNDS)),
      ],
    ]
  );
}

/**
 * 1つの編成の結果を Markdown にする
 * @param evaluation - 条件と結果
 * @returns Markdown の全文
 */
export function renderReport({
  heuristicCount,
  playerCount,
  games,
  truncatedCount,
}: Evaluation): string {
  const title = `# 評価: HeuristicBot ${heuristicCount}体・RandomBot ${playerCount - heuristicCount}体`;
  const counts = `集計した対局: ${games.length}局（打ち切って除いた対局: ${truncatedCount}局）`;
  // すべて打ち切った場合は、割る数が無いので集計しない
  if (games.length === 0) {
    return `${title}\n\n${counts}\n`;
  }
  // 偏りが偶然かどうかは、全員が同じ CPU の編成で見る
  const allHeuristic = heuristicCount === playerCount;
  return `${[
    title,
    counts,
    'HeuristicBot が複数のときは常に隣り合う席に置き、席は1局ごとに1つずつずらす。',
    '## 1. CPU の種類ごとの1位率',
    '単独1位・同率1位は、その種類の席が当てはまった対局の割合。同率1位は両方の種類に数えることがある。',
    firstPlaceTable(games),
    '## 2. 手番順ごとの1位率',
    `同率1位は、1位の人数で割って数える。${allHeuristic ? '同率を人数で割っているため、標準誤差は近似。' : ''}`,
    turnOrderTable(games, allHeuristic),
    '## 3. 対局の長さと点数',
    summaryTable(games),
    '## 4. 得点の内訳（全員の合計）',
    breakdownTable(games),
    '## 5. カードの購入率',
    '分母は、全カードから終局時の山札の残りを除いた枚数（場に出たか予約された枚数）。',
    ...cardSections(games),
    '## 6. パトロンの獲得率',
    patronTable(games),
    '## 7. 予約・パス・トークンを戻した回数（1席の1局あたりの平均）',
    actionTable(games),
    '## 8. HeuristicBot 同士の重なり',
    '目標は、HeuristicBot が場のカードを目標にして行動を選ぶ時点ごとに、ほかの HeuristicBot の席がそれぞれの視点で選ぶものと比べる（目標が予約カードの手番は除く）。宝石の取り方は、直前に行動した別の席の HeuristicBot の手も宝石を取る手だった場合に、その手と比べる。最初の2周は、各プレイヤーの最初の2手番。',
    overlapTable(games),
  ].join('\n\n')}\n`;
}
