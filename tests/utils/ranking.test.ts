import { describe, expect, it } from 'vitest';
import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import type { Ranking } from '@/types/game';
import { isDecidedByCardCount, pointsBreakdown, resultHeadline } from '@/utils/ranking';

/**
 * 順位の一覧を作る
 * @param entries - 席の番号・点数・カードの枚数・順位の組
 * @returns 順位の一覧
 */
const rankingOf = (...entries: [number, number, number, number][]): Ranking[] =>
  entries.map(([player, score, cardCount, rank]) => ({ player, score, cardCount, rank }));

describe('結果の見出し', () => {
  it('人間が単独1位', () => {
    expect(resultHeadline(rankingOf([0, 16, 10, 1], [1, 12, 9, 2]))).toBe('あなたの勝ちです！');
  });

  it('人間を含む同率1位は引き分け', () => {
    expect(resultHeadline(rankingOf([0, 15, 10, 1], [2, 15, 10, 1], [1, 3, 2, 3]))).toBe(
      '引き分けです（あなた・CPU2が同率1位）'
    );
  });

  it('CPU が単独1位', () => {
    expect(resultHeadline(rankingOf([3, 17, 10, 1], [0, 12, 9, 2]))).toBe('CPU3の勝ちです');
  });

  it('CPU が同率1位なら全員の名前を出す', () => {
    expect(resultHeadline(rankingOf([1, 15, 10, 1], [3, 15, 10, 1], [0, 12, 9, 3]))).toBe(
      'CPU1・CPU3が同率1位で勝ちです'
    );
  });
});

describe('カードの枚数による順位の決定', () => {
  it('同点で順位が分かれていれば true', () => {
    expect(isDecidedByCardCount(rankingOf([1, 15, 9, 1], [0, 15, 10, 2]))).toBe(true);
  });

  it('同点でも同じ順位なら false', () => {
    expect(isDecidedByCardCount(rankingOf([0, 15, 10, 1], [1, 15, 10, 1]))).toBe(false);
  });

  it('点数がすべて違えば false', () => {
    expect(isDecidedByCardCount(rankingOf([0, 16, 10, 1], [1, 12, 9, 2]))).toBe(false);
  });
});

describe('点数の内訳', () => {
  it('カードの点とパトロンの点を分ける', () => {
    const cards = CARDS.filter((card) => card.points > 0).slice(0, 2);
    const patrons = PATRONS.slice(0, 1);
    expect(pointsBreakdown({ cards, patrons })).toEqual({
      cardPoints: cards[0].points + cards[1].points,
      patronPoints: patrons[0].points,
    });
  });

  it('何も持っていなければ0点', () => {
    expect(pointsBreakdown({ cards: [], patrons: [] })).toEqual({
      cardPoints: 0,
      patronPoints: 0,
    });
  });
});
