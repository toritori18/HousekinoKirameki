# 技術スタック

バージョンを書くときは、
依存定義ファイル（`package.json` / `.csproj` / `pyproject.toml` 等）の実際の値を確認してから書くこと（[.claude/factcheck.md](../.claude/factcheck.md)）。

## 必要環境

| 項目 | バージョン |
|---|---|
| Node.js | 20.9 以上（Next.js 16 の要件） |
| Windows PowerShell | 5.1（同梱スクリプトの実行に必要） |

## フロントエンド

| 技術 | 用途 |
|---|---|
| Next.js 16（Pages Router）+ React 19 | UIフレームワーク・ページルーティング |
| TypeScript 5.9 | 言語（ゲームエンジンは UI から切り離した純粋な TypeScript で書く） |
| CSS Modules（Next.js に組み込み） | スタイリング（部品ごとの `*.module.css` と、全体の `src/styles/globals.css`） |

## バックエンド

| 技術 | 用途 |
|---|---|
| Next.js API Routes | jev API の中継（API キーはサーバー側の環境変数にだけ置く） |
| jev の System One API（`fetch` で直接呼ぶ） | CPU「jev」の判断 |

- 公式 SDK（`@typesafe-ai/sdk`）は使わない。
  呼ぶのは1つのエンドポイントだけで、依存を増やさないため。
  時間の上限は `AbortSignal.timeout` で付け、再試行はしない
- 環境変数は `TYPESAFE_API_KEY` と、
  OpenRouter 経由のときの `TYPESAFE_BASE_URL`（`.env.local`。Next.js がサーバー側で読み込む）
- モデルは版を固定する。
  接続先が OpenRouter なら `typesafe/jev-1.16`、本家なら `jev-1.16.0`
- 呼び出しの記録は `logs/jev-bot/YYYY-MM-DD.jsonl`（版管理しない）

## データベース・認証

| 技術 | 用途 |
|---|---|
| 未定 | データベース・認証・ストレージ |

マイグレーションの方式（SQL ファイルを手動適用するのか、マイグレーションツールを使うのか）もここに書いてください。
/db:migrate はこの記述を参照します。

## インフラ / ホスティング

| 技術 | 用途 |
|---|---|
| 未定 | アプリのホスティング・デプロイ |

手動デプロイの手順もここに書いてください。
/deploy はこの記述を参照します。

## 開発ツール

| 技術 | 用途 |
|---|---|
| ESLint 9 | 静的解析（/lint） |
| Prettier 3 | コード整形（/format） |
| Vitest 4 | テスト（/test） |

各コマンドの実体は `.claude/project.json` に定義されています（[project-config.md](project-config.md) 参照）。
