import type { BotKind } from '@/bots';
import type { Tier } from '@/types/game';

/** 人間の席の番号 */
export const HUMAN_SEAT = 0;

/** 1局の設定 */
export interface GameConfig {
  /** 席 1〜3 の CPU の強さ（添字 0 が席 1） */
  botKinds: readonly BotKind[];
  /** 対局のシード */
  seed: number;
}

/** 画面で選んでいるカードや山札 */
export type CardTarget =
  | { kind: 'board'; tier: Tier; slot: number }
  | { kind: 'deck'; tier: Tier }
  | { kind: 'reserved'; index: number };

/** パトロンの衣装と小物を塗る色のクラス名 */
export interface PatronColors {
  body: string;
  hat: string;
  accent: string;
}
