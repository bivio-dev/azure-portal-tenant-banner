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
  const chrome = {storage:{onChanged:{addListener(){}},local:{get:async()=>({
    'azureTenantBanner:example.test':{name:'Staging',style:'stripe'}
  })}}};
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
    frame.style.width = '330px'; frame.style.height = '430px';
    await tick(); geometry('resize'); check(opened === 4, 'account menu did not receive clicks');
    const root = frame.contentWindow.fixtureBannerRoot;
    const bar = root.querySelector('.bar'), manage = root.querySelector('.manage');
    const panel = root.querySelector('.popover'), swatch = root.querySelector('.presets .swatch.stripe');
    const bandPattern = frame.contentWindow.getComputedStyle(bar).backgroundImage;
    const swatchPattern = frame.contentWindow.getComputedStyle(swatch).backgroundImage;
    check(bandPattern === swatchPattern && bandPattern.includes('12px') && bandPattern.includes('24px'),
      'banner and swatch must have the same 12px yellow/black stripes');
    manage.click();
    const box = panel.getBoundingClientRect();
    check(!panel.hidden && box.top >= manage.getBoundingClientRect().bottom && box.right <= frame.clientWidth,
      'management panel must open under its button and fit the narrow viewport');
    root.querySelector('.close').click();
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
    '--user-data-dir=' + profile,'--virtual-time-budget=3000','--dump-dom',
    'data:text/html;base64,' + Buffer.from(page).toString('base64')]);
  const result = test.stdout.toString().match(/<output id="result">([^<]*)<\/output>/)?.[1];
  if (test.exitCode !== 0 || result !== 'PASS') throw new Error(result ?? ('Chrome exited ' + test.exitCode + ' (' + test.signalCode + '): ' + test.stderr.toString().slice(-1500)));
  console.log('Chrome layout: absolute/fixed header, scroll, resize, controls and cleanup passed.');
} finally {
  rmSync(profile,{recursive:true,force:true});
}
