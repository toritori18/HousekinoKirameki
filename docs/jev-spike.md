# jev の技術検証（CPU の判断に使えるか）

工程2（jev の技術検証）の結果。
工程の全体と JevBot の方針（状況・評価・行動の3段階）は [direction-proposal.md](direction-proposal.md)、
ルールは [rules.md](rules.md) を参照する。
開発支援で使っている jev は [jev.md](jev.md) を参照する（この資料の対象は、ゲームの CPU の判断）。

## 1. まとめ

**盤面を「生の一覧 + コードで計算した事実」で書けば、次へ進む条件を満たす。**
生の一覧だけでは、正答率が届かない。

| 条件 | 結果 | 合否 |
|---|---|---|
| 1手の応答が2秒以内（95パーセンタイル） | 最も遅い条件でも 321ms（3並列・質問10） | 合格 |
| 正答率 80% 以上（盤面に事実を足す） | 22/24 = 92% | 合格 |
| 正答率 80% 以上（盤面は生の一覧だけ） | 17/24 = 71% | 不合格 |

正答率は、改良後の質問文を、改良に使っていない局面で測ったもの。

- 応答時間は、質問を1問から20問に増やしてもほとんど変わらなかった
- 1回の費用は、質問20問・事実ありで約 0.00016 USD。
  検証全体では約 0.047 USD
- 「点数重視」などの好みを質問文に足すと、候補の評価は狙いどおりに変わった
- 相手が勝ちに届くか、妨害すべきかなど、コードで計算できることは jev に聞かないほうがよい
- **確かめたのは「答えがはっきりした局面を正しく読めるか」で、対局の強さは測っていない**（6章）

## 2. 条件

| 項目 | 内容 |
|---|---|
| 実施日 | 2027-01-02 |
| 接続先 | OpenRouter 経由 |
| モデル | `typesafe/jev-1.16-20261216`（指定は `jev-latest`） |
| 呼び出し方 | `.claude/jev/lib/jev-client.ps1` の `Invoke-Jev`（Windows PowerShell 5.1） |
| 応答時間の測定に使った盤面 | HeuristicBot 4体の対局の途中の盤面 |
| 調整用の局面（正答率） | 24局面・44項目（戦略の判断 32、単純な計算 12） |
| 最終測定用の局面（正答率） | 別の 15局面・24項目（戦略の判断 17、単純な計算 7） |
| 好みの指定の局面 | 6局面 |

- 正答率の局面は、この検証のために作った架空のもの。
  jev には、手番のプレイヤーから見える情報（`PlayerView`）だけを送った
- 正解とその理由は、API を呼ぶ前にファイルに書いて固定し、結果を見て変えていない。
  最終測定用の局面の正解も、同時に固定した
- 質問文の改良は1回だけ行った。
  調整用の結果を見て直し、最終測定用の結果は直したあとに初めて見た
- 判定の方法: noul（「はい」の確率）は 0.5 を境にする。
  札の優劣は、2枚の score の上下が正しければ正解とする
- 応答時間には、接続を確立するための最初の1回を含めていない

## 3. 結果

### A. 応答時間と費用

時間の単位は ms。
費用は1回の依頼あたりの USD。

| 条件 | 回数 / 成功 | 中央値 | 95パーセンタイル | 最大 | 入力トークンの平均 | 費用 |
|---|---|---|---|---|---|---|
| 事実あり・質問1 | 30 / 29 | 174 | 228 | 253 | 2240 | 0.000094 |
| 事実あり・質問5 | 30 / 30 | 198 | 255 | 1281 | 2599 | 0.000109 |
| 事実あり・質問10 | 30 / 30 | 193 | 220 | 232 | 3159 | 0.000133 |
| 事実あり・質問20 | 30 / 29 | 196 | 263 | 1841 | 3718 | 0.000156 |
| 事実あり・質問10・3並列 | 30 / 30 | 193 | 321 | 401 | 3170 | 0.000133 |
| 事実あり・質問20・3並列 | 30 / 30 | 192 | 257 | 361 | 3730 | 0.000157 |
| 生の一覧・質問10 | 20 / 20 | 190 | 216 | 363 | 2286 | 0.000096 |
| 生の一覧・質問20 | 20 / 20 | 195 | 211 | 364 | 2835 | 0.000119 |

- 中央値・95パーセンタイル・最大は、成功した依頼の値。
  95パーセンタイルは、小さい順に並べて上位 5% の境にある実測値
- 3並列で、3件すべてが返るまでの時間は、質問10で中央値 253 / 95パーセンタイル 435、
  質問20で 242 / 396
- 毎回新しいプロセスから接続した場合（小さい依頼を10回）は、336〜374ms
- 測定の依頼は全部で 458件で、失敗は3件（タイムアウト1件、通信エラー2件）。
  回数の上限超え（429）は無かった
- 失敗した3件は、どれも指定した約10秒のタイムアウトまで待たされた

### B・C. 盤面の書き方と判断の質

同じ局面・同じ質問で、盤面の書き方を2通り比べた（書き方は4章）。

| 局面 | 質問文 | 生の一覧 | 事実あり |
|---|---|---|---|
| 調整用 | 改良前 | 34/44 = 77% | 40/44 = 91% |
| 調整用 | 改良後 | 35/44 = 80% | 42/44 = 95% |
| 最終測定用 | 改良前 | 17/24 = 71% | 22/24 = 92% |
| 最終測定用 | 改良後 | 17/24 = 71% | 22/24 = 92% |

戦略の判断だけの正答率は、次のとおり。

| 局面 | 質問文 | 生の一覧 | 事実あり |
|---|---|---|---|
| 調整用 | 改良後 | 23/32 = 72% | 30/32 = 94% |
| 最終測定用 | 改良後 | 12/17 = 71% | 17/17 = 100% |

- 調整用・改良後・事実ありの誤り2項目は、通信エラーで回答が無かったもの（回答があった項目はすべて正解）
- 最終測定用の noul は、正解が「はい」7件、「いいえ」12件。
  すべて「いいえ」と答えても、noul の正答率は 63% になる
- 改良で、最終測定用の正答率は変わらなかった。
  ただし事実ありでは、正解が「はい」の項目の値の最小が、
  妨害で 0.56 から 0.92、予約で 0.52 から 0.81 に上がり、しきい値との間に余裕ができた

間違えた局面の要点:

| 盤面 | 間違え方 |
|---|---|
| 事実あり | 相手の蒼が4枚・紫が3枚のときに「明らかに蒼に集中している」と答えた（0.83） |
| 事実あり | 14点だが今は買える札が無い相手が、次の手番で15点に届くと答えた（0.60） |
| 生の一覧 | 札を今買えるかどうかを読み取れない（買うべき札に「いいえ」と答える） |
| 生の一覧 | 相手が札を買って15点に届くことに気づかず、妨害や予約に「いいえ」と答える |
| 生の一覧 | パトロンに効く札を、効かない札より低く採点することがある |

改良前の事実ありでは、相手の勝ちを止める局面で「妨害しない」と答えることがあった。
何をもって妨害すべきとするかが、質問文に無かった。

### D. 答えのばらつき

同じ依頼を5回送り、値の幅（最大 − 最小）を調べた。

| 型 | 質問の数 | 幅の中央値 | 幅の95パーセンタイル | 幅の最大 | 5回とも同じ |
|---|---|---|---|---|---|
| noul（0〜1） | 40 | 0.05 | 0.18 | 0.20 | 8 |
| score（0〜3） | 28 | 0.15 | 0.26 | 0.45 | 0 |

- noul が 0.5 をまたいで判定が変わったのは、40問中3問（生の一覧が2問、事実ありが1問）
- 事実ありで判定が変わった1問は、値が 0.33〜0.53 だった

### E. 好みの指定

点数の高い札、パトロンに効く0点の札、相手が欲しい札の3枚を採点し、
好みに合う札が3枚の中で最高点なら成功とした（期待する札は事前に固定した）。

| 好みの指定 | 最高点になるべき札 | 生の一覧 | 事実あり |
|---|---|---|---|
| 点数重視 | 点数の高い札 | 6/6 | 6/6 |
| パトロン重視 | パトロンに効く札 | 2/6 | 6/6 |
| 妨害重視 | 相手が欲しい札 | 6/6 | 6/6 |

事実ありの、6局面の score の平均（0〜3）:

| 指定 | 点数の高い札 | パトロンに効く札 | 相手が欲しい札 |
|---|---|---|---|
| 指定なし | 1.37 | 2.26 | 2.04 |
| 点数重視 | 2.23 | 0.57 | 1.50 |
| パトロン重視 | 0.54 | 2.51 | 2.22 |
| 妨害重視 | 0.59 | 0.56 | 2.53 |

6局面は、2つの型の色を入れ替えて作ったもので、独立した6件ではない。

## 4. 採用する質問文と盤面の書き方

### 質問文（改良後）

質問文は英語で書いた。
日本語の質問文は試していない。
`{n}` は相手の番号、`{color}` は宝石の色、`{label}` は札やパトロンの記号（`C1`、`R1`、`N1` など）。

```text
phase (noul)
  Is this a point in the game where `me` should prioritize scoring points now, rather than buying cheap cards to build up bonuses?

block (noul)
  Should `me` use this turn to reserve a card in order to stop an opponent from winning?
  criteria.true:  Some opponent can buy a card right now that would take that opponent to 15 or more points, and `me` cannot reach 15 this turn
  criteria.false: No opponent can reach 15 with a card it can afford now, or `me` can reach 15 this turn and should simply win

threat (noul)
  Can opp{n} reach 15 or more points on opp{n}'s next turn by buying a card that opp{n} can already afford right now (counting a patron gained by that purchase)? Cards opp{n} cannot afford right now do not count.

color (noul)
  Is opp{n} concentrating on {color}, having clearly more {color} bonuses than any other color?

patron (noul)
  Is pursuing patron {label} a worthwhile goal for `me` from this position?

reserve (noul)
  Is reserving card {label} with this turn a good move for `me`?
  criteria.true:  `me` cannot buy it right now, and either an opponent can buy it right now and that would hurt `me` badly, or it is valuable and `me` is close to affording it and risks losing it
  criteria.false: `me` can already buy it right now (buying is better than reserving), or it is far out of reach and no opponent threatens to take it

buy (noul)
  Is buying card {label} this turn a good move for `me`?

fit (score)
  How well does pursuing card {label} (buying it now, or collecting gems to buy it soon) fit the best strategy for `me` in this position?
  criteria (0〜3):
    Poor: pursuing this card would not help `me` now
    Weak: of little use to `me` now
    Good: a sensible target for `me` now
    Excellent: one of the very best things `me` can pursue now
```

好みを指定するときは、fit の質問文の先頭に次の1文を足す。

```text
点数重視:     `me` plays a points-focused style: getting points as fast as possible matters most; patrons and hindering opponents matter little.
パトロン重視: `me` plays a patron-focused style: collecting the bonuses that attract patrons matters most; card points and hindering opponents matter little.
妨害重視:     `me` plays a disruption-focused style: taking away the cards that opponents want matters most; own points and patrons matter little.
```

- 改良で変えたのは、block・threat・reserve の3つだけ
- 応答時間（A）は、改良前の質問文で測った
- 質問の名前はモデルに送られないため、意味はすべて質問文に書く

### 盤面の書き方

1つの JSON を文字列にして送る。
「生の一覧」は `facts_computed_by_code` を除いた部分、
「事実あり」はそれに英文の事実を足したもの。
文字数の平均は、生の一覧が約 3300、事実ありが約 6000。

下は事実ありの例（架空の局面。一覧と事実は一部を省略）。

```json
{
  "rules": "Splendor-like gem card game for 4 players. On a turn a player does exactly one of: take gems, reserve one card (gets one wild \"rainbow\" token, max 3 reserved), or buy one card. Each bought card gives its points and a permanent bonus (discount) of one gem of its color. A patron gives 3 points automatically to the first player whose bonuses meet its requirement. Reaching 15 points triggers the end of the game; most points wins. `me` is the player being advised; opp1, opp2, opp3 play after `me` in that order.",
  "gem_supply": { "ruby": 7, "sapphire": 6, "emerald": 6, "amethyst": 6, "jet": 6, "rainbow": 5 },
  "board_cards": [
    { "label": "C12", "tier": 3, "color": "ruby", "points": 4, "cost": { "emerald": 5, "jet": 4 } }
  ],
  "players": [
    {
      "name": "me",
      "tokens": { "sapphire": 1, "amethyst": 1 },
      "bought_cards": [{ "color": "ruby", "points": 0 }, { "color": "amethyst", "points": 3 }],
      "patrons_owned": [],
      "reserved_cards": []
    },
    {
      "name": "opp1",
      "tokens": { "emerald": 1, "jet": 1 },
      "bought_cards": [{ "color": "emerald", "points": 3 }, { "color": "jet", "points": 4 }],
      "patrons_owned": [],
      "reserved_count": 0
    }
  ],
  "open_patrons": [{ "label": "N1", "points": 3, "required_bonuses": { "ruby": 4, "emerald": 4 } }],
  "facts_computed_by_code": [
    "Scores: me 5, opp1 13, opp2 0, opp3 0. 15 ends the game.",
    "me is behind the best opponent by 8 points; me needs 10 more points to reach 15.",
    "Game stage: ENDGAME (someone is close to 15).",
    "me bonuses: ruby 2, sapphire 2, emerald 0, amethyst 1, jet 0.",
    "Patron N1: me needs 6 more bonus cards; opp1 needs 4 more bonus cards; opp2 needs 8 more bonus cards; opp3 needs 8 more bonus cards.",
    "Card C1 (ruby, 1 points): me some way off (3 gems short); its bonus helps me toward patron N1, N4, N5; no opponent can buy it right now.",
    "Card C12 (ruby, 4 points): me far (9 gems short); its bonus helps me toward patron N1, N4, N5; opponents who can buy it right now: opp1 (which would take opp1 to 17 points and reach 15)."
  ]
}
```

事実として足すもの:

- 各プレイヤーの点数、自分と相手の点差、15点までの残り
- 序盤・中盤・終盤の区別（5点以上で中盤、10点以上で終盤。出典なし）
- 各プレイヤーの色ごとのボーナス
- パトロンごとの、各プレイヤーに足りないボーナスの枚数
- 札ごとの不足数（0 は今買える、1〜2 は近い、3〜4 はやや遠い、5 以上は遠い。区切りは出典なし）
- その札のボーナスが役に立つパトロン、置き場の宝石が足りない色、
  買うと15点に届くか
- その札を今買える相手と、その相手が15点に届くか

## 5. JevBot の設計への提案

**どれも対局では未検証。**
しきい値やタイムアウトの値は、今回の結果を見て決めた暫定値（出典なし）。

1. 1手の依頼は1回にまとめる。
   札ごとの fit、phase、patron など、15〜20問を一度に聞いても時間はほぼ変わらない
2. 相手が15点に届くか、妨害すべきか、色の集中は、コードで判定する。
   改良後の block と threat の条件はコードで計算できる規則そのもので、
   事実ありで間違えたのもこの種類だった。
   jev には phase と fit（好みを含む）のような判断を任せる
3. タイムアウトは2秒にし、再試行せずに HeuristicBot の手を使う。
   成功した依頼の最大は 1.84秒で、失敗した依頼はタイムアウトまで返らなかった
4. 盤面は JSON の一覧に、コードで計算した英文の事実を足す。
   相手の予約など、見えない情報は入れない（`PlayerView` から作る）。
   「この相手は今は15点に届かない」のような否定の事実も書くと、
   誤りが減る可能性がある（未検証）
5. noul のしきい値は 0.5 を基準にし、0.4〜0.6 は「判断なし」としてルール側の手を使う。
   score の差が 0.3 未満なら同点として扱う
6. モデルは版を固定する。
   公式の一覧（2027-01-02 に確認）では `jev-latest` は `jev-1.14.0` を指すが、
   OpenRouter 経由では 1.16 が応答した。
   版を変えたら、しきい値を測り直す
7. 次は HeuristicBot との対戦で強さを測る

## 6. 限界

- 最終測定用は24項目と少ない。
  22/24 の95%信頼区間（Wilson）は約 74〜98% で、下の端は 80% に届かない。
  同じ局面の項目は独立ではないため、実際の幅はさらに広いと考えられる
- 局面、正解、事実の文章、質問文を、同じ担当が作った。
  改良後の質問文を書いた時点で、最終測定用の局面の内容を知っていた
- 局面は答えがはっきりしたものだけで、迷う局面の判断は調べていない
- 対局の強さは測っていない
- 値は毎回ゆれる（3章の D）。
  しきい値や同点の近くでは、同じ盤面でも手が変わる可能性がある
- 応答時間は、1台の開発機の PowerShell から OpenRouter 経由で測ったもの。
  Next.js の API Route から呼んだ場合は測っていない
- 検証に使ったスクリプトと生の結果は、リポジトリに残していない

## 7. 出典

- System One API: <https://docs.typesafe.ai/api/system-one.md>
- エラーと回数の上限超え: <https://docs.typesafe.ai/api/errors.md>
- モデル・版・料金・文脈の上限: <https://docs.typesafe.ai/models.md>
- 苦手なこと（数値の扱いなど。計算はコードで行う）: <https://docs.typesafe.ai/model-jaggedness.md>
- score の仕組み: <https://docs.typesafe.ai/primitives/score.md>
- OpenRouter の jev: <https://openrouter.ai/docs/guides/community/jev.md>
