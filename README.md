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
- **Storage:** labels and colors are saved in this Chrome profile with `chrome.storage.local`. They are not synced.
- **No outbound requests:** the extension makes no network requests and collects no analytics. It does not read cookies or authentication tokens, and it does not call Azure APIs.

## Development

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test          # builds, then runs unit tests and checks the release ZIP layout
bun run test:layout   # layout and behavior checks in headless Chrome (set CHROME to use another binary)
bun run package       # writes the Chrome Web Store ZIP to artifacts/
```

Source is strict TypeScript in `src/`. UI text is in `extension/_locales/{en,ja}/messages.json`. There are no runtime dependencies.

### Updating the Chrome Web Store

Maintainers can run **Build Chrome extension package** on the default branch with
`release_tag` set to the exact `vMAJOR.MINOR.PATCH` from `extension/manifest.json`.
Type checking, tests, the Chrome layout check, and ZIP artifact upload run
before the workflow creates the tag. The same run submits that ZIP to the
existing Chrome Web Store item, and Google publishes it after review.
Leave the input blank for a preview ZIP with no tag or Store submission.
An externally pushed release tag also submits, but only after the same checks
and only if it points to a commit on the default branch.

Before the first automated update, enable the [Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api)
in a Google Cloud project and obtain an OAuth client and offline refresh token
with the `https://www.googleapis.com/auth/chromewebstore` scope, authorized by a
publisher account that can publish this item. For an external OAuth app,
[Testing refresh tokens expire after seven days](https://developers.google.com/identity/protocols/oauth2#expiration);
configure a consent setup suitable for long-lived automation.
In GitHub Actions, add
`CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, and `CWS_REFRESH_TOKEN` as secrets in the
`chrome-web-store` environment, not the repository files. Restrict the
environment to the default branch and release tags, and use a tag ruleset to
limit creation to trusted release maintainers and prevent moving or deleting
release tags. If the ruleset blocks workflow-created tags, an authorized
maintainer can push the tag after successful checks instead; do not loosen
the rule. Do not edit the Store draft during a workflow submission.

A successful submission is not a published release until Google approves it.
If the Store job fails, check the Developer Dashboard before re-running the
failed job with the same artifact; do not create a replacement tag.

## License

[MIT](LICENSE)
