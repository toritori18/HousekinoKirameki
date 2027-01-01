import { spreadSeed } from '@tests/bots/seeds';
import { bonusCards, card, gems, makeState, patron, player, tokens } from '@tests/engine/helpers';
import { describe, expect, it, vi } from 'vitest';
import { heuristicBot } from '@/bots';
import { findTarget } from '@/bots/heuristicBot';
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
    card(`x${tier}-${slot}`, { tier, cost: gems({ jet: 7, amethyst: 7 }) });
  const tiers: Tier[] = [1, 2, 3];
  return tiers.map((tier) =>
    [0, 1, 2, 3].map((slot) => (tier === 1 ? cards[slot] : undefined) ?? expensive(tier, slot))
  );
}

/** 予約の上限まで持っている、誰にも買えないカード */
const fullReserved = [0, 1, 2].map((i) => card(`r${i}`, { cost: gems({ jet: 7, amethyst: 7 }) }));

/** 買うと15点に届くまで、あと3点のプレイヤーの持ち物 */
const twelvePoints = [card('scored', { points: 12, color: 'amethyst' })];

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
      board: board(card('goal', { points: 1, cost: gems({ emerald: 1, amethyst: 1, jet: 1 }) })),
    });
    expect(choose(state)).toEqual({
      type: 'takeDifferent',
      colors: ['emerald', 'amethyst', 'jet'],
    });
  });

  it('足りないのが1色で2個以上なら、同じ色を2つ取る', () => {
    const state = makeState({ board: board(card('goal', { cost: gems({ emerald: 2 }) })) });
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'emerald' });
  });

  it('足りない色を取れないときは、目標を予約する', () => {
    const state = makeState({
      board: board(card('goal', { cost: gems({ emerald: 2 }) })),
      supply: tokens({ ruby: 4, sapphire: 4, amethyst: 4, rainbow: 5 }),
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

/**
 * 手番のプレイヤーの目標のカードの ID を返す
 * @param state - 状態
 * @returns 目標のカードの ID
 */
function targetId(state: GameState): string | undefined {
  return findTarget(getPlayerView(state, state.currentPlayer))?.id;
}

describe('HeuristicBot の目標と競争', () => {
  /** 競争が無ければ目標になる、翠玉が要る2点のカード */
  const hot = card('hot', { points: 2, cost: gems({ emerald: 2 }) });
  /** 次に目標になる、黒玉が要る1点のカード */
  const calm = card('calm', { points: 1, cost: gems({ jet: 2 }) });
  /** 翠玉を持っていて、hot を買える相手 */
  const rival = player({ tokens: tokens({ emerald: 2 }) });

  it('相手が先に買えるカードを目標から外す', () => {
    expect(targetId(makeState({ board: board(hot, calm) }))).toBe('hot');
    const state = makeState({ players: [player(), rival], board: board(hot, calm) });
    expect(targetId(state)).toBe('calm');
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'jet' });
  });

  it('最後の周で手番の来ない相手は、競争に数えない', () => {
    const state = makeState({
      players: [player(), rival],
      board: board(hot, calm),
      firstPlayer: 1,
      finalRound: true,
    });
    expect(targetId(state)).toBe('hot');
  });

  it('自分の予約カードは、相手が買える持ち物でも評価を下げない', () => {
    const state = makeState({
      players: [player({ reserved: [hot] }), rival],
      board: board(calm),
    });
    expect(targetId(state)).toBe('hot');
  });

  it('どのカードも相手が買えるときでも、目標を決める', () => {
    const rich = player({ tokens: tokens({ emerald: 7, amethyst: 7, jet: 7 }) });
    const state = makeState({ players: [player(), rich], board: board(hot, calm) });
    expect(targetId(state)).toBe('hot');
  });

  it('置き場に無い色が要るカードを避ける', () => {
    const emerald = card('emerald', { points: 1, cost: gems({ emerald: 2 }) });
    const state = makeState({
      board: board(emerald, calm),
      supply: tokens({ ruby: 4, sapphire: 4, amethyst: 4, jet: 4, rainbow: 5 }),
    });
    expect(targetId(state)).toBe('calm');
  });

  it('まかなえない数からは、置き場ではなく自分の持っている虹石を引く', () => {
    const emerald = card('emerald', { points: 1, cost: gems({ emerald: 2 }) });
    /** 虹石を1個持ち、置き場に翠玉が無い状態で、黒玉が要る2点のカードと比べる */
    const withJet = (jet: number) =>
      makeState({
        players: [player({ tokens: tokens({ rainbow: 1 }) }), player()],
        board: board(emerald, card('jet', { points: 2, cost: gems({ jet }) })),
        supply: tokens({ ruby: 4, sapphire: 4, amethyst: 4, jet: 7, rainbow: 4 }),
      });
    // 置き場の虹石を引くと、emerald が目標になってしまう
    expect(targetId(withJet(4))).toBe('jet');
    // 虹石をまったく引かないと、jet が目標になってしまう
    expect(targetId(withJet(6))).toBe('emerald');
  });
});

describe('HeuristicBot の早めの予約', () => {
  /** 価値の高いカード。翠玉を1個持っていれば、あと2個で買える */
  const prize = card('prize', { points: 3, cost: gems({ emerald: 3 }) });
  const me = player({ tokens: tokens({ emerald: 1 }) });
  const rival = player({ tokens: tokens({ emerald: 3 }) });

  it('価値の高い目標が相手に取られそうなら、宝石を取る前に予約する', () => {
    const state = makeState({ players: [me, rival], board: board(prize) });
    expect(choose(state)).toEqual({ type: 'reserveBoard', tier: 1, slot: 0 });
  });

  it('相手が買えるカードでも、0.5 を掛けない評価で最大なら早めに予約する', () => {
    // prize は 0.5 を掛けると calm より低くなるので、目標は calm になる
    const calm = card('calm', { points: 1, cost: gems({ jet: 1 }) });
    const state = makeState({ players: [me, rival], board: board(prize, calm) });
    expect(targetId(state)).toBe('calm');
    expect(choose(state)).toEqual({ type: 'reserveBoard', tier: 1, slot: 0 });
  });

  it('相手が買えなければ予約せず、宝石を取る', () => {
    const state = makeState({ players: [me, player()], board: board(prize) });
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'emerald' });
  });

  it('自分の予約が3枚なら予約しない', () => {
    const state = makeState({
      players: [{ ...me, reserved: fullReserved }, rival],
      board: board(prize),
    });
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'emerald' });
  });

  it('点数が低いカードは予約しない', () => {
    const state = makeState({
      players: [me, rival],
      board: board({ ...prize, points: 2 }),
    });
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'emerald' });
  });

  it('自分がまだ遠いカードは予約しない', () => {
    const state = makeState({
      players: [player(), player({ tokens: tokens({ emerald: 4 }) })],
      board: board({ ...prize, cost: gems({ emerald: 4 }) }),
    });
    expect(choose(state)).toEqual({ type: 'takeSame', color: 'emerald' });
  });
});

describe('HeuristicBot の同じ評価の取り方', () => {
  /**
   * シードごとに選ぶ手を集める
   * @param state - 状態
   * @returns 10個のシードで選んだ手（JSON）
   */
  function choices(state: GameState): string[] {
    const view = getPlayerView(state, state.currentPlayer);
    return Array.from({ length: 10 }, (_, i) =>
      JSON.stringify(heuristicBot.chooseAction(view, legalActions(state), createRng(spreadSeed(i))))
    );
  }

  /** 目標に向けた取り方が複数ある状態と、目標の色が無く最も多く取る手が複数ある状態 */
  const cases = [
    {
      name: '目標に向けた取り方',
      state: makeState({ board: board(card('goal', { cost: gems({ emerald: 1 }) })) }),
    },
    {
      name: '最も多く取る手',
      state: makeState({
        players: [player({ reserved: fullReserved }), player()],
        board: board(card('goal', { cost: gems({ emerald: 2 }) })),
        supply: tokens({ ruby: 1, sapphire: 1, amethyst: 1, jet: 1 }),
      }),
    },
  ];

  it.each(cases)('$name は、シードで変わり、同じシードなら同じ', ({ state }) => {
    const first = choices(state);
    expect(new Set(first).size).toBeGreaterThan(1);
    expect(choices(state)).toEqual(first);
  });

  it('足りない色の数が同じなら、取れる個数が多い手を選ぶ', () => {
    // takeSame の翠玉も足りない色を1つ含むが、2個しか取れない
    const state = makeState({ board: board(card('goal', { cost: gems({ emerald: 1 }) })) });
    for (const choice of choices(state)) {
      const action = JSON.parse(choice) as Action;
      expect(action.type === 'takeDifferent' && action.colors.includes('emerald')).toBe(true);
      expect(action.type === 'takeDifferent' && action.colors).toHaveLength(3);
    }
  });
});

describe('HeuristicBot の乱数', () => {
  /** 翠玉が2個要るカードだけを買える可能性がある場 */
  const goal = board(card('goal', { cost: gems({ emerald: 2 }) }));

  it.each([
    {
      name: '宝石を取る手が1つも無い',
      state: makeState({
        players: [player({ reserved: fullReserved }), player()],
        board: goal,
        supply: tokens(),
      }),
    },
    {
      name: '足りない色を取れず、目標を予約する',
      state: makeState({
        board: goal,
        supply: tokens({ ruby: 4, sapphire: 4, amethyst: 4, rainbow: 5 }),
      }),
    },
  ])('$name ときは、乱数を進めない', ({ state }) => {
    const rng = { next: vi.fn(() => 0), int: vi.fn(() => 0) };
    heuristicBot.chooseAction(getPlayerView(state, state.currentPlayer), legalActions(state), rng);
    expect(rng.next).not.toHaveBeenCalled();
    expect(rng.int).not.toHaveBeenCalled();
  });
});
