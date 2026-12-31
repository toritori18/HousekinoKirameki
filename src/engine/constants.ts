import { COLORS, type Tier, type TokenType } from '@/types/game';

/** 人数ごとの宝石の数（1色あたり） */
export const GEMS_BY_PLAYER_COUNT: Readonly<Partial<Record<number, number>>> = { 2: 4, 3: 5, 4: 7 };

/** 虹石の数 */
export const RAINBOW_COUNT = 5;

/** 各段の場に並べる枚数 */
export const BOARD_SLOTS_PER_TIER = 4;

/** 予約できる枚数の上限 */
export const MAX_RESERVED = 3;

/** 手番の終わりに持てるトークンの上限 */
export const MAX_TOKENS = 10;

/** 同じ色を2つ取るのに必要な、置き場の個数 */
export const TAKE_SAME_MIN_SUPPLY = 4;

/** 終了の合図になる点数 */
export const WINNING_SCORE = 15;

/**
 * 公開するパトロンの枚数を返す
 * @param playerCount - 対局の人数
 * @returns パトロンの枚数
 */
export function patronCount(playerCount: number): number {
  return playerCount + 1;
}

/** 画面で使う対局の人数（エンジンは2〜4人に対応する） */
export const GAME_PLAYER_COUNT = 4;

/** CPU が1手を打つまでの待ち時間（ミリ秒） */
export const CPU_DELAY_MS = 800;

/** 段の一覧 */
export const TIERS: readonly Tier[] = [1, 2, 3];

/** トークンの種類の一覧 */
export const TOKEN_TYPES: readonly TokenType[] = [...COLORS, 'rainbow'];
