import { createHash } from 'node:crypto';
import { spreadSeed } from '@tests/bots/seeds';
import { describe, expect, it } from 'vitest';
import { heuristicBot, simulateGame } from '@/bots';
import { actionKey } from '@/engine';

/**
 * HeuristicBot 4体の対局の、手の並びのハッシュ（シードは spreadSeed(0) から順）。
 * JevBot のために関数を切り出す前のコードで記録した値。
 * HeuristicBot の判断を意図して変えたときは、値を更新する
 */
const RECORDED = [
  '77f9a70340f16a0c',
  'b882b52292c8a49a',
  '422020614c2f5025',
  '1e20bd3d0ff4d727',
  '8d9c80d55d936e43',
  '992471a551d1aad6',
  'aef8780d7fa473b5',
  'fac9998409765959',
];

describe('HeuristicBot の挙動', () => {
  it('記録した対局と同じ手を打つ', () => {
    const hashes = RECORDED.map((_, i) => {
      const keys: string[] = [];
      simulateGame({
        bots: Array.from({ length: 4 }, () => heuristicBot),
        seed: spreadSeed(i),
        maxTurns: 500,
        onAction: (_state, action) => keys.push(actionKey(action)),
      });
      return createHash('sha256').update(keys.join('\n')).digest('hex').slice(0, 16);
    });
    expect(hashes).toEqual(RECORDED);
  });
});
