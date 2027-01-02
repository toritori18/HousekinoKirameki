import type { CpuKind } from '@/types/ui';

/** 開始画面の CPU の強さの初期値（添字 0 が CPU 1） */
export const DEFAULT_BOT_KINDS: readonly CpuKind[] = ['jev', 'jev', 'heuristic'];

/**
 * 選んだ強さから、画面に出して対局に使う強さを決める
 * @param selected - 選んだ強さ
 * @param jevAvailable - jev を使えるか
 * @returns jev を使えないときは、jev の席を heuristic にした一覧
 */
export function effectiveBotKinds(
  selected: readonly CpuKind[],
  jevAvailable: boolean
): readonly CpuKind[] {
  return selected.map((kind) => (kind === 'jev' && !jevAvailable ? 'heuristic' : kind));
}
