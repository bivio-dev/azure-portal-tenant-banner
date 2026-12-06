(() => {
  'use strict';
  if (location.origin !== 'https://portal.azure.com') return;

  const tenant = AzureTenantBanner;
  const host = document.createElement('div');
  host.id = 'azure-tenant-banner-extension';
  const layout = new CSSStyleSheet();
  layout.replaceSync(`
    html:has(> #azure-tenant-banner-extension) {
      display:grid !important; grid-template-rows:auto minmax(0,1fr) !important;
      grid-template-columns:minmax(0,1fr) !important; height:100% !important; overflow:hidden !important;
    }
    html:has(> #azure-tenant-banner-extension) > body {
      grid-area:2 / 1 !important; position:relative !important; inset:auto !important;
      height:auto !important; min-height:0 !important; max-height:none !important;
      margin:0 !important; transform:translateZ(0) !important;
    }`);
  const shadow = host.attachShadow({mode:'closed'});
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { all:initial; display:block; position:relative; grid-area:1 / 1; min-width:0; z-index:2147483000; min-height:40px;
      color-scheme:light dark; --surface:light-dark(#fff,#292929); --subtle:light-dark(#f5f5f5,#1f1f1f);
      --text:light-dark(#242424,#f0f0f0); --muted:light-dark(#616161,#adadad); --stroke:light-dark(#d1d1d1,#525252);
      --accent:light-dark(#0f6cbd,#62abf5); --brand:#0f6cbd; --brand-hover:#115ea3; --danger:light-dark(#b10e1c,#f1707b);
      --ok:light-dark(#0e700e,#54b054); --neutral:light-dark(#4b525c,#3a3f46);
      --font:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Hiragino Sans",sans-serif;
      --mono:"Cascadia Mono",ui-monospace,SFMono-Regular,Menlo,monospace; }
    * { box-sizing:border-box; } [hidden] { display:none !important; }
    button,input { font:inherit; } button { cursor:pointer; } button:disabled { cursor:default; }
    .icon { width:16px; height:16px; flex:none; fill:none; stroke:currentColor; stroke-width:1.3; stroke-linecap:round; stroke-linejoin:round; }

    /* Equal flexible side columns keep the domain centered; the middle column shrinks (with ellipsis) before anything overlaps. */
    .bar { position:relative; min-height:40px; padding:4px 8px; display:grid; column-gap:10px; align-items:center;
      grid-template-columns:minmax(max-content,1fr) minmax(0,max-content) minmax(max-content,1fr);
      background:var(--neutral); color:#fff; font:13px/1.3 var(--font); box-shadow:inset 0 -1px 0 rgb(0 0 0 / .28); }
    /* Hatch whenever registration is unavailable (unverified or loading), so "unknown" differs from "unregistered" beyond text. */
    .bar:not(.stripe):has(.manage:disabled) { background-image:repeating-linear-gradient(135deg,rgb(255 255 255 / .08) 0 6px,transparent 6px 12px); }
    .bar.stripe,.swatch.stripe,.chip.stripe { background:repeating-linear-gradient(135deg,#facc15 0 12px,#111 12px 24px); color:#111; }
    .bar :focus-visible { outline:2px solid currentColor; outline-offset:2px; }
    .start { display:flex; align-items:center; gap:8px; min-width:0; }
    .badge { display:inline-flex; align-items:center; min-height:22px; padding:0 9px; border-radius:11px; white-space:nowrap;
      font-size:12px; font-weight:600; border:1px solid color-mix(in srgb,currentColor 55%,transparent);
      background:color-mix(in srgb,currentColor 12%,transparent); }
    .center { display:flex; align-items:center; justify-content:center; gap:8px; min-width:0; overflow:hidden; }
    .readout { display:flex; align-items:center; gap:8px; min-width:0; }
    .readout code,.readout span,.alias { min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .readout code { flex:0 1 auto; font:600 14px/1.25 var(--mono); }
    .readout span { flex:0 100 auto; font-size:12px; }
    .alias { flex:none; max-width:min(16em,26vw); padding:2px 10px; border-radius:4px; font-weight:700;
      background:color-mix(in srgb,currentColor 14%,transparent); box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 40%,transparent); }
    .control { justify-self:end; display:flex; align-items:center; gap:6px; }
    .slot { position:relative; display:flex; align-items:center; }
    .manage,.admin,.more { display:inline-flex; align-items:center; gap:6px; min-height:28px; padding:0 10px; border-radius:4px; color:inherit;
      font-weight:600; white-space:nowrap; border:1px solid color-mix(in srgb,currentColor 50%,transparent);
      background:color-mix(in srgb,currentColor 10%,transparent); }
    :is(.manage,.admin,.more):hover:not(:disabled) { background:color-mix(in srgb,currentColor 20%,transparent); }
    :is(.manage,.admin,.more):disabled { opacity:.6; }
    /* Narrow layouts fold Register/Settings and Manage into one three-dot menu button. */
    .more { display:none; padding:0 6px; } .dots { fill:currentColor; stroke:none; }
    .more-menu { position:absolute; inset-inline-end:6px; top:calc(100% + 6px); z-index:2; min-width:12em; padding:4px; display:grid;
      background:var(--surface); color:var(--text); border:1px solid var(--stroke); border-radius:8px; font:13px/1.4 var(--font);
      box-shadow:0 8px 16px rgb(0 0 0 / .14),0 0 2px rgb(0 0 0 / .12); }
    .more-menu button { min-height:32px; padding:0 12px; border:0; border-radius:4px; background:transparent; color:inherit; text-align:start; }
    .more-menu button:is(:hover,:focus-visible):not(:disabled) { background:var(--subtle); }
    .more-menu button:disabled { opacity:.45; }
    .more-menu :focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
    .admin-panel:focus { outline:none; }
    .bar.stripe .readout { background:#facc15; color:#111; padding:2px 8px; border-radius:4px; }
    .bar.stripe .alias { background:#facc15; color:#111; }
    .bar.stripe :is(.badge,.manage,.admin,.more) { background:#facc15; color:#111; border-color:#111; }

    .popover { position:absolute; inset-inline-end:0; top:calc(100% + 6px); z-index:1; width:min(360px,calc(100vw - 16px));
      max-height:calc(100dvh - 56px); overflow:auto; padding:16px; display:grid; gap:12px; text-align:start;
      background:var(--surface); color:var(--text); border:1px solid var(--stroke); border-radius:8px;
      box-shadow:0 8px 16px rgb(0 0 0 / .14),0 0 2px rgb(0 0 0 / .12); font:13px/1.4 var(--font); }
    /* Manager: a transparent frame spans from just under its button to 8px above the viewport bottom; the card inside
       takes its content height up to that frame, and only the list scrolls. If even the fixed parts do not fit
       (very short or zoomed viewport), the whole card scrolls so no control becomes unreachable. */
    .admin,.more { anchor-name:--tenant-admin; } /* only the rendered one anchors the panel */
    .admin-frame { position:fixed; z-index:1; inset-inline-end:8px; bottom:8px; width:min(520px,calc(100vw - 16px));
      top:46px; top:calc(anchor(--tenant-admin bottom) + 6px); display:flex; flex-direction:column; pointer-events:none; }
    .admin-frame:has(> .admin-panel[hidden]) { display:none; }
    .admin-panel { position:static; inset:auto; width:auto; max-height:100%; display:flex; flex-direction:column; pointer-events:auto; }
    .admin-panel > * { flex:none; }
    .admin-panel > .tenant-list { flex:0 1 auto; min-height:3.5rem; }
    .admin-panel > .tenant-list:has(> li:nth-child(2 of :not([hidden]))) { min-height:6.5rem; }
    .tenant-list:not(:has(> li:not([hidden]))) { display:none; }
    .popover :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    .head { display:flex; align-items:center; gap:8px; color:var(--accent); }
    .head h2 { margin:0; font-size:15px; font-weight:600; color:var(--text); }
    .target,.editor-target { margin:0; padding:6px 10px; border-radius:4px; background:var(--subtle); font-size:12px; overflow-wrap:anywhere; }
    .note { margin:0; font-size:12px; color:var(--muted); }
    .field { display:grid; gap:6px; } .label { font-size:12px; font-weight:600; color:var(--muted); }
    .name,.hex,.tenant-search { height:32px; padding:0 10px; border-radius:4px; color:var(--text); background:var(--surface);
      border:1px solid var(--stroke); border-bottom-color:var(--muted); }
    .name { display:block; width:100%; } .hex { width:8.5em; font-family:var(--mono); }
    .name:focus,.hex:focus,.tenant-search:focus { border-bottom:2px solid var(--accent); }
    .presets,.custom,.actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    .swatch { width:28px; height:28px; padding:0; border-radius:4px; border:1px solid rgb(0 0 0 / .25); }
    .saved-palette { display:flex; flex-wrap:wrap; align-items:center; gap:6px; max-height:88px; overflow:auto; padding:4px; }
    .saved-color { display:inline-flex; align-items:center; border:1px solid var(--stroke); border-radius:4px; }
    .palette-remove { width:28px; height:28px; padding:0; border:0; border-radius:4px;
      background:transparent; color:var(--muted); font-size:16px; }
    .palette-remove:hover:not(:disabled) { background:var(--subtle); color:var(--danger); }
    .palette-remove:disabled { opacity:.45; }
    .swatch[aria-pressed=true] { outline:2px solid var(--accent); outline-offset:2px; box-shadow:inset 0 0 0 2px var(--surface); }
    .custom label { display:inline-flex; align-items:center; gap:6px; font-size:12px; color:var(--muted); }
    input[type=color] { width:32px; height:32px; padding:2px; border:1px solid var(--stroke); border-radius:4px; background:var(--surface); }
    .error { margin:0; padding:8px 10px; border-radius:4px; font-weight:600; border-inline-start:3px solid var(--danger);
      background:color-mix(in srgb,var(--danger) 10%,var(--surface)); }
    .error.ok { border-inline-start-color:var(--ok); background:color-mix(in srgb,var(--ok) 10%,var(--surface)); }
    .actions { padding-top:4px; } .push { margin-inline-start:auto; }
    .actions button,.reorder,.row-edit,.row-switch,.row-new-tab,.row-up,.row-down { min-height:32px; padding:0 14px; border-radius:4px; font-weight:600;
      color:var(--text); background:var(--surface); border:1px solid var(--stroke); }
    :is(.actions button,.reorder,.row-edit,.row-switch,.row-new-tab,.row-up,.row-down):hover:not(:disabled) { background:var(--subtle); }
    :is(.actions .primary,.reorder[aria-pressed=true]) { color:#fff; background:var(--brand); border-color:transparent; }
    :is(.actions .primary,.reorder[aria-pressed=true]):hover:not(:disabled) { background:var(--brand-hover); }
    .actions .danger { color:var(--danger); }
    :is(.actions button,.reorder,.row-edit,.row-switch,.row-new-tab,.row-up,.row-down):disabled { opacity:.45; }

    .tenant-list { list-style:none; margin:0; padding:4px; display:grid; align-content:start; gap:2px; overflow:auto;
      border:1px solid var(--stroke); border-radius:6px; }
    .tenant-row { position:relative; display:flex; align-items:center; gap:8px; padding:6px 8px; border-radius:4px; }
    .tenant-row:hover { background:var(--subtle); }
    /* Pointer-only drag handle; the arrows stay the keyboard and assistive-technology path. */
    .row-grip { flex:none; display:grid; place-items:center; width:20px; height:30px; color:var(--muted);
      cursor:grab; touch-action:none; user-select:none; }
    .row-grip .icon { fill:currentColor; stroke:none; }
    .row-grip.off { cursor:default; opacity:.45; }
    .tenant-row.dragging { opacity:.55; } .tenant-row.dragging .row-grip { cursor:grabbing; }
    /* The insertion line sits in the 2px gap between rows. */
    .tenant-row:is(.drop-before,.drop-after)::after { content:""; position:absolute; inset-inline:4px; height:2px;
      border-radius:1px; background:var(--accent); pointer-events:none; }
    .tenant-row.drop-before::after { top:-2px; } .tenant-row.drop-after::after { bottom:-2px; }
    .row-main { flex:1; min-width:0; display:flex; align-items:center; gap:10px; cursor:pointer; }
    .row-main input { flex:none; width:16px; height:16px; margin:0; accent-color:var(--brand); }
    .chip { flex:none; width:24px; height:24px; border-radius:4px; border:1px solid rgb(0 0 0 / .25); background:var(--neutral); }
    .row-text { min-width:0; display:grid; }
    .row-domain { font:600 13px/1.3 var(--mono); overflow-wrap:anywhere; }
    .row-name { font-size:12px; color:var(--muted); overflow-wrap:anywhere; }
    .row-note { font-size:11px; font-weight:600; color:var(--accent); } .row-note.warn { color:var(--danger); }
    .row-edit,.row-switch,.row-new-tab,.row-up,.row-down { flex:none; display:grid; place-items:center; width:30px; height:30px; min-height:30px; padding:0; }
    .tools { display:flex; gap:8px; } .reorder { flex:none; padding:0 12px; }
    .tenant-search { flex:1; width:100%; min-width:0; }
    .row-directory { font-size:12px; overflow-wrap:anywhere; }
    .editor { display:grid; gap:10px; padding:12px; border-radius:6px; border:1px solid var(--stroke); }
    /* A long bulk target list scrolls inside its own few lines instead of pushing the tenant list away. */
    .editor-target { background:transparent; padding:0; font-weight:600; font-size:13px; max-height:4.2em; overflow:auto; }

    @media (max-width:767px) {
      .manage,.admin { display:none; } .more { display:inline-flex; }
      .control,.slot { position:static; }
      .popover,.admin-frame { inset-inline-end:6px; }
    }
    @media (max-width:480px) {
      .bar { column-gap:6px; padding-inline:6px; }
      .lead,.readout span { display:none; }
      .readout code { font-size:13px; }
      .tenant-row { gap:4px; padding-inline:4px; }
      .row-main { gap:6px; }
      .chip { width:20px; height:20px; }
      .row-edit,.row-switch,.row-new-tab,.row-up,.row-down { width:28px; height:28px; min-height:28px; }
      .row-grip { width:16px; }
    }
  `);
  shadow.adoptedStyleSheets = [sheet];
  // UI text follows Chrome's UI language via chrome.i18n; anything other than Japanese falls back to
  // default_locale (English). User labels and Portal names are inserted as plain text, never translated.
  const t = (name: string, ...subs: (string | number)[]) => chrome.i18n.getMessage(name, subs.map(String));
  const h = (name: string) => t(name).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  // Decorative outline icons are hand-drawn inline SVG (aria-hidden) so the page needs no external assets.
  const icon = (body: string, cls = '') =>
    `<svg class="icon ${cls}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${body}</svg>`;
  const presetFields = (prefix: string) => `
        <div class="field"><span class="label">${h('styleLabel')}</span><div class="presets ${prefix}presets" role="group" aria-label="${h('presetsLabel')}"></div></div>
        <div class="field ${prefix}saved-colors" hidden><span class="label">${h('savedColors')}</span>
          <div class="saved-palette ${prefix}saved-palette" role="group" aria-label="${h('savedColors')}"></div>
          <p class="note ${prefix}palette-status" role="status" hidden></p></div>
        <div class="custom"><label>${h('customColor')} <input type="color" class="${prefix}color"></label><label>${h('colorCode')} <input class="hex ${prefix}hex" maxlength="7" placeholder="#RRGGBB" spellcheck="false"></label></div>`;
  shadow.innerHTML = `<div class="bar" role="region" lang="${h('lang')}" aria-label="${h('bannerLabel')}">
    <div class="start"><span class="badge" hidden></span><span class="alias"></span></div>
    <div class="center">
      <span class="readout">${icon('<path d="M2.5 13.5h11M3.5 13.5V3.5l5-1.5v11.5M8.5 5.5l4 1v7M5.5 5.5h1M5.5 8h1M5.5 10.5h1M10.5 8.5h.5M10.5 11h.5"/>','lead')}<code></code><span></span></span>
    </div>
    <div class="control">
      <div class="slot">
        <button class="manage" type="button" aria-expanded="false" aria-controls="azure-tenant-settings">${icon('<path d="M8 3.5v9M3.5 8h9"/>','icon-plus')}${icon('<path d="M2.5 4.5h7M12.5 4.5h1M2.5 11.5h1M6.5 11.5h7"/><circle cx="11" cy="4.5" r="1.5"/><circle cx="5" cy="11.5" r="1.5"/>','icon-settings')}<span class="manage-label">${h('register')}</span></button>
        <section class="popover" id="azure-tenant-settings" role="region" aria-label="${h('settingsLabel')}" hidden>
          <div class="head">${icon('<path d="M8 2a6 6 0 1 0 0 12c.9 0 1.2-.6 1-1.3-.3-.8.2-1.7 1.1-1.7H12a2 2 0 0 0 2-2A6 6 0 0 0 8 2z"/><circle cx="5" cy="7" r=".8"/><circle cx="7.5" cy="4.8" r=".8"/><circle cx="10.5" cy="5.6" r=".8"/>')}
            <h2>${h('settingsTitle')}</h2></div>
          <p class="target"></p>
          <label class="field"><span class="label">${h('nameLabel')}</span><input class="name" maxlength="64" placeholder="${h('namePlaceholder')}"></label>
          ${presetFields('')}
          <p class="error" role="status" hidden></p>
          <div class="actions"><button class="save primary" type="button">${h('save')}</button><button class="remove danger" type="button">${h('delete')}</button><button class="close push" type="button">${h('close')}</button></div>
        </section>
      </div>
      <div class="slot">
        <button class="admin" type="button" aria-expanded="false" aria-controls="azure-tenant-admin">${icon('<path d="M6 4.5h7.5M6 8h7.5M6 11.5h7.5"/><circle cx="3" cy="4.5" r=".7"/><circle cx="3" cy="8" r=".7"/><circle cx="3" cy="11.5" r=".7"/>')}${h('manage')}</button>
        <div class="admin-frame"><section class="popover admin-panel" id="azure-tenant-admin" role="region" aria-label="${h('managerTitle')}" tabindex="-1" hidden>
          <div class="head">${icon('<path d="M6 4.5h7.5M6 8h7.5M6 11.5h7.5"/><circle cx="3" cy="4.5" r=".7"/><circle cx="3" cy="8" r=".7"/><circle cx="3" cy="11.5" r=".7"/>')}
            <h2>${h('managerTitle')}</h2></div>
          <p class="note">${h('managerNote')}</p>
          <div class="tools"><input class="tenant-search" type="search" aria-label="${h('searchTenants')}" placeholder="${h('searchTenants')}" autocomplete="off"><button class="reorder" type="button" aria-pressed="false" aria-describedby="azure-tenant-reorder-note">${h('reorder')}</button></div>
          <p class="note reorder-note" id="azure-tenant-reorder-note" role="status" hidden></p>
          <ul class="tenant-list" aria-label="${h('listLabel')}"></ul>
          <p class="note empty" hidden>${h('emptyList')}</p>
          <div class="editor">
            <p class="editor-target"></p>
            <label class="field admin-name-field"><span class="label">${h('nameLabel')}</span><input class="name admin-name" maxlength="64"></label>
            ${presetFields('admin-')}
            <p class="error admin-message" role="status" hidden></p>
            <div class="actions"><button class="admin-save primary" type="button">${h('apply')}</button><button class="admin-remove danger" type="button">${h('delete')}</button><button class="admin-cancel" type="button">${h('stopEditing')}</button></div>
          </div>
          <div class="actions"><button class="admin-close push" type="button">${h('close')}</button></div>
        </section></div>
      </div>
      <div class="slot">
        <button class="more" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="azure-tenant-more" aria-label="${h('moreActions')}" title="${h('moreActions')}">${icon('<circle cx="3.5" cy="8" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="12.5" cy="8" r="1.2"/>','dots')}</button>
        <div class="more-menu" id="azure-tenant-more" role="menu" aria-label="${h('moreActions')}" hidden>
          <button class="more-manage" type="button" role="menuitem" tabindex="-1">${h('register')}</button>
          <button class="more-admin" type="button" role="menuitem" tabindex="-1">${h('manage')}</button>
        </div>
      </div>
    </div>
  </div>`;

  const find = <T extends HTMLElement = HTMLElement>(selector: string): T => {
    const el = shadow.querySelector<T>(selector);
    if (!el) throw new Error('Missing banner element: ' + selector);
    return el;
  };
  const bar = find('.bar'), manage = find<HTMLButtonElement>('.manage'), panel = find('.popover');
  const inputName = find<HTMLInputElement>('.name'), picker = find<HTMLInputElement>('input[type=color]'), hex = find<HTMLInputElement>('.hex');
  const save = find<HTMLButtonElement>('.save'), remove = find<HTMLButtonElement>('.remove'), error = find('.error');
  const badge = find('.badge'), manageLabel = find('.manage-label'), plusIcon = find('.icon-plus'), settingsIcon = find('.icon-settings');
  const adminButton = find<HTMLButtonElement>('.admin'), adminPanel = find('.admin-panel'), list = find('.tenant-list');
  const search = find<HTMLInputElement>('.tenant-search'), emptyList = find('.empty'), editor = find('.editor');
  const reorderButton = find<HTMLButtonElement>('.reorder'), reorderNote = find('.reorder-note');
  const editorTarget = find('.editor-target'), adminNameField = find('.admin-name-field'), adminName = find<HTMLInputElement>('.admin-name');
  const adminSave = find<HTMLButtonElement>('.admin-save'), adminRemove = find<HTMLButtonElement>('.admin-remove');
  const adminCancel = find<HTMLButtonElement>('.admin-cancel'), adminMessage = find('.admin-message');
  const more = find<HTMLButtonElement>('.more'), moreMenu = find('.more-menu');
  const moreManage = find<HTMLButtonElement>('.more-manage'), moreAdmin = find<HTMLButtonElement>('.more-admin');
  const STALE = t('stale'), CONFLICT = t('conflict'), INVALID = t('invalidHex');

  // base: fingerprint (tenant.sig) of the stored value when the panel opened; writes require storage to still match it.
  type Edit = {context:VerifiedContext; base:string; style:string; stale:boolean; busy:boolean; note:string};
  type Admin = {context:VerifiedContext; base:Map<string,string>; selected:Set<string>; target:string | null;
    style:string; picked:boolean; stale:boolean; busy:boolean; reorder:boolean; note:string; done:string};
  type Row = {li:HTMLElement; grip:HTMLElement; check:HTMLInputElement; chip:HTMLElement; directory:HTMLElement; name:HTMLElement; note:HTMLElement;
    edit:HTMLButtonElement; switchTo:HTMLButtonElement; newTab:HTMLButtonElement; up:HTMLButtonElement; down:HTMLButtonElement};
  const prefs = new Map<string,TenantPreference>();
  const rows = new Map<string,Row>();
  const directoryNameKey = 'azureTenantBannerDirectory:';
  const directoryNames = new Map<string,string>();
  const observedDirectoryNames = new Map<string,string>();
  let order: unknown; // raw stored value; tenant.orderedDomains discards anything unusable
  let current: TenantContext | null = null;
  let edit: Edit | null = null;
  let admin: Admin | null = null;
  let heldDomain: string | null = null, lastVerifiedDomain: string | null = null;
  let storageReady = false, storageFailed = false, queued = false, observedURL = new URL(location.href);
  let observedScope = routeScope(observedURL), observedQuery = observedURL.searchParams.get('tenant');
  let directoryEntryDomain: string | null = null;

  const paletteKey = tenant.key + 'palette:';
  const savedColors = new Set<string>();
  const presetColors = new Set<string>(tenant.presets.map(([, value]) => value));
  const customColor = (value: string) => tenant.hex.test(value) && !presetColors.has(value);

  function stylePicker(prefix: string, color: HTMLInputElement, code: HTMLInputElement, pick: (style: string) => void) {
    const box = find('.' + prefix + 'presets'), savedBox = find('.' + prefix + 'saved-palette');
    const savedField = find('.' + prefix + 'saved-colors'), note = find('.' + prefix + 'palette-status');
    const removeLabel = (value: string) => t('removeSavedColor', value);
    function swatch(value: string, label: string) {
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'swatch'; el.title = label;
      el.setAttribute('aria-label', label); el.dataset.style = value;
      if (value === 'stripe') el.classList.add('stripe'); else el.style.background = value;
      el.addEventListener('click', () => {
        if (value !== 'stripe') { code.value = value; color.value = value; }
        pick(value);
      });
      return el;
    }
    const swatches = tenant.presets.map(([message, value]) => swatch(value, t(message)));
    box.append(...swatches);
    const custom = new Map<string, {swatch:HTMLButtonElement; remove:HTMLButtonElement}>();
    const fallbackFocus = (disabled: boolean) => (prefix && disabled ? adminPanel : code).focus();
    function syncColors(disabled: boolean, removeDisabled: boolean) {
      if (custom.size === savedColors.size && [...custom.keys()].every(value => savedColors.has(value))) {
        savedField.hidden = !savedColors.size; return;
      }
      const focused = shadow.activeElement;
      let restore: {value:string; part:'swatch' | 'remove'} | undefined;
      for (const [value, entry] of custom) {
        if (focused === entry.swatch) restore = {value, part:'swatch'};
        if (focused === entry.remove) restore = {value, part:'remove'};
      }
      const restoreControl = restore && savedColors.has(restore.value) &&
        !(restore.part === 'swatch' ? disabled : removeDisabled);
      if (restore && !restoreControl) fallbackFocus(disabled);
      savedField.hidden = !savedColors.size;
      custom.clear();
      const cells = [...savedColors].sort().map(value => {
        const cell = document.createElement('span'), button = swatch(value, t('useSavedColor', value));
        const remove = document.createElement('button');
        cell.className = 'saved-color'; remove.className = 'palette-remove';
        remove.type = 'button'; remove.textContent = '×'; remove.title = removeLabel(value);
        remove.setAttribute('aria-label', remove.title);
        remove.addEventListener('click', async () => {
          if (!storageReady || remove.disabled) return;
          if (shadow.activeElement === remove) fallbackFocus(code.disabled);
          remove.disabled = true; note.hidden = true;
          try {
            await chrome.storage.local.remove(paletteKey + value);
          } catch {
            note.textContent = t('removeSavedColorFailed'); note.hidden = false;
            remove.disabled = false;
          }
        });
        cell.append(button, remove); custom.set(value, {swatch:button, remove});
        return cell;
      });
      savedBox.replaceChildren(...cells);
      if (restore && restoreControl) custom.get(restore.value)?.[restore.part].focus();
    }
    color.addEventListener('input', () => { code.value = color.value.toUpperCase(); pick(code.value); });
    code.addEventListener('input', () => {
      const style = code.value.trim().toUpperCase();
      if (tenant.hex.test(style)) color.value = style;
      pick(style);
    });
    return {
      show(style: string) { code.value = style === 'stripe' ? '#1565C0' : style; color.value = code.value; note.hidden = true; },
      state(style: string | null, disabled: boolean, removeDisabled = disabled) {
        color.disabled = code.disabled = disabled;
        syncColors(disabled, removeDisabled);
        for (const el of [...swatches, ...[...custom.values()].map(item => item.swatch)]) {
          el.disabled = disabled;
          el.setAttribute('aria-pressed', String(el.dataset.style === style));
        }
        for (const entry of custom.values()) entry.remove.disabled = removeDisabled || !storageReady;
      }
    };
  }
  const style = stylePicker('', picker, hex, value => {
    if (!edit || edit.stale || edit.busy) return;
    edit.style = value; updatePanel();
  });
  const adminStyle = stylePicker('admin-', find<HTMLInputElement>('.admin-color'), find<HTMLInputElement>('.admin-hex'), value => {
    if (!admin || admin.stale || admin.busy) return;
    admin.style = value; admin.picked = true; admin.done = ''; updateAdmin();
  });
  const validStyle = (value: string) => value === 'stripe' || tenant.hex.test(value);

  function setting(value: TenantContext) { return value.domain === null ? undefined : prefs.get(value.domain); }
  function invalidate() { if (edit) edit.stale = true; if (admin) admin.stale = true; }
  function updatePanel() {
    if (!edit) return;
    const valid = validStyle(edit.style);
    const changed = !edit.busy && tenant.sig(prefs.get(edit.context.domain)) !== edit.base;
    const disabled = edit.stale || edit.busy || changed;
    inputName.disabled = disabled;
    style.state(edit.style, disabled);
    save.disabled = disabled || !valid || !storageReady;
    remove.disabled = disabled || !storageReady;
    remove.hidden = !edit.base;
    error.textContent = edit.note || (edit.stale ? STALE : changed ? CONFLICT : valid ? '' : INVALID);
    error.hidden = !error.textContent;
  }
  // Focus returns to whichever trigger is rendered: the individual button when wide, the three-dot button when narrow.
  const rendered = (el: HTMLElement) => el.getClientRects().length > 0;
  function refocus(button: HTMLButtonElement) {
    const target = rendered(button) ? button : more;
    if (!target.disabled && host.isConnected) target.focus();
  }
  function close(restoreFocus = true) {
    if (!edit) return;
    edit = null; panel.hidden = true; manage.setAttribute('aria-expanded', 'false');
    if (restoreFocus) refocus(manage);
  }
  function closeAdmin(restoreFocus = true) {
    if (!admin) return;
    endDrag(); admin = null; rows.clear(); list.replaceChildren();
    adminPanel.hidden = true; adminButton.setAttribute('aria-expanded', 'false');
    if (restoreFocus) refocus(adminButton);
  }
  function closeMore(restoreFocus = false) {
    if (moreMenu.hidden) return;
    const hadFocus = moreMenu.contains(shadow.activeElement);
    moreMenu.hidden = true; more.setAttribute('aria-expanded', 'false');
    if (restoreFocus || hadFocus) refocus(manage);
  }

  function paint(chip: HTMLElement, value: string | undefined) {
    chip.classList.toggle('stripe', value === 'stripe');
    chip.style.background = value && value !== 'stripe' ? value : '';
  }
  const make = (tag: string, className: string) => { const el = document.createElement(tag); el.className = className; return el; };
  function buildRows() {
    if (!admin) return;
    endDrag(); rows.clear();
    // updateAdmin puts the rows in display order.
    const items = [...admin.base.keys()].map(domain => {
      const li = make('li', 'tenant-row'), main = make('label', 'row-main'), grip = make('span', 'row-grip');
      li.dataset.domain = domain;
      const check = make('input', 'row-check') as HTMLInputElement, chip = make('span', 'chip'), text = make('span', 'row-text');
      const code = make('code', 'row-domain'), name = make('span', 'row-name'), note = make('span', 'row-note');
      const directory = make('span', 'row-directory');
      const editButton = make('button', 'row-edit') as HTMLButtonElement;
      const switchButton = make('button', 'row-switch') as HTMLButtonElement;
      const newTabButton = make('button', 'row-new-tab') as HTMLButtonElement;
      check.type = 'checkbox'; check.setAttribute('aria-label', t('selectRow', domain));
      chip.setAttribute('aria-hidden', 'true'); code.textContent = domain;
      editButton.type = switchButton.type = newTabButton.type = 'button';
      editButton.innerHTML = icon('<path d="m3 10.5-.5 3 3-.5 8-8-2.5-2.5zM9.5 4l2.5 2.5"/>');
      switchButton.innerHTML = icon('<path d="M2.5 5h11m-3-3 3 3-3 3M13.5 11h-11m3-3-3 3 3 3"/>');
      newTabButton.innerHTML = icon('<path d="M9 3h4v4m0-4L7 9m1-5H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8"/>');
      editButton.title = t('editRow', domain); editButton.setAttribute('aria-label', editButton.title);
      switchButton.title = t('switchRowHelp', domain); switchButton.setAttribute('aria-label', t('switchRow', domain));
      newTabButton.title = t('openRowNewTab', domain); newTabButton.setAttribute('aria-label', newTabButton.title);
      check.addEventListener('change', () => {
        if (!admin || admin.stale || admin.busy || admin.target) return;
        if (check.checked) admin.selected.add(domain); else admin.selected.delete(domain);
        admin.note = admin.done = ''; updateAdmin();
      });
      const up = make('button', 'row-up') as HTMLButtonElement, down = make('button', 'row-down') as HTMLButtonElement;
      up.type = down.type = 'button';
      up.innerHTML = icon('<path d="M8 13V3M4 7l4-4 4 4"/>'); down.innerHTML = icon('<path d="M8 3v10m-4-4 4 4 4-4"/>');
      up.title = t('moveUp', domain); up.setAttribute('aria-label', up.title);
      down.title = t('moveDown', domain); down.setAttribute('aria-label', down.title);
      editButton.addEventListener('click', () => startEdit(domain));
      switchButton.addEventListener('click', () => openDirectory(domain, false));
      newTabButton.addEventListener('click', () => openDirectory(domain, true));
      up.addEventListener('click', () => void move(domain, -1));
      down.addEventListener('click', () => void move(domain, 1));
      // Hidden from assistive technology: the arrows offer the same moves to keyboard and screen readers.
      grip.setAttribute('aria-hidden', 'true'); grip.title = t('dragRow', domain);
      grip.innerHTML = icon('<circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/>');
      grip.addEventListener('pointerdown', event => startDrag(domain, grip, event as PointerEvent));
      const handleDrag = (type: string, handle: (event: PointerEvent) => void) =>
        grip.addEventListener(type, event => {
          const pointer = event as PointerEvent;
          if (drag?.domain === domain && drag.pointerId === pointer.pointerId) handle(pointer);
        });
      handleDrag('pointermove', event => dragTo(event.clientX, event.clientY));
      handleDrag('pointerup', drop);
      handleDrag('pointercancel', endDrag);
      handleDrag('lostpointercapture', endDrag);
      text.append(code, directory, name, note); main.append(check, chip, text); li.append(grip, main, editButton, switchButton, newTabButton, up, down);
      rows.set(domain, {li, grip, check, chip, directory, name, note, edit:editButton, switchTo:switchButton, newTab:newTabButton, up, down});
      return li;
    });
    list.replaceChildren(...items);
  }
  function openDirectory(domain: string, newTab: boolean) {
    transition();
    const a = admin, row = rows.get(domain);
    if (!a || !row || row.li.hidden || (newTab ? row.newTab.disabled : row.switchTo.disabled) ||
        !current?.domain || tenant.domain(domain) !== domain ||
        !prefs.has(domain) || tenant.sig(prefs.get(domain)) !== a.base.get(domain)) return;
    // The URL requests navigation only. The new page still verifies identity from the Portal account area.
    const url = 'https://portal.azure.com/' + encodeURIComponent(domain);
    if (newTab) { window.open(url, '_blank', 'noopener,noreferrer'); return; }
    closeAdmin(false);
    location.assign(url);
  }
  const fold = (value: string) => value.normalize('NFKC').toLowerCase();
  const match = (domain: string, query: string) => !query ||
    [domain, directoryNames.get(domain) ?? '', prefs.get(domain)?.name ?? ''].some(value => fold(value).includes(query));
  function updateAdmin() {
    const a = admin;
    if (!a) return;
    const changed = (domain: string) => !a.busy && tenant.sig(prefs.get(domain)) !== a.base.get(domain);
    const lock = a.stale || a.busy;
    const valid = validStyle(a.style);
    const query = fold(search.value.trim());
    const focused = shadow.activeElement as HTMLButtonElement | null;
    if (drag && (lock || !a.reorder || !storageReady)) endDrag();
    // Another tab's order is applied in place, so pending edits, selections and inputs stay as they are.
    const sequence = tenant.orderedDomains(rows.keys(), order);
    if (sequence.some((domain, i) => list.children[i] !== rows.get(domain)!.li))
      list.replaceChildren(...sequence.map(domain => rows.get(domain)!.li));
    let visibleRows = 0;
    for (const [domain, row] of rows) {
      const name = directoryNames.get(domain) ?? '';
      row.directory.textContent = name; row.directory.hidden = !name;
      row.li.hidden = !match(domain, query);
      if (row.li.hidden) a.selected.delete(domain); else visibleRows++;
    }
    search.disabled = lock || !!a.target || a.reorder;
    // Moving among a filtered subset would be ambiguous, so the mode needs the full list.
    reorderButton.disabled = lock || !!a.target || !!query || !storageReady;
    reorderButton.setAttribute('aria-pressed', String(a.reorder));
    reorderNote.textContent = a.reorder ? a.note || (a.stale ? STALE : a.done || t('reorderHint')) : query ? t('reorderFiltered') : '';
    reorderNote.hidden = !reorderNote.textContent;
    editor.hidden = a.reorder;
    emptyList.hidden = visibleRows > 0;
    emptyList.textContent = t(rows.size ? 'noSearchResults' : 'emptyList');
    const targets = a.target ? [a.target] : [...a.selected].sort();
    const conflict = targets.some(changed);
    for (const [domain, row] of rows) {
      const saved = prefs.get(domain), moved = changed(domain);
      const preview = !moved && (a.target === domain || (!a.target && a.picked && a.selected.has(domain)));
      paint(row.chip, preview && valid ? a.style : saved?.style);
      row.name.textContent = (a.target === domain ? adminName.value.trim() : saved?.name) || t('noLabel');
      row.note.textContent = moved ? t('changedElsewhere') : preview ? t('previewUnsaved') :
        domain === current?.domain ? t('currentDirectory') : '';
      row.note.classList.toggle('warn', moved);
      row.note.hidden = !row.note.textContent;
      row.check.checked = a.selected.has(domain);
      row.check.disabled = row.edit.disabled = lock || !!a.target || moved || a.reorder;
      row.newTab.disabled = row.edit.disabled;
      row.switchTo.disabled = row.edit.disabled || domain === current?.domain || (a.picked && a.selected.size > 0);
      // Reordering swaps the row actions for the drag handle and two arrows so narrow rows do not get more crowded.
      row.check.hidden = row.edit.hidden = row.switchTo.hidden = row.newTab.hidden = a.reorder;
      row.grip.hidden = row.up.hidden = row.down.hidden = !a.reorder;
      row.grip.classList.toggle('off', lock || !storageReady);
      const at = sequence.indexOf(domain);
      row.up.disabled = lock || !storageReady || at === 0;
      row.down.disabled = lock || !storageReady || at === sequence.length - 1;
    }
    if (focused && list.contains(focused)) keepFocus(focused);
    editorTarget.textContent = a.target ? t('editTarget', a.target) :
      targets.length ? t('bulkTargets', targets.length, targets.join(', ')) : t('bulkNone');
    adminNameField.hidden = adminRemove.hidden = adminCancel.hidden = !a.target;
    adminSave.textContent = a.target ? t('save') : t('applySelected', targets.length);
    const off = lock || !targets.length;
    adminName.disabled = off;
    adminStyle.state(a.target || a.picked ? a.style : null, off, lock);
    adminSave.disabled = off || conflict || !valid || (!a.target && !a.picked) || !storageReady;
    adminRemove.disabled = off || conflict || !storageReady;
    adminMessage.textContent = a.note || (a.stale ? STALE : conflict ? CONFLICT : !valid ? INVALID : a.done);
    adminMessage.classList.toggle('ok', !a.note && !a.stale && !conflict && valid && !!a.done);
    adminMessage.hidden = !adminMessage.textContent;
  }
  function startEdit(domain: string) {
    const a = admin, saved = prefs.get(domain);
    if (!a || a.stale || a.busy || a.target || !saved || tenant.sig(saved) !== a.base.get(domain)) return;
    a.target = domain; a.style = saved.style; a.done = '';
    adminName.value = saved.name; adminStyle.show(saved.style);
    updateAdmin(); adminName.focus();
  }
  // Rearranging rows drops focus and an edge disables the pressed arrow; keep focus on the same row when possible.
  function keepFocus(el: HTMLButtonElement) {
    const row = [...rows.values()].find(r => r.li.contains(el));
    if (!row || admin?.busy) return;
    const target = [el, row.up, row.down].find(b => !b.disabled && !b.hidden) ?? adminPanel;
    if (shadow.activeElement !== target) target.focus();
  }
  // The order the user is looking at, which is what a click or drop refers to.
  const shown = () => [...list.children].map(li => (li as HTMLElement).dataset.domain!);
  const sameOrder = (x: readonly string[], y: readonly string[]) => x.join('\n') === y.join('\n');
  // Single order write path for arrows and drops. `seen` is taken before anything can re-render the list.
  async function saveOrder(domain: string, seen: string[], next: string[], done: string, part: 'up' | 'down' | null) {
    const a = admin;
    if (!a || a.busy || !a.reorder || !storageReady || !rows.has(domain)) return;
    transition();
    if (a.stale || !tenant.same(a.context, read())) { a.stale = true; updateAdmin(); return; }
    // The list was re-sorted under the pointer (e.g. another tab's order arrived); the user must look again.
    if (!sameOrder(shown(), seen)) { a.note = t('orderChanged'); a.done = ''; updateAdmin(); return; }
    // Saving disables the arrows; parking focus on the panel shows afterwards whether the user moved it elsewhere.
    const fromRow = !!part && rows.get(domain)!.li.contains(shadow.activeElement);
    if (fromRow) adminPanel.focus();
    a.busy = true; a.note = a.done = ''; updateAdmin();
    const live = () => admin === a && a.reorder && !a.stale && tenant.same(a.context, read());
    let result = await tenant.saveDomainOrder(chrome.storage.local, seen, next, live);
    if (result === 'changed') {
      // Refuse, then show the authoritative list; its change events may not have arrived yet.
      try { if (await reload(live)) refreshRows(a); } catch { result = 'error'; }
    }
    a.busy = false;
    if (result === 'stale') a.stale = true;
    if (result === 'error') a.note = t('changeFailed');
    if (result === 'changed') a.note = t('orderChanged');
    if (result === 'ok') a.done = done; // onChanged owns the current order, including newer writes from another tab.
    if (admin !== a) return;
    updateAdmin();
    const row = rows.get(domain);
    if (fromRow && row && shadow.activeElement === adminPanel) keepFocus(part === 'up' ? row.up : row.down);
  }
  function move(domain: string, offset: -1 | 1) {
    const row = rows.get(domain), seen = shown(), at = seen.indexOf(domain);
    if (!row || (offset < 0 ? row.up : row.down).disabled || at < 0 || !seen[at + offset]) return;
    const next = [...seen];
    [next[at], next[at + offset]] = [next[at + offset], next[at]];
    return saveOrder(domain, seen, next, t(offset < 0 ? 'movedUp' : 'movedDown', domain), offset < 0 ? 'up' : 'down');
  }
  // Rows another tab added or removed join or leave the manager; their base is what is now on screen.
  function refreshRows(a: Admin) {
    let changed = false;
    for (const domain of [...a.base.keys()]) {
      if (!prefs.has(domain)) { a.base.delete(domain); a.selected.delete(domain); changed = true; }
    }
    for (const [domain, pref] of prefs) {
      if (!a.base.has(domain)) { a.base.set(domain, tenant.sig(pref)); changed = true; }
    }
    if (changed) buildRows();
  }
  let duringReload: Map<string, unknown> | null = null;
  async function reload(live: () => boolean) {
    const changes = duringReload = new Map();
    try {
      const data = await chrome.storage.local.get(null);
      if (duringReload !== changes || !live()) return false;
      for (const [key, value] of changes) data[key] = value;
      for (const domain of [...prefs.keys()]) if (!(tenant.key + domain in data)) put(tenant.key + domain, undefined);
      if (!(tenant.orderKey in data)) order = undefined;
      for (const [key, value] of Object.entries(data)) put(key, value);
      return true;
    } finally {
      if (duringReload === changes) duringReload = null;
    }
  }

  // Pointer drag. Cancelling (pointercancel, releasing outside the list or where it started) saves nothing.
  let drag: {domain:string; pointerId:number; seen:string[]; x:number; y:number; slot:number | null; frame:number} | null = null;
  function startDrag(domain: string, grip: HTMLElement, event: PointerEvent) {
    const a = admin;
    if (event.button !== 0 || drag || !a || !a.reorder || a.busy || a.stale || !storageReady) return;
    event.preventDefault(); // no text selection or native drag while moving
    // A pointer that is already released cannot be captured; the drag then just ends on its own events.
    try { grip.setPointerCapture(event.pointerId); } catch {}
    drag = {domain, pointerId:event.pointerId, seen:shown(), x:event.clientX, y:event.clientY, slot:null, frame:requestAnimationFrame(autoScroll)};
    rows.get(domain)!.li.classList.toggle('dragging', true);
  }
  function clearLine() {
    for (const {li} of rows.values()) { li.classList.toggle('drop-before', false); li.classList.toggle('drop-after', false); }
  }
  function dragTo(x: number, y: number) {
    const d = drag!;
    d.x = x; d.y = y; d.slot = null; clearLine();
    const box = list.getBoundingClientRect(), items = d.seen.map(domain => rows.get(domain)?.li);
    if (d.x < box.left || d.x > box.right || d.y < box.top || d.y > box.bottom || items.some(li => !li)) return;
    // Insert before the first row whose middle is below the pointer.
    let slot = items.findIndex(li => { const r = li!.getBoundingClientRect(); return d.y < r.top + r.height / 2; });
    if (slot < 0) slot = items.length;
    const from = d.seen.indexOf(d.domain);
    if (slot === from || slot === from + 1) return;
    d.slot = slot;
    if (slot < items.length) items[slot]!.classList.toggle('drop-before', true);
    else items[slot - 1]!.classList.toggle('drop-after', true);
  }
  // Holding the pointer near an edge keeps scrolling a long list.
  function autoScroll() {
    if (!drag) return;
    const box = list.getBoundingClientRect();
    const step = drag.y < box.top + 24 ? -8 : drag.y > box.bottom - 24 ? 8 : 0;
    if (step && drag.x >= box.left && drag.x <= box.right) {
      list.scrollTop += step;
      dragTo(drag.x, drag.y);
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }
  function drop(event: PointerEvent) {
    dragTo(event.clientX, event.clientY);
    const d = drag!, slot = d.slot;
    endDrag();
    if (slot === null) return;
    const next = d.seen.filter(domain => domain !== d.domain);
    const at = slot > d.seen.indexOf(d.domain) ? slot - 1 : slot;
    next.splice(at, 0, d.domain);
    void saveOrder(d.domain, d.seen, next, t('movedTo', d.domain, at + 1, next.length), null);
  }
  function endDrag() {
    if (!drag) return;
    cancelAnimationFrame(drag.frame);
    rows.get(drag.domain)?.li.classList.toggle('dragging', false); clearLine();
    drag = null;
  }

  function render() {
    if (!current) {
      endDrag();
      if (host.isConnected) host.remove();
      if (document.adoptedStyleSheets.includes(layout))
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== layout);
      return;
    }
    const pref = setting(current);
    bar.classList.toggle('stripe', pref?.style === 'stripe');
    bar.style.backgroundColor = pref && pref.style !== 'stripe' ? pref.style : '';
    bar.style.color = pref && pref.style !== 'stripe' ? tenant.foreground(pref.style) : '';
    // Registered/unregistered are told apart by the alias and the Settings / + Register button; only uncertainty gets a badge.
    badge.textContent = !current.domain ? t('unverified') :
      !storageReady ? (storageFailed ? t('storageError') : t('loading')) : '';
    badge.hidden = !badge.textContent;
    const domain = find('.readout code'), directory = find('.readout span'), alias = find('.alias');
    domain.title = domain.textContent = current.domain || t('domainUnknown');
    directory.title = directory.textContent = current.name || t('directoryUnknown');
    alias.title = alias.textContent = pref?.name || '';
    alias.hidden = !pref?.name;
    manageLabel.textContent = pref ? t('settings') : t('register');
    // SVG elements have no .hidden property; toggle the attribute.
    plusIcon.toggleAttribute('hidden', !!pref); settingsIcon.toggleAttribute('hidden', !pref);
    manage.disabled = adminButton.disabled = moreManage.disabled = moreAdmin.disabled = more.disabled = !current.domain || !storageReady;
    moreManage.textContent = manageLabel.textContent;
    // The menu exists only in the narrow layout and only while its actions are available.
    if (more.disabled || !rendered(more)) closeMore();
    manage.title = !current.domain ? t('registerBlocked') :
      storageFailed ? t('storageLoadFailed') : '';
    if (host.parentElement !== document.documentElement) document.documentElement.append(host);
    if (!document.adoptedStyleSheets.includes(layout)) document.adoptedStyleSheets.push(layout);
    updatePanel(); updateAdmin();
  }
  function read() {
    const next = tenant.read();
    // Location is only a transition signal, never a source of tenant identity.
    if (heldDomain && next?.domain === heldDomain) return {...next, name:'', domain:null};
    if (next?.domain) heldDomain = null;
    return next;
  }
  function sync() {
    const next = read();
    if (next?.account !== current?.account || next?.domain !== current?.domain) closeMore();
    if (edit && !tenant.same(edit.context,next)) edit.stale = true;
    if (admin && !tenant.same(admin.context,next)) admin.stale = true;
    current = next;
    if (next?.domain) lastVerifiedDomain = next.domain;
    if (storageReady && next?.domain && next.name && prefs.has(next.domain)) {
      const name = next.name.slice(0, 256);
      // Storage changes from another tab are not new observations of this tab's Portal.
      if (observedDirectoryNames.get(next.domain) !== name) {
        observedDirectoryNames.set(next.domain, name);
        if (directoryNames.get(next.domain) !== name) {
          directoryNames.set(next.domain, name);
          void chrome.storage.local.set({[directoryNameKey + next.domain]:name}).catch(() => {});
        }
      }
    }
    render();
  }
  function schedule() {
    if (queued) return;
    queued = true; queueMicrotask(() => { queued = false; sync(); });
  }
  function routeScope(url: URL) {
    const hash = url.hash.match(/^#@([^/]+)(?:\/|$)/)?.[1];
    return tenant.domain(hash) ?? hash ?? url.searchParams.get('tenant');
  }
  function directorySettings(url: URL) {
    return routeScope(url) === null && /^#settings\/directory\/?$/i.test(url.hash);
  }
  function transition() {
    const next = new URL(location.href), scope = routeScope(next);
    const wasSettings = directorySettings(observedURL);
    // Opening settings is not a switch. Returning to the same URL scope is likewise
    // neutral unless a different verified domain appeared in settings. Editor staleness
    // still considers the account node, independently of this navigation guard.
    if (directorySettings(next)) {
      if (!wasSettings) directoryEntryDomain = current?.domain ?? null;
    } else {
      let previousDomain = current?.domain ?? lastVerifiedDomain;
      let changedInSettings = false;
      if (wasSettings && scope !== null && scope === observedScope && directoryEntryDomain) {
        const live = tenant.read();
        if (live?.domain && live.domain !== directoryEntryDomain) previousDomain = live.domain;
        changedInSettings = previousDomain !== null && previousDomain !== directoryEntryDomain;
      }
      const query = next.searchParams.get('tenant');
      const hashDomain = query === null && next.hash.startsWith('#@') ? tenant.domain(scope) : null;
      // Ordinary routes can add or drop the current tenant's hash. Only a conflicting
      // route or an explicit tenant query change holds old evidence. Rendering still
      // reads the account field anew; URL tokens and cached domains cannot verify it.
      const differentScope = scope !== null && scope !== observedScope && (hashDomain === null || hashDomain !== previousDomain);
      if (query !== observedQuery || differentScope || changedInSettings) {
        heldDomain ??= previousDomain;
        invalidate();
      }
      observedScope = scope;
      observedQuery = query;
      directoryEntryDomain = null;
    }
    observedURL = next;
    sync();
  }

  manage.addEventListener('click', () => {
    if (edit) { close(); return; }
    closeAdmin(false);
    sync(); if (!current || current.domain === null || !storageReady) return;
    const pref = setting(current);
    edit = {context:current, base:tenant.sig(pref), style:pref?.style || '#1565C0', stale:false, busy:false, note:''};
    find('.target').textContent = t('targetDomain', current.domain);
    inputName.value = pref?.name || '';
    style.show(edit.style);
    panel.hidden = false; manage.setAttribute('aria-expanded','true');
    updatePanel(); inputName.focus();
  });
  find('.close').addEventListener('click', () => close());
  adminButton.addEventListener('click', () => {
    if (admin) { closeAdmin(); return; }
    close(false);
    sync(); if (!current || current.domain === null || !storageReady) return;
    admin = {context:current, base:new Map([...prefs].map(([domain, pref]) => [domain, tenant.sig(pref)])),
      selected:new Set(), target:null, style:'#1565C0', picked:false, stale:false, busy:false, reorder:false, note:'', done:''};
    search.value = ''; adminStyle.show(admin.style); buildRows();
    adminPanel.hidden = false; adminButton.setAttribute('aria-expanded','true');
    updateAdmin(); adminPanel.focus();
  });
  more.addEventListener('click', () => {
    if (!moreMenu.hidden) { closeMore(true); return; }
    close(false); closeAdmin(false);
    moreMenu.hidden = false; more.setAttribute('aria-expanded', 'true');
    moreManage.focus();
  });
  // Menu items reuse the existing buttons, so locks and save paths stay identical.
  moreManage.addEventListener('click', () => { closeMore(); manage.click(); });
  moreAdmin.addEventListener('click', () => { closeMore(); adminButton.click(); });
  moreMenu.addEventListener('keydown', event => {
    const key = (event as KeyboardEvent).key, items = [moreManage, moreAdmin].filter(item => !item.disabled);
    if (key === 'Tab') { closeMore(); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key) || !items.length) return;
    event.preventDefault();
    const at = items.indexOf(shadow.activeElement as HTMLButtonElement);
    const next = key === 'Home' ? 0 : key === 'End' ? items.length - 1 :
      (at + (key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
    items[next].focus();
  });
  find('.admin-close').addEventListener('click', () => closeAdmin());
  adminCancel.addEventListener('click', () => {
    if (!admin || admin.busy) return;
    admin.target = null; admin.picked = false; admin.done = ''; updateAdmin();
  });
  reorderButton.addEventListener('click', () => {
    if (!admin || reorderButton.disabled) return;
    admin.reorder = !admin.reorder; admin.note = admin.done = ''; updateAdmin();
  });
  adminName.addEventListener('input', () => updateAdmin());
  search.addEventListener('input', () => { if (admin) admin.note = ''; updateAdmin(); });
  shadow.addEventListener('keydown', event => {
    if ((event as KeyboardEvent).key !== 'Escape' || !(edit || admin || !moreMenu.hidden)) return;
    event.stopPropagation();
    if (!moreMenu.hidden) { closeMore(true); return; }
    close(); closeAdmin();
  });
  document.addEventListener('pointerdown', event => {
    if (!event.composedPath().includes(host)) { close(false); closeAdmin(false); closeMore(); }
  }, true);

  // Single write path. Re-reads the keys needed for edits or the full membership for a registration,
  // then re-checks the active tenant and refuses if any edit target no longer matches what the user saw.
  // shortcut: chrome.storage has no compare-and-set; a write landing between get and set/remove can still be lost.
  async function commit(base: ReadonlyMap<string,string>, next: ReadonlyMap<string,TenantPreference | null>, live: () => boolean) {
    const key = (domain: string) => tenant.key + domain;
    try {
      const candidates = [...next].filter(([domain, value]) => value && base.get(domain) === tenant.sig(undefined)).map(([domain]) => domain);
      const stored = await chrome.storage.local.get(candidates.length ? null : [...next.keys()].map(key));
      if (!live()) return 'stale';
      if ([...next.keys()].some(domain => tenant.sig(stored[key(domain)]) !== (base.get(domain) ?? '-'))) return 'conflict';
      const removed = [...next].filter(([, value]) => !value).map(([domain]) => key(domain));
      const written: Record<string,unknown> = Object.fromEntries([...next].filter(([, value]) => value).map(([domain, value]) => [key(domain), value]));
      // Once the user has saved an order, new registrations join its end in the order they were made instead of
      // being sorted in; without a saved order the alphabetical default stays.
      const saved = stored[tenant.orderKey];
      if (candidates.length && Array.isArray(saved)) {
        const registered = tenant.registeredDomains(stored).filter(domain => next.get(domain) !== null);
        written[tenant.orderKey] = [...tenant.orderedDomains(registered, saved), ...candidates];
      }
      for (const [domain, value] of next) {
        const color = value?.style.toUpperCase(), before = stored[key(domain)];
        if (color && customColor(color) && !savedColors.has(color) &&
            (!tenant.valid(before) || before.style.toUpperCase() !== color)) written[paletteKey + color] = true;
      }
      // A domain-specific key also prevents concurrent writes to other tenant entries from being lost.
      if (removed.length) {
        const clearedNames = [...next].filter(([domain, value]) => !value && directoryNames.has(domain))
          .map(([domain]) => directoryNameKey + domain);
        await chrome.storage.local.remove([...removed, ...clearedNames]);
      }
      if (Object.keys(written).length) await chrome.storage.local.set(written);
      for (const [domain, value] of next) if (value) prefs.set(domain, value); else prefs.delete(domain);
      return 'ok';
    } catch { return 'error'; }
  }

  async function change(deleteEntry: boolean) {
    if (!edit || edit.busy || !storageReady) return;
    transition();
    const session = edit;
    if (session.stale || !tenant.same(session.context,read())) {
      session.stale = true; updatePanel(); return;
    }
    const input = {name:inputName.value.trim(), style:session.style};
    const value = deleteEntry ? null : tenant.valid(input) ? input : undefined;
    if (value === undefined) return;
    const domain = session.context.domain;
    session.busy = true; session.note = ''; updatePanel();
    const result = await commit(new Map([[domain, session.base]]), new Map([[domain, value]]),
      () => edit === session && !session.stale && tenant.same(session.context, read()));
    session.busy = false;
    if (result === 'ok') { if (edit === session) close(); sync(); return; }
    session.stale = true;
    session.note = result === 'conflict' ? CONFLICT : result === 'error' ? t('changeFailed') : '';
    if (edit === session) updatePanel();
  }
  save.addEventListener('click', () => void change(false));
  remove.addEventListener('click', () => void change(true));

  async function apply(deleteEntry: boolean) {
    const a = admin;
    if (!a || a.busy || !storageReady) return;
    transition();
    if (a.stale || !tenant.same(a.context, read())) { a.stale = true; updateAdmin(); return; }
    const domains = a.target ? [a.target] : [...a.selected];
    if (!domains.length || (!a.target && (deleteEntry || !a.picked))) return;
    const next = new Map<string,TenantPreference | null>();
    for (const domain of domains) {
      const saved = prefs.get(domain);
      if (!saved || tenant.sig(saved) !== a.base.get(domain)) { updateAdmin(); return; }
      // Bulk changes only the color/pattern; each tenant keeps its own saved name.
      const input = {name:a.target ? adminName.value.trim() : saved.name, style:a.style};
      const value = deleteEntry ? null : tenant.valid(input) ? input : undefined;
      if (value === undefined) return;
      next.set(domain, value);
    }
    a.busy = true; a.note = a.done = ''; updateAdmin();
    let selectionChanged = false;
    const result = await commit(a.base, next, () => {
      if (admin !== a || a.stale || !tenant.same(a.context, read())) return false;
      const query = fold(search.value.trim());
      selectionChanged = !a.target && domains.some(domain => !a.selected.has(domain) || !match(domain, query));
      return !selectionChanged;
    });
    a.busy = false;
    if (selectionChanged) { a.note = t('selectionChanged'); updateAdmin(); return; }
    if (result === 'ok') {
      for (const [domain, value] of next) {
        if (value) a.base.set(domain, tenant.sig(value)); else { a.base.delete(domain); a.selected.delete(domain); }
      }
      a.done = deleteEntry ? t('deleted', domains[0]) : a.target ? t('saved', domains[0]) : t('appliedCount', domains.length);
      if (!a.target) a.selected.clear();
      a.target = null; a.picked = false;
      if (deleteEntry) buildRows();
      sync(); return;
    }
    a.stale = true;
    a.note = result === 'conflict' ? CONFLICT : result === 'error' ? t('changeFailed') : '';
    if (admin === a) updateAdmin();
  }
  adminSave.addEventListener('click', () => void apply(false));
  adminRemove.addEventListener('click', () => void apply(true));

  function put(key: string, value: unknown) {
    if (key === tenant.orderKey) { order = value; return; }
    if (key.startsWith(directoryNameKey)) {
      const domain = key.slice(directoryNameKey.length);
      if (tenant.domain(domain) !== domain) return;
      if (typeof value === 'string' && value.length <= 256 && value.trim()) directoryNames.set(domain, value);
      else directoryNames.delete(domain);
      return;
    }
    if (key.startsWith(paletteKey)) {
      const color = key.slice(paletteKey.length);
      if (color === color.toUpperCase() && customColor(color)) {
        if (value === true) savedColors.add(color); else savedColors.delete(color);
      }
      return;
    }
    if (!key.startsWith(tenant.key)) return;
    const domain = key.slice(tenant.key.length);
    if (tenant.domain(domain) !== domain) return;
    if (tenant.valid(value)) prefs.set(domain,value);
    else { prefs.delete(domain); observedDirectoryNames.delete(domain); }
  }
  const duringLoad = new Map<string,unknown>();
  chrome.storage.onChanged.addListener((changes,area) => {
    if (area !== 'local') return;
    for (const [key,{newValue}] of Object.entries(changes)) {
      if (!storageReady) duringLoad.set(key,newValue);
      duringReload?.set(key,newValue);
      put(key,newValue);
    }
    schedule();
  });
  chrome.storage.local.get(null).then(data => {
    for (const [key,value] of Object.entries(data)) put(key,value);
    for (const [key,value] of duringLoad) put(key,value);
    duringLoad.clear(); storageReady = true; sync();
  }).catch(() => { storageFailed = true; sync(); });

  window.addEventListener('hashchange', transition);
  window.addEventListener('popstate', transition);
  window.addEventListener('focus', transition);
  window.addEventListener('pageshow', transition);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') transition();
  });
  // Responsive CSS can show or hide the account text without any DOM mutation.
  window.addEventListener('resize', schedule);
  const hasAccount = (node: Node) => node instanceof Element &&
    (node.matches(tenant.accountSelector) || node.querySelector(tenant.accountSelector) !== null);
  const observer = new MutationObserver(records => {
    if (location.href !== observedURL.href) { transition(); return; }
    const context = current;
    if (!context || !context.account.isConnected || records.some(r =>
      context.account.contains(r.target) ||
      (r.type === 'characterData' && !!r.target.parentElement?.closest(tenant.accountSelector)) ||
      [...r.addedNodes].some(n => n !== host && n.nodeType === 1) ||
      [...r.removedNodes].some(hasAccount) ||
      (r.type === 'attributes' && (r.target.contains(context.account) || hasAccount(r.target) ||
        (r.attributeName === 'class' && /(?:^|\s)fxs-avatarmenu-(?:tenant|username)(?:\s|$)/.test(r.oldValue ?? ''))))
    )) schedule();
  });
  observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributeOldValue:true,
    attributes:true,attributeFilter:['aria-label','aria-hidden','hidden','inert','class','style','role']});
  sync();
})();
