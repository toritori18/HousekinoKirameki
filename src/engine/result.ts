import { TOKEN_TYPES } from '@/engine/constants';
import type { GameState, GemCounts, PlayerState, Ranking, TokenCounts } from '@/types/game';

/**
 * 点数（買ったカード + パトロン）
 * @param player - プレイヤー（見える状態のプレイヤーも渡せる）
 * @returns 点数
 */
export function scoreOf(player: Pick<PlayerState, 'cards' | 'patrons'>): number {
  return [...player.cards, ...player.patrons].reduce((sum, item) => sum + item.points, 0);
}

/**
 * 色ごとのボーナス（買ったカードの色の枚数）
 * @param player - プレイヤー（見える状態のプレイヤーも渡せる）
 * @returns ボーナス
 */
export function bonusOf(player: Pick<PlayerState, 'cards'>): GemCounts {
  const bonus: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, jet: 0 };
  // 買ったカード1枚につき、その色の割引が1増える
  for (const card of player.cards) {
    bonus[card.color] += 1;
  }
  return bonus;
}

/**
 * 持っているトークンの合計（虹石を含む）
 * @param tokens - 種類ごとの個数
 * @returns 合計の個数
 */
export function countTokens(tokens: TokenCounts): number {
  return TOKEN_TYPES.reduce((sum, token) => sum + tokens[token], 0);
}

/**
 * 順位を返す。点数の高い順、同点なら買ったカードの少ない順、それも同じなら同じ順位
 * @param state - 対局の状態
 * @returns 順位の高い順の一覧（同じ順位は席の番号順）
 */
export function getResult(state: GameState): Ranking[] {
  const sorted = state.players
    .map((player, index) => ({
      player: index,
      score: scoreOf(player),
      cardCount: player.cards.length,
    }))
    .sort((a, b) => b.score - a.score || a.cardCount - b.cardCount);

  return sorted.map((entry) => ({
    ...entry,
    // 同じ成績の先頭の位置を順位にする
    rank:
      sorted.findIndex(
        (other) => other.score === entry.score && other.cardCount === entry.cardCount
      ) + 1,
  }));
}
