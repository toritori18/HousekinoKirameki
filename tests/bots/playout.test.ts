import { spreadSeed } from '@tests/bots/seeds';
import { describe, expect, it } from 'vitest';
import { heuristicBot, simulateGame } from '@/bots';
import { LOOKAHEAD } from '@/bots/jevConstants';
import { playToEnd, playTurn, toSimState, type SimState } from '@/bots/playout';
import { createGame, createRng } from '@/engine';
import { MAX_RESERVED, MAX_TOKENS } from '@/engine/constants';

/** 比べる対局の数 */
const GAMES = 300;

/**
 * トークンの合計を数える
 * @param sim - 盤面
 * @returns 種類ごとの、置き場と全員のトークンの合計
 */
function tokenTotals(sim: SimState): number[] {
  return sim.supply.map((count, i) =>
    sim.players.reduce((sum, player) => sum + player.tokens[i], count)
  );
}

/** 1局の結果（周の数・1位の点数・1位の買った枚数） */
type Summary = [turns: number, score: number, cards: number];

/**
 * 結果を平均する
 * @param summaries - 対局ごとの結果
 * @returns 項目ごとの平均
 */
function average(summaries: Summary[]): number[] {
  return [0, 1, 2].map((i) => summaries.reduce((sum, item) => sum + item[i], 0) / summaries.length);
}

describe('試し打ちの軽い盤面', () => {
  it('トークンの合計を保ち、トークンと予約の上限を守る', () => {
    // 20局を1手番ずつ調べる
    for (let i = 0; i < 20; i++) {
      const sim = toSimState(createGame({ playerCount: 2 + (i % 3), seed: spreadSeed(i) }));
      const totals = tokenTotals(sim);
      const rng = createRng(i + 1);
      // 終局か打ち切りまで
      while (!sim.ended && sim.turnCount < 200) {
        playTurn(sim, rng);
        expect(tokenTotals(sim)).toEqual(totals);
        for (const player of sim.players) {
          expect(Math.min(...player.tokens)).toBeGreaterThanOrEqual(0);
          expect(player.tokens.reduce((a, b) => a + b)).toBeLessThanOrEqual(MAX_TOKENS);
          expect(player.reserved.length).toBeLessThanOrEqual(MAX_RESERVED);
        }
        expect(Math.min(...sim.supply)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('手番の数が打ち切りの上限を超えた局面からでも、先へ進む', () => {
    const turnCount = LOOKAHEAD.maxTurns + 1;
    const sim = toSimState({ ...createGame({ playerCount: 4, seed: spreadSeed(0) }), turnCount });
    playToEnd(sim, createRng(1));
    expect(sim.ended).toBe(true);
    expect(sim.turnCount).toBeGreaterThan(turnCount);
  });

  it('HeuristicBot 4体のエンジンの対局と、周の数・1位の点数・枚数の平均が近い', () => {
    const engine: Summary[] = [];
    const light: Summary[] = [];
    // 同じシードの対局を両方で進める
    for (let i = 0; i < GAMES; i++) {
      const seed = spreadSeed(i);
      const { result, turns } = simulateGame({
        bots: Array.from({ length: 4 }, () => heuristicBot),
        seed,
        maxTurns: 300,
      });
      engine.push([turns / 4, result[0].score, result[0].cardCount]);

      const sim = toSimState(createGame({ playerCount: 4, seed }));
      playToEnd(sim, createRng(seed));
      const [top] = [...sim.players].sort(
        (a, b) => b.points - a.points || a.cardCount - b.cardCount
      );
      light.push([sim.turnCount / 4, top.points, top.cardCount]);
    }
    const [turns, score, cards] = average(engine);
    const [lightTurns, lightScore, lightCards] = average(light);
    expect(Math.abs(lightTurns - turns)).toBeLessThan(1.5);
    expect(Math.abs(lightScore - score)).toBeLessThan(0.7);
    expect(Math.abs(lightCards - cards)).toBeLessThan(1);
  }, 30_000);
});
