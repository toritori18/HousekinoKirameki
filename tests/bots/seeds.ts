/** 連番を散らすために掛ける奇数の定数（任意の値。出典なし） */
const SEED_MULTIPLIER = 2654435761;

/**
 * 連番から、32ビット全体に散らばるシードを作る。
 * 小さい値が続くシードは乱数の最初の出力が 0 に偏るため、テストの対局が偏らないようにする
 * @param index - 0 始まりの番号
 * @returns シード
 */
export function spreadSeed(index: number): number {
  return ((index + 1) * SEED_MULTIPLIER) >>> 0;
}
