const {test, afterAll} = require('bun:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const tenant = require('./fixture.cjs');

const header = {};
// A Portal account button; `shown:false` means it is not rendered (display:none or hidden).
function button({shown = true, hasHeader = true, label = 'Account: user@leaked.example.com'} = {}) {
  return {ariaLabel:label, textContent:'user@leaked.example.com',
    closest(selector) { return selector.includes('fxs-topbar') ? (hasHeader ? header : null) : null; },
    getClientRects() { return shown ? [1] : []; }};
}
// hidden: explicit [hidden]/aria-hidden/inert ancestor. css: rendered or not by CSS alone (display:none).
// menu: inside a menu/listbox item such as another directory in a switcher.
function node(textContent, {kind = 'tenant', hidden = false, css = true, menu = false, hasHeader = true, control = null} = {}) {
  const className = 'fxs-avatarmenu-' + kind;
  return {
    className, textContent,
    matches(selector) { return selector === '.' + className; },
    closest(selector) {
      if (selector.includes('fxs-topbar')) return hasHeader ? header : null;
      if (selector.includes('role="menu"')) return hidden || menu ? {} : null;
      if (selector.includes('button')) return control;
      return hidden ? {} : null;
    },
    getClientRects() { return css ? [1] : []; }
  };
}
function read(...nodes) {
  global.document = {querySelectorAll: selector => {
    const selectors = selector.split(',').map(s => s.trim());
    return nodes.filter(el => selectors.some(s => el.matches(s)));
  }};
  global.getComputedStyle = () => ({visibility:'visible'});
  return tenant.read();
}
afterAll(() => { delete global.document; delete global.getComputedStyle; });

test('nothing is mounted when there is no visible account', () => {
  assert.equal(read(), null);
  assert.equal(read(node('A (a.example.com)', {hidden:true})), null);
  assert.equal(read(node('A (a.example.com)', {kind:'unrelated'})), null);
});
test('a CSS-hidden directory field inside the single visible account button is read the same as when shown', () => {
  const control = button(), field = node('Team One (a.example.com)', {control});
  const wide = read(node('user@other.example.com', {kind:'username', control}), field);
  field.getClientRects = () => [];   // responsive CSS: display:none, still in the DOM
  const narrow = read(node('user@other.example.com', {kind:'username', css:false, control}), field);
  assert.equal(narrow.domain, 'a.example.com');
  assert.equal(narrow.name, 'Team One');
  assert.equal(narrow.account, field, 'the dedicated field stays the identity');
  assert.ok(tenant.same(wide, narrow), 'show/hide alone keeps the same account and domain');
  field.textContent = 'Team Two (b.example.com)';   // Portal updates the hidden field after a switch
  const switched = read(field);
  assert.equal(switched.domain, 'b.example.com');
  assert.equal(tenant.same(narrow, switched), false);
  field.textContent = 'Loading…';
  assert.equal(read(field).domain, null, 'unidentifiable text is unverified, never the old value');
});
test('hidden buttons, explicit hidden fields, menu entries and multiple candidates never verify', () => {
  const control = button();
  assert.equal(read(node('A (a.example.com)', {css:false, control:button({shown:false})})), null, 'hidden button');
  assert.equal(read(node('A (a.example.com)', {css:false})), null, 'CSS-hidden field outside any button');
  assert.equal(read(node('A (a.example.com)', {hidden:true, control})), null, 'explicitly hidden field');
  const onlyUser = read(node('A (a.example.com)', {hidden:true, control}), node('user@a.example.com', {kind:'username', css:false, control}));
  assert.equal(onlyUser.domain, null, 'email never verifies');
  assert.equal(read(node('Other (b.example.com)', {menu:true, control}), node('A (a.example.com)', {css:false, control})).domain,
    'a.example.com', 'switcher menu entries are ignored');
  assert.equal(read(node('A (a.example.com)', {css:false, control}), node('B (b.example.com)', {css:false, control})).domain,
    null, 'two directory fields in one button');
  const unknown = read(node('A (a.example.com)', {css:false, control}), node('B (b.example.com)', {css:false, control:button()}));
  assert.equal(unknown.domain, null, 'two visible account buttons');
  assert.equal(read(node('A (a.example.com)', {control}), node('B (b.example.com)', {css:false, control:button()})).domain,
    null, 'a second visible account button blocks even a rendered field');
});
test('no banner without a visible Portal account control', () => {
  assert.equal(read(node('A (a.example.com)', {hidden:true, control:button({shown:false})})), null);
  assert.equal(read(node('A (a.example.com)', {hidden:true})), null);
  assert.equal(read(node('A (a.example.com)', {kind:'unrelated', hidden:true, control:button()})), null);
});
test('dedicated tenant field works with Account: Test and without a known header', () => {
  const username = node('user@other.example.com',{kind:'username'});
  const account = node('Team One (A.Example.com)',{hasHeader:false});
  const a = read(username, account);
  const b = read(node('本番部門（corp.example.com）'));
  assert.equal(a.header, null);
  assert.equal(a.account, account);
  assert.equal(a.domain, 'a.example.com'); assert.equal(a.name, 'Team One');
  assert.equal(b.domain, 'corp.example.com'); assert.equal(b.name, '本番部門');
});
test('the final domain suffix is separate from parentheses in a directory name', () => {
  const a = read(node('Contoso (Production) (Contoso.onmicrosoft.com)'));
  assert.equal(a.name, 'Contoso (Production)');
  assert.equal(a.domain, 'contoso.onmicrosoft.com');
  const b = read(node('Contoso（本番（東日本））（contoso.onmicrosoft.com）'));
  assert.equal(b.name, 'Contoso（本番（東日本））');
  assert.equal(b.domain, 'contoso.onmicrosoft.com');
  assert.equal(read(node('Contoso (Production)')).domain, null, 'a label is not a domain');
  assert.equal(read(node('Contoso (Production) (contoso.onmicrosoft.com）')).domain, null, 'mismatched suffix delimiters');
  assert.equal(read(node('A（a.example.com） B (b.example.com)')).domain, null, 'a second domain still makes the field ambiguous');
});
test('unverified, hidden and conflicting directory evidence cannot select a color', () => {
  assert.equal(read(node('user@prod.example.com',{kind:'username'})).domain, null);
  assert.equal(read(node('prod.example.com')).domain, null);
  assert.equal(read(node('fake (jane@a.example.com)')).domain, null);
  assert.equal(read(node('A (a.example.com) B (b.example.com)')).domain, null);
  assert.equal(read(node('A (a.example.com)'), node('B (b.example.com)')).domain, null);
  assert.equal(read(node('A (a.example.com)', {hidden:true}), node('Loading…')).domain, null);
  assert.equal(read(node('A (a.example.com)', {hidden:true}), node('B (b.example.com)')).domain, 'b.example.com');
});
test('an edit is bound to an observed account and directory, not its display name', () => {
  const original = read(node('A (a.example.com)'));
  assert.ok(tenant.same(original,{...original, name:'Renamed'}));
  assert.equal(tenant.same(original,{...original,domain:'b.example.com'}),false);
  assert.equal(tenant.same(original,{...original,account:{}}),false);
  assert.equal(tenant.same(original,null),false);
});
test('stripe is in the same selectable presets as colors; validate preferences', () => {
  assert.deepEqual(tenant.presets.at(-1), ['colorStripe','stripe']);
  assert.ok(tenant.valid({style:'stripe',name:'Prod'}));
  assert.ok(tenant.valid({style:'#ff00FF',name:''}));
  assert.ok(!tenant.valid({style:'red;display:none',name:''}));
  assert.equal(tenant.foreground('#C62828'),'#fff');
  assert.equal(tenant.foreground('#F9A825'),'#000');
});
test('MV3 requests storage only and can run only on HTTPS Azure Portal', () => {
  const m=JSON.parse(fs.readFileSync(new URL('../extension/manifest.json', 'file://' + __filename)));
  assert.equal(m.manifest_version,3);
  assert.deepEqual(m.permissions,['storage']);
  assert.deepEqual(m.content_scripts[0].matches,['https://portal.azure.com/*']);
  assert.ok(!m.host_permissions && !m.background && !m.externally_connectable);
  const s=fs.readFileSync(new URL('../extension/banner.js', 'file://' + __filename),'utf8');
  assert.doesNotMatch(s,/\bfetch\s*\(|XMLHttpRequest|document\.cookie|chrome\.storage\.sync/);
});
