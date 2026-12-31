import { spreadSeed } from '@tests/bots/seeds';
import { describe, expect, it } from 'vitest';
import { heuristicBot, randomBot, simulateGame } from '@/bots';

/** 受け入れ基準の対局数と、必要な1位の数（docs/requirements.md 7章） */
const GAMES = 200;
const REQUIRED_WINS = 180;
/** 打ち切る手番の数。打ち切った対局は1位に数えない（出典なし） */
const MAX_TURNS = 1000;
const SEATS = 4;

describe('受け入れ基準', () => {
  it('4人戦で HeuristicBot が 200局中 180局以上1位になる', () => {
    let wins = 0;
    // シードごとに HeuristicBot の席を入れ替える
    for (let i = 0; i < GAMES; i++) {
      const seat = i % SEATS;
      const bots = Array.from({ length: SEATS }, (_, s) => (s === seat ? heuristicBot : randomBot));
      const seed = spreadSeed(i);
      const { result, truncated } = simulateGame({ bots, seed, maxTurns: MAX_TURNS });
      // 打ち切りの対局は数えない
      if (!truncated && result.find((entry) => entry.player === seat)?.rank === 1) {
        wins++;
      }
    }
    expect(wins).toBeGreaterThanOrEqual(REQUIRED_WINS);
  }, 60_000);
});
