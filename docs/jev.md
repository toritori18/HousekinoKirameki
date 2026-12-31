# jev による開発支援

jev は TypeSafe AI の判断専用モデルで、文章は作らず、
「はい/いいえ」（noul = 確率）・選択肢（choice）・点数（score = 段階評価）の判断だけを確率付きで返す API である。
このプロジェクトでは、開発中のうっかりミスを見つける係として使っている。
API 仕様の出典: <https://docs.typesafe.ai/api> 、<https://docs.typesafe.ai/introduction/quickstart>

## 機能一覧

| 機能 | 概要 | いつ動くか |
|---|---|---|
| tests | テストの追加漏れを見つける | コミット時（/git:push） |
| commitType | `feat:` などの種類が変更内容と合うかを見る | コミット時（/git:push） |
| readmeSync | README.md の同期漏れを見つける | コミット時（/git:push） |
| sources | 実装の報告の出典の書き忘れを見つける | 応答の終了時（Stop フック） |
| handoffSelect | 最初の依頼がどの引き継ぎメモの続きかを探す | 最初の依頼の送信時（UserPromptSubmit フック） |
| topicShift | 別の作業への話題の切り替わりに気づく | 2回目以降の依頼の送信時（UserPromptSubmit フック） |
| selectDocs | 作業前に読むべき資料を選ぶ | スキル `jev-select-docs` の実行時 |

今はどの機能もお試し運転で、問題を見つけても作業は止めない（[モード](#モード)）。
API キーが無ければ、何もしない。

## 使い始めるには

`.env.local` に次の行を追記する（`.env.example` にも同じ行がコメントで載っている）。
環境変数 `TYPESAFE_API_KEY` が設定されていればそちらを優先する。

```
TYPESAFE_API_KEY=（取得したキー）
```

### OpenRouter のキーを使う場合

OpenRouter のキーを使うときは、`.env.local` に次の2行を書く。
料金は OpenRouter のクレジットから引かれる。
OpenRouter のキーを既定の接続先（api.typesafe.ai）へ送ると `http-401` で失敗する。

```
TYPESAFE_API_KEY=（OpenRouter のキー）
TYPESAFE_BASE_URL=https://openrouter.ai/api
```

接続先は `/v1/systemone` を付けた `https://openrouter.ai/api/v1/systemone` になり、
モデル ID は `jev-latest` → `~typesafe/jev-latest`、
それ以外（例 `jev-1.13`）→ `typesafe/jev-1.13` に自動変換される（`/` を含む ID はそのまま）。

接続先の決定順: 環境変数 `TYPESAFE_BASE_URL` > `.env.local` の `TYPESAFE_BASE_URL=` > config.json の `baseUrl` > 既定。
ログには `provider`（`typesafe` / `openrouter`）と、
返ってきた場合は `cost` を記録する。

出典: <https://openrouter.ai/docs/guides/community/typesafe-sdk.md> 、<https://openrouter.ai/docs/guides/community/jev.md>

**モデルが違うと確率も違うため、接続先やモデルを切り替えたら、しきい値（下記の設定表）を shadow のログで見直すこと。**

キーが無い間、上の「機能一覧」の機能はすべて無効（スキップ）になる。

## 方針

開発中の「意味の判断」を、コードの外で安く速く行わせるために使う。

- **jev を使わないプロジェクトの邪魔をしない。**
  API キーが無ければ何も送らず、正常終了する。
  表示は機能によって異なる
  - コミット時の判定: 何も表示しない
  - 資料選び: 「jev をスキップしました。資料は自分で選んでください」を1行表示する（結果が空では、使えないのか該当なしなのか区別できないため）
- **コードの条件 AND jev の判定がそろったときだけ指摘する。**
  jev 単独では止めない
- **最初は記録だけ（shadow）。**
  精度をログで確認してから enforce に切り替える
- API キーと送信本文（資料の抜粋・差分・コミットメッセージ・応答本文（末尾 8000 文字））は、
  ログにも画面にも残さない

## 各機能の詳しい説明

各機能を「実体・使う判定・概要・詳細」の順で説明する。
「使う判定」は、jev の3種類の判定のうちどれを使うかを示す。

| 判定 | jev が返すもの | 使う機能 |
|---|---|---|
| noul | 「はい」である確率 | tests、readmeSync、sources、topicShift |
| choice | 選択肢から選んだ1つと confidence | commitType、handoffSelect |
| score | 段階評価の点数 | selectDocs |

### `tests: テスト追加漏れ`

- 実体: `.claude/jev/check-commit.ps1`（/git:push から呼ばれる）
- 使う判定: noul（質問 `changesBehavior`）
- 概要: ソースが変わりテストが変わっていないコミットで、
  「この変更はプログラムの挙動を変えるか」を問う。
- 詳細: 次の両方がそろったときだけ指摘する（1 が成立したときだけ jev に問う）。
  1. ステージ済みファイルのうち `testing.sourcePatterns` に一致するものがあり、
     `testing.testPatterns` に一致するものが1つも無い（[project-config.md](project-config.md) 参照。project.json か `testing` キーが無ければこの判定は行わない）
  2. jev が「挙動を変える」と答えた確率がしきい値以上

### `commitType: コミットの種類`

- 実体: `.claude/jev/check-commit.ps1`（/git:push から呼ばれる）
- 使う判定: choice（質問 `commitType`。選択肢は `feat` / `fix` / `refactor` / `docs` / `chore`）
- 概要: メッセージ先頭の `feat:` 等が、変更内容と合っているかを問う。
- 詳細:
  - メッセージ先頭が `feat|fix|refactor|docs|chore:` のときだけ問う（それ以外はスキップ）。
  - jev の選んだ種類がメッセージと違い、
    かつ confidence がしきい値以上のときに指摘する。
  - 種類の定義は [git-rules.md](git-rules.md) の「コミットメッセージ規約」の表と同じ。

### `readmeSync: README の同期漏れ`

- 実体: `.claude/jev/check-commit.ps1`（/git:push から呼ばれる）
- 使う判定: noul（質問 `needsReadmeUpdate`）
- 概要: コマンド・エージェント・スキル・スタックの変更や、
  ファイルの追加・削除・リネームがあるのに README.md がステージされていないコミットで、
  「README.md への反映が必要な変更か」を問う。
- 詳細: CLAUDE.md の「コマンド・サブエージェント・スキル・スタック・ディレクトリ構成を変更したら readme-syncer エージェントで README.md を同期する」の漏れを検出する。
  次の3つがそろったときだけ指摘する（1・2 が成立したときだけ jev に問う）。
  1. ステージ済みファイル（`git diff --cached --name-status`）に監視対象の変更がある。
     監視対象は次のいずれか
     - `features.readmeSync.watchPatterns`（`-like` のワイルドカード。既定は `.claude/commands/*`、`.claude/agents/*`、`.claude/skills/*`、`stacks/*`）に一致するファイル（状態は問わない）。
       `stacks/` は /setup が展開するスタック定義の置き場
     - 上記以外でも、追加・削除・リネーム（A / D / R）されたファイル（ディレクトリ構成の変更の候補）
  2. README.md がステージされていない
  3. jev が「README.md への反映が必要」と答えた確率がしきい値以上（質問は `questions/readme-sync.json`。既存のコマンド等の中身の修正だけで、名前・役割・使い方・ファイル構成が変わらないなら「いいえ」）
- 詳細（送る内容と失敗時）:
  - jev に送る state は、監視対象の変更ファイル一覧（状態つき）、
    その差分の先頭 200 行（最大 20000 文字）、
    README.md の本文（先頭 20000 文字）。
  - 指摘文には「readme-syncer エージェントで README.md を同期してください」を含める。
  - 質問定義・README.md が読めない場合は、この機能だけ静かにスキップする。

### `sources: 出典の有無`

- 実体: Stop フック（`.claude/hooks/stop-check-sources.ps1`）、
  質問定義 `questions/sources.json`
- 使う判定: noul を2問（質問 `isImplementation` と `hasSources`）
- 概要: 実装を報告する応答に、出典または「出典なし」が書かれているかを問う。
- 詳細:
  - ソースの未コミット変更があるとき、
    応答が実装報告であり（`isImplementation`）かつ出典または「出典なし」が含まれていない（`hasSources`）場合だけ指摘する。
  - ソースの判定は project.json の `testing.sourcePatterns`、
    無ければ `contributing` の拡張子（`.md` / `.ps1` の変更は対象外）で行い、
    どちらも無ければ判定しない。
  - `stop_hook_active` が true のとき・変更集合が前回判定時と同じとき・判定に失敗したときは何もしない。
  - enforce は `decision: block`、shadow はログに記録するだけで何も返さない。
  - フックの登録は `.claude/settings.json`。

### `handoffSelect: 引き継ぎメモの選択`

- 実体: UserPromptSubmit フック（`.claude/hooks/handoff-prompt.ps1`）、
  質問定義 `questions/handoff.json`
- 使う判定: choice（質問 `handoffSelect`。選択肢は各メモの番号と、どれでもないことを表す `none`）
- 概要: セッション最初の依頼が、`.claude/handoff/` のどのメモの続きかを問う。
- 詳細:
  - いずれかのメモが選ばれ、confidence がしきい値以上なら、
    メモの全文を注入する。
  - 全体の流れ・メモの書式は [handoff.md](handoff.md) を参照。

### `topicShift: 話題の切り替わり`

- 実体: UserPromptSubmit フック（`.claude/hooks/handoff-prompt.ps1`）、
  質問定義 `questions/handoff.json`（どちらも handoffSelect と同じ）
- 使う判定: noul（質問 `topicShift`）
- 概要: 2回目以降の依頼が、基準の作業とは無関係な別の作業かを問う。
- 詳細:
  - 基準の作業は、読み込み中メモの「目的」、無ければ最初の依頼とする。
  - 確率がしきい値以上なら、
    wrap でメモを書き出し `/clear` で区切ることの提案を注入する。
    プロンプトは止めない。
  - 全体の流れ・メモの書式は [handoff.md](handoff.md) を参照。

### `selectDocs: 資料選び`

- 実体: `.claude/jev/select-docs.ps1`、スキル `jev-select-docs`、
  質問定義 `questions/select-docs.json`
- 使う判定: score（質問 `docScore`。0〜3 の4段階を資料ごとに採点する）
- 概要: 作業内容に関係する資料を `docs/` と README.md から選ぶ。
- 詳細:
  - 候補は README.md と `docs/` 配下の `.md`（下の階層も含む）。
    project.json の `docsExclude` に一致するものは除く。
  - 各資料の最初の見出しと冒頭の抜粋（400 文字まで）を送り、
    全資料の採点を1リクエストにまとめて問う。
  - 点数は、0 が「作業と無関係」、3 が「読むと作業の進め方が変わる」。
  - 最低スコア（`minScore`）以上の資料を、
    点数の高い順に最大件数（`top`）まで`パス<TAB>スコア` の形で出力する。

### 補足: コミット時の3つが同時に該当するとき

tests・commitType・readmeSync は、該当するものを1リクエストにまとめて問う。
それぞれのモードは個別に解決する。

## 仕組みを直す人向け

### モード

コミット時（tests / commitType / readmeSync）:

| モード | 動作 |
|---|---|
| `shadow` | 判定を記録し、指摘に該当するときだけ `WARNING:` で1行通知する。コミットは止めない（既定） |
| `enforce` | 指摘に該当するとコミットせずに終了する（終了コード 2。ステージはそのまま残る） |
| `off` | jev を呼ばない |

Stop フック（sources）:

| モード | 動作 |
|---|---|
| `shadow` | ログに記録するだけ（画面にも Claude にも何も返さない）。結果は `.claude/jev/logs/` で確認する（既定） |
| `enforce` | 指摘に該当すると `decision: block` で応答を差し戻す |
| `off` | jev を呼ばない |

shadow で `additionalContext` を返さないのは、
Stop フックがそれを返すと会話が継続し、
Claude がもう1ターン動いて利用料がかかるため。

Stop フックには `-SkipJev` が無い。
回避するには `JEV_MODE_SOURCES=off` を設定する。

UserPromptSubmit フック（handoffSelect / topicShift）:

| モード | 動作 |
|---|---|
| `shadow` | 該当したときに `additionalContext`（メモの全文・wrap と `/clear` の提案）を注入する。ここでは注入が「通知」にあたる。プロンプトは止めない |
| `enforce` | `shadow` と同じ（プロンプトを止めることはしない） |
| `off` | jev を呼ばない |

優先順位（上が優先）:

1. 環境変数 `JEV_MODE_<機能名の大文字>`（例: `JEV_MODE_TESTS`、`JEV_MODE_COMMITTYPE`、`JEV_MODE_READMESYNC`、`JEV_MODE_SELECTDOCS`、`JEV_MODE_SOURCES`）
2. 環境変数 `JEV_MODE`
3. `.claude/jev/config.json` の `features.<機能名>.mode`
4. `shadow`

enforce で止まったときは、指摘に沿って直して再実行するか、
`.claude/commands/git/push.ps1` に `-SkipJev` を付けて判定なしで続行する。

### 設定（.claude/jev/config.json）

| キー | 意味 | 初期値 |
|---|---|---|
| `timeoutSec` | 通信のタイムアウト（秒） | 10 |
| `baseUrl` | 接続先の base URL（環境変数 `TYPESAFE_BASE_URL` と `.env.local` が優先） | `https://api.typesafe.ai` |
| `model` | モデル ID（OpenRouter 向けは自動変換） | `jev-latest` |
| `features.tests.threshold` | 「挙動を変える」確率がこの値以上で指摘 | 0.7 |
| `features.commitType.threshold` | 種類が違う判定の confidence がこの値以上で指摘 | 0.8 |
| `features.readmeSync.threshold` | 「README.md への反映が必要」の確率がこの値以上で指摘（出典なしの暫定値） | 0.7 |
| `features.readmeSync.watchPatterns` | 監視対象のパス（`-like` のワイルドカード。追加・削除・リネームされたファイルはこれに関係なく対象）。省略時はコード側の既定値 | `.claude/commands/*`、`.claude/agents/*`、`.claude/skills/*`、`stacks/*` |
| `features.sources.threshold` | 「出典が含まれる」確率がこの値未満で指摘（Stop フック）。応答は末尾 8000 文字だけを送る（出典なしの暫定値） | 0.2 |
| `features.sources.implementationThreshold` | 「応答が実装報告である」確率がこの値以上のときだけ sources を指摘する（出典なしの暫定値） | 0.5 |
| `features.handoffSelect.threshold` | 選んだメモの confidence がこの値以上で、そのメモの全文を注入する（出典なしの暫定値） | 0.6 |
| `features.handoffSelect.timeoutSec` | handoffSelect と topicShift の通信タイムアウト（秒）。プロンプト送信のたびに待たせるため短くしている（出典なしの暫定値） | 5 |
| `features.topicShift.threshold` | 「別の作業」の確率がこの値以上で、wrap と `/clear` の提案を注入する（出典なしの暫定値） | 0.7 |
| `features.topicShift.timeoutSec` | 同上（2つの機能を1リクエストにまとめるときは、大きいほうを使う） | 5 |
| `features.selectDocs.top` | 出力する資料の最大件数 | 3 |
| `features.selectDocs.minScore` | 出力する資料の最低スコア | 1 |
| `features.selectDocs.maxCandidates`（省略可） | 一度に採点する候補資料の上限（0 以下は既定値に戻す） | 40 |

**readmeSync の threshold（0.7）、state に入れる README.md 本文の上限（20000 文字）は出典なし（暫定値）。**

**しきい値（0.7 / 0.8 / 0.2。handoffSelect の 0.6、topicShift の 0.7、両者のタイムアウト 5 秒を含む）と候補数の上限（40）、抜粋の長さ（400 文字）、差分の行数（200 行）は出典の無い暫定値である。**
JSON にはコメントを書けないため、ここに明記する。
shadow のログ（下記）で実際の確率の分布を見て調整すること。

質問文は `.claude/jev/questions/*.json` にコードと分けて置いてある。
質問 ID はモデルに送られないため、
質問の意味は instructions に完全に書く必要がある。
質問文も暫定であり、ログを見て改善する前提である。

### 記録（ログ）

呼び出しごとに `.claude/jev/logs/YYYY-MM-DD.jsonl` へ1行の JSON を追記する（`.gitignore` 対象）。
日時・機能・モード・skipped と理由・モデル・usage・各回答の値と確率・所要ミリ秒・最終判定を記録し、
state と質問本文は記録しない。
キー無し・off によるスキップは記録しない。
書き込みに失敗しても本処理は止まらない。

最終判定の値: `pass`（指摘なし）、`flagged-shadow`（shadow で通知）、
`flagged-stop`（enforce で停止）、`skipped`（通信失敗など）、
`no-answer`（回答が想定の形でなかった）、`listed:N`（資料選びで N 件を出力）。

### 共通部品

`.claude/jev/lib/jev-client.ps1`（dot-source 用。単体実行しない）が次の関数を提供する。
別の用途（Stop フック等）から使うときもこの部品を経由する。

| 関数 | 役割 |
|---|---|
| `Get-JevApiKey` | API キーの取得（環境変数、無ければ `.env.local`） |
| `Get-JevEnvLocalValue` | `.env.local` から指定名の行の値を取得する共通処理 |
| `Get-JevBaseUrl` / `Get-JevProvider` / `Get-JevModelId` | 接続先の決定 / ホスト名から typesafe・openrouter を判定 / 送信するモデル ID の決定 |
| `Get-JevConfig` / `Get-JevFeatureSetting` | `config.json` の読み込み / 機能ごとの設定値の取得 |
| `Get-JevMode` | 機能ごとのモード解決 |
| `Invoke-Jev` | jev への問い合わせ。例外を投げず、失敗時は `Skipped = $true` と理由を返す。`-Feature` はモード解決とログ用のラベルで API には送られない |
| `New-JevResult` | `Invoke-Jev` の戻り値の生成 |
| `Get-JevFailureReason` | 通信失敗を `timeout` / `http-<コード>` / `network-error` / `other` に正規化する（生の例外メッセージは出さない） |
| `Get-JevAnswerKind` | 回答の種類を `noul` / `choice` / `score` のプロパティの有無で判定する |
| `ConvertTo-JevNumber` | 数値かつ範囲内の値だけを数値として返す |
| `Get-JevNoulValue` / `Get-JevChoiceValue` / `Get-JevScoreValue` | 回答の値を検証して取り出す。不正なら `$null`（呼び出し側は no-answer 扱い） |
| `Write-JevLog` | 呼び出しログの追記 |
| `Get-JevQuestionDefinition` | `questions/*.json` の読み込み。読めなければ `$null`（その機能だけ静かにスキップ） |
