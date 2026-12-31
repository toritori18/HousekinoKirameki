import { describe, expect, it } from 'vitest';
import { PATRONS } from '@/data/patrons';

describe('パトロンのデータ', () => {
  it('10枚あり、ID が重複しない', () => {
    expect(PATRONS).toHaveLength(10);
    expect(new Set(PATRONS.map((p) => p.id)).size).toBe(10);
  });
});
