// Only the signed-in account area supplies identity. Never use URL, email, an aria-label,
// another directory's switch option, or a previously registered preference.
type PresetStyle = 'stripe' | `#${string}`;
type TenantPreference = {name:string; style:PresetStyle};
type ContextFields = {header:HTMLElement | null; account:HTMLElement; name:string};
type VerifiedContext = ContextFields & {domain:string};
type UnknownContext = ContextFields & {domain:null};
type TenantContext = VerifiedContext | UnknownContext;

const AzureTenantBanner = (() => {
  'use strict';
  const key = 'azureTenantBanner:';
  const hex = /^#[0-9a-f]{6}$/i;
  // [i18n message name, style]
  const presets: readonly (readonly [string, PresetStyle])[] = [
    ['colorRed','#C62828'], ['colorOrange','#E65100'], ['colorYellow','#F9A825'],
    ['colorGreen','#2E7D32'], ['colorBlue','#1565C0'], ['colorPurple','#6A1B9A'], ['colorStripe','stripe']
  ];
  const tenantSelector = '.fxs-avatarmenu-tenant';
  const accountSelector = tenantSelector + ', .fxs-avatarmenu-username';
  const headerSelector = '.fxs-topbar, header, [role="banner"]';
  const controlSelector = 'button, a, [role="button"]';

  function domain(value: string | null | undefined): string | null {
    const s = value?.trim().toLowerCase();
    return s && s.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s) ? s : null;
  }
  function visible(el: HTMLElement): boolean {
    return !el.closest('[hidden], [aria-hidden="true"], [inert]') && el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility === 'visible';
  }
  function read(): TenantContext | null {
    const accounts = [...document.querySelectorAll<HTMLElement>(accountSelector)].filter(visible);
    const tenants = accounts.filter(el => el.matches(tenantSelector));
    const account = tenants[0] ?? accounts[0];
    if (!account) {
      // Responsive layouts may hide the account text (display:none) but keep the account button. Such a
      // control proves the Portal account area exists, but it cannot verify a domain: stay unverified.
      const control = [...document.querySelectorAll<HTMLElement>(accountSelector)]
        .map(el => el.closest<HTMLElement>(controlSelector)).find(el => el !== null && visible(el));
      return control ? {header:control.closest<HTMLElement>(headerSelector), account:control, name:'', domain:null} : null;
    }
    const header = account.closest<HTMLElement>(headerSelector);
    const unknown = {header, account, name:'', domain:null} as const;
    if (tenants.length !== 1) return unknown;

    // Only the dedicated directory field can verify a domain.
    const text = account.innerText.trim();
    const combined = text.match(/^([^()（）\r\n]+?)\s*(?:\(([^()（）]+)\)|（([^()（）]+)）)$/);
    const verified = domain(combined?.[2] ?? combined?.[3]);
    const name = combined?.[1].trim();
    return verified && name ? {header, account, name, domain:verified} : unknown;
  }
  function valid(value: unknown): value is TenantPreference {
    if (!value || typeof value !== 'object' || !('name' in value) || !('style' in value)) return false;
    return typeof value.name === 'string' && value.name.length <= 64 &&
      (value.style === 'stripe' || (typeof value.style === 'string' && hex.test(value.style)));
  }
  // Comparable fingerprint of a stored value; '' means absent or unusable.
  function sig(value: unknown): string {
    return valid(value) ? JSON.stringify([value.name, value.style]) : '';
  }
  function same(a: TenantContext | null, b: TenantContext | null): boolean {
    return !!a?.domain && a.domain === b?.domain && a.account === b.account;
  }
  function foreground(color: string): string {
    const rgb = [1,3,5].map(i => parseInt(color.slice(i,i+2),16)/255);
    const l = rgb.map(v=>v <= .04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((total,v,i)=>total+v*[.2126,.7152,.0722][i],0);
    return l > .179 ? '#000' : '#fff';
  }
  return {key, hex, presets, domain, accountSelector, read, valid, sig, same, foreground};
})();
