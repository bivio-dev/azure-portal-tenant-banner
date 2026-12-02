// Only the signed-in account area supplies identity. Never use URL, email,
// another directory's switch option, or a previously registered preference.
var AzureTenantBanner = (() => {
  'use strict';
  const key = 'azureTenantBanner:';
  const hex = /^#[0-9a-f]{6}$/i;
  const presets = [
    ['赤','#C62828'], ['橙','#E65100'], ['黄','#F9A825'],
    ['緑','#2E7D32'], ['青','#1565C0'], ['紫','#6A1B9A'], ['黄黒縞','stripe']
  ];
  const accountSelector = '.fxs-avatar, button[aria-label="Account" i], button[aria-label="Account manager" i], button[aria-label="アカウント"], button[aria-label="アカウント マネージャー"]';
  const headerSelector = '.fxs-topbar, header, [role="banner"]';

  function domain(value) {
    const s = value?.trim().toLowerCase();
    return s && s.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s) ? s : null;
  }
  function visible(el) {
    return !el.closest('[hidden], [aria-hidden="true"], [inert]') && el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility === 'visible';
  }
  function read() {
    const accounts = [...document.querySelectorAll(accountSelector)]
      .filter(el => visible(el) && el.closest(headerSelector));
    const roots = accounts.filter(el => !accounts.some(other => other !== el && other.contains(el)));
    if (!roots.length) return null;
    const account = roots[0];
    const header = account.closest(headerSelector);
    if (roots.length !== 1) return {header, account, name:'', domain:null};
    const lines = account.innerText.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    const names = new Set(), domains = new Set();
    let malformed = false;
    for (const line of lines) {
      const n = line.match(/^(?:current directory|directory|現在のディレクトリ|ディレクトリ)\s*[:：]\s*(.+)$/i);
      const d = line.match(/^(?:directory domain|primary domain|ディレクトリ ドメイン|プライマリ ドメイン|ドメイン)\s*[:：]\s*(.+)$/i);
      if (n) {
        const combined = n[1].match(/^(.+?)\s*[（(]([^()（）]+)[)）]$/);
        names.add((combined?.[1] ?? n[1]).trim());
        if (combined) { const v = domain(combined[2]); if (v) domains.add(v); else malformed = true; }
      }
      if (d) { const v = domain(d[1]); if (v) domains.add(v); else malformed = true; }
    }
    return {
      header, account,
      name: names.size === 1 ? [...names][0] : '',
      domain: !malformed && names.size <= 1 && domains.size === 1 ? [...domains][0] : null
    };
  }
  function valid(value) {
    return value && typeof value.name === 'string' && value.name.length <= 64 &&
      (value.style === 'stripe' || (typeof value.style === 'string' && hex.test(value.style)));
  }
  function same(a,b) {
    return !!a?.domain && a.domain === b?.domain && a.account === b.account;
  }
  function foreground(color) {
    const rgb = color.slice(1).match(/../g).map(s => parseInt(s,16)/255);
    const l = rgb.map(v=>v <= .04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((total,v,i)=>total+v*[.2126,.7152,.0722][i],0);
    return l > .179 ? '#000' : '#fff';
  }
  return {key, hex, presets, domain, read, valid, same, foreground};
})();
if (typeof module !== 'undefined') module.exports = AzureTenantBanner;
