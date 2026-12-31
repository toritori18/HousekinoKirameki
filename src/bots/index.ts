import { heuristicBot } from '@/bots/heuristicBot';
import { randomBot } from '@/bots/randomBot';
import type { Bot } from '@/bots/types';

export { heuristicBot } from '@/bots/heuristicBot';
export { randomBot } from '@/bots/randomBot';
export { simulateGame, type SimulateOptions, type SimulateResult } from '@/bots/simulate';
export { BOT_SEED_MASK, type Bot } from '@/bots/types';

const BOTS = { random: randomBot, heuristic: heuristicBot } as const;

/** 画面で選ぶ CPU の強さ */
export type BotKind = keyof typeof BOTS;

/**
 * 強さの名前から CPU を作る
 * @param kind - 強さ
 * @returns CPU（状態を持たないので、同じオブジェクトを共有する）
 */
export function createBot(kind: BotKind): Bot {
  return BOTS[kind];
}
