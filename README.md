<p align="center"><img src="extension/icons/icon128.png" width="72" height="72" alt=""></p>
<h1 align="center">Azure Portal Tenant Banner</h1>
<p align="center">See which Azure tenant you’re working in at a glance.</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli"><img src="https://img.shields.io/chrome-web-store/v/clmgfmijlpccnehlhniccegfoccafbli?label=Chrome%20Web%20Store&amp;logo=googlechrome" alt="Published Chrome Web Store version"></a>
  <a href="https://github.com/bivio-dev/azure-portal-tenant-banner/releases/latest"><img src="https://img.shields.io/github/v/release/bivio-dev/azure-portal-tenant-banner?label=GitHub%20Release&amp;logo=github" alt="Latest GitHub release"></a>
  <a href="https://github.com/bivio-dev/azure-portal-tenant-banner/actions/workflows/package.yml"><img src="https://img.shields.io/github/actions/workflow/status/bivio-dev/azure-portal-tenant-banner/package.yml?branch=main&amp;event=push&amp;label=Build" alt="CI status on main"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bivio-dev/azure-portal-tenant-banner?label=License" alt="MIT license"></a>
  <a href="https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli"><img src="https://img.shields.io/chrome-web-store/users/clmgfmijlpccnehlhniccegfoccafbli?label=Users" alt="Chrome Web Store users"></a>
  <a href="https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli"><img src="https://img.shields.io/chrome-web-store/rating/clmgfmijlpccnehlhniccegfoccafbli?label=Rating" alt="Chrome Web Store rating"></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ja.md">日本語</a>
</p>

![Contoso production with a yellow-and-black banner and Contoso test with a green banner](store-assets/en/01-tenant-switching.png)

## Features

- **Tell tenants apart.** See your current directory name and domain above the Azure Portal header. Give each tenant an alias and a preset color, a custom color, or yellow-and-black stripes.
- **Find and open a tenant.** Search your saved tenants by name, domain, or alias in **Manage**, then switch in the same tab or open the tenant in a new one. Select **Reorder** to change the list order by dragging a row's handle or with the arrow buttons; the order is saved in this browser and shared across its tabs.
- **Reuse your colors.** Saving a custom color adds it to your palette. Apply a color or pattern to multiple tenants at once, or remove a custom color from the palette without changing tenants that already use it.

<details>
<summary>See tenant search, switching, and the custom color palette</summary>

![The Manage panel filters saved tenants and offers same-tab and new-tab actions](store-assets/en/02-find-and-switch-tenants.png)

![The palette shows saved custom colors ready to reuse](store-assets/en/03-saved-custom-colors.png)

</details>

## Getting started

1. [Install the extension](https://chromewebstore.google.com/detail/clmgfmijlpccnehlhniccegfoccafbli) and open [Azure Portal](https://portal.azure.com/). Reload any Portal tabs you already had open.
2. Select **Register** or **Settings** in the banner to save an alias or color for the current tenant.
3. Use **Manage** to edit settings or open a saved tenant. In narrow windows these controls move into the three-dot menu.

## Scope and privacy

- Works on `portal.azure.com`. Colors are per tenant, not per subscription. The banner is a visual cue and does not restrict Azure operations.
- If the current tenant cannot be verified, the banner shows gray **Unverified** without reusing the previous tenant’s color or alias. Pages without a Portal account control show no banner.
- Settings stay in your Chrome profile. The extension does not sync settings, collect analytics, send data externally, read authentication tokens or cookies, or call Azure APIs. See the [privacy policy](PRIVACY.md).
- The UI follows Chrome’s language: Japanese when set to Japanese, English otherwise.

## Development and contributions

You’ll need [Bun](https://bun.sh/) (see `packageManager` in `package.json`) and Chrome.

```sh
bun install --frozen-lockfile
bun run build
bun run typecheck
bun run test
bun run test:layout
bun run package
```

To try a local build, turn on **Developer mode** at `chrome://extensions`, select **Load unpacked**, and choose the `extension/` folder. Packaging writes the distributable ZIP to `artifacts/`. Maintainers can find publishing instructions in the [release guide](docs/releasing.md).

[Bug reports and suggestions](https://github.com/bivio-dev/azure-portal-tenant-banner/issues) and [pull requests](https://github.com/bivio-dev/azure-portal-tenant-banner/pulls) are welcome.

## License

[MIT](LICENSE). This extension is independent and is not affiliated with Microsoft.
