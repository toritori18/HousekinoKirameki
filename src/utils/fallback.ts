import type { JevMove } from '@/bots/jevClient';

/**
 * 「jev の判断を使わずに打った」知らせを出す席を更新する。消すのは jev に聞いて成功したときだけで、
 * 聞かない手番（トークンを戻す・勝てる購入など）では変えない
 * @param seats - いま知らせを出している席
 * @param seat - 手を打った席
 * @param jev - jev への問い合わせの結果
 * @returns 新しい席の一覧。変わらなければ同じ配列
 */
export function nextFallbackSeats(
  seats: readonly number[],
  seat: number,
  jev: JevMove['jev']
): readonly number[] {
  // 失敗した席を足す（二重には足さない）
  if (jev === 'failed') {
    return seats.includes(seat) ? seats : [...seats, seat];
  }
  // 成功した席だけを消す
  return jev === 'used' && seats.includes(seat) ? seats.filter((other) => other !== seat) : seats;
}
