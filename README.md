# Azure Portal Tenant Banner

**English** | [日本語](README.ja.md)

A Chrome extension that shows the current Azure Portal directory (tenant) in a banner above the Portal header, so you can tell at a glance which directory you are working in. It is a visual aid only: it does not block, restrict, or authorize anything in Azure.

## Features

- Shows the directory domain in the center of the banner, with the directory name next to it.
- Optionally give a directory a label and a color: six presets, any custom color (picker or `#RRGGBB`), or yellow-and-black stripes. Text stays readable on any color, and the label appears as a chip at the left end.
- **Register** / **Settings** edits the current directory. **Manage** lists every saved directory by domain, lets you edit one, or apply a color or pattern to several selected directories at once. Choosing a style only previews it until you apply.
- In windows narrower than 768 px, **Register** / **Settings** and **Manage** move into one three-dot menu button.
- The interface is in English or Japanese, following Chrome's UI language. Other languages use English. Your labels and Portal names are shown as they are.
- Light and dark appearance follow your system setting. The banner keeps its own row, so it does not cover the Portal header.

## How it identifies the directory

- The domain is read only from the directory field in the Portal's account area, such as `Contoso (contoso.onmicrosoft.com)`. In narrow windows the Portal hides this text with CSS; it is still read when it belongs to the single visible account button.
- If the domain cannot be verified, the banner turns gray and shows **? Unverified**. It never reuses a previous color or label, and saving is disabled. This happens, for example, while the Portal loads or switches directories, or when more than one account button or directory field is found.
- The extension never infers a directory from the URL, your email address, the account button's label, explicitly hidden elements, or previously saved values.
- Pages without a visible Portal account control show no banner.
- If the directory changes while a panel is open, the panel locks until you reopen it. Before writing, the extension checks whether the selected entries still match what you saw.

## Limitations

- Works on `https://portal.azure.com/` only.
- It depends on the Portal's page structure, which Microsoft can change. If the directory cannot be verified, the banner shows the unverified state or is hidden when the account control is unavailable.
- Colors are per directory, not per subscription.

In **Manage**, search by directory name, domain, or your label. The pencil edits settings; the arrows open the selected directory in the same tab, and the button to their right opens it in a new tab. Azure may prompt you to sign in. For previously saved entries, the directory name becomes searchable after you visit that directory.

Custom colors are added to the palette when saved to a directory. You can remove a color from the palette without changing directories that already use it.

## Install

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli). For local development, build from source and load it unpacked:

1. Install [Bun](https://bun.sh/) (version in `package.json` → `packageManager`) and Google Chrome.
2. Run:
   ```sh
   bun install --frozen-lockfile
   bun run build
   ```
3. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the `extension/` folder.
4. Reload the Azure Portal.

To update, pull the latest source, run `bun run build` again, and reload the extension.

## Privacy and permissions

- **Permission:** `storage` only. The content script runs only on `https://portal.azure.com/*`.
- **Storage:** registered directory names, labels and colors are saved in this Chrome profile with `chrome.storage.local`. They are not synced.
- **No outbound requests:** the extension collects no analytics and does not make background requests. Switching directories opens a page on Azure Portal at your request. It does not read cookies or authentication tokens, and it does not call Azure APIs.

## Development

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test          # builds, then runs unit tests and checks the release ZIP layout
bun run test:layout   # layout and behavior checks in headless Chrome (set CHROME to use another binary)
bun run package       # writes the Chrome Web Store ZIP to artifacts/
```

Source is strict TypeScript in `src/`. UI text is in `extension/_locales/{en,ja}/messages.json`. There are no runtime dependencies.

### Publishing a release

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

## License

[MIT](LICENSE)
