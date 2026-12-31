import { bonusCards, card, gems, makeState, patron, player, tokens } from '@tests/engine/helpers';
import { describe, expect, it } from 'vitest';
import { heuristicBot } from '@/bots';
import { createRng, getPlayerView, legalActions } from '@/engine';
import type { Action, Card, GameState, Tier } from '@/types/game';

/**
 * 手番のプレイヤーとして HeuristicBot に1手を選ばせる
 * @param state - 状態
 * @returns 選んだ手
 */
function choose(state: GameState): Action {
  const view = getPlayerView(state, state.currentPlayer);
  return heuristicBot.chooseAction(view, legalActions(state), createRng(1));
}

/**
 * 高くて買えないカードだけの場を作り、指定した枠を差し替える
 * @param cards - 1段目の左から置くカード
 * @returns 場
 */
function board(...cards: Card[]): (Card | null)[][] {
  /** その段の、誰にも買えない高いカードを作る */
  const expensive = (tier: Tier, slot: number) =>
    card(`x${tier}-${slot}`, { tier, cost: gems({ amethyst: 7, topaz: 7 }) });
  const tiers: Tier[] = [1, 2, 3];
  return tiers.map((tier) =>
    [0, 1, 2, 3].map((slot) => (tier === 1 ? cards[slot] : undefined) ?? expensive(tier, slot))
  );
}

/** 予約の上限まで持っている、誰にも買えないカード */
const fullReserved = [0, 1, 2].map((i) => card(`r${i}`, { cost: gems({ amethyst: 7, topaz: 7 }) }));

/** 買うと15点に届くまで、あと3点のプレイヤーの持ち物 */
const twelvePoints = [card('scored', { points: 12, color: 'topaz' })];

describe('HeuristicBot の判断', () => {
  it('勝てる購入を選ぶ', () => {
    const state = makeState({
      players: [player({ cards: twelvePoints, tokens: tokens({ sapphire: 3 }) }), player()],
      board: board(card('one', { points: 1 }), card('win', { points: 3 })),
    });
    expect(choose(state)).toEqual({ type: 'buy', source: 'board', tier: 1, slot: 1 });
  });

  it('相手が勝てるカードを予約して妨害する', () => {
    const state = makeState({
      players: [player(), player({ cards: twelvePoints, tokens: tokens({ emerald: 3 }) })],
      board: board(
        card('free', { cost: gems() }),
        card('threat', { points: 3, cost: gems({ emerald: 3 }) })
      ),
    });
    expect(choose(state)).toEqual({ type: 'reserveBoard', tier: 1, slot: 1 });
  });

  it('最後の周で相手の手番が来ないときは妨害しない', () => {
    const state = makeState({
      players: [player(), player({ cards: twelvePoints, tokens: tokens({ emerald: 3 }) })],
      board: board(
        card('free', { cost: gems() }),
        card('threat', { points: 3, cost: gems({ emerald: 3 }) })
      ),
      firstPlayer: 1,
      finalRound: true,
    });
    expect(choose(state)).toEqual({ type: 'buy', source: 'board', tier: 1, slot: 0 });
  });

  it('自分の予約が3枚なら妨害しない', () => {
    const state = makeState({
      players: [
        player({ reserved: fullReserved }),
        player({ cards: twelvePoints, tokens: tokens({ emerald: 3 }) }),
      ],
      board: board(
        card('free', { cost: gems() }),
        card('threat', { points: 3, cost: gems({ emerald: 3 }) })
      ),
    });
    expect(choose(state)).toEqual({ type: 'buy', source: 'board', tier: 1, slot: 0 });
  });

  it('価値が最大のカードを買う', () => {
    const state = makeState({
      board: board(card('zero', { cost: gems() }), card('two', { points: 2, cost: gems() })),
    });
    expect(choose(state)).toEqual({ type: 'buy', source: 'board', tier: 1, slot: 1 });
  });

  it('目標に足りない色を多く含む取り方を選ぶ', () => {
    const state = makeState({
      board: board(card('goal', { points: 1, cost: gems({ emerald: 1, topaz: 1, amethyst: 1 }) })),
    });
    expect(choose(state)).toEqual({
      type: 'takeDifferent',
      colors: ['emerald', 'topaz', 'amethyst'],
    });
  });

  it('足りないのが1色で2個以上なら、同じ色を2つ取る', () => {
    const state = makeState({ board: board(card('goal', { cost: gems({ emerald: 2 }) })) });
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'emerald' });
  });

  it('足りない色を取れないときは、目標を予約する', () => {
    const state = makeState({
      board: board(card('goal', { cost: gems({ emerald: 2 }) })),
      supply: tokens({ ruby: 4, sapphire: 4, topaz: 4, rainbow: 5 }),
    });
    expect(choose(state)).toEqual({ type: 'reserveBoard', tier: 1, slot: 0 });
  });

  it('目標に向けた手が無ければ、宝石をいちばん多く取る', () => {
    // 置き場が紅玉だけなので、合法手の先頭は1個取る手になる
    const state = makeState({
      players: [player({ reserved: fullReserved }), player()],
      board: board(card('goal', { cost: gems({ emerald: 2 }) })),
      supply: tokens({ ruby: 4 }),
    });
    expect(legalActions(state)[0]).toEqual({ type: 'takeDifferent', colors: ['ruby'] });
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'ruby' });
  });

  it('ほかに行える手が無ければ pass', () => {
    const state = makeState({
      players: [player({ reserved: fullReserved }), player()],
      board: board(),
      supply: tokens(),
    });
    expect(choose(state)).toEqual({ type: 'pass' });
  });

  it('同じ評価の手は、合法手の並び順で先のものを選ぶ', () => {
    const state = makeState({
      board: board(card('a', { cost: gems() }), card('b', { cost: gems() })),
    });
    const view = getPlayerView(state, state.currentPlayer);
    const legal = legalActions(state);
    expect(heuristicBot.chooseAction(view, legal, createRng(1))).toEqual({
      type: 'buy',
      source: 'board',
      tier: 1,
      slot: 0,
    });
    // 並びを逆にすると、先になる側が選ばれる
    expect(heuristicBot.chooseAction(view, [...legal].reverse(), createRng(1))).toEqual({
      type: 'buy',
      source: 'board',
      tier: 1,
      slot: 1,
    });
  });

  it('discard では、目標に要らない色を戻す', () => {
    const state = makeState({
      players: [player({ tokens: tokens({ ruby: 3, emerald: 6, rainbow: 2 }) }), player()],
      board: board(card('goal', { points: 3, cost: gems({ emerald: 7 }) })),
      phase: 'discard',
    });
    expect(choose(state)).toEqual({ type: 'discard', token: 'ruby' });
  });

  it('discard では、虹石を最後に戻す', () => {
    const state = makeState({
      players: [player({ tokens: tokens({ emerald: 1, rainbow: 10 }) }), player()],
      board: board(card('goal', { cost: gems({ emerald: 7, ruby: 7 }) })),
      phase: 'discard',
    });
    expect(choose(state)).toEqual({ type: 'discard', token: 'emerald' });
  });

  it('choosePatron では、点数の高いもの、同じなら ID の順で先のもの', () => {
    const base = {
      players: [player({ cards: bonusCards('ruby', 4) }), player()],
      phase: 'choosePatron' as const,
      patronChoices: ['pb', 'pa'],
    };
    const patrons = [patron('pb', { ruby: 4 }), patron('pa', { ruby: 4 })];
    expect(choose(makeState({ ...base, patrons }))).toEqual({
      type: 'choosePatron',
      patronId: 'pa',
    });
    patrons[0] = { ...patrons[0], points: 4 };
    expect(choose(makeState({ ...base, patrons }))).toEqual({
      type: 'choosePatron',
      patronId: 'pb',
    });
  });
});
