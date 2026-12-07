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
  const orderKey = 'azureTenantBannerOrder';
  const hex = /^#[0-9a-f]{6}$/i;
  // [i18n message name, style]
  const presets: readonly (readonly [string, PresetStyle])[] = [
    ['colorStripe','stripe'], ['colorRed','#C62828'], ['colorOrange','#E65100'],
    ['colorYellow','#F9A825'], ['colorGreen','#2E7D32'], ['colorBlue','#1565C0'], ['colorPurple','#6A1B9A']
  ];
  const tenantSelector = '.fxs-avatarmenu-tenant';
  const accountSelector = tenantSelector + ', .fxs-avatarmenu-username';
  const headerSelector = '.fxs-topbar, header, [role="banner"]';
  const controlSelector = 'button, a, [role="button"]';

  function domain(value: string | null | undefined): string | null {
    const s = value?.trim().toLowerCase();
    return s && s.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s) ? s : null;
  }
  // Explicitly hidden subtrees and menu/list items (e.g. other directories in a switcher) are never evidence.
  const excluded = '[hidden], [aria-hidden="true"], [inert], [role="menu"], [role="menuitem"], [role="menuitemradio"], ' +
    '[role="menuitemcheckbox"], [role="listbox"], [role="option"]';
  function visible(el: HTMLElement): boolean {
    return !el.closest('[hidden], [aria-hidden="true"], [inert]') && el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility === 'visible';
  }
  function read(): TenantContext | null {
    const fields = [...document.querySelectorAll<HTMLElement>(accountSelector)].filter(el => !el.closest(excluded));
    const controls = new Set(fields.map(el => el.closest<HTMLElement>(controlSelector))
      .filter((el): el is HTMLElement => el !== null && visible(el)));
    // Responsive Portal layouts hide the account text with CSS only. A field still counts when it sits inside
    // the single visible account button; with several candidate buttons nothing hidden is trusted.
    const usable = fields.filter(el => visible(el) || (controls.size === 1 && controls.has(el.closest<HTMLElement>(controlSelector)!)));
    const tenants = usable.filter(el => el.matches(tenantSelector));
    // The dedicated field itself is the identity, so a CSS show/hide keeps the same account and domain.
    const account = (tenants.length === 1 ? tenants[0] : usable[0]) ?? [...controls][0];
    if (!account) return null;
    const header = account.closest<HTMLElement>(headerSelector);
    const unknown = {header, account, name:'', domain:null} as const;
    if (controls.size > 1 || tenants.length !== 1) return unknown;

    // Only the dedicated directory field can verify a domain. textContent reads it the same way whether or not
    // CSS renders it; whitespace is collapsed as rendered text would be.
    const text = (account.textContent ?? '').replace(/\s+/g, ' ').trim();
    const combined = text.match(/^(.+)(?:\(([^()（）]+)\)|（([^()（）]+)）)$/);
    const verified = domain(combined?.[2] ?? combined?.[3]);
    const name = combined?.[1].trim();
    if (!verified || !name) return unknown;
    // Parentheses can belong to the name, but two domain-shaped groups are ambiguous.
    for (const group of name.matchAll(/\(([^()（）]+)\)|（([^()（）]+)）/g)) {
      if (domain(group[1] ?? group[2])) return unknown;
    }
    return {header, account, name, domain:verified};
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
  // Display order is independent of preferences. Untouched profiles retain the
  // alphabetical default; stale and duplicate entries cannot create extra rows.
  function orderedDomains(registered: Iterable<string>, stored: unknown): string[] {
    const remaining = new Set(registered);
    const ordered: string[] = [];
    if (Array.isArray(stored)) for (const entry of stored) {
      if (typeof entry === 'string' && remaining.delete(entry)) ordered.push(entry);
    }
    return ordered.concat([...remaining].sort());
  }
  function registeredDomains(stored: Record<string, unknown>): string[] {
    const domains: string[] = [];
    for (const [field, value] of Object.entries(stored)) {
      if (!field.startsWith(key) || !valid(value)) continue;
      const name = field.slice(key.length);
      if (domain(name) === name) domains.push(name);
    }
    return domains;
  }
  // Arrow and drag moves share this write. `seen` is the order the user acted on and `next` its rearrangement.
  // Storage must still produce exactly `seen` from its own registrations; otherwise another tab registered,
  // deleted or reordered meanwhile and the move would land in the wrong place, so nothing is written.
  // shortcut: chrome.storage has no compare-and-set; a write landing between get and set can still be lost.
  async function saveDomainOrder(
    storage: Pick<chrome.storage.StorageArea, 'get' | 'set'>,
    seen: readonly string[],
    next: readonly string[],
    live: () => boolean,
  ): Promise<'ok' | 'stale' | 'changed' | 'error'> {
    const same = (x: readonly string[], y: readonly string[]) => x.length === y.length && x.every((entry, i) => entry === y[i]);
    try {
      const stored = await storage.get(null);
      if (!live()) return 'stale';
      if (!same(orderedDomains(registeredDomains(stored), stored[orderKey]), seen) || !same([...next].sort(), [...seen].sort())) return 'changed';
      // Only the order key is written, so tenant settings can never be overwritten by a move.
      await storage.set({[orderKey]: [...next]});
      return 'ok';
    } catch {
      return 'error';
    }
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
  return {key, orderKey, hex, presets, domain, accountSelector, read, valid, sig, orderedDomains, registeredDomains, saveDomainOrder, same, foreground};
})();
