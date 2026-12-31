/** シード付きの乱数 */
export interface Rng {
  /**
   * @returns 0 以上 1 未満の数
   */
  next(): number;
  /**
   * @param n - 上限（この値は含まない）
   * @returns 0 以上 n 未満の整数
   */
  int(n: number): number;
}

/** 状態が 0 になるシードの代わりに使う値（Marsaglia の論文の例の初期値） */
const ZERO_SEED_REPLACEMENT = 2463534242;

/** 32 ビット符号なし整数が取りうる値の個数 */
const UINT32_RANGE = 2 ** 32;

/**
 * 32ビットの xorshift で乱数を作る。シフトの組は [13, 17, 5]。
 * 出典: G. Marsaglia, "Xorshift RNGs", Journal of Statistical Software 8(14), 2003, pp.1–6
 * （https://www.jstatsoft.org/article/view/v008i14）
 * @param seed - シード。32 ビット符号なし整数に変換して使う。0 は 2463534242 に置き換える
 * @returns 乱数
 */
export function createRng(seed: number): Rng {
  let y = seed >>> 0 || ZERO_SEED_REPLACEMENT;

  const next = (): number => {
    // ビット演算の結果は符号付きになるため、毎回 >>> 0 で符号なしに戻す
    y = (y ^ (y << 13)) >>> 0;
    y = (y ^ (y >>> 17)) >>> 0;
    y = (y ^ (y << 5)) >>> 0;
    return y / UINT32_RANGE;
  };

  return {
    next,
    int: (n: number): number => Math.floor(next() * n),
  };
}

/**
 * Fisher–Yates のシャッフル（Durstenfeld 版）
 * 出典: R. Durstenfeld, "Algorithm 235: Random permutation", Communications of the ACM 7(7), 1964,
 * p.420（DOI 10.1145/364520.364540）
 * @param items - 元の配列（変更しない）
 * @param rng - 乱数
 * @returns 並べ替えた新しい配列
 */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  // 末尾から順に、まだ確定していない範囲の1つと入れ替えて確定させる
  for (let i = result.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
