// JevBot の値。jev の検証（docs/jev-spike.md）の結果を見て決めた暫定値。出典なし

/** jev の値を行動に変えるしきい値。暫定値。出典なし */
export const JEV_THRESHOLDS = {
  /** 手の評価（fit の score）の差がこの値未満なら「判断なし」として、先読みの順位に従う */
  scoreGap: 0.3,
} as const;

/** 先読み（試し打ち）の値。出典なし */
export const LOOKAHEAD = {
  /** 1手を決める試し打ちの延べ回数の上限。回の終わりに、この回数以上なら終える */
  budget: 3000,
  /** 1回に、候補1手あたり試し打ちする回数 */
  roundSamples: 10,
  /** 候補1手あたりの試し打ちがこの回数以上になってから、手を外す */
  minSamples: 20,
  /** 合計が最大の手との差の平均が、標準誤差のこの倍数を超えた手を外す */
  dropStandardErrors: 2,
  /** 評価値が1位からこの差以内の手を僅差とする。暫定値 */
  closeGap: 0.03,
  /** 続けて計算する時間の目安（ミリ秒）。超えたら画面の処理に譲る */
  yieldMs: 30,
  /** 試し打ちを打ち切る手番の数 */
  maxTurns: 300,
  /** 評価値に足す、点差1点の重み */
  marginWeight: 0.02,
  /** 評価値に数える点差の上限 */
  marginCap: 10,
} as const;

/** 試し打ちの打ち方の係数。自動対局で調整した値。出典なし */
export const PLAYOUT_POLICY = {
  /** 終盤ほど点数を重くする量（重みは 1 + この値 × 最高点 ÷ 勝利の点数） */
  latePointWeight: 1.814,
  /** どの札にもある土台の値打ち */
  baseValue: 0.49,
  /** パトロンへの寄与の重み */
  patronWeight: 0.068,
  /** ほかの得点札への使い道の重み */
  pointUseWeight: 0.138,
  /** 支払う宝石1個の費用 */
  gemCost: 0.072,
  /** 値打ちの下限 */
  minValue: 0.01,
  /** 集める手間に足す値 */
  effortOffset: 2.174,
  /** 手間の指数 */
  effortExponent: 1.605,
  /** 置き場から集められない宝石の重み */
  blockedWeight: 0.64,
  /** 相手に買われそうな札の評価に掛ける値 */
  rivalFactor: 0.445,
  /** 早めに予約する札の、点数の下限 */
  earlyReserveMinPoints: 1.465,
  /** 早めに予約する札の、自分の不足数の上限 */
  earlyReserveMaxShortfall: 3,
  /** すぐ買える札の評価に掛ける値 */
  buyableFactor: 0.708,
} as const;

/** jev に評価させる札の上限（予約の上限の3枚に、場の候補を足せる数）。暫定値。出典なし */
export const JEV_MAX_CANDIDATES = 6;

/** サーバーから jev を待つ時間（ミリ秒）。再試行はしない。暫定値。出典なし */
export const JEV_UPSTREAM_TIMEOUT_MS = 2000;

/** ブラウザが自分のサーバーの応答を待つ時間（ミリ秒）。上の値より長くする。暫定値。出典なし */
export const JEV_CLIENT_TIMEOUT_MS = 4000;
