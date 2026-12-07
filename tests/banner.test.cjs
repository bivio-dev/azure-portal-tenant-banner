const {test} = require('bun:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const directoryKey = domain => 'azureTenantBannerDirectory:' + domain;
const base = path.join(__dirname,'..','extension');
const tenant = require('./fixture.cjs');
const locales = Object.fromEntries(['en','ja'].map(lang =>
  [lang, JSON.parse(fs.readFileSync(path.join(base,'_locales',lang,'messages.json'),'utf8'))]));
// Mirrors chrome.i18n.getMessage: UI language ja* uses ja, anything else (or a missing message) uses default_locale en.
function i18n(uiLanguage) {
  return {getUILanguage:()=>uiLanguage, getMessage(name, subs = []) {
    const entry = locales[uiLanguage.split(/[-_]/)[0]]?.[name] ?? locales.en[name];
    if (!entry) return '';
    return entry.message.replace(/\$(\w+)\$/g, (m, key) => entry.placeholders?.[key.toLowerCase()]?.content ?? m)
      .replace(/\$(\d)/g, (_, i) => [subs].flat()[i - 1] ?? '');
  }};
}

// Minimal DOM: static banner parts are looked up by selector, dynamic rows/swatches are real child trees.
class El {
  constructor(tag) {
    const classes = new Set();
    Object.assign(this, {tagName:tag, children:[], listeners:{}, attrs:{}, style:{}, dataset:{}, hidden:false, disabled:false,
      checked:false, value:'', textContent:'', title:'', className:'', isConnected:false, parentElement:null, scrollTop:0,
      classList:{add:(...c)=>c.forEach(x=>classes.add(x)), toggle:(c,on=!classes.has(c))=>on?classes.add(c):classes.delete(c), contains:c=>classes.has(c)}});
  }
  append(...els) { for (const el of els) { el.parentElement=this; this.children.push(el); } }
  replaceChildren(...els) { this.children=[]; this.append(...els); }
  addEventListener(type,fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, init = {}) { for (const fn of this.listeners[type] || []) fn({target:this, preventDefault() {}, ...init}); }
  setAttribute(k,v) { this.attrs[k]=String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  toggleAttribute(k,on) { if (on) this.attrs[k]=''; else delete this.attrs[k]; }
  focus() { El.active = this; } remove() { this.isConnected=false; this.parentElement=null; }
  contains(el) { return el === this || this.children.some(child => child.contains(el)); }
  getClientRects() { return [1]; }
  click() { if (!this.disabled) this.fire('click'); }
  // Rows are 40px tall, stacked in DOM order inside a 300px-wide list that shows `viewHeight` pixels.
  getBoundingClientRect() {
    if (this.tagName === 'li' && this.parentElement) {
      const top = this.parentElement.children.indexOf(this) * 40 - this.parentElement.scrollTop;
      return {top, bottom:top + 40, height:40, left:0, right:300};
    }
    if (this.tagName === '.tenant-list') return {top:0, bottom:this.viewHeight ?? 120, height:this.viewHeight ?? 120, left:0, right:300};
    return {height:40};
  }
  setPointerCapture(id) { this.captured = id; }
}

function createFixture({seed = {}, getPrefs, onGet, lang = 'ja', messages, initialURL = 'https://portal.azure.com/'} = {}) {
  const made = new Map(), created = [];
  El.active = null;
  const shadow = {querySelector:element, addEventListener(){}, get activeElement() { return El.active; }};
  function element(key) {
    if (!made.has(key)) made.set(key, Object.assign(new El(key), {attachShadow:()=>shadow}));
    return made.get(key);
  }
  const root={append(el){el.isConnected=true;el.parentElement=this;}};
  const originalSheet={};
  const a={header:{},account:{},domain:'a.example.com',name:'A'}, b={...a,domain:'b.example.com',name:'B'};
  let live=a, observe, observed;
  const store={...seed}, writes=[], log=[], windows={}, documentEvents={}, changed=[], navigated=[], opened=[], frames=new Map();
  let frameId=0;
  const notify = changes => queueMicrotask(() => changed.forEach(fn => fn(changes,'local')));
  const pick = keys => keys == null ? {...store} : Object.fromEntries([keys].flat().filter(k => k in store).map(k => [k,store[k]]));
  const sandbox={
    URL, queueMicrotask, console,
    requestAnimationFrame:fn=>{ frames.set(++frameId,fn); return frameId; }, cancelAnimationFrame:id=>frames.delete(id),
    location:{origin:'https://portal.azure.com',href:initialURL,assign:url=>navigated.push(url)},
    AzureTenantBanner:{...tenant,read:()=>live},
    CSSStyleSheet: class {replaceSync(css){this.css=css;}},
    MutationObserver:class {
      constructor(callback) { observe=callback; }
      observe(_root, options) { observed=options; }
    },
    window:{open:(...args)=>opened.push(args), addEventListener:(event,fn)=>{windows[event]=fn;}},
    document:{adoptedStyleSheets:[originalSheet],documentElement:root,visibilityState:'visible',addEventListener:(event, fn)=>{documentEvents[event]=fn;},
      createElement:tag=>{ if (tag==='div') return element('host'); const el=new El(tag); created.push(el); return el; }},
    chrome:{i18n:messages ?? i18n(lang), runtime:{id:'test-extension'}, storage:{onChanged:{addListener(fn){changed.push(fn);}},local:{
      get:getPrefs || (async keys=>{ await onGet?.(); return pick(keys); }),
      set:async values=>{ const keys=Object.keys(values).filter(k=>k.startsWith(tenant.key));
        if (keys.length) { writes.push('set'); log.push(['set',keys]); } Object.assign(store,values);
        notify(Object.fromEntries(Object.entries(values).map(([k,v])=>[k,{newValue:v}]))); },
      remove:async keys=>{ writes.push('delete'); log.push(['delete',[keys].flat().filter(k=>k.startsWith(tenant.key))]);
        for (const k of [keys].flat()) delete store[k]; notify(Object.fromEntries([keys].flat().map(k=>[k,{}]))); }
    }}}
  };
  // Same order and shared global scope as the manifest's content_scripts entry.
  vm.runInNewContext(['fallback-messages.js','banner.js'].map(name => fs.readFileSync(path.join(base,name),'utf8')).join('\n'),sandbox);
  const swatch = (title, group) => created.filter(el => el.className === 'swatch' && el.title === title)[group === 'admin' ? 1 : 0];
  function rows() {
    return Object.fromEntries(element('.tenant-list').children.map(li => {
      const [grip, main, edit, switchTo, newTab, up, down] = li.children, [check, chip, text] = main.children, [domain, directory, name, note] = text.children;
      return [domain.textContent, {li, grip, check, chip, directory, name, note, edit, switchTo, newTab, up, down, select(on = true) { check.checked = on; check.fire('change'); }}];
    }));
  }
  // Runs the animation frames that are pending now (frames scheduled while running wait for the next call).
  function frame() { const pending=[...frames]; frames.clear(); for (const [, fn] of pending) fn(); }
  return {a,b,root,shadow,windows,document:sandbox.document,chrome:sandbox.chrome,originalSheet,store,writes,log,element,swatch,rows,navigated,opened,frame,frames,
    press:key=>element(key).fire('click'),
    external(key,value) { if (value === undefined) delete store[key]; else store[key]=value; notify({[key]:{newValue:value}}); },
    changeDirectory(next) {live=next; windows.hashchange();},
    resize(next) {live=next; windows.resize();},
    accountAncestorAttribute(attributeName, next) {
      live=next;
      if (observed.attributeFilter.includes(attributeName))
        observe([{type:'attributes', attributeName, target:{contains:el=>el === a.account}, addedNodes:[], removedNodes:[]}]);
    },
    returnFromBackground(next, event) {
      live=next;
      if (event === 'visibilitychange') {
        sandbox.document.visibilityState='visible';
        documentEvents[event]?.();
      } else {
        windows[event]?.();
      }
    },
    changeScope(hash) {sandbox.location.href='https://portal.azure.com/'+hash; windows.hashchange();}};
}
const flush = () => new Promise(setImmediate);
const pref = (name, style) => ({name, style});
const K = domain => tenant.key + domain;
// Values written inside the VM come from another realm; compare them as plain data.
const plain = value => JSON.parse(JSON.stringify(value));

test('mock portal controls, profile storage, and a stale settings panel', async () => {
  const {a,b,store,writes,element,swatch,press,changeDirectory}=createFixture();
  await flush();
  assert.equal(element('.manage-label').textContent,'登録');
  assert.equal(element('.icon-plus').getAttribute('hidden'),null);
  assert.equal(element('.icon-settings').getAttribute('hidden'),'');
  assert.equal(element('.badge').hidden,true);
  press('.manage');
  element('.name').value='本番'; swatch('黄黒縞').fire('click');
  press('.save'); await flush();
  assert.equal(store[K(a.domain)].style,'stripe');
  assert.equal(element('.manage').getAttribute('aria-expanded'),'false');
  assert.equal(element('.manage-label').textContent,'設定');
  assert.equal(element('.icon-plus').getAttribute('hidden'),'');
  assert.equal(element('.icon-settings').getAttribute('hidden'),null);
  assert.equal(element('.badge').hidden,true, 'registered tenants have no permanent badge');
  press('.manage'); changeDirectory(b);
  assert.ok(element('.save').disabled && element('.remove').disabled);
  changeDirectory(a);
  assert.ok(element('.save').disabled && element('.remove').disabled);
  press('.save'); press('.remove'); await flush();
  assert.deepEqual(writes,['set']);
  press('.close'); press('.manage'); press('.remove'); await flush();
  assert.equal(element('.manage-label').textContent,'登録');
  assert.deepEqual(writes,['set','delete']);
  changeDirectory({...a,domain:null});
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.equal(element('.badge').hidden,false);
  assert.ok(element('.manage').disabled && element('.admin').disabled);
  changeDirectory(null);
  assert.equal(element('host').isConnected,false);
});

test('late local settings from A cannot revive A color after the same account moves to B', async () => {
  const pending=Promise.withResolvers();
  const {a,b,element,changeDirectory}=createFixture({getPrefs:()=>pending.promise});
  changeDirectory({...a,domain:null});
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.equal(element('.bar').style.backgroundColor,'');
  changeDirectory(b);
  assert.equal(element('.readout code').textContent,b.domain);
  pending.resolve({[K(a.domain)]:pref('A production','#C62828')});
  await flush();
  assert.equal(element('.badge').hidden,true);
  assert.equal(element('.manage-label').textContent,'登録');
  assert.equal(element('.bar').style.backgroundColor,'');
  assert.equal(element('.alias').textContent,'');
  changeDirectory(a);
  assert.equal(element('.bar').style.backgroundColor,'#C62828');
});

test('fallback shows a verified directory without a known header and turns gray as soon as it is unknown', async () => {
  const {a,b,root,element,press,changeDirectory,writes}=createFixture({seed:{[K('a.example.com')]:pref('A production','#C62828')}});
  await flush();
  changeDirectory({...a,header:null});
  assert.equal(element('host').parentElement,root);
  assert.equal(element('.readout code').textContent,a.domain);
  assert.equal(element('.bar').style.backgroundColor,'#C62828');
  press('.manage');
  changeDirectory({...a,header:null,domain:null});
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.equal(element('.bar').style.backgroundColor,'');
  assert.ok(element('.save').disabled && element('.remove').disabled);
  press('.save'); press('.remove'); await flush();
  assert.deepEqual(writes,[]);
  changeDirectory(b);
  assert.equal(element('host').parentElement,root);
  assert.equal(element('.readout code').textContent,b.domain);
  assert.equal(element('.bar').style.backgroundColor,'');
});

test('opening Directory + subscriptions does not clear verified account evidence', async () => {
  const start='https://portal.azure.com/#@a.example.com/home';
  const f=createFixture({initialURL:start,seed:{[K('a.example.com')]:pref('Production','#C62828')}});
  await flush();
  f.press('.manage');
  f.changeScope('#settings/directory');
  assert.equal(f.element('.readout code').textContent, f.a.domain);
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
  assert.equal(f.element('.save').disabled, false, 'opening settings does not invalidate a valid editor');
  f.changeScope('#@a.example.com/home');
  assert.equal(f.element('.readout code').textContent, f.a.domain, 'returning to A does not start a switch');
  f.changeScope('#settings/directory');
  f.changeScope('#@b.example.com/home');
  assert.equal(f.element('.badge').textContent, '？ 未確認');
  assert.equal(f.element('.bar').style.backgroundColor, '');
  assert.ok(f.element('.save').disabled);
  // Returning to settings while a real switch is pending must not unlock the old domain.
  f.changeScope('#settings/directory');
  assert.equal(f.element('.badge').textContent, '？ 未確認');
  assert.equal(f.element('.bar').style.backgroundColor, '');
  f.changeDirectory(f.b);
  assert.equal(f.element('.readout code').textContent, f.b.domain);
  assert.ok(f.element('.save').disabled);
  assert.deepEqual(f.writes, []);
});

test('returning from directory settings guards a different directory already seen there', async () => {
  const f=createFixture({initialURL:'https://portal.azure.com/#@a.example.com/home',
    seed:{[K('b.example.com')]:pref('B production','#C62828')}});
  await flush();
  f.changeScope('#settings/directory');
  f.changeDirectory(f.b);
  await flush();
  f.press('.manage');
  assert.equal(f.element('.save').disabled, false);
  const writesBefore = f.writes.length;
  f.changeScope('#@a.example.com/home');
  assert.equal(f.element('.badge').textContent, '？ 未確認');
  assert.equal(f.element('.bar').style.backgroundColor, '');
  assert.ok(f.element('.save').disabled);
  f.press('.save'); f.press('.remove'); await flush();
  assert.equal(f.writes.length, writesBefore);
  f.changeDirectory(f.a);
  assert.equal(f.element('.readout code').textContent, f.a.domain);
  assert.ok(f.element('.save').disabled);
});

test('returning from directory settings rechecks an account update not yet rendered', async () => {
  for (const temporarilyUnverified of [false, true]) {
    const f=createFixture({initialURL:'https://portal.azure.com/#@a.example.com/home'});
    await flush();
    f.changeScope('#settings/directory');
    if (temporarilyUnverified) f.changeDirectory({...f.a,domain:null});
    f.resize(f.b); // Account changed, but the queued refresh has not run.
    f.changeScope('#@a.example.com/home');
    await flush();
    assert.equal(f.element('.badge').textContent, '？ 未確認');
    assert.ok(f.element('.manage').disabled);
    f.changeDirectory(f.a);
    assert.equal(f.element('.readout code').textContent, f.a.domain);
  }
});

test('returning to unscoped home keeps the new verified directory from settings', async () => {
  const f=createFixture({initialURL:'https://portal.azure.com/#home'});
  await flush();
  f.changeScope('#settings/directory');
  f.changeDirectory(f.b);
  f.changeScope('#home');
  assert.equal(f.element('.readout code').textContent, f.b.domain);
  f.returnFromBackground(f.b, 'focus');
  assert.equal(f.element('.manage').disabled, false);
});

test('replacing the account node in the same directory does not hold its color', async () => {
  const f=createFixture({initialURL:'https://portal.azure.com/#@a.example.com/home',
    seed:{[K('a.example.com')]:pref('A production','#C62828')}});
  await flush();
  f.press('.manage');
  f.changeScope('#settings/directory');
  f.changeDirectory({...f.a,account:{}});
  f.changeScope('#@a.example.com/home');
  assert.equal(f.element('.readout code').textContent, f.a.domain);
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
  assert.ok(f.element('.save').disabled, 'an editor for the replaced node stays stale');
});

test('initial dashboard scope keeps the same independently verified tenant and editor', async () => {
  const f=createFixture({seed:{[K('a.example.com')]:pref('Production','#C62828')}});
  await flush();
  f.press('.manage');
  f.changeScope('#@A.example.com/dashboard/private/');
  assert.equal(f.element('.readout code').textContent, f.a.domain);
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
  assert.equal(f.element('.save').disabled, false);
  f.changeScope('#settings/directory');
  assert.equal(f.element('.readout code').textContent, f.a.domain);
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
});

test('a matching dashboard hash cannot substitute for an unverified account read', async () => {
  const f=createFixture({seed:{[K('a.example.com')]:pref('Production','#C62828')}});
  await flush();
  f.press('.manage');
  f.resize({...f.a,domain:null}); // The fresh DOM is unverified; the cached context is still A.
  f.changeScope('#@a.example.com/dashboard/private/');
  assert.equal(f.element('.badge').textContent, '？ 未確認');
  assert.equal(f.element('.bar').style.backgroundColor, '');
  assert.ok(f.element('.save').disabled);
  f.changeDirectory(f.a);
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
  assert.ok(f.element('.save').disabled, 'the editor must be reopened after the gap');
});

test('dashboard scope cannot verify a missing account or bypass a real switch', async () => {
  const absent=createFixture();
  await flush();
  absent.changeDirectory({...absent.a, domain:null});
  absent.changeScope('#@a.example.com/dashboard/private/');
  assert.equal(absent.element('.badge').textContent, '？ 未確認');
  assert.ok(absent.element('.manage').disabled);

  const different=createFixture();
  await flush();
  different.press('.manage');
  different.changeScope('#@b.example.com/dashboard/private/');
  assert.equal(different.element('.badge').textContent, '？ 未確認');
  assert.ok(different.element('.save').disabled);
  different.changeDirectory(different.b);
  assert.equal(different.element('.readout code').textContent, different.b.domain);
});

test('adding matching dashboard scope does not clear a switch already in flight', async () => {
  const f=createFixture({initialURL:'https://portal.azure.com/#@a.example.com/home'});
  await flush();
  f.press('.manage');
  f.changeScope('#@b.example.com/view/OtherExtension');
  f.changeScope('#@a.example.com/dashboard/private/');
  assert.equal(f.element('.badge').textContent, '？ 未確認');
  assert.ok(f.element('.save').disabled);
});

test('ordinary Portal routes can add and remove the same verified domain', async () => {
  const f=createFixture({initialURL:'https://portal.azure.com/#home',
    seed:{[K('a.example.com')]:pref('Production','#C62828')}});
  await flush();
  f.press('.manage');
  for (const hash of ['#allservices/category/All', '#@A.example.com/resource/subscriptions/example/overview',
    '#allservices/category/All', '#@a.example.com/view/SomeExtension', '#home']) {
    f.changeScope(hash);
    assert.equal(f.element('.readout code').textContent, f.a.domain, hash);
    assert.equal(f.element('.bar').style.backgroundColor, '#C62828', hash);
    assert.equal(f.element('.save').disabled, false, hash);
  }
});

test('unscoped navigation recovers when the temporarily unverified account field returns', async () => {
  const f=createFixture({initialURL:'https://portal.azure.com/#home',
    seed:{[K('a.example.com')]:pref('Production','#C62828')}});
  await flush();
  f.press('.manage');
  f.resize({...f.a,domain:null});
  f.changeScope('#allservices/category/All');
  assert.equal(f.element('.bar').style.backgroundColor, '');
  f.changeDirectory(f.a);
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
  assert.ok(f.element('.save').disabled);
});

test('leaving an explicit tenant query still guards against stale DOM', async () => {
  const f=createFixture({initialURL:'https://portal.azure.com/?tenant=example-id#home'});
  await flush();
  f.changeScope('#allservices/category/All');
  assert.equal(f.element('.badge').textContent, '？ 未確認');
  assert.ok(f.element('.manage').disabled);
});

test('background restore rechecks the account area without reviving a stale editor', async () => {
  for (const event of ['focus','pageshow','visibilitychange']) {
    const f=createFixture({seed:{[K('a.example.com')]:pref('Production','#C62828')}});
    await flush();
    f.press('.manage');
    f.changeDirectory({...f.a,domain:null});
    assert.equal(f.element('.badge').textContent, '？ 未確認');
    f.returnFromBackground(f.a,event);
    await flush();
    assert.equal(f.element('.readout code').textContent, f.a.domain, event);
    assert.ok(f.element('.save').disabled, event);
    assert.deepEqual(f.writes, []);
  }
});

test('a directory navigation grays out the old DOM even before it is replaced', async () => {
  const {a,b,element,changeScope,changeDirectory}=createFixture({seed:{[K('a.example.com')]:pref('A production','#C62828')}});
  await flush();
  assert.equal(element('.bar').style.backgroundColor,'#C62828');
  changeScope('#@b.example.com/home');
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.equal(element('.bar').style.backgroundColor,'');
  changeDirectory({...a,account:{}});
  assert.equal(element('.badge').textContent,'？ 未確認', 'a rerender of the old tenant is not a switch');
  changeScope('#allservices/category/All');
  assert.equal(element('.badge').textContent,'？ 未確認', 'unscoped navigation does not cancel a pending switch');
  changeDirectory(b);
  assert.equal(element('.readout code').textContent,b.domain);
  assert.notEqual(element('.readout code').textContent,a.domain);
  assert.equal(element('.bar').style.backgroundColor,'');
});

test('reserved layout exists only while a banner is mounted and preserves other stylesheets', async () => {
  const {a,document,originalSheet,element,changeDirectory}=createFixture();
  await flush();
  const [original,layout]=document.adoptedStyleSheets;
  assert.equal(original,originalSheet);
  assert.match(layout.css,/grid-template-rows:auto minmax\(0,1fr\)/);
  assert.match(layout.css,/transform:translateZ\(0\)/);
  changeDirectory(null);
  assert.equal(element('host').isConnected,false);
  assert.deepEqual(document.adoptedStyleSheets,[originalSheet]);
  changeDirectory(a);
  assert.deepEqual(document.adoptedStyleSheets,[originalSheet,layout]);
});

const seeded = {
  [K('a.example.com')]:pref('A 本番','#C62828'),
  [K('b.example.com')]:pref('B 検証','#2E7D32'),
  [K('c.example.com')]:pref('C 開発','stripe'),
};

test('manager lists only saved tenants and bulk-applies a previewed style to the selected ones only', async () => {
  const f=createFixture({seed:{...seeded}});
  await flush();
  f.press('.admin');
  const r=f.rows();
  assert.deepEqual(Object.keys(r),['a.example.com','b.example.com','c.example.com']);
  assert.equal(r['a.example.com'].note.textContent,'現在のテナント');
  // Nothing selected: applying is impossible even if forced.
  assert.ok(f.element('.admin-save').disabled);
  f.press('.admin-save'); await flush();
  assert.deepEqual(f.writes,[]);
  r['a.example.com'].select(); r['c.example.com'].select();
  assert.ok(f.element('.admin-save').disabled, 'a style must be chosen before applying');
  f.swatch('青','admin').fire('click');
  // Preview only: rows show the pending style, storage and the live banner stay untouched.
  assert.equal(r['a.example.com'].chip.style.background,'#1565C0');
  assert.equal(r['a.example.com'].note.textContent,'プレビュー（未保存）');
  assert.equal(r['b.example.com'].chip.style.background,'#2E7D32');
  assert.equal(f.element('.bar').style.backgroundColor,'#C62828');
  assert.match(f.element('.editor-target').textContent,/2件.*a\.example\.com, c\.example\.com/);
  assert.equal(f.element('.admin-save').textContent,'選択した2件に適用');
  assert.deepEqual(f.writes,[]);
  f.press('.admin-save'); await flush();
  assert.deepEqual(f.log,[['set',[K('a.example.com'),K('c.example.com')]]]);
  assert.deepEqual(plain(f.store[K('a.example.com')]),pref('A 本番','#1565C0'));
  assert.deepEqual(plain(f.store[K('c.example.com')]),pref('C 開発','#1565C0'));
  assert.deepEqual(plain(f.store[K('b.example.com')]),seeded[K('b.example.com')], 'unselected tenant must not change');
  assert.equal(f.element('.admin-message').textContent,'2件に適用しました。');
  assert.equal(f.rows()['a.example.com'].check.checked,false);
});

test('manager edits one tenant individually and refuses stale values from another tab', async () => {
  const f=createFixture({seed:{...seeded}});
  await flush();
  f.press('.admin');
  f.rows()['b.example.com'].edit.fire('click');
  assert.equal(f.element('.editor-target').textContent,'個別編集の対象: b.example.com');
  assert.equal(f.element('.admin-name').value,'B 検証');
  assert.ok(f.rows()['a.example.com'].check.disabled, 'bulk selection is locked during an individual edit');
  f.element('.admin-name').value='B 検証2'; f.element('.admin-name').fire('input');
  f.swatch('黄黒縞','admin').fire('click');
  f.press('.admin-save'); await flush();
  assert.deepEqual(f.log,[['set',[K('b.example.com')]]]);
  assert.deepEqual(plain(f.store[K('b.example.com')]),pref('B 検証2','stripe'));
  assert.deepEqual(plain(f.store[K('a.example.com')]),seeded[K('a.example.com')]);

  // Another tab changes C while it is open here: the UI blocks it before any write.
  f.rows()['c.example.com'].edit.fire('click');
  f.external(K('c.example.com'),pref('C other tab','#6A1B9A')); await flush();
  assert.ok(f.element('.admin-save').disabled && f.element('.admin-remove').disabled);
  assert.match(f.element('.admin-message').textContent,/別の画面で設定が変更されました/);
  f.press('.admin-save'); f.press('.admin-remove'); await flush();
  assert.deepEqual(plain(f.store[K('c.example.com')]),pref('C other tab','#6A1B9A'));
  assert.equal(f.log.length,1);
});

test('a write racing in just before save is detected from storage, not overwritten', async () => {
  let race = null;
  const f=createFixture({seed:{...seeded}, onGet:()=>{ race?.(); race=null; }});
  await flush();
  f.press('.admin');
  f.rows()['a.example.com'].select(); f.rows()['b.example.com'].select();
  f.swatch('橙','admin').fire('click');
  // Silent change (no onChanged yet) that only the pre-write storage read can see.
  race=()=>{ f.store[K('b.example.com')]=pref('B newer','#000000'); };
  f.press('.admin-save'); await flush();
  assert.deepEqual(f.writes,[]);
  assert.deepEqual(plain(f.store[K('a.example.com')]),seeded[K('a.example.com')], 'nothing in the batch is written');
  assert.match(f.element('.admin-message').textContent,/別の画面で設定が変更されました/);

  // Same guard for the current-tenant settings popover.
  f.press('.admin-close'); f.press('.manage');
  race=()=>{ f.store[K('a.example.com')]=pref('A newer','#000000'); };
  f.press('.save'); await flush();
  assert.deepEqual(f.writes,[]);
  assert.deepEqual(plain(f.store[K('a.example.com')]),pref('A newer','#000000'));
});

test('switching tenants while the manager is open never saves or deletes preferences', async () => {
  let during = null;
  const f=createFixture({seed:{...seeded}, onGet:()=>{ during?.(); during=null; }});
  await flush();
  f.press('.admin');
  f.rows()['b.example.com'].select(); f.swatch('紫','admin').fire('click');
  f.changeDirectory(f.b);
  assert.ok(f.element('.admin-save').disabled);
  assert.match(f.element('.admin-message').textContent,/閉じて開き直してください/);
  f.press('.admin-save'); await flush();
  f.changeDirectory(f.a);
  f.press('.admin-save'); await flush();
  assert.deepEqual(f.writes,[], 'returning to the original tenant does not revive the old panel');

  // Route change (old DOM still shows A) also locks it.
  f.press('.admin-close'); f.press('.admin');
  f.rows()['c.example.com'].edit.fire('click');
  f.changeScope('#@b.example.com/home');
  f.press('.admin-remove'); await flush();
  assert.deepEqual(f.writes,[]);

  // Switch happening during the storage read before the write.
  f.changeDirectory(f.b); f.changeScope(''); f.changeDirectory(f.a); await flush();
  f.press('.admin-close'); f.press('.admin');
  f.rows()['a.example.com'].select(); f.swatch('赤','admin').fire('click');
  during=()=>f.changeDirectory(f.b);
  f.press('.admin-save'); await flush();
  assert.deepEqual(f.writes,[]);
  assert.deepEqual(plain(Object.fromEntries(Object.entries(f.store).filter(([key])=>key.startsWith(tenant.key)))),seeded);
});

const japanese = /[぀-ヿ㐀-鿿！-～]/;

test('UI follows the Chrome UI language: Japanese for ja, English for en and any other language', async () => {
  for (const [lang, expected] of [['ja','ja'], ['ja-JP','ja'], ['en-US','en'], ['fr','en'], ['','en']]) {
    const f=createFixture({lang, seed:{[K('a.example.com')]:pref('本番 PROD','#C62828')}});
    await flush();
    const html=f.shadow.innerHTML;
    assert.match(html, new RegExp(`class="bar" role="region" lang="${expected}"`), lang);
    assert.ok(html.includes(`aria-label="${expected === 'ja' ? '現在のAzureディレクトリ' : 'Current Azure directory'}"`), lang);
    if (expected === 'en') assert.doesNotMatch(html.replace(/<svg[\s\S]*?<\/svg>/g,''), japanese, lang + ': no Japanese static text');
    assert.equal(f.element('.manage-label').textContent, expected === 'ja' ? '設定' : 'Settings');
    assert.equal(f.element('.alias').textContent, '本番 PROD', 'user labels are shown verbatim');
    assert.ok(f.swatch(expected === 'ja' ? '青' : 'Blue'), lang + ': color labels are translated');
    f.press('.admin'); f.rows()['a.example.com'].select(); f.swatch(expected === 'ja' ? '青' : 'Blue','admin').fire('click');
    assert.equal(f.element('.admin-save').textContent, expected === 'ja' ? '選択した1件に適用' : 'Apply to selected (1)');
    assert.equal(f.element('.editor-target').textContent,
      expected === 'ja' ? '一括適用の対象（1件）: a.example.com' : 'Bulk apply to 1 selected: a.example.com');
    f.changeDirectory({...f.a, name:'', domain:null});
    assert.equal(f.element('.badge').textContent, expected === 'ja' ? '？ 未確認' : '? Unverified');
    assert.equal(f.element('.admin-message').textContent, expected === 'ja' ? locales.ja.stale.message : locales.en.stale.message);
  }
});

test('every Japanese message has an English source with the same placeholders, and built scripts have no hard-coded UI text', () => {
  assert.deepEqual(Object.keys(locales.ja).sort(), Object.keys(locales.en).sort());
  for (const [name, entry] of Object.entries(locales.en)) {
    assert.deepEqual(Object.keys(locales.ja[name].placeholders ?? {}), Object.keys(entry.placeholders ?? {}), name);
  }
  for (const [name] of tenant.presets) assert.ok(locales.en[name], 'preset label ' + name);
  // tenant.js legitimately parses Japanese Portal text (full-width parentheses); only banner.js renders UI.
  assert.doesNotMatch(fs.readFileSync(path.join(base,'banner.js'),'utf8').replace(/\/\/.*$/gm,''), japanese);
});

test('blank or throwing chrome.i18n still renders bundled English labels instead of an empty UI', async () => {
  for (const getMessage of [() => '', () => undefined, () => { throw new Error('Extension context invalidated.'); }]) {
    const f=createFixture({messages:{getMessage}});
    await flush();
    const html=f.shadow.innerHTML;
    assert.match(html, /class="bar" role="region" lang="en" aria-label="Current Azure directory"/);
    for (const name of ['namePlaceholder','searchTenants']) assert.ok(html.includes(`placeholder="${locales.en[name].message}"`), name);
    for (const name of ['settingsTitle','managerTitle']) assert.ok(html.includes(`<h2>${locales.en[name].message}</h2>`), name);
    assert.ok(html.includes(`>${locales.en.save.message}</button>`));
    assert.equal(f.element('.manage-label').textContent,'Register');
    assert.ok(f.swatch('Blue'), 'color labels');
    f.press('.manage');
    assert.equal(f.element('.target').textContent,'Domain: a.example.com', 'placeholders are substituted');
  }
});

// Locally reproduces a plausible state (blank i18n, storage that loaded and later fails); not a confirmed Windows cause.
test('a registration that cannot be saved says why, and an invalidated extension asks for a page reload', async () => {
  const other={[K('b.example.com')]:pref('B','#2E7D32')};
  const f=createFixture({messages:{getMessage:()=>''}, seed:{...other}});
  await flush();
  const local=f.chrome.storage.local, set=local.set;
  local.set=async () => { throw new Error('QUOTA_BYTES quota exceeded'); };
  f.press('.manage'); f.element('.name').value='PROD'; f.press('.save'); await flush();
  assert.equal(f.element('.error').hidden,false);
  assert.equal(f.element('.error').textContent,locales.en.changeFailed.message);
  assert.ok(f.element('.save').disabled, 'a failed attempt stays locked until the panel is reopened');
  f.press('.close'); local.set=set;
  // An extension update or reload orphans the script: chrome.runtime.id is gone and API calls throw.
  delete f.chrome.runtime.id;
  local.get=local.set=local.remove=() => { throw new Error('Extension context invalidated.'); };
  f.press('.manage'); f.element('.name').value='PROD'; f.press('.save'); await flush();
  assert.equal(f.element('.error').hidden,false);
  assert.equal(f.element('.error').textContent,locales.en.contextInvalidated.message);
  assert.deepEqual(plain(f.store),plain(other), 'nothing is written or erased');
  assert.deepEqual(f.navigated,[], 'the page is never reloaded automatically');
});

test('partial Chrome translations cannot mix English labels into a Japanese document', async () => {
  const f=createFixture({messages:{getUILanguage:()=> 'ja-JP', getMessage:()=> 'English label'}});
  await flush();
  const html=f.shadow.innerHTML;
  assert.match(html, /role="region" lang="ja"/);
  assert.ok(html.includes(`<h2>${locales.ja.managerTitle.message}</h2>`));
  assert.equal(f.element('.manage-label').textContent,locales.ja.register.message);
  assert.doesNotMatch(html,/English label/);
});

test('Japanese reload instructions keep their language if Chrome localization stops after mounting', async () => {
  const f=createFixture({lang:'ja-JP'});
  await flush();
  assert.match(f.shadow.innerHTML, /role="region" lang="ja"/);
  delete f.chrome.runtime.id;
  f.chrome.i18n.getMessage=()=>{ throw new Error('Extension context invalidated.'); };
  f.chrome.storage.local.get=()=>{ throw new Error('Extension context invalidated.'); };
  f.press('.manage'); f.press('.save'); await flush();
  assert.equal(f.element('.error').textContent,locales.ja.contextInvalidated.message);
  assert.deepEqual(f.writes,[]);
});

test('a directory-name write-back that throws cannot abort rendering or a later save attempt', async () => {
  const saved={[K('a.example.com')]:pref('A','#C62828')};
  const f=createFixture({lang:'en', seed:{...saved}});
  await flush();
  const stored=plain(f.store);
  delete f.chrome.runtime.id;
  const local=f.chrome.storage.local;
  local.get=local.set=local.remove=() => { throw new Error('Extension context invalidated.'); };
  f.changeDirectory({...f.a, name:'A renamed'});
  assert.equal(f.element('.readout span').textContent,'A renamed');
  f.press('.manage'); f.press('.save'); await flush();
  assert.equal(f.element('.error').textContent,locales.en.contextInvalidated.message);
  assert.deepEqual(plain(f.store),stored);
});

test('a resize alone re-reads the account area: wide → narrow (unverified) → wide, without reviving a stale panel', async () => {
  const f=createFixture({seed:{[K('a.example.com')]:pref('A 本番','#C62828')}});
  await flush();
  const narrow={...f.a, account:{}, name:'', domain:null};
  f.press('.manage');
  f.resize(narrow); await flush();
  assert.equal(f.element('host').isConnected, true, 'the banner stays while the account button is visible');
  assert.equal(f.element('.badge').textContent, '？ 未確認');
  assert.equal(f.element('.bar').style.backgroundColor, '', 'no previous color');
  assert.equal(f.element('.alias').hidden, true, 'no previous label');
  assert.ok(f.element('.manage').disabled && f.element('.admin').disabled);
  assert.ok(f.element('.save').disabled && f.element('.remove').disabled);
  f.press('.save'); f.press('.remove'); await flush();
  f.resize(f.a); await flush();
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
  assert.equal(f.element('.alias').textContent, 'A 本番');
  assert.ok(f.element('.save').disabled, 'the panel opened before the resize stays locked until reopened');
  f.press('.save'); await flush();
  assert.deepEqual(f.writes, []);
  f.resize(null); await flush();
  assert.equal(f.element('host').isConnected, false, 'no account control, no banner');
  f.resize(f.a); await flush();
  assert.equal(f.element('host').isConnected, true, 'shown again when the account control returns');
});

test('a CSS-only show/hide of the same directory field keeps an open panel usable; a new value locks it', async () => {
  const f=createFixture({seed:{[K('a.example.com')]:pref('A 本番','#C62828')}});
  await flush();
  f.press('.manage');
  f.resize({...f.a}); await flush();   // same field element and domain, now rendered differently
  assert.equal(f.element('.save').disabled, false);
  assert.equal(f.element('.bar').style.backgroundColor, '#C62828');
  f.resize({...f.a, domain:'b.example.com', name:'B'}); await flush();   // hidden field updated after a switch
  assert.ok(f.element('.save').disabled && f.element('.remove').disabled);
  assert.equal(f.element('.bar').style.backgroundColor, '', 'no old color for the new directory');
  f.press('.save'); f.press('.remove'); await flush();
  assert.deepEqual(f.writes, []);
});

test('the narrow three-dot menu mirrors the existing actions and their locks', async () => {
  const f=createFixture({lang:'en', seed:{[K('a.example.com')]:pref('A','#C62828')}});
  await flush();
  assert.equal(f.element('.more-manage').textContent, 'Settings');
  assert.match(f.shadow.innerHTML, /class="more"[^>]*aria-haspopup="menu"[^>]*aria-label="Directory actions"/);
  f.press('.more');
  assert.equal(f.element('.more-menu').hidden, false);
  assert.equal(f.element('.more').getAttribute('aria-expanded'), 'true');
  f.press('.more-manage');
  assert.equal(f.element('.more-menu').hidden, true, 'choosing an item closes the menu');
  assert.equal(f.element('.popover').hidden, false, 'and opens the existing settings panel');
  f.press('.close'); f.press('.more'); f.press('.more-admin');
  assert.equal(f.element('.admin-panel').hidden, false);
  f.press('.admin-close'); f.press('.more');
  f.changeDirectory(f.b);
  assert.equal(f.element('.more-menu').hidden, true, 'switching to another directory closes the menu');
  f.changeDirectory(f.a); f.press('.more');
  f.changeDirectory({...f.a, name:'', domain:null});
  assert.equal(f.element('.more-menu').hidden, true, 'an account change closes the menu');
  assert.ok(f.element('.more').disabled && f.element('.more-manage').disabled && f.element('.more-admin').disabled);
  assert.equal(f.element('.more-manage').textContent, 'Register');
});

test('management filters verified directory names, domains and labels without hidden bulk selections', async () => {
  const A='a.example.com', B='b.example.com';
  const f=createFixture({seed:{[K(A)]:pref('本番','#C62828'),[K(B)]:pref('Development','#2E7D32'), [directoryKey(B)]:'Contoso Dev'}});
  await flush();
  assert.equal(f.store[directoryKey(A)], 'A', 'a visited registered directory name is saved locally');
  f.press('.admin'); const rows=f.rows(), search=f.element('.tenant-search');
  rows[A].select();
  search.value='ＣＯＮＴＯＳＯ'; search.fire('input');
  assert.equal(rows[A].li.hidden,true);
  assert.equal(rows[A].check.checked,false,'a hidden row cannot be bulk edited');
  assert.equal(rows[B].li.hidden,false);
  assert.equal(rows[B].directory.textContent,'Contoso Dev');
  search.value='A.EXAMPLE.COM'; search.fire('input');
  assert.equal(rows[A].li.hidden,false);
  assert.equal(rows[B].li.hidden,true);
  search.value='development'; search.fire('input');
  assert.equal(rows[B].li.hidden,false);
  search.value='missing'; search.fire('input');
  assert.equal(f.element('.empty').hidden,false);
  assert.ok(f.element('.admin-save').disabled);
});

test('the switch icon requests Azure portal navigation only for another valid current row', async () => {
  const A='a.example.com', B='b.example.com';
  const f=createFixture({seed:{[K(A)]:pref('A','#C62828'),[K(B)]:pref('B','#2E7D32')}});
  await flush();
  f.press('.admin'); const rows=f.rows();
  assert.match(rows[B].edit.innerHTML, /<svg/);
  assert.match(rows[B].switchTo.innerHTML, /<svg/);
  assert.ok(rows[A].switchTo.disabled);
  rows[A].switchTo.fire('click');
  assert.deepEqual(f.navigated,[]);
  f.changeDirectory({...f.a, name:'', domain:null});
  rows[B].switchTo.fire('click');
  assert.deepEqual(f.navigated,[], 'an unverified context cannot navigate through a stale manager');
  f.changeDirectory(f.a); f.press('.admin-close'); f.press('.admin');
  f.rows()[B].switchTo.click();
  assert.deepEqual(f.navigated,['https://portal.azure.com/b.example.com']);
  assert.deepEqual(f.writes,[]);
});

test('saved custom colors persist once, are reusable from both dialogs, and are removed without editing tenants', async () => {
  const color = '#123ABC', key = tenant.key + 'palette:' + color, domain = 'a.example.com';
  const seed = {[K(domain)]:pref('A','#1565C0'), [K('b.example.com')]:pref('B','#2E7D32')};
  const f=createFixture({seed, lang:'en'});
  await flush();
  f.press('.manage');
  assert.equal(f.element('.saved-colors').hidden, true);
  f.element('.hex').value = color.toLowerCase(); f.element('.hex').fire('input'); await flush();
  assert.equal(f.store[key], undefined, 'previewing does not write to the palette');
  f.press('.save'); await flush();
  assert.equal(f.store[key], true);
  assert.equal(f.store[K(domain)].style, color);
  assert.deepEqual(f.log.at(-1), ['set', [K(domain), key]]);

  const reopened=createFixture({seed:f.store, lang:'en'}); await flush();
  reopened.press('.manage');
  const [cell] = reopened.element('.saved-palette').children;
  assert.equal(cell.children[0].getAttribute('aria-label'), 'Use custom color ' + color);
  assert.equal(cell.children[0].getAttribute('aria-pressed'), 'true');
  reopened.press('.close');
  reopened.press('.admin');
  const [savedSwatch, remove] = reopened.element('.admin-saved-palette').children[0].children;
  assert.ok(savedSwatch.disabled && !remove.disabled, 'removal does not require a tenant selection');
  reopened.rows()['b.example.com'].select();
  savedSwatch.click(); reopened.press('.admin-save'); await flush();
  assert.equal(reopened.store[K('b.example.com')].style, color);
  assert.deepEqual(reopened.log.at(-1), ['set', [K('b.example.com')]], 'reused hex is not duplicated');
  remove.click(); await flush();
  assert.deepEqual(reopened.log.at(-1), ['delete', [key]], 'delete only the palette entry');
  assert.equal(reopened.store[key], undefined);
  assert.equal(reopened.store[K(domain)].style, color);
  assert.equal(reopened.store[K('b.example.com')].style, color);
  assert.equal(reopened.element('.admin-saved-colors').hidden, true);
  assert.equal(reopened.element('.bar').style.backgroundColor, color);
});

test('palette accepts only explicitly saved, canonical non-preset hex values and syncs across tabs', async () => {
  const key = value => tenant.key + 'palette:' + value;
  const f=createFixture({seed:{[key('#C62828')]:true, [key('#abcdef')]:true, [key('#123456')]:false, [key('javascript:')]:true}});
  await flush();
  f.press('.manage');
  assert.equal(f.element('.saved-palette').children.length, 0);
  f.external(key('#ABCDEF'),true); await flush();
  assert.equal(f.element('.saved-palette').children[0].children[0].dataset.style, '#ABCDEF');
  f.external(key('#ABCDEF'),undefined); await flush();
  assert.equal(f.element('.saved-colors').hidden, true);
  assert.deepEqual(f.writes, []);
});

test('role-only account eligibility changes recover to the newly verified directory', async () => {
  const f=createFixture({seed:{[K('a.example.com')]:pref('A','#C62828'), [K('b.example.com')]:pref('B','#2E7D32')}});
  await flush();
  f.press('.manage');
  f.changeDirectory({...f.a, name:'', domain:null});
  assert.equal(f.element('.bar').style.backgroundColor, '');
  assert.ok(f.element('.save').disabled);
  f.accountAncestorAttribute('role', f.b); await flush();
  assert.equal(f.element('.readout code').textContent, f.b.domain);
  assert.equal(f.element('.bar').style.backgroundColor, '#2E7D32');
  assert.ok(f.element('.save').disabled, 'recovery must not revive an edit for the previous directory');
  assert.deepEqual(f.writes, []);
});

test('another tab’s directory name does not trigger metadata write-back until the Portal text changes', async () => {
  const domain='a.example.com', key=directoryKey(domain);
  const f=createFixture({seed:{[K(domain)]:pref('A','#C62828')}});
  await flush();
  assert.equal(f.store[key], 'A');
  f.external(key, 'New name from another tab'); await flush();
  assert.equal(f.store[key], 'New name from another tab', 'observe storage without writing the old DOM value back');
  f.changeDirectory({...f.a, name:'New name from this tab'}); await flush();
  assert.equal(f.store[key], 'New name from this tab', 'a genuine new DOM observation is saved');
  f.external(key, 'Most recent name'); await flush();
  f.changeDirectory(f.b); f.changeDirectory({...f.a, name:'New name from this tab'}); await flush();
  assert.equal(f.store[key], 'Most recent name', 'revisiting an already observed name does not undo the shared update');
});

test('a cross-tab rename that hides a selected row cancels an in-flight bulk save', async () => {
  const B='b.example.com';
  let during = null;
  const f=createFixture({seed:{[K('a.example.com')]:pref('A','#C62828'), [K(B)]:pref('B','#2E7D32'), [directoryKey(B)]:'Contoso Dev'},
    onGet:()=>{ const run=during; during=null; run?.(); }});
  await flush();
  f.press('.admin');
  const search=f.element('.tenant-search');
  search.value='Contoso'; search.fire('input');
  f.rows()[B].select();
  f.swatch('紫','admin').fire('click');
  during=()=>f.external(directoryKey(B),'Name changed elsewhere');
  f.press('.admin-save'); await flush();
  assert.equal(f.rows()[B].li.hidden,true);
  assert.equal(f.rows()[B].check.checked,false);
  assert.equal(f.store[K(B)].style,'#2E7D32','the disappeared target is not written');
  assert.deepEqual(f.writes,[]);
});

test('open in a new tab preserves the current Portal tab and rejects stale or hidden rows', async () => {
  const A='a.example.com', B='b.example.com';
  const f=createFixture({seed:{[K(A)]:pref('A','#C62828'),[K(B)]:pref('B','#2E7D32')}});
  await flush();
  f.press('.admin'); const rows=f.rows(), search=f.element('.tenant-search');
  rows[B].newTab.click();
  assert.deepEqual(f.opened,[['https://portal.azure.com/b.example.com','_blank','noopener,noreferrer']]);
  assert.deepEqual(f.navigated,[]);
  assert.equal(f.element('.admin-panel').hidden,false);
  assert.equal(rows[A].newTab.disabled,false, 'a second tab may open the currently verified directory');
  search.value=A; search.fire('input'); rows[B].newTab.fire('click');
  search.value=''; search.fire('input');
  f.changeDirectory({...f.a, name:'', domain:null}); rows[B].newTab.fire('click');
  assert.equal(f.opened.length,1);
  assert.deepEqual(f.writes,[]);
});

const A3='a.example.com', B3='b.example.com', C3='c.example.com';
const three={[K(A3)]:pref('A','#C62828'), [K(B3)]:pref('B','#2E7D32'), [K(C3)]:pref('C','#1565C0')};
const order = f => Object.keys(f.rows());
const onlyTenantKeys = store => plain(Object.fromEntries(Object.entries(store).filter(([key]) => key.startsWith(tenant.key))));

test('reorder mode saves only the order key, and the saved order is read on load', async () => {
  const f=createFixture({lang:'en', seed:{...three, [tenant.orderKey]:[C3,'gone.example.com',C3,42,A3]}});
  await flush();
  f.press('.admin');
  assert.deepEqual(order(f),[C3,A3,B3], 'stale and duplicate entries are ignored; unsaved tenants are appended');
  const r=f.rows();
  assert.ok(r[A3].up.hidden && r[A3].grip.hidden && !r[A3].edit.hidden, 'grip and arrows appear only in reorder mode');
  f.press('.reorder');
  assert.equal(f.element('.reorder').getAttribute('aria-pressed'),'true');
  assert.ok(!r[A3].up.hidden && !r[A3].down.hidden && !r[A3].grip.hidden && r[A3].edit.hidden && r[A3].switchTo.hidden &&
    r[A3].newTab.hidden && r[A3].check.hidden, 'row actions are swapped for the grip and the two arrows');
  assert.equal(r[A3].grip.getAttribute('aria-hidden'),'true', 'the pointer-only grip is not a second keyboard path');
  assert.equal(r[A3].grip.title,'Drag to reorder a.example.com');
  assert.equal(r[A3].up.title,'Move a.example.com up');
  assert.match(r[A3].up.innerHTML,/<svg/); assert.equal(r[A3].up.textContent,'', 'arrows are icon-only');
  assert.ok(r[A3].edit.disabled && r[A3].check.disabled);
  assert.ok(f.element('.editor').hidden && f.element('.tenant-search').disabled);
  assert.equal(f.element('.reorder-note').textContent, '');
  assert.equal(f.element('.reorder-note').hidden, true, 'entering does not insert an explanation');
  assert.equal(r[B3].down.getAttribute('aria-label'),'Move b.example.com down');
  r[B3].up.click(); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,B3,A3]);
  assert.deepEqual(f.writes,[], 'no tenant preference is written');
  assert.deepEqual(onlyTenantKeys(f.store), plain(three));
  assert.deepEqual(order(f),[C3,B3,A3]);
  assert.equal(f.element('.reorder-note').textContent,'Moved b.example.com up.');
  f.press('.reorder');
  assert.ok(r[A3].up.hidden && !r[A3].edit.hidden && !r[A3].edit.disabled && !f.element('.editor').hidden, 'leaving restores the actions');
  assert.equal(f.element('.tenant-search').disabled, false, 'leaving restores search');

  const reopened=createFixture({seed:{...f.store, [K('d.example.com')]:pref('D','stripe')}});
  await flush();
  reopened.press('.admin');
  assert.deepEqual(order(reopened),[C3,B3,A3,'d.example.com'], 'a new registration is appended');
});

test('arrow focus stays on the moved row and moves to the other arrow at an edge', async () => {
  const f=createFixture({seed:{...three}});
  await flush();
  f.press('.admin'); f.press('.reorder');
  const r=f.rows();
  assert.ok(r[A3].up.disabled && !r[A3].down.disabled && r[C3].down.disabled && !r[C3].up.disabled, 'edges are disabled');
  r[B3].up.focus(); r[B3].up.click(); await flush();
  assert.deepEqual(order(f),[B3,A3,C3]);
  assert.ok(r[B3].up.disabled);
  assert.equal(f.shadow.activeElement, r[B3].down, 'reaching the top moves focus to the down arrow');
  r[B3].down.click(); await flush();
  assert.deepEqual(order(f),[A3,B3,C3]);
  assert.equal(f.shadow.activeElement, r[B3].down, 'focus stays on the pressed arrow');
  assert.equal(f.element('.reorder-note').textContent,'b.example.com を下に移動しました。');
});

test('focus is not pulled back to the row after the user moves on during a save', async () => {
  let during=null;
  const f=createFixture({lang:'en', seed:{...three}, onGet:()=>{ const run=during; during=null; run?.(); }});
  await flush();
  f.press('.admin'); f.press('.reorder');
  const r=f.rows();
  during=()=>f.element('.admin-close').focus();
  r[B3].up.focus(); r[B3].up.click(); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[B3,A3,C3]);
  assert.equal(f.shadow.activeElement, f.element('.admin-close'), 'focus moved away during the save is kept');
});

test('a move from an outdated order is refused, refreshed from storage, and never reported as done', async () => {
  const f=createFixture({lang:'en', seed:{...three}});
  await flush();
  f.press('.admin'); f.press('.reorder');
  f.store[tenant.orderKey]=[C3,A3,B3]; // saved by another tab; its change event has not arrived yet
  f.rows()[B3].up.focus(); f.rows()[B3].up.click(); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,A3,B3], 'B is not swapped with a neighbor the user never saw');
  assert.equal(f.element('.reorder-note').textContent, locales.en.orderChanged.message);
  assert.deepEqual(order(f),[C3,A3,B3], 'the list shows the authoritative order');
  assert.equal(f.shadow.activeElement, f.rows()[B3].up, 'focus stays on the arrow for a retry');
  f.rows()[B3].up.click(); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,B3,A3], 'the retry moves what is now visible');
  assert.equal(f.element('.reorder-note').textContent,'Moved b.example.com up.');
  assert.deepEqual(f.writes,[]);
});

test('a late stale order snapshot does not overwrite a newer storage notification', async () => {
  let f, reads = 0;
  const seed={...three};
  f=createFixture({lang:'en', seed, getPrefs:async () => {
    const data={...(f?.store ?? seed)};
    if (++reads === 3) {
      f.external(tenant.orderKey,[B3,C3,A3]);
      await flush(); // deliver the newer notification before the older read returns
    }
    return data;
  }});
  await flush();
  f.press('.admin'); f.press('.reorder');
  f.store[tenant.orderKey]=[C3,A3,B3];
  f.rows()[B3].up.click(); await flush(); await flush();
  assert.deepEqual(order(f),[B3,C3,A3]);
  assert.equal(f.element('.reorder-note').textContent, locales.en.orderChanged.message);
});

test('a move refuses and refreshes rows when another tab registered or deleted a tenant', async () => {
  const D='d.example.com';
  const f=createFixture({lang:'en', seed:{...three}});
  await flush();
  f.press('.admin'); f.press('.reorder');
  f.store[K(D)]=pref('D','stripe'); // registered elsewhere, change event not delivered yet
  f.rows()[C3].up.click(); await flush();
  assert.equal(f.store[tenant.orderKey], undefined, 'no write from the list without D');
  assert.equal(f.element('.reorder-note').textContent, locales.en.orderChanged.message);
  assert.deepEqual(order(f),[A3,B3,C3,D], 'D is now listed');
  assert.ok(!f.rows()[D].up.hidden && !f.rows()[D].grip.hidden, 'the new row is in reorder mode too');
  delete f.store[K(B3)]; // deleted elsewhere
  f.rows()[C3].up.click(); await flush();
  assert.equal(f.store[tenant.orderKey], undefined);
  assert.deepEqual(order(f),[A3,C3,D], 'B is gone');
  f.rows()[D].up.click(); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[A3,D,C3]);
  assert.deepEqual(f.writes,[]);
});

const pointer = (row, type, y, x = 150, pointerId = 1) => row.grip.fire(type, {button:0, pointerId, clientX:x, clientY:y});

test('dragging the grip shows an insertion line and saves the drop through the shared order path', async () => {
  const f=createFixture({lang:'en', seed:{...three}});
  await flush();
  f.press('.admin');
  const r=f.rows();
  pointer(r[C3], 'pointerdown', 100); pointer(r[C3], 'pointermove', 10);
  assert.ok(!r[C3].li.classList.contains('dragging'), 'no drag outside reorder mode');
  f.press('.reorder');
  pointer(r[C3], 'pointerdown', 100);
  assert.ok(r[C3].li.classList.contains('dragging'));
  assert.equal(r[C3].grip.captured, 1, 'the pointer is captured so moves outside the grip still arrive');
  pointer(r[C3], 'pointermove', 50);
  assert.ok(r[B3].li.classList.contains('drop-before'), 'line above B');
  pointer(r[C3], 'pointermove', 10, 150, 2);
  pointer(r[C3], 'pointerup', 10, 150, 2);
  pointer(r[C3], 'pointercancel', 10, 150, 2);
  assert.ok(r[B3].li.classList.contains('drop-before') && r[C3].li.classList.contains('dragging'),
    'a second pointer does not steer, drop or cancel the active drag');
  pointer(r[C3], 'pointermove', 10);
  assert.ok(r[A3].li.classList.contains('drop-before') && !r[B3].li.classList.contains('drop-before'), 'line follows the pointer');
  assert.equal(f.store[tenant.orderKey], undefined, 'nothing is saved while dragging');
  pointer(r[C3], 'pointerup', 10); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,A3,B3]);
  assert.deepEqual(order(f),[C3,A3,B3]);
  assert.ok(Object.values(r).every(row => ['dragging','drop-before','drop-after'].every(c => !row.li.classList.contains(c))));
  assert.equal(f.element('.reorder-note').textContent,'Moved c.example.com to position 1 of 3.');
  assert.deepEqual(f.writes,[], 'no tenant preference is written');
  assert.equal(f.frames.size,0, 'auto-scroll stops with the drag');

  pointer(r[C3], 'pointerdown', 20); pointer(r[C3], 'pointermove', 115);
  assert.ok(r[B3].li.classList.contains('drop-after'), 'line below the last row');
  pointer(r[C3], 'pointerup', 115); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[A3,B3,C3]);
});

test('a cancelled drag, a drop outside the list or in place saves nothing', async () => {
  const f=createFixture({seed:{...three}});
  await flush();
  f.press('.admin'); f.press('.reorder');
  const r=f.rows(), saved=() => f.store[tenant.orderKey];
  pointer(r[A3], 'pointerdown', 20); pointer(r[A3], 'pointermove', 115);
  pointer(r[A3], 'pointercancel', 115);
  assert.ok(!r[C3].li.classList.contains('drop-after') && !r[A3].li.classList.contains('dragging'), 'cancel clears the line');
  pointer(r[A3], 'pointerup', 115); await flush();
  assert.equal(saved(), undefined, 'a release after cancel is ignored');
  pointer(r[A3], 'pointerdown', 20); pointer(r[A3], 'pointermove', 115);
  pointer(r[A3], 'pointerup', 115, 400); await flush();
  assert.equal(saved(), undefined, 'released outside the list');
  pointer(r[A3], 'pointerdown', 20); pointer(r[A3], 'pointermove', 55);
  assert.ok(Object.values(r).every(row => !row.li.classList.contains('drop-before')), 'no line where nothing would change');
  pointer(r[A3], 'pointerup', 55); await flush();
  assert.equal(saved(), undefined, 'dropped in place');
  pointer(r[A3], 'pointerdown', 20); pointer(r[A3], 'pointermove', 115);
  f.press('.admin-close'); await flush();
  assert.equal(f.frames.size, 0);
  assert.equal(saved(), undefined, 'closing the manager ends the drag');
  assert.deepEqual(f.writes,[]);
});

test('dragging near the list edge scrolls it, and a drop after the list re-sorted underneath is refused', async () => {
  const f=createFixture({lang:'en', seed:{...three}});
  await flush();
  f.press('.admin'); f.press('.reorder');
  const r=f.rows(), list=f.element('.tenant-list');
  list.viewHeight=80;
  pointer(r[A3], 'pointerdown', 20); pointer(r[A3], 'pointermove', 75);
  f.frame(); f.frame();
  assert.equal(list.scrollTop, 16, 'holding still near the bottom keeps scrolling');
  assert.ok(r[C3].li.classList.contains('drop-before'), 'the line is recomputed for the scrolled rows');
  pointer(r[A3], 'lostpointercapture', 75); list.scrollTop=0;
  assert.equal(f.frames.size, 0);

  list.viewHeight=120;
  pointer(r[A3], 'pointerdown', 20); pointer(r[A3], 'pointermove', 115);
  f.external(tenant.orderKey,[C3,B3,A3]); await flush(); // another tab's order arrives mid-drag
  assert.deepEqual(order(f),[C3,B3,A3]);
  pointer(r[A3], 'pointerup', 115); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,B3,A3], 'nothing is written from the old view');
  assert.equal(f.element('.reorder-note').textContent, locales.en.orderChanged.message);
});

test('removing the banner ends an active drag before its next animation frame', async () => {
  const f=createFixture({seed:{...three}});
  await flush();
  f.press('.admin'); f.press('.reorder');
  const r=f.rows();
  pointer(r[A3], 'pointerdown', 20);
  assert.equal(f.frames.size,1);
  f.changeDirectory(null);
  assert.equal(f.frames.size,0);
  pointer(r[A3], 'pointerup', 115); await flush();
  assert.equal(f.store[tenant.orderKey],undefined);
});

test('registrations after a saved order are appended in the order they were made', async () => {
  const D='d.example.com', Z='z.example.com';
  const f=createFixture({seed:{[K(B3)]:pref('B','stripe'), [K(C3)]:pref('C','stripe')}});
  await flush();
  f.changeDirectory({...f.a, domain:Z}); f.press('.manage'); f.press('.save'); await flush();
  assert.equal(f.store[tenant.orderKey], undefined, 'without a saved order the alphabetical default stays and no key is created');
  f.external(tenant.orderKey,[C3,Z,B3]); await flush();
  for (const domain of [D, A3]) {
    f.changeDirectory({...f.a, domain}); f.press('.manage'); f.press('.save'); await flush();
  }
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,Z,B3,D,A3], 'D then A, not alphabetical');
  f.changeDirectory({...f.a, domain:D}); f.press('.manage'); f.element('.name').value='renamed'; f.press('.save'); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,Z,B3,D,A3], 'editing a registered tenant keeps its place');
  f.press('.manage'); f.press('.remove'); await flush();
  f.press('.manage'); f.press('.save'); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,Z,B3,A3,D], 're-registering joins the end once');
  f.press('.admin');
  assert.deepEqual(order(f),[C3,Z,B3,A3,D]);
});

test('registering appends after existing tenants even if their saved order is incomplete', async () => {
  const D='d.example.com';
  const f=createFixture({seed:{...three, [tenant.orderKey]:[C3,A3,'gone.example.com',C3]}});
  await flush();
  f.changeDirectory({...f.a, domain:D}); f.press('.manage'); f.press('.save'); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,A3,B3,D]);
  f.press('.admin');
  assert.deepEqual(order(f),[C3,A3,B3,D]);
});

test('reordering is unavailable with a reason while the search filter is not empty', async () => {
  const f=createFixture({lang:'en', seed:{...three}});
  await flush();
  f.press('.admin');
  const search=f.element('.tenant-search');
  search.value='b.example'; search.fire('input');
  assert.ok(f.element('.reorder').disabled);
  assert.equal(f.element('.reorder-note').textContent,'Clear the search to reorder.');
  assert.equal(f.element('.reorder-note').hidden,false);
  f.press('.reorder');
  assert.equal(f.element('.reorder').getAttribute('aria-pressed'),'false');
  search.value='  '; search.fire('input');
  assert.equal(f.element('.reorder').disabled,false);
  assert.equal(f.element('.reorder-note').hidden,true);
});

test('another tab’s order reorders rows in place without touching a pending edit', async () => {
  const f=createFixture({seed:{...three}});
  await flush();
  f.press('.admin');
  f.rows()[B3].edit.fire('click');
  f.element('.admin-name').value='B pending'; f.element('.admin-name').fire('input');
  f.swatch('紫','admin').fire('click');
  assert.ok(f.element('.reorder').disabled, 'reordering waits for the individual edit');
  const li=f.rows()[B3].li;
  f.external(tenant.orderKey,[C3,B3,A3]); await flush();
  assert.deepEqual(order(f),[C3,B3,A3]);
  assert.equal(f.rows()[B3].li, li, 'rows are moved, not rebuilt');
  assert.equal(f.element('.admin-name').value,'B pending');
  assert.equal(f.rows()[B3].name.textContent,'B pending');
  assert.equal(f.rows()[B3].chip.style.background,'#6A1B9A');
  f.press('.admin-save'); await flush();
  assert.deepEqual(plain(f.store[K(B3)]),pref('B pending','#6A1B9A'));
  assert.deepEqual(plain(f.store[tenant.orderKey]),[C3,B3,A3], 'saving a tenant keeps the shared order');
});

test('moves respect in-flight, stale and verified-directory guards', async () => {
  let during=null;
  const f=createFixture({seed:{...three}, onGet:()=>{ const run=during; during=null; run?.(); }});
  await flush();
  f.press('.admin'); f.press('.reorder');
  let r=f.rows();
  r[C3].up.click(); r[C3].up.fire('click'); r[B3].down.fire('click');
  assert.ok(r[A3].down.disabled && f.element('.reorder').disabled, 'everything is locked while a move is saving');
  await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[A3,C3,B3], 'only the first move ran');

  during=()=>f.changeDirectory(f.b);
  f.rows()[C3].up.click(); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[A3,C3,B3], 'a directory switch during the read cancels the write');
  assert.ok(f.rows()[B3].up.disabled);
  assert.equal(f.element('.reorder-note').textContent, locales.ja.stale.message);
  f.changeDirectory(f.a);
  f.rows()[B3].up.fire('click'); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[A3,C3,B3], 'returning does not revive the stale manager');

  f.press('.admin-close'); f.press('.admin'); f.press('.reorder');
  f.changeDirectory({...f.a, name:'', domain:null});
  r=f.rows(); r[B3].up.fire('click'); await flush();
  assert.deepEqual(plain(f.store[tenant.orderKey]),[A3,C3,B3], 'an unverified directory cannot reorder');
  assert.deepEqual(f.writes,[]);
});
