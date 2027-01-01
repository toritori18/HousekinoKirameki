import * as helpers from '@tests/engine/helpers';
import {
  averageActions,
  breakdownPoints,
  countFirstPlaces,
  groupTallies,
  shapeKeyOf,
  sharesBoardTarget,
  standardError,
  summarizeRounds,
  tallyCards,
  tallyPatrons,
  tallyRepeatedTakes,
  winRateByTurnOrder,
} from '@tests/evaluation/stats';
import { describe, expect, it } from 'vitest';
import type { BotKind } from '@/bots';
import type { Card, LogEntry, Patron, PlayerState, Ranking, Tier } from '@/types/game';

/** テスト用の CPU の並び。席 0 だけが heuristic */
const KINDS: readonly BotKind[] = ['heuristic', 'random', 'random'];

/**
 * 順位だけを指定して、順位表を作る
 * @param ranks - 席の順の順位
 * @returns 順位表
 */
function rankings(...ranks: number[]): Ranking[] {
  return ranks.map((rank, player) => ({ player, rank, score: 0, cardCount: 0 }));
}

/**
 * テスト用のカードを作る
 * @param id - ID
 * @param tier - 段
 * @param points - 点数
 * @returns カード
 */
function card(id: string, tier: Tier, points: number): Card {
  const cost = { ruby: 1, sapphire: 0, emerald: 0, amethyst: 0, jet: 0 };
  return { id, tier, color: 'ruby', points, cost };
}

/**
 * テスト用のパトロンを作る
 * @param id - ID
 * @returns パトロン
 */
function patron(id: string): Patron {
  const requirement = { ruby: 3, sapphire: 0, emerald: 0, amethyst: 0, jet: 0 };
  return { id, points: 3, requirement };
}

/**
 * 持ち物を指定してプレイヤーを作る
 * @param cards - 買ったカード
 * @param patrons - 受け取ったパトロン
 * @returns プレイヤー
 */
function player(cards: Card[] = [], patrons: Patron[] = []): PlayerState {
  const tokens = { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, jet: 0, rainbow: 0 };
  return { tokens, cards, patrons, reserved: [] };
}

describe('countFirstPlaces', () => {
  it('単独1位と同率1位を分けて、種類ごとに数える', () => {
    const counts = countFirstPlaces([
      { kinds: KINDS, result: rankings(1, 2, 3) },
      // heuristic と random の同率
      { kinds: KINDS, result: rankings(1, 1, 3) },
      // random 2席の同率
      { kinds: KINDS, result: rankings(3, 1, 1) },
    ]);
    expect(counts.heuristic).toEqual({ seats: 1, soloGames: 1, tiedGames: 1, tiedSeats: 1 });
    expect(counts.random).toEqual({ seats: 2, soloGames: 0, tiedGames: 2, tiedSeats: 3 });
  });
});

describe('winRateByTurnOrder', () => {
  it('先手から数えた位置に、同率を人数で割って足す', () => {
    const rates = winRateByTurnOrder([
      // 先手が席 1 なので、席 0 は3番手
      { state: { firstPlayer: 1 }, result: rankings(1, 2, 3) },
      // 先手が席 0。席 0 と 1 が半分ずつ
      { state: { firstPlayer: 0 }, result: rankings(1, 1, 3) },
    ]);
    expect(rates).toEqual([0.25, 0.25, 0.5]);
  });
});

describe('standardError', () => {
  it('sqrt(p(1-p)/n) を返す', () => {
    expect(standardError(0.5, 100)).toBeCloseTo(0.05);
  });
});

describe('summarizeRounds', () => {
  it('手番の数を人数で割って、平均・最小・最大を出す', () => {
    const players = [player(), player()];
    const summary = summarizeRounds([
      { state: { turnCount: 10, players } },
      { state: { turnCount: 20, players } },
    ]);
    expect(summary).toEqual({ average: 7.5, min: 5, max: 10 });
  });
});

describe('breakdownPoints', () => {
  it('段とパトロンに分けて合計する', () => {
    const players = [
      player([card('t1-ruby-1', 1, 1), card('t3-ruby-1', 3, 4)], [patron('p-a')]),
      player([card('t2-ruby-1', 2, 2)]),
    ];
    expect(breakdownPoints([{ state: { players } }])).toEqual({
      tiers: { 1: 1, 2: 2, 3: 4 },
      patrons: 3,
    });
  });
});

describe('tallyCards と groupTallies', () => {
  it('山札に残ったカードを分母から除き、形ごとにまとめる', () => {
    const bought = card('t1-ruby-1', 1, 0);
    const shown = card('t1-jet-1', 1, 0);
    const hidden = card('t1-ruby-2', 1, 0);
    const cards = [bought, shown, hidden];
    const tallies = tallyCards(
      [{ state: { players: [player([bought])], decks: [[hidden], [], []] } }],
      cards
    );
    expect(tallies.get('t1-ruby-2')).toEqual({ taken: 0, offered: 0 });
    expect([...groupTallies(tallies, cards, shapeKeyOf)]).toEqual([
      ['t1-1', { taken: 1, offered: 2 }],
      ['t1-2', { taken: 0, offered: 0 }],
    ]);
  });
});

describe('tallyPatrons', () => {
  it('残った分と獲得された分を公開の回数にする', () => {
    const tallies = tallyPatrons([
      { state: { patrons: [patron('p-a')], players: [player([], [patron('p-b')])] } },
      { state: { patrons: [], players: [player([], [patron('p-a')])] } },
    ]);
    expect(tallies.get('p-a')).toEqual({ taken: 1, offered: 2 });
    expect(tallies.get('p-b')).toEqual({ taken: 1, offered: 1 });
  });
});

describe('averageActions', () => {
  it('種類ごとに、1席の1局あたりの回数を出す', () => {
    const log: LogEntry[] = [
      { player: 0, action: { type: 'reserveBoard', tier: 1, slot: 0 } },
      { player: 0, action: { type: 'buy', source: 'reserved', index: 0 } },
      { player: 0, action: { type: 'buy', source: 'board', tier: 1, slot: 0 } },
      { player: 1, action: { type: 'reserveDeck', tier: 2 } },
      { player: 1, action: { type: 'discard', token: 'ruby' } },
      { player: 2, action: { type: 'discard', token: 'jet' } },
      { player: 2, action: { type: 'pass' } },
    ];
    const averages = averageActions([{ kinds: KINDS, state: { log } }]);
    expect(averages.heuristic).toEqual({
      reserveBoard: 1,
      reserveDeck: 0,
      buyReserved: 1,
      pass: 0,
      discard: 0,
    });
    expect(averages.random).toEqual({
      reserveBoard: 0,
      reserveDeck: 0.5,
      buyReserved: 0,
      pass: 0.5,
      discard: 1,
    });
  });
});

describe('sharesBoardTarget', () => {
  const goal = helpers.card('goal', { points: 3, cost: helpers.gems({ emerald: 2 }) });
  const other = helpers.card('other', { points: 3, cost: helpers.gems({ jet: 2 }) });
  const board = [[goal, other], [], []];

  it('ほかの席が同じ場のカードを目標にしていれば true', () => {
    expect(sharesBoardTarget(helpers.makeState({ board }), 0, [1])).toBe(true);
  });

  it('ほかの席の目標が違えば false', () => {
    // 席 1 は黒玉を持っているので、other を目標にする
    const players = [helpers.player(), helpers.player({ tokens: helpers.tokens({ jet: 1 }) })];
    expect(sharesBoardTarget(helpers.makeState({ board, players }), 0, [1])).toBe(false);
  });

  it('自分の予約カードが目標なら、数える対象にしないので null', () => {
    const players = [
      helpers.player({ reserved: [{ ...goal, id: 'mine', points: 5 }] }),
      helpers.player(),
    ];
    expect(sharesBoardTarget(helpers.makeState({ board, players }), 0, [1])).toBeNull();
  });
});

describe('tallyRepeatedTakes', () => {
  it('直前の別の席の HeuristicBot と同じ宝石の取り方を数える', () => {
    const kinds: readonly BotKind[] = ['heuristic', 'heuristic', 'random'];
    const same: LogEntry['action'] = { type: 'takeSame', color: 'ruby' };
    const log: LogEntry[] = [
      { player: 0, action: same },
      // RandomBot の手と、トークンを戻す手は飛ばして比べる
      { player: 2, action: { type: 'takeSame', color: 'jet' } },
      { player: 0, action: { type: 'discard', token: 'ruby' } },
      { player: 1, action: same },
      { player: 0, action: { type: 'takeSame', color: 'jet' } },
      { player: 1, action: { type: 'pass' } },
      // 直前が宝石を取る手でないので、比べる対象にしない
      { player: 0, action: same },
    ];
    expect(tallyRepeatedTakes([{ kinds, state: { log } }])).toEqual({ taken: 1, offered: 2 });
  });
});

describe('tallyRepeatedTakes の周の指定', () => {
  it('指定した周の手番だけを数え、戻す手は手番に数えない', () => {
    const kinds: readonly BotKind[] = ['heuristic', 'heuristic'];
    const same: LogEntry['action'] = { type: 'takeSame', color: 'ruby' };
    const log: LogEntry[] = [
      { player: 0, action: same },
      { player: 0, action: { type: 'discard', token: 'ruby' } },
      { player: 1, action: same },
      // 2周目の2手
      { player: 0, action: { type: 'takeSame', color: 'jet' } },
      { player: 1, action: { type: 'takeSame', color: 'jet' } },
      // 3周目は数えない
      { player: 0, action: { type: 'takeSame', color: 'jet' } },
    ];
    const games = [{ kinds, state: { log } }];
    expect(tallyRepeatedTakes(games, 2)).toEqual({ taken: 2, offered: 3 });
    expect(tallyRepeatedTakes(games)).toEqual({ taken: 3, offered: 4 });
  });
});
