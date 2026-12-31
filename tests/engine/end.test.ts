import { describe, expect, it } from 'vitest';
import { applyAction, getResult, legalActions } from '@/engine';
import { bonusCards, card, makeState, patron, player, tokens } from '@tests/engine/helpers';

/**
 * 指定した点数のカード1枚を持つプレイヤーを作る
 * @param points - 点数
 * @returns プレイヤー
 */
function scored(points: number) {
  return player({ cards: [card(`p${points}`, { points })] });
}

const take = { type: 'takeSame', color: 'ruby' } as const;

describe('終了のラウンド', () => {
  it('先手が15点に届いたら、残りの全員が打ってから終わる', () => {
    const state = makeState({
      playerCount: 3,
      players: [scored(15), player(), player()],
      supply: tokens({ ruby: 7, sapphire: 7 }),
    });
    const a = applyAction(state, take);

    expect(a.finalRound).toBe(true);
    expect(a.phase).toBe('action');

    const b = applyAction(a, take);
    expect(b.phase).toBe('action');

    const c = applyAction(b, { type: 'takeSame', color: 'sapphire' });
    expect(c.phase).toBe('ended');
    expect(c.turnCount).toBe(3);
    expect(legalActions(c)).toEqual([]);
    expect(() => applyAction(c, take)).toThrow(Error);
  });

  it('先手の1つ前が届いたら、そこで終わる', () => {
    const state = makeState({
      players: [scored(15), player()],
      firstPlayer: 1,
      currentPlayer: 0,
    });

    expect(applyAction(state, take).phase).toBe('ended');
  });

  it('14点では終了の合図にならない', () => {
    const next = applyAction(makeState({ players: [scored(14), player()] }), take);

    expect(next.finalRound).toBe(false);
  });

  it('パトロンの点数で15点に届いても合図になる', () => {
    const owner = player({
      cards: [card('big', { points: 12 }), ...bonusCards('ruby', 2)],
    });
    const state = makeState({
      players: [owner, player()],
      patrons: [patron('x', { ruby: 3 })],
    });

    expect(applyAction(state, take).finalRound).toBe(true);
  });
});

describe('順位', () => {
  it('点数の高い順に並ぶ', () => {
    const state = makeState({ players: [scored(3), scored(16)] });

    expect(getResult(state).map((r) => [r.player, r.rank])).toEqual([
      [1, 1],
      [0, 2],
    ]);
  });

  it('同点なら買ったカードが少ないほうが上', () => {
    const two = player({ cards: [card('a', { points: 15 }), card('b')] });
    const state = makeState({ players: [two, scored(15)] });

    expect(getResult(state)).toEqual([
      { player: 1, score: 15, cardCount: 1, rank: 1 },
      { player: 0, score: 15, cardCount: 2, rank: 2 },
    ]);
  });

  it('点数も枚数も同じなら同じ順位', () => {
    const state = makeState({ playerCount: 3, players: [scored(1), scored(15), scored(15)] });

    expect(getResult(state).map((r) => r.rank)).toEqual([1, 1, 3]);
  });
});

describe('パス', () => {
  // 置き場が空で、予約は3枚あり、何も買えない
  const stuck = player({ reserved: [card('r1'), card('r2'), card('r3')] });

  it('ほかに行動が無いときだけ合法で、手番が移る', () => {
    const state = makeState({ players: [stuck, player()], supply: tokens() });

    expect(legalActions(state)).toEqual([{ type: 'pass' }]);
    const next = applyAction(state, { type: 'pass' });
    expect(next.currentPlayer).toBe(1);
    expect(next.turnCount).toBe(1);
  });

  it('ほかに行動があるときは不正', () => {
    expect(() => applyAction(makeState(), { type: 'pass' })).toThrow(Error);
  });

  it('パスでもパトロンの訪問は行う', () => {
    const owner = { ...stuck, cards: bonusCards('emerald', 1) };
    const state = makeState({
      players: [owner, player()],
      supply: tokens(),
      patrons: [patron('x', { emerald: 1 })],
    });

    expect(applyAction(state, { type: 'pass' }).players[0].patrons).toHaveLength(1);
  });
});
