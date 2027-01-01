// JevBot の値。jev の検証（docs/jev-spike.md）の結果を見て決めた暫定値。出典なし

/** jev の値を行動に変えるしきい値と重み。暫定値。出典なし */
export const JEV_THRESHOLDS = {
  /** 今は点を取る局面（phase の noul）がこの値を超えたら、点数を重く見る */
  phaseYes: 0.6,
  /** この値を下回ったら、点数を軽く見る。この値から phaseYes までは「判断なし」 */
  phaseNo: 0.4,
  /** 札の評価（fit の score）の差がこの値未満なら「判断なし」として、HeuristicBot の順位に従う */
  scoreGap: 0.3,
  /** 点を取る局面のときに、札の点数に掛ける値 */
  scorePointWeight: 2,
  /** ボーナスを増やす局面のときに、札の点数に掛ける値 */
  buildPointWeight: 0.5,
} as const;

/** jev に評価させる札の上限（予約の上限の3枚に、場の候補を足せる数）。暫定値。出典なし */
export const JEV_MAX_CANDIDATES = 6;

/** サーバーから jev を待つ時間（ミリ秒）。再試行はしない。暫定値。出典なし */
export const JEV_UPSTREAM_TIMEOUT_MS = 2000;

/** ブラウザが自分のサーバーの応答を待つ時間（ミリ秒）。上の値より長くする。暫定値。出典なし */
export const JEV_CLIENT_TIMEOUT_MS = 4000;
