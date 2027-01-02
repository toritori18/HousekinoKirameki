# 設計（M1）

M1 の型・エンジンの API・CPU の interface・画面の設計。
要件は [requirements.md](requirements.md)、
ルールは [rules.md](rules.md) を参照する。

## 1. 全体の構成

```
[画面 (React, src/pages・src/components)]
        │ Action を渡す / GameState を受け取る
        ▼
[ゲームエンジン (純粋な TypeScript, src/engine)] ◀── [CPU (src/bots)]
        │                                            ├ RandomBot
        ▼                                            ├ HeuristicBot
[カード・パトロンのデータ (src/data)]                └ JevBot ──▶ /api/jev ──▶ jev API
```

- エンジンは React にも DOM にも依存しない。
  画面と CPU は、エンジンの関数だけを通して対局を進める
- M1 はブラウザの中だけで動く（保存は使わない）。
  M1 の後に追加した JevBot を選んだときだけ、
  自分のサーバー（API Route）を通して jev API を呼ぶ

## 2. ディレクトリ

| パス | 中身 |
|---|---|
| `src/types/game.ts` | 型の定義（`Color`・`TokenType`・`Card`・`Patron`・`GameState`・`PlayerView`・`Action` など） |
| `src/engine/constants.ts` | ルールの数値と画面の定数（3章） |
| `src/engine/rng.ts` | シード付きの乱数とシャッフル（4章） |
| `src/engine/setup.ts` | `createGame` |
| `src/engine/actions.ts` | `legalActions`・`actionKey`・`getPayment` |
| `src/engine/apply.ts` | `applyAction`（手番の終わりの処理を含む） |
| `src/engine/view.ts` | `getPlayerView` |
| `src/engine/result.ts` | `scoreOf`・`countTokens`・`getResult` |
| `src/engine/index.ts` | 上の関数をまとめて公開する |
| `src/data/cards.ts`・`src/data/patrons.ts` | 独自のカード90枚・パトロン10枚 |
| `src/data/patronPortraits.ts` | パトロンの絵の見た目（ID ごとの部品の組み合わせ） |
| `src/bots/` | `Bot` interface・`RandomBot`・`HeuristicBot`・JevBot（`jev*.ts`）・対局シミュレータ |
| `src/pages/api/` | `jev.ts`（jev への中継）・`jev-status.ts`（キーの有無）・`game-log.ts`（対局の記録の保存） |
| `src/server/jev/` | サーバー専用: 本文の検査・盤面の文章と質問・jev の呼び出し・記録 |
| `src/server/gameLog.ts`・`src/server/readBody.ts` | サーバー専用: 対局の記録の検証と書き込み・本文の読み取り |
| `src/components/` | 画面の部品（`*.tsx` と同名の `*.module.css`）と、画面で使うフック（`useGame.ts`） |
| `src/utils/` | 画面の表示や操作に使う純粋な関数（名前の表示・行動の記録の文・結果の見出しと内訳・宝石の選択・コストの並び・手の適用と取り消し（手の記録を含む）・取り消しの戻り先・対局の記録の送信・取得カードの色分けと並び順・CPU の強さの初期値と、jev を使えないときの置き換え） |
| `src/styles/globals.css` | 全体の色・フォントなど（`src/pages/_app.tsx` で読み込む） |
| `src/styles/a11y.module.css` | 画面に出さず読み上げだけに使う文字の指定（複数の部品で使う） |
| `tests/` | エンジン・データ・CPU・画面で使う関数のテスト（`*.test.ts`） |

## 3. 定数（`src/engine/constants.ts`）

ルールの数値はここにだけ書く（requirements.md の 3章）。
出典が「ルールブック」のものは rules.md で照合済み。

| 名前 | 値 | 出典 |
|---|---|---|
| `GEMS_BY_PLAYER_COUNT` | 2人: 4 / 3人: 5 / 4人: 7 | ルールブック |
| `RAINBOW_COUNT` | 5 | ルールブック |
| `BOARD_SLOTS_PER_TIER` | 4 | ルールブック |
| `MAX_RESERVED` | 3 | ルールブック |
| `MAX_TOKENS` | 10 | ルールブック |
| `TAKE_SAME_MIN_SUPPLY` | 4（同じ色を2つ取るのに必要な、置き場の個数） | ルールブック |
| `WINNING_SCORE` | 15 | ルールブック |
| `patronCount(n)` | n + 1 | ルールブック |
| `GAME_PLAYER_COUNT` | 4（画面で使う人数。エンジンは2〜4人に対応する） | 本プロジェクトの決定 |
| `CPU_DELAY_MS` | 800 | requirements.md |

## 4. 乱数（`src/engine/rng.ts`）

- `interface Rng { next(): number; int(n: number): number }`。
  `next` は 0 以上 1 未満、`int(n)` は 0 以上 n 未満の整数を返す
- `createRng(seed: number): Rng` は 32ビットの xorshift で作る。
  シフトの組は [13, 17, 5]（`y ^= y << 13; y ^= y >>> 17; y ^= y << 5`）。
  出典: G. Marsaglia, "Xorshift RNGs", Journal of Statistical Software 8(14), 2003, pp.1–6（<https://www.jstatsoft.org/article/view/v008i14>）。
  論文では、この組で周期が 2^32 − 1 になり、
  状態は 0 以外である必要がある。
  そのため、シードが 0 のときは論文の例の初期値 2463534242 に置き換える
- `shuffle(items, rng)` は Fisher–Yates のシャッフル（Durstenfeld 版）。
  出典: R. Durstenfeld, "Algorithm 235: Random permutation", Communications of the ACM 7(7), 1964, p.420（DOI 10.1145/364520.364540。Wikipedia の Fisher–Yates shuffle の項の参考文献で確認。原典は未読）
- 乱数を使うのは、
  `createGame`（山札のシャッフル・パトロンの選択・先手の決定）と CPU だけ。
  `applyAction` は乱数を使わない（同じ状態と同じ手なら、必ず同じ結果になる）

## 5. 型（`src/types/game.ts`）

```ts
/** 宝石5色（紅玉・蒼玉・翠玉・紫玉・黒玉） */
export const COLORS = ['ruby', 'sapphire', 'emerald', 'amethyst', 'jet'] as const;
export type Color = (typeof COLORS)[number];
/** トークン = 宝石5色 + 虹石 */
export type TokenType = Color | 'rainbow';
export type GemCounts = Record<Color, number>;
export type TokenCounts = Record<TokenType, number>;
export type Tier = 1 | 2 | 3;

export interface Card { id: string; tier: Tier; color: Color; points: number; cost: GemCounts }
export interface Patron { id: string; points: number; requirement: GemCounts }

export interface PlayerState {
  tokens: TokenCounts;
  cards: Card[];      // 買ったカード（ボーナスと点数の元）
  reserved: Card[];   // 予約中のカード（最大3枚）
  patrons: Patron[];
}

export type Phase = 'action' | 'discard' | 'choosePatron' | 'ended';

export interface GameState {
  playerCount: number;
  players: PlayerState[];
  supply: TokenCounts;            // 宝石置き場
  board: (Card | null)[][];       // [段-1][枠]。山札が尽きた枠は null（位置を保つため）
  decks: Card[][];                // [段-1]。先頭が山札の一番上
  patrons: Patron[];              // 公開中で、まだ誰も受け取っていないパトロン
  firstPlayer: number;
  currentPlayer: number;
  phase: Phase;
  patronChoices: string[];        // phase が choosePatron のときの候補
  finalRound: boolean;            // 誰かが15点に届いたら true
  turnCount: number;              // 終わった手番の数
  log: LogEntry[];
}
```

- `Action`（判別共用体）

| type | 中身 | 行えるとき |
|---|---|---|
| `takeDifferent` | `colors: Color[]`（互いに違う色を1〜3） | 3色なら置き場に各1以上。2色・1色は、置き場にある色が3色未満のときだけ |
| `takeSame` | `color` | 置き場のその色が4以上 |
| `reserveBoard` | `tier`・`slot` | 予約が3枚未満で、その枠にカードがある |
| `reserveDeck` | `tier` | 予約が3枚未満で、その段の山札が空でない |
| `buy` | `source: 'board'`・`tier`・`slot`、または `source: 'reserved'`・`index` | 支払える |
| `pass` | なし | ほかに行える行動が1つも無いとき（rules.md の補足） |
| `discard` | `token: TokenType` | phase が discard（11個以上の間、1個ずつ戻す） |
| `choosePatron` | `patronId` | phase が choosePatron |

- 手の中では、カードを `cardId` ではなく位置（段と枠、予約の番号）で指す。
  山札から予約したカードや、予約中のカードの中身がログに残らないようにするため
- ただし場の枠の位置は、直前の場と突き合わせるとカードが分かる。
  そのため `getPlayerView` は、
  ほかのプレイヤーの `reserveBoard` のログから枠を消し、
  段だけを渡す（下の「見える状態」）
- `LogEntry = { player: number; action: Action; boughtCardId?: string; payment?: TokenCounts; patronId?: string }`。
  買ったカードと受け取ったパトロンは全員に見えるので、ログに ID を残す。
  `payment` は購入のときだけ入れる、実際に支払ったトークン（ボーナスで割り引いた後の数）。
  支払ったトークンも全員に見えるので、`getPlayerView` でも隠さない

### 支払い（本プロジェクトの決定）

- 支払いは自動で決める。
  色ごとに `max(0, コスト − ボーナス)` を求め、まずその色の宝石で払い、
  足りない分だけ虹石で払う
- ルールでは、宝石を持っていても虹石で払ってよい（rules.md）。
  M1 では、合法手の数を小さく保つため、払い方は選べないことにする（出典なし）

## 6. エンジンの API

| 関数 | 説明 |
|---|---|
| `createGame({ playerCount, seed, cards?, patrons? }): GameState` | 山札をシャッフルして各段4枚を並べ、パトロンを人数 + 1 枚選び、先手をランダムに決める。`cards`・`patrons` はテストで差し替えるための引数（省略時は `src/data` の一覧） |
| `legalActions(state): Action[]` | 手番のプレイヤーの合法手。phase が ended なら空の配列 |
| `applyAction(state, action): GameState` | 新しい状態を返す（引数の状態は変更しない）。合法手でなければ例外を投げる |
| `actionKey(action): string` | 手を比べるための文字列（画面で、選んだ手が合法手に含まれるかを調べるのに使う） |
| `getPayment(player, card): TokenCounts \| null` | そのカードを買うときの支払い。支払えなければ null。`player` は見える状態のプレイヤーも渡せる（画面で、虹石を使わずに買えるかを調べるのに使う） |
| `getPlayerView(state, playerIndex): PlayerView` | そのプレイヤーから見える状態 |
| `scoreOf(player): number` | 点数（カード + パトロン） |
| `bonusOf(player): GemCounts` | 色ごとのボーナス |
| `countTokens(tokens): number` | 持っているトークンの合計（虹石を含む） |
| `getResult(state): Ranking[]` | 順位。点数の高い順、同点なら買ったカードの少ない順、それでも同じなら同じ順位 |

### 手番の流れ（`applyAction`）

1. phase が action のとき、行動を行う。
   場のカードが減ったら、
   同じ段の山札の一番上から補充する（山札が空なら枠を null にする）
2. トークンが11個以上なら、phase を discard にして返す。
   `discard` を受けるたびに1個戻し、10個以下になったら次へ進む
3. 条件を満たすパトロンを調べる。
   1枚ならそのまま受け取る。
   2枚以上なら phase を choosePatron にして返し、
   `choosePatron` で1枚を受け取る（rules.md の「必ず受け取る」）
4. 手番のプレイヤーが15点以上なら `finalRound` を true にする
5. 次のプレイヤーに進む。
   `finalRound` が true で、次のプレイヤーが先手なら、
   phase を ended にする（全員の手番の回数がそろう）

### 見える状態（`getPlayerView`）

- 山札は枚数だけ（`deckCounts: number[]`）
- 自分の予約は中身まで、ほかのプレイヤーの予約は枚数だけ（`reservedCount`）
- ログは `LogEntryView` にして渡す。
  ほかのプレイヤーの `reserveBoard` は枠を消して段だけにする（自分の予約はそのまま）
- そのほか（場・置き場・パトロン・トークン・買ったカード・点数）はそのまま
- `PlayerView` には `me`（自分の席の番号）を入れる

## 7. CPU

```ts
export interface Bot {
  readonly name: string;
  /** 見える状態と合法手から、1手を選ぶ。同じ引数と同じ乱数の状態なら、同じ手を返す */
  chooseAction(view: PlayerView, legal: Action[], rng: Rng): Action;
}
```

- CPU は状態を持たない（前の手番を覚えない）。
  判断の材料は、毎回渡される `view` と `legal` だけ
- 乱数は対局のシードから作った `Rng` を、画面・シミュレータが渡す
- `discard` と `choosePatron` も、同じ `chooseAction` で選ぶ

- 画面からは `createBot(kind: BotKind)` で強さの名前（`'random'` / `'heuristic'`）から Bot を作る（`src/bots/index.ts`）

### RandomBot

- `legal` から `rng.int(legal.length)` で1つ選ぶ

### HeuristicBot

本プロジェクトで決めたルール（出典なし）。
工程5の結果を見て調整してよい。

用語:

- **不足数**（カード c）: 色ごとの `max(0, コスト − ボーナス − 持っている宝石)` の合計から、
  持っている虹石の数を引いたもの（0 未満は 0）。
  0 なら買える
- **パトロンへの寄与**（色 x）: まだ誰も受け取っていないパトロンのうち、
  色 x のボーナスがまだ条件に足りないものの数

- **相手**: 自分の次の手番までに手番が来るプレイヤー（最後の周でもう手番が来ないプレイヤーは除く）
- **まかなえない数**（カード c）: 色ごとの `max(0, 足りない数 − 置き場の残り)` の合計から、
  持っている虹石の数を引いたもの（0 未満は 0）。
  足りない数は、コストからボーナスと持っている宝石を引いた数

phase が action のときは、上から順に、当てはまった最初の手を選ぶ。

| 順 | 条件 | 手 |
|---|---|---|
| 1 | 買うと15点以上になるカードがある（その購入で受け取れるパトロンの点も数える） | そのうち点数の高いものを買う |
| 2 | ほかのプレイヤーが、次の手番で場のカードを買うと15点以上になる（そのプレイヤーのトークンとボーナスで計算し、パトロンの点も数える。最後の周でもう手番が来ないプレイヤーは除く）。自分の予約が3枚未満 | そのカードを予約して妨害する。候補が複数あるときは、相手の到達点が最も高いカード |
| 3 | 買えるカードがある | 価値 = 点数 × 3 + パトロンへの寄与 + 1 が最大のものを買う |
| 4 | 競争を考えなければ目標になるカードが場にあり、3点以上、自分の不足数が3以下、相手の誰かがいまの持ち物で買える。自分の予約が3枚未満 | そのカードを早めに予約する |
| 5 | 目標のカードがあり、足りない色の宝石を取れる | 目標に足りない色を最も多く含む取り方を選ぶ。足りない色が1色だけで2個以上足りず、`takeSame` が行えるならそれを選ぶ |
| 6 | 目標のカードが場にあり、予約が3枚未満 | 目標を予約する（虹石を得る） |
| 7 | 宝石を取る手がある | いちばん多く取れる手を選ぶ |
| 8 | それ以外 | 合法手の先頭（`pass` しか無いときは `pass`） |

- **目標のカード**: 場と自分の予約のカードから、次の評価が最大のもの。
  `(点数 + パトロンへの寄与 × 0.5 + 0.5) ÷ (不足数 + まかなえない数 + 1)`。
  相手の誰かがいまの持ち物で買える場のカードは、この値に 0.5 を掛ける
  （自分の予約カードは取られないので掛けない）。
  順4の「競争を考えない目標」は、0.5 を掛けない値で決める
- 宝石を取る手（順5と順7）で同じ評価の手が複数あるときは、
  取れる個数が最も多い手に絞ってから、`rng.int()` で1つ選ぶ
  （CPU 同士が同じ手に重ならないようにするため。少なく取る手は損なので外す）。
  順5の `takeSame` を優先する場合は、手が1つに決まる
- それ以外で同じ評価のものが複数あるときは、先のものを選ぶ
  （手は合法手の並び順、目標のカードは場、自分の予約の順）
- 乱数は対局のシードから作るので、同じシードなら同じ結果になる
- `discard`: 次の順で、先に当てはまる色の宝石を戻す。
  目標に要らない色、余り（持っている数 − 目標に必要な数）の多い色、
  持っている数の多い色。
  虹石は最後に戻す
- `choosePatron`: 点数の高いもの、同じなら ID の順で先のもの

### JevBot

盤面の書き方と質問文は、[jev-spike.md](jev-spike.md) の4章で検証したもの。
判断の組み立て・しきい値は本プロジェクトで決めた暫定値（出典なし）。

合法手を jev に選ばせない。
手はコードの先読みで絞り、jev には僅差の手を選ぶための評価値だけを聞く。
同期の `Bot` interface は変えず、非同期の `chooseJevMove`（`src/bots/jevClient.ts`）で手を決める。
`simulateGame` と `npm run evaluate` の対象外。

#### 流れ

1. 勝てる購入・勝ちの妨害・`discard`・`choosePatron`・合法手が1つのときは、
   HeuristicBot の判断をそのまま使い、先読みもせず、jev も呼ばない
2. ブラウザが先読みを始め、並行して `POST /api/jev` に `{ view, preference }` を送る。
   `view` は手番の CPU の `PlayerView` で、行動の記録（`log`）は空にする
3. サーバーが本文を検査し、候補・事実・質問文を組み立てて jev に1回だけ聞く
4. サーバーは検査した `{ fits }`（`fits` はカード ID ごとの 0〜3）だけを返す
5. `chooseJevAction`（`src/bots/jevBot.ts`）が、先読みで残った手から1つ選ぶ

#### 候補と質問

- 候補は最大6枚。
  HeuristicBot が買う札・目標の札・早めに残したい札と、自分の予約を必ず含め、
  残りを目標の評価の高い順に足す（`jevCandidates`）
- 質問は、候補ごとの `fit`（score、4段階）だけ。
  「今は点を取る局面か」（phase）は、先読みが局面の判断を担うので聞かない。
  threat・block・color はコードで判定できるので聞かない。
  patron も聞かない
- `fit` の先頭に、席の好みの文を足す。
  好みは `jevPreferenceOf`（`src/bots/jevTypes.ts`）が対局のシードから決める。
  席 1〜3 それぞれに、
  点数重視・パトロン重視・妨害重視から同じ確率で1つ選ぶので、
  同じ対局の jev 同士で重なることもある。
  同じシードなら同じ割り当てになる。
  乱数は対局のシードに専用の定数を XOR して作り、
  盤面と CPU の手の乱数列は変えない。
  好みは内部の設定で、画面には出さない（`/api/jev` に送るだけ）
- 盤面は、生の一覧に `facts_computed_by_code`（英文の事実）を足した JSON の文字列。
  送るのは `PlayerView` にある情報だけなので、相手の予約の中身と山札の順番は含まれない

#### 先読み（値は `src/bots/jevConstants.ts` の `LOOKAHEAD`）

候補の手ごとに、終局まで試しに打ってみて、1位になる割合で比べる。
候補の絞り方と値は本プロジェクトで決めたもの（出典なし）。

- 見えない札（山札と相手の予約）は、見える情報だけから毎回ランダムに作り直す（`determinize`）。
  実際の山札の順番と、相手の予約の中身は使わない。
  相手の予約の段は行動の記録から分かるが、使っていない（段を区別せずに配る）
- 候補は合法手から、山札からの予約と、少なく取る手を除いたもの。
  見込みの低い手を半分ずつ外し、4手以下になった回で終える。
  試し打ちは1手番に合計で約1000回
- 試し打ちは、軽い盤面（`src/bots/playout.ts`）の上で、全員が次の打ち方をする。
  勝てる購入と勝ちの妨害を先に行い、
  あとは場と予約の札を1つの評価式で比べ、1番目がいま買える札なら買い、そうでなければ宝石を集める。
  HeuristicBot と違い、買える札があっても、より良い札のために貯めることがある
- 評価式は、札の値打ち（点数・パトロン・ほかの得点札への割引・支払う宝石の数）を、集める手間で割ったもの。
  終盤ほど点数を重く見る。
  係数（`PLAYOUT_POLICY`）は自動対局で調整した値で、出典なし
- 軽い盤面はエンジンとルールを二重に持つので、
  ルールを変えたら両方を直す（テストで、1手番ごとの結果がエンジンと一致することを確かめる）。
  違いは1つだけで、取れる宝石が無く予約もしないとき、軽い盤面は何もせずに手番を終える
- 評価値は、1位なら1（同率は人数で割る）に、2位以下との点差1点につき 0.02 を足したもの（点差は10点まで）
- 約30ミリ秒ごとに画面へ処理を返す。
  回数で打ち切るので、同じシードなら同じ結果になる。
  乱数は対局の乱数と別の列を使う（`lookaheadSeedOf`）

#### 評価値の使い方

- 先読みで残った手のうち、1位との評価値の差が 0.03 以内の手を僅差とする
- 僅差の手の中に、1位の手より `fit` が 0.3 以上高い手があれば、`fit` が最も高い手に替える。
  無ければ先読み1位の手を打つ
- 手の `fit` は、購入と予約ではその札の `fit`。
  宝石を取る手では、その取り方で不足数が減る候補の札の `fit` の最大
- 好みは `fit` の質問だけに入るので、効くのは僅差のときだけになる

#### エラー時

| 状況 | 動き |
|---|---|
| キーが無い | 開始画面で jev を選べず、初期値が jev の席は強いになる。`/api/jev` は 503 で、何も送らない |
| jev の時間切れ（2秒）・通信の失敗・4xx/5xx・不正な回答 | 再試行せず、サーバーは 504 か 502 を返す。上流のエラー本文は読まない |
| ブラウザの時間切れ（4秒）・失敗の応答・形の違う応答 | 先読み1位の手を打ち、どの CPU が jev の判断を使わずに打ったかを画面に出す。次に jev への問い合わせが成功したら消す（聞かない手番では消さない） |
| 先読みか手の選択で例外が出た | HeuristicBot の手を打ち、上と同じ知らせを出す（対局は止めない） |
| 応答を待つ間に局面が変わった・対局をやめた | 中断して古い応答を捨てる。乱数は進めない |

- CPU の待ち時間（`CPU_DELAY_MS`）は最低の待ち時間で、jev の応答・先読みと並行して待つ

#### API

| API | 内容 |
|---|---|
| `POST /api/jev` | 成功は 200 `{ fits }`。POST 以外は 405、`Content-Type` が `application/json` でなければ 415、本文が 32KB を超えたら 413、不正な内容は 400 |
| `GET /api/jev-status` | `{ available: boolean }`（キーの有無だけ） |

- 本文の項目は `view` と `preference` だけ。
  ほかの項目があれば 400（質問文や候補は受け付けない）
- `view` は型・範囲・配列の長さ・ID の実在と重複を検査し、
  カードとパトロンの中身は `src/data` から ID で引き直す。
  受け付けるのは、自分の手番で `phase` が `action` のものだけ
- 記録は `logs/jev-bot/YYYY-MM-DD.jsonl`（日付と日時は UTC）。
  日時・モデル・質問数・所要ミリ秒・usage・cost・結果の種別だけを書く。
  書けなくても応答は続ける
- 呼び出し回数の制限と利用者の認証は無い。
  手元で動かす前提なので、公開するときは追加する

#### 対局の記録（`POST /api/game-log`）

- 終局したら画面が1回送る。
  本文は `{ seed, botKinds, startedAt, moves: [{ action, at, jev? }] }`
  （`startedAt` は開始の時刻、`at` は開始からの経過ミリ秒、
  `jev` は jev の CPU の手だけ）
- `createGame` と `applyAction` で最初から再現して検証し、
  手はエンジンの合法手を書く
- 成功は 200 `{ file }`。405・415 は `/api/jev` と同じ。
  本文が 256KB を超えたら 413、
  形が不正・合法手でない・終局していない・手が 2000 を超えるときは 400、
  書けなければ 500 `{ error: 'write-failed' }`
- 書き先は `logs/games/<UTC の YYYYMMDD-HHMMSS>-<seed>.json`（版管理しない）。
  同じ対局は同じファイルになる
- 中身は `{ version: 1, startedAt, seed, botKinds, moves, result }`。
  `moves` の各手には `turn`（1始まりの手番の番号）と `player`（席）も付ける。
  利用者の情報（IP・User-Agent など）は書かない
- `/api/jev` と同じく、回数の制限と利用者の認証は無い（手元で動かす前提）

### 対局シミュレータ（`src/bots/simulate.ts`）

- `simulateGame({ bots, seed, maxTurns?, onAction? }): { state, result, turns, truncated }`（`truncated` は手番の上限で打ち切ったとき true）
- `onAction(state, action)` は手を適用する直前に呼ぶ。
  評価（`tests/evaluation`）で、対局の途中の状態を集計するために使う
- CPU に渡す乱数は、
  対局のシードに定数を XOR した値から作る（`createGame` と同じ乱数列にしないため）
- テストで Bot 同士を対局させるために使う。
  `maxTurns`（手番の上限）はテストのときだけ渡す（requirements.md の 7章）

## 8. 画面

### スタイリング

- CSS Modules（Next.js に組み込み。依存の追加は不要）。
  部品ごとに `Xxx.module.css` を置き、
  全体の色やフォントは `src/styles/globals.css` に CSS 変数で書く
- 宝石・パトロン・点数の絵は、インラインの SVG で描く（画像ファイルは使わない）。
  宝石は色ごとにカットの形を変え、色だけに頼らず見分けられるようにする
- 低い表示領域でも対戦画面がスクロールなしで収まるように、
  カード・パトロン・宝石置き場の大きさは `globals.css` の `--card-unit` で高さに合わせて縮める

### 状態の持ち方

- `src/pages/index.tsx` は1ページで、
  画面を状態で切り替える（開始 → 対戦）。
  対局の結果は別の画面にせず、対戦画面の上の窓に出す
- 対局の状態は `useReducer` で持ち、reducer の中で `applyAction` を呼ぶ
- 人間は常に席 0。
  CPU は席 1〜3 で、開始画面で選んだ強さの Bot を割り当てる。
  先手は `createGame` がランダムに決める
- 手番が CPU のときは、`useEffect` で `setTimeout(CPU_DELAY_MS)` を置いてから、
  その CPU の `chooseAction` の結果を適用する（discard・choosePatron も1手ずつ待つ）。
  JevBot の席は `chooseJevMove` を待つ（7章）
- CPU に渡す `Rng` は、対局のシードから作って対局の間持ち続ける
- 対局のシードは `crypto.getRandomValues` で 32ビット全体から選ぶ。
  xorshift は小さいシードだと最初の出力が 0 に近く、山札の混ざり方が偏るため

### 人間の操作

- 宝石置き場で宝石を選ぶ。
  選んだ組み合わせを `Action` にし、
  `actionKey` が合法手に含まれ、
  宝石を足した合法手が無くなった時点で、自動的に獲得する
- 選び終える前は、同じ宝石をもう一度押すか「選択を解除」で選び直せる
  （1個だけ選んで同じ色を2つ取れる宝石は、もう一度押すと2つになる）
- 今の選択が合法手でも、まだ宝石を足せるとき（置き場の色が足りず、少なく取れる場面）は、
  「取る」ボタンを出して確定できるようにする
- 場のカードか自分の予約カードをクリックしたとき、
  虹石を使わずに買える（ボーナスだけで買える場合を含む）なら、その場で買う。
  補充で新しいカードが見えるため、購入は取り消せない
- クリックするとその場で買うカードは、右下に「すぐ買える」の札を出す。
  クリックと同じ判定（`clickAction` の結果が `buy`）を使い、
  印と実際の動きがずれないようにする。
  予約するカードを選んでいる間と、人間が行動を選べない場面では出さない
- 虹石が必要なカード、買えないカード、山札は、クリックすると選択だけする。
  「買う」「予約する」を押して決める。
  2つのボタンは常に表示し、
  選んだものに対して合法手に無い操作は押せない状態にする。
  山札は「予約する」だけの対象になる
- 予約できる場面で置き場の虹石が0個のときは、
  虹石をもらえない旨を操作ボタンの下に出す（`role="status"`。予約は止めない）
- 何も選んでいないときに「予約する」を押すと、予約するカードを選ぶ状態になる
  （ボタンは「予約するカードを選択中」になる）。
  虹石なしで買える場のカードも予約できるようにするため。
  この状態で場のカードか山札をクリックすると、その場で予約する。
  自分の予約カードをクリックすると、この状態を終えて選択だけする
  （予約の途中で、取り消せない購入が行われないようにするため）。
  同じボタンをもう一度押す、「選択を解除」、宝石のクリック、手の適用で、この状態を終える
- 対局が終わったら、対戦画面の上に `ResultDialog` を自動で出し、
  「盤面を見る」にフォーカスを移す。
  「盤面を見る」で閉じると、最後の盤面を確認できる。
  閉じている間は、開き直すための「結果を見る」ボタンを目立つ色で出す
- CPU の乱数のシードを作る定数は、
  シミュレータと同じもの（`src/bots` で定義）を使う
- phase が discard のときは `DiscardDialog`、
  choosePatron のときは `PatronDialog` を出す
- 合法手が `pass` だけのときは「パス」ボタンを出す
- 取得カードの窓は、`GameScreen` が開いている席の番号だけを持ち、
  中身は毎回 `PlayerView` の `players[].cards` から作る
  （開いている間に CPU が買ったカードもそのまま反映される）。
  CPU の手番は止めない
- 取得カードの窓を開くと「閉じる」にフォーカスを移し、
  閉じると開いたボタンへ戻す
- `ResultDialog`・`DiscardDialog`・`PatronDialog` を出すときは、取得カードの窓を閉じる
  （ほかの窓を閉じた後に、また現れないようにする）。
  このときは開いたボタンへ戻さない。
  フォーカスは、代わりに出る窓が受け持つ前提にする

### 部品

| 部品 | 役割 |
|---|---|
| `useGame`（フック） | 対局の状態を持ち、CPU の手番を進める。画面には見える状態・合法手のキー・結果・取り消せるかどうか・対局の記録の保存の結果だけを返す（`GameState` と手の記録は渡さない）。終局したら記録を送る。宝石を取って上限を超えたときは、取る前の状態を戻り先として持つ |
| `StartScreen` | CPU 3体の強さ（弱い / 強い / jev）を選んで開始する。jev はキーがあるときだけ選べる。初期値は CPU 1・2 が jev、CPU 3 が強いで、jev を使えない間は jev の席を強いとして表示して開始する（`src/utils/cpuKinds.ts`。選んだ値は書き換えない）。強さの凡例と、非公式・非営利の作品である旨の注記を出す |
| `GameScreen` | 対戦画面の全体。上に相手3人の欄、下の左に場、右に進行の記録・操作・自分の欄 |
| `Board` | 宝石置き場（上）、パトロンの縦1列（左）、3段 × 4枚のカードと山札の残り（右） |
| `CardView` | カード1枚。ボーナスの宝石をカードいっぱいに大きく描き、右上の角に点数、左下の前面にコスト（多い順に上から縦1列で下ぞろえ。同じ数は色の定義順。必要な数は宝石の絵の中央に書く。「コスト」の文字は読み上げだけに残す）。クリックするとその場で買うカードは、右下に「すぐ買える」の札を出す。背景はボーナスの色を薄くした色。裏向きの表示も持つ |
| `GemToken` | 宝石・虹石1種類の絵（SVG）と個数（個数は絵の中に重ねて書くこともできる） |
| `PointsBadge` | 点数を表す金色の星のメダル |
| `PatronPortrait` | パトロンの人物の絵（`PatronHead`・`PatronCostume`・`PatronHeadwear` を組み合わせる） |
| `PatronRequirement` | パトロンの条件（宝石の絵と数） |
| `PlayerPanel` | 自分のトークン（合計/上限も出す）・ボーナス・パトロン・予約したカード・点数・取得カードのボタン |
| `OpponentPanel` | 相手1人の点数・予約枚数・トークン（合計/上限も出す）・ボーナス（予約中のカードは絵を出さず、枚数だけ）・取得カードのボタン |
| `ActionLog` | 手番の順番、手番中のプレイヤー、直近6行の行動の記録（同じプレイヤーが続けて戻した記録は1行にまとめる。購入は支払った宝石も出す。宝石は名前ではなく絵で出す。買ったカードは段・宝石・点数を枠で囲む） |
| `DiscardDialog`・`PatronDialog` | トークンを戻す・パトロンを選ぶ。宝石を取って上限を超えたときの `DiscardDialog` には「取る前に戻る」を出す（予約で超えたときは出さない。新しいカードを見てからやり直せてしまうため） |
| `AcquiredCardsButton` | 取得カードの窓を開くボタン。枚数を出し、0枚のときは押せない |
| `AcquiredCardsDialog` | 1人の取得カードの窓。宝石5色の列に分け、見出しに持ち主と枚数、各列に宝石の絵・名前・枚数を出す。列の中は点数の高い順（同点は段の高い順、段も同じなら ID 順）。予約中のカードは含めない。カードは押せない `CardView`。「閉じる」と Esc で閉じる |
| `ResultDialog` | 対局の結果の窓。勝ち負けの見出し、順位表（順位・プレイヤー・合計点・カードの点・パトロンの点・買ったカードの枚数）、枚数で順位が分かれたときの注記、対局の記録を保存した結果、「同じ設定でもう一度」「開始画面へ」「盤面を見る」 |

## 9. テスト

| 対象 | ファイル | 中身 |
|---|---|---|
| エンジン | `tests/engine/*.test.ts` | rules.md の項目ごと（宝石の取り方、虹石、予約の上限と山札が空の段、購入とボーナス、補充、トークンの上限、パトロン、終了のラウンド、同点、パス、見える状態） |
| 画面で使う関数 | `tests/utils/*.test.ts` | 行動の記録の文、宝石の選択（押したときの変化、手への変換、自動で獲得する完成の判定）、コストの並び、取り消しの戻り先、手の記録と取り消しの対応、対局の記録の送信、虹石が無いときの知らせ、結果の見出し・順位の分かれ方・点数の内訳、取得カードの色分けと並び順、CPU の強さの初期値と jev を使えないときの置き換え |
| データ | `tests/data/*.test.ts` | requirements.md の 4章の条件 |
| CPU | `tests/bots/*.test.ts` | 2〜4人の RandomBot 同士が例外なく終わる、同じシードで同じ手、1手 100ms 未満、受け入れ基準（4人戦で HeuristicBot が 200局中 180局以上1位。席の順番はシードごとに入れ替える。シードは 32ビット全体に散らす。手番の上限で打ち切った局は1位に数えない） |
| JevBot | `tests/bots/jevBot.test.ts` | 僅差のときだけ `fit` で替えること、結果が常に合法手、失敗時は先読み1位の手、中断で古い応答を捨てる、好みの割り当て（同じシードで同じ、各席に3つとも出る、席同士で重なる組も違う組も出る） |
| 先読み | `tests/bots/lookahead.test.ts`、`tests/bots/playout.test.ts` | 見えない情報を使わない、同じシードなら同じ結果、中断、軽い盤面のトークンの保存と上限、1手番ごとの結果がエンジンと一致する |
| jev の API | `tests/server/jevApi.test.ts` | 入力の検査（400・405・413・415）、キー無し、時間切れ・4xx/5xx・不正な回答、秘密が応答と記録に含まれない、見えない情報を送らない、事実の文（`fetch` を差し替え、通信しない） |
| 対局の記録の API | `tests/server/gameLogApi.test.ts` | 記録からの再現、同じ対局は1ファイル、入力の検査（400・405・413・415）、書き込みの失敗（500） |
| 事実の文とエンジン | `tests/server/jevFacts.test.ts` | CPU 同士の対局の多くの局面で、不足数・置き場から集められない数・相手が買えるか・15点に届くか・パトロンまでの枚数が、エンジンの計算と一致する |
| HeuristicBot の不変 | `tests/bots/heuristicUnchanged.test.ts` | 記録した対局と同じ手を打つ |

### CPU 同士の対局による評価

- `npm run evaluate` で、HeuristicBot が1〜4体の4通りを各1000局行い、
  勝率・手番順・カードの購入率などを `logs/evaluation-*.md` に書き出す
- コードは `tests/evaluation/`、設定は `vitest.eval.config.mjs`。
  `*.eval.ts` だけを対象にし、`npm run test` と `/check` には含めない
- 勝率の合否は判定しない。
  結果のまとめは [evaluation.md](evaluation.md) を参照する

## 10. 実装の順番

1. エンジン（仮のカードデータで動かす）
2. カード・パトロンのデータ
3. CPU と対局シミュレータ
4. 画面
