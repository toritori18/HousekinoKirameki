// 編成ごとの *.eval.ts が使う共通の処理。対局を行い、結果を logs/ に書き出す
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spreadSeed } from '@tests/bots/seeds';
import { renderReport } from '@tests/evaluation/report';
import {
  OPENING_ROUNDS,
  sharesBoardTarget,
  type GameRecord,
  type Tally,
} from '@tests/evaluation/stats';
import { describe, expect, it } from 'vitest';
import { createBot, simulateGame, type BotKind } from '@/bots';

/** 編成ごとの対局数（暫定値。出典なし） */
const GAMES = 1000;
/** 打ち切る手番の数（出典なし） */
const MAX_TURNS = 1000;
const PLAYER_COUNT = 4;
/** 1つの編成にかけてよい時間（ミリ秒。出典なし） */
const TIMEOUT_MS = 300_000;

/**
 * 1つの編成を評価するテストを登録する
 * @param heuristicCount - HeuristicBot の数（残りは RandomBot）
 */
export function describeEvaluation(heuristicCount: number): void {
  describe(`評価: HeuristicBot ${heuristicCount}体`, () => {
    it(
      `${GAMES}局を打ち切らずに終え、結果を書き出す`,
      () => {
        const games: GameRecord[] = [];
        let truncatedCount = 0;
        // シードを変えながら対局する
        for (let i = 0; i < GAMES; i++) {
          // 席の偏りが出ないように、HeuristicBot の席を対局ごとに1つずつずらす
          const kinds = Array.from({ length: PLAYER_COUNT }, (_, seat): BotKind => {
            const shifted = (seat + PLAYER_COUNT - (i % PLAYER_COUNT)) % PLAYER_COUNT;
            return shifted < heuristicCount ? 'heuristic' : 'random';
          });
          const heuristicSeats = kinds.flatMap((kind, seat) =>
            kind === 'heuristic' ? [seat] : []
          );
          const sharedTargets: Tally = { taken: 0, offered: 0 };
          const openingSharedTargets: Tally = { taken: 0, offered: 0 };
          const { state, result, truncated } = simulateGame({
            bots: kinds.map(createBot),
            seed: spreadSeed(i),
            maxTurns: MAX_TURNS,
            onAction: (current) => {
              const seat = current.currentPlayer;
              const others = heuristicSeats.filter((other) => other !== seat);
              // 比べる相手がいる HeuristicBot の、行動を選ぶ時点だけを数える
              if (current.phase !== 'action' || kinds[seat] !== 'heuristic' || !others.length) {
                return;
              }
              const shared = sharesBoardTarget(current, seat, others);
              // 目標が自分の予約カードの手番は数えない
              if (shared === null) {
                return;
              }
              // 序盤の手番は、全体と序盤の両方に数える
              const opening = current.turnCount < OPENING_ROUNDS * PLAYER_COUNT;
              for (const tally of opening
                ? [sharedTargets, openingSharedTargets]
                : [sharedTargets]) {
                tally.offered += 1;
                tally.taken += shared ? 1 : 0;
              }
            },
          });
          // 打ち切った対局は、数だけ記録して集計から除く
          if (truncated) {
            truncatedCount++;
          } else {
            games.push({ kinds, state, result, sharedTargets, openingSharedTargets });
          }
        }

        const directory = new URL('../../logs/', import.meta.url);
        mkdirSync(fileURLToPath(directory), { recursive: true });
        writeFileSync(
          fileURLToPath(new URL(`evaluation-${heuristicCount}.md`, directory)),
          renderReport({ heuristicCount, playerCount: PLAYER_COUNT, games, truncatedCount })
        );

        // 勝率は合否にしない。対局が壊れたことに気付くための確認だけを行う
        expect(truncatedCount).toBe(0);
        expect(games).toHaveLength(GAMES);
      },
      TIMEOUT_MS
    );
  });
}
