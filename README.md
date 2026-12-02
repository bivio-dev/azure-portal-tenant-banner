# Azure Portal Tenant Banner

**English** | [日本語](README.ja.md)

A Chrome extension that shows the current Azure Portal directory (tenant) in a banner above the Portal header, so you can tell at a glance which directory you are working in. It is a visual aid only: it does not block, restrict, or authorize anything in Azure.

## Features

- Shows the directory domain in the center of the banner, with the directory name next to it.
- Optionally give a directory a label and a color: six presets, any custom color (picker or `#RRGGBB`), or yellow-and-black stripes. Text stays readable on any color, and the label appears as a chip at the left end.
- **Register** / **Settings** edits the current directory. **Manage** lists every saved directory by domain, lets you edit one, or apply a color or pattern to several selected directories at once. Choosing a style only previews it until you apply.
- The interface is in English or Japanese, following Chrome's UI language. Other languages use English. Your labels and Portal names are shown as they are.
- Light and dark appearance follow your system setting. The banner keeps its own row, so it does not cover the Portal header.

## How it identifies the directory

- The domain is read only from the directory field in the Portal's account area, such as `Contoso (contoso.onmicrosoft.com)`.
- If the domain cannot be verified, the banner turns gray and shows **? Unverified**. It never reuses a previous color or label, and saving is disabled. This happens, for example, while the Portal loads, or when a narrow window hides the account text but keeps the account button.
- The extension never guesses a directory from the URL, your email address, or other hidden values.
- Pages without a visible Portal account control show no banner.
- If the directory changes while a panel is open, the panel locks until you reopen it. Before writing, the extension checks whether the selected entries still match what you saw.

## Limitations

- Works on `https://portal.azure.com/` only.
- It depends on the Portal's page structure, which Microsoft can change. If the directory cannot be verified, the banner shows the unverified state or is hidden when the account control is unavailable.
- Colors are per directory, not per subscription.

## Install

The extension is not published in the Chrome Web Store. Build it from source and load it unpacked:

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

## License

[MIT](LICENSE)
