import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sources = await Promise.all(['tenant.js', 'banner.js'].map(name =>
  Bun.file(join(import.meta.dir, '..', 'extension', name)).text()));
const chrome = process.env.CHROME ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const locales = Object.fromEntries(await Promise.all(['en', 'ja'].map(async lang =>
  [lang, await Bun.file(join(import.meta.dir, '..', 'extension', '_locales', lang, 'messages.json')).json()])));
// responsive: like the reported Portal behavior, account text is display:none below 768px while the
// account button stays. The sheet starts disabled for the main run and is toggled via sheet.disabled,
// which is not a DOM mutation, so only the resize listener can notice it.
const fixture = (lang: string, responsive: boolean) => `<!doctype html><meta charset="utf-8">
<style>
  html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; }
  header { position: absolute; inset: 0 0 auto; height: 48px; background: #096; }
  main { position: fixed; inset: 48px 0 0; overflow: auto; }
</style>
<style id="responsive">@media (max-width: 767px) { .fxs-avatarmenu-tenant, .fxs-avatarmenu-username { display: none; } }</style>
<header><input type="search" aria-label="Search"><button aria-label="Account: user@leaked.example.com">Account
<span class="fxs-avatarmenu-username">user@leaked.example.com</span>
<span class="fxs-avatarmenu-tenant">Test Directory (example.test)</span>
</button></header>
<main><div style="height:150vh">Portal content</div></main>
<script>
document.getElementById('responsive').sheet.disabled = ${!responsive};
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
  const messages = ${JSON.stringify(locales[lang])}, fallback = ${JSON.stringify(locales.en)};
  const getMessage = (name, subs = []) => { const e = messages[name] ?? fallback[name]; if (!e) return '';
    return e.message.replace(/\\$(\\w+)\\$/g, (m, k) => e.placeholders?.[k.toLowerCase()]?.content ?? m)
      .replace(/\\$(\\d)/g, (_, i) => [subs].flat()[i - 1] ?? ''); };
  window.fixtureT = getMessage;
  const chrome = {i18n:{getMessage, getUILanguage:() => '${lang}'}, storage:{onChanged:{addListener(fn){ listeners.push(fn); }},local:{
    get:async keys => keys == null ? {...saved} : Object.fromEntries([keys].flat().filter(k => k in saved).map(k => [k, saved[k]])),
    set:async values => { window.fixtureWrites.push(Object.keys(values)); Object.assign(saved, values); }
  }}};
  const location = {origin:'https://portal.azure.com', href:'https://portal.azure.com/'};
  ${sources.join('\n')}
}
</script>`;
const page = (lang: string) => `<!doctype html><iframe style="width:900px;height:650px;border:0"></iframe>
<output id="result">pending</output><script>
const frame = document.querySelector('iframe'), result = document.querySelector('output');
const tick = () => new Promise(resolve => setTimeout(resolve, 60));
function check(ok, label) { if (!ok) throw new Error(label); }
// The resize re-check runs after the resize event; poll briefly instead of assuming one tick.
// Resize events are delivered with a rendered frame, so wait for frames too (headless virtual time).
const frameTick = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
async function until(ok, label) { for (let i = 0; i < 20 && !ok(); i++) { await tick(); await frameTick(); } check(ok(), label); }
frame.onload = async () => {
  try {
    const doc = frame.contentDocument;
    const host = doc.getElementById('azure-tenant-banner-extension');
    const header = doc.querySelector('header'), main = doc.querySelector('main');
    const search = header.querySelector('input'), account = header.querySelector('button');
    const tenant = account.querySelector('.fxs-avatarmenu-tenant');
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
    root.querySelector('.admin-presets .swatch[data-style="#1565C0"]').click();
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
    root.querySelector('.admin-presets .swatch[data-style="#1565C0"]').click(); await tick();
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

    // Responsive Portal: wide -> narrow -> wide with resize only (no DOM mutation).
    const t = win.fixtureT, badge = root.querySelector('.badge'), manage2 = root.querySelector('.manage'), save = root.querySelector('.save');
    const verified = () => bar.classList.contains('stripe') && !alias.hidden && alias.textContent === 'Staging' &&
      badge.hidden && !manage2.disabled && !admin.disabled;
    const unverified = () => host.isConnected && !badge.hidden && badge.textContent === t('unverified') &&
      !bar.classList.contains('stripe') && bar.style.backgroundColor === '' && alias.hidden &&
      root.querySelector('.readout code').textContent === t('domainUnknown') && manage2.disabled && admin.disabled;
    await size(900, 650); doc.getElementById('responsive').sheet.disabled = false;
    await until(verified, 'wide responsive page must show the verified banner');
    manage2.click(); check(!save.disabled, 'settings must be usable while verified');
    await size(330, 430);
    await until(() => unverified() && save.disabled, 'narrow: visible account button keeps a gray unverified banner without old label/color, locked');
    await size(900, 650);
    await until(verified, 'wide again: verified banner returns');
    check(save.disabled, 'a panel opened before narrowing stays locked until reopened');
    root.querySelector('.close').click(); manage2.click();
    check(!save.disabled, 'a reopened panel works'); root.querySelector('.close').click();
    // Re-display: no account control means no banner; it returns with the control.
    await size(330, 430);
    account.hidden = true; await tick();
    check(!host.isConnected && header.getBoundingClientRect().top === 0 && main.getBoundingClientRect().top === 48,
      'without an account control the banner and reserved layout must go away');
    account.hidden = false;
    await until(unverified, 'banner returns (unverified) with the narrow account control'); geometry('re-shown narrow');
    await size(900, 650); await until(verified, 're-shown banner verifies when wide');
    tenant.hidden = true;
    await until(unverified, 'hidden directory text inside a visible account button stays unverified');
    account.hidden = true; await tick();
    check(!host.isConnected && header.getBoundingClientRect().top === 0 &&
      main.getBoundingClientRect().top === 48, 'layout was not restored');

    // First load already narrow.
    const narrow = document.createElement('iframe');
    narrow.style.cssText = 'width:330px;height:430px;border:0'; document.body.append(narrow);
    await new Promise(resolve => { narrow.onload = resolve; narrow.srcdoc = NARROW; }); await tick();
    const nroot = narrow.contentWindow.fixtureBannerRoot, nbadge = nroot.querySelector('.badge'), nbar = nroot.querySelector('.bar');
    check(narrow.contentDocument.getElementById('azure-tenant-banner-extension')?.isConnected && !nbadge.hidden &&
      nbadge.textContent === t('unverified') && !nbar.classList.contains('stripe') && nroot.querySelector('.manage').disabled,
      'initial narrow load must show an unverified banner');
    narrow.style.width = '900px';
    await until(() => nbar.classList.contains('stripe') && nbadge.hidden && nroot.querySelector('.alias').textContent === 'Staging',
      'initial narrow load must verify after widening');
    result.textContent = 'PASS';
  } catch (error) { result.textContent = error.message; }
};
const NARROW = ${JSON.stringify(fixture(lang, true)).replace(/<\/script/gi, '<\\/script')};
frame.srcdoc = ${JSON.stringify(fixture(lang, false)).replace(/<\/script/gi, '<\\/script')};
</script>`;

// Real-time headless Chrome driven over its DevTools protocol: unlike --dump-dom with a virtual-time
// budget, frames are rendered, so genuine window resize events reach the page.
async function run(html: string) {
  const profile = mkdtempSync(join(tmpdir(), 'tenant-banner-test-'));
  const browser = Bun.spawn([chrome, '--headless', '--disable-background-networking', '--no-first-run',
    '--disable-default-apps', '--no-default-browser-check', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank'], { stdout: 'ignore', stderr: 'ignore' });
  try {
    // Chrome writes the chosen port to this file once the DevTools server is listening.
    let port = '';
    for (let i = 0; i < 100 && !port; i++) {
      await Bun.sleep(100);
      try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); } catch {}
    }
    if (!port) throw new Error('Chrome DevTools port did not open');
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as {type:string; webSocketDebuggerUrl:string}[];
    const socket = new WebSocket(targets.find(target => target.type === 'page')!.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let id = 0;
    const call = (method: string, params: object) => new Promise<any>(resolve => {
      const mine = ++id;
      socket.addEventListener('message', function reply(event) {
        const message = JSON.parse(String(event.data));
        if (message.id === mine) { socket.removeEventListener('message', reply); resolve(message.result); }
      });
      socket.send(JSON.stringify({ id: mine, method, params }));
    });
    await call('Page.navigate', { url: 'data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64') });
    let result = 'pending';
    for (let i = 0; i < 600 && result === 'pending'; i++) {
      await Bun.sleep(100);
      const value = await call('Runtime.evaluate', { expression: "document.querySelector('#result')?.textContent ?? 'pending'", returnByValue: true });
      result = value?.result?.value ?? 'pending';
    }
    socket.close();
    return result;
  } finally {
    browser.kill(); await browser.exited;
    rmSync(profile, { recursive: true, force: true });
  }
}

for (const lang of ['ja', 'en']) {
  const result = await run(page(lang));
  if (result !== 'PASS') throw new Error(lang + ': ' + result);
  console.log('Chrome layout (' + lang + '): header, scroll, resize, responsive account, panels and cleanup passed.');
}
