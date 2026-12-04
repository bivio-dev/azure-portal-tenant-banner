# Publishing a release / リリースの公開

[English](#english) · [日本語](#日本語)

## English

Merges to the default branch reconcile a single `automation/release` PR for
unreleased changes to shipped files. Use Conventional Commits (including
squash-merge titles): `fix`, `perf` and `revert` bump patch, `feat` bumps
minor, and `!` or a `BREAKING CHANGE` footer bumps major. CI/docs-only changes do not
create releases. The PR links to a tested, non-publishing preview ZIP created by
the default-branch workflow, even if checks on the bot PR require approval.

**Merge the release PR to approve the update.** No manual dispatch is needed. A
merge is accepted only if the release branch was current with the actual
previous main commit and the final tree matches its tested preview. Use the
latest preview and do not merge an out-of-date release PR; if a stale merge
is rejected, revert the untagged version bump through a PR and let the workflow
prepare a fresh release PR. Do not re-run the rejected merge or move any tag. After
checking and registering the ZIP from the merged revision, the workflow creates
the exact SemVer tag, attaches that ZIP to the GitHub Release, and independently
submits it to Google. The Store update becomes public after Google approves it.

Running **Build Chrome extension package** manually only prepares a preview.
An authorized maintainer may still push an exact version tag on the default branch
history when an external tag is needed; the workflow runs the same validation and
submits its package. Do not move published tags. If only Store submission fails,
check the Developer Dashboard. If either publishing job fails, re-run the failed
job rather than rebuilding the ZIP or cutting a new tag.

For initial setup, enable **Allow GitHub Actions to create and approve pull
requests** where permitted by repository or organization policy. The workflow creates
the release PR; it does not approve or merge it. Protect the default branch and
restrict tag creation to trusted release maintainers and automation. Restrict the
`chrome-web-store` environment to the default branch and eligible release tags.

Configure the [Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api)
with an OAuth client and offline refresh token authorized by a publisher that can
publish the item, using scope `https://www.googleapis.com/auth/chromewebstore`.
Keep `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, and `CWS_REFRESH_TOKEN` only as GitHub
Environment secrets. For external OAuth apps, [Testing refresh tokens expire
after seven days](https://developers.google.com/identity/protocols/oauth2#expiration).
Do not edit the Store draft during an automated submission.

## 日本語

既定ブランチへのマージで、配布対象の未リリース変更を1本の `automation/release` PRにまとめます。
Conventional Commitsの `fix`、`perf`、`revert` はパッチ、`feat` はマイナー、`!` または `BREAKING CHANGE` フッターはメジャー更新です。squash mergeではこの形式をPRのタイトルに付けます。CI・文書だけの変更ではバージョンを上げません。既定ブランチ上のワークフローで検証したZIPをPRに掲載し、この段階ではストアに提出しません。ボット作成のPRでActionsの承認が求められる場合でも、掲載済みのZIPを確認できます。

**リリースPRのマージが更新の承認です。** 手動実行は不要です。マージ直前の既定ブランチとPRの起点が一致し、マージ後の内容がプレビューと完全に一致する場合だけ進みます。PRが古い場合は更新を待ってください。古いPRをマージして提出が拒否された場合は、タグがないことを確認してバージョン更新だけを戻すPRを作り、新しいリリースPRを作成させます。拒否されたマージの再実行やタグの移動は行いません。マージした版で再検証し、ZIPを登録してからタグを作り、同じZIPをGitHub Releaseに添付します。Googleへの審査提出は独立したジョブで行い、ストア公開はGoogleの承認後です。

**Build Chrome extension package** の手動実行はプレビュー専用です。別途タグをpushする運用も残しており、権限のある担当者が既定ブランチ上のコミットにmanifestと一致するタグをpushすると、同じ検証後にストアへ提出されます。公開タグは移動しません。ストア提出だけが失敗したら、デベロッパーダッシュボードで確認してください。公開ジョブが失敗した場合は、ZIPの再ビルドやタグの作り直しをせず、失敗したジョブを再実行します。

初回は組織の方針に従って、リポジトリの **Allow GitHub Actions to create and approve pull requests** を有効にします。ワークフローはリリースPRを作りますが、承認・マージはしません。既定ブランチを保護し、リリースタグを作れる主体を信頼できる担当者と自動処理に限定します。 `chrome-web-store` Environmentは既定ブランチと許可したタグに限定します。

[Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api) を有効にし、対象アイテムを公開できるパブリッシャーのOAuthクライアントと、`https://www.googleapis.com/auth/chromewebstore` スコープの更新トークンを用意します。GitHubの `chrome-web-store` Environmentに `CWS_CLIENT_ID`、`CWS_CLIENT_SECRET`、`CWS_REFRESH_TOKEN` をSecretsとして登録し、リポジトリには書きません。外部向けOAuthアプリを [Testingのままにすると更新トークンは7日で失効](https://developers.google.com/identity/protocols/oauth2#expiration) します。提出処理中は同じストアアイテムの下書きを変更しないでください。
