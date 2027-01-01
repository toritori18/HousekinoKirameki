import { scoreOf } from '@/engine';
import type { PlayerState, Ranking } from '@/types/game';
import { HUMAN_SEAT } from '@/types/ui';
import { playerName } from '@/utils/labels';

/**
 * 結果の見出しを作る
 * @param ranking - 全員の順位
 * @returns 人間から見た勝ち負けの文
 */
export function resultHeadline(ranking: readonly Ranking[]): string {
  const winners = ranking.filter((entry) => entry.rank === 1).map((entry) => entry.player);
  const names = winners.map(playerName).join('・');
  // 人間が1位にいなければ、勝った CPU の名前を出す
  if (!winners.includes(HUMAN_SEAT)) {
    return winners.length === 1 ? `${names}の勝ちです` : `${names}が同率1位で勝ちです`;
  }
  return winners.length === 1 ? 'あなたの勝ちです！' : `引き分けです（${names}が同率1位）`;
}

/**
 * 同じ点数のプレイヤーが、買ったカードの枚数で別の順位になったかを調べる
 * @param ranking - 全員の順位
 * @returns 枚数で順位が分かれた組があれば true
 */
export function isDecidedByCardCount(ranking: readonly Ranking[]): boolean {
  // 同点なのに順位が違うなら、買ったカードの枚数で決まった
  return ranking.some((entry) =>
    ranking.some((other) => other.score === entry.score && other.rank !== entry.rank)
  );
}

/**
 * 点数を、買ったカードの分とパトロンの分に分ける
 * @param player - プレイヤー（見える状態のプレイヤーも渡せる）
 * @returns それぞれの点数
 */
export function pointsBreakdown({ cards, patrons }: Pick<PlayerState, 'cards' | 'patrons'>): {
  cardPoints: number;
  patronPoints: number;
} {
  return {
    cardPoints: scoreOf({ cards, patrons: [] }),
    patronPoints: scoreOf({ cards: [], patrons }),
  };
}
