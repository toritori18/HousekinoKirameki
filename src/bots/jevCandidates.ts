// jev に評価させる札の選び方。サーバー（質問を組み立てる）と、ブラウザ（呼ぶかを決める）で共有する
import {
  RIVAL_FACTOR,
  buyValue,
  canRivalBuy,
  findTarget,
  maxBy,
  shortfall,
  soloTargetScore,
  targetCandidates,
} from '@/bots/heuristicBot';
import { JEV_MAX_CANDIDATES } from '@/bots/jevConstants';
import type { Card, PlayerView } from '@/types/game';

/**
 * HeuristicBot の評価の上位の札を選ぶ。HeuristicBot が選ぶ札（買う札・目標・早めに残したい札）と
 * 自分の予約は必ず含め、残りを目標の評価の高い順に足す
 * @param view - 手番のプレイヤーから見える状態
 * @returns 札（重複なし。上限は JEV_MAX_CANDIDATES）
 */
export function jevCandidates(view: PlayerView): Card[] {
  const me = view.players[view.me];
  const reserved = me.reserved ?? [];
  const all = targetCandidates(view);
  /** 目標の評価。findTarget と同じ式 */
  const targetValue = (card: Card): number =>
    soloTargetScore(view, card) *
    (!reserved.some((own) => own.id === card.id) && canRivalBuy(view, card) ? RIVAL_FACTOR : 1);
  const picks = [
    maxBy(
      all.filter((card) => shortfall(me, card) === 0),
      (card) => buyValue(view, card)
    ),
    findTarget(view),
    maxBy(all, (card) => soloTargetScore(view, card)),
    ...reserved,
    ...[...all].sort((a, b) => targetValue(b) - targetValue(a)),
  ].filter((card): card is Card => card !== undefined);
  return [...new Map(picks.map((card) => [card.id, card])).values()].slice(0, JEV_MAX_CANDIDATES);
}
