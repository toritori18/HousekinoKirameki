import { describe, expect, it } from 'vitest';
import { GAME_PLAYER_COUNT } from '@/engine';
import type { CpuKind } from '@/types/ui';
import { DEFAULT_BOT_KINDS, effectiveBotKinds } from '@/utils/cpuKinds';

describe('開始画面の CPU の強さ', () => {
  it('初期値は CPU 1・2 が jev、CPU 3 が heuristic', () => {
    expect(DEFAULT_BOT_KINDS).toEqual(['jev', 'jev', 'heuristic']);
    expect(DEFAULT_BOT_KINDS).toHaveLength(GAME_PLAYER_COUNT - 1);
  });

  it('jev を使えるときは、選んだとおりにする', () => {
    expect(effectiveBotKinds(['jev', 'random', 'heuristic'], true)).toEqual([
      'jev',
      'random',
      'heuristic',
    ]);
  });

  it('jev を使えないときは、jev の席だけを heuristic にする', () => {
    expect(effectiveBotKinds(['jev', 'random', 'jev'], false)).toEqual([
      'heuristic',
      'random',
      'heuristic',
    ]);
  });

  it('元の配列を変えない', () => {
    const selected: CpuKind[] = ['jev', 'jev', 'heuristic'];
    effectiveBotKinds(selected, false);
    expect(selected).toEqual(['jev', 'jev', 'heuristic']);
  });
});
