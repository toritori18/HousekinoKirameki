import { isDeepStrictEqual } from 'node:util';
import { spreadSeed } from '@tests/bots/seeds';
import { gems } from '@tests/engine/helpers';
import { describe, expect, it } from 'vitest';
import { LOOKAHEAD } from '@/bots/jevConstants';
import { playToEnd, playTurn, toSimState, type SimState } from '@/bots/playout';
import { PATRONS } from '@/data/patrons';
import { applyAction, createGame, createRng, legalActions } from '@/engine';
import { MAX_RESERVED, MAX_TOKENS } from '@/engine/constants';
import { COLORS, type Action, type Color, type GameState } from '@/types/game';

/** 条件を半分にしたパトロン */
const EASY_PATRONS = PATRONS.map((patron) => ({
  ...patron,
  requirement: gems(
    Object.fromEntries(
      COLORS.map((color): [Color, number] => [color, Math.floor(patron.requirement[color] / 2)])
    )
  ),
}));

/** 何もしない手番の、全手番に対する割合の上限 */
const MAX_IDLE_RATIO = 0.01;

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

/**
 * 盤面を比べられる形にする。山札は、引いた位置ではなく残りの札で表す
 * @param sim - 盤面
 * @returns 比べる値
 */
function comparable({ decks, drawn, ...rest }: SimState) {
  return { ...rest, decks: decks.map((deck, tier) => deck.slice(drawn[tier])) };
}

/**
 * 軽い盤面だけの簡略化。置き場に宝石が無く、予約もしないときは、エンジンでは予約できる局面でも
 * 何もせずに手番を終える
 * @param state - 手番の始めの状態
 * @param expected - 目当ての盤面
 * @returns 何もせずに手番を終えた状態と、空の手順。当てはまらなければ undefined
 */
function passTurn(
  state: GameState,
  expected: ReturnType<typeof comparable>
): [GameState, Action[]] | undefined {
  // 宝石を取れるときは、何もしないことは認めない
  if (COLORS.some((color) => state.supply[color] > 0)) {
    return undefined;
  }
  const currentPlayer = (state.currentPlayer + 1) % state.playerCount;
  const next: GameState = {
    ...state,
    currentPlayer,
    turnCount: state.turnCount + 1,
    phase: state.finalRound && currentPlayer === state.firstPlayer ? 'ended' : 'action',
  };
  return isDeepStrictEqual(comparable(toSimState(next)), expected) ? [next, []] : undefined;
}

/**
 * エンジンで1手番（トークンを戻す・パトロンを選ぶ続きを含む）を進めて、同じ盤面になる手順を探す
 * @param state - 手番の始めの状態
 * @param expected - 目当ての盤面
 * @returns 手番の終わりの状態と手順。無ければ undefined
 */
function findTurn(
  state: GameState,
  expected: ReturnType<typeof comparable>
): [GameState, Action[]] | undefined {
  // 合法手を順に試す
  for (const action of legalActions(state)) {
    const next = applyAction(state, action);
    // 同じ手番が続く
    if (next.phase === 'discard' || next.phase === 'choosePatron') {
      const found = findTurn(next, expected);
      // 続きの中に一致する手順がある
      if (found) {
        return [found[0], [action, ...found[1]]];
      }
    } else if (isDeepStrictEqual(comparable(toSimState(next)), expected)) {
      return [next, [action]];
    }
  }
  return undefined;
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

  it('1手番の進み方がエンジンのルールと一致する', () => {
    const seen = new Set<string>();
    let turns = 0;
    let idleTurns = 0;
    // 2〜4人の対局を、試し打ちと同じ手で最後まで進める
    for (let i = 0; i < 12; i++) {
      // 試し打ちの打ち方はパトロンをほとんど受け取らないので、半分の対局は条件を軽くする
      let state = createGame({
        playerCount: 2 + (i % 3),
        seed: spreadSeed(i),
        patrons: i % 2 === 0 ? PATRONS : EASY_PATRONS,
      });
      const rng = createRng(i + 1);
      // 終局か打ち切りまで
      while (state.phase !== 'ended' && state.turnCount < 200) {
        const sim = toSimState(state);
        playTurn(sim, rng);
        const expected = comparable(sim);
        let found = findTurn(state, expected);
        turns++;
        // エンジンの手に一致しなければ、何もせずに終える手番だけを認める
        if (!found) {
          found = passTurn(state, expected);
          idleTurns++;
        }
        expect(found, `${i}局目の${state.turnCount}手番`).toBeDefined();
        const [next, actions] = found as [GameState, Action[]];
        actions.forEach((action) => seen.add(action.type));
        // パトロンを受け取った
        if (next.patrons.length < state.patrons.length) {
          seen.add('patron');
        }
        state = next;
      }
      seen.add(state.phase);
      // 4人戦は、手番の上限で打ち切らずに終わる
      if (state.playerCount === 4) {
        expect(state.phase, `${i}局目`).toBe('ended');
      }
    }
    // 何もしない手番は、ごく一部に限る
    expect(idleTurns / turns).toBeLessThan(MAX_IDLE_RATIO);
    expect([...seen]).toEqual(
      expect.arrayContaining([
        'buy',
        'reserveBoard',
        'takeDifferent',
        'takeSame',
        'discard',
        'patron',
        'ended',
      ])
    );
  }, 30_000);
});
