<p align="center"><img src="extension/icons/icon128.png" width="72" height="72" alt=""></p>
<h1 align="center">Azure Portal Tenant Banner</h1>
<p align="center">Azure Portalで、いま操作しているテナントがひと目で分かる。</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli?hl=ja"><img src="https://img.shields.io/chrome-web-store/v/clmgfmijlpccnehlhniccegfoccafbli?label=Chrome%20Web%20Store&amp;logo=googlechrome" alt="Chrome ウェブストアで公開中のバージョン"></a>
  <a href="https://github.com/bivio-dev/azure-portal-tenant-banner/releases/latest"><img src="https://img.shields.io/github/v/release/bivio-dev/azure-portal-tenant-banner?label=GitHub%20Release&amp;logo=github" alt="GitHubの最新リリース"></a>
  <a href="https://github.com/bivio-dev/azure-portal-tenant-banner/actions/workflows/package.yml"><img src="https://img.shields.io/github/actions/workflow/status/bivio-dev/azure-portal-tenant-banner/package.yml?branch=main&amp;event=push&amp;label=Build" alt="mainのCIステータス"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bivio-dev/azure-portal-tenant-banner?label=License" alt="MITライセンス"></a>
  <a href="https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli?hl=ja"><img src="https://img.shields.io/chrome-web-store/users/clmgfmijlpccnehlhniccegfoccafbli?label=Users" alt="ストアの利用者数"></a>
  <a href="https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli?hl=ja"><img src="https://img.shields.io/chrome-web-store/rating/clmgfmijlpccnehlhniccegfoccafbli?label=Rating" alt="ストアでの評価"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>日本語</strong>
</p>

![Contosoの本番環境は黄黒縞、検証環境は緑のバナー](store-assets/ja/01-tenant-switching.png)

## できること

- **テナントを見分ける。** Azure Portalの標準ヘッダーの上に、現在のテナント名とドメインを表示。テナントごとに別名を付け、プリセット色、任意色、黄黒縞から選べます。
- **検索してすぐに開く。** 「管理」で登録済みのテナントを、テナント名・ドメイン・別名で絞り込み。同じタブで切り替えるか、新しいタブで開けます。「並べ替え」で一覧の順番をハンドルのドラッグか矢印ボタンで変更でき、順番はこのブラウザに保存されてタブ間で共有されます。
- **色を再利用する。** 保存した任意色はパレットに追加されます。複数のテナントに色や柄をまとめて適用でき、使用中の設定を変えずに任意色をパレットから削除できます。

<details>
<summary>検索・切り替えと任意色パレットのスクリーンショット</summary>

![登録済みテナントを検索し、同じタブまたは別のタブで開く管理画面](store-assets/ja/02-find-and-switch-tenants.png)

![保存済みの任意色を選び直せるパレット](store-assets/ja/03-saved-custom-colors.png)

</details>

## 使い方

1. [拡張をインストール](https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli?hl=ja)して [Azure Portal](https://portal.azure.com/) を開きます。開いていたタブは再読み込みしてください。
2. バナーの「登録」または「設定」から、現在のテナントの別名や色を保存します。
3. 「管理」で設定を編集したり、登録済みのテナントを開いたりします。ウィンドウが狭いときは三点メニューにまとまります。

## 対応範囲とプライバシー

- 対象は `portal.azure.com` です。色分けはテナント単位で、サブスクリプション単位ではありません。バナーは目印で、Azureの操作を制限しません。
- テナントを確認できないときはグレーで「未確認」と表示し、以前の色や別名は引き継ぎません。Portalのアカウント欄がないときはバナーを表示しません。
- 設定はChromeプロファイル内にのみ保存します。同期、利用状況の収集、外部への送信は行いません。認証トークンやCookieは読み取らず、Azure APIも呼び出しません。詳しくは[プライバシーポリシー](PRIVACY.md)をご覧ください。
- UIはChromeの表示言語に従い、日本語と英語に対応します。その他の言語では英語で表示します。

## 開発とコントリビュート

[Bun](https://bun.sh/)（`package.json` の `packageManager` に記載のバージョン）とChromeが必要です。

```sh
bun install --frozen-lockfile
bun run build
bun run typecheck
bun run test
bun run test:layout
bun run package
```

ローカルで試すには、ビルド後に `chrome://extensions` の「デベロッパー モード」で「パッケージ化されていない拡張機能を読み込む」を選び、`extension/` を読み込んでください。配布用ZIPは `artifacts/` に生成されます。リリース担当者向けの手順は[公開ガイド](docs/releasing.md#日本語)にあります。

[不具合報告・提案](https://github.com/bivio-dev/azure-portal-tenant-banner/issues)や[プルリクエスト](https://github.com/bivio-dev/azure-portal-tenant-banner/pulls)を歓迎します。

## ライセンス

[MIT](LICENSE)。Microsoftとは無関係の非公式拡張です。
