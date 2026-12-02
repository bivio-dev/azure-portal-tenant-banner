(() => {
  'use strict';
  if (location.origin !== 'https://portal.azure.com') return;

  const tenant = AzureTenantBanner;
  const host = document.createElement('div');
  host.id = 'azure-tenant-banner-extension';
  const shadow = host.attachShadow({mode:'closed'});
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { all:initial; display:block; position:sticky; top:var(--azure-banner-top, 0px); z-index:2147483000; min-height:40px; }
    * { box-sizing:border-box; }
    .bar { position:relative; min-height:40px; padding:4px 10px; display:flex; gap:8px; align-items:center;
      background:#404650; color:white; font:13px system-ui,sans-serif; }
    .bar.stripe,.swatch.stripe { background:repeating-linear-gradient(135deg,#fbd23a 0 9px,#16181c 9px 18px); color:#111; }
    .bar.stripe :is(.readout,.badge,.alias) { background:#fff3ac; padding:2px 6px; border-radius:3px; }
    .badge { white-space:nowrap; } .alias { font-weight:700; overflow-wrap:anywhere; }
    .readout { min-width:0; display:flex; flex-wrap:wrap; column-gap:8px; align-items:baseline; overflow-wrap:anywhere; }
    .readout code { font-weight:700; } .control { margin-inline-start:auto; flex:none; position:relative; }
    button,input { font:inherit; } button { padding:3px 8px; border:1px solid #687383; border-radius:4px; cursor:pointer; }
    button:disabled { cursor:default; } button:focus-visible,input:focus-visible { outline:2px solid #1683e9; outline-offset:2px; }
    .popover { position:absolute; inset-inline-end:0; top:100%; z-index:1; width:min(370px,calc(100vw - 20px));
      max-height:calc(100dvh - 55px); overflow:auto; padding:14px; background:Canvas; color:CanvasText; border:1px solid #6b757f;
      border-radius:6px; box-shadow:0 8px 22px #0004; color-scheme:light dark; font:13px system-ui,sans-serif; }
    .popover[hidden], .error[hidden] { display:none; } .popover h2 { margin:0 0 8px; font-size:15px; }
    .target { overflow-wrap:anywhere; margin:0 0 10px; } .presets,.actions,.custom { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
    .presets { margin:5px 0 10px; } .swatch { width:26px; height:26px; padding:0; }
    .swatch[aria-pressed=true] { outline:2px solid #1683e9; outline-offset:2px; }
    .name { display:block; width:100%; margin:4px 0 10px; } .hex { width:8em; }
    .actions { margin-top:12px; } .error { margin:8px 0 0; font-weight:600; }
    @media (max-width:430px) { .bar { gap:5px; padding-inline:6px; } .badge { white-space:normal; } }
  `);
  shadow.adoptedStyleSheets = [sheet];
  shadow.innerHTML = `<div class="bar" role="region" aria-label="現在のAzureディレクトリ">
    <span class="badge"></span><span class="readout"><code></code><span></span></span><span class="alias"></span>
    <div class="control"><button class="manage" type="button" aria-expanded="false" aria-controls="azure-tenant-settings">管理</button>
    <section class="popover" id="azure-tenant-settings" role="region" aria-label="テナント設定" hidden>
      <h2>テナントの表示設定</h2><p class="target"></p>
      <label>表示名（任意）<input class="name" maxlength="64"></label>
      <span>プリセット</span><div class="presets" role="group" aria-label="色・柄プリセット"></div>
      <div class="custom"><label>任意色 <input type="color"></label><label>カラーコード <input class="hex" maxlength="7" placeholder="#RRGGBB"></label></div>
      <p class="error" role="status" hidden></p>
      <div class="actions"><button class="save" type="button">保存</button><button class="remove" type="button">削除</button><button class="close" type="button">閉じる</button></div>
    </section></div>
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
  let shifted: {el:HTMLElement; original:string; applied:string} | null = null;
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
  function restoreHeader() {
    if (shifted && shifted.el.style.top === shifted.applied) shifted.el.style.top = shifted.original;
    shifted = null;
  }
  function nativeHeader(value: TenantContext) {
    const header = value.header ?? value.account;
    let outer: HTMLElement | null = null;
    for (let el: HTMLElement | null = header; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      const bounds = el.getBoundingClientRect();
      // Follow the toolbar's positioned wrapper, not a full-height app shell.
      if (['absolute','fixed','sticky'].includes(cs.position) &&
          (cs.top === '0px' || (shifted?.el === el && el.style.top === shifted.applied)) &&
          bounds.height > 0 && bounds.height < window.innerHeight / 2) outer = el;
    }
    return {header:outer ?? header, anchored:outer !== null};
  }
  function setBannerTop(top: number) {
    const value = top > 0 ? Math.ceil(top) + 'px' : '';
    if (host.style.getPropertyValue('--azure-banner-top') !== value)
      host.style.setProperty('--azure-banner-top', value);
  }
  function place(value: TenantContext) {
    const {header, anchored} = nativeHeader(value);
    if (shifted?.el !== header) restoreHeader();
    if (anchored || !value.header) {
      if (document.body.firstChild !== host) document.body.prepend(host);
    } else if (host.nextSibling !== header) {
      header.before(host);
    }
    if (anchored) {
      const applied = host.getBoundingClientRect().height + 'px';
      if (!shifted || header.style.top !== shifted.applied)
        shifted = {el:header, original:header.style.top, applied};
      shifted.applied = applied;
      if (header.style.top !== applied) header.style.top = applied;
    }

    // If native layout prevents separation above, keep the toolbar usable below it.
    const bounds = header.getBoundingClientRect();
    const account = value.account.getBoundingClientRect();
    const nativeBottom = Math.max(bounds.bottom, account.bottom);
    const overlapsTop = Math.min(bounds.top, account.top) < host.getBoundingClientRect().height && nativeBottom > 0;
    setBannerTop(overlapsTop ? nativeBottom : 0);
  }
  function render() {
    if (!current) {
      host.remove(); restoreHeader(); setBannerTop(0); return;
    }
    const pref = setting(current);
    bar.classList.toggle('stripe', pref?.style === 'stripe');
    bar.style.backgroundColor = pref && pref.style !== 'stripe' ? pref.style : '';
    bar.style.color = pref && pref.style !== 'stripe' ? tenant.foreground(pref.style) : '';
    find('.badge').textContent = !current.domain ? '？ 未確認' :
      !storageReady ? (storageFailed ? '？ 設定を取得できません' : '… 確認中') :
      pref ? '◆ 登録済' : '○ 未登録';
    find('.readout code').textContent = current.domain || 'ドメイン未確認';
    find('.readout span').textContent = current.name || 'ディレクトリ名未確認';
    find('.alias').textContent = pref?.name || '';
    find('.alias').hidden = !pref?.name;
    manage.textContent = pref ? '管理' : '登録';
    manage.disabled = !current.domain || !storageReady;
    manage.title = !current.domain ? 'ディレクトリドメインを確認できないため登録できません' :
      storageFailed ? '設定を読み込めませんでした' : '';
    place(current);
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
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', schedule, {capture:true, passive:true});
  new ResizeObserver(schedule).observe(host);
  sync();
})();
