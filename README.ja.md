# Azure Portal Tenant Banner

[English](README.md) | **日本語**

Azure Portalで現在のディレクトリを見間違えないためのChrome拡張。操作を制限するものではありません。

## 現段階
デザインは C（ドメイン照合）を採用。黄黒縞はプリセットの一つ、登録／設定ボタンの下で現在のディレクトリを設定し、別の管理ボタンで保存済みの全ディレクトリを一覧できます。実 Portal でのアカウント欄・切り替え・ヘッダー配置は未検証です。

## 開発環境
- Git と Bun 1.4.4（`packageManager` と `bun.lock` を参照）
- Chrome Manifest V3。コンテンツスクリプトは `https://portal.azure.com/*` のみに適用し、設定は `chrome.storage.local` を使用。Web 側の実行時依存なし。
- ソースは `src/` の TypeScript（strict）。開発用の直接依存は TypeScript と Chrome API の型定義のみ。バンドラーなし。
```sh
bun install --frozen-lockfile
bun run typecheck
bun run test
```

`bun run test` はビルド後に架空のアカウント欄を使ったテストを実行します。ビルドだけなら `bun run build`。

## ローカル試用（実 Portal 検証用）

`bun run build` で `extension/` に JavaScript を出力してから、サインイン済みの専用 Chrome プロファイルで、拡張機能画面の「パッケージ化されていない拡張機能を読み込む」から `extension/` を指定し、Azure Portal を再読み込みする。通常・切り替え直後・設定を開いたまま切り替え、の各ケースを確認する。実画面に合わない表示は推測で色を出さない。初期版の読み取り対象は既知候補のアカウント要素内に明示された日英のディレクトリ／ドメイン欄のみ。

## デザイン確認
`design/index.html` をChromeで開く。サーバーやAzureログインは不要。

## 受け入れ条件（仕様案）
- Azure標準ヘッダーより上にディレクトリ名とドメインを表示し、登録済みなら任意表示名も併記する。登録／設定と管理は帯右側から開く。
- 未登録はグレー。ドメインが未確認ならグレーの「未確認」とし、以前の色を使わず登録不可。アカウント欄が見つからないページでは帯を出さない。
- 設定は表示名、プリセット色、カラーピッカー、HEX、黄黒縞。削除後はグレー。
- 「管理」からドメインを指定して個別編集するか、複数選んで色・柄だけを一括適用する。プレビューでは保存値を変更しない。
- パネルを開いた状態でディレクトリが変わったら、閉じて開き直すまで保存・削除しない。変更対象の登録内容が別画面で変わっていないことも保存前に確認する。
- 設定はChromeプロファイル内だけ。同期、通信、認証トークン、Cookie、Azure APIは使わない。操作自体の制限とサブスクリプション別の色分けは対象外。

最初の実機確認は、Azure Portalの通常画面とディレクトリ切り替え直後で、アカウント欄から現在のドメインを安定して判別できるか。判別できないときは推測で色を付けない。

参考: [Chromeのコンテンツスクリプト](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) · [Chrome Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage)

## 開発エージェント用の Skills

Google 公式の [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance) から
`chrome-extensions` と `modern-web-guidance` をプロジェクトにだけ導入する。
Codex と GitHub Copilot は `.agents/skills/` の同じファイルを読み、Claude Code はプロジェクト内のリンクを使う。
Chrome 拡張の実行・ビルドには含めない。Git には `skills-lock.json` の配布元と内容ハッシュのみを記録する。

次のコマンドはプロジェクトルートで実行する（`--global` は付けない）。

```sh
DISABLE_TELEMETRY=1 bunx skills add https://github.com/GoogleChrome/modern-web-guidance \
  --skill chrome-extensions --skill modern-web-guidance \
  --agent codex --agent claude-code --agent github-copilot --yes
DISABLE_TELEMETRY=1 bunx skills list
DISABLE_TELEMETRY=1 bunx skills update --project chrome-extensions modern-web-guidance --yes
```

CLI の取得先に接続できずキャッシュがある場合は `bunx --no-install skills` を使える。
更新時は `skills-lock.json` の差分を確認する。

## Chrome Web Store 用 ZIP

バージョンの正本は `extension/manifest.json` の `version`。SemVer の
`MAJOR.MINOR.PATCH` を使い、初回は `0.0.1`、Git タグは `v0.0.1`。
Chrome の制約に合わせ、ストア用ビルドではプレリリース接尾辞を使わず、タグとマニフェストの不一致はエラーにする。

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test
bun run test:layout
RELEASE_TAG=v0.0.8 bun run package
```

ZIP は `artifacts/azure-portal-tenant-banner-v0.0.8.zip`。入力はビルド済みの
`manifest.json`、`tenant.js`、`banner.js` とルートの `LICENSE`。マニフェストとライセンスは ZIP のルートに入る。
拡張に配布ファイルを追加するときは `scripts/package.ts` の一覧も更新する。

- **検証**：PR と `main` への push で、型チェック、テスト、Chrome のレイアウト検証、ZIP 検証を行う。タグ作成・ZIP 登録はしない。
- **試用**：GitHub Actions の **Build Chrome extension package** を `release_tag` が空欄のまま手動実行する。検証済み ZIP は **Artifacts** から取得でき、タグは作られない。
- **リリース**：試用版で確認（UI 変更なら実際の Azure Portal でも確認）した後、マニフェストに正式バージョンを設定し、既定ブランチで同じバージョンの `release_tag` を指定して手動実行する。すべての検証と ZIP の登録が成功して初めて、検証済みのコミットにタグを作る。既存のタグは付け替えない。リリースタグは手動で push しない。

GitHub Release の作成、Chrome Web Store への審査提出・公開は行わない。

## ライセンス

[MIT](LICENSE)。[SPDXのMIT原文](https://spdx.org/licenses/MIT.html)の年・著作権者欄のみを置き換えています。
