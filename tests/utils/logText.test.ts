import { describe, expect, it } from 'vitest';
import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import { describeLogEntry } from '@/utils/logText';
import { tokens } from '@tests/engine/helpers';

describe('describeLogEntry', () => {
  const card = CARDS[0];
  /** 買ったカードの枠 */
  const cardPart = { card: { tier: card.tier, color: card.color, points: card.points } };

  it('他人の場からの予約は段だけを書く', () => {
    expect(describeLogEntry({ player: 2, action: { type: 'reserveBoard', tier: 3 } })).toEqual([
      'CPU2: 3段の場のカードを予約しました',
    ]);
  });

  it('自分の場からの予約は位置も書く', () => {
    expect(
      describeLogEntry({ player: 0, action: { type: 'reserveBoard', tier: 1, slot: 0 } })
    ).toEqual(['あなた: 1段の場の左から1枚目を予約しました']);
  });

  it('違う色を取ると、区切りを入れずに宝石を並べる', () => {
    expect(
      describeLogEntry({
        player: 1,
        action: { type: 'takeDifferent', colors: ['ruby', 'emerald', 'jet'] },
      })
    ).toEqual([
      'CPU1: ',
      { token: 'ruby' },
      { token: 'emerald' },
      { token: 'jet' },
      'を取りました',
    ]);
  });

  it('同じ色を取ると、宝石に2個の数を付ける', () => {
    expect(describeLogEntry({ player: 1, action: { type: 'takeSame', color: 'ruby' } })).toEqual([
      'CPU1: ',
      { token: 'ruby', count: 2 },
      'を取りました',
    ]);
  });

  it('戻すと、宝石に1個の数を付ける', () => {
    expect(describeLogEntry({ player: 0, action: { type: 'discard', token: 'rainbow' } })).toEqual([
      'あなた: ',
      { token: 'rainbow', count: 1 },
      'を戻しました',
    ]);
  });

  it('買ったカードと受け取ったパトロンを書く', () => {
    const parts = describeLogEntry({
      player: 1,
      action: { type: 'buy', source: 'reserved', index: 0 },
      boughtCardId: card.id,
      patronId: PATRONS[0].id,
    });

    expect(parts).toEqual([
      'CPU1: 予約していた',
      cardPart,
      'を買いました（パトロン',
      { token: 'ruby', count: 4 },
      { token: 'emerald', count: 4 },
      'を獲得）',
    ]);
  });

  it('支払った宝石を多い順に並べ、同じ数は色の順で、虹石は最後にする', () => {
    const parts = describeLogEntry({
      player: 1,
      action: { type: 'buy', source: 'board', tier: 1, slot: 0 },
      boughtCardId: card.id,
      payment: tokens({ jet: 2, sapphire: 1, emerald: 2, rainbow: 3 }),
    });

    expect(parts).toEqual([
      'CPU1: ',
      cardPart,
      'を',
      { token: 'emerald', count: 2 },
      { token: 'jet', count: 2 },
      { token: 'sapphire', count: 1 },
      { token: 'rainbow', count: 3 },
      'で買いました',
    ]);
  });

  it('カードが見つからないときは、枠にせず文字で書く', () => {
    const parts = describeLogEntry({
      player: 1,
      action: { type: 'buy', source: 'board', tier: 1, slot: 0 },
      boughtCardId: 'unknown',
    });

    expect(parts).toEqual(['CPU1: カードを買いました']);
  });

  it('何も支払わない予約からの購入は、ボーナスだけで買ったと書く', () => {
    const parts = describeLogEntry({
      player: 0,
      action: { type: 'buy', source: 'reserved', index: 0 },
      boughtCardId: card.id,
      payment: tokens(),
    });

    expect(parts).toEqual(['あなた: 予約していた', cardPart, 'をボーナスだけで買いました']);
  });
});
