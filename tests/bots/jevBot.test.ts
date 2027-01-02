import { spreadSeed } from '@tests/bots/seeds';
import { card, gems, makeState, player, tokens } from '@tests/engine/helpers';
import { describe, expect, it, vi } from 'vitest';
import { heuristicBot } from '@/bots';
import * as jevBot from '@/bots/jevBot';
import { chooseFinalist, chooseJevAction, needsJudgment } from '@/bots/jevBot';
import { jevCandidates } from '@/bots/jevCandidates';
import { chooseJevMove, type JevMoveOptions } from '@/bots/jevClient';
import { JEV_MAX_CANDIDATES } from '@/bots/jevConstants';
import {
  JEV_PREFERENCES,
  jevPreferenceOf,
  lookaheadSeedOf,
  type JevJudgment,
} from '@/bots/jevTypes';
import { lookahead, type ScoredAction } from '@/bots/lookahead';
import {
  actionKey,
  applyAction,
  createGame,
  createRng,
  getPlayerView,
  legalActions,
  shuffle,
} from '@/engine';
import type { Action, Card, GameState, Tier } from '@/types/game';

/**
 * 誰にも買えないカードの場の左に、指定したカードを置く
 * @param cards - 1段目の左から置くカード
 * @returns 場
 */
function board(...cards: Card[]): (Card | null)[][] {
  return ([1, 2, 3] as Tier[]).map((tier) =>
    [0, 1, 2, 3].map(
      (slot) =>
        (tier === 1 ? cards[slot] : undefined) ??
        card(`x${tier}-${slot}`, { tier, cost: gems({ jet: 7, amethyst: 7 }) })
    )
  );
}

/** 手番のプレイヤーから見える状態と合法手 */
function turnOf(state: GameState) {
  return { view: getPlayerView(state, state.currentPlayer), legal: legalActions(state) };
}

/** 先読みの回数（テストを速くする） */
const BUDGET = 20;

/** 対局を通すテストで先読みに渡す手の数（全部渡すと時間がかかる） */
const SAMPLED = 4;

/**
 * 候補すべてに同じ評価を付け、指定したカードだけ変える
 * @param state - 状態
 * @param overrides - 変える評価
 * @returns 評価値
 */
function judge(state: GameState, overrides: Record<string, number> = {}): JevJudgment {
  const fits = Object.fromEntries(jevCandidates(turnOf(state).view).map(({ id }) => [id, 1]));
  return { fits: { ...fits, ...overrides } };
}

/** 2枚とも買える局面 */
const twoBuys = () =>
  makeState({
    players: [player({ tokens: tokens({ sapphire: 3 }) }), player()],
    board: board(card('low'), card('high', { points: 1 })),
  });

/** 何も持っていない最初の局面（宝石を取る） */
const takeTurn = () => createGame({ playerCount: 4, seed: spreadSeed(3) });

/** 1段目の左の札と、その右の札を買う手 */
const BUY_FIRST: Action = { type: 'buy', source: 'board', tier: 1, slot: 0 };
const BUY_SECOND: Action = { type: 'buy', source: 'board', tier: 1, slot: 1 };

/**
 * 先読みで残った手を作る
 * @param entries - 手と評価値（高い順）
 * @returns 残った手
 */
const finalistsOf = (...entries: [Action, number][]): ScoredAction[] =>
  entries.map(([action, value]) => ({ action, value }));

describe('chooseFinalist', () => {
  const state = twoBuys();
  const { view } = turnOf(state);
  /** 2番目の評価値と fit を変えて選ぶ */
  const pick = (value: number, fit: number) =>
    chooseFinalist(
      view,
      finalistsOf([BUY_SECOND, 0.5], [BUY_FIRST, value]),
      judge(state, { low: fit }).fits
    );

  it('僅差で fit の差がしきい値以上なら、手を替える', () => {
    expect(pick(0.47, 1.3)).toEqual(BUY_FIRST);
  });

  it('fit の差が 0.3 未満なら、1位の手のまま', () => {
    expect(pick(0.5, 1.29)).toEqual(BUY_SECOND);
  });

  it('僅差でなければ、fit がどれだけ高くても替えない', () => {
    expect(pick(0.469, 3)).toEqual(BUY_SECOND);
  });

  it('1位の手に評価が無ければ替えない', () => {
    const finalists = finalistsOf([{ type: 'reserveDeck', tier: 1 }, 0.5], [BUY_FIRST, 0.5]);
    expect(chooseFinalist(view, finalists, judge(state, { low: 3 }).fits)).toEqual({
      type: 'reserveDeck',
      tier: 1,
    });
  });

  it.each<[string, Action]>([
    ['場の札の予約', { type: 'reserveBoard', tier: 1, slot: 1 }],
    ['不足数が減る宝石の取り方（1色ずつ）', { type: 'takeDifferent', colors: ['emerald'] }],
    ['不足数が減る宝石の取り方（同じ色2個）', { type: 'takeSame', color: 'emerald' }],
  ])('%sは、対象の札の fit で比べる', (_name, action) => {
    const game = makeState({
      board: board(card('blue'), card('green', { cost: gems({ emerald: 3 }) })),
    });
    const top: Action = { type: 'takeDifferent', colors: ['sapphire'] };
    const chosen = chooseFinalist(
      turnOf(game).view,
      finalistsOf([top, 0.5], [action, 0.5]),
      judge(game, { green: 3 }).fits
    );
    expect(chosen).toEqual(action);
  });

  it('不足数が減る札の無い取り方は、評価が無いので選ばない', () => {
    const game = makeState({ board: board(card('blue')) });
    const top: Action = { type: 'takeDifferent', colors: ['sapphire'] };
    const finalists = finalistsOf([top, 0.5], [{ type: 'takeSame', color: 'ruby' }, 0.5]);
    expect(chooseFinalist(turnOf(game).view, finalists, judge(game).fits)).toEqual(top);
  });
});

describe('JevBot の判断', () => {
  it('jev の評価が無ければ、先読み1位の手', () => {
    const { view, legal } = turnOf(twoBuys());
    const finalists = finalistsOf([BUY_FIRST, 0.5], [BUY_SECOND, 0.4]);
    expect(chooseJevAction(view, legal, createRng(1), finalists, null)).toEqual(BUY_FIRST);
  });

  it('聞かない局面は、HeuristicBot と同じ手で、乱数の使い方も同じ', () => {
    const state = makeState({
      phase: 'discard',
      players: [player({ tokens: tokens({ ruby: 4, jet: 4, emerald: 3 }) }), player()],
    });
    const { view, legal } = turnOf(state);
    const a = createRng(7);
    const b = createRng(7);
    const expected = heuristicBot.chooseAction(view, legal, b);
    expect(chooseJevAction(view, legal, a, null, null)).toEqual(expected);
    expect(a.next()).toBe(b.next());
  });

  it('どんな評価値でも、合法手を返して対局が進む', () => {
    let state = createGame({ playerCount: 4, seed: spreadSeed(0) });
    const rng = createRng(1);
    const values = createRng(100);
    // 終わらない対局は打ち切る
    while (state.phase !== 'ended' && state.turnCount < 500) {
      const { view, legal } = turnOf(state);
      const fits = Object.fromEntries(jevCandidates(view).map(({ id }) => [id, values.next() * 3]));
      const finalists = needsJudgment(view, legal)
        ? lookahead(view, shuffle(legal, createRng(state.turnCount)).slice(0, SAMPLED), {
            seed: state.turnCount + 1,
            budget: BUDGET,
          })
        : null;
      const action = chooseJevAction(view, legal, rng, finalists, { fits });
      expect(legal.map(actionKey)).toContain(actionKey(action));
      state = applyAction(state, action);
    }
    expect(state.phase).toBe('ended');
  });

  it('候補は上限までで、自分の予約を含む', () => {
    const reserved = [0, 1, 2].map((i) => card(`r${i}`, { cost: gems({ jet: 7, amethyst: 7 }) }));
    const state = makeState({ players: [player({ reserved }), player()] });
    const ids = jevCandidates(turnOf(state).view).map(({ id }) => id);
    expect(ids).toHaveLength(JEV_MAX_CANDIDATES);
    expect(ids).toEqual(expect.arrayContaining(['r0', 'r1', 'r2']));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('勝てる購入・discard では jev に聞かない', () => {
    const winning = makeState({
      players: [
        player({
          cards: [card('scored', { points: 14, color: 'jet' })],
          tokens: tokens({ sapphire: 3 }),
        }),
        player(),
      ],
      board: board(card('win', { points: 1 })),
    });
    const discard = makeState({
      phase: 'discard',
      players: [player({ tokens: tokens({ ruby: 4, jet: 4, emerald: 3 }) }), player()],
    });
    for (const state of [winning, discard]) {
      const { view, legal } = turnOf(state);
      expect(needsJudgment(view, legal)).toBe(false);
    }
  });
});

describe('jevPreferenceOf', () => {
  const seeds = Array.from({ length: 100 }, (_, i) => spreadSeed(i));
  const assign = (seed: number) => [1, 2, 3].map((seat) => jevPreferenceOf(seed, seat));

  it('同じシードなら同じ割り当てになる', () => {
    for (const seed of seeds) {
      expect(assign(seed)).toEqual(assign(seed));
    }
  });

  it.each([1, 2, 3])('対局を重ねると、席%iに3つの好みがすべて出る', (seat) => {
    const seen = new Set(seeds.map((seed) => jevPreferenceOf(seed, seat)));
    expect(seen).toEqual(new Set(JEV_PREFERENCES));
  });

  it('同じ対局の jev 同士で、好みが重なることも重ならないこともある', () => {
    // 席1・2の好みが同じかどうか
    const same = new Set(
      seeds.map((seed) => jevPreferenceOf(seed, 1) === jevPreferenceOf(seed, 2))
    );
    expect(same).toEqual(new Set([true, false]));
  });
});

describe('lookaheadSeedOf', () => {
  it('同じ対局の手番ごとに違い、同じ引数なら同じになる', () => {
    const seeds = Array.from({ length: 100 }, (_, turn) => lookaheadSeedOf(1, turn));
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(lookaheadSeedOf(1, 0)).toBe(seeds[0]);
  });
});

/**
 * 決まった応答を返す fetch
 * @param body - 本文
 * @param status - 状態コード
 * @returns fetch の代わり
 */
const respond =
  (body: unknown, status = 200): typeof fetch =>
  async () =>
    new Response(JSON.stringify(body), { status });

describe('chooseJevMove', () => {
  /** chooseJevMove の引数 */
  const options = (
    state: GameState,
    fetcher: typeof fetch,
    signal?: AbortSignal
  ): JevMoveOptions => ({
    ...turnOf(state),
    rng: createRng(5),
    preference: 'points' as const,
    signal: signal ?? new AbortController().signal,
    delayMs: 0,
    lookaheadSeed: 9,
    budget: BUDGET,
    fetcher,
  });

  /** options と同じシード・回数の先読み */
  const finalistsFor = (state: GameState) => {
    const { view, legal } = turnOf(state);
    return lookahead(view, legal, { seed: 9, budget: BUDGET });
  };

  it('先読みで残った手から、応答の評価値で手を決める', async () => {
    const state = takeTurn();
    const judgment = judge(state, { [jevCandidates(turnOf(state).view)[0].id]: 3 });
    const move = await chooseJevMove(options(state, respond(judgment)));
    expect(move).toEqual({
      action: chooseFinalist(turnOf(state).view, finalistsFor(state), judgment.fits),
      jev: 'used',
    });
  });

  it.each<[string, typeof fetch]>([
    ['エラーの応答', respond({ error: 'upstream' }, 502)],
    ['評価が欠けた応答', respond({ fits: {} })],
    ['形の違う応答', respond({ fits: null })],
    ['通信の失敗', async () => Promise.reject(new TypeError('failed'))],
    ['JSON でない応答', async () => new Response('<html>')],
  ])('%sなら先読み1位の手で打ち、対局の乱数は進めない', async (_name, fetcher) => {
    const state = takeTurn();
    const rng = createRng(5);
    const move = await chooseJevMove({ ...options(state, fetcher), rng });
    expect(move).toEqual({ action: finalistsFor(state)[0].action, jev: 'failed' });
    expect(rng.next()).toBe(createRng(5).next());
  });

  it('先読みが例外を投げても、HeuristicBot の手で打って failed を返す', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const state = takeTurn();
    const { view, legal } = turnOf(state);
    // 行動の段階では打てない手を混ぜて、先読みの適用で例外を起こす
    const broken: Action[] = [...legal, { type: 'discard', token: 'ruby' }];
    const move = await chooseJevMove({
      ...options(state, respond(judge(state))),
      legal: broken,
    });
    expect(move).toEqual({
      action: heuristicBot.chooseAction(view, broken, createRng(5)),
      jev: 'failed',
    });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('手の選択が例外を投げても、HeuristicBot の手で打って failed を返す', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    // 先読みが成功したあとの例外は、盤面や応答からは起こせないので、選ぶ関数を差し替える
    const choose = vi.spyOn(jevBot, 'chooseJevAction').mockImplementation(() => {
      throw new Error('broken');
    });
    const state = takeTurn();
    const { view, legal } = turnOf(state);
    const move = await chooseJevMove(options(state, respond(judge(state))));
    expect(choose).toHaveBeenCalled();
    expect(move).toEqual({
      action: heuristicBot.chooseAction(view, legal, createRng(5)),
      jev: 'failed',
    });
    expect(log).toHaveBeenCalled();
    choose.mockRestore();
    log.mockRestore();
  });

  it('聞かない手番では呼ばず、not-asked を返す', async () => {
    const state = makeState({
      phase: 'discard',
      players: [player({ tokens: tokens({ ruby: 4, jet: 4, emerald: 3 }) }), player()],
    });
    const fetcher = vi.fn();
    const move = await chooseJevMove(options(state, fetcher));
    expect(move?.jev).toBe('not-asked');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('記録を除いた見える状態と好みだけを送る', async () => {
    let sent: unknown;
    const state = takeTurn();
    await chooseJevMove(
      options(state, async (_url, init) => {
        sent = JSON.parse(String(init?.body));
        return new Response('{}', { status: 500 });
      })
    );
    expect(sent).toEqual({ view: { ...turnOf(state).view, log: [] }, preference: 'points' });
  });

  it('中断したら古い応答を捨て、乱数を進めない', async () => {
    const state = takeTurn();
    const controller = new AbortController();
    const rng = createRng(5);
    let release: (response: Response) => void = () => {};
    const pending = chooseJevMove({
      ...options(state, () => new Promise((resolve) => (release = resolve)), controller.signal),
      rng,
    });
    controller.abort();
    release(new Response(JSON.stringify(judge(state, {}))));
    expect(await pending).toBeNull();
    expect(rng.next()).toBe(createRng(5).next());
  });
});
