import { TOKEN_TYPES } from '@/engine';
import type { TokenCounts } from '@/types/game';

/**
 * 持っているトークンの合計（虹石を含む）
 * @param tokens - 種類ごとの個数
 * @returns 合計の個数
 */
export function countTokens(tokens: TokenCounts): number {
  return TOKEN_TYPES.reduce((sum, token) => sum + tokens[token], 0);
}
