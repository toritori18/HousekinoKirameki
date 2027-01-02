import { spreadSeed } from '@tests/bots/seeds';
import { card, gems, makeState, player, tokens } from '@tests/engine/helpers';
import { describe, expect, it, vi } from 'vitest';
import { heuristicBot } from '@/bots';
import { chooseJevAction, needsJudgment } from '@/bots/jevBot';
import { jevCandidates } from '@/bots/jevCandidates';
import { chooseJevMove } from '@/bots/jevClient';
import { JEV_MAX_CANDIDATES } from '@/bots/jevConstants';
import { JEV_PREFERENCES, jevPreferenceOf, type JevJudgment } from '@/bots/jevTypes';
import {
  actionKey,
  applyAction,
  createGame,
  createRng,
  getPlayerView,
  legalActions,
} from '@/engine';
import type { Card, GameState, Tier } from '@/types/game';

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

/**
 * 候補すべてに同じ評価を付け、指定したカードだけ変える
 * @param state - 状態
 * @param overrides - 変える評価
 * @param phase - 点を取る局面である確率
 * @returns 評価値
 */
function judge(state: GameState, overrides: Record<string, number>, phase = 0.5): JevJudgment {
  const fits = Object.fromEntries(jevCandidates(turnOf(state).view).map(({ id }) => [id, 1]));
  return { phase, fits: { ...fits, ...overrides } };
}

/** 2枚とも買える局面。HeuristicBot は点数のある high を買う */
const twoBuys = () =>
  makeState({
    players: [player({ tokens: tokens({ sapphire: 3 }) }), player()],
    board: board(card('low'), card('high', { points: 1 })),
  });

/** 何も持っていない最初の局面（宝石を取る） */
const takeTurn = () => createGame({ playerCount: 4, seed: spreadSeed(3) });

describe('JevBot の判断', () => {
  it('fit の差がしきい値以上なら、買う札を変える', () => {
    const state = twoBuys();
    const { view, legal } = turnOf(state);
    const action = chooseJevAction(view, legal, createRng(1), judge(state, { low: 1.3 }));
    expect(action).toEqual({ type: 'buy', source: 'board', tier: 1, slot: 0 });
  });

  it('fit の差が 0.3 未満なら、HeuristicBot の順位に従う', () => {
    const state = twoBuys();
    const { view, legal } = turnOf(state);
    const action = chooseJevAction(view, legal, createRng(1), judge(state, { low: 1.29 }));
    expect(action).toEqual({ type: 'buy', source: 'board', tier: 1, slot: 1 });
  });

  it('phase がはっきり「点ではない」なら点数を軽く見て、0.4〜0.6 なら変えない', () => {
    // 紅のパトロンに効く0点の札（価値2）と、効かない1点の札（価値4）。点数を半分にすると価値は 2.5
    const state = makeState({
      players: [player({ tokens: tokens({ sapphire: 3 }) }), player()],
      board: board(card('bonus'), card('point', { points: 1, color: 'jet' })),
      patrons: [
        { id: 'n1', points: 3, requirement: gems({ ruby: 4 }) },
        { id: 'n2', points: 3, requirement: gems({ ruby: 4 }) },
      ],
    });
    const { view, legal } = turnOf(state);
    const slotOf = (phase: number) =>
      chooseJevAction(view, legal, createRng(1), judge(state, {}, phase));
    expect(slotOf(0.4)).toMatchObject({ slot: 1 });
    expect(slotOf(0.39)).toMatchObject({ slot: 0 });
    expect(slotOf(0.9)).toMatchObject({ slot: 1 });
  });

  it('評価が同じなら、どの局面でも HeuristicBot と同じ手で、乱数の使い方も同じ', () => {
    let state = createGame({ playerCount: 4, seed: spreadSeed(1) });
    const a = createRng(7);
    const b = createRng(7);
    // 1局を最後まで
    while (state.phase !== 'ended') {
      const { view, legal } = turnOf(state);
      const expected = heuristicBot.chooseAction(view, legal, b);
      expect(chooseJevAction(view, legal, a, judge(state, {}))).toEqual(expected);
      state = applyAction(state, expected);
    }
    expect(a.next()).toBe(b.next());
  });

  it('どんな評価値でも、合法手を返して対局が進む', () => {
    // 5局ぶん、でたらめな評価値を渡す
    for (let seed = 0; seed < 5; seed++) {
      let state = createGame({ playerCount: 4, seed: spreadSeed(seed) });
      const rng = createRng(seed + 1);
      const values = createRng(seed + 100);
      // 終わらない対局は打ち切る
      while (state.phase !== 'ended' && state.turnCount < 500) {
        const { view, legal } = turnOf(state);
        const fits = Object.fromEntries(
          jevCandidates(view).map(({ id }) => [id, values.next() * 3])
        );
        const action = chooseJevAction(view, legal, rng, { phase: values.next(), fits });
        expect(legal.map(actionKey)).toContain(actionKey(action));
        state = applyAction(state, action);
      }
    }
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
  const options = (state: GameState, fetcher: typeof fetch, signal?: AbortSignal) => ({
    ...turnOf(state),
    rng: createRng(5),
    preference: 'points' as const,
    signal: signal ?? new AbortController().signal,
    delayMs: 0,
    fetcher,
  });

  it('応答の評価値で手を決める', async () => {
    const state = twoBuys();
    const move = await chooseJevMove(options(state, respond(judge(state, { low: 3 }))));
    expect(move).toEqual({
      action: { type: 'buy', source: 'board', tier: 1, slot: 0 },
      jev: 'used',
    });
  });

  it.each<[string, typeof fetch]>([
    ['エラーの応答', respond({ error: 'upstream' }, 502)],
    ['評価が欠けた応答', respond({ phase: 0.5, fits: {} })],
    ['範囲外の値', respond({ phase: 2, fits: {} })],
    ['通信の失敗', async () => Promise.reject(new TypeError('failed'))],
    ['JSON でない応答', async () => new Response('<html>')],
  ])('%sなら HeuristicBot と同じ手で打つ', async (_name, fetcher) => {
    const state = takeTurn();
    const { view, legal } = turnOf(state);
    const move = await chooseJevMove(options(state, fetcher));
    expect(move).toEqual({
      action: heuristicBot.chooseAction(view, legal, createRng(5)),
      jev: 'failed',
    });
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
