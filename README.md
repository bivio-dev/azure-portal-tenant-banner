# Azure Portal Tenant Banner

Azure Portalで現在のディレクトリを見間違えないためのChrome拡張。操作を制限するものではありません。

## 現段階
デザインは C（ドメイン照合）を採用。黄黒縞はプリセットの一つ、設定は登録／管理ボタンの直下。初期実装はローカルのみ。実 Portal でのアカウント欄・切り替え・ヘッダー配置は未検証です。

## Mac mini 開発準備
- Git（ローカル、リモート未設定）、Bun 1.4.4（`packageManager` と `bun.lock` を参照）
- Chrome Manifest V3。コンテンツスクリプトは `https://portal.azure.com/*` のみに適用し、設定は `chrome.storage.local` を使用。Web 側の実行時依存なし。
- ソースは `src/` の TypeScript（strict）。開発用の直接依存は TypeScript と Chrome API の型定義のみ。バンドラーなし。
- 初回は `bun install --frozen-lockfile`。型検査は `bun run typecheck`、ビルドと架空のアカウント欄を使った検証は `bun run test`。テストを走らせずビルドだけするなら `bun run build`。

## ローカル試用（実 Portal 検証用）

`bun run build` で `extension/` に JavaScript を出力してから、サインイン済みの専用 Chrome プロファイルで、拡張機能画面の「パッケージ化されていない拡張機能を読み込む」から `extension/` を指定し、Azure Portal を再読み込みする。通常・切り替え直後・設定を開いたまま切り替え、の各ケースを確認する。実画面に合わない表示は推測で色を出さない。初期版の読み取り対象は既知候補のアカウント要素内に明示された日英のディレクトリ／ドメイン欄のみ。

## デザイン確認
`design/index.html` をChromeで開く。サーバーやAzureログインは不要。

## 受け入れ条件（仕様案）
- Azure標準ヘッダーより上にディレクトリ名とドメインを表示し、登録済みなら任意表示名も併記する。管理は帯右側から開く。
- 未登録はグレー。ドメインが未確認ならグレーの「未確認」とし、以前の色を使わず登録不可。アカウント欄が見つからないページでは帯を出さない。
- 設定は表示名、プリセット色、カラーピッカー、HEX、黄黒縞。削除後はグレー。
- 管理を開いた時点のディレクトリドメインと保存・削除の直前の値が一致しなければ変更しない。開き直しを案内する。
- 設定はChromeプロファイル内だけ。同期、通信、認証トークン、Cookie、Azure APIは使わない。操作自体の制限とサブスクリプション別の色分けは対象外。

最初の実機確認は、Azure Portalの通常画面とディレクトリ切り替え直後で、アカウント欄から現在のドメインを安定して判別できるか。判別できないときは推測で色を付けない。

参考: [Chromeのコンテンツスクリプト](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) · [Chrome Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage)
