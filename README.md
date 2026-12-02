# Azure Portal Tenant Banner

Azure Portalで現在のディレクトリを見間違えないためのChrome拡張。操作を制限するものではありません。

## 現段階
デザイン比較のみ。拡張本体、Azureへの接続、認証情報の読み取り、Chromeへのインストールはまだ行いません。

## Mac mini 開発準備
- Git（ローカル、リモート未設定）、Node.js 24.22.1（nodenv 用に .node-version を固定）
- 開発開始後は Chrome Manifest V3、Azure Portal のページに限定したコンテンツスクリプトと chrome.storage.local を予定。実データを含まない検証用ページで先に確認する。
- マニフェスト、依存の追加、Chromeへの読み込みは採用デザイン決定後に行う。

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
