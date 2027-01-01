import { describe, expect, it } from 'vitest';
import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import type { LogEntryView, TokenType } from '@/types/game';
import { recentLogRows } from '@/utils/logText';
import { tokens } from '@tests/engine/helpers';

/**
 * 記録1件だけの行の、文字と宝石の並びを調べる
 * @param entry - 行動の記録
 * @returns 文字と宝石の並び
 */
const partsOf = (entry: LogEntryView) => recentLogRows([entry], 1)[0].parts;

describe('記録1件の並び', () => {
  const card = CARDS[0];
  /** 買ったカードの枠 */
  const cardPart = { card: { tier: card.tier, color: card.color, points: card.points } };

  it('他人の場からの予約は段だけを書く', () => {
    expect(partsOf({ player: 2, action: { type: 'reserveBoard', tier: 3 } })).toEqual([
      'CPU2: 3段の場のカードを予約しました',
    ]);
  });

  it('自分の場からの予約は位置も書く', () => {
    expect(partsOf({ player: 0, action: { type: 'reserveBoard', tier: 1, slot: 0 } })).toEqual([
      'あなた: 1段の場の左から1枚目を予約しました',
    ]);
  });

  it('違う色を取ると、区切りを入れずに宝石を並べる', () => {
    expect(
      partsOf({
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
    expect(partsOf({ player: 1, action: { type: 'takeSame', color: 'ruby' } })).toEqual([
      'CPU1: ',
      { token: 'ruby', count: 2 },
      'を取りました',
    ]);
  });

  it('戻すと、宝石に1個の数を付ける', () => {
    expect(partsOf({ player: 0, action: { type: 'discard', token: 'rainbow' } })).toEqual([
      'あなた: ',
      { token: 'rainbow', count: 1 },
      'を戻しました',
    ]);
  });

  it('買ったカードと受け取ったパトロンを書く', () => {
    const parts = partsOf({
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
    const parts = partsOf({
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
    const parts = partsOf({
      player: 1,
      action: { type: 'buy', source: 'board', tier: 1, slot: 0 },
      boughtCardId: 'unknown',
    });

    expect(parts).toEqual(['CPU1: カードを買いました']);
  });

  it('何も支払わない予約からの購入は、ボーナスだけで買ったと書く', () => {
    const parts = partsOf({
      player: 0,
      action: { type: 'buy', source: 'reserved', index: 0 },
      boughtCardId: card.id,
      payment: tokens(),
    });

    expect(parts).toEqual(['あなた: 予約していた', cardPart, 'をボーナスだけで買いました']);
  });
});

describe('recentLogRows', () => {
  /**
   * トークンを1個戻した記録を作る
   * @param token - 戻した種類
   * @param player - 戻したプレイヤーの席
   * @returns 記録
   */
  const discard = (token: TokenType, player = 0): LogEntryView => ({
    player,
    action: { type: 'discard', token },
  });
  const pass: LogEntryView = { player: 0, action: { type: 'pass' } };

  it('続けて戻した記録は、数を足して1行にする', () => {
    const rows = recentLogRows(
      [discard('rainbow'), discard('jet'), discard('ruby'), discard('ruby')],
      6
    );

    expect(rows).toEqual([
      {
        key: 0,
        parts: [
          'あなた: ',
          { token: 'ruby', count: 2 },
          { token: 'jet', count: 1 },
          { token: 'rainbow', count: 1 },
          'を戻しました',
        ],
      },
    ]);
  });

  it('1個だけ戻した記録も1行になる', () => {
    expect(recentLogRows([discard('jet')], 6)).toEqual([
      { key: 0, parts: ['あなた: ', { token: 'jet', count: 1 }, 'を戻しました'] },
    ]);
  });

  it('別のプレイヤーの戻しや、間に別の手があるときはまとめない', () => {
    const rows = recentLogRows([discard('jet'), discard('jet', 1), pass, discard('jet')], 6);

    expect(rows.map((row) => row.key)).toEqual([3, 2, 1, 0]);
  });

  it('最後に戻した記録のパトロンも出す', () => {
    const rows = recentLogRows([discard('jet'), { ...discard('jet'), patronId: PATRONS[0].id }], 6);

    expect(rows[0].parts).toEqual([
      'あなた: ',
      { token: 'jet', count: 2 },
      'を戻しました（パトロン',
      { token: 'ruby', count: 4 },
      { token: 'emerald', count: 4 },
      'を獲得）',
    ]);
  });

  it('件数は、まとめた後の行で数え、新しい順に返す', () => {
    const rows = recentLogRows([pass, pass, discard('jet'), discard('jet'), pass], 3);

    expect(rows.map((row) => row.key)).toEqual([4, 2, 1]);
  });
});
