import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sources = await Promise.all(['tenant.js', 'banner.js'].map(name =>
  Bun.file(join(import.meta.dir, '..', 'extension', name)).text()));
const chrome = process.env.CHROME ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const profile = mkdtempSync(join(tmpdir(), 'tenant-banner-test-'));
const fixture = `<!doctype html><meta charset="utf-8">
<style>
  html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; }
  header { position: absolute; inset: 0 0 auto; height: 48px; background: #096; }
  main { position: fixed; inset: 48px 0 0; overflow: auto; }
</style>
<header><input type="search" aria-label="Search"><button>Account
<span class="fxs-avatarmenu-tenant">Test Directory (example.test)</span>
</button></header>
<main><div style="height:150vh">Portal content</div></main>
<script>
const attachShadow = HTMLElement.prototype.attachShadow;
HTMLElement.prototype.attachShadow = function(init) {
  const root = attachShadow.call(this,init);
  if (this.id === 'azure-tenant-banner-extension') window.fixtureBannerRoot = root;
  return root;
};
{
  const saved = {
    'azureTenantBanner:example.test':{name:'Staging',style:'stripe'},
    'azureTenantBanner:other.test':{name:'Other',style:'#2E7D32'}
  };
  window.fixtureWrites = [];
  const listeners = [];
  // Simulates entries saved from another tab (fires storage.onChanged like Chrome).
  window.fixtureSave = values => { Object.assign(saved, values);
    listeners.forEach(fn => fn(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, {newValue:v}])), 'local')); };
  const chrome = {storage:{onChanged:{addListener(fn){ listeners.push(fn); }},local:{
    get:async keys => keys == null ? {...saved} : Object.fromEntries([keys].flat().filter(k => k in saved).map(k => [k, saved[k]])),
    set:async values => { window.fixtureWrites.push(Object.keys(values)); Object.assign(saved, values); }
  }}};
  const location = {origin:'https://portal.azure.com', href:'https://portal.azure.com/'};
  ${sources.join('\n')}
}
</script>`;
const page = `<!doctype html><iframe style="width:900px;height:650px;border:0"></iframe>
<output id="result">pending</output><script>
const frame = document.querySelector('iframe'), result = document.querySelector('output');
const tick = () => new Promise(resolve => setTimeout(resolve, 60));
function check(ok, label) { if (!ok) throw new Error(label); }
frame.onload = async () => {
  try {
    const doc = frame.contentDocument;
    const host = doc.getElementById('azure-tenant-banner-extension');
    const header = doc.querySelector('header'), main = doc.querySelector('main');
    const search = header.querySelector('input'), account = header.querySelector('button');
    const tenant = account.querySelector('span');
    let opened = 0; account.addEventListener('click', () => opened++);
    check(host?.parentElement === doc.documentElement, 'banner is not at the root');
    function geometry(label) {
      const bar = host.getBoundingClientRect(), h = header.getBoundingClientRect(), m = main.getBoundingClientRect();
      check(bar.height >= 40 && Math.abs(h.top - bar.bottom) < 1, label + ': banner/header overlap or gap (banner=' + bar.width + 'x' + bar.height + ', bottom=' + bar.bottom + ', header top=' + h.top + ')');
      check(h.bottom <= m.top + 0.5 && Math.abs(m.bottom - frame.clientHeight) < 1, label + ': header/content overlap or lost height (header bottom=' + h.bottom + ', content=' + m.top + ' to ' + m.bottom + ')');
      for (const el of [search, account]) {
        const r = el.getBoundingClientRect(), hit = doc.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        check(el.contains(hit), label + ': native control is covered');
      }
      search.focus(); check(doc.activeElement === search, label + ': search is not focusable');
      doc.elementFromPoint(account.getBoundingClientRect().x+5,account.getBoundingClientRect().y+5).click();
    }
    await tick(); geometry('absolute');
    header.style.position = 'fixed'; await tick(); geometry('fixed');
    main.scrollTop = 240; await tick();
    check(main.scrollTop > 0, 'Portal scroller did not scroll'); geometry('scroll');
    const root = frame.contentWindow.fixtureBannerRoot, win = frame.contentWindow, rect = el => el.getBoundingClientRect();
    const bar = root.querySelector('.bar'), start = root.querySelector('.start'), center = root.querySelector('.center');
    const control = root.querySelector('.control'), readout = root.querySelector('.readout'), alias = root.querySelector('.alias');
    check(root.querySelector('.badge').hidden, 'a registered tenant must not show a permanent badge');
    check(win.getComputedStyle(root.querySelector('.icon-plus')).display === 'none' &&
      win.getComputedStyle(root.querySelector('.icon-settings')).display !== 'none', 'a registered tenant shows only the settings icon');
    const offset = (rect(readout).left + rect(readout).right) / 2 - (rect(bar).left + rect(bar).width / 2);
    check(Math.abs(offset) < 2, 'domain must be centered in the banner (offset=' + offset + ')');
    check(start.contains(alias) && rect(alias).left - rect(bar).left < 16 && rect(alias).right <= rect(readout).left,
      'alias chip must sit at the left edge, before the domain');
    const readoutStyle = win.getComputedStyle(readout), aliasStyle = win.getComputedStyle(alias);
    check(readoutStyle.borderTopStyle === 'none' && readoutStyle.boxShadow === 'none' && readoutStyle.backgroundColor === 'rgb(250, 204, 21)',
      'striped domain keeps a borderless yellow background');
    check(aliasStyle.backgroundColor === 'rgb(250, 204, 21)' && aliasStyle.color === 'rgb(17, 17, 17)' &&
      aliasStyle.boxShadow.includes('inset') && aliasStyle.paddingLeft === '10px',
      'striped alias chip keeps the same outlined chip form as other colors, black on yellow');
    const lead = root.querySelector('.lead');
    check(win.getComputedStyle(lead).display !== 'none' && readout.contains(lead), 'building icon stays beside the domain on stripes');

    const admin = root.querySelector('.admin'), adminPanel = root.querySelector('.admin-panel');
    const list = root.querySelector('.tenant-list'), target = root.querySelector('.editor-target');
    const size = async (w, h) => { frame.style.width = w + 'px'; frame.style.height = h + 'px'; await tick(); };
    const openAdmin = async () => { if (!adminPanel.hidden) root.querySelector('.admin-close').click(); admin.click(); await tick(); };
    // Few rows: card is content height; many rows: card reaches 8px above the bottom and only the list scrolls.
    function adminGeometry(label, many) {
      const card = rect(adminPanel), bottom = win.innerHeight - 8;
      check(!adminPanel.hidden && card.top >= rect(admin).bottom && card.left >= 0 && card.right <= win.innerWidth + 0.5,
        label + ': manager must open under its button inside the viewport');
      if (many) check(Math.abs(card.bottom - bottom) <= 1 && list.scrollHeight > list.clientHeight + 1,
        label + ': many tenants must fill to the viewport bottom and scroll the list (card bottom=' + card.bottom + ')');
      else check(card.bottom < bottom - 1 && list.scrollHeight <= list.clientHeight + 1,
        label + ': few tenants must use their content height (card bottom=' + card.bottom + ')');
      check(adminPanel.scrollHeight <= adminPanel.clientHeight + 1, label + ': only the list may scroll');
      for (const sel of ['.admin-panel .head', '.admin-save', '.admin-close']) {
        const r = rect(root.querySelector(sel));
        check(r.height > 0 && r.top >= card.top - 0.5 && r.bottom <= card.bottom + 0.5, label + ': ' + sel + ' must stay visible');
      }
    }
    for (const scheme of ['light', 'dark']) {
      host.style.colorScheme = scheme; await openAdmin();
      check(win.getComputedStyle(adminPanel).backgroundColor === (scheme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(41, 41, 41)'),
        scheme + ': manager surface must follow the color scheme');
      adminGeometry('wide few ' + scheme, false);
    }
    host.style.colorScheme = ''; root.querySelector('.admin-close').click();
    frame.style.width = '330px'; frame.style.height = '430px';
    await tick(); geometry('resize'); check(opened === 4, 'account menu did not receive clicks');
    check(rect(start).right <= rect(center).left + 0.5 && rect(center).right <= rect(control).left + 0.5,
      'narrow banner parts must not overlap');
    check(win.getComputedStyle(root.querySelector('.readout code')).textOverflow === 'ellipsis', 'narrow domain must be able to ellipsize');
    const manage = root.querySelector('.manage');
    const panel = root.querySelector('.popover'), swatch = root.querySelector('.presets .swatch.stripe');
    const bandPattern = frame.contentWindow.getComputedStyle(bar).backgroundImage;
    const swatchPattern = frame.contentWindow.getComputedStyle(swatch).backgroundImage;
    check(bandPattern === swatchPattern && bandPattern.includes('12px') && bandPattern.includes('24px'),
      'banner and swatch must have the same 12px yellow/black stripes');
    manage.click();
    const box = panel.getBoundingClientRect();
    check(!panel.hidden && box.top >= manage.getBoundingClientRect().bottom && box.left >= 0 && box.right <= frame.clientWidth,
      'settings panel must open under its button and fit the narrow viewport');
    root.querySelector('.close').click();
    admin.click();
    const adminBox = adminPanel.getBoundingClientRect();
    check(!adminPanel.hidden && adminBox.top >= admin.getBoundingClientRect().bottom && adminBox.left >= 0 && adminBox.right <= frame.clientWidth,
      'manager panel must open under its button and fit the narrow viewport');
    const domains = [...root.querySelectorAll('.row-domain')];
    check(domains.map(el => el.textContent).join() === 'example.test,other.test' && domains.every(el => el.scrollWidth <= el.clientWidth),
      'manager must list every saved domain without truncation');
    root.querySelectorAll('.row-check')[1].click();
    root.querySelector('.admin-presets .swatch[aria-label="青"]').click();
    root.querySelector('.admin-save').click(); await tick();
    check(JSON.stringify(win.fixtureWrites) === '[["azureTenantBanner:other.test"]]', 'bulk apply must write only the selected tenant');
    root.querySelector('.admin-close').click();

    await size(330, 720);
    for (const scheme of ['light', 'dark']) { host.style.colorScheme = scheme; await openAdmin(); adminGeometry('narrow few ' + scheme, false); }
    win.fixtureSave(Object.fromEntries(Array.from({length:40}, (_, i) =>
      ['azureTenantBanner:tenant-' + String(i).padStart(2, '0') + '.example.test', {name:'Tenant ' + i, style:i % 2 ? '#6A1B9A' : 'stripe'}])));
    await tick();
    for (const [w, h] of [[900, 650], [900, 1000], [330, 720]]) {
      await size(w, h);
      for (const scheme of ['light', 'dark']) { host.style.colorScheme = scheme; await openAdmin(); adminGeometry(w + 'x' + h + ' many ' + scheme, true); }
    }
    // A long bulk target list must not push the tenant list away.
    for (const box of root.querySelectorAll('.row-check')) box.click();
    root.querySelector('.admin-presets .swatch[aria-label="青"]').click(); await tick();
    check(target.scrollHeight > target.clientHeight && rect(target).height < 70 && list.clientHeight >= 100,
      'a long selection must scroll inside its own lines (target=' + rect(target).height + ', list=' + list.clientHeight + ')');
    adminGeometry('long selection', true);
    check(win.fixtureWrites.length === 1, 'previewing a bulk style must not save');
    // Extremely short viewport: the whole card scrolls so the actions stay reachable.
    await size(330, 260);
    check(adminPanel.scrollHeight > adminPanel.clientHeight && rect(adminPanel).bottom <= win.innerHeight - 7 && list.clientHeight >= 100,
      'short viewport must fall back to scrolling the whole manager');
    root.querySelector('.admin-close').scrollIntoView({block:'nearest'}); await tick();
    const closeBox = rect(root.querySelector('.admin-close'));
    check(closeBox.bottom <= rect(adminPanel).bottom + 0.5 && closeBox.top >= rect(adminPanel).top - 0.5, 'close must be reachable by scrolling');
    host.style.colorScheme = ''; root.querySelector('.admin-close').click();
    tenant.hidden = true; await tick();
    check(!host.isConnected && header.getBoundingClientRect().top === 0 &&
      main.getBoundingClientRect().top === 48, 'layout was not restored');
    result.textContent = 'PASS';
  } catch (error) { result.textContent = error.message; }
};
frame.srcdoc = ${JSON.stringify(fixture).replace(/<\/script/gi, '<\\/script')};
</script>`;

try {
  const test = Bun.spawnSync([chrome,'--headless','--disable-background-networking',
    '--no-first-run','--disable-default-apps','--no-default-browser-check',
    '--user-data-dir=' + profile,'--virtual-time-budget=8000','--dump-dom',
    'data:text/html;charset=utf-8;base64,' + Buffer.from(page).toString('base64')]);
  const result = test.stdout.toString().match(/<output id="result">([^<]*)<\/output>/)?.[1];
  if (test.exitCode !== 0 || result !== 'PASS') throw new Error(result ?? ('Chrome exited ' + test.exitCode + ' (' + test.signalCode + '): ' + test.stderr.toString().slice(-1500)));
  console.log('Chrome layout: absolute/fixed header, scroll, resize, controls and cleanup passed.');
} finally {
  rmSync(profile,{recursive:true,force:true});
}
