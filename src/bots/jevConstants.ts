// JevBot の値。jev の検証（docs/jev-spike.md）の結果を見て決めた暫定値。出典なし

/** jev の値を行動に変えるしきい値。暫定値。出典なし */
export const JEV_THRESHOLDS = {
  /** 手の評価（fit の score）の差がこの値未満なら「判断なし」として、先読みの順位に従う */
  scoreGap: 0.3,
} as const;

/** 先読み（試し打ち）の値。出典なし */
export const LOOKAHEAD = {
  /** 1手を決める試し打ちの回数の目安 */
  budget: 1000,
  /** 候補がこの数以下になった回で終える */
  finalists: 4,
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

/** jev に評価させる札の上限（予約の上限の3枚に、場の候補を足せる数）。暫定値。出典なし */
export const JEV_MAX_CANDIDATES = 6;

/** サーバーから jev を待つ時間（ミリ秒）。再試行はしない。暫定値。出典なし */
export const JEV_UPSTREAM_TIMEOUT_MS = 2000;

/** ブラウザが自分のサーバーの応答を待つ時間（ミリ秒）。上の値より長くする。暫定値。出典なし */
export const JEV_CLIENT_TIMEOUT_MS = 4000;
