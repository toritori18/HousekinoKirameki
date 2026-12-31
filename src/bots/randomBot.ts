import type { Bot } from '@/bots/types';

/** 合法手の中から一様ランダムに1つ選ぶ CPU */
export const randomBot: Bot = {
  name: 'random',
  chooseAction: (_view, legal, rng) => legal[rng.int(legal.length)],
};
