import { COLORS, type Card, type Color } from '@/types/game';

/** 1色分の取得カード */
export interface CardGroup {
  color: Color;
  cards: Card[];
}

/**
 * 取得カードの並び順。点数の高い順、同点は段の高い順、段も同じなら ID 順
 * @param a - 比べるカード
 * @param b - 比べるカード
 * @returns a を先に並べるなら負の値
 */
function compareCards(a: Card, b: Card): number {
  // 環境で順番が変わらないように、ID は localeCompare ではなく文字コードで比べる
  return b.points - a.points || b.tier - a.tier || (a.id < b.id ? -1 : 1);
}

/**
 * 取得カードを色ごとに分けて、各色の中を並べ替える
 * @param cards - 取得カード
 * @returns COLORS の順の5色分。カードが無い色は空の配列
 */
export function groupCardsByColor(cards: readonly Card[]): CardGroup[] {
  // filter が複製を作るので、sort は cards を書き換えない
  return COLORS.map((color) => ({
    color,
    cards: cards.filter((card) => card.color === color).sort(compareCards),
  }));
}
