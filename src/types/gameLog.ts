import type { JevMove } from '@/bots/jevClient';
import type { Action } from '@/types/game';
import type { CpuKind } from '@/types/ui';

/** 対局の記録の1手分 */
export interface GameLogMove {
  action: Action;
  /** 対局の開始からの経過ミリ秒 */
  at: number;
  /** jev への問い合わせの結果（jev の CPU の手だけ） */
  jev?: JevMove['jev'];
}

/** /api/game-log に送る本文 */
export interface GameLogRequest {
  seed: number;
  /** 席 1〜3 の CPU の種類 */
  botKinds: readonly CpuKind[];
  /** 対局を開始した時刻（ミリ秒） */
  startedAt: number;
  moves: readonly GameLogMove[];
}
