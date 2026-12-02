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
      --neutral:light-dark(#4b525c,#3a3f46); --font:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Hiragino Sans",sans-serif; }
    * { box-sizing:border-box; } [hidden] { display:none !important; }
    button,input { font:inherit; } button { cursor:pointer; } button:disabled { cursor:default; }
    .icon { width:16px; height:16px; flex:none; fill:none; stroke:currentColor; stroke-width:1.3; stroke-linecap:round; stroke-linejoin:round; }

    .bar { position:relative; min-height:40px; padding:4px 8px 4px 12px; display:flex; gap:10px; align-items:center;
      background:var(--neutral); color:#fff; font:13px/1.3 var(--font); box-shadow:inset 0 -1px 0 rgb(0 0 0 / .28); }
    /* Hatch whenever registration is unavailable (unverified or loading), so "unknown" differs from "unregistered" beyond text. */
    .bar:not(.stripe):has(.manage:disabled) { background-image:repeating-linear-gradient(135deg,rgb(255 255 255 / .08) 0 6px,transparent 6px 12px); }
    .bar.stripe,.swatch.stripe { background:repeating-linear-gradient(135deg,#facc15 0 12px,#111 12px 24px); color:#111; }
    .bar :focus-visible { outline:2px solid currentColor; outline-offset:2px; }
    .badge { flex:none; display:inline-flex; align-items:center; min-height:22px; padding:0 9px; border-radius:11px; white-space:nowrap;
      font-size:12px; font-weight:600; border:1px solid color-mix(in srgb,currentColor 55%,transparent);
      background:color-mix(in srgb,currentColor 12%,transparent); }
    .readout { flex:0 1 auto; min-width:0; display:flex; flex-wrap:wrap; column-gap:8px; align-items:baseline; overflow-wrap:anywhere; }
    .readout code { font:600 14px/1.25 "Cascadia Mono",ui-monospace,SFMono-Regular,Menlo,monospace; }
    .readout span { font-size:12px; }
    .alias { flex:0 0 auto; max-width:min(16em,40%); padding:2px 10px; border-radius:4px; font-weight:700; overflow-wrap:break-word;
      background:color-mix(in srgb,currentColor 14%,transparent); box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 40%,transparent); }
    .control { margin-inline-start:auto; flex:none; position:relative; display:flex; align-items:center; }
    .manage { display:inline-flex; align-items:center; min-height:28px; padding:0 10px 0 30px; border-radius:4px; color:inherit; font-weight:600;
      border:1px solid color-mix(in srgb,currentColor 50%,transparent); background:color-mix(in srgb,currentColor 10%,transparent); }
    .manage:hover:not(:disabled) { background:color-mix(in srgb,currentColor 20%,transparent); }
    .manage:disabled, .control:has(.manage:disabled) .manage-icon { opacity:.6; }
    .manage-icon { position:absolute; inset-inline-start:10px; top:50%; translate:0 -50%; pointer-events:none; }
    .bar.stripe :is(.readout,.badge,.alias,.manage) { background:#facc15; color:#111; border:1px solid #111; box-shadow:none; }
    .bar.stripe :is(.readout,.alias) { padding:2px 8px; border-radius:4px; }
    .bar.stripe .lead { display:none; }

    .popover { position:absolute; inset-inline-end:0; top:calc(100% + 6px); z-index:1; width:min(360px,calc(100vw - 16px));
      max-height:calc(100dvh - 56px); overflow:auto; padding:16px; display:grid; gap:12px; text-align:start;
      background:var(--surface); color:var(--text); border:1px solid var(--stroke); border-radius:8px;
      box-shadow:0 8px 16px rgb(0 0 0 / .14),0 0 2px rgb(0 0 0 / .12); font:13px/1.4 var(--font); }
    .popover :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    .head { display:flex; align-items:center; gap:8px; color:var(--accent); }
    .head h2 { margin:0; font-size:15px; font-weight:600; color:var(--text); }
    .target { margin:0; padding:6px 10px; border-radius:4px; background:var(--subtle); font-size:12px; overflow-wrap:anywhere; }
    .field { display:grid; gap:6px; } .label { font-size:12px; font-weight:600; color:var(--muted); }
    .name,.hex { height:32px; padding:0 10px; border-radius:4px; color:var(--text); background:var(--surface);
      border:1px solid var(--stroke); border-bottom-color:var(--muted); }
    .name { display:block; width:100%; } .hex { width:8.5em; font-family:"Cascadia Mono",ui-monospace,Menlo,monospace; }
    .name:focus,.hex:focus { border-bottom:2px solid var(--accent); }
    .presets,.custom,.actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    .swatch { width:28px; height:28px; padding:0; border-radius:4px; border:1px solid rgb(0 0 0 / .25); }
    .swatch[aria-pressed=true] { outline:2px solid var(--accent); outline-offset:2px; box-shadow:inset 0 0 0 2px var(--surface); }
    .custom label { display:inline-flex; align-items:center; gap:6px; font-size:12px; color:var(--muted); }
    input[type=color] { width:32px; height:32px; padding:2px; border:1px solid var(--stroke); border-radius:4px; background:var(--surface); }
    .error { margin:0; padding:8px 10px; border-radius:4px; font-weight:600; border-inline-start:3px solid var(--danger);
      background:color-mix(in srgb,var(--danger) 10%,var(--surface)); }
    .actions { padding-top:4px; } .actions .close { margin-inline-start:auto; }
    .actions button { min-height:32px; padding:0 14px; border-radius:4px; font-weight:600;
      color:var(--text); background:var(--surface); border:1px solid var(--stroke); }
    .actions button:hover:not(:disabled) { background:var(--subtle); }
    .actions .save { color:#fff; background:var(--brand); border-color:transparent; }
    .actions .save:hover:not(:disabled) { background:var(--brand-hover); }
    .actions .remove { color:var(--danger); }
    .actions button:disabled { opacity:.45; }
    @media (max-width:480px) {
      .bar { display:grid; grid-template-columns:max-content minmax(0,1fr) max-content; gap:4px 6px; padding-inline:8px 6px; }
      .lead { display:none; } .badge { grid-area:1 / 1; padding:0 7px; }
      .readout { grid-area:1 / 2; display:block; }
      .readout :is(code,span),.alias { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .readout code { font-size:13px; }
      .alias { grid-area:2 / 2 / 3 / 4; justify-self:start; max-width:100%; }
      .control { grid-area:1 / 3; justify-self:end; }
      .manage { padding-inline:28px 8px; } .manage-icon { inset-inline-start:8px; }
    }
  `);
  shadow.adoptedStyleSheets = [sheet];
  // Decorative outline icons are inline SVG (aria-hidden) so the page needs no external assets.
  shadow.innerHTML = `<div class="bar" role="region" aria-label="現在のAzureディレクトリ">
    <span class="badge"></span>
    <svg class="icon lead" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 13.5h11M3.5 13.5V3.5l5-1.5v11.5M8.5 5.5l4 1v7M5.5 5.5h1M5.5 8h1M5.5 10.5h1M10.5 8.5h.5M10.5 11h.5"/></svg>
    <span class="readout"><code></code><span></span></span><span class="alias"></span>
    <div class="control">
      <svg class="icon manage-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 4.5h7M12.5 4.5h1M2.5 11.5h1M6.5 11.5h7"/><circle cx="11" cy="4.5" r="1.5"/><circle cx="5" cy="11.5" r="1.5"/></svg>
      <button class="manage" type="button" aria-expanded="false" aria-controls="azure-tenant-settings">管理</button>
      <section class="popover" id="azure-tenant-settings" role="region" aria-label="テナント設定" hidden>
        <div class="head"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2a6 6 0 1 0 0 12c.9 0 1.2-.6 1-1.3-.3-.8.2-1.7 1.1-1.7H12a2 2 0 0 0 2-2A6 6 0 0 0 8 2z"/><circle cx="5" cy="7" r=".8"/><circle cx="7.5" cy="4.8" r=".8"/><circle cx="10.5" cy="5.6" r=".8"/></svg>
          <h2>テナントの表示設定</h2></div>
        <p class="target"></p>
        <label class="field"><span class="label">表示名（任意）</span><input class="name" maxlength="64" placeholder="例: 本番 PROD"></label>
        <div class="field"><span class="label">色・柄</span><div class="presets" role="group" aria-label="色・柄プリセット"></div></div>
        <div class="custom"><label>任意色 <input type="color"></label><label>カラーコード <input class="hex" maxlength="7" placeholder="#RRGGBB" spellcheck="false"></label></div>
        <p class="error" role="status" hidden></p>
        <div class="actions"><button class="save" type="button">保存</button><button class="remove" type="button">削除</button><button class="close" type="button">閉じる</button></div>
      </section>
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
  type Edit = {context:VerifiedContext; style:string; stale:boolean; busy:boolean};
  const prefs = new Map<string,TenantPreference>();
  let current: TenantContext | null = null;
  let edit: Edit | null = null;
  let routeHold: VerifiedContext | null = null;
  let storageReady = false, storageFailed = false, queued = false, observedURL = new URL(location.href);

  const swatches = tenant.presets.map(([label, style]) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'swatch'; el.title = label;
    el.setAttribute('aria-label', label); el.dataset.style = style;
    if (style === 'stripe') el.classList.add('stripe'); else el.style.background = style;
    el.addEventListener('click', () => {
      if (!edit || edit.stale) return;
      edit.style = style;
      if (style !== 'stripe') { hex.value = style; picker.value = style; }
      updatePanel();
    });
    find('.presets').append(el);
    return el;
  });

  function setting(value: TenantContext) { return value.domain === null ? undefined : prefs.get(value.domain); }
  function invalidate() { if (edit) edit.stale = true; }
  function updatePanel(message = '') {
    if (!edit) return;
    const valid = edit.style === 'stripe' || tenant.hex.test(edit.style);
    const disabled = edit.stale || edit.busy;
    inputName.disabled = picker.disabled = hex.disabled = disabled;
    save.disabled = disabled || !valid || !storageReady;
    remove.disabled = disabled || !storageReady;
    remove.hidden = !prefs.has(edit.context.domain);
    for (const el of swatches) {
      el.disabled = disabled;
      el.setAttribute('aria-pressed', String(el.dataset.style === edit.style));
    }
    error.textContent = edit.stale ? 'ディレクトリが変わったか確認できなくなりました。閉じて開き直してください。' :
      message || (valid ? '' : '#RRGGBB 形式で入力してください。');
    error.hidden = !error.textContent;
  }
  function close(restoreFocus = true) {
    edit = null; panel.hidden = true; manage.setAttribute('aria-expanded', 'false');
    if (restoreFocus && !manage.disabled && host.isConnected) manage.focus();
  }
  function render() {
    if (!current) {
      if (host.isConnected) host.remove();
      if (document.adoptedStyleSheets.includes(layout))
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== layout);
      return;
    }
    const pref = setting(current);
    bar.classList.toggle('stripe', pref?.style === 'stripe');
    bar.style.backgroundColor = pref && pref.style !== 'stripe' ? pref.style : '';
    bar.style.color = pref && pref.style !== 'stripe' ? tenant.foreground(pref.style) : '';
    find('.badge').textContent = !current.domain ? '？ 未確認' :
      !storageReady ? (storageFailed ? '？ 設定を取得できません' : '… 確認中') :
      pref ? '◆ 登録済' : '○ 未登録';
    const domain = find('.readout code'), directory = find('.readout span'), alias = find('.alias');
    domain.title = domain.textContent = current.domain || 'ドメイン未確認';
    directory.title = directory.textContent = current.name || 'ディレクトリ名未確認';
    alias.title = alias.textContent = pref?.name || '';
    alias.hidden = !pref?.name;
    manage.textContent = pref ? '管理' : '登録';
    manage.disabled = !current.domain || !storageReady;
    manage.title = !current.domain ? 'ディレクトリドメインを確認できないため登録できません' :
      storageFailed ? '設定を読み込めませんでした' : '';
    if (host.parentElement !== document.documentElement) document.documentElement.append(host);
    if (!document.adoptedStyleSheets.includes(layout)) document.adoptedStyleSheets.push(layout);
    updatePanel();
  }
  function read() {
    const next = tenant.read();
    // Location is only a transition signal, never a source of tenant identity.
    if (routeHold && next?.domain && next.account === routeHold.account &&
        next.domain === routeHold.domain) return {...next, name:'', domain:null};
    if (routeHold && next?.domain) routeHold = null;
    return next;
  }
  function sync() {
    const next = read();
    if (edit && !tenant.same(edit.context,next)) invalidate();
    current = next;
    render();
  }
  function schedule() {
    if (queued) return;
    queued = true; queueMicrotask(() => { queued = false; sync(); });
  }
  function transition() {
    const next = new URL(location.href);
    const scope = (u: URL) => u.hash.match(/^#@([^/]+)/)?.[1] || u.searchParams.get('tenant');
    if (scope(next) !== scope(observedURL)) {
      routeHold = current && current.domain !== null ? current : routeHold;
      invalidate();
    }
    observedURL = next;
    sync();
  }

  manage.addEventListener('click', () => {
    if (edit) { close(); return; }
    sync(); if (!current || current.domain === null || !storageReady) return;
    const pref = setting(current);
    edit = {context:current, style:pref?.style || '#1565C0', stale:false, busy:false};
    find('.target').textContent = '対象ドメイン: ' + current.domain;
    inputName.value = pref?.name || '';
    hex.value = edit.style === 'stripe' ? '#1565C0' : edit.style;
    picker.value = hex.value;
    panel.hidden = false; manage.setAttribute('aria-expanded','true');
    updatePanel(); inputName.focus();
  });
  find('.close').addEventListener('click', () => close());
  shadow.addEventListener('keydown', event => {
    if ((event as KeyboardEvent).key === 'Escape' && edit) { event.stopPropagation(); close(); }
  });
  document.addEventListener('pointerdown', event => {
    if (edit && !event.composedPath().includes(host)) close(false);
  }, true);
  picker.addEventListener('input', () => { if (edit && !edit.stale) { edit.style = picker.value.toUpperCase(); hex.value = edit.style; updatePanel(); } });
  hex.addEventListener('input', () => {
    if (!edit || edit.stale) return;
    edit.style = hex.value.trim().toUpperCase();
    if (tenant.hex.test(edit.style)) picker.value = edit.style;
    updatePanel();
  });

  async function change(deleteEntry: boolean) {
    if (!edit || edit.busy || !storageReady) return;
    transition();
    const session = edit;
    if (session.stale || !tenant.same(session.context,read())) {
      invalidate(); updatePanel(); return;
    }
    const value = {name:inputName.value.trim(), style:session.style};
    const domain = session.context.domain, key = tenant.key + domain;
    session.busy = true; updatePanel();
    try {
      // A domain-specific key also prevents concurrent writes to other tenant entries from being lost.
      if (deleteEntry) { await chrome.storage.local.remove(key); prefs.delete(domain); }
      else {
        if (!tenant.valid(value)) { session.busy = false; updatePanel(); return; }
        await chrome.storage.local.set({[key]:value}); prefs.set(domain,value);
      }
      if (edit === session) close();
      sync();
    } catch {
      session.busy = false;
      if (edit === session) updatePanel('設定を変更できませんでした。');
    }
  }
  save.addEventListener('click', () => void change(false));
  remove.addEventListener('click', () => void change(true));

  function put(key: string, value: unknown) {
    if (!key.startsWith(tenant.key)) return;
    const domain = key.slice(tenant.key.length);
    if (tenant.domain(domain) !== domain) return;
    if (tenant.valid(value)) prefs.set(domain,value); else prefs.delete(domain);
  }
  const duringLoad = new Map<string,unknown>();
  chrome.storage.onChanged.addListener((changes,area) => {
    if (area !== 'local') return;
    for (const [key,{newValue}] of Object.entries(changes)) {
      if (!storageReady) duringLoad.set(key,newValue);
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
  const hasAccount = (node: Node) => node instanceof Element &&
    (node.matches(tenant.accountSelector) || node.querySelector(tenant.accountSelector) !== null);
  const observer = new MutationObserver(records => {
    if (location.href !== observedURL.href) { transition(); return; }
    const context = current;
    if (!context || !context.account.isConnected || records.some(r =>
      context.account.contains(r.target) ||
      [...r.addedNodes].some(n => n !== host && n.nodeType === 1) ||
      [...r.removedNodes].some(hasAccount) ||
      (r.type === 'attributes' && (r.target.contains(context.account) || hasAccount(r.target) ||
        (r.attributeName === 'class' && /(?:^|\s)fxs-avatarmenu-(?:tenant|username)(?:\s|$)/.test(r.oldValue ?? ''))))
    )) schedule();
  });
  observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributeOldValue:true,
    attributes:true,attributeFilter:['aria-label','aria-hidden','hidden','inert','class','style']});
  sync();
})();
