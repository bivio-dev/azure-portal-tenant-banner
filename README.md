# Azure Portal Tenant Banner

**English** | [日本語](README.ja.md)

A Chrome extension that adds a banner above the Azure Portal header so you can tell which directory you are working in. It does not block or authorize any Azure operations.

## Status

The domain-first design is implemented locally. Yellow-and-black stripes are one of the presets, and settings open below the Register or Settings button, and Manage lists every saved directory. Account detection, directory switching, and header placement still need validation in the live Azure Portal.

## Development

- Git and Bun 1.4.4. See `packageManager` and `bun.lock`.
- Chrome Manifest V3. Content scripts run only on `https://portal.azure.com/*`. Preferences use `chrome.storage.local`. There are no runtime dependencies.
- The source in `src/` uses strict TypeScript. The only direct development dependencies are TypeScript and Chrome API type definitions. There is no bundler.

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test
```

`bun run test` builds the extension and runs tests with simulated account areas. To build without running tests, use `bun run build`.

## Try it locally

Run `bun run build` to emit JavaScript into `extension/`. In a dedicated Chrome profile signed in to Azure, open the Extensions page, choose **Load unpacked**, select `extension/`, and reload the Portal. Test the regular view, the moment immediately after switching directories, and a directory switch with settings open.

The current implementation reads only explicit English and Japanese directory or domain fields within supported account areas. If the domain cannot be verified, it does not guess or reuse the previous directory's color.

## Design preview

Open `design/index.html` in Chrome. No server or Azure sign-in is required.

## Expected behavior

- Show the directory name and domain above the standard Portal header. If configured, also show the custom label. Open settings from the right end of the banner.
- Use gray for unregistered directories. If the domain is unverified, show a gray unverified state without reusing any previous color, and disable registration. Hide the banner when no account area is detected.
- Configure a custom label, a color preset, a color picker, a hex value, or yellow-and-black stripes. Deleting an entry returns the banner to gray.
- Use **Manage** to edit a saved directory by domain or apply a color or pattern to several selected directories. A preview does not change saved labels or colors.
- If the directory changes while a panel is open, close and reopen it before saving or deleting. The extension also checks whether the selected entries still match their saved values before writing.
- Preferences stay in the Chrome profile. The extension does not sync or transmit them, read authentication tokens or cookies, or call Azure APIs. It does not restrict operations or distinguish subscriptions within a directory.

Live testing should first establish that the account area identifies the current domain reliably both during ordinary use and immediately after switching directories.

References: [Chrome content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) · [Chrome Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage)

## Skills for coding agents

Install `chrome-extensions` and `modern-web-guidance` from Google's [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance) in this project only. Codex and GitHub Copilot share the files in `.agents/skills/`; Claude Code uses project-local links. The skills are not needed to build or run the extension. Git tracks their source and content hashes in `skills-lock.json`, not the installed files.

Run the following from the project root without `--global`:

```sh
DISABLE_TELEMETRY=1 bunx skills add https://github.com/GoogleChrome/modern-web-guidance \
  --skill chrome-extensions --skill modern-web-guidance \
  --agent codex --agent claude-code --agent github-copilot --yes
DISABLE_TELEMETRY=1 bunx skills list
DISABLE_TELEMETRY=1 bunx skills update --project chrome-extensions modern-web-guidance --yes
```

If the CLI registry is unavailable and the CLI is cached, use `bunx --no-install skills`. Review changes to `skills-lock.json` after an update.

## Chrome Web Store ZIP

The `version` in `extension/manifest.json` is the source of truth. Use the SemVer `MAJOR.MINOR.PATCH` format: the first version is `0.0.1` and its Git tag is `v0.0.1`. Store builds do not accept prerelease suffixes. A tag that does not match the manifest version fails the build.

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test
bun run test:layout
RELEASE_TAG=v0.0.8 bun run package
```

The result is `artifacts/azure-portal-tenant-banner-v0.0.8.zip`. It contains `manifest.json`, `tenant.js`, `banner.js`, and `LICENSE` at the archive root. If the extension needs more files, update the allowlist in `scripts/package.ts`.

- **Validate:** Pull requests and pushes to `main` run type checks, tests, the Chrome layout check, and ZIP validation without creating a tag or uploading a ZIP.
- **Preview:** Run **Build Chrome extension package** manually with `release_tag` blank. Download the tested ZIP from **Artifacts**. No tag is created.
- **Release:** After checking the preview (including the live Portal for UI changes), set the intended version in the manifest and run the workflow on the default branch with the matching `release_tag`. It creates the tag on the exact tested commit only after all checks and the ZIP upload succeed. Existing tags are never moved. Do not push release tags by hand.

The workflow does not create a GitHub Release or submit or publish to the Chrome Web Store.

## License

[MIT](LICENSE). Only the year and copyright holder differ from the [SPDX MIT text](https://spdx.org/licenses/MIT.html).
