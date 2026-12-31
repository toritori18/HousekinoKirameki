import { spreadSeed } from '@tests/bots/seeds';
import { describe, expect, it } from 'vitest';
import { createBot, heuristicBot, randomBot, simulateGame, type Bot } from '@/bots';
import { actionKey, createRng, getPlayerView, legalActions, createGame } from '@/engine';
import type { Action, PlayerView } from '@/types/game';

/** テストで打ち切る手番の数 */
const MAX_TURNS = 500;

/** 対局の途中の局面 */
interface Position {
  view: PlayerView;
  legal: Action[];
}

/**
 * HeuristicBot と RandomBot の混ざった対局から局面を集める
 * @returns 局面の一覧
 */
function collectPositions(): Position[] {
  const positions: Position[] = [];
  /** 渡された局面を記録してから、元の CPU に手を選ばせる */
  const recorder = (inner: Bot): Bot => ({
    name: inner.name,
    chooseAction: (view, legal, rng) => {
      positions.push({ view, legal });
      return inner.chooseAction(view, legal, rng);
    },
  });
  // 人数を変えて、いろいろな局面を通る
  for (const count of [2, 3, 4]) {
    const bots = Array.from({ length: count }, (_, i) =>
      recorder(i % 2 === 0 ? heuristicBot : randomBot)
    );
    simulateGame({ bots, seed: spreadSeed(count), maxTurns: MAX_TURNS });
  }
  return positions;
}

const positions = collectPositions();

describe('RandomBot 同士の対局', () => {
  it.each([2, 3, 4])('%i人の対局が例外なく終わる', (count) => {
    const bots = Array.from({ length: count }, () => randomBot);
    // 複数のシードで確かめる
    for (let i = 0; i < 30; i++) {
      const seed = spreadSeed(i);
      const { turns, truncated, state } = simulateGame({ bots, seed, maxTurns: MAX_TURNS });
      expect(truncated).toBe(false);
      expect(state.phase).toBe('ended');
      expect(turns).toBeLessThanOrEqual(MAX_TURNS);
    }
  });
});

describe('simulateGame', () => {
  it('手番の上限で打ち切ったことが分かる', () => {
    const result = simulateGame({ bots: [randomBot, randomBot], seed: 1, maxTurns: 3 });
    expect(result.truncated).toBe(true);
    expect(result.turns).toBe(3);
  });

  it('同じシードなら同じ対局になる', () => {
    /** 同じ条件で1局を進め、最後の状態を返す */
    const run = () =>
      simulateGame({ bots: [randomBot, heuristicBot], seed: 7, maxTurns: MAX_TURNS }).state;
    expect(run()).toEqual(run());
  });
});

describe('CPU の共通の条件', () => {
  it.each(['random', 'heuristic'] as const)('%s: 同じ引数とシードなら同じ手', (kind) => {
    const bot = createBot(kind);
    // 集めた局面すべてで確かめる
    for (const { view, legal } of positions) {
      const first = bot.chooseAction(view, legal, createRng(5));
      const second = bot.chooseAction(structuredClone(view), [...legal], createRng(5));
      expect(second).toEqual(first);
    }
  });

  it('HeuristicBot は合法手だけを返す', () => {
    // 集めた局面すべてで確かめる
    for (const { view, legal } of positions) {
      const action = heuristicBot.chooseAction(view, legal, createRng(1));
      expect(legal.map(actionKey)).toContain(actionKey(action));
    }
  });

  it('HeuristicBot の1手は 100ms 未満', () => {
    let slowest = 0;
    // いちばん遅い局面を調べる
    for (const { view, legal } of positions) {
      const start = performance.now();
      heuristicBot.chooseAction(view, legal, createRng(1));
      slowest = Math.max(slowest, performance.now() - start);
    }
    expect(slowest).toBeLessThan(100);
  });

  it('対局の最初の局面でも手を返す', () => {
    const state = createGame({ playerCount: 4, seed: 1 });
    const view = getPlayerView(state, state.currentPlayer);
    const legal = legalActions(state);
    expect(legal).toContain(heuristicBot.chooseAction(view, legal, createRng(1)));
  });
});
