# CLAUDE.md

## 基本ルール

- 応答・コミットメッセージ・PR の説明は日本語で書く
- コーディング（新規実装・修正）は `coder` エージェントに委任する
- 仕様や画面を変えたら、[docs/requirements.md](docs/requirements.md) と [docs/design.md](docs/design.md) も同じ PR で更新する
- コマンド・サブエージェント・スキル・スタック・ディレクトリ構成を変更したら、`readme-syncer` エージェントで [README.md](README.md) を同期する
- 実装時は、使用した出典（公式ドキュメント等）を画面・機能ごとにレスポンス末尾へ示す。無い場合は「出典なし」と明記する

## Git

- `main` への直接コミット・プッシュは禁止。`feature/<機能名>` / `fix/<バグ名>` ブランチで作業し、PR 経由でマージする
- プッシュは生の `git push` ではなく `/git:push` を使う
- コミットメッセージには `feat:` / `fix:` / `refactor:` / `docs:` / `chore:` を付ける

## 参照先

- Git 運用の詳細: [docs/git-rules.md](docs/git-rules.md)
- コーディング規約: `.claude/project.json` の `contributing` に拡張子ごとの規約ドキュメントが定義されている
