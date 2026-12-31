import { describe, expect, it } from 'vitest';
import { createGame, createRng, shuffle } from '@/engine';
import { TIERS } from '@/engine/constants';
import { COLORS } from '@/types/game';

describe('準備', () => {
  it.each([
    [2, 4, 3],
    [3, 5, 4],
    [4, 7, 5],
  ])('%i人は各色%i個・虹石5個・パトロン%i枚', (playerCount, gemCount, patrons) => {
    const state = createGame({ playerCount, seed: 1 });

    // 5色すべてが人数ぶんの数になる
    for (const color of COLORS) {
      expect(state.supply[color]).toBe(gemCount);
    }
    expect(state.supply.rainbow).toBe(5);
    expect(state.patrons).toHaveLength(patrons);
    expect(state.players).toHaveLength(playerCount);
  });

  it('各段の山札から4枚ずつ場に並べる', () => {
    const state = createGame({ playerCount: 4, seed: 1 });

    expect(state.board.map((row) => row.length)).toEqual([4, 4, 4]);
    expect(state.decks.map((deck) => deck.length)).toEqual([36, 26, 16]);
    // 段ごとに、その段のカードだけが並ぶ
    for (const tier of TIERS) {
      const all = [...state.board[tier - 1], ...state.decks[tier - 1]];
      expect(all.every((c) => c?.tier === tier)).toBe(true);
    }
  });

  it('同じシードなら同じ初期状態、違うシードなら違う並びになる', () => {
    const a = createGame({ playerCount: 4, seed: 42 });

    expect(createGame({ playerCount: 4, seed: 42 })).toEqual(a);
    expect(createGame({ playerCount: 4, seed: 43 }).decks).not.toEqual(a.decks);
  });

  it('先手はシードで決まり、手番は先手から始まる', () => {
    const seen = new Set<number>();
    // いくつものシードで、すべての席が先手になることを確かめる
    for (let seed = 1; seed <= 50; seed++) {
      const state = createGame({ playerCount: 4, seed });
      expect(state.currentPlayer).toBe(state.firstPlayer);
      expect(createGame({ playerCount: 4, seed }).firstPlayer).toBe(state.firstPlayer);
      seen.add(state.firstPlayer);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });

  it.each([1, 5, 2.5])('人数が %s なら例外', (playerCount) => {
    expect(() => createGame({ playerCount, seed: 1 })).toThrow(Error);
  });
});

describe('乱数', () => {
  it('xorshift32 [13,17,5] の値を返す', () => {
    // 状態 1 に3回のシフトと排他的論理和を手計算した値
    expect(createRng(1).next()).toBe(270369 / 2 ** 32);
  });

  it('シード 0 は 2463534242 と同じになる', () => {
    expect(createRng(0).next()).toBe(createRng(2463534242).next());
  });

  it('int は 0 以上 n 未満の整数を返す', () => {
    const rng = createRng(7);
    // 繰り返し引いて範囲を確かめる
    for (let i = 0; i < 1000; i++) {
      const value = rng.int(5);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(5);
    }
  });

  it('shuffle は元の配列を変えず、同じ要素を並べ替える', () => {
    const items = [1, 2, 3, 4, 5, 6];
    const result = shuffle(items, createRng(3));

    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...result].sort()).toEqual(items);
    expect(shuffle(items, createRng(3))).toEqual(result);
  });
});
