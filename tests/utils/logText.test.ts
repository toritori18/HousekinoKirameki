import { describe, expect, it } from 'vitest';
import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import { GEM_NAMES } from '@/utils/labels';
import { describeLogEntry } from '@/utils/logText';

describe('describeLogEntry', () => {
  it('他人の場からの予約は段だけを書く', () => {
    expect(describeLogEntry({ player: 2, action: { type: 'reserveBoard', tier: 3 } })).toBe(
      'CPU2: 3段の場のカードを予約しました'
    );
  });

  it('自分の場からの予約は位置も書く', () => {
    expect(
      describeLogEntry({ player: 0, action: { type: 'reserveBoard', tier: 1, slot: 0 } })
    ).toBe('あなた: 1段の場の左から1枚目を予約しました');
  });

  it('買ったカードと受け取ったパトロンを書く', () => {
    const card = CARDS[0];
    const text = describeLogEntry({
      player: 1,
      action: { type: 'buy', source: 'reserved', index: 0 },
      boughtCardId: card.id,
      patronId: PATRONS[0].id,
    });
    expect(text).toContain(
      `CPU1: 予約していた${card.tier}段の${GEM_NAMES[card.color]}カード（${card.points}点）`
    );
    expect(text).toContain('パトロン「紅玉4・翠玉4」を獲得');
  });
});
