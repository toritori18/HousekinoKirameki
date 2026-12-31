import type { Rng } from '@/engine/rng';
import type { Action, PlayerView } from '@/types/game';

/** CPU の乱数のシードを、山札に使うシードと別の列にするための値（任意の定数。出典なし） */
export const BOT_SEED_MASK = 0x5f356495;

/** CPU。状態を持たず、毎回渡される引数だけで手を決める */
export interface Bot {
  readonly name: string;
  /**
   * 見える状態と合法手から、1手を選ぶ。同じ引数と同じ乱数の状態なら、同じ手を返す
   * @param view - 手番のプレイヤー（自分）から見える状態
   * @param legal - 合法手（1つ以上）
   * @param rng - 乱数
   * @returns legal の中の1手
   */
  chooseAction(view: PlayerView, legal: Action[], rng: Rng): Action;
}
