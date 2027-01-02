import { spreadSeed } from '@tests/bots/seeds';
import { card, makeState, player, tokens } from '@tests/engine/helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { heuristicBot } from '@/bots';
import { LOOKAHEAD } from '@/bots/jevConstants';
import { determinize, lookahead, lookaheadAsync } from '@/bots/lookahead';
import * as playout from '@/bots/playout';
import { CARDS } from '@/data/cards';
import {
  actionKey,
  applyAction,
  createGame,
  createRng,
  getPlayerView,
  legalActions,
} from '@/engine';
import type { Action, Card, GameState } from '@/types/game';

/** 何手か進めて、手番でない相手が予約を持っている状態にする */
function midGame(): GameState {
  let state = createGame({ playerCount: 4, seed: spreadSeed(2) });
  const rng = createRng(1);
  // 行動を選ぶ段階で止める
  while (state.turnCount < 30 || state.phase !== 'action') {
    const view = getPlayerView(state, state.currentPlayer);
    state = applyAction(state, heuristicBot.chooseAction(view, legalActions(state), rng));
  }
  const opponent = (state.currentPlayer + 1) % 4;
  // 相手の予約を必ず1枚以上にする
  if (state.players[opponent].reserved.length === 0) {
    state.players[opponent].reserved.push(state.decks[0].shift() as Card);
  }
  return state;
}

/** 見える状態は同じで、相手の予約と山札の順番だけが違う状態 */
function shuffledHidden(state: GameState): GameState {
  const other = structuredClone(state);
  // 相手の予約を、同じ段の山札の一番下の札と入れ替える
  other.players.forEach((player, seat) => {
    if (seat !== other.currentPlayer) {
      player.reserved = player.reserved.map((card) => {
        const deck = other.decks[card.tier - 1];
        const swapped = deck.pop() as Card;
        deck.unshift(card);
        return swapped;
      });
    }
  });
  other.decks.forEach((deck) => deck.reverse());
  return other;
}

const state = midGame();
const view = getPlayerView(state, state.currentPlayer);
const legal = legalActions(state);
const options = { seed: spreadSeed(5), budget: 100 };

/**
 * 互いに14点で、1点の札を先に買った方が勝つ局面の、その札を買う手と宝石を取る手
 * @returns 見える状態と2つの手
 */
function decisiveTurn() {
  const almost = () =>
    player({
      cards: [card('scored', { points: 14, color: 'jet' })],
      tokens: tokens({ sapphire: 3 }),
    });
  const decisive = makeState({ players: [almost(), almost()] });
  decisive.board[0][0] = card('win', { points: 1 });
  const buy: Action = { type: 'buy', source: 'board', tier: 1, slot: 0 };
  const take = legalActions(decisive).find((action) => action.type === 'takeDifferent') as Action;
  return { view: getPlayerView(decisive, 0), buy, take };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('determinize', () => {
  it('山札の枚数と予約の枚数を保ち、札を重複させない', () => {
    const rng = createRng(3);
    // 何通りか作り直す
    for (let i = 0; i < 10; i++) {
      const next = determinize(view, rng);
      expect(next.decks.map((deck) => deck.length)).toEqual(view.deckCounts);
      expect(next.players.map((player) => player.reserved.length)).toEqual(
        view.players.map((player) => player.reservedCount)
      );
      const ids = [
        ...next.decks.flat(),
        ...next.board.flat().filter((card) => card !== null),
        ...next.players.flatMap((player) => [...player.cards, ...player.reserved]),
      ].map((card) => card.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toHaveLength(CARDS.length);
      next.decks.forEach((deck, tier) => {
        expect(deck.every((card) => card.tier === tier + 1)).toBe(true);
      });
    }
  });
});

describe('lookahead', () => {
  it('合法手を、評価値の高い順に返す', () => {
    const remaining = lookahead(view, legal, options);
    expect(remaining.length).toBeGreaterThan(0);
    const values = remaining.map(({ value }) => value);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    for (const { action } of remaining) {
      expect(legal.map(actionKey)).toContain(actionKey(action));
    }
  });

  it('候補が1手なら、試し打ちせず value は 0', () => {
    const playToEnd = vi.spyOn(playout, 'playToEnd');
    expect(lookahead(view, legal.slice(0, 1), options)).toEqual([{ action: legal[0], value: 0 }]);
    expect(playToEnd).not.toHaveBeenCalled();
  });

  it('差がはっきりした局面は、上限より前に1手に絞って終える', () => {
    const playToEnd = vi.spyOn(playout, 'playToEnd');
    const decisive = decisiveTurn();
    const remaining = lookahead(decisive.view, [decisive.take, decisive.buy], { seed: 1 });
    expect(remaining.map(({ action }) => action)).toEqual([decisive.buy]);
    expect(playToEnd).toHaveBeenCalledTimes(2 * LOOKAHEAD.minSamples);
  });

  it('差が付かなくても、延べ回数の上限で止まる', () => {
    const playToEnd = vi.spyOn(playout, 'playToEnd');
    // 同じ手を2つ渡すと、同じ乱数で打つので差が付かない
    const remaining = lookahead(view, [legal[0], legal[0]], { seed: 1, budget: 60 });
    expect(remaining).toHaveLength(2);
    expect(playToEnd).toHaveBeenCalledTimes(60);
  });

  it('同じシードなら同じ結果', () => {
    const narrowed = { seed: spreadSeed(7), budget: 120 };
    expect(lookahead(view, legal.slice(0, 3), narrowed)).toEqual(
      lookahead(view, legal.slice(0, 3), narrowed)
    );
  });

  it('見えない情報が違っても、同じ見える状態とシードなら同じ結果', () => {
    const other = shuffledHidden(state);
    expect(other.decks).not.toEqual(state.decks);
    expect(other.players).not.toEqual(state.players);
    const otherView = getPlayerView(other, other.currentPlayer);
    expect(otherView).toEqual(view);
    expect(lookahead(otherView, legalActions(other), options)).toEqual(
      lookahead(view, legal, options)
    );
  });

  it('途中で処理を返す非同期版も、同期版と同じ結果', async () => {
    // 毎回、時間が経ったことにして処理を返させる
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 100));
    const signal = new AbortController().signal;
    expect(await lookaheadAsync(view, legal, { ...options, signal })).toEqual(
      lookahead(view, legal, options)
    );
  });

  it('中断すると null を返す', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 100));
    const controller = new AbortController();
    const pending = lookaheadAsync(view, legal, { ...options, signal: controller.signal });
    controller.abort();
    expect(await pending).toBeNull();
  });
});
