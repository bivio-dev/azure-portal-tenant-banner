import { join } from 'node:path';
import { DevToolsConnectionError, readDevToolsTargets, withDevToolsRetry, startLayoutChrome } from './start-layout-chrome';
import { waitForLayoutResult } from './wait-for-layout-result';

const sources = await Promise.all(['tenant.js', 'fallback-messages.js', 'banner.js'].map(name =>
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
<span class="fxs-avatarmenu-tenant">Test Directory (Production) (example.test)</span>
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
    set:async values => { const prefs = Object.keys(values).filter(key => key.startsWith('azureTenantBanner:')); if (prefs.length) window.fixtureWrites.push(prefs); window.fixtureSave(values); },
    remove:async keys => { const changes = {};
      for (const key of [keys].flat()) { delete saved[key]; changes[key] = {}; }
      listeners.forEach(fn => fn(changes, 'local')); }
  }}};
  const location = {origin:'https://portal.azure.com', href:'https://portal.azure.com/#home'};
  window.fixtureRoute = hash => { location.href = location.origin + '/' + hash; window.dispatchEvent(new HashChangeEvent('hashchange')); };
  ${sources.join('\n')}
}
</script>`;
const page = (lang: string) => `<!doctype html><iframe style="width:900px;height:650px;border:0"></iframe>
<output id="result" data-status="pending"></output><script>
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
      check(!adminPanel.hidden && card.top >= rect(rect(admin).height ? admin : root.querySelector('.more')).bottom && card.left >= 0 && card.right <= win.innerWidth + 0.5,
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
    check(!panel.hidden && box.top >= root.querySelector('.more').getBoundingClientRect().bottom && box.left >= 0 && box.right <= frame.clientWidth,
      'settings panel must open under its button and fit the narrow viewport');
    root.querySelector('.close').click();
    admin.click();
    const adminBox = adminPanel.getBoundingClientRect();
    check(!adminPanel.hidden && adminBox.top >= root.querySelector('.more').getBoundingClientRect().bottom && adminBox.left >= 0 && adminBox.right <= frame.clientWidth,
      'manager panel must open under its button and fit the narrow viewport');
    const domains = [...root.querySelectorAll('.row-domain')];
    check(domains.map(el => el.textContent).join() === 'example.test,other.test' && domains.every(el => el.scrollWidth <= el.clientWidth),
      'manager must list every saved domain without truncation');
    const searchTenants = root.querySelector('.tenant-search'), tenantRows = root.querySelectorAll('.tenant-row');
    searchTenants.value = 'other'; searchTenants.dispatchEvent(new Event('input'));
    check(tenantRows[0].hidden && !tenantRows[1].hidden && tenantRows[1].querySelector('.row-switch').getClientRects().length > 0 &&
      tenantRows[1].querySelector('.row-new-tab').getBoundingClientRect().left >= tenantRows[1].querySelector('.row-switch').getBoundingClientRect().right,
      'manager search filters the list while keeping the two row actions visible');
    searchTenants.value = ''; searchTenants.dispatchEvent(new Event('input'));
    // Narrow reorder mode: rows swap their actions for a drag handle and two arrows, and keyboard focus follows the moved row.
    const reorder = root.querySelector('.reorder'), otherRow = tenantRows[1], firstRow = tenantRows[0];
    const visibleButtons = row => [...row.querySelectorAll('button')].filter(el => el.getClientRects().length > 0).map(el => el.className).join();
    const order = () => [...root.querySelectorAll('.row-domain')].map(el => el.textContent).join();
    check(!firstRow.querySelector('.row-grip').getClientRects().length, 'the drag handle exists only in reorder mode');
    const normalListTop = rect(list).top;
    const modeProblems = [];
    reorder.click();
    if (Math.abs(rect(list).top - normalListTop) > 0.5) modeProblems.push('entering reorder moves the list');
    searchTenants.focus();
    if (!searchTenants.disabled || root.activeElement === searchTenants) modeProblems.push('search is not disabled and unfocusable during reorder');
    const searchBox = rect(searchTenants);
    const hitSearch = () => root.elementFromPoint(searchBox.left + searchBox.width / 2, searchBox.top + searchBox.height / 2);
    const disabledSearchStyle = win.getComputedStyle(searchTenants);
    if (hitSearch() !== searchTenants.parentElement || win.getComputedStyle(hitSearch()).cursor !== 'not-allowed')
      modeProblems.push('a pointer over disabled search should hit its non-editable container');
    if (disabledSearchStyle.caretColor !== 'rgba(0, 0, 0, 0)') modeProblems.push('disabled search can paint a caret');
    reorder.click();
    if (Math.abs(rect(list).top - normalListTop) > 0.5) modeProblems.push('leaving reorder moves the list');
    searchTenants.focus();
    if (searchTenants.disabled || root.activeElement !== searchTenants) modeProblems.push('search is not restored after reorder');
    if (hitSearch() !== searchTenants) modeProblems.push('pointer interaction is not restored after reorder');
    check(!modeProblems.length, modeProblems.join('; '));
    searchTenants.value = 'other'; searchTenants.dispatchEvent(new Event('input'));
    check(tenantRows[0].hidden && !tenantRows[1].hidden, 'search filters again after leaving reorder');
    searchTenants.value = ''; searchTenants.dispatchEvent(new Event('input'));
    reorder.click();
    check(reorder.getAttribute('aria-pressed') === 'true' && rect(reorder).right <= rect(adminPanel).right &&
      [...tenantRows].every(row => visibleButtons(row) === 'row-up,row-down' && row.scrollWidth <= row.clientWidth &&
        rect(row.querySelector('.row-grip')).width > 0 && rect(row.querySelector('.row-grip')).right <= rect(row.querySelector('.row-main')).left &&
        rect(row.querySelector('.row-down')).right <= rect(row).right),
      'narrow reorder rows show the grip, the label and the two arrows without overflow');
    const reorderListTop = rect(list).top;
    otherRow.querySelector('.row-up').focus(); otherRow.querySelector('.row-up').click();
    await until(() => order() === 'other.test,example.test' && root.activeElement === otherRow.querySelector('.row-down'),
      'moving a row to the top keeps keyboard focus on its enabled arrow');
    check(Math.abs(rect(list).top - reorderListTop) <= 0.5, 'the move announcement does not move the list');
    otherRow.querySelector('.row-down').click();
    await until(() => order() === 'example.test,other.test' && root.activeElement === otherRow.querySelector('.row-up'),
      'moving the row back to the bottom keeps focus on the row');
    // Focus follows arrows while moving around the list. Start the pointer scenario at a known
    // scroll position so synthetic coordinates describe rows that an actual user can see.
    adminPanel.scrollTop = 0;
    list.scrollTop = 0;
    await tick();
    // Pointer drag on the same 330px rows: insertion line, cancel without saving, then drops in both directions.
    const pointer = (row, type, y) => { const grip = row.querySelector('.row-grip'), box = rect(grip);
      grip.dispatchEvent(new PointerEvent(type, {bubbles:true, composed:true, button:0, pointerId:1, isPrimary:true,
        clientX:box.x + box.width / 2, clientY:y ?? box.y + box.height / 2})); };
    pointer(otherRow, 'pointerdown'); pointer(otherRow, 'pointermove', rect(firstRow).top + 3);
    check(otherRow.classList.contains('dragging') && firstRow.classList.contains('drop-before'),
      'dragging shows the insertion line (scroll=' + list.scrollTop + ', target=' + rect(firstRow).top +
      ', list=' + rect(list).top + '–' + rect(list).bottom + ', grip=' + rect(otherRow.querySelector('.row-grip')).left + ')');
    pointer(otherRow, 'pointercancel'); await tick();
    check(!firstRow.classList.contains('drop-before') && order() === 'example.test,other.test', 'a cancelled drag saves nothing');
    pointer(otherRow, 'pointerdown'); pointer(otherRow, 'pointermove', rect(firstRow).top + 3); pointer(otherRow, 'pointerup', rect(firstRow).top + 3);
    await until(() => order() === 'other.test,example.test', 'dropping above the first row moves it to the top');
    // The localized move announcement can wrap and shorten the visible list.
    // Scroll the destination into view as a real pointer user would before dropping.
    firstRow.scrollIntoView({block:'nearest'}); await tick();
    const end = Math.min(rect(firstRow).bottom, rect(list).bottom) - 3;
    check(end > rect(firstRow).top + rect(firstRow).height / 2,
      'the lower half of the last row is visible after scrolling');
    pointer(otherRow, 'pointerdown'); pointer(otherRow, 'pointermove', end);
    check(firstRow.classList.contains('drop-after'), 'the line can mark the end of the list');
    pointer(otherRow, 'pointerup', end);
    await until(() => order() === 'example.test,other.test', 'dropping below the last row moves it to the end');
    // Use trusted Chrome mouse input as well as synthetic cancel/edge checks above.
    // Keep the narrow width; give both rows room to be visible at once after the localized status wraps.
    await size(330, 620);
    adminPanel.scrollTop = 0;
    list.scrollTop = 0;
    await tick();
    const grip = otherRow.querySelector('.row-grip');
    let captured = false;
    grip.addEventListener('pointermove', event => {
      if (event.isTrusted && grip.hasPointerCapture(event.pointerId)) captured = true;
    });
    const outer = rect(frame), from = rect(grip), destination = rect(firstRow);
    const startX = from.left + from.width / 2, startY = from.top + from.height / 2;
    check(grip.contains(root.elementFromPoint(startX, startY)), 'the real pointer can hit the drag handle');
    window.trustedDrag = {
      x: outer.left + from.left + from.width / 2,
      from: outer.top + from.top + from.height / 2,
      to: outer.top + Math.max(rect(list).top + 2, destination.top + 3)
    };
    await until(() => order() === 'other.test,example.test',
      'native Chrome drag saves the intended order (start=' + startX + ',' + startY + ', end=' + window.trustedDrag.to + ')');
    check(captured, 'native Chrome pointer capture continues outside the grip');
    otherRow.querySelector('.row-down').click();
    await until(() => order() === 'example.test,other.test', 'restore the original order after native input');
    check(win.fixtureWrites.length === 0, 'reordering must not write tenant settings');
    reorder.click();
    check(visibleButtons(otherRow) === 'row-edit,row-switch,row-new-tab', 'leaving reorder mode restores the row actions');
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

    // Responsive Portal (reported from real Azure): below 768px the account text is display:none but stays in the DOM
    // inside the visible account button, and its text still changes when switching directories.
    const t = win.fixtureT, badge = root.querySelector('.badge'), manage2 = root.querySelector('.manage'), save = root.querySelector('.save');
    const more = root.querySelector('.more'), menu = root.querySelector('.more-menu');
    const moreManage = root.querySelector('.more-manage'), moreAdmin = root.querySelector('.more-admin');
    const shown = el => el.getClientRects().length > 0, code = () => root.querySelector('.readout code').textContent;
    const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', {key:k, bubbles:true, composed:true}));
    const verified = () => host.isConnected && bar.classList.contains('stripe') && !alias.hidden && alias.textContent === 'Staging' &&
      code() === 'example.test' && badge.hidden && !manage2.disabled && !admin.disabled && !more.disabled;
    const unverified = () => host.isConnected && !badge.hidden && badge.textContent === t('unverified') &&
      !bar.classList.contains('stripe') && bar.style.backgroundColor === '' && alias.hidden &&
      code() === t('domainUnknown') && manage2.disabled && admin.disabled && more.disabled;
    const writes = win.fixtureWrites.length;
    await size(900, 650); doc.getElementById('responsive').sheet.disabled = false;
    await until(verified, 'wide responsive page must show the verified banner');
    check(shown(manage2) && shown(admin) && !shown(more), 'wide layout keeps the individual buttons');
    manage2.click(); check(!save.disabled, 'settings must be usable while verified');
    await size(330, 430);
    await until(() => !shown(tenant) && verified(), 'narrow CSS-only hide must keep the verified directory');
    check(!root.querySelector('.popover').hidden && !save.disabled, 'a CSS-only hide keeps the same directory and its open panel');
    for (const route of ['#allservices/category/All', '#@example.test/resource/subscriptions/example/overview',
      '#allservices/category/All', '#@example.test/view/SomeExtension', '#home']) {
      win.fixtureRoute(route);
      check(verified() && !save.disabled, 'same tenant keeps its banner and editor across ' + route);
    }
    win.fixtureRoute('#@example.test/resource/subscriptions/example/overview');
    tenant.firstChild.data = 'Loading…';
    win.fixtureRoute('#allservices/category/All');
    check(unverified(), 'navigation must not show cached tenant evidence when account text is unavailable');
    tenant.firstChild.data = 'Test Directory (example.test)';
    await until(verified, 'navigation recovers from a temporary account gap without reloading');
    check(save.disabled, 'the previous editor stays locked after an account gap');
    root.querySelector('.close').click(); manage2.click();
    check(!save.disabled, 'a reopened editor can be used for the verified directory');
    win.fixtureRoute('#@other.test/resource/subscriptions/example/overview');
    check(unverified() && save.disabled, 'a conflicting tenant scope immediately hides the old directory');
    win.fixtureRoute('#allservices/category/All');
    check(unverified(), 'dropping the URL scope cannot reset a pending switch');
    // Switching while narrow: unidentifiable text turns gray at once, then the new value is shown.
    tenant.textContent = 'Loading…';
    await until(unverified, 'switching (unidentifiable) must be gray without the old color or label');
    check(save.disabled, 'the panel locks during the switch');
    tenant.textContent = 'Other Directory (other.test)';
    await until(() => code() === 'other.test' && alias.textContent === 'Other' && bar.style.backgroundColor !== '' && badge.hidden,
      'a new hidden value must update the banner');
    check(save.disabled, 'a panel opened for the previous directory stays locked');
    save.click(); root.querySelector('.remove').click(); await tick();
    check(win.fixtureWrites.length === writes, 'no save or delete from an outdated panel');
    root.querySelector('.close').click();
    tenant.textContent = 'Test Directory (example.test)'; await until(verified, 'back to the first directory');
    // Candidates that must never verify.
    const second = account.cloneNode(true); header.append(second);
    await until(unverified, 'two visible account buttons are ambiguous');
    second.remove(); await until(verified, 'single account button again');
    const switcher = doc.createElement('div'); switcher.setAttribute('role', 'menu');
    switcher.innerHTML = '<button role="menuitem"><span class="fxs-avatarmenu-tenant">Other Directory (other.test)</span></button>';
    header.append(switcher); await tick(); await tick();
    check(verified(), 'directory switcher entries are ignored'); switcher.remove();
    // A menu can become a non-menu (or vice versa) as Portal settles after a switch.
    const outgoing = account.cloneNode(true);
    const outgoingGroup = doc.createElement('div'); outgoingGroup.append(outgoing); header.append(outgoingGroup);
    tenant.textContent = 'Other Directory (other.test)';
    await until(unverified, 'a switch with two live account candidates must remain gray');
    outgoingGroup.setAttribute('role', 'menu');
    await until(() => code() === 'other.test' && badge.hidden && alias.textContent === 'Other',
      'a role-only change that excludes the previous tenant must recover without reload');
    outgoingGroup.remove();
    tenant.textContent = 'Test Directory (example.test)'; await until(verified, 'first directory restored');
    tenant.hidden = true; await until(unverified, 'an explicitly hidden directory field is not evidence');
    tenant.hidden = false; await until(verified, 'field restored');

    // Three-dot menu (narrow).
    check(shown(more) && !shown(manage2) && !shown(admin) && more.getAttribute('aria-label') === t('moreActions') &&
      more.getAttribute('aria-haspopup') === 'menu', 'narrow layout shows one labelled three-dot button');
    check(moreManage.textContent === t('settings') && moreAdmin.textContent === t('manage'), 'menu items mirror the actions');
    more.focus(); more.click();
    check(!menu.hidden && more.getAttribute('aria-expanded') === 'true' && root.activeElement === moreManage, 'menu opens with focus on its first item');
    key(moreManage, 'ArrowDown'); check(root.activeElement === moreAdmin, 'ArrowDown moves to the next item');
    key(moreAdmin, 'ArrowDown'); check(root.activeElement === moreManage, 'ArrowDown wraps');
    key(moreManage, 'Escape');
    check(menu.hidden && more.getAttribute('aria-expanded') === 'false' && root.activeElement === more, 'Escape closes the menu and returns focus');
    more.click(); moreManage.click();
    const popover = root.querySelector('.popover'), popBox = rect(popover);
    check(menu.hidden && !popover.hidden && root.activeElement === root.querySelector('.name') &&
      popBox.top >= rect(more).bottom && popBox.left >= 0 && popBox.right <= win.innerWidth + 0.5, 'Settings opens below the three-dot button');
    key(root.querySelector('.name'), 'Escape');
    check(popover.hidden && root.activeElement === more, 'closing Settings returns focus to the three-dot button');
    more.click(); moreAdmin.click();
    const card = rect(adminPanel);
    check(!adminPanel.hidden && root.activeElement === adminPanel && card.top >= rect(more).bottom &&
      card.left >= 0 && card.right <= win.innerWidth + 0.5, 'Manage opens below the three-dot button');
    key(adminPanel, 'Escape'); check(adminPanel.hidden && root.activeElement === more, 'closing Manage returns focus');
    more.click(); doc.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, composed:true}));
    check(menu.hidden, 'clicking outside closes the menu');
    more.click(); await size(900, 650);
    await until(() => menu.hidden && !shown(more) && shown(manage2) && root.activeElement === manage2,
      'widening closes the menu and moves focus to the visible button');
    await size(330, 430); more.click();
    tenant.textContent = 'Other Directory (other.test)';
    await until(() => code() === 'other.test' && menu.hidden && !more.disabled, 'switching to another directory closes an open menu');
    tenant.textContent = 'Test Directory (example.test)'; await until(verified, 'back again');
    more.click();
    tenant.textContent = 'Loading…';
    await until(() => unverified() && menu.hidden, 'an account change closes the menu and the gray state locks it');
    more.click(); check(menu.hidden, 'a locked three-dot button does not open');
    tenant.textContent = 'Test Directory (example.test)'; await until(verified, 'verified again');

    // Re-display: no account control means no banner; it returns with the control.
    account.hidden = true; await tick();
    check(!host.isConnected && header.getBoundingClientRect().top === 0 && main.getBoundingClientRect().top === 48,
      'without an account control the banner and reserved layout must go away');
    account.hidden = false;
    await until(verified, 'banner returns with the account control'); geometry('re-shown narrow');
    account.hidden = true; await tick();
    check(!host.isConnected && header.getBoundingClientRect().top === 0 &&
      main.getBoundingClientRect().top === 48, 'layout was not restored');

    // First load already narrow.
    const narrow = document.createElement('iframe');
    narrow.style.cssText = 'width:330px;height:430px;border:0'; document.body.append(narrow);
    await new Promise(resolve => { narrow.onload = resolve; narrow.srcdoc = NARROW; }); await tick();
    const nroot = narrow.contentWindow.fixtureBannerRoot, nbadge = nroot.querySelector('.badge'), nbar = nroot.querySelector('.bar');
    await until(() => narrow.contentDocument.getElementById('azure-tenant-banner-extension')?.isConnected && nbadge.hidden &&
      nbar.classList.contains('stripe') && nroot.querySelector('.alias').textContent === 'Staging' &&
      nroot.querySelector('.more').getClientRects().length > 0 && !nroot.querySelector('.more').disabled,
      'initial narrow load must verify from the CSS-hidden field and show the three-dot button');
    narrow.style.width = '900px';
    await until(() => nbar.classList.contains('stripe') && nbadge.hidden && nroot.querySelector('.manage').getClientRects().length > 0,
      'initial narrow load stays verified after widening');
    // Saving a custom color creates an accessible swatch; removing it doesn't change the active color.
    const nmanage = nroot.querySelector('.manage'), nsaved = nroot.querySelector('.saved-colors');
    nmanage.click();
    check(nsaved.hidden, 'an empty custom palette must not take space');
    const ncode = nroot.querySelector('.hex');
    ncode.value = '#123ABC'; ncode.dispatchEvent(new Event('input', {bubbles:true}));
    nroot.querySelector('.save').click();
    await until(() => !nbar.classList.contains('stripe') && nbar.style.backgroundColor !== '', 'custom assignment saved');
    const assigned = nbar.style.backgroundColor;
    nmanage.click();
    const nswatch = nsaved.querySelector('.swatch'), nremove = nsaved.querySelector('.palette-remove');
    check(!nsaved.hidden && nswatch.dataset.style === '#123ABC' && nswatch.getAttribute('aria-pressed') === 'true' &&
      nremove.getAttribute('aria-label') === narrow.contentWindow.fixtureT('removeSavedColor', ['#123ABC']),
      'the saved custom color and separate remove control must be accessible');
    nremove.focus();
    narrow.contentWindow.fixtureSave({'azureTenantBanner:palette:#456DEF':true});
    await until(() => nsaved.querySelectorAll('.palette-remove').length === 2, 'palette receives another tab’s color');
    const retainedRemove = nsaved.querySelector('.palette-remove');
    check(nroot.activeElement === retainedRemove, 'updating another swatch must preserve keyboard focus');
    retainedRemove.click();
    await until(() => nsaved.querySelectorAll('.palette-remove').length === 1, 'focused color was removed');
    check(nroot.activeElement === ncode, 'removing the focused color returns focus to the color code');
    nsaved.querySelector('.palette-remove').click();
    await until(() => nsaved.hidden, 'removing the last color hides the palette group');
    check(nbar.style.backgroundColor === assigned, 'removing a saved color preserves the tenant assignment');
    result.dataset.status = 'pass';
  } catch (error) {
    result.textContent = String(error?.stack || error?.message || error || 'unknown fixture failure');
    result.dataset.status = 'fail';
  }
};
const NARROW = ${JSON.stringify(fixture(lang, true)).replace(/<\/script/gi, '<\\/script')};
frame.srcdoc = ${JSON.stringify(fixture(lang, false)).replace(/<\/script/gi, '<\\/script')};
</script>`;

// Real-time headless Chrome driven over its DevTools protocol: unlike --dump-dom with a virtual-time
// budget, frames are rendered, so genuine window resize events reach the page.
async function run(html: string) {
  const { port, close, stderr } = await startLayoutChrome([chrome]);
  let socket: WebSocket | undefined;
  const exceptions: string[] = [];
  try {
    const targets = await readDevToolsTargets(port);
    const page = targets.find(target => target.type === 'page');
    if (!page) throw new DevToolsConnectionError('Chrome DevTools did not expose a page target');
    const ws = socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      const fail = (detail: string) => {
        clearTimeout(timer);
        reject(new DevToolsConnectionError(detail));
      };
      const timer = setTimeout(() => fail('Chrome DevTools connection timed out'), 5_000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => fail('Chrome DevTools connection failed');
      ws.onclose = () => fail('Chrome DevTools closed before connecting');
    });
    ws.addEventListener('message', event => {
      const message = JSON.parse(String(event.data));
      if (message.method === 'Runtime.exceptionThrown' && exceptions.length < 3) {
        const d = message.params.exceptionDetails;
        exceptions.push(String(d.exception?.description || d.text).slice(0, 800));
      }
    });
    let id = 0;
    const call = (method: string, params: object = {}) => new Promise<any>((resolve, reject) => {
      const mine = ++id;
      if (ws.readyState !== WebSocket.OPEN) {
        reject(new DevToolsConnectionError(`Chrome DevTools disconnected before ${method}`));
        return;
      }
      // A live socket with no reply can mean the page itself is hung; never retry that.
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Chrome DevTools did not answer ${method}`));
      }, 5_000);
      function cleanup() {
        clearTimeout(timer);
        ws.removeEventListener('message', reply);
        ws.removeEventListener('close', disconnected);
      }
      function fail(detail: string) {
        cleanup();
        reject(new DevToolsConnectionError(detail));
      }
      function disconnected() { fail(`Chrome DevTools disconnected during ${method}`); }
      function reply(event: MessageEvent) {
        const message = JSON.parse(String(event.data));
        if (message.id !== mine) return;
        cleanup();
        if (message.error) reject(new Error(`${method}: ${message.error.message}`));
        else resolve(message.result);
      }
      ws.addEventListener('message', reply);
      ws.addEventListener('close', disconnected);
      try { ws.send(JSON.stringify({ id: mine, method, params })); }
      catch { fail(`Chrome DevTools could not send ${method}`); }
    });
    await call('Runtime.enable');
    await call('Emulation.setDeviceMetricsOverride', {width:1100, height:850, deviceScaleFactor:1, mobile:false});
    const navigation = await call('Page.navigate', {url: 'data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64')});
    if (navigation?.errorText) throw new Error(`Chrome fixture navigation failed: ${navigation.errorText}`);
    let trustedDragRun = false;
    await waitForLayoutResult(async () => {
      const response = await call('Runtime.evaluate', {expression: `(() => {
        const result = document.querySelector('#result');
        return result && {status: result.dataset.status, detail: result.textContent, trustedDrag: window.trustedDrag};
      })()`, returnByValue: true});
      const state = response?.result?.value;
      if (!trustedDragRun && state?.trustedDrag) {
        trustedDragRun = true;
        const {x, from, to} = state.trustedDrag;
        await call('Input.dispatchMouseEvent', {type:'mouseMoved', x, y:from, buttons:0});
        await call('Input.dispatchMouseEvent', {type:'mousePressed', x, y:from, button:'left', buttons:1, clickCount:1});
        await call('Input.dispatchMouseEvent', {type:'mouseMoved', x, y:to, button:'left', buttons:1});
        await call('Input.dispatchMouseEvent', {type:'mouseReleased', x, y:to, button:'left', buttons:0, clickCount:1});
      }
      return state;
    });
  } catch (error) {
    const diagnostics = [...exceptions, stderr()].filter(Boolean).join('\n');
    const detail = `${error instanceof Error ? error.message : error}${diagnostics ? '\n' + diagnostics : ''}`;
    if (error instanceof DevToolsConnectionError) throw new DevToolsConnectionError(detail);
    throw new Error(detail);
  } finally {
    socket?.close();
    await close();
  }
}

for (const lang of ['ja', 'en']) {
  try { await withDevToolsRetry(() => run(page(lang))); }
  catch (error) { throw new Error(`${lang}: ${error instanceof Error ? error.message : error}`); }
  console.log(`Chrome layout (${lang}): header, scroll, resize, responsive account, panels and cleanup passed.`);
}
