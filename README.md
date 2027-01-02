# 宝石のきらめき CPU対戦ゲーム

ボードゲーム「宝石の煌き（Splendor）」と同じ遊び方のゲームを、
ブラウザでコンピュータと対戦できるようにするプロジェクトです。
ルールは既存ゲームに準拠し（[docs/rules.md](docs/rules.md)）、
ゲーム名とカード・パトロンの一覧は独自にします（仮題: 宝石商の工房。[docs/requirements.md](docs/requirements.md)）。
方向性は [docs/direction-proposal.md](docs/direction-proposal.md) にまとめています。

このゲームは、個人学習のために作った非公式・非営利の作品です。
ボードゲーム「宝石の煌き（Splendor）」のルールを参考にしています。

## 機能

最初の目標（M1）として、
ブラウザで CPU と1局を最後まで遊べるところまでできています。
`npm run dev`（/server:start）で起動し、
<http://localhost:3000> を開くと遊べます。

- 4人で対戦する（人間1人 + CPU 3体）
- CPU 3体それぞれの強さを、開始画面で選べる（弱い / 強い / jev）。
  初期値は CPU 1・2 が jev、CPU 3 が強い
- 開始・対戦の画面。
  対局が終わると結果の窓が出て、そこから同じ設定でもう一度遊べる

jev は判断専用の AI サービスで、API キーを `.env.local` に設定したときだけ選べます
（設定のしかたは [docs/jev.md](docs/jev.md)）。
キーが無いときは、初期値が jev の CPU は「強い」になります。
キーがあるときは、初期値のまま開始しても jev を使います。
対局の状態を外部のサービスに送って判断させるため、ネットワーク接続が必要で、利用料がかかります。
jev の CPU の前の版は、先読みだけの測定（200局）で「強い」3体を相手に 98.0% 1位になりました（[docs/evaluation.md](docs/evaluation.md) の6.4）。
3体とも弱いか強いを選べば、ネットワークなしで遊べます。

jev を呼ぶ API には、利用者の認証と回数の制限がありません。
手元で遊ぶためのものなので、キーを設定したままインターネットに公開しないでください。

## このひな形について

言語・フレームワークに依存しない開発運用の仕組み（スラッシュコマンド・サブエージェント・フック・Git 運用ルール）を共通部分として持ち、
**言語ごとに変わる設定はスタックとして差し替える**構成になっています。

- 共通部分 — `.claude/`（コマンド・エージェント・スキル・フック）と `docs/` の運用ルール
- 言語ごとの設定 — `stacks/` 配下のプロファイル。
  /setup で選んだものがリポジトリのルートへ展開される
- 展開結果の要 — `.claude/project.json`。
  「このプロジェクトで lint とは何を実行することか」を定義する（[docs/project-config.md](docs/project-config.md)）

## スタック

/setup で選べるスタックの一覧です。
実体は `stacks/<スタック名>/` にあります。

| スタック | 内容 | 主なコマンド |
|---|---|---|
| `nextjs-ts` | Next.js (Pages Router) + TypeScript + Vitest + Prettier | `npm run lint` / `npm run format` / `npm run typecheck` / `npm run test` / `npm run build` |

どれにも当てはまらない場合は、
新しいプロファイルを作って追加できます（[docs/project-config.md](docs/project-config.md) の「スタックを追加するには」）。

## ディレクトリ構成

```
HousekinoKirameki/
├── AGENTS.md               # AI エージェント向けの注意書き（Next.js が生成・再追加）
├── CLAUDE.md               # Claude Code 向けガイド
├── README.md               # このファイル（プロジェクト説明）
├── .editorconfig           # 文字コード・改行・インデントの規約
├── .gitattributes          # 改行コードの正規化設定
├── .gitignore
├── .env.example            # 環境変数のサンプル
├── vitest.eval.config.mjs  # 評価用 Vitest 設定（`npm run evaluate` で使用）
├── .github/
│   └── workflows/ci.yml    # CI（/check と同じ処理を実行）
├── .claude/
│   ├── settings.json       # 権限・フック設定
│   ├── project.json        # コマンド定義（/setup が生成する）
│   ├── factcheck.md        # ハルシネーション防止ルール
│   ├── session-check.ps1   # セッション開始時チェック（SessionStart フック）
│   ├── hooks/              # Git hooks・Claude Code フックスクリプト
│   ├── agents/             # サブエージェント定義
│   ├── skills/             # スキル定義
│   ├── jev/                # 開発支援（TypeSafe AI jev との連携。API キー無時は非動作）
│   │   ├── lib/            # 共有ライブラリ
│   │   ├── config.json     # 設定（動作モード等）
│   │   ├── select-docs.ps1 # 作業前の資料選び
│   │   ├── check-commit.ps1 # コミット判定（ /git:push 内で実行）
│   │   └── questions/      # jev の質問定義
│   └── commands/           # カスタムスラッシュコマンド
│       ├── *.md            # コマンド定義（build, check, deploy, format, lint, plan, setup, test, typecheck）
│       ├── check.ps1       # /check の実体
│       ├── run.ps1         # /lint・/format・/typecheck・/test・/build の実体
│       ├── setup.ps1       # /setup の実体
│       ├── verify-docs.ps1 # ドキュメントの参照先検査（/check から呼ばれる）
│       ├── lib/            # 共有ヘルパー（project-config.ps1）
│       ├── git/            # Git関連
│       ├── server/         # サーバー関連
│       └── db/             # DB関連
├── src/                    # ソースコード
│   ├── assets/
│   ├── bots/              # CPU: RandomBot・HeuristicBot・JevBot・シミュレータ
│   ├── components/        # 画面の部品
│   ├── data/              # ゲームのカード・パトロンデータ
│   ├── engine/            # ゲームエンジン（ゲームロジック）
│   ├── pages/             # 画面（_app・_document・index）と jev の API routes
│   ├── server/            # サーバー専用（jev の検査・記録等）
│   ├── styles/
│   ├── types/             # 型定義（ゲーム・画面）
│   └── utils/
├── tests/                  # テスト
│   ├── bots/              # CPU のテスト
│   ├── data/              # カード・パトロンのテスト
│   ├── engine/            # ゲームエンジンのテスト
│   ├── evaluation/        # CPU 同士の対局評価
│   └── utils/             # 画面の表示用の関数のテスト
├── stacks/                 # 言語・フレームワークごとのプロファイル
│   └── nextjs-ts/
│       ├── stack.json      # .claude/project.json の元になる定義
│       └── files/          # ルートへ展開するファイル（依存定義・規約ドキュメント・雛形ディレクトリ）
└── docs/                   # ドキュメント
    ├── git-rules.md        # Git運用ルール
    ├── tech-stack.md       # 技術スタック
    ├── development-setup.md # セットアップガイド
    ├── project-config.md   # .claude/project.json の仕様
    ├── TS-contributing.md  # TypeScript の規約（/setup で配置済み）
    ├── powershell-contributing.md # PowerShell の規約
    ├── jev.md              # jev による開発支援
    ├── handoff.md          # 作業の引き継ぎメモ
    ├── requirements.md     # M1 の要件定義
    ├── design.md           # M1 の設計
    ├── evaluation.md       # M1 の評価レポート
    ├── rules.md            # ゲームのルール
    └── direction-proposal.md # ゲームの方向性（宝石のきらめき）
```

`src/`・`tests/` と言語ごとの規約ドキュメント（`docs/TS-contributing.md`）は、
/setup で `nextjs-ts` スタックから展開したものです。

## 技術スタック

詳細は [docs/tech-stack.md](docs/tech-stack.md) を参照してください。

## セットアップ

詳細は [docs/development-setup.md](docs/development-setup.md) を参照してください。

```
/setup              # 利用できるスタックの一覧を表示する（何も変更しない）
/setup nextjs-ts    # スタックを展開し、.claude/project.json を作り、依存をインストールする
/git:init           # git の初期化と hooks（push 前の機密情報チェック）の登録
```

## カスタムコマンド

Claude Code で使えるカスタムスラッシュコマンドの一覧です。
各コマンドの実体は `.claude/commands/` 配下の `.md`（および `.ps1`）ファイルです。

### 開発

| コマンド | 内容 | 実体 | 使うタイミング |
|---|---|---|---|
| `/setup [スタック名]` | スタックの展開・`.claude/project.json` の作成・依存パッケージのインストール | `setup.ps1` | プロジェクト作成直後に1回 |
| `/server:start` | 開発サーバーを起動する | `server/start.ps1` | 作業開始時 |
| `/server:stop` | 開発サーバーを停止する | `server/stop.ps1` | 作業終了時 |
| `/lint` | 静的解析 | `run.ps1 lint` | コード変更後 |
| `/format` | コード整形 | `run.ps1 format` | コミット前 |
| `/typecheck` | 型検査 | `run.ps1 typecheck` | コード変更後 |
| `/test` | テスト実行 | `run.ps1 test` | コード変更後 |
| `/check` | ドキュメント検査 → lint → 型検査 → テスト → ビルドの一括総点検 | `check.ps1` | **プッシュ・デプロイ前** |
| `/build` | 本番用ビルド | `run.ps1 build` | デプロイ前の確認 |
| `/deploy` | デプロイ手順の案内（PR マージ → 自動デプロイ。デプロイ先は未定） | `deploy.md` 参照 | リリース時 |
| `/db:migrate` | DB のスキーマ変更（SQL の適用等） | `db/migrate.md` 参照 | スキーマ変更時 |

`/lint`・`/format`・`/typecheck`・`/test`・`/build` と `/check` の各ステップは、
`.claude/project.json` に定義されたコマンドを実行します。
ツールを導入していない項目は「設定されていません」と表示されます（エラーではありません）。

### Git

| コマンド | 内容 | 実体 | 使うタイミング |
|---|---|---|---|
| `/git:init` | git リポジトリの初期化と hooks の登録 | `git/init.ps1` | クローン直後に1回 |
| `/git:branch <名前>` | 最新の origin/main からブランチを作成してチェックアウト（`feature/…` `fix/…` `docs/…`） | `git/branch.ps1` | 作業開始時 |
| `/git:status` | 変更ファイルの一覧を表示 | `git status` | 随時 |
| `/git:diff` | 変更内容の差分を表示 | `git diff` | コミット前の確認 |
| `/git:log` | コミット履歴を1行ずつ表示 | `git log --oneline` | 随時 |
| `/git:push "<メッセージ>"` | シークレット・ブランチ（main 禁止・マージ済み）のチェックと jev による判定（[jev.md](docs/jev.md) 参照）の後にコミット＆プッシュ（push 時に pre-push フックが機密情報チェックを実行） | `git/push.ps1` | 作業の区切り |
| `/git:pr` | 現在のブランチから main への PR を作成 | `gh pr create` | プッシュ後 |
| `/git:merge` | CI の成功を確認して PR を main へマージ | `gh pr merge` | PR 作成後 |
| `/git:cleanup` | マージ済みのローカルブランチを整理（既定は一覧表示のみ） | `git/cleanup.ps1` | ブランチが溜まったとき |

> **注意**: プッシュは生の `git push` ではなく必ず `/git:push` を使うこと（[docs/git-rules.md](docs/git-rules.md) 参照）。

### その他

| コマンド | 内容 | 実体 | 使うタイミング |
|---|---|---|---|
| `/plan` | 会話内容をもとに実装プランを Plan mode で整理 | `plan.md` 参照 | 実装に入る前 |

### 日常の基本フロー

```
セッション開始
  → /git:branch feature/<名前>   作業ブランチ作成
  → /server:start          開発サーバー起動
  → （実装・確認を繰り返す。随時 /git:status, /git:diff）
  → /check                 プッシュ前の総点検
  → /git:push "feat: …"    コミット＆プッシュ
  → /git:pr                PR 作成
  → /git:merge             CI 確認 → マージ（→ 自動デプロイ。デプロイ先は未定）
```

### コマンドを追加するには

1. `.claude/commands/` に `<コマンド名>.md` を作成する（サブフォルダは `:` 区切りの名前空間になる。例: `git/pr.md` → `/git:pr`）
2. ファイル本文に Claude への指示を書く。
   `$ARGUMENTS` で引数を受け取れる
3. この一覧表にも行を追加する

## サブエージェント

Claude Code が特定のタスクを委譲するサブエージェントの一覧です。
各エージェントの実体は `.claude/agents/` 配下の `.md` ファイルです。

| エージェント | 役割 | ツール | 使うタイミング |
|---|---|---|---|
| `coder` | コンポーネント・関数・ロジックの実装と修正 | Read, Write, Edit, Glob, Grep, Bash, PowerShell | 実装するとき |
| `code-reviewer` | 規約ドキュメント・`factcheck.md` に基づくコードレビュー | Read, Grep, Glob | 実装完了後、コミット前 |
| `readme-syncer` | README.md の記述と実体の乖離を検出・修正 | Read, Edit, Glob, Grep, Bash | コマンド・エージェント・構成を変更した後 |
| `retrospective-writer` | 振り返り報告書の作成 | Read, Write, Glob, Grep, Bash, PowerShell | 開発の節目・振り返り依頼時 |

## スキル

| スキル | 内容 |
|---|---|
| `wrap` | 作業を中断・終了するときに、作業の引き継ぎメモを `.claude/handoff/` に書き出す（`/wrap` コマンドで実行） |
| `retrospective` | 振り返り報告書を作成する（`retrospective-writer` が使用） |
| `jev-select-docs` | 作業に着手する前に、読むべき資料を jev に選ばせて絞り込む（`coder` が実装前に実行） |
| `format-docs` | 資料（`docs/` と README.md）の長い文章を句読点の後で改行する。文言は変えない（`readme-syncer` が使用。`/format-docs [対象]` でも実行できる） |

## ドキュメント

### ゲームの資料

- [M1 の要件定義](docs/requirements.md)
- [M1 の設計](docs/design.md)
- [M1 の評価レポート](docs/evaluation.md)
- [jev の技術検証（CPU の判断）](docs/jev-spike.md)
- [ゲームのルール](docs/rules.md)
- [ゲームの方向性（宝石のきらめき）](docs/direction-proposal.md)

### 開発の資料

- [セットアップガイド](docs/development-setup.md)
- [Git運用ルール](docs/git-rules.md)
- [プロジェクト設定（.claude/project.json）](docs/project-config.md)
- [コントリビュートガイド（TypeScript）](docs/TS-contributing.md)
- [コントリビュートガイド（PowerShell）](docs/powershell-contributing.md)
- [jev による開発支援](docs/jev.md)
- [作業の引き継ぎメモ](docs/handoff.md)

TypeScript のコントリビュートガイドは、/setup で `docs/` に配置したものです。
