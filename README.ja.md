# Azure Portal Tenant Banner

[English](README.md) | **日本語**

Azure Portal のヘッダーの上に、現在のディレクトリ（テナント）を帯で表示する Chrome 拡張です。どのディレクトリで作業しているかをひと目で確認できます。表示のための補助で、Azure の操作を止めたり制限したりはしません。

## 機能

- 帯の中央にディレクトリのドメイン、その横にディレクトリ名を表示します。
- ディレクトリごとに表示名と色を設定できます。色は6色のプリセット、任意色（カラーピッカーまたは `#RRGGBB`）、黄黒縞から選べます。どの色でも文字が読めるようにしています。表示名は帯の左端にチップで表示します。
- 「登録」／「設定」で現在のディレクトリを編集します。「管理」では、保存済みのディレクトリをドメインで一覧し、個別に編集したり、選んだ複数のディレクトリに色・柄を一括適用したりできます。色・柄を選んだだけではプレビューで、適用するまで保存しません。
- 幅768px未満のウィンドウでは、「登録」／「設定」と「管理」を三点メニューのボタン1つにまとめます。
- 表示は英語と日本語で、Chrome の表示言語に従います。それ以外の言語では英語になります。表示名と Portal 上の名前はそのまま表示します。
- ライト／ダークは OS の設定に従います。帯は専用の行に表示され、Portal のヘッダーを隠しません。

## ディレクトリの判定方法

- ドメインは、Portal のアカウント欄にあるディレクトリ表示（例: `Contoso (contoso.onmicrosoft.com)`）からのみ読み取ります。ウィンドウが狭いと Portal はこの文字を CSS で隠しますが、見えているアカウントボタン1つの内側にある場合は、そのまま読み取ります。
- ドメインを確認できないときは、帯をグレーにして「？ 未確認」と表示します。以前の色や表示名は使わず、保存もできません。たとえば Portal の読み込み中やディレクトリの切り替え中、アカウントボタンやディレクトリ表示が複数見つかった場合です。
- URL、メールアドレス、アカウントボタンのラベル、明示的に非表示にされた要素、保存済みの値からディレクトリを推測することはありません。
- 見えている Portal のアカウントボタンがないページでは、帯を表示しません。
- パネルを開いている間にディレクトリが変わると、開き直すまで操作できなくなります。また、保存の直前に、対象の設定がパネルを開いた時点から変わっていないかを確認します。

## 制約

- 対象は `https://portal.azure.com/` のみです。
- Portal の画面構造に依存しており、Microsoft の変更で判定できなくなる可能性があります。判定できない場合は未確認と表示し、アカウントボタンが見つからなければ帯を表示しません。
- 色分けはディレクトリ単位で、サブスクリプション単位ではありません。

## 導入方法

[Chrome ウェブストアからインストール](https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli)できます。ローカル開発ではソースからビルドし、パッケージ化されていない拡張機能として読み込みます。

1. [Bun](https://bun.sh/)（バージョンは `package.json` の `packageManager`）と Google Chrome を用意します。
2. 次を実行します。
   ```sh
   bun install --frozen-lockfile
   bun run build
   ```
3. `chrome://extensions` を開いて「デベロッパー モード」をオンにし、「パッケージ化されていない拡張機能を読み込む」で `extension/` フォルダを選びます。
4. Azure Portal を再読み込みします。

更新するときは、最新のソースを取得して `bun run build` を実行し、拡張機能を再読み込みします。

## プライバシーと権限

- **権限:** `storage` のみです。コンテンツスクリプトは `https://portal.azure.com/*` でだけ動作します。
- **保存先:** 表示名と色は、この Chrome プロファイルの `chrome.storage.local` に保存します。同期はしません。
- **通信なし:** 通信や利用状況の収集は行いません。Cookie や認証トークンを読まず、Azure API も呼び出しません。

## 開発

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test          # ビルド後、ユニットテストと配布用 ZIP の構成を確認
bun run test:layout   # ヘッドレス Chrome で表示と動作を確認（別の Chrome は CHROME で指定）
bun run package       # Chrome ウェブストア用 ZIP を artifacts/ に出力
```

ソースは `src/` の TypeScript（strict）です。UI の文言は `extension/_locales/{en,ja}/messages.json` にあります。実行時の依存はありません。

### Chrome ウェブストアの更新

メンテナーは既定ブランチで **Build Chrome extension package** を実行し、
`release_tag` に `extension/manifest.json` と一致する `vMAJOR.MINOR.PATCH` を指定します。
型チェック、テスト、Chrome表示検証、ZIPのアーティファクト登録が成功してからタグを作成します。
同じ実行で、そのZIPを既存のストアアイテムの審査に出し、Googleの承認後に公開されます。
入力を空欄にするとZIPの確認のみで、タグ作成・ストア提出は行いません。
外部からリリースタグをpushした場合も、既定ブランチ上のコミットで同じ検証に合格した場合に限り提出します。

初回の自動更新前に、Google Cloudで [Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api) を有効にし、
対象アイテムを公開できるパブリッシャーアカウントで、`https://www.googleapis.com/auth/chromewebstore` スコープのOAuthクライアントと更新トークンを用意します。
外部向けOAuthアプリが [Testing の場合、更新トークンは7日で期限切れ](https://developers.google.com/identity/protocols/oauth2#expiration) になるため、継続運用に適した同意画面の設定にしてください。
GitHub Actionsの `chrome-web-store` Environmentに `CWS_CLIENT_ID`、`CWS_CLIENT_SECRET`、`CWS_REFRESH_TOKEN` をSecretsとして登録し、リポジトリのファイルには書きません。
Environmentで実行を許可する参照を既定ブランチとリリースタグに限定します。タグのRulesetで作成者を信頼できるリリース担当者に限定し、移動・削除を防ぎます。Rulesetがワークフローによるタグ作成を拒む場合はルールを緩めず、検証の成功後に権限のある担当者がタグをpushします。
提出処理中は、デベロッパーダッシュボードで同じアイテムの下書きを変更しないでください。

提出に成功しても、Googleの承認前は公開されていません。
ストア提出ジョブが失敗したら、ダッシュボードで状態を確認してから同じZIPで失敗ジョブを再実行します。タグは作り直しません。

## ライセンス

[MIT](LICENSE)
