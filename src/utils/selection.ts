import { getPayment } from '@/engine';
import type { CardTarget } from '@/types/ui';
import { COLORS, type Action, type Card, type Color, type PlayerState } from '@/types/game';

/** 異なる色を一度に取れる最大の数 */
const MAX_DIFFERENT = 3;

/**
 * 置き場の宝石を押したあとの選択を返す。
 * 1色だけを選んでいて同じ色を2つ取れるときは、もう一度押すと2つになる。
 * 手にならない選び方（4色以上、同じ色2つと別の色）になる追加は受け付けない
 * @param selection - 今の選択
 * @param color - 押した色
 * @param canTakeSame - その色を2つ取る手が合法か
 * @returns 新しい選択
 */
export function toggleGem(
  selection: readonly Color[],
  color: Color,
  canTakeSame: boolean
): Color[] {
  // まだ選んでいない色は足す
  if (!selection.includes(color)) {
    const isPair = selection.length === 2 && selection[0] === selection[1];
    // 同じ色を2つ選んでいるか、上限の色数まで選んでいるときは足さない
    if (isPair || selection.length >= MAX_DIFFERENT) {
      return [...selection];
    }
    return [...selection, color];
  }
  // その色を1つだけ選んでいる状態なら、2つ取る選択に進める
  if (selection.length === 1 && canTakeSame) {
    return [color, color];
  }
  return selection.filter((selected) => selected !== color);
}

/**
 * 宝石の選択を手にする
 * @param selection - 選んでいる色
 * @returns 手。手の形にならない選択は null
 */
export function selectionToAction(selection: readonly Color[]): Action | null {
  // 何も選んでいなければ手が無い
  if (selection.length === 0) {
    return null;
  }
  // 同じ色2つは takeSame
  if (selection.length === 2 && selection[0] === selection[1]) {
    return { type: 'takeSame', color: selection[0] };
  }
  const distinct = new Set(selection).size === selection.length;
  return distinct && selection.length <= MAX_DIFFERENT
    ? { type: 'takeDifferent', colors: [...selection] }
    : null;
}

/**
 * 選択が完成して、そのまま獲得してよいかを調べる。
 * 今の選択が合法で、宝石を1個足した合法手が無ければ完成とする。
 * 取り方のルール上、合法な選択に2個以上足すと合法になる組み合わせは無いので、1個だけ調べる
 * @param selection - 今の選択
 * @param isLegal - 手が今の合法手かを調べる関数
 * @returns 完成していれば true
 */
export function isSelectionComplete(
  selection: readonly Color[],
  isLegal: (action: Action | null) => boolean
): boolean {
  return (
    isLegal(selectionToAction(selection)) &&
    !COLORS.some((color) => isLegal(selectionToAction([...selection, color])))
  );
}

/**
 * 選んでいる対象を買う手にする
 * @param target - 選んでいる対象
 * @returns 手。山札は買えないので null
 */
export function buyAction(target: CardTarget): Action | null {
  // 対象の置き場所ごとに手の形が異なる
  switch (target.kind) {
    case 'board':
      return { type: 'buy', source: 'board', tier: target.tier, slot: target.slot };
    case 'reserved':
      return { type: 'buy', source: 'reserved', index: target.index };
    case 'deck':
      return null;
  }
}

/**
 * 選んでいる対象を予約する手にする
 * @param target - 選んでいる対象
 * @returns 手。予約中のカードは予約できないので null
 */
export function reserveAction(target: CardTarget): Action | null {
  // 対象の置き場所ごとに手の形が異なる
  switch (target.kind) {
    case 'board':
      return { type: 'reserveBoard', tier: target.tier, slot: target.slot };
    case 'deck':
      return { type: 'reserveDeck', tier: target.tier };
    case 'reserved':
      return null;
  }
}

/** clickAction の引数 */
interface CardClick {
  target: CardTarget;
  /** クリックしたカード。山札は null */
  card: Card | null;
  /** 買う人の持ち物 */
  player: Pick<PlayerState, 'tokens' | 'cards'>;
  /** 予約するカードを選んでいる最中なら true */
  reserving: boolean;
  /** 手が今の合法手かを調べる関数 */
  isLegal: (action: Action | null) => boolean;
}

/**
 * カードや山札をクリックしたときに、すぐ行う手を決める。
 * 予約するカードを選んでいる最中は、場のカードと山札は予約し、予約中のカードは選択だけする
 * （予約の途中で、取り消せない購入がその場で行われないようにする）。
 * それ以外は、虹石を使わずに買えるカードだけをすぐ買う（虹石を使うかは、ボタンで確かめてから決める）
 * @param click - クリックした対象と、そのときの状況
 * @returns すぐ行う手。選択するだけなら null
 */
export function clickAction({
  target,
  card,
  player,
  reserving,
  isLegal,
}: CardClick): Action | null {
  // 予約中のカードは予約できず reserveAction が null になるので、選択だけになる
  if (reserving) {
    const reserve = reserveAction(target);
    return isLegal(reserve) ? reserve : null;
  }
  const buy = buyAction(target);
  // 山札と、今は買えないカードは選択だけする
  if (!card || !isLegal(buy)) {
    return null;
  }
  return getPayment(player, card)?.rainbow === 0 ? buy : null;
}

/**
 * 予約しても虹石がもらえないことを知らせるかを調べる
 * @param canReserve - 人間が行動を選べて、予約できるなら true
 * @param rainbowSupply - 置き場の虹石の数
 * @returns 知らせるなら true
 */
export function reservesWithoutRainbow(canReserve: boolean, rainbowSupply: number): boolean {
  return canReserve && rainbowSupply === 0;
}
