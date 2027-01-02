import { describe, expect, it } from 'vitest';
import { nextFallbackSeats } from '@/utils/fallback';

describe('jev の判断を使わずに打った知らせを出す席', () => {
  it('失敗した席を足し、二重には足さない', () => {
    expect(nextFallbackSeats([], 2, 'failed')).toEqual([2]);
    expect(nextFallbackSeats([2], 2, 'failed')).toEqual([2]);
  });

  it('jev に聞いて成功した席だけを消す', () => {
    expect(nextFallbackSeats([1, 2], 2, 'used')).toEqual([1]);
  });

  it('jev に聞かなかった手番では消さない', () => {
    expect(nextFallbackSeats([2], 2, 'not-asked')).toEqual([2]);
  });
});
